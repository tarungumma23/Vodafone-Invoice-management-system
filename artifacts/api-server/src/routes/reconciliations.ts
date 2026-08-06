import { Router, type IRouter } from "express";
import { db, invoices, reconciliations, reconciliationResults, rules } from "@workspace/db";
import { RunReconciliationBody } from "@workspace/api-zod";
import type { ReconciliationReport, ReconciliationResult } from "@workspace/api-zod";
import { effectiveTolerancePct, evaluate } from "@workspace/rules";
import { eq } from "drizzle-orm";
import { ApiError, h, isoOrNull, NOW, round2 } from "../lib/http";
import { requireWrite, assertMarketVisible } from "../middlewares/context";
import { writeAudit, writeTimeline } from "../lib/audit";

const router: IRouter = Router();

async function report(invoiceKey: string): Promise<ReconciliationReport> {
  const [inv] = await db.select().from(invoices).where(eq(invoices.invoiceKey, invoiceKey));
  if (!inv) throw new ApiError(404, `Invoice ${invoiceKey} not found`);
  const [rec] = await db.select().from(reconciliations).where(eq(reconciliations.invoiceKey, invoiceKey));
  if (!rec) throw new ApiError(404, `No reconciliation exists for invoice ${invoiceKey}`);
  const results = await db
    .select()
    .from(reconciliationResults)
    .where(eq(reconciliationResults.invoiceKey, invoiceKey));
  results.sort((a, b) => (a.status === b.status ? a.ruleId.localeCompare(b.ruleId) : a.status === "FLAG" ? -1 : 1));
  return {
    invoiceKey,
    invoiceNumber: inv.invoiceNumber,
    supplierName: inv.supplierName,
    market: inv.market,
    currency: inv.currency,
    status: rec.status,
    executedAt: isoOrNull(rec.executedAt),
    kpis: {
      actualTotal: rec.actualTotal,
      expectedTotal: rec.expectedTotal,
      variance: rec.variance,
      variancePct: rec.variancePct,
      toleranceBand: rec.toleranceBand,
    },
    waterfall: (rec.waterfall ?? []) as ReconciliationReport["waterfall"],
    consumptionSeries: (rec.consumptionSeries ?? []) as ReconciliationReport["consumptionSeries"],
    sourceHierarchy: (rec.sourceHierarchy ?? []) as ReconciliationReport["sourceHierarchy"],
    results: results.map(
      (r): ReconciliationResult => ({
        id: r.id,
        ruleId: r.ruleId,
        ruleName: r.ruleName,
        ruleVersion: r.ruleVersion,
        severity: r.severity,
        status: r.status as ReconciliationResult["status"],
        chargeKey: r.chargeKey,
        expected: r.expected,
        actual: r.actual,
        variance: r.variance,
        variancePct: r.variancePct,
        tolerance: r.tolerance,
        formula: r.formula,
        inputs: (r.inputs ?? []) as ReconciliationResult["inputs"],
        intermediateValues: (r.intermediateValues ?? []) as ReconciliationResult["intermediateValues"],
        message: r.message,
        exceptionId: r.exceptionId,
      }),
    ),
    warnings: rec.warnings ?? [],
  };
}

router.get("/reconciliations/:invoiceKey", h(async (req, res) => {
  const body = await report(req.params.invoiceKey as string);
  assertMarketVisible(req, body.market);
  res.json(body);
}));

router.post("/reconciliations/run", h(async (req, res) => {
  requireWrite(req);
  const input = RunReconciliationBody.parse(req.body);
  const base = await report(input.invoiceKey);
  assertMarketVisible(req, base.market);
  const now = NOW();

  const overrides = input.parameters ?? [];
  if (overrides.length > 0) {
    // What-if run: re-evaluate stored observations against candidate tolerances
    // without persisting, so analysts can test parameters safely.
    const ruleRows = await db.select().from(rules);
    const results = base.results.map((r) => {
      if (r.expected == null || r.actual == null) return r;
      const rule = ruleRows.find((x) => x.ruleId === r.ruleId);
      const tolerance = effectiveTolerancePct(
        (rule?.parameters ?? []) as { name: string; value: number }[],
        overrides,
      );
      const outcome = evaluate(r.expected, r.actual, tolerance.value);
      return {
        ...r,
        status: (outcome.wouldFlag ? "FLAG" : "PASS") as ReconciliationResult["status"],
        variance: outcome.variance,
        variancePct: outcome.variancePct,
        tolerance: `±${tolerance.value}%`,
        message: outcome.wouldFlag
          ? `Would flag at ${tolerance.name}=${tolerance.value}`
          : `Within candidate tolerance ${tolerance.name}=${tolerance.value}`,
      };
    });
    const flagCount = results.filter((r) => r.status === "FLAG").length;
    await writeAudit(req, {
      action: "RECONCILIATION_WHATIF",
      entityType: "INVOICE",
      entityId: input.invoiceKey,
      market: base.market,
      after: { parameters: overrides, flagCount },
      reason: "Parameter what-if (not persisted)",
    });
    res.json({
      ...base,
      executedAt: now.toISOString(),
      results,
      warnings: [
        ...base.warnings,
        "What-if evaluation — stored reconciliation outcome unchanged",
      ],
    });
    return;
  }

  await db
    .update(reconciliations)
    .set({ executedAt: now })
    .where(eq(reconciliations.invoiceKey, input.invoiceKey));
  await writeAudit(req, {
    action: "RECONCILIATION_RUN",
    entityType: "INVOICE",
    entityId: input.invoiceKey,
    market: base.market,
    after: { flagCount: base.results.filter((r) => r.status === "FLAG").length },
  });
  await writeTimeline(req, {
    entityType: "INVOICE",
    entityId: input.invoiceKey,
    kind: "RECONCILIATION",
    title: "Reconciliation re-run",
    detail: `Executed by ${req.ctx.user.name}`,
  });
  const refreshed = await report(input.invoiceKey);
  res.json(refreshed);
}));

export default router;
