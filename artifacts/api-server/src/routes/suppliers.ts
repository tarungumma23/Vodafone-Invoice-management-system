import { Router, type IRouter } from "express";
import {
  db,
  suppliers,
  tariffs,
  invoices,
  invoiceCharges,
  exceptions,
  disputes,
  recoveries,
} from "@workspace/db";
import type { HeatmapCell, SupplierDetail, SupplierSummary } from "@workspace/api-zod";
import { ageDaysFrom, OPEN_EXCEPTION_STATUSES } from "@workspace/workflow";
import { eq, inArray } from "drizzle-orm";
import { ApiError, GBP_TO_EUR, h, iso, isoOrNull, NOW, round2, str } from "../lib/http";
import { visibleMarkets } from "../middlewares/context";
import { disputeDto, excStatsByInvoice, invSummary } from "../lib/mappers";

const router: IRouter = Router();

const OPEN_DSP = new Set(["DRAFT", "PENDING_APPROVAL", "APPROVED", "SUBMITTED", "SUPPLIER_REVIEW"]);

/** Convert an amount between the two demo currencies at the fixed demo rate. */
function inCcy(amount: number, from: string, to: string): number {
  if (from === to) return amount;
  if (from === "GBP" && to === "EUR") return amount * GBP_TO_EUR;
  if (from === "EUR" && to === "GBP") return amount / GBP_TO_EUR;
  return amount;
}

function supplierSummary(s: typeof suppliers.$inferSelect): SupplierSummary {
  return {
    supplierId: s.supplierId,
    name: s.name,
    markets: s.markets ?? [],
    spendYtd: s.spendYtd,
    invoiceCount: s.invoiceCount,
    exceptionRatePct: s.exceptionRatePct,
    openDisputes: s.openDisputes,
    recoveredYtd: s.recoveredYtd,
    dqScore: s.dqScore,
    currency: s.currency,
  };
}

router.get("/suppliers", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const rows = await db.select().from(suppliers);
  const visible = rows.filter((s) => (s.markets ?? []).some((m) => scope.includes(m)));

  // Stored scorecard fields are global aggregates. Market-bounded personas must
  // only see figures for their own markets, so recompute the additive fields
  // from in-scope source data for suppliers that span additional markets.
  const partial = visible.filter((s) => !(s.markets ?? []).every((m) => scope.includes(m)));
  const overrides = new Map<string, Partial<SupplierSummary>>();
  if (partial.length > 0) {
    const ids = partial.map((s) => s.supplierId);
    const [invRows, dspRows, recRows] = await Promise.all([
      db.select().from(invoices).where(inArray(invoices.supplierId, ids)),
      db.select().from(disputes).where(inArray(disputes.supplierId, ids)),
      db.select().from(recoveries).where(inArray(recoveries.supplierId, ids)),
    ]);
    for (const s of partial) {
      const inv = invRows.filter((i) => i.supplierId === s.supplierId && scope.includes(i.market));
      const dsp = dspRows.filter((d) => d.supplierId === s.supplierId && scope.includes(d.market));
      const rec = recRows.filter((r) => r.supplierId === s.supplierId && scope.includes(r.market));
      overrides.set(s.supplierId, {
        spendYtd: round2(inv.reduce((a, i) => a + inCcy(i.grossTotal, i.currency, s.currency), 0)),
        invoiceCount: inv.length,
        openDisputes: dsp.filter((d) => OPEN_DSP.has(d.status)).length,
        recoveredYtd: round2(
          rec
            .filter((r) => ["CONFIRMED", "RECONCILED"].includes(r.status))
            .reduce((a, r) => a + inCcy(r.amount, r.currency, s.currency), 0),
        ),
      });
    }
  }

  const out = visible
    .map((s) => ({ ...supplierSummary(s), ...(overrides.get(s.supplierId) ?? {}) }))
    .sort((a, b) => b.spendYtd - a.spendYtd);
  res.json(out);
}));

router.get("/suppliers/:supplierId", h(async (req, res) => {
  const supplierId = req.params.supplierId as string;
  const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, supplierId));
  if (!sup) throw new ApiError(404, `Supplier ${supplierId} not found`);
  const scope = visibleMarkets(req, undefined).filter((m) => (sup.markets ?? []).includes(m));
  if (scope.length === 0) {
    throw new ApiError(403, "Out of market scope", `Persona scope: ${req.ctx.markets.join(", ")}`);
  }
  const now = NOW();

  const [invRows, excRows, dspRows, recRows, tariffRows] = await Promise.all([
    db.select().from(invoices).where(eq(invoices.supplierId, supplierId)),
    db.select().from(exceptions).where(eq(exceptions.supplierId, supplierId)),
    db.select().from(disputes).where(eq(disputes.supplierId, supplierId)),
    db.select().from(recoveries).where(eq(recoveries.supplierId, supplierId)),
    db.select().from(tariffs).where(eq(tariffs.supplierId, supplierId)),
  ]);
  const inv = invRows.filter((i) => scope.includes(i.market));
  const exc = excRows.filter((e) => scope.includes(e.market));
  const dsp = dspRows.filter((d) => scope.includes(d.market));
  const rec = recRows.filter((r) => scope.includes(r.market));

  const invoiceKeys = inv.map((i) => i.invoiceKey);
  const charges = invoiceKeys.length
    ? await db.select().from(invoiceCharges).where(inArray(invoiceCharges.invoiceKey, invoiceKeys))
    : [];

  // Cost component trend from charge lines.
  const byPeriod = new Map<string, { commodity: number; nonCommodity: number; taxes: number }>();
  const invByKey = new Map(inv.map((i) => [i.invoiceKey, i]));
  for (const c of charges) {
    const parent = invByKey.get(c.invoiceKey);
    if (!parent) continue;
    const period = parent.periodStart.slice(0, 7);
    const entry = byPeriod.get(period) ?? { commodity: 0, nonCommodity: 0, taxes: 0 };
    if (c.chargeType === "COMMODITY") entry.commodity += c.amount;
    else if (c.chargeType === "TAX") entry.taxes += c.amount;
    else entry.nonCommodity += c.amount;
    byPeriod.set(period, entry);
  }
  const spendTrend = [...byPeriod.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, v]) => ({
      period,
      commodity: round2(v.commodity),
      nonCommodity: round2(v.nonCommodity),
      taxes: round2(v.taxes),
      total: round2(v.commodity + v.nonCommodity + v.taxes),
    }));

  const openExc = exc.filter((e) => OPEN_EXCEPTION_STATUSES.has(e.status));
  const heatmap = new Map<string, HeatmapCell>();
  for (const e of openExc) {
    const key = `${e.market}:${e.ruleId}`;
    const cell =
      heatmap.get(key) ??
      ({ market: e.market, ruleId: e.ruleId, ruleName: e.ruleName, exceptionCount: 0, value: 0 } as HeatmapCell);
    cell.exceptionCount += 1;
    cell.value = round2(cell.value + Math.abs(e.deltaAmount ?? 0));
    heatmap.set(key, cell);
  }

  // Recurring issues with a naive 3-period momentum signal.
  const periods = [...new Set(inv.map((i) => i.periodStart.slice(0, 7)))].sort();
  const recent = new Set(periods.slice(-3));
  const prior = new Set(periods.slice(-6, -3));
  const byRule = new Map<string, { ruleName: string; count: number; value: number; recent: number; prior: number }>();
  for (const e of exc) {
    const entry =
      byRule.get(e.ruleId) ?? { ruleName: e.ruleName, count: 0, value: 0, recent: 0, prior: 0 };
    entry.count += 1;
    entry.value = round2(entry.value + Math.abs(e.deltaAmount ?? 0));
    const period = invByKey.get(e.invoiceKey ?? "")?.periodStart.slice(0, 7);
    if (period && recent.has(period)) entry.recent += 1;
    if (period && prior.has(period)) entry.prior += 1;
    byRule.set(e.ruleId, entry);
  }
  const recurringIssues = [...byRule.entries()]
    .map(([ruleId, v]) => ({
      ruleId,
      ruleName: v.ruleName,
      count: v.count,
      value: v.value,
      trend: (v.recent > v.prior ? "UP" : v.recent < v.prior ? "DOWN" : "FLAT") as SupplierDetail["recurringIssues"][number]["trend"],
    }))
    .sort((a, b) => b.value - a.value);

  const buckets: [string, (d: number) => boolean][] = [
    ["0-14d", (d) => d <= 14],
    ["15-30d", (d) => d > 14 && d <= 30],
    ["31-60d", (d) => d > 30 && d <= 60],
    ["60d+", (d) => d > 60],
  ];
  const openDisputes = dsp.filter((d) => OPEN_DSP.has(d.status));
  const disputeAgeing = buckets.map(([bucket, match]) => {
    const hits = openDisputes.filter((d) => match(ageDaysFrom(d.createdAt, now)));
    return { bucket, count: hits.length, value: round2(hits.reduce((a, d) => a + d.amount, 0)) };
  });

  const stats = excStatsByInvoice(exc);
  // Same scoping rule as the list: never hand global aggregates to a
  // market-bounded persona when the supplier spans out-of-scope markets.
  const fullyVisible = (sup.markets ?? []).every((m) => scope.includes(m));
  const supplierOut = fullyVisible
    ? supplierSummary(sup)
    : {
        ...supplierSummary(sup),
        spendYtd: round2(inv.reduce((a, i) => a + inCcy(i.grossTotal, i.currency, sup.currency), 0)),
        invoiceCount: inv.length,
        openDisputes: dsp.filter((d) => OPEN_DSP.has(d.status)).length,
        recoveredYtd: round2(
          rec
            .filter((r) => ["CONFIRMED", "RECONCILED"].includes(r.status))
            .reduce((a, r) => a + inCcy(r.amount, r.currency, sup.currency), 0),
        ),
      };
  const body: SupplierDetail = {
    supplier: supplierOut,
    contacts: (sup.contacts ?? []) as SupplierDetail["contacts"],
    spendTrend,
    exceptionHeatmap: [...heatmap.values()].sort((a, b) => b.value - a.value),
    recurringIssues,
    disputeAgeing,
    disputes: dsp
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .map((d) => disputeDto(d, now)),
    tariffs: tariffRows
      .filter((t) => scope.includes(t.market))
      .map((t) => ({
        tariffCode: t.tariffCode,
        name: t.name,
        market: t.market,
        effectiveFrom: iso(t.effectiveFrom),
        effectiveTo: isoOrNull(t.effectiveTo),
        unitRate: t.unitRate,
        unit: t.unit,
        status: t.status,
      })),
    invoices: inv
      .sort((a, b) => b.periodStart.localeCompare(a.periodStart))
      .slice(0, 12)
      .map((i) => invSummary(i, stats.get(i.invoiceKey))),
    recoveredValue: round2(
      rec
        .filter((r) => ["CONFIRMED", "RECONCILED"].includes(r.status))
        .reduce((a, r) => a + r.amount, 0),
    ),
    currency: sup.currency,
  };
  res.json(body);
}));

export default router;
