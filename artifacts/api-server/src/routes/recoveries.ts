import { Router, type IRouter } from "express";
import { db, disputes, exceptions, recoveries, suppliers } from "@workspace/db";
import { CreateRecoveryBody, UpdateRecoveryBody } from "@workspace/api-zod";
import type { FunnelStage, RecoveryLedger, RecoverySummary } from "@workspace/api-zod";
import { ageDaysFrom, applyRecoveryAction } from "@workspace/workflow";
import { eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, NOW, round2, str, toEur } from "../lib/http";
import { requireWrite, visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { recoveryDto } from "../lib/mappers";
import { writeAudit, writeTimeline } from "../lib/audit";

const router: IRouter = Router();

const REALISED = new Set(["CONFIRMED", "RECONCILED"]);
const OPEN_DISPUTES = new Set(["DRAFT", "PENDING_APPROVAL", "APPROVED", "SUBMITTED", "SUPPLIER_REVIEW"]);

async function ledgerData(req: Request, market?: string, supplierId?: string) {
  const scope = visibleMarkets(req, market);
  const [excRows, dspRows, recRows] = await Promise.all([
    db.select().from(exceptions).where(inArray(exceptions.market, scope)),
    db.select().from(disputes).where(inArray(disputes.market, scope)),
    db.select().from(recoveries).where(inArray(recoveries.market, scope)),
  ]);
  const exc = excRows.filter((e) => !supplierId || e.supplierId === supplierId);
  const dsp = dspRows.filter((d) => !supplierId || d.supplierId === supplierId);
  const rec = recRows.filter((r) => !supplierId || r.supplierId === supplierId);

  const detected = round2(exc.reduce((a, e) => a + toEur(Math.abs(e.deltaAmount ?? 0), e.currency), 0));
  const disputedRaw = round2(dsp.reduce((a, d) => a + toEur(d.amount, d.currency), 0));
  const disputed = Math.min(disputedRaw, detected);
  const recoveredRaw = round2(
    rec.filter((r) => REALISED.has(r.status)).reduce((a, r) => a + toEur(r.amount, r.currency), 0),
  );
  const recovered = Math.min(recoveredRaw, disputed);
  const openDisputed = round2(
    dsp.filter((d) => OPEN_DISPUTES.has(d.status)).reduce((a, d) => a + toEur(d.amount, d.currency), 0),
  );
  const funnel: FunnelStage[] = [
    { stage: "DETECTED", label: "Detected", count: exc.length, value: detected },
    { stage: "DISPUTED", label: "Disputed", count: dsp.length, value: disputed },
    {
      stage: "RECOVERED",
      label: "Recovered",
      count: rec.filter((r) => REALISED.has(r.status)).length,
      value: recovered,
    },
  ];
  return { exc, dsp, rec, detected, disputed, recovered, openDisputed, funnel };
}

router.get("/recoveries", h(async (req, res) => {
  const { dsp, rec, detected, disputed, recovered, openDisputed, funnel } = await ledgerData(
    req,
    str(req.query.market),
    str(req.query.supplierId),
  );
  const now = NOW();
  const pending = rec.filter((r) => r.status === "PENDING");
  const buckets: [string, (d: number) => boolean][] = [
    ["0-7d", (d) => d <= 7],
    ["8-14d", (d) => d > 7 && d <= 14],
    ["15-30d", (d) => d > 14 && d <= 30],
    ["30d+", (d) => d > 30],
  ];
  const body: RecoveryLedger = {
    kpis: {
      detected,
      disputed,
      recovered,
      openDisputed,
      recoveryRatePct: disputed > 0 ? round2((recovered / disputed) * 100) : 0,
    },
    funnel,
    ageing: buckets.map(([bucket, match]) => {
      const hits = pending.filter((r) => match(ageDaysFrom(r.recordedAt, now)));
      return {
        bucket,
        count: hits.length,
        value: round2(hits.reduce((a, r) => a + toEur(r.amount, r.currency), 0)),
      };
    }),
    items: [...rec].sort((a, b) => b.recordedAt.getTime() - a.recordedAt.getTime()).map(recoveryDto),
    currency: "EUR",
  };
  res.json(body);
}));

router.get("/recoveries/summary", h(async (req, res) => {
  const { detected, disputed, recovered, funnel } = await ledgerData(req, str(req.query.market));
  const body: RecoverySummary = { detected, disputed, recovered, currency: "EUR", funnel };
  res.json(body);
}));

router.post("/recoveries", h(async (req, res) => {
  requireWrite(req);
  const body = CreateRecoveryBody.parse(req.body);
  const [dsp] = await db.select().from(disputes).where(eq(disputes.id, body.disputeId));
  if (!dsp) throw new ApiError(404, `Dispute ${body.disputeId} not found`);
  assertMarketVisible(req, dsp.market);
  const allowedFrom =
    body.outcome === "WRITE_OFF"
      ? ["REJECTED", "CLOSED", "ACCEPTED", "PARTIALLY_ACCEPTED"]
      : ["ACCEPTED", "PARTIALLY_ACCEPTED", "CLOSED"];
  if (!allowedFrom.includes(dsp.status)) {
    throw new ApiError(
      422,
      `A ${body.outcome.toLowerCase().replace("_", " ")} can only be recorded once the supplier outcome is known`,
      `Dispute status is ${dsp.status}`,
    );
  }
  if (body.amount <= 0) throw new ApiError(422, "Recovery amount must be positive");
  if (body.outcome !== "WRITE_OFF" && body.amount > dsp.amount * 1.05) {
    throw new ApiError(422, "Recovery exceeds the disputed amount", `Claim was ${dsp.amount.toFixed(2)} ${dsp.currency}`);
  }
  const now = NOW();
  const existing = await db.select().from(recoveries);
  const id = `REC-2026-${String(existing.length + 1).padStart(3, "0")}`;
  await db.insert(recoveries).values({
    id,
    disputeId: dsp.id,
    disputeReference: dsp.reference,
    supplierId: dsp.supplierId,
    supplierName: dsp.supplierName,
    market: dsp.market,
    outcome: body.outcome,
    amount: body.amount,
    currency: dsp.currency,
    reference: body.reference ?? null,
    status: "PENDING",
    recordedBy: req.ctx.user.name,
    recordedAt: now,
    confirmedBy: null,
    confirmedAt: null,
    notes: body.notes ?? null,
  });
  await writeTimeline(req, {
    entityType: "DISPUTE",
    entityId: dsp.id,
    kind: "RECOVERY",
    title: `${body.outcome.replace("_", " ")} recorded — ${body.amount.toFixed(2)} ${dsp.currency}`,
    detail: body.reference ?? null,
  });
  await writeAudit(req, {
    action: "RECOVERY_RECORDED",
    entityType: "RECOVERY",
    entityId: id,
    market: dsp.market,
    after: { disputeId: dsp.id, outcome: body.outcome, amount: body.amount },
  });
  const [saved] = await db.select().from(recoveries).where(eq(recoveries.id, id));
  res.status(201).json(recoveryDto(saved!));
}));

router.patch("/recoveries/:recoveryId", h(async (req, res) => {
  requireWrite(req);
  const id = req.params.recoveryId as string;
  const body = UpdateRecoveryBody.parse(req.body);
  const [row] = await db.select().from(recoveries).where(eq(recoveries.id, id));
  if (!row) throw new ApiError(404, `Recovery ${id} not found`);
  assertMarketVisible(req, row.market);
  const verdict = applyRecoveryAction(row.status, body.action, {
    amount: body.amount,
    reason: body.reason,
  });
  if (!verdict.ok || !verdict.nextStatus) {
    throw new ApiError(422, verdict.reason ?? `Action ${body.action} is not available`);
  }
  const now = NOW();
  const changes: Record<string, unknown> = { status: verdict.nextStatus };
  if (body.action === "CONFIRM") {
    changes.confirmedBy = req.ctx.user.name;
    changes.confirmedAt = now;
    // Realised value rolls up into the supplier scorecard.
    const [sup] = row.supplierId
      ? await db.select().from(suppliers).where(eq(suppliers.supplierId, row.supplierId))
      : [];
    if (sup) {
      await db
        .update(suppliers)
        .set({ recoveredYtd: round2(sup.recoveredYtd + row.amount) })
        .where(eq(suppliers.supplierId, sup.supplierId));
    }
  }
  if (body.action === "ADJUST" && verdict.amount != null) {
    changes.amount = verdict.amount;
    changes.notes = [row.notes, `Adjusted to ${verdict.amount.toFixed(2)} ${row.currency}: ${body.reason}`]
      .filter(Boolean)
      .join(" | ");
    // If the recovery was already realised, keep the supplier scorecard in step
    // by applying the adjustment delta.
    if (row.status === "CONFIRMED" && row.supplierId) {
      const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, row.supplierId));
      if (sup) {
        await db
          .update(suppliers)
          .set({ recoveredYtd: round2(sup.recoveredYtd + (verdict.amount - row.amount)) })
          .where(eq(suppliers.supplierId, sup.supplierId));
      }
    }
  }
  await db.update(recoveries).set(changes).where(eq(recoveries.id, id));
  await writeAudit(req, {
    action: `RECOVERY_${body.action}`,
    entityType: "RECOVERY",
    entityId: id,
    market: row.market,
    before: { status: row.status, amount: row.amount },
    after: { status: verdict.nextStatus, amount: verdict.amount ?? row.amount },
    reason: body.reason ?? null,
  });
  const [saved] = await db.select().from(recoveries).where(eq(recoveries.id, id));
  res.json(recoveryDto(saved!));
}));

export default router;
