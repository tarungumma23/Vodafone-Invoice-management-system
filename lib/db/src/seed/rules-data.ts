import { daysAgo, iso } from "./helpers";

export interface RuleSeed {
  ruleId: string;
  name: string;
  description: string;
  category: string;
  formula: string;
  severity: string;
  status: string;
  version: number;
  owner: string;
  approver: string | null;
  parameters: { name: string; label: string; value: number; unit?: string | null }[];
  inputs: string[];
  effectiveFrom: string | null;
}

export const ruleSeeds: RuleSeed[] = [
  {
    ruleId: "BRULE-001",
    name: "Duplicate invoice detection",
    description: "Flags invoices whose supplier, site scope, period and amount match an already-loaded invoice, or whose file hash was seen before.",
    category: "BILLING",
    formula: "duplicate := exists(prior) where supplier_id = prior.supplier_id and period = prior.period and abs(gross_total - prior.gross_total) <= amount_tolerance",
    severity: "CRITICAL",
    status: "ACTIVE",
    version: 3,
    owner: "Aisha Khan",
    approver: "David Okafor",
    parameters: [{ name: "amount_tolerance", label: "Amount tolerance", value: 0.5, unit: "EUR" }],
    inputs: ["invoice.supplier_id", "invoice.period", "invoice.gross_total", "upload.file_hash"],
    effectiveFrom: "2025-10-01",
  },
  {
    ruleId: "BRULE-002",
    name: "Tariff rate drift vs contract",
    description: "Compares billed commodity unit rate against the contracted tariff rate effective for the billing period.",
    category: "COST",
    formula: "drift_pct := (billed_rate - contract_rate) / contract_rate * 100; flag when abs(drift_pct) > rate_tolerance_pct",
    severity: "HIGH",
    status: "ACTIVE",
    version: 4,
    owner: "Aisha Khan",
    approver: "David Okafor",
    parameters: [{ name: "rate_tolerance_pct", label: "Rate tolerance", value: 1.5, unit: "%" }],
    inputs: ["charge.rate", "tariff.unit_rate", "charge.quantity"],
    effectiveFrom: "2026-04-01",
  },
  {
    ruleId: "BRULE-003",
    name: "Tax and VAT variance",
    description: "Recomputes expected VAT from net taxable base and market VAT rate; flags variance beyond tolerance.",
    category: "TAX",
    formula: "expected_tax := net_total * vat_rate(market); flag when abs(tax_total - expected_tax) > tax_tolerance",
    severity: "HIGH",
    status: "ACTIVE",
    version: 2,
    owner: "Aisha Khan",
    approver: "David Okafor",
    parameters: [{ name: "tax_tolerance", label: "Tax tolerance", value: 2, unit: "EUR" }],
    inputs: ["invoice.net_total", "invoice.tax_total", "market.vat_rate"],
    effectiveFrom: "2025-11-01",
  },
  {
    ruleId: "BRULE-004",
    name: "Billed vs metered consumption",
    description: "Compares billed kWh with metered (or estimated) kWh from VEB for the same site and period.",
    category: "CONSUMPTION",
    formula: "gap_pct := (billed_kwh - metered_kwh) / metered_kwh * 100; flag when abs(gap_pct) > consumption_tolerance_pct",
    severity: "HIGH",
    status: "ACTIVE",
    version: 3,
    owner: "Tom Hardwick",
    approver: "David Okafor",
    parameters: [{ name: "consumption_tolerance_pct", label: "Consumption tolerance", value: 4, unit: "%" }],
    inputs: ["invoice_site.billed_kwh", "consumption.metered_kwh"],
    effectiveFrom: "2025-09-15",
  },
  {
    ruleId: "BRULE-005",
    name: "Overlapping billing period",
    description: "Detects a billing period overlapping a previously billed period for the same site and supplier.",
    category: "PERIOD",
    formula: "overlap_days := overlap(period, prior.period); flag when overlap_days > max_overlap_days",
    severity: "MEDIUM",
    status: "ACTIVE",
    version: 2,
    owner: "Aisha Khan",
    approver: "David Okafor",
    parameters: [{ name: "max_overlap_days", label: "Max overlap", value: 0, unit: "days" }],
    inputs: ["invoice.period_start", "invoice.period_end", "prior_invoice.period_end"],
    effectiveFrom: "2025-12-01",
  },
  {
    ruleId: "BRULE-006",
    name: "Header vs line-sum control",
    description: "Control total: invoice gross must equal the sum of charge lines within tolerance.",
    category: "LEDGER",
    formula: "control_variance := gross_total - sum(charge.amount); flag when abs(control_variance) > control_tolerance",
    severity: "CRITICAL",
    status: "ACTIVE",
    version: 2,
    owner: "Lena Fischer",
    approver: "David Okafor",
    parameters: [{ name: "control_tolerance", label: "Control tolerance", value: 0.05, unit: "EUR" }],
    inputs: ["invoice.gross_total", "sum(charge.amount)"],
    effectiveFrom: "2025-09-01",
  },
  {
    ruleId: "BRULE-007",
    name: "Estimated reads above threshold",
    description: "Flags invoices billed on estimated reads when estimation share exceeds the allowed threshold.",
    category: "DATA_QUALITY",
    formula: "est_share_pct := estimated_kwh / billed_kwh * 100; flag when est_share_pct > estimation_threshold_pct",
    severity: "MEDIUM",
    status: "ACTIVE",
    version: 1,
    owner: "Sofia Lindqvist",
    approver: "David Okafor",
    parameters: [{ name: "estimation_threshold_pct", label: "Estimation threshold", value: 25, unit: "%" }],
    inputs: ["consumption.estimated_kwh", "invoice_site.billed_kwh"],
    effectiveFrom: "2026-01-01",
  },
  {
    ruleId: "BRULE-008",
    name: "Standing charge anomaly",
    description: "Standing/fixed charge outside the expected monthly corridor for the contract.",
    category: "COST",
    formula: "flag when standing_charge > expected_standing * (1 + standing_tolerance_pct/100)",
    severity: "MEDIUM",
    status: "ACTIVE",
    version: 2,
    owner: "Tom Hardwick",
    approver: "David Okafor",
    parameters: [{ name: "standing_tolerance_pct", label: "Standing tolerance", value: 10, unit: "%" }],
    inputs: ["charge.amount[type=NON_COMMODITY]", "contract.standing_charge"],
    effectiveFrom: "2025-10-01",
  },
  {
    ruleId: "BRULE-009",
    name: "Unexpected credit line",
    description: "Credit lines on standard invoices require linkage to a known dispute or rebill reference.",
    category: "BILLING",
    formula: "flag when charge.amount < 0 and invoice.type = STANDARD and not linked(credit_reference)",
    severity: "LOW",
    status: "ACTIVE",
    version: 1,
    owner: "Lena Fischer",
    approver: "David Okafor",
    parameters: [],
    inputs: ["charge.amount", "invoice.invoice_type", "credit_reference"],
    effectiveFrom: "2026-02-01",
  },
  {
    ruleId: "BRULE-010",
    name: "Missing meter reference",
    description: "Every commodity charge must resolve to a governed VEB meter identifier (MALO/MPAN).",
    category: "DATA_QUALITY",
    formula: "flag when charge.type = COMMODITY and meter_id is null",
    severity: "MEDIUM",
    status: "ACTIVE",
    version: 2,
    owner: "Sofia Lindqvist",
    approver: "David Okafor",
    parameters: [],
    inputs: ["charge.meter_id", "charge.charge_type"],
    effectiveFrom: "2025-09-01",
  },
  {
    ruleId: "BRULE-011",
    name: "Network charge outlier",
    description: "Network/grid charges outside the seasonal corridor versus trailing 6-month median for the site.",
    category: "COST",
    formula: "flag when network_charge > median6(network_charge) * (1 + network_tolerance_pct/100)",
    severity: "MEDIUM",
    status: "IN_REVIEW",
    version: 3,
    owner: "Aisha Khan",
    approver: null,
    parameters: [{ name: "network_tolerance_pct", label: "Network tolerance", value: 18, unit: "%" }],
    inputs: ["charge.amount[type=NETWORK]", "history.network_median"],
    effectiveFrom: null,
  },
  {
    ruleId: "BRULE-012",
    name: "Currency and unit consistency",
    description: "Charge currency and unit must match the market and contract configuration.",
    category: "DATA_QUALITY",
    formula: "flag when charge.currency != market.currency or charge.unit not in allowed_units",
    severity: "LOW",
    status: "ACTIVE",
    version: 1,
    owner: "Sofia Lindqvist",
    approver: "David Okafor",
    parameters: [],
    inputs: ["charge.unit", "invoice.currency", "market.currency"],
    effectiveFrom: "2025-09-01",
  },
  {
    ruleId: "BRULE-013",
    name: "Late invoice submission",
    description: "Draft: flags invoices issued more than N days after period end (supplier SLA breach candidate).",
    category: "PERIOD",
    formula: "lag_days := issue_date - period_end; flag when lag_days > max_issue_lag_days",
    severity: "LOW",
    status: "DRAFT",
    version: 1,
    owner: "Aisha Khan",
    approver: null,
    parameters: [{ name: "max_issue_lag_days", label: "Max issue lag", value: 21, unit: "days" }],
    inputs: ["invoice.issue_date", "invoice.period_end"],
    effectiveFrom: null,
  },
];

export function ruleVersionRows() {
  const rows: {
    id: string;
    ruleId: string;
    version: number;
    status: string;
    changedBy: string;
    changedAt: Date;
    note: string | null;
  }[] = [];
  for (const r of ruleSeeds) {
    for (let v = 1; v <= r.version; v++) {
      const isCurrent = v === r.version;
      rows.push({
        id: `${r.ruleId}:v${v}`,
        ruleId: r.ruleId,
        version: v,
        status: isCurrent ? r.status : "SUPERSEDED",
        changedBy: r.owner,
        changedAt: daysAgo(340 - v * 60),
        note:
          v === 1
            ? "Initial version"
            : v === r.version && r.status === "IN_REVIEW"
              ? "Tolerance re-baselined after false-positive review"
              : `Parameter adjustment v${v}`,
      });
    }
  }
  return rows;
}

export function ruleTestRows() {
  const mk = (
    ruleId: string,
    name: string,
    inputs: { name: string; value: string }[],
    expected: string,
    pass = true,
  ) => ({
    id: `${ruleId}-T${name.length}${inputs.length}${Math.floor(Math.random() * 0) || ""}-${name.replace(/[^a-z0-9]+/gi, "").slice(0, 10)}`,
    ruleId,
    name,
    inputs,
    expected,
    actual: pass ? expected : expected === "FLAG" ? "PASS" : "FLAG",
    status: pass ? "PASS" : "FAIL",
    lastRunAt: daysAgo(2),
  });
  return [
    mk("BRULE-001", "Same supplier, period and amount", [
      { name: "gross_total", value: "18,442.10" },
      { name: "prior.gross_total", value: "18,442.10" },
    ], "FLAG"),
    mk("BRULE-001", "Amount differs beyond tolerance", [
      { name: "gross_total", value: "18,442.10" },
      { name: "prior.gross_total", value: "17,998.00" },
    ], "PASS"),
    mk("BRULE-002", "Drift 2.4% above contract", [
      { name: "billed_rate", value: "0.2811" },
      { name: "contract_rate", value: "0.2745" },
    ], "FLAG"),
    mk("BRULE-002", "Drift within 1.5% tolerance", [
      { name: "billed_rate", value: "0.2760" },
      { name: "contract_rate", value: "0.2745" },
    ], "PASS"),
    mk("BRULE-003", "VAT recomputation mismatch", [
      { name: "net_total", value: "12,000.00" },
      { name: "tax_total", value: "2,375.00" },
      { name: "vat_rate", value: "19%" },
    ], "FLAG"),
    mk("BRULE-004", "Billed 9% above metered", [
      { name: "billed_kwh", value: "64,120" },
      { name: "metered_kwh", value: "58,830" },
    ], "FLAG"),
    mk("BRULE-004", "Billed within 4% of metered", [
      { name: "billed_kwh", value: "60,010" },
      { name: "metered_kwh", value: "58,830" },
    ], "PASS"),
    mk("BRULE-006", "Header equals line sum", [
      { name: "gross_total", value: "9,801.55" },
      { name: "sum(lines)", value: "9,801.55" },
    ], "PASS"),
    mk("BRULE-006", "Header 120.00 above line sum", [
      { name: "gross_total", value: "9,921.55" },
      { name: "sum(lines)", value: "9,801.55" },
    ], "FLAG"),
    mk("BRULE-011", "Winter uplift within corridor", [
      { name: "network_charge", value: "1,410.00" },
      { name: "median6", value: "1,268.00" },
    ], "PASS", false),
    mk("BRULE-013", "Issued 28 days after period end", [
      { name: "issue_date", value: "2026-07-28" },
      { name: "period_end", value: "2026-06-30" },
    ], "FLAG"),
  ];
}

export function ruleExecutionRows() {
  const rows: {
    id: string;
    ruleId: string;
    at: Date;
    scope: string;
    version: number;
    evaluated: number;
    flagged: number;
    durationMs: number;
    status: string;
  }[] = [];
  const activeRules = ruleSeeds.filter((r) => r.status === "ACTIVE");
  for (const r of activeRules) {
    for (let i = 0; i < 4; i++) {
      rows.push({
        id: `${r.ruleId}-run-${i}`,
        ruleId: r.ruleId,
        at: daysAgo(i * 7, -3),
        scope: i % 2 === 0 ? "ALL_MARKETS" : "DE",
        version: r.version,
        evaluated: 60 - i * 3,
        flagged: Math.max(0, Math.round((60 - i * 3) * (r.severity === "CRITICAL" ? 0.05 : 0.09) - i)),
        durationMs: 900 + i * 210,
        status: "COMPLETED",
      });
    }
  }
  return rows;
}

export function monitoringFor(ruleId: string, flaggedTotal: number) {
  const trend = ["2026-02", "2026-03", "2026-04", "2026-05", "2026-06", "2026-07"].map(
    (period, i) => ({
      period,
      flagged: Math.max(0, Math.round(flaggedTotal / 6 + Math.sin(i + ruleId.length) * 2)),
      resolved: Math.max(0, Math.round(flaggedTotal / 7 + Math.cos(i + ruleId.length) * 2)),
    }),
  );
  return {
    flagRatePct: Math.round((flaggedTotal / 60) * 1000) / 10,
    falsePositiveRatePct: ruleId === "BRULE-011" ? 22.5 : ruleId === "BRULE-004" ? 6.2 : 3.1,
    avgResolutionDays: ruleId === "BRULE-001" ? 4.2 : 8.7,
    trend,
  };
}

export function lastRunFor(ruleId: string, flagged: number) {
  return {
    at: iso(daysAgo(0, -4)),
    evaluated: 60,
    flagged,
    passRatePct: Math.round((1 - flagged / 60) * 1000) / 10,
  };
}
