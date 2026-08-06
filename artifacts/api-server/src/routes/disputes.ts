import { Router, type IRouter } from "express";
import {
  db,
  disputes,
  exceptions,
  evidenceObjects,
  evidencePacks,
  reconciliationResults,
  suppliers,
  timelineEvents,
} from "@workspace/db";
import { CreateDisputeBody, UpdateDisputeBody, GenerateEvidencePackBody } from "@workspace/api-zod";
import type {
  CalculationRow,
  Dispute,
  DisputeDetail,
  DisputePackSection,
  EvidencePack,
  PackVersion,
} from "@workspace/api-zod";
import { allowedDisputeActions, applyDisputeAction, validateExceptionTransition } from "@workspace/workflow";
import { and, eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, iso, NOW, round2, str } from "../lib/http";
import { requireWrite, visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { disputeDto, timelineDto } from "../lib/mappers";
import { writeAudit, writeTimeline } from "../lib/audit";

const router: IRouter = Router();

const OPEN_DISPUTE_STATUSES = new Set([
  "DRAFT",
  "PENDING_APPROVAL",
  "APPROVED",
  "SUBMITTED",
  "SUPPLIER_REVIEW",
]);
const APPROVAL_PERSONAS = ["FINANCE", "MARKET_MANAGER", "ADMIN"];

type DisputeRow = typeof disputes.$inferSelect;

async function detailFor(req: Request, row: DisputeRow): Promise<DisputeDetail> {
  const now = NOW();
  const [evidence, timeline] = await Promise.all([
    db.select().from(evidenceObjects).where(eq(evidenceObjects.disputeId, row.id)),
    db
      .select()
      .from(timelineEvents)
      .where(and(eq(timelineEvents.entityType, "DISPUTE"), eq(timelineEvents.entityId, row.id))),
  ]);
  let allowedActions: string[] = [];
  if (!req.ctx.readOnly) {
    allowedActions = allowedDisputeActions(row.status).filter((action) => {
      if (["APPROVE", "REJECT"].includes(action)) {
        if (!APPROVAL_PERSONAS.includes(req.ctx.persona)) return false;
        if (action === "APPROVE" && req.ctx.user.name === row.createdBy) return false;
      }
      return true;
    });
  }
  return {
    dispute: disputeDto(row, now),
    sections: (row.sections ?? []) as DisputePackSection[],
    evidence: evidence.map((e) => ({
      id: e.id,
      exceptionId: e.exceptionId,
      disputeId: e.disputeId,
      type: e.type as DisputeDetail["evidence"][number]["type"],
      label: e.label,
      source: e.source,
      hash: e.hash,
      version: e.version,
      uri: e.uri,
      addedBy: e.addedBy,
      addedAt: iso(e.addedAt),
    })),
    calculationTable: (row.calculationTable ?? []) as CalculationRow[],
    contractualBasis: (row.contractualBasis ?? []) as DisputeDetail["contractualBasis"],
    versions: (row.versions ?? []).map((v) => ({ ...v, changedAt: iso(v.changedAt) })),
    timeline: timeline.sort((a, b) => b.at.getTime() - a.at.getTime()).map(timelineDto),
    allowedActions,
  };
}

router.get("/disputes", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const status = str(req.query.status);
  const supplierId = str(req.query.supplierId);
  const rows = await db.select().from(disputes).where(inArray(disputes.market, scope));
  const now = NOW();
  const out: Dispute[] = rows
    .filter(
      (d) =>
        (!supplierId || d.supplierId === supplierId) &&
        (!status || (status === "OPEN" ? OPEN_DISPUTE_STATUSES.has(d.status) : d.status === status)),
    )
    .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
    .map((d) => disputeDto(d, now));
  res.json(out);
}));

router.get("/disputes/:disputeId", h(async (req, res) => {
  const [row] = await db.select().from(disputes).where(eq(disputes.id, req.params.disputeId as string));
  if (!row) throw new ApiError(404, `Dispute ${req.params.disputeId} not found`);
  assertMarketVisible(req, row.market);
  res.json(await detailFor(req, row));
}));

router.post("/disputes", h(async (req, res) => {
  requireWrite(req);
  const body = CreateDisputeBody.parse(req.body);
  const excRows = await db.select().from(exceptions).where(inArray(exceptions.id, body.exceptionIds));
  if (excRows.length !== body.exceptionIds.length) {
    const found = new Set(excRows.map((e) => e.id));
    const missing = body.exceptionIds.filter((id) => !found.has(id));
    throw new ApiError(404, `Exception(s) not found: ${missing.join(", ")}`);
  }
  for (const e of excRows) assertMarketVisible(req, e.market);
  const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, body.supplierId));
  if (!sup) throw new ApiError(400, `Unknown supplier ${body.supplierId}`);
  const mismatched = excRows.filter((e) => e.supplierId !== body.supplierId);
  if (mismatched.length > 0) {
    throw new ApiError(
      422,
      "All exceptions in a dispute must belong to the disputed supplier",
      `${mismatched.map((e) => e.id).join(", ")} belong(s) to a different supplier`,
    );
  }
  const markets = new Set(excRows.map((e) => e.market));
  if (markets.size > 1) {
    throw new ApiError(422, "A dispute cannot span markets", [...markets].join(", "));
  }
  const alreadyDisputed = excRows.filter((e) => e.disputeId);
  if (alreadyDisputed.length > 0) {
    throw new ApiError(
      422,
      "Exception(s) already linked to a dispute",
      alreadyDisputed.map((e) => `${e.id} → ${e.disputeId}`).join(", "),
    );
  }
  const blocked = excRows.filter(
    (e) => e.status !== "IN_DISPUTE" && !validateExceptionTransition(e.status, "IN_DISPUTE", { reason: "dispute" }).ok,
  );
  if (blocked.length > 0) {
    throw new ApiError(
      422,
      "Exception(s) cannot move to dispute from their current status",
      blocked.map((e) => `${e.id} (${e.status})`).join(", "),
    );
  }

  const now = NOW();
  const existing = await db.select().from(disputes);
  const seq = existing.length + 1;
  const id = `DSP-2026-${String(seq).padStart(3, "0")}`;
  const market = excRows[0]!.market;
  const currency = excRows[0]!.currency;
  const amount = round2(
    body.amount ?? excRows.reduce((a, e) => a + Math.abs(e.deltaAmount ?? 0), 0),
  );

  const resultRows = await db
    .select()
    .from(reconciliationResults)
    .where(inArray(reconciliationResults.exceptionId, body.exceptionIds));
  const calculationTable: CalculationRow[] = excRows.map((e) => {
    const r = resultRows.find((x) => x.exceptionId === e.id);
    const expected = r?.expected ?? 0;
    const actual = r?.actual ?? Math.abs(e.deltaAmount ?? 0);
    return {
      label: `${e.invoiceNumber ?? e.entityId} — ${e.ruleName}`,
      expected: round2(expected),
      actual: round2(actual),
      variance: round2(actual - expected),
    };
  });

  const narrative =
    body.narrative?.trim() ||
    `Recovery claim against ${sup.name} covering ${excRows.length} exception(s) with a combined variance of ${amount.toFixed(2)} ${currency}. Charges deviate from the agreed tariff and contract terms; correction and credit are requested.`;

  const sections: DisputePackSection[] = [
    { id: "sec-summary", title: "Executive summary", kind: "SUMMARY", content: narrative, evidenceIds: [] },
    {
      id: "sec-calc",
      title: "Variance calculation",
      kind: "CALCULATION",
      content: calculationTable
        .map((r) => `${r.label}: expected ${r.expected.toFixed(2)}, billed ${r.actual.toFixed(2)}, variance ${r.variance.toFixed(2)} ${currency}`)
        .join("\n"),
      evidenceIds: [],
    },
    {
      id: "sec-evidence",
      title: "Evidence register",
      kind: "EVIDENCE",
      content: "Evidence objects inherited from the linked exception cases; see attachments.",
      evidenceIds: [],
    },
    {
      id: "sec-contract",
      title: "Contractual basis",
      kind: "CONTRACT",
      content: "Framework agreement pricing schedule and change-control clauses apply to the disputed charges.",
      evidenceIds: [],
    },
  ];
  const contractualBasis = [
    {
      clause: "§4.2 Pricing schedule",
      description: "Unit rates must follow the agreed tariff annex; deviations require prior written notice.",
    },
    {
      clause: "§7.3 Billing corrections",
      description: "Verified billing errors are corrected by credit note within 30 days of substantiation.",
    },
  ];
  const versions = [
    { version: 1, changedBy: req.ctx.user.name, changedAt: now.toISOString(), note: "Pack created" },
  ];

  // Dispute + exception links + supplier counter must land together —
  // a partial write here would surface a dispute with missing links.
  await db.transaction(async (tx) => {
    await tx.insert(disputes).values({
      id,
      reference: id,
      supplierId: sup.supplierId,
      supplierName: sup.name,
      market,
      status: "DRAFT",
      amount,
      currency,
      exceptionIds: body.exceptionIds,
      narrative,
      packVersion: 1,
      createdBy: req.ctx.user.name,
      createdAt: now,
      submittedAt: null,
      respondedAt: null,
      supplierResponse: null,
      responseAmount: null,
      approvals: [],
      sections,
      calculationTable,
      contractualBasis,
      versions,
    });
    for (const e of excRows) {
      await tx
        .update(exceptions)
        .set({ status: "IN_DISPUTE", disputeId: id, updatedAt: now })
        .where(eq(exceptions.id, e.id));
      // Exception evidence rides along into the dispute pack.
      await tx
        .update(evidenceObjects)
        .set({ disputeId: id })
        .where(eq(evidenceObjects.exceptionId, e.id));
    }
    await tx
      .update(suppliers)
      .set({ openDisputes: sup.openDisputes + 1 })
      .where(eq(suppliers.supplierId, sup.supplierId));
  });

  // Observability writes follow the domain commit.
  for (const e of excRows) {
    await writeTimeline(req, {
      entityType: "EXCEPTION",
      entityId: e.id,
      kind: "STATUS",
      title: `Escalated into dispute ${id}`,
      detail: `Status ${e.status} → IN_DISPUTE`,
    });
  }
  await writeTimeline(req, {
    entityType: "DISPUTE",
    entityId: id,
    kind: "CREATED",
    title: `Dispute created with ${excRows.length} linked exception(s)`,
    detail: `Claim value ${amount.toFixed(2)} ${currency}`,
  });
  await writeAudit(req, {
    action: "DISPUTE_CREATED",
    entityType: "DISPUTE",
    entityId: id,
    market,
    after: { supplierId: sup.supplierId, amount, exceptionIds: body.exceptionIds },
  });

  const [saved] = await db.select().from(disputes).where(eq(disputes.id, id));
  res.status(201).json(await detailFor(req, saved!));
}));

router.patch("/disputes/:disputeId", h(async (req, res) => {
  requireWrite(req);
  const id = req.params.disputeId as string;
  const body = UpdateDisputeBody.parse(req.body);
  const [row] = await db.select().from(disputes).where(eq(disputes.id, id));
  if (!row) throw new ApiError(404, `Dispute ${id} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();

  if (body.narrative != null && body.narrative !== row.narrative) {
    if (!["DRAFT", "PENDING_APPROVAL"].includes(row.status)) {
      throw new ApiError(422, "The narrative can only be edited before submission");
    }
    const sections = ((row.sections ?? []) as DisputePackSection[]).map((s) =>
      s.kind === "SUMMARY" ? { ...s, content: body.narrative! } : s,
    );
    await db.update(disputes).set({ narrative: body.narrative, sections }).where(eq(disputes.id, id));
    await writeAudit(req, {
      action: "DISPUTE_NARRATIVE_UPDATED",
      entityType: "DISPUTE",
      entityId: id,
      market: row.market,
      before: { narrative: row.narrative },
      after: { narrative: body.narrative },
    });
  }

  if (body.action) {
    if (["APPROVE", "REJECT"].includes(body.action) && !APPROVAL_PERSONAS.includes(req.ctx.persona)) {
      throw new ApiError(403, "Only Finance or a market manager can decide approvals");
    }
    const verdict = applyDisputeAction(row.status, body.action, {
      actorName: req.ctx.user.name,
      createdBy: row.createdBy,
      reason: body.reason,
      responseAmount: body.responseAmount,
      amount: row.amount,
    });
    if (!verdict.ok || !verdict.nextStatus) {
      throw new ApiError(422, verdict.reason ?? `Action ${body.action} is not available`);
    }
    const next = verdict.nextStatus;
    const changes: Record<string, unknown> = { status: next };
    let approvals = (row.approvals ?? []) as {
      id: string;
      role: string;
      decision: string;
      approver?: string | null;
      reason?: string | null;
      decidedAt?: string | null;
      conflictNote?: string | null;
    }[];

    switch (body.action) {
      case "SUBMIT_FOR_APPROVAL": {
        approvals = [
          ...approvals,
          {
            id: `APR-${now.getTime().toString(36)}`,
            role: "FINANCE",
            decision: "PENDING",
            approver: null,
            reason: null,
            decidedAt: null,
            conflictNote:
              req.ctx.persona === "FINANCE"
                ? "Submitted by the Finance role holder — a second approver must decide"
                : null,
          },
        ];
        changes.approvals = approvals;
        break;
      }
      case "APPROVE":
      case "REJECT": {
        const pendingIdx = approvals.findIndex((a) => a.decision === "PENDING");
        if (pendingIdx >= 0) {
          approvals = approvals.map((a, i) =>
            i === pendingIdx
              ? {
                  ...a,
                  decision: body.action === "APPROVE" ? "APPROVED" : "REJECTED",
                  approver: req.ctx.user.name,
                  reason: body.reason ?? null,
                  decidedAt: now.toISOString(),
                }
              : a,
          );
          changes.approvals = approvals;
        }
        break;
      }
      case "SUBMIT_TO_SUPPLIER":
        changes.submittedAt = now;
        break;
      case "RECORD_RESPONSE":
        changes.respondedAt = now;
        changes.supplierResponse = body.responseNote ?? row.supplierResponse;
        changes.responseAmount = body.responseAmount ?? null;
        break;
      case "CLOSE":
        break;
    }

    const resolvesLinked =
      body.action === "CLOSE" && ["ACCEPTED", "PARTIALLY_ACCEPTED"].includes(row.status);
    const linkedToResolve = resolvesLinked
      ? (await db.select().from(exceptions).where(eq(exceptions.disputeId, id))).filter(
          (e) => e.status === "IN_DISPUTE",
        )
      : [];

    // Status change, supplier counter, and linked-exception resolution are one
    // domain fact — commit them atomically.
    await db.transaction(async (tx) => {
      await tx.update(disputes).set(changes).where(eq(disputes.id, id));

      // Keep the supplier's open-dispute counter honest.
      const wasOpen = OPEN_DISPUTE_STATUSES.has(row.status);
      const isOpen = OPEN_DISPUTE_STATUSES.has(next);
      if (wasOpen !== isOpen) {
        const [sup] = await tx.select().from(suppliers).where(eq(suppliers.supplierId, row.supplierId));
        if (sup) {
          await tx
            .update(suppliers)
            .set({ openDisputes: Math.max(0, sup.openDisputes + (isOpen ? 1 : -1)) })
            .where(eq(suppliers.supplierId, sup.supplierId));
        }
      }

      for (const e of linkedToResolve) {
        await tx
          .update(exceptions)
          .set({ status: "RESOLVED", updatedAt: now })
          .where(eq(exceptions.id, e.id));
      }
    });

    for (const e of linkedToResolve) {
      await writeTimeline(req, {
        entityType: "EXCEPTION",
        entityId: e.id,
        kind: "STATUS",
        title: `Resolved via dispute ${id}`,
        detail: "Supplier accepted the claim",
      });
    }

    const titles: Record<string, string> = {
      SUBMIT_FOR_APPROVAL: "Submitted for internal approval",
      APPROVE: "Pack approved (four-eyes satisfied)",
      REJECT: "Approval rejected — returned to draft",
      SUBMIT_TO_SUPPLIER: "Submitted to supplier",
      RECORD_RESPONSE: `Supplier response recorded${body.responseAmount != null ? ` — ${body.responseAmount.toFixed(2)} ${row.currency}` : ""}`,
      CLOSE: "Dispute closed",
    };
    await writeTimeline(req, {
      entityType: "DISPUTE",
      entityId: id,
      kind: body.action,
      title: titles[body.action] ?? body.action,
      detail: body.reason ?? body.responseNote ?? null,
    });
    await writeAudit(req, {
      action: `DISPUTE_${body.action}`,
      entityType: "DISPUTE",
      entityId: id,
      market: row.market,
      before: { status: row.status },
      after: { status: next, responseAmount: body.responseAmount ?? undefined },
      reason: body.reason ?? null,
    });
  }

  const [saved] = await db.select().from(disputes).where(eq(disputes.id, id));
  res.json(await detailFor(req, saved!));
}));

router.post("/evidence-packs", h(async (req, res) => {
  requireWrite(req);
  const body = GenerateEvidencePackBody.parse(req.body);
  const [row] = await db.select().from(disputes).where(eq(disputes.id, body.disputeId));
  if (!row) throw new ApiError(404, `Dispute ${body.disputeId} not found`);
  assertMarketVisible(req, row.market);
  const now = NOW();
  const version = row.packVersion + 1;
  const evidence = await db.select().from(evidenceObjects).where(eq(evidenceObjects.disputeId, row.id));
  const sections = (row.sections ?? []) as DisputePackSection[];
  const packId = `EP-${now.getTime().toString(36).toUpperCase()}`;
  const pack = {
    id: packId,
    disputeId: row.id,
    version,
    generatedBy: req.ctx.user.name,
    generatedAt: now,
    sectionCount: sections.length,
    evidenceCount: evidence.length,
    uri: `/packs/${row.id.toLowerCase()}-v${version}.pdf`,
  };
  await db.insert(evidencePacks).values(pack);
  const versions = [
    ...(row.versions ?? []),
    {
      version,
      changedBy: req.ctx.user.name,
      changedAt: now.toISOString(),
      note: body.note ?? `Pack v${version} generated`,
    },
  ];
  await db.update(disputes).set({ packVersion: version, versions }).where(eq(disputes.id, row.id));
  await writeTimeline(req, {
    entityType: "DISPUTE",
    entityId: row.id,
    kind: "PACK",
    title: `Evidence pack v${version} generated`,
    detail: `${sections.length} sections, ${evidence.length} evidence objects`,
  });
  await writeAudit(req, {
    action: "EVIDENCE_PACK_GENERATED",
    entityType: "DISPUTE",
    entityId: row.id,
    market: row.market,
    after: { version, sectionCount: sections.length, evidenceCount: evidence.length },
  });
  const out: EvidencePack = { ...pack, generatedAt: now };
  res.status(201).json(out);
}));

export default router;
