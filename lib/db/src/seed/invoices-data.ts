import {
  between,
  daysAgo,
  daysAhead,
  hashOf,
  iso,
  periodBounds,
  round2,
  seasonal,
} from "./helpers";
import { marketComponents, siteSeeds, supplierSeeds, tariffFor, type SiteSeed } from "./suppliers-sites";
import { ruleSeeds } from "./rules-data";

/** How each anomaly manifests on an invoice. */
export type AnomalyKind =
  | "TARIFF_DRIFT"
  | "DUPLICATE"
  | "TAX_VARIANCE"
  | "CONSUMPTION_GAP"
  | "PERIOD_OVERLAP"
  | "CONTROL_VARIANCE"
  | "ESTIMATED_READS"
  | "STANDING_ANOMALY"
  | "CREDIT_LINE"
  | "MISSING_METER"
  | "NETWORK_OUTLIER"
  | "UNIT_MISMATCH";

export interface AnomalyPlan {
  siteIdx: number;
  period: string;
  kind: AnomalyKind;
  excStatus: string;
  severityOverride?: string;
  falsePositiveReason?: string;
  resolutionNote?: string;
}

/**
 * The exception story board (35 cases). siteIdx refers to siteSeeds order:
 * DE sites 0..15 (E.ON = idx%3===0, EnBW = idx%3===1, Vattenfall = idx%3===2),
 * UK sites 16..27 (EDF, BGB, SSE round-robin).
 */
export const anomalyPlans: AnomalyPlan[] = [
  // BRULE-002 tariff drift — E.ON FY27 story (8)
  { siteIdx: 0, period: "2026-04", kind: "TARIFF_DRIFT", excStatus: "IN_DISPUTE" },
  { siteIdx: 3, period: "2026-04", kind: "TARIFF_DRIFT", excStatus: "IN_DISPUTE" },
  { siteIdx: 6, period: "2026-05", kind: "TARIFF_DRIFT", excStatus: "IN_DISPUTE" },
  { siteIdx: 9, period: "2026-05", kind: "TARIFF_DRIFT", excStatus: "IN_DISPUTE" },
  { siteIdx: 12, period: "2026-06", kind: "TARIFF_DRIFT", excStatus: "IN_PROGRESS" },
  { siteIdx: 15, period: "2026-06", kind: "TARIFF_DRIFT", excStatus: "IN_PROGRESS" },
  { siteIdx: 0, period: "2026-07", kind: "TARIFF_DRIFT", excStatus: "PENDING_APPROVAL" },
  { siteIdx: 6, period: "2026-07", kind: "TARIFF_DRIFT", excStatus: "NEW" },
  // BRULE-001 duplicates (2)
  { siteIdx: 19, period: "2026-06", kind: "DUPLICATE", excStatus: "IN_DISPUTE" },
  { siteIdx: 4, period: "2026-02", kind: "DUPLICATE", excStatus: "RESOLVED", resolutionNote: "Duplicate confirmed; second posting blocked and supplier notified." },
  // BRULE-003 tax variance (3)
  { siteIdx: 16, period: "2026-05", kind: "TAX_VARIANCE", excStatus: "IN_DISPUTE" },
  { siteIdx: 22, period: "2026-06", kind: "TAX_VARIANCE", excStatus: "ASSIGNED" },
  { siteIdx: 25, period: "2026-01", kind: "TAX_VARIANCE", excStatus: "RESOLVED", resolutionNote: "Supplier rebilled with corrected VAT treatment." },
  // BRULE-004 consumption gap (6)
  { siteIdx: 7, period: "2026-06", kind: "CONSUMPTION_GAP", excStatus: "ESCALATED" },
  { siteIdx: 10, period: "2026-05", kind: "CONSUMPTION_GAP", excStatus: "IN_PROGRESS" },
  { siteIdx: 17, period: "2026-06", kind: "CONSUMPTION_GAP", excStatus: "ASSIGNED" },
  { siteIdx: 23, period: "2026-07", kind: "CONSUMPTION_GAP", excStatus: "NEW" },
  { siteIdx: 13, period: "2026-03", kind: "CONSUMPTION_GAP", excStatus: "FALSE_POSITIVE", falsePositiveReason: "Sub-meter replacement lag: VEB reading window shifted by 4 days; billed quantity verified against manual read." },
  { siteIdx: 20, period: "2026-04", kind: "CONSUMPTION_GAP", excStatus: "RESOLVED", resolutionNote: "Supplier issued corrected consumption statement." },
  // BRULE-005 overlap (2)
  { siteIdx: 2, period: "2026-05", kind: "PERIOD_OVERLAP", excStatus: "PENDING_INFO" },
  { siteIdx: 26, period: "2026-03", kind: "PERIOD_OVERLAP", excStatus: "RESOLVED", resolutionNote: "Overlap was a rebill of a cancelled line; period register corrected." },
  // BRULE-006 control variance (2)
  { siteIdx: 21, period: "2026-07", kind: "CONTROL_VARIANCE", excStatus: "NEW" },
  { siteIdx: 8, period: "2025-12", kind: "CONTROL_VARIANCE", excStatus: "RESOLVED", resolutionNote: "Rounding cascade in supplier PDF; corrected file reloaded." },
  // BRULE-007 estimated reads (4)
  { siteIdx: 5, period: "2026-06", kind: "ESTIMATED_READS", excStatus: "ASSIGNED" },
  { siteIdx: 18, period: "2026-07", kind: "ESTIMATED_READS", excStatus: "NEW" },
  { siteIdx: 11, period: "2026-05", kind: "ESTIMATED_READS", excStatus: "IN_PROGRESS" },
  { siteIdx: 24, period: "2026-02", kind: "ESTIMATED_READS", excStatus: "RESOLVED", resolutionNote: "Actual reads received; delta below tolerance after re-run." },
  // BRULE-008 standing charge (3)
  { siteIdx: 1, period: "2026-06", kind: "STANDING_ANOMALY", excStatus: "IN_DISPUTE" },
  { siteIdx: 14, period: "2026-04", kind: "STANDING_ANOMALY", excStatus: "FALSE_POSITIVE", falsePositiveReason: "Contract addendum (metering service fee) effective 2026-04 explains uplift; tolerance to be re-baselined." },
  { siteIdx: 27, period: "2026-07", kind: "STANDING_ANOMALY", excStatus: "NEW" },
  // BRULE-009 credit line (1)
  { siteIdx: 4, period: "2026-06", kind: "CREDIT_LINE", excStatus: "NEW" },
  // BRULE-010 missing meter (2)
  { siteIdx: 10, period: "2026-07", kind: "MISSING_METER", excStatus: "ASSIGNED" },
  { siteIdx: 19, period: "2026-04", kind: "MISSING_METER", excStatus: "PENDING_INFO" },
  // BRULE-011 network outlier (1)
  { siteIdx: 25, period: "2026-06", kind: "NETWORK_OUTLIER", excStatus: "ESCALATED" },
  // BRULE-012 unit mismatch (1)
  { siteIdx: 12, period: "2026-01", kind: "UNIT_MISMATCH", excStatus: "RESOLVED", resolutionNote: "Feed mapping corrected; kWh unit enforced on reload." },
];

export const anomalyRule: Record<AnomalyKind, string> = {
  TARIFF_DRIFT: "BRULE-002",
  DUPLICATE: "BRULE-001",
  TAX_VARIANCE: "BRULE-003",
  CONSUMPTION_GAP: "BRULE-004",
  PERIOD_OVERLAP: "BRULE-005",
  CONTROL_VARIANCE: "BRULE-006",
  ESTIMATED_READS: "BRULE-007",
  STANDING_ANOMALY: "BRULE-008",
  CREDIT_LINE: "BRULE-009",
  MISSING_METER: "BRULE-010",
  NETWORK_OUTLIER: "BRULE-011",
  UNIT_MISMATCH: "BRULE-012",
};

interface ConsumptionLookup {
  (siteId: string, period: string): { billedKwh: number; meteredKwh: number | null; estimatedKwh: number | null };
}

export interface Portfolio {
  invoiceRows: any[];
  chargeRows: any[];
  siteLinkRows: any[];
  reconciliationRows: any[];
  reconciliationResultRows: any[];
  exceptionRows: any[];
  commentRows: any[];
  evidenceRows: any[];
  timelineRows: any[];
  docRows: any[];
}

const OWNER_BY_MARKET: Record<string, string> = { DE: "Jonas Weber", UK: "Tom Hardwick" };
const SLA_DAYS: Record<string, number> = { CRITICAL: 3, HIGH: 5, MEDIUM: 10, LOW: 15 };
const SEV_BY_KIND: Partial<Record<AnomalyKind, string>> = {};

function invoiceNumberFor(supplierId: string, period: string, siteIdx: number): string {
  const p = period.replace("-", "");
  const prefix =
    supplierId === "SUP-EON" ? "EON" :
    supplierId === "SUP-ENBW" ? "ENBW" :
    supplierId === "SUP-VATT" ? "VF" :
    supplierId === "SUP-EDF" ? "EDF" :
    supplierId === "SUP-BGB" ? "BGB" : "SSE";
  return `${prefix}-${p}-${String(70000 + siteIdx * 13 + Number(p.slice(4)))}`;
}

/** Periods each site gets an invoice for (~60 invoices total). */
function periodsForSite(idx: number, site: SiteSeed): string[] {
  if (site.status === "DECOMMISSIONED") return ["2026-04"];
  if (site.status === "PENDING") return [];
  const all = ["2026-04", "2026-05", "2026-06", "2026-07"];
  const older = ["2025-12", "2026-01", "2026-02", "2026-03"];
  const picked = [all[idx % 4]!, all[(idx + 2) % 4]!];
  if (idx % 3 === 0) picked.push(older[idx % 4]!);
  // Sites named in anomaly plans must include those periods
  for (const p of anomalyPlans.filter((a) => a.siteIdx === idx)) {
    if (!picked.includes(p.period)) picked.push(p.period);
  }
  return [...new Set(picked)].sort();
}

export function buildPortfolio(consumption: ConsumptionLookup): Portfolio {
  const invoiceRows: any[] = [];
  const chargeRows: any[] = [];
  const siteLinkRows: any[] = [];
  const reconciliationRows: any[] = [];
  const reconciliationResultRows: any[] = [];
  const exceptionRows: any[] = [];
  const commentRows: any[] = [];
  const evidenceRows: any[] = [];
  const timelineRows: any[] = [];
  const docRows: any[] = [];

  let excSeq = 100;
  let tlSeq = 1;
  const tl = (entityType: string, entityId: string, at: Date, kind: string, title: string, actor?: string, detail?: string) => {
    timelineRows.push({ id: `tl-${tlSeq++}`, entityType, entityId, at, actor: actor ?? null, kind, title, detail: detail ?? null });
  };

  for (let siteIdx = 0; siteIdx < siteSeeds.length; siteIdx++) {
    const site = siteSeeds[siteIdx]!;
    const supplier = supplierSeeds.find((s) => s.supplierId === site.supplierIds[0])!;
    const comp = marketComponents[site.market];

    for (const period of periodsForSite(siteIdx, site)) {
      const plans = anomalyPlans.filter((a) => a.siteIdx === siteIdx && a.period === period);
      const kinds = new Set(plans.map((p) => p.kind));
      const bounds = periodBounds(period);
      const tariff = tariffFor(supplier.supplierId, period);
      const cons = consumption(site.siteId, period);

      const invoiceKey = `INV-${site.siteId}-${period.replace("-", "")}`;
      const invoiceNumber = invoiceNumberFor(supplier.supplierId, period, siteIdx);
      const currency = supplier.currency;

      // --- billed quantities and rates (with anomaly injection) ---
      let billedKwh = cons.billedKwh;
      if (kinds.has("CONSUMPTION_GAP")) billedKwh = round2(billedKwh * 1.09);
      const contractRate = tariff.unitRate;
      const billedRate = kinds.has("TARIFF_DRIFT") ? round2(contractRate * 1.024 * 10000) / 10000 : contractRate;

      const commodity = round2(billedKwh * billedRate);
      const expectedCommodity = round2((kinds.has("CONSUMPTION_GAP") ? cons.meteredKwh ?? billedKwh / 1.09 : billedKwh) * contractRate);
      let network = round2(commodity * comp.network * (kinds.has("NETWORK_OUTLIER") ? 1.24 : 1));
      const expectedNetwork = round2(expectedCommodity * comp.network);
      const levy = round2(commodity * comp.levy);
      const expectedLevy = round2(expectedCommodity * comp.levy);
      const standing = round2(comp.standing * (kinds.has("STANDING_ANOMALY") ? 1.35 : 1));
      const expectedStanding = comp.standing;
      const credit = kinds.has("CREDIT_LINE") ? -round2(commodity * 0.06) : 0;

      const net = round2(commodity + network + levy + standing + credit);
      const expectedNet = round2(expectedCommodity + expectedNetwork + expectedLevy + expectedStanding);
      let tax = round2(net * comp.vat);
      if (kinds.has("TAX_VARIANCE")) tax = round2(tax * 1.062);
      const expectedTax = round2(expectedNet * comp.vat);
      let gross = round2(net + tax);
      if (kinds.has("CONTROL_VARIANCE")) gross = round2(gross + 120);
      const expectedTotal = round2(expectedNet + expectedTax);

      const openPlans = plans.filter((p) => !["RESOLVED", "FALSE_POSITIVE"].includes(p.excStatus));
      const inDispute = plans.some((p) => p.excStatus === "IN_DISPUTE");
      const status =
        inDispute ? "IN_DISPUTE" : openPlans.length > 0 ? "EXCEPTION" : "RECONCILED";

      const dqScore = kinds.has("ESTIMATED_READS") || kinds.has("MISSING_METER") ? round2(between(82, 90)) : round2(between(93, 99.5));
      const issueDate = `${bounds.end.slice(0, 8)}${Math.min(28, Number(bounds.end.slice(8)) - 0)}`;
      const source = supplier.supplierId === "SUP-VATT" ? "OCR" : supplier.supplierId === "SUP-EON" ? "SAP" : "STRUCTURED";

      invoiceRows.push({
        invoiceKey,
        invoiceNumber,
        market: site.market,
        supplierId: supplier.supplierId,
        supplierName: supplier.name,
        siteCount: 1,
        periodStart: bounds.start,
        periodEnd: bounds.end,
        issueDate,
        currency,
        netTotal: net,
        taxTotal: tax,
        grossTotal: gross,
        expectedTotal,
        status,
        source,
        invoiceType: kinds.has("CREDIT_LINE") ? "STANDARD" : siteIdx % 11 === 7 && period === "2026-04" ? "ANNUAL" : "STANDARD",
        dqScore,
        uploadId: null,
      });

      // --- charges ---
      const mkCharge = (n: number, chargeType: string, description: string, amount: number, expectedAmount: number | null, quantity: number | null, unit: string | null, rate: number | null, meterId?: string | null) => {
        chargeRows.push({
          chargeKey: `${invoiceKey}-L${n}`,
          invoiceKey,
          siteId: site.siteId,
          siteName: site.name,
          meterId: meterId === undefined ? `${site.siteId}-M1` : meterId,
          tariffCode: chargeType === "COMMODITY" ? tariff.tariffCode : null,
          chargeType,
          description,
          quantity,
          unit,
          rate,
          amount,
          expectedAmount,
          periodStart: bounds.start,
          periodEnd: bounds.end,
        });
      };
      mkCharge(1, "COMMODITY", site.market === "DE" ? "Energielieferung (Arbeitspreis)" : "Electricity supply (unit rate)", commodity, expectedCommodity, billedKwh, kinds.has("UNIT_MISMATCH") ? "MWh" : "kWh", billedRate, kinds.has("MISSING_METER") ? null : undefined);
      mkCharge(2, "NETWORK", site.market === "DE" ? "Netznutzungsentgelt" : "DUoS / network charges", network, expectedNetwork, null, null, null);
      mkCharge(3, "LEVY", site.market === "DE" ? "Umlagen & Konzessionsabgabe" : "Climate Change Levy", levy, expectedLevy, kinds.has("UNIT_MISMATCH") ? billedKwh : null, kinds.has("UNIT_MISMATCH") ? "MWh" : null, null);
      mkCharge(4, "NON_COMMODITY", site.market === "DE" ? "Grundpreis / Messstellenbetrieb" : "Standing charge & metering", standing, expectedStanding, null, null, null);
      if (credit !== 0) mkCharge(5, "OTHER", "Goodwill credit (unreferenced)", credit, 0, null, null, null);
      mkCharge(6, "TAX", site.market === "DE" ? "Umsatzsteuer 19%" : "VAT 20%", tax, expectedTax, null, null, null);

      siteLinkRows.push({
        id: `${invoiceKey}:${site.siteId}`,
        invoiceKey,
        siteId: site.siteId,
        siteName: site.name,
        meterId: kinds.has("MISSING_METER") ? null : `${site.siteId}-M1`,
        identifier: site.identifier,
        identifierType: site.identifierType,
        billedKwh,
        meteredKwh: cons.meteredKwh,
      });

      // --- source document for the invoice ---
      docRows.push({
        id: `DOC-${invoiceKey}`,
        uploadId: null,
        invoiceKey,
        fileName: `${invoiceNumber}.pdf`,
        uri: null,
        mime: "application/pdf",
        pages: 3,
        hash: hashOf(invoiceKey),
        status: "STORED",
        supplierName: supplier.name,
        market: site.market,
        receivedAt: new Date(`${issueDate}T08:10:00Z`),
        extractionStatus: source === "OCR" ? "VALIDATED" : "EXTRACTED",
        lowConfidenceFields: 0,
        discrepancies: [],
        checklist: [],
      });

      // --- invoice timeline ---
      const ingestAt = new Date(`${issueDate}T08:10:00Z`);
      tl("INVOICE", invoiceKey, ingestAt, "INGESTED", "Invoice ingested", "System", `Source ${source}`);
      tl("INVOICE", invoiceKey, new Date(ingestAt.getTime() + 40 * 60000), "VALIDATED", "Validation complete", "System");
      const reconAt = new Date(ingestAt.getTime() + 130 * 60000);
      tl("INVOICE", invoiceKey, reconAt, "RECONCILED", "Reconciliation executed", "Rules Engine", `${plans.length} finding(s)`);

      // --- reconciliation report + results ---
      const activeRules = ruleSeeds.filter((r) => r.status !== "DRAFT");
      const coreRuleIds = new Set(["BRULE-002", "BRULE-003", "BRULE-004", "BRULE-006", ...plans.map((p) => anomalyRule[p.kind])]);
      let passCount = 0;
      let flagCount = 0;
      for (const rule of activeRules.filter((r) => coreRuleIds.has(r.ruleId))) {
        const plan = plans.find((p) => anomalyRule[p.kind] === rule.ruleId);
        const flagged = Boolean(plan);
        if (flagged) flagCount++;
        else passCount++;
        const excId = plan ? `EXC-2026-${String(excSeq + anomalyPlans.indexOf(plan)).padStart(4, "0")}` : null;
        const { expected, actual } = resultValuesFor(rule.ruleId, {
          commodity, expectedCommodity, network, expectedNetwork, tax, expectedTax,
          gross, net, billedKwh, metered: cons.meteredKwh, billedRate, contractRate,
          standing, expectedStanding,
        });
        const variance = expected !== null && actual !== null ? round2(actual - expected) : null;
        reconciliationResultRows.push({
          id: `${invoiceKey}:${rule.ruleId}`,
          invoiceKey,
          ruleId: rule.ruleId,
          ruleName: rule.name,
          ruleVersion: rule.version,
          severity: rule.severity,
          status: flagged ? "FLAG" : "PASS",
          chargeKey: rule.ruleId === "BRULE-002" ? `${invoiceKey}-L1` : null,
          expected,
          actual,
          variance,
          variancePct: expected && variance !== null && expected !== 0 ? round2((variance / expected) * 100) : null,
          tolerance: rule.parameters[0] ? `${rule.parameters[0].label}: ${rule.parameters[0].value}${rule.parameters[0].unit ?? ""}` : null,
          formula: rule.formula,
          inputs: inputsFor(rule.ruleId, { billedRate, contractRate, billedKwh, metered: cons.meteredKwh, net, tax, gross, standing, expectedStanding, vat: comp.vat }),
          intermediateValues: intermediatesFor(rule.ruleId, { expected, actual, variance }),
          message: flagged ? flagMessageFor(plans.find((p) => anomalyRule[p.kind] === rule.ruleId)!.kind, currency) : null,
          exceptionId: excId,
        });
      }

      reconciliationRows.push({
        invoiceKey,
        status: flagCount > 0 ? "FLAG" : "PASS",
        executedAt: reconAt,
        actualTotal: gross,
        expectedTotal,
        variance: round2(gross - expectedTotal),
        variancePct: expectedTotal !== 0 ? round2(((gross - expectedTotal) / expectedTotal) * 100) : 0,
        toleranceBand: "±1.0% of expected total",
        passCount,
        flagCount,
        waterfall: [
          { label: "Actual total", value: gross, kind: "TOTAL" },
          { label: "Expected commodity", value: expectedCommodity, kind: "COMPONENT" },
          { label: "Expected network", value: expectedNetwork, kind: "COMPONENT" },
          { label: "Expected levies", value: expectedLevy, kind: "COMPONENT" },
          { label: "Expected standing", value: expectedStanding, kind: "COMPONENT" },
          { label: "Expected tax", value: expectedTax, kind: "COMPONENT" },
          { label: "Variance", value: round2(gross - expectedTotal), kind: "VARIANCE" },
        ],
        consumptionSeries: [],
        sourceHierarchy: [
          { level: 1, source: "VEB metered reads", quality: cons.meteredKwh ? "GOOD" : "MISSING", used: Boolean(cons.meteredKwh) },
          { level: 2, source: "Supplier estimated reads", quality: cons.estimatedKwh ? "ESTIMATED" : "N/A", used: Boolean(!cons.meteredKwh && cons.estimatedKwh) },
          { level: 3, source: "Billed quantities", quality: "AS_BILLED", used: true },
        ],
        warnings: [
          ...(cons.meteredKwh ? [] : ["Metered reads unavailable for this period; estimated reads used"]),
          ...(kinds.has("MISSING_METER") ? ["Commodity line missing governed meter reference"] : []),
        ],
      });

      // --- exceptions for this invoice ---
      for (const plan of plans) {
        const rule = ruleSeeds.find((r) => r.ruleId === anomalyRule[plan.kind])!;
        const excId = `EXC-2026-${String(excSeq + anomalyPlans.indexOf(plan)).padStart(4, "0")}`;
        const severity = plan.severityOverride ?? rule.severity;
        const detectedAt = reconAt;
        const closed = ["RESOLVED", "FALSE_POSITIVE"].includes(plan.excStatus);
        const { expected, actual } = resultValuesFor(rule.ruleId, {
          commodity, expectedCommodity, network, expectedNetwork, tax, expectedTax,
          gross, net, billedKwh, metered: cons.meteredKwh, billedRate, contractRate,
          standing, expectedStanding,
        });
        const variance = expected !== null && actual !== null ? round2(actual - expected) : round2(gross - expectedTotal);
        const owner = OWNER_BY_MARKET[site.market]!;
        const slaDue = new Date(detectedAt.getTime() + SLA_DAYS[severity]! * 86400000);

        exceptionRows.push({
          id: excId,
          title: excTitleFor(plan.kind, invoiceNumber, site.name),
          ruleId: rule.ruleId,
          ruleName: rule.name,
          ruleVersion: rule.version,
          entityType: "INVOICE",
          entityId: invoiceKey,
          invoiceKey,
          invoiceNumber,
          siteId: site.siteId,
          siteName: site.name,
          supplierId: supplier.supplierId,
          supplierName: supplier.name,
          market: site.market,
          severity,
          status: plan.excStatus,
          owner,
          assignee: closed ? owner : plan.excStatus === "NEW" ? null : owner,
          slaDueAt: slaDue,
          deltaAmount: Math.abs(variance ?? 0),
          currency,
          evidenceComplete: ["IN_DISPUTE", "RESOLVED", "PENDING_APPROVAL"].includes(plan.excStatus),
          createdAt: detectedAt,
          updatedAt: closed ? new Date(detectedAt.getTime() + 5 * 86400000) : daysAgo(1),
          tags: [plan.kind.toLowerCase().replace(/_/g, "-"), site.market.toLowerCase()],
          disputeId: null, // linked later for IN_DISPUTE cases
          explanation: {
            ruleVersion: rule.version,
            formula: rule.formula,
            inputs: inputsFor(rule.ruleId, { billedRate, contractRate, billedKwh, metered: cons.meteredKwh, net, tax, gross, standing, expectedStanding, vat: comp.vat }),
            intermediateValues: intermediatesFor(rule.ruleId, { expected, actual, variance }),
            expected,
            actual,
            variance,
            variancePct: expected && variance !== null && expected !== 0 ? round2((variance / expected) * 100) : null,
            tolerance: rule.parameters[0] ? `${rule.parameters[0].label}: ${rule.parameters[0].value}${rule.parameters[0].unit ?? ""}` : null,
          },
          evidenceChecklist: [
            { item: "Source invoice document", done: true, required: true },
            { item: "Rule calculation extract", done: true, required: true },
            { item: "Contract / tariff reference", done: ["TARIFF_DRIFT", "STANDING_ANOMALY"].includes(plan.kind) ? true : plan.excStatus !== "NEW", required: ["TARIFF_DRIFT", "STANDING_ANOMALY", "TAX_VARIANCE"].includes(plan.kind) },
            { item: "Meter / consumption extract", done: plan.kind === "CONSUMPTION_GAP", required: plan.kind === "CONSUMPTION_GAP" },
          ],
        });

        // evidence objects
        evidenceRows.push({
          id: `${excId}-EV1`,
          exceptionId: excId,
          disputeId: null,
          type: "INVOICE_DOCUMENT",
          label: `${invoiceNumber}.pdf`,
          source: "Document store",
          hash: hashOf(invoiceKey),
          version: 1,
          uri: null,
          addedBy: "System",
          addedAt: detectedAt,
        });
        evidenceRows.push({
          id: `${excId}-EV2`,
          exceptionId: excId,
          disputeId: null,
          type: "CALCULATION",
          label: `${rule.ruleId} calculation extract`,
          source: "Rules Engine",
          hash: hashOf(excId),
          version: rule.version,
          uri: null,
          addedBy: "Rules Engine",
          addedAt: detectedAt,
        });
        if (plan.kind === "CONSUMPTION_GAP") {
          evidenceRows.push({
            id: `${excId}-EV3`,
            exceptionId: excId,
            disputeId: null,
            type: "METER_DATA",
            label: `VEB reads ${site.siteId} ${period}`,
            source: "VEB",
            hash: hashOf(site.siteId + period),
            version: 1,
            uri: null,
            addedBy: "Tom Hardwick",
            addedAt: new Date(detectedAt.getTime() + 86400000),
          });
        }

        // timeline + comments
        tl("EXCEPTION", excId, detectedAt, "DETECTED", `Rule ${rule.ruleId} v${rule.version} flagged`, "Rules Engine");
        tl("INVOICE", invoiceKey, new Date(detectedAt.getTime() + 60000), "EXCEPTION", `Exception ${excId} raised`, "Rules Engine", rule.name);
        if (plan.excStatus !== "NEW") {
          tl("EXCEPTION", excId, new Date(detectedAt.getTime() + 3 * 3600000), "ASSIGNED", `Assigned to ${owner}`, owner);
          commentRows.push({
            id: `${excId}-C1`,
            exceptionId: excId,
            author: owner,
            authorRole: site.market === "DE" ? "Market Energy Manager" : "Energy Analyst",
            body: commentFor(plan.kind),
            createdAt: new Date(detectedAt.getTime() + 5 * 3600000),
            attachmentUri: null,
          });
        }
        if (plan.excStatus === "PENDING_INFO") {
          tl("EXCEPTION", excId, new Date(detectedAt.getTime() + 2 * 86400000), "INFO_REQUESTED", "Information requested from supplier", owner, "Awaiting supplier statement");
        }
        if (plan.excStatus === "ESCALATED") {
          tl("EXCEPTION", excId, new Date(detectedAt.getTime() + 2 * 86400000), "ESCALATED", "Escalated to market lead", owner, "SLA at risk");
        }
        if (closed) {
          const note = plan.falsePositiveReason ?? plan.resolutionNote ?? "Closed";
          tl("EXCEPTION", excId, new Date(detectedAt.getTime() + 5 * 86400000), plan.excStatus === "FALSE_POSITIVE" ? "FALSE_POSITIVE" : "RESOLVED", plan.excStatus === "FALSE_POSITIVE" ? "Closed as false positive" : "Resolved", owner, note);
          commentRows.push({
            id: `${excId}-C2`,
            exceptionId: excId,
            author: owner,
            authorRole: site.market === "DE" ? "Market Energy Manager" : "Energy Analyst",
            body: note,
            createdAt: new Date(detectedAt.getTime() + 5 * 86400000),
            attachmentUri: null,
          });
        }
      }
    }
  }

  // Duplicate journey: clone the flagged UK invoice as an explicit duplicate pair member
  const dupSource = invoiceRows.find((i) => i.invoiceKey === "INV-UK-S004-202606");
  if (dupSource) {
    const dupKey = "INV-UK-S004-202606-DUP";
    invoiceRows.push({
      ...dupSource,
      invoiceKey: dupKey,
      invoiceNumber: `${dupSource.invoiceNumber}-R`,
      status: "EXCEPTION",
      dqScore: 71.5,
    });
    docRows.push({
      id: `DOC-${dupKey}`,
      uploadId: null,
      invoiceKey: dupKey,
      fileName: `${dupSource.invoiceNumber}-resend.pdf`,
      uri: null,
      mime: "application/pdf",
      pages: 3,
      hash: hashOf("INV-UK-S004-202606"), // same content hash: idempotency story
      status: "STORED",
      supplierName: dupSource.supplierName,
      market: "UK",
      receivedAt: daysAgo(18),
      extractionStatus: "EXTRACTED",
      lowConfidenceFields: 0,
      discrepancies: [],
      checklist: [],
    });
    tl("INVOICE", dupKey, daysAgo(18), "INGESTED", "Invoice ingested (duplicate hash detected)", "System", "Matched hash of INV-UK-S004-202606");
  }

  return {
    invoiceRows,
    chargeRows,
    siteLinkRows,
    reconciliationRows,
    reconciliationResultRows,
    exceptionRows,
    commentRows,
    evidenceRows,
    timelineRows,
    docRows,
  };
}

function resultValuesFor(ruleId: string, v: Record<string, number | null>): { expected: number | null; actual: number | null } {
  switch (ruleId) {
    case "BRULE-002":
      return { expected: v.expectedCommodity ?? null, actual: v.commodity ?? null };
    case "BRULE-003":
      return { expected: v.expectedTax ?? null, actual: v.tax ?? null };
    case "BRULE-004":
      return { expected: v.metered ?? null, actual: v.billedKwh ?? null };
    case "BRULE-006":
      return { expected: v.net !== null && v.tax !== null ? round2((v.net as number) + (v.tax as number)) : null, actual: v.gross ?? null };
    case "BRULE-008":
      return { expected: v.expectedStanding ?? null, actual: v.standing ?? null };
    case "BRULE-011":
      return { expected: v.expectedNetwork ?? null, actual: v.network ?? null };
    default:
      return { expected: null, actual: null };
  }
}

function inputsFor(ruleId: string, v: Record<string, number | null>): { name: string; value: string; source?: string | null }[] {
  const f = (n: number | null | undefined, digits = 2) => (n === null || n === undefined ? "—" : n.toFixed(digits));
  switch (ruleId) {
    case "BRULE-002":
      return [
        { name: "billed_rate", value: f(v.billedRate, 4), source: "Invoice line L1" },
        { name: "contract_rate", value: f(v.contractRate, 4), source: "Tariff catalogue" },
        { name: "quantity_kwh", value: f(v.billedKwh, 0), source: "Invoice line L1" },
      ];
    case "BRULE-003":
      return [
        { name: "net_total", value: f(v.net), source: "Invoice header" },
        { name: "tax_total", value: f(v.tax), source: "Invoice header" },
        { name: "vat_rate", value: `${((v.vat ?? 0) * 100).toFixed(0)}%`, source: "Market reference" },
      ];
    case "BRULE-004":
      return [
        { name: "billed_kwh", value: f(v.billedKwh, 0), source: "Invoice site link" },
        { name: "metered_kwh", value: f(v.metered, 0), source: "VEB reads" },
      ];
    case "BRULE-006":
      return [
        { name: "gross_total", value: f(v.gross), source: "Invoice header" },
        { name: "sum_lines", value: f(v.net !== null && v.tax !== null ? round2((v.net as number) + (v.tax as number)) : null), source: "Charge lines" },
      ];
    case "BRULE-008":
      return [
        { name: "standing_charge", value: f(v.standing), source: "Invoice line L4" },
        { name: "contract_standing", value: f(v.expectedStanding), source: "Contract" },
      ];
    default:
      return [
        { name: "invoice_gross", value: f(v.gross), source: "Invoice header" },
      ];
  }
}

function intermediatesFor(_ruleId: string, v: { expected: number | null; actual: number | null; variance: number | null }): { name: string; value: string }[] {
  const out: { name: string; value: string }[] = [];
  if (v.expected !== null) out.push({ name: "expected", value: v.expected.toFixed(2) });
  if (v.actual !== null) out.push({ name: "actual", value: v.actual.toFixed(2) });
  if (v.variance !== null) out.push({ name: "variance", value: v.variance.toFixed(2) });
  if (v.expected && v.variance !== null && v.expected !== 0)
    out.push({ name: "variance_pct", value: `${((v.variance / v.expected) * 100).toFixed(2)}%` });
  return out;
}

function flagMessageFor(kind: AnomalyKind, currency: string): string {
  switch (kind) {
    case "TARIFF_DRIFT": return "Billed unit rate 2.4% above contracted FY27 rate";
    case "DUPLICATE": return "Supplier, period and amount match a previously loaded invoice";
    case "TAX_VARIANCE": return "VAT recomputation differs beyond tolerance";
    case "CONSUMPTION_GAP": return "Billed kWh 9% above VEB metered reads";
    case "PERIOD_OVERLAP": return "Billing period overlaps prior invoice for the same site";
    case "CONTROL_VARIANCE": return `Header total exceeds line sum by 120.00 ${currency}`;
    case "ESTIMATED_READS": return "Estimation share above 25% threshold";
    case "STANDING_ANOMALY": return "Standing charge 35% above contract corridor";
    case "CREDIT_LINE": return "Unreferenced credit line on standard invoice";
    case "MISSING_METER": return "Commodity line missing governed meter reference";
    case "NETWORK_OUTLIER": return "Network charge 24% above trailing median";
    case "UNIT_MISMATCH": return "Charge unit MWh conflicts with market configuration kWh";
  }
}

function excTitleFor(kind: AnomalyKind, invoiceNumber: string, siteName: string): string {
  switch (kind) {
    case "TARIFF_DRIFT": return `Tariff drift on ${invoiceNumber}`;
    case "DUPLICATE": return `Possible duplicate ${invoiceNumber}`;
    case "TAX_VARIANCE": return `VAT variance on ${invoiceNumber}`;
    case "CONSUMPTION_GAP": return `Billed vs metered gap — ${siteName}`;
    case "PERIOD_OVERLAP": return `Overlapping period on ${invoiceNumber}`;
    case "CONTROL_VARIANCE": return `Header/line control break ${invoiceNumber}`;
    case "ESTIMATED_READS": return `Estimated reads above threshold — ${siteName}`;
    case "STANDING_ANOMALY": return `Standing charge anomaly ${invoiceNumber}`;
    case "CREDIT_LINE": return `Unreferenced credit on ${invoiceNumber}`;
    case "MISSING_METER": return `Missing meter reference ${invoiceNumber}`;
    case "NETWORK_OUTLIER": return `Network charge outlier — ${siteName}`;
    case "UNIT_MISMATCH": return `Unit mismatch on ${invoiceNumber}`;
  }
}

function commentFor(kind: AnomalyKind): string {
  switch (kind) {
    case "TARIFF_DRIFT": return "Checked contract schedule — FY27 fixed rate is 0.2745. Drift is consistent across E.ON sites this period; collecting affected invoices for a consolidated dispute.";
    case "DUPLICATE": return "File hash matches the original posting. Blocking payment run and verifying with AP before disposition.";
    case "TAX_VARIANCE": return "VAT recomputation differs; suspect reduced-rate line treated as standard. Requested tax breakdown from supplier.";
    case "CONSUMPTION_GAP": return "VEB interval data shows materially lower consumption. Asking supplier for read history and checking for meter swap.";
    case "PERIOD_OVERLAP": return "Overlap with prior invoice — awaiting supplier confirmation whether this is a rebill.";
    case "CONTROL_VARIANCE": return "Header total does not reconcile to line sum. Original PDF requested for page-level check.";
    case "ESTIMATED_READS": return "Estimation share breaches policy. Chasing actual reads before approving payment.";
    case "STANDING_ANOMALY": return "Standing charge above corridor — verifying whether a contract addendum applies.";
    case "CREDIT_LINE": return "Credit has no dispute or rebill reference; asking supplier to reissue with linkage.";
    case "MISSING_METER": return "Commodity line arrived without MALO/MPAN. Routed to mapping queue for identifier resolution.";
    case "NETWORK_OUTLIER": return "Winter uplift alone does not explain the delta; comparing DNO published rates.";
    case "UNIT_MISMATCH": return "Feed delivered MWh units; mapping fix required before reload.";
  }
}
