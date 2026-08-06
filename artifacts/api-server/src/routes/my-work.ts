import { Router, type IRouter } from "express";
import {
  db,
  exceptions,
  disputes,
  rules,
  sourceDocuments,
  mappingDecisions,
  uploadBatches,
} from "@workspace/db";
import type { MyWorkSummary, WorkItem } from "@workspace/api-zod";
import { OPEN_EXCEPTION_STATUSES, ageDaysFrom, slaStatusFor } from "@workspace/workflow";
import { eq, inArray } from "drizzle-orm";
import { h, NOW, isoOrNull, toEur, round2 } from "../lib/http";
import { expItem } from "../lib/mappers";

const router: IRouter = Router();

router.get("/my-work", h(async (req, res) => {
  const ctx = req.ctx;
  const now = NOW();
  const [excRows, dspRows, ruleRows, docRows, decisionRows, uploadRows] = await Promise.all([
    db.select().from(exceptions).where(inArray(exceptions.market, ctx.markets)),
    db.select().from(disputes).where(inArray(disputes.market, ctx.markets)),
    db.select().from(rules),
    db.select().from(sourceDocuments).where(eq(sourceDocuments.extractionStatus, "IN_VALIDATION")),
    db.select().from(mappingDecisions).where(eq(mappingDecisions.status, "UNRESOLVED")),
    db.select().from(uploadBatches),
  ]);

  const openExc = excRows.filter((e) => OPEN_EXCEPTION_STATUSES.has(e.status));

  const fromException = (e: (typeof excRows)[number]): WorkItem => {
    const item = expItem(e, now);
    return {
      id: e.id,
      kind: "EXCEPTION",
      title: e.title,
      entityType: "EXCEPTION",
      entityId: e.id,
      route: `/exceptions/${e.id}`,
      severity: e.severity,
      status: e.status,
      slaDueAt: item.slaDueAt,
      slaStatus: item.slaStatus,
      ageDays: item.ageDays,
      amount: e.deltaAmount == null ? null : Math.abs(e.deltaAmount),
      currency: e.currency,
      market: e.market,
    };
  };

  const assigned = openExc
    .filter((e) => e.assignee === ctx.user.name)
    .sort((a, b) => (a.slaDueAt?.getTime() ?? Infinity) - (b.slaDueAt?.getTime() ?? Infinity))
    .map(fromException);

  const approvals: WorkItem[] = [];
  if (["FINANCE", "MARKET_MANAGER", "ADMIN"].includes(ctx.persona)) {
    for (const d of dspRows.filter((d) => d.status === "PENDING_APPROVAL")) {
      approvals.push({
        id: d.id,
        kind: "APPROVAL",
        title: `Approve dispute ${d.reference} — ${d.supplierName}`,
        entityType: "DISPUTE",
        entityId: d.id,
        route: `/disputes/${d.id}`,
        severity: null,
        status: d.status,
        slaDueAt: null,
        slaStatus: null,
        ageDays: ageDaysFrom(d.createdAt, now),
        amount: round2(toEur(d.amount, d.currency)),
        currency: "EUR",
        market: d.market,
      });
    }
    for (const e of excRows.filter((e) => e.status === "PENDING_APPROVAL")) {
      approvals.push({ ...fromException(e), kind: "APPROVAL", title: `Approve resolution — ${e.title}` });
    }
  }
  if (["RULE_APPROVER", "ADMIN"].includes(ctx.persona)) {
    for (const r of ruleRows.filter((r) => r.status === "IN_REVIEW")) {
      approvals.push({
        id: r.ruleId,
        kind: "APPROVAL",
        title: `Review rule ${r.ruleId} v${r.version} — ${r.name}`,
        entityType: "RULE",
        entityId: r.ruleId,
        route: `/rules/${r.ruleId}`,
        severity: r.severity,
        status: r.status,
        slaDueAt: null,
        slaStatus: null,
        ageDays: ageDaysFrom(r.updatedAt, now),
        amount: null,
        currency: null,
        market: "ALL",
      });
    }
  }

  const validation: WorkItem[] = [];
  if (["VALIDATOR", "ANALYST", "DATA_STEWARD", "ADMIN"].includes(ctx.persona)) {
    for (const doc of docRows) {
      if (doc.market && !ctx.markets.includes(doc.market)) continue;
      validation.push({
        id: doc.id,
        kind: "VALIDATION",
        title: `Validate extraction — ${doc.fileName}`,
        entityType: "DOCUMENT",
        entityId: doc.id,
        route: `/validation/${doc.id}`,
        severity: doc.lowConfidenceFields > 3 ? "HIGH" : "MEDIUM",
        status: doc.extractionStatus,
        slaDueAt: null,
        slaStatus: null,
        ageDays: ageDaysFrom(doc.receivedAt, now),
        amount: null,
        currency: null,
        market: doc.market ?? "ALL",
      });
    }
  }
  if (["DATA_STEWARD", "ADMIN"].includes(ctx.persona)) {
    const byUpload = new Map<string, number>();
    for (const d of decisionRows) byUpload.set(d.uploadId, (byUpload.get(d.uploadId) ?? 0) + 1);
    for (const [uploadId, count] of byUpload) {
      const upload = uploadRows.find((u) => u.id === uploadId);
      if (upload && !ctx.markets.includes(upload.market)) continue;
      validation.push({
        id: `map-${uploadId}`,
        kind: "MAPPING",
        title: `${count} unresolved identifier${count > 1 ? "s" : ""} — ${upload?.fileName ?? uploadId}`,
        entityType: "UPLOAD",
        entityId: uploadId,
        route: `/mappings/${uploadId}`,
        severity: null,
        status: "UNRESOLVED",
        slaDueAt: null,
        slaStatus: null,
        ageDays: upload ? ageDaysFrom(upload.uploadedAt, now) : 0,
        amount: null,
        currency: null,
        market: upload?.market ?? "ALL",
      });
    }
  }

  const overdue = openExc
    .filter(
      (e) =>
        slaStatusFor(e.status, e.slaDueAt, now) === "OVERDUE" &&
        (e.assignee === ctx.user.name || ["MARKET_MANAGER", "ADMIN"].includes(ctx.persona)),
    )
    .map(fromException);

  const body: MyWorkSummary = {
    counts: {
      assigned: assigned.length,
      approvals: approvals.length,
      validation: validation.length,
      overdue: overdue.length,
    },
    assigned,
    approvals,
    validation,
    overdue,
  };
  res.json(body);
}));

export default router;
