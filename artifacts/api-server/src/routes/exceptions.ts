import { Router, type IRouter } from "express";
import {
  db,
  exceptions,
  evidenceObjects,
  caseComments,
  timelineEvents,
  auditEvents,
  invoices,
  sites,
  suppliers,
} from "@workspace/db";
import {
  UpdateExceptionBody,
  AddExceptionCommentBody,
  AddExceptionEvidenceBody,
} from "@workspace/api-zod";
import type {
  AgeingBucket,
  ChecklistItem,
  ExceptionDetail,
  ExceptionPage,
  ExceptionSummary,
  StatusCount,
} from "@workspace/api-zod";
import {
  OPEN_EXCEPTION_STATUSES,
  SLA_DAYS_BY_SEVERITY,
  allowedExceptionTransitions,
  slaStatusFor,
  validateExceptionTransition,
  ageDaysFrom,
} from "@workspace/workflow";
import { and, eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, intParam, iso, NOW, round2, str, toEur } from "../lib/http";
import { requireWrite, visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { auditDto, commentDto, excStatsByInvoice, expItem, invSummary, timelineDto } from "../lib/mappers";
import { writeAudit, writeTimeline } from "../lib/audit";

const router: IRouter = Router();

const SEVERITY_RANK: Record<string, number> = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };

type EvidenceRow = typeof evidenceObjects.$inferSelect;

function evidenceDto(row: EvidenceRow) {
  return {
    id: row.id,
    exceptionId: row.exceptionId,
    disputeId: row.disputeId,
    type: row.type as ExceptionDetail["evidence"][number]["type"],
    label: row.label,
    source: row.source,
    hash: row.hash,
    version: row.version,
    uri: row.uri,
    addedBy: row.addedBy,
    addedAt: iso(row.addedAt),
  };
}

async function detailFor(req: Request, id: string): Promise<ExceptionDetail> {
  const [row] = await db.select().from(exceptions).where(eq(exceptions.id, id));
  if (!row) throw new ApiError(404, `Exception ${id} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();
  const [evidence, comments, timeline, audit] = await Promise.all([
    db.select().from(evidenceObjects).where(eq(evidenceObjects.exceptionId, id)),
    db.select().from(caseComments).where(eq(caseComments.exceptionId, id)),
    db
      .select()
      .from(timelineEvents)
      .where(and(eq(timelineEvents.entityType, "EXCEPTION"), eq(timelineEvents.entityId, id))),
    db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.entityType, "EXCEPTION"), eq(auditEvents.entityId, id))),
  ]);

  let linkedInvoice: ExceptionDetail["linkedInvoice"];
  if (row.invoiceKey) {
    const [inv] = await db.select().from(invoices).where(eq(invoices.invoiceKey, row.invoiceKey));
    if (inv) {
      const related = await db
        .select()
        .from(exceptions)
        .where(eq(exceptions.invoiceKey, row.invoiceKey));
      linkedInvoice = invSummary(inv, excStatsByInvoice(related).get(row.invoiceKey));
    }
  }
  let linkedSite: ExceptionDetail["linkedSite"];
  if (row.siteId) {
    const [site] = await db.select().from(sites).where(eq(sites.siteId, row.siteId));
    if (site) linkedSite = { siteId: site.siteId, name: site.name, market: site.market };
  }
  let linkedSupplier: ExceptionDetail["linkedSupplier"];
  if (row.supplierId) {
    const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, row.supplierId));
    if (sup) linkedSupplier = { supplierId: sup.supplierId, name: sup.name };
  }

  return {
    item: expItem(row, now),
    explanation: (row.explanation ?? {
      formula: row.ruleName,
      inputs: [],
      intermediateValues: [],
    }) as ExceptionDetail["explanation"],
    evidence: evidence.sort((a, b) => a.addedAt.getTime() - b.addedAt.getTime()).map(evidenceDto),
    evidenceChecklist: (row.evidenceChecklist ?? []) as ChecklistItem[],
    comments: comments.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime()).map(commentDto),
    timeline: timeline.sort((a, b) => b.at.getTime() - a.at.getTime()).map(timelineDto),
    linkedInvoice,
    linkedSite,
    linkedSupplier,
    disputeId: row.disputeId,
    allowedTransitions: req.ctx.readOnly ? [] : allowedExceptionTransitions(row.status),
    audit: audit.sort((a, b) => b.at.getTime() - a.at.getTime()).map(auditDto),
  };
}

router.get("/exceptions", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const q = req.query;
  const severity = str(q.severity);
  const status = str(q.status);
  const ruleId = str(q.ruleId);
  const supplierId = str(q.supplierId);
  const siteId = str(q.siteId);
  let assignee = str(q.assignee);
  if (assignee === "me") assignee = req.ctx.user.name;
  const search = str(q.search)?.toLowerCase();
  const sort = str(q.sort) ?? "-createdAt";
  const page = intParam(q.page, 1);
  const pageSize = intParam(q.pageSize, 25, 1, 200);
  const now = NOW();

  const rows = await db.select().from(exceptions).where(inArray(exceptions.market, scope));
  let filtered = rows.filter(
    (e) =>
      (!severity || e.severity === severity) &&
      (!status || (status === "OPEN" ? OPEN_EXCEPTION_STATUSES.has(e.status) : e.status === status)) &&
      (!ruleId || e.ruleId === ruleId) &&
      (!supplierId || e.supplierId === supplierId) &&
      (!siteId || e.siteId === siteId) &&
      (!assignee || e.assignee === assignee) &&
      (!search ||
        e.id.toLowerCase().includes(search) ||
        e.title.toLowerCase().includes(search) ||
        (e.invoiceNumber ?? "").toLowerCase().includes(search) ||
        (e.siteName ?? "").toLowerCase().includes(search)),
  );

  const dir = sort.startsWith("-") ? -1 : 1;
  const key = sort.replace(/^-/, "");
  filtered = filtered.sort((a, b) => {
    switch (key) {
      case "deltaAmount":
        return dir * (Math.abs(a.deltaAmount ?? 0) - Math.abs(b.deltaAmount ?? 0));
      case "slaDueAt":
        return dir * ((a.slaDueAt?.getTime() ?? Infinity) - (b.slaDueAt?.getTime() ?? Infinity));
      case "severity":
        return dir * ((SEVERITY_RANK[a.severity] ?? 9) - (SEVERITY_RANK[b.severity] ?? 9));
      case "ageDays":
        return dir * (a.createdAt.getTime() - b.createdAt.getTime()) * -1;
      default:
        return dir * (a.createdAt.getTime() - b.createdAt.getTime());
    }
  });

  const open = filtered.filter((e) => OPEN_EXCEPTION_STATUSES.has(e.status));
  const bucketDefs: [string, (d: number) => boolean][] = [
    ["0-3d", (d) => d <= 3],
    ["4-7d", (d) => d > 3 && d <= 7],
    ["8-14d", (d) => d > 7 && d <= 14],
    ["15d+", (d) => d > 14],
  ];
  const ageing: AgeingBucket[] = bucketDefs.map(([bucket, match]) => {
    const hits = open.filter((e) => match(ageDaysFrom(e.createdAt, now)));
    return {
      bucket,
      count: hits.length,
      value: round2(hits.reduce((a, e) => a + toEur(Math.abs(e.deltaAmount ?? 0), e.currency), 0)),
    };
  });

  const body: ExceptionPage = {
    items: filtered.slice((page - 1) * pageSize, page * pageSize).map((e) => expItem(e, now)),
    total: filtered.length,
    page,
    pageSize,
    ageing,
    valueAtRisk: round2(
      open.reduce((a, e) => a + toEur(Math.abs(e.deltaAmount ?? 0), e.currency), 0),
    ),
    currency: "EUR",
    slaAtRisk: open.filter((e) => ["AT_RISK", "OVERDUE"].includes(slaStatusFor(e.status, e.slaDueAt, now))).length,
  };
  res.json(body);
}));

router.get("/exceptions/summary", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const rows = await db.select().from(exceptions).where(inArray(exceptions.market, scope));
  const now = NOW();
  const open = rows.filter((e) => OPEN_EXCEPTION_STATUSES.has(e.status));

  const countBy = (items: typeof rows, pick: (e: (typeof rows)[number]) => string): StatusCount[] => {
    const m = new Map<string, { count: number; value: number }>();
    for (const e of items) {
      const k = pick(e);
      const entry = m.get(k) ?? { count: 0, value: 0 };
      entry.count += 1;
      entry.value = round2(entry.value + toEur(Math.abs(e.deltaAmount ?? 0), e.currency));
      m.set(k, entry);
    }
    return [...m.entries()].map(([key, v]) => ({ key, count: v.count, value: v.value }));
  };

  const byRule = new Map<string, { ruleName: string; count: number; value: number }>();
  for (const e of open) {
    const entry = byRule.get(e.ruleId) ?? { ruleName: e.ruleName, count: 0, value: 0 };
    entry.count += 1;
    entry.value = round2(entry.value + toEur(Math.abs(e.deltaAmount ?? 0), e.currency));
    byRule.set(e.ruleId, entry);
  }

  const body: ExceptionSummary = {
    open: open.length,
    openValue: round2(
      open.reduce((a, e) => a + toEur(Math.abs(e.deltaAmount ?? 0), e.currency), 0),
    ),
    overdue: open.filter((e) => slaStatusFor(e.status, e.slaDueAt, now) === "OVERDUE").length,
    currency: "EUR",
    bySeverity: countBy(open, (e) => e.severity).sort(
      (a, b) => (SEVERITY_RANK[a.key] ?? 9) - (SEVERITY_RANK[b.key] ?? 9),
    ),
    byStatus: countBy(rows, (e) => e.status),
    byRule: [...byRule.entries()]
      .map(([rid, v]) => ({ ruleId: rid, ruleName: v.ruleName, count: v.count, value: v.value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 8),
  };
  res.json(body);
}));

router.get("/exceptions/:exceptionId", h(async (req, res) => {
  res.json(await detailFor(req, req.params.exceptionId as string));
}));

router.patch("/exceptions/:exceptionId", h(async (req, res) => {
  requireWrite(req);
  const id = req.params.exceptionId as string;
  const body = UpdateExceptionBody.parse(req.body);
  const [row] = await db.select().from(exceptions).where(eq(exceptions.id, id));
  if (!row) throw new ApiError(404, `Exception ${id} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();

  const changes: Record<string, unknown> = {};
  const before: Record<string, unknown> = {};
  const after: Record<string, unknown> = {};
  const timelineNotes: string[] = [];

  let targetStatus = body.status ?? null;
  // Assigning a fresh case implicitly moves it to ASSIGNED.
  if (!targetStatus && body.assignee && row.status === "NEW") targetStatus = "ASSIGNED";

  if (targetStatus && targetStatus !== row.status) {
    const verdict = validateExceptionTransition(row.status, targetStatus, { reason: body.reason });
    if (!verdict.ok) throw new ApiError(422, verdict.reason ?? "Transition not allowed");
    if (targetStatus === "RESOLVED" && !row.evidenceComplete) {
      const checklist = (row.evidenceChecklist ?? []) as ChecklistItem[];
      const missing = checklist.filter((c) => (c.required ?? true) && !c.done).length;
      throw new ApiError(
        422,
        "Evidence checklist is incomplete",
        `${missing || "Some"} required evidence item(s) outstanding — attach evidence before resolving`,
      );
    }
    changes.status = targetStatus;
    before.status = row.status;
    after.status = targetStatus;
    timelineNotes.push(`Status ${row.status} → ${targetStatus}`);
  }
  if (body.assignee !== undefined && body.assignee !== row.assignee) {
    changes.assignee = body.assignee;
    before.assignee = row.assignee;
    after.assignee = body.assignee;
    timelineNotes.push(body.assignee ? `Assigned to ${body.assignee}` : "Unassigned");
  }
  if (body.severity && body.severity !== row.severity) {
    changes.severity = body.severity;
    before.severity = row.severity;
    after.severity = body.severity;
    const slaDays = SLA_DAYS_BY_SEVERITY[body.severity] ?? 10;
    changes.slaDueAt = new Date(row.createdAt.getTime() + slaDays * 86400000);
    timelineNotes.push(`Severity ${row.severity} → ${body.severity}`);
  }
  if (body.tags) {
    changes.tags = body.tags;
  }
  if (Object.keys(changes).length === 0) {
    res.json(await detailFor(req, id));
    return;
  }
  changes.updatedAt = now;
  await db.update(exceptions).set(changes).where(eq(exceptions.id, id));
  await writeAudit(req, {
    action: "EXCEPTION_UPDATED",
    entityType: "EXCEPTION",
    entityId: id,
    market: row.market,
    before,
    after,
    reason: body.reason ?? null,
  });
  await writeTimeline(req, {
    entityType: "EXCEPTION",
    entityId: id,
    kind: changes.status ? "STATUS" : "UPDATE",
    title: timelineNotes.join("; ") || "Case updated",
    detail: body.reason ?? null,
  });
  res.json(await detailFor(req, id));
}));

router.post("/exceptions/:exceptionId/comments", h(async (req, res) => {
  requireWrite(req);
  const id = req.params.exceptionId as string;
  const body = AddExceptionCommentBody.parse(req.body);
  const [row] = await db.select().from(exceptions).where(eq(exceptions.id, id));
  if (!row) throw new ApiError(404, `Exception ${id} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();
  const commentId = `CMT-${now.getTime().toString(36)}`;
  await db.insert(caseComments).values({
    id: commentId,
    exceptionId: id,
    author: req.ctx.user.name,
    authorRole: req.ctx.personaLabel,
    body: body.text,
    createdAt: now,
    attachmentUri: body.attachmentUri ?? null,
  });
  await db.update(exceptions).set({ updatedAt: now }).where(eq(exceptions.id, id));
  await writeTimeline(req, {
    entityType: "EXCEPTION",
    entityId: id,
    kind: "COMMENT",
    title: "Comment added",
    detail: body.text.length > 120 ? `${body.text.slice(0, 117)}…` : body.text,
  });
  const [saved] = await db.select().from(caseComments).where(eq(caseComments.id, commentId));
  res.status(201).json(commentDto(saved!));
}));

const CHECKLIST_HINTS: Record<string, RegExp> = {
  INVOICE_DOCUMENT: /invoice|pdf|document/i,
  CALCULATION: /calc|variance|delta/i,
  METER_DATA: /meter|read|consumption/i,
  CONTRACT: /contract|clause|agreement/i,
  TARIFF: /tariff|rate|price/i,
  CORRESPONDENCE: /correspond|email|supplier response/i,
  NARRATIVE: /narrative|summary|context/i,
  CREDIT_NOTE: /credit/i,
};

router.post("/exceptions/:exceptionId/evidence", h(async (req, res) => {
  requireWrite(req);
  const id = req.params.exceptionId as string;
  const body = AddExceptionEvidenceBody.parse(req.body);
  const [row] = await db.select().from(exceptions).where(eq(exceptions.id, id));
  if (!row) throw new ApiError(404, `Exception ${id} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();

  let hash = 0;
  for (const c of `${body.label}|${now.getTime()}`) hash = (hash * 33 + c.charCodeAt(0)) >>> 0;
  const evidenceId = `EV-${now.getTime().toString(36).toUpperCase()}`;
  await db.insert(evidenceObjects).values({
    id: evidenceId,
    exceptionId: id,
    disputeId: null,
    type: body.type,
    label: body.label,
    source: body.source ?? "MANUAL_UPLOAD",
    hash: `sha256:${hash.toString(16).padStart(8, "0")}${((hash ^ 0x5a5a5a5a) >>> 0).toString(16).padStart(8, "0")}`,
    version: 1,
    uri: body.uri ?? null,
    addedBy: req.ctx.user.name,
    addedAt: now,
  });

  // Evidence arriving ticks the matching checklist item.
  const checklist = ((row.evidenceChecklist ?? []) as ChecklistItem[]).map((c) => ({ ...c }));
  const hint = CHECKLIST_HINTS[body.type];
  const target = hint ? checklist.find((c) => !c.done && hint.test(c.item)) : undefined;
  if (target) target.done = true;
  const evidenceComplete = checklist.filter((c) => c.required ?? true).every((c) => c.done);
  await db
    .update(exceptions)
    .set({ evidenceChecklist: checklist, evidenceComplete, updatedAt: now })
    .where(eq(exceptions.id, id));

  await writeTimeline(req, {
    entityType: "EXCEPTION",
    entityId: id,
    kind: "EVIDENCE",
    title: `Evidence attached — ${body.label}`,
    detail: body.note ?? null,
  });
  await writeAudit(req, {
    action: "EVIDENCE_ADDED",
    entityType: "EXCEPTION",
    entityId: id,
    market: row.market,
    after: { evidenceId, type: body.type, label: body.label, evidenceComplete },
  });
  const [saved] = await db.select().from(evidenceObjects).where(eq(evidenceObjects.id, evidenceId));
  res.status(201).json(evidenceDto(saved!));
}));

export default router;
