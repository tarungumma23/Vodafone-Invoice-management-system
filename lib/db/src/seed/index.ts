/* Deterministic demo seed for I&B — Energy Spend & Invoicing Intelligence.
 * Wipes and reloads all tables with a coherent DE/UK story dataset.
 * Run: pnpm --filter @workspace/db run seed
 */
import { db, pool } from "../index";
import * as s from "../schema";
import { NOW, daysAgo, round2 } from "./helpers";
import {
  marketRows,
  userRows,
  integrationRows,
  systemHealthRows,
  referenceDataRows,
  notificationSettingRows,
  sessionDefault,
} from "./core-data";
import {
  supplierSeeds,
  tariffSeeds,
  siteSeeds,
  meterRowsFor,
  consumptionRowsFor,
} from "./suppliers-sites";
import { ruleSeeds, ruleVersionRows, ruleTestRows, ruleExecutionRows, monitoringFor, lastRunFor } from "./rules-data";
import { buildPortfolio } from "./invoices-data";
import {
  uploadRows,
  ocrDocRows,
  extractionFieldRows,
  mappingTemplateRows,
  mappingDecisionRows,
  mappingWorkspaceRows,
  disputeRows,
  evidencePackRows,
  recoveryRows,
  notificationRows,
  auditRows,
} from "./journeys";
import { traceRows } from "./trace-data";

const OPEN_EXC = new Set([
  "NEW", "ASSIGNED", "IN_PROGRESS", "PENDING_INFO", "PENDING_APPROVAL", "IN_DISPUTE", "ESCALATED",
]);

async function insertAll<T extends { [k: string]: any }>(table: any, rows: T[], label: string) {
  const CHUNK = 250;
  for (let i = 0; i < rows.length; i += CHUNK) {
    await db.insert(table).values(rows.slice(i, i + CHUNK) as any);
  }
  console.log(`  ${label}: ${rows.length}`);
}

async function main() {
  console.log(`Seeding I&B demo dataset (reference date ${NOW.toISOString()})`);

  // ---------- build in-memory dataset ----------
  const consumptionRows = siteSeeds.flatMap((site) => consumptionRowsFor(site));
  const consumptionMap = new Map(consumptionRows.map((c) => [`${c.siteId}:${c.period}`, c]));
  const lookup = (siteId: string, period: string) => {
    const c = consumptionMap.get(`${siteId}:${period}`);
    if (!c) throw new Error(`no consumption for ${siteId} ${period}`);
    return { billedKwh: c.billedKwh, meteredKwh: c.meteredKwh, estimatedKwh: c.estimatedKwh };
  };

  const p = buildPortfolio(lookup);

  // ----- dispute <-> exception wiring -----
  const linkTo = (disputeId: string, excIds: string[]) => {
    const d = disputeRows.find((x) => x.id === disputeId)!;
    d.exceptionIds = excIds;
    for (const excId of excIds) {
      const e = p.exceptionRows.find((x) => x.id === excId);
      if (e) e.disputeId = disputeId;
    }
  };
  const byRuleStatus = (ruleId: string, status: string) =>
    p.exceptionRows.filter((e) => e.ruleId === ruleId && e.status === status).map((e) => e.id);
  linkTo("DSP-2026-001", byRuleStatus("BRULE-002", "IN_DISPUTE"));
  linkTo("DSP-2026-002", byRuleStatus("BRULE-001", "IN_DISPUTE"));
  linkTo("DSP-2026-003", byRuleStatus("BRULE-003", "IN_DISPUTE"));
  linkTo("DSP-2026-004", byRuleStatus("BRULE-008", "IN_DISPUTE"));
  linkTo(
    "DSP-2026-005",
    p.exceptionRows
      .filter((e) => e.ruleId === "BRULE-004" && e.status === "IN_PROGRESS" && e.market === "DE")
      .slice(0, 1)
      .map((e) => e.id),
  );

  // ----- link uploads to loaded invoices -----
  const uploadBySupplierPeriod: Record<string, string> = {
    "SUP-EON:2026-07": "UPL-1001",
    "SUP-EDF:2026-07": "UPL-1002",
    "SUP-EON:2026-06": "UPL-1007",
    "SUP-ENBW:2026-06": "UPL-1008",
    "SUP-BGB:2026-05": "UPL-1009",
    "SUP-SSE:2026-05": "UPL-1010",
    "SUP-VATT:2026-06": "UPL-1011",
  };
  for (const inv of p.invoiceRows) {
    const key = `${inv.supplierId}:${inv.periodStart.slice(0, 7)}`;
    const uploadId = uploadBySupplierPeriod[key];
    if (uploadId) {
      inv.uploadId = uploadId;
      const doc = p.docRows.find((d) => d.invoiceKey === inv.invoiceKey);
      if (doc) doc.uploadId = uploadId;
    }
  }

  // ----- reconciliation consumption series (trailing 6 periods per site) -----
  const allPeriods = [
    "2025-09", "2025-10", "2025-11", "2025-12", "2026-01", "2026-02",
    "2026-03", "2026-04", "2026-05", "2026-06", "2026-07",
  ];
  for (const rec of p.reconciliationRows) {
    const link = p.siteLinkRows.find((l) => l.invoiceKey === rec.invoiceKey);
    if (!link) continue;
    const invoice = p.invoiceRows.find((i) => i.invoiceKey === rec.invoiceKey)!;
    const endIdx = allPeriods.indexOf(invoice.periodStart.slice(0, 7));
    const window = allPeriods.slice(Math.max(0, endIdx - 5), endIdx + 1);
    rec.consumptionSeries = window.map((period) => {
      const c = consumptionMap.get(`${link.siteId}:${period}`)!;
      return { period, billedKwh: c.billedKwh, meteredKwh: c.meteredKwh, estimatedKwh: c.estimatedKwh };
    });
  }

  // ----- site aggregates -----
  const fyStart = "2026-04-01";
  const siteRows = siteSeeds.map((site) => {
    const links = p.siteLinkRows.filter((l) => l.siteId === site.siteId);
    const siteInvoices = links
      .map((l) => p.invoiceRows.find((i) => i.invoiceKey === l.invoiceKey)!)
      .filter(Boolean);
    const fyInvoices = siteInvoices.filter((i) => i.periodStart >= fyStart);
    const excs = p.exceptionRows.filter((e) => e.siteId === site.siteId);
    const open = excs.filter((e) => OPEN_EXC.has(e.status));
    const dq = siteInvoices.length
      ? round2(siteInvoices.reduce((a, i) => a + i.dqScore, 0) / siteInvoices.length)
      : 96.5;
    return {
      siteId: site.siteId,
      name: site.name,
      market: site.market,
      siteType: site.siteType,
      status: site.status,
      address: site.address,
      city: site.city,
      commissionedAt: site.commissionedAt,
      removalDate: site.status === "DECOMMISSIONED" ? "2026-04-30" : null,
      vebKey: site.identifier,
      sourceSystem: "VEB",
      refreshedAt: daysAgo(0, -1),
      dqScore: dq,
      spendYtd: round2(fyInvoices.reduce((a, i) => a + i.grossTotal, 0)),
      openExceptions: open.length,
      supplierIds: site.supplierIds,
      anomalies: excs.slice(0, 4).map((e) => ({
        period: e.invoiceKey ? `${e.invoiceKey.slice(-6, -2)}-${e.invoiceKey.slice(-2)}` : "2026-07",
        note: e.title,
        severity: e.severity,
      })),
    };
  });

  // ----- supplier aggregates -----
  const OPEN_DSP = new Set(["DRAFT", "PENDING_APPROVAL", "APPROVED", "SUBMITTED", "SUPPLIER_REVIEW"]);
  const supplierRows = supplierSeeds.map((sup) => {
    const invs = p.invoiceRows.filter((i) => i.supplierId === sup.supplierId);
    const fyInvs = invs.filter((i) => i.periodStart >= fyStart);
    const excs = p.exceptionRows.filter((e) => e.supplierId === sup.supplierId);
    const openDsp = disputeRows.filter((d) => d.supplierId === sup.supplierId && OPEN_DSP.has(d.status));
    const recovered = recoveryRows
      .filter((r) => r.supplierId === sup.supplierId && ["CONFIRMED", "RECONCILED"].includes(r.status) && r.recordedAt >= new Date("2026-04-01T00:00:00Z"))
      .reduce((a, r) => a + r.amount, 0);
    return {
      supplierId: sup.supplierId,
      name: sup.name,
      markets: sup.markets,
      spendYtd: round2(fyInvs.reduce((a, i) => a + i.grossTotal, 0)),
      invoiceCount: invs.length,
      exceptionRatePct: invs.length ? round2((excs.length / invs.length) * 100) : 0,
      openDisputes: openDsp.length,
      recoveredYtd: round2(recovered),
      dqScore: invs.length ? round2(invs.reduce((a, i) => a + i.dqScore, 0) / invs.length) : 95,
      currency: sup.currency,
      contacts: sup.contacts,
    };
  });

  // ----- rules with monitoring -----
  const ruleRows = ruleSeeds.map((r) => {
    const flagged = p.exceptionRows.filter((e) => e.ruleId === r.ruleId).length;
    return {
      ruleId: r.ruleId,
      name: r.name,
      description: r.description,
      category: r.category,
      formula: r.formula,
      severity: r.severity,
      status: r.status,
      version: r.version,
      effectiveFrom: r.effectiveFrom,
      effectiveTo: null as string | null,
      owner: r.owner,
      approver: r.approver,
      parameters: r.parameters,
      inputs: r.inputs,
      lastRun: r.status === "ACTIVE" ? lastRunFor(r.ruleId, flagged) : null,
      monitoring: monitoringFor(r.ruleId, flagged),
      updatedAt: daysAgo(r.status === "IN_REVIEW" ? 7 : r.status === "DRAFT" ? 3 : 30),
    };
  });

  const meterRows = siteSeeds.flatMap((site) => meterRowsFor(site));
  const allDocRows = [...p.docRows, ...ocrDocRows];

  // ---------- wipe ----------
  console.log("Wiping existing data…");
  const tables = [
    s.timelineEvents, s.notifications, s.auditEvents, s.requirementTraces,
    s.ruleExecutions, s.ruleTests, s.ruleVersions, s.rules,
    s.recoveries, s.evidencePacks, s.disputes,
    s.evidenceObjects, s.caseComments, s.exceptions,
    s.reconciliationResults, s.reconciliations,
    s.invoiceSiteLinks, s.invoiceCharges, s.invoices,
    s.extractionFields, s.sourceDocuments,
    s.mappingWorkspaces, s.mappingDecisions, s.mappingTemplates,
    s.uploadBatches,
    s.consumptionFacts, s.meters, s.sites,
    s.tariffs, s.suppliers,
    s.systemHealthItems, s.referenceDataSets, s.notificationSettings,
    s.integrations, s.appSessionState, s.appUsers, s.markets,
  ];
  for (const table of tables) await db.delete(table);

  // ---------- insert ----------
  console.log("Inserting…");
  await insertAll(s.markets, marketRows, "markets");
  await insertAll(s.appUsers, userRows, "users");
  await insertAll(s.appSessionState, [sessionDefault], "session state");
  await insertAll(s.integrations, integrationRows, "integrations");
  await insertAll(s.systemHealthItems, systemHealthRows, "system health");
  await insertAll(s.referenceDataSets, referenceDataRows, "reference data");
  await insertAll(s.notificationSettings, notificationSettingRows, "notification settings");
  await insertAll(s.suppliers, supplierRows, "suppliers");
  await insertAll(s.tariffs, tariffSeeds, "tariffs");
  await insertAll(s.sites, siteRows, "sites");
  await insertAll(s.meters, meterRows, "meters");
  await insertAll(s.consumptionFacts, consumptionRows, "consumption facts");
  await insertAll(s.rules, ruleRows, "rules");
  await insertAll(s.ruleVersions, ruleVersionRows(), "rule versions");
  await insertAll(s.ruleTests, ruleTestRows(), "rule tests");
  await insertAll(s.ruleExecutions, ruleExecutionRows(), "rule executions");
  await insertAll(s.uploadBatches, uploadRows, "upload batches");
  await insertAll(s.sourceDocuments, allDocRows, "source documents");
  await insertAll(s.extractionFields, extractionFieldRows, "extraction fields");
  await insertAll(s.mappingTemplates, mappingTemplateRows, "mapping templates");
  await insertAll(s.mappingDecisions, mappingDecisionRows, "mapping decisions");
  await insertAll(s.mappingWorkspaces, mappingWorkspaceRows, "mapping workspaces");
  await insertAll(s.invoices, p.invoiceRows, "invoices");
  await insertAll(s.invoiceCharges, p.chargeRows, "invoice charges");
  await insertAll(s.invoiceSiteLinks, p.siteLinkRows, "invoice site links");
  await insertAll(s.reconciliations, p.reconciliationRows, "reconciliations");
  await insertAll(s.reconciliationResults, p.reconciliationResultRows, "reconciliation results");
  await insertAll(s.exceptions, p.exceptionRows, "exceptions");
  await insertAll(s.caseComments, p.commentRows, "case comments");
  await insertAll(s.evidenceObjects, p.evidenceRows, "evidence objects");
  await insertAll(s.disputes, disputeRows, "disputes");
  await insertAll(s.evidencePacks, evidencePackRows, "evidence packs");
  await insertAll(s.recoveries, recoveryRows, "recoveries");
  await insertAll(s.notifications, notificationRows, "notifications");
  await insertAll(s.auditEvents, auditRows, "audit events");
  await insertAll(s.timelineEvents, p.timelineRows, "timeline events");
  await insertAll(s.requirementTraces, traceRows, "requirement traces");

  // ---------- summary ----------
  const excOpen = p.exceptionRows.filter((e) => OPEN_EXC.has(e.status)).length;
  console.log("\nSeed complete:");
  console.log(`  invoices=${p.invoiceRows.length} exceptions=${p.exceptionRows.length} (open=${excOpen})`);
  console.log(`  disputes=${disputeRows.length} recoveries=${recoveryRows.length} uploads=${uploadRows.length}`);
  console.log(`  sites=${siteRows.length} suppliers=${supplierRows.length} rules=${ruleRows.length} traces=${traceRows.length}`);

  await pool.end();
}

main().catch((err) => {
  console.error("Seed failed:", err);
  process.exit(1);
});
