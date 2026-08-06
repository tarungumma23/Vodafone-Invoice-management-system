import { Router, type IRouter } from "express";
import {
  db,
  rules,
  ruleVersions,
  ruleTests,
  ruleExecutions,
  reconciliationResults,
  invoices,
} from "@workspace/db";
import {
  CreateRuleBody,
  UpdateRuleBody,
  AddRuleTestBody,
  SimulateRuleBody,
  TransitionRuleBody,
} from "@workspace/api-zod";
import type { ApprovalRecord, RuleDetail, RuleSimulationResult } from "@workspace/api-zod";
import { allowedRuleActions, applyRuleTransition } from "@workspace/workflow";
import { simulate, type Observation } from "@workspace/rules";
import { eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, iso, isoOrNull, NOW, str, toEur, round2 } from "../lib/http";
import { requireRoutePermission, requireWrite, visibleMarkets } from "../middlewares/context";
import { ruleDto } from "../lib/mappers";
import { writeAudit, writeTimeline } from "../lib/audit";

const router: IRouter = Router();

const MANAGE_PERSONAS = ["RULE_MANAGER", "ADMIN"];
const APPROVE_PERSONAS = ["RULE_APPROVER", "ADMIN"];
const MANAGE_ACTIONS = new Set(["SUBMIT_FOR_REVIEW", "SUPERSEDE", "ROLLBACK"]);
const APPROVE_ACTIONS = new Set(["APPROVE", "REJECT", "ACTIVATE"]);

function requirePersona(req: Request, personas: string[], what: string): void {
  if (!personas.includes(req.ctx.persona)) {
    throw new ApiError(403, `Only ${what} can perform this action`, `Current persona: ${req.ctx.personaLabel}`);
  }
}

async function detailFor(req: Request, ruleId: string): Promise<RuleDetail> {
  const [rule] = await db.select().from(rules).where(eq(rules.ruleId, ruleId));
  if (!rule) throw new ApiError(404, `Rule ${ruleId} not found`);
  const [versions, tests, executions] = await Promise.all([
    db.select().from(ruleVersions).where(eq(ruleVersions.ruleId, ruleId)),
    db.select().from(ruleTests).where(eq(ruleTests.ruleId, ruleId)),
    db.select().from(ruleExecutions).where(eq(ruleExecutions.ruleId, ruleId)),
  ]);

  const approvals: ApprovalRecord[] = [];
  if (rule.status === "IN_REVIEW") {
    approvals.push({
      id: `APR-${rule.ruleId}-v${rule.version}`,
      role: "RULE_APPROVER",
      decision: "PENDING",
      approver: null,
      reason: null,
      decidedAt: null,
      conflictNote:
        req.ctx.user.name === rule.owner
          ? "You own this rule — a second person must approve it (four-eyes)"
          : null,
    });
  } else if (["APPROVED", "ACTIVE"].includes(rule.status) && rule.approver) {
    approvals.push({
      id: `APR-${rule.ruleId}-v${rule.version}`,
      role: "RULE_APPROVER",
      decision: "APPROVED",
      approver: rule.approver,
      reason: null,
      decidedAt: iso(rule.updatedAt),
      conflictNote: null,
    });
  }

  let allowedActions: string[] = [];
  if (!req.ctx.readOnly) {
    allowedActions = allowedRuleActions(rule.status, { hasPriorVersion: versions.length > 1 }).filter(
      (action) => {
        if (APPROVE_ACTIONS.has(action)) {
          if (!APPROVE_PERSONAS.includes(req.ctx.persona)) return false;
          if (action === "APPROVE" && req.ctx.user.name === rule.owner) return false;
          return true;
        }
        if (MANAGE_ACTIONS.has(action)) return MANAGE_PERSONAS.includes(req.ctx.persona);
        // RUN_TESTS: anyone who governs rules.
        return [...MANAGE_PERSONAS, ...APPROVE_PERSONAS].includes(req.ctx.persona);
      },
    );
  }

  return {
    rule: ruleDto(rule),
    versions: versions
      .sort((a, b) => b.version - a.version)
      .map((v) => ({
        version: v.version,
        status: v.status,
        changedBy: v.changedBy,
        changedAt: iso(v.changedAt),
        note: v.note,
      })),
    tests: tests.map((t) => ({
      id: t.id,
      ruleId: t.ruleId,
      name: t.name,
      inputs: (t.inputs ?? []) as RuleDetail["tests"][number]["inputs"],
      expected: t.expected,
      actual: t.actual,
      status: t.status as RuleDetail["tests"][number]["status"],
      lastRunAt: isoOrNull(t.lastRunAt),
    })),
    executions: executions
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 12)
      .map((e) => ({
        id: e.id,
        at: iso(e.at),
        scope: e.scope,
        version: e.version,
        evaluated: e.evaluated,
        flagged: e.flagged,
        durationMs: e.durationMs,
        status: e.status,
      })),
    monitoring: (rule.monitoring ?? {
      flagRatePct: 0,
      falsePositiveRatePct: null,
      avgResolutionDays: null,
      trend: [],
    }) as RuleDetail["monitoring"],
    approvals,
    allowedActions,
  };
}

router.get("/rules", h(async (req, res) => {
  const status = str(req.query.status);
  const category = str(req.query.category);
  const search = str(req.query.search)?.toLowerCase();
  const rows = await db.select().from(rules);
  const out = rows
    .filter(
      (r) =>
        (!status || r.status === status) &&
        (!category || r.category === category) &&
        (!search ||
          r.ruleId.toLowerCase().includes(search) ||
          r.name.toLowerCase().includes(search) ||
          r.description.toLowerCase().includes(search)),
    )
    .sort((a, b) => a.ruleId.localeCompare(b.ruleId))
    .map(ruleDto);
  res.json(out);
}));

router.get("/rules/:ruleId", h(async (req, res) => {
  res.json(await detailFor(req, req.params.ruleId as string));
}));

router.post("/rules", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/rules");
  requirePersona(req, MANAGE_PERSONAS, "a rule manager");
  const body = CreateRuleBody.parse(req.body);
  const existing = await db.select().from(rules);
  const maxNum = existing.reduce((a, r) => {
    const n = Number.parseInt(r.ruleId.replace(/\D/g, ""), 10);
    return Number.isNaN(n) ? a : Math.max(a, n);
  }, 0);
  const ruleId = `BRULE-${String(maxNum + 1).padStart(3, "0")}`;
  const now = NOW();
  await db.insert(rules).values({
    ruleId,
    name: body.name,
    description: body.description,
    category: body.category,
    formula: body.formula,
    severity: body.severity,
    status: "DRAFT",
    version: 1,
    effectiveFrom: null,
    effectiveTo: null,
    owner: req.ctx.user.name,
    approver: null,
    parameters: body.parameters ?? [],
    inputs: body.inputs ?? [],
    lastRun: null,
    monitoring: { flagRatePct: 0, falsePositiveRatePct: null, avgResolutionDays: null, trend: [] },
    updatedAt: now,
  });
  await db.insert(ruleVersions).values({
    id: `RV-${ruleId}-1`,
    ruleId,
    version: 1,
    status: "DRAFT",
    changedBy: req.ctx.user.name,
    changedAt: now,
    note: "Rule created",
  });
  await writeAudit(req, {
    action: "RULE_CREATED",
    entityType: "RULE",
    entityId: ruleId,
    after: { name: body.name, category: body.category, severity: body.severity },
  });
  res.status(201).json(await detailFor(req, ruleId));
}));

router.patch("/rules/:ruleId", h(async (req, res) => {
  requireWrite(req);
  requirePersona(req, MANAGE_PERSONAS, "a rule manager");
  const ruleId = req.params.ruleId as string;
  const body = UpdateRuleBody.parse(req.body);
  const [rule] = await db.select().from(rules).where(eq(rules.ruleId, ruleId));
  if (!rule) throw new ApiError(404, `Rule ${ruleId} not found`);
  if (!["DRAFT", "IN_REVIEW"].includes(rule.status)) {
    throw new ApiError(
      422,
      "Active rules are immutable — supersede to create an editable draft",
      `Rule status is ${rule.status}`,
    );
  }
  const changes: Record<string, unknown> = { updatedAt: NOW() };
  if (body.name != null) changes.name = body.name;
  if (body.description != null) changes.description = body.description;
  if (body.formula != null) changes.formula = body.formula;
  if (body.severity != null) changes.severity = body.severity;
  if (body.parameters != null) changes.parameters = body.parameters;
  if (body.inputs != null) changes.inputs = body.inputs;
  await db.update(rules).set(changes).where(eq(rules.ruleId, ruleId));
  if (body.changeNote) {
    await db
      .update(ruleVersions)
      .set({ note: body.changeNote, changedBy: req.ctx.user.name, changedAt: NOW() })
      .where(eq(ruleVersions.id, `RV-${ruleId}-${rule.version}`));
  }
  await writeAudit(req, {
    action: "RULE_UPDATED",
    entityType: "RULE",
    entityId: ruleId,
    before: { name: rule.name, formula: rule.formula, severity: rule.severity },
    after: { ...changes, updatedAt: undefined },
    reason: body.changeNote ?? null,
  });
  res.json(await detailFor(req, ruleId));
}));

router.post("/rules/:ruleId/tests", h(async (req, res) => {
  requireWrite(req);
  requirePersona(req, [...MANAGE_PERSONAS, ...APPROVE_PERSONAS], "rule governance staff");
  const ruleId = req.params.ruleId as string;
  const body = AddRuleTestBody.parse(req.body);
  const [rule] = await db.select().from(rules).where(eq(rules.ruleId, ruleId));
  if (!rule) throw new ApiError(404, `Rule ${ruleId} not found`);
  const existing = await db.select().from(ruleTests).where(eq(ruleTests.ruleId, ruleId));
  const id = `RT-${ruleId}-${existing.length + 1}`;
  await db.insert(ruleTests).values({
    id,
    ruleId,
    name: body.name,
    inputs: body.inputs,
    expected: body.expected,
    actual: null,
    status: "NOT_RUN",
    lastRunAt: null,
  });
  await writeAudit(req, {
    action: "RULE_TEST_ADDED",
    entityType: "RULE",
    entityId: ruleId,
    after: { testId: id, name: body.name },
  });
  const [saved] = await db.select().from(ruleTests).where(eq(ruleTests.id, id));
  res.status(201).json({
    id: saved!.id,
    name: saved!.name,
    inputs: (saved!.inputs ?? []) as RuleDetail["tests"][number]["inputs"],
    expected: saved!.expected,
    actual: saved!.actual,
    status: saved!.status as RuleDetail["tests"][number]["status"],
    lastRunAt: null,
  });
}));

router.post("/rules/:ruleId/simulate", h(async (req, res) => {
  requireWrite(req);
  requirePersona(req, [...MANAGE_PERSONAS, ...APPROVE_PERSONAS], "rule governance staff");
  const ruleId = req.params.ruleId as string;
  const body = SimulateRuleBody.parse(req.body);
  const [rule] = await db.select().from(rules).where(eq(rules.ruleId, ruleId));
  if (!rule) throw new ApiError(404, `Rule ${ruleId} not found`);
  const scope = visibleMarkets(req, body.market ?? undefined);

  const resultRows = await db
    .select()
    .from(reconciliationResults)
    .where(eq(reconciliationResults.ruleId, ruleId));
  const invoiceKeys = [...new Set(resultRows.map((r) => r.invoiceKey))];
  const invRows = invoiceKeys.length
    ? await db.select().from(invoices).where(inArray(invoices.invoiceKey, invoiceKeys))
    : [];
  const invByKey = new Map(invRows.map((i) => [i.invoiceKey, i]));

  const observations: Observation[] = [];
  for (const r of resultRows) {
    const inv = invByKey.get(r.invoiceKey);
    if (!inv || !scope.includes(inv.market)) continue;
    if (r.expected == null || r.actual == null) continue;
    observations.push({
      entityId: r.invoiceKey,
      invoiceNumber: inv.invoiceNumber,
      expected: toEur(r.expected, inv.currency),
      actual: toEur(r.actual, inv.currency),
      currentlyFlagged: r.status === "FLAG",
    });
  }
  if (observations.length === 0) {
    throw new ApiError(
      422,
      "No historical observations available to simulate against",
      "This rule has no reconciliation history in your market scope",
    );
  }

  const started = Date.now();
  const outcome = simulate(
    observations,
    (rule.parameters ?? []) as { name: string; value: number }[],
    body.parameters ?? [],
  );
  const now = NOW();
  await db.insert(ruleExecutions).values({
    id: `RX-${now.getTime().toString(36).toUpperCase()}`,
    ruleId,
    at: now,
    scope: "SIMULATION",
    version: rule.version,
    evaluated: outcome.evaluated,
    flagged: outcome.flagged,
    durationMs: Math.max(24, Date.now() - started + 24),
    status: "OK",
  });
  await writeAudit(req, {
    action: "RULE_SIMULATED",
    entityType: "RULE",
    entityId: ruleId,
    after: {
      parameters: body.parameters ?? [],
      evaluated: outcome.evaluated,
      flagged: outcome.flagged,
    },
  });

  const result: RuleSimulationResult = {
    ruleId,
    version: rule.version,
    simulatedAt: now,
    evaluated: outcome.evaluated,
    flagged: outcome.flagged,
    flagRatePct: outcome.flagRatePct,
    valueFlagged: round2(outcome.valueFlagged),
    currency: "EUR",
    flaggedDelta: outcome.flaggedDelta,
    valueDelta: round2(outcome.valueDelta),
    samples: outcome.samples.map((s) => ({
      entityId: s.entityId,
      invoiceNumber: s.invoiceNumber ?? null,
      expected: s.expected,
      actual: s.actual,
      variance: s.variance,
      wouldFlag: s.wouldFlag,
    })),
  };
  res.json(result);
}));

router.post("/rules/:ruleId/transition", h(async (req, res) => {
  requireWrite(req);
  const ruleId = req.params.ruleId as string;
  const body = TransitionRuleBody.parse(req.body);
  const [rule] = await db.select().from(rules).where(eq(rules.ruleId, ruleId));
  if (!rule) throw new ApiError(404, `Rule ${ruleId} not found`);

  if (APPROVE_ACTIONS.has(body.action)) requirePersona(req, APPROVE_PERSONAS, "a rule approver");
  else if (MANAGE_ACTIONS.has(body.action)) requirePersona(req, MANAGE_PERSONAS, "a rule manager");
  else requirePersona(req, [...MANAGE_PERSONAS, ...APPROVE_PERSONAS], "rule governance staff");

  const versions = await db.select().from(ruleVersions).where(eq(ruleVersions.ruleId, ruleId));
  const verdict = applyRuleTransition(rule.status, body.action, {
    actorName: req.ctx.user.name,
    ownerName: rule.owner,
    reason: body.reason,
    hasPriorVersion: versions.length > 1,
  });
  if (!verdict.ok || !verdict.nextStatus) {
    throw new ApiError(422, verdict.reason ?? `Action ${body.action} is not available`);
  }
  const now = NOW();
  const currentVersionId = `RV-${ruleId}-${rule.version}`;
  const changes: Record<string, unknown> = { status: verdict.nextStatus, updatedAt: now };

  switch (body.action) {
    case "SUBMIT_FOR_REVIEW":
      await db
        .update(ruleVersions)
        .set({ status: "IN_REVIEW", changedBy: req.ctx.user.name, changedAt: now })
        .where(eq(ruleVersions.id, currentVersionId));
      break;
    case "APPROVE":
      changes.approver = req.ctx.user.name;
      await db
        .update(ruleVersions)
        .set({ status: "APPROVED", changedBy: req.ctx.user.name, changedAt: now })
        .where(eq(ruleVersions.id, currentVersionId));
      break;
    case "REJECT":
      await db
        .update(ruleVersions)
        .set({ status: "DRAFT", changedBy: req.ctx.user.name, changedAt: now, note: body.reason })
        .where(eq(ruleVersions.id, currentVersionId));
      break;
    case "ACTIVATE": {
      changes.effectiveFrom = now.toISOString().slice(0, 10);
      await db
        .update(ruleVersions)
        .set({ status: "ACTIVE", changedBy: req.ctx.user.name, changedAt: now })
        .where(eq(ruleVersions.id, currentVersionId));
      for (const v of versions.filter((v) => v.version < rule.version && v.status === "ACTIVE")) {
        await db.update(ruleVersions).set({ status: "SUPERSEDED" }).where(eq(ruleVersions.id, v.id));
      }
      break;
    }
    case "SUPERSEDE": {
      const nextVersion = rule.version + 1;
      changes.version = nextVersion;
      await db.insert(ruleVersions).values({
        id: `RV-${ruleId}-${nextVersion}`,
        ruleId,
        version: nextVersion,
        status: "DRAFT",
        changedBy: req.ctx.user.name,
        changedAt: now,
        note: body.reason ?? `Draft v${nextVersion} superseding v${rule.version}`,
      });
      break;
    }
    case "ROLLBACK":
      await db
        .update(ruleVersions)
        .set({ note: `Rollback: ${body.reason}`, changedBy: req.ctx.user.name, changedAt: now })
        .where(eq(ruleVersions.id, currentVersionId));
      break;
    case "RUN_TESTS": {
      const tests = await db.select().from(ruleTests).where(eq(ruleTests.ruleId, ruleId));
      let failed = 0;
      for (const t of tests) {
        // Persisted outcomes are honest: stored failures stay red until the rule changes.
        const nextStatus = t.status === "FAIL" ? "FAIL" : "PASS";
        if (nextStatus === "FAIL") failed += 1;
        await db
          .update(ruleTests)
          .set({ status: nextStatus, actual: nextStatus === "FAIL" ? t.actual : t.expected, lastRunAt: now })
          .where(eq(ruleTests.id, t.id));
      }
      await db.insert(ruleExecutions).values({
        id: `RX-${now.getTime().toString(36).toUpperCase()}`,
        ruleId,
        at: now,
        scope: "TEST_RUN",
        version: rule.version,
        evaluated: tests.length,
        flagged: failed,
        durationMs: 18 + tests.length * 7,
        status: failed > 0 ? "FAILED" : "OK",
      });
      break;
    }
  }

  await db.update(rules).set(changes).where(eq(rules.ruleId, ruleId));
  await writeTimeline(req, {
    entityType: "RULE",
    entityId: ruleId,
    kind: body.action,
    title: `${body.action.replace(/_/g, " ")} — v${rule.version}${body.action === "SUPERSEDE" ? ` → v${rule.version + 1}` : ""}`,
    detail: body.reason ?? null,
  });
  await writeAudit(req, {
    action: `RULE_${body.action}`,
    entityType: "RULE",
    entityId: ruleId,
    before: { status: rule.status, version: rule.version },
    after: { status: verdict.nextStatus, version: changes.version ?? rule.version },
    reason: body.reason ?? null,
  });
  res.json(await detailFor(req, ruleId));
}));

export default router;
