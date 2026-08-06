import {
  db,
  uploadBatches,
  sourceDocuments,
  extractionFields,
  invoices,
  invoiceCharges,
  invoiceSiteLinks,
  mappingDecisions,
  mappingWorkspaces,
  sites,
  meters,
  suppliers,
} from "@workspace/db";
import { eq } from "drizzle-orm";
import type { Request } from "express";
import { NOW, round2 } from "./http";
import { writeAudit, writeTimeline } from "./audit";

/* ------------------------------------------------------------------------
 * Demo pipeline simulation.
 *
 * The product spec ships no real parser/OCR engine, so these helpers give
 * every batch a complete, testable lifecycle:
 *
 *   upload → simulated OCR extraction → operator field validation → invoice
 *   quarantined mapping batch → identifier resolution → invoices released
 *
 * Everything lands in the same tables the seeded demo data uses, so new
 * invoices show up in Invoice Explorer / Supplier 360 / Site views.
 * ---------------------------------------------------------------------- */

type Batch = typeof uploadBatches.$inferSelect;
type Doc = typeof sourceDocuments.$inferSelect;
type Lineage = { step: string; status: string; at: string; detail?: string | null };

const fmtNum = (n: number, market: string, decimals = 2) =>
  n.toLocaleString(market === "DE" ? "de-DE" : "en-GB", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });

const fmtDate = (d: Date, market: string) => {
  const dd = String(d.getUTCDate()).padStart(2, "0");
  const mm = String(d.getUTCMonth() + 1).padStart(2, "0");
  return market === "DE" ? `${dd}.${mm}.${d.getUTCFullYear()}` : `${dd}/${mm}/${d.getUTCFullYear()}`;
};

/** Locale-tolerant amount parser: "9.921,55", "1,448.76" and "1448.76" all work. */
export function parseAmount(raw: string | null | undefined): number | null {
  if (!raw) return null;
  const s = raw.replace(/[^\d.,-]/g, "");
  if (!s) return null;
  const lastDot = s.lastIndexOf(".");
  const lastComma = s.lastIndexOf(",");
  let normalized: string;
  if (lastDot >= 0 && lastComma >= 0) {
    normalized = lastComma > lastDot ? s.replace(/\./g, "").replace(",", ".") : s.replace(/,/g, "");
  } else if (lastComma >= 0) {
    const decimals = s.length - lastComma - 1;
    normalized = decimals === 3 && s.length > 4 ? s.replace(/,/g, "") : s.replace(",", ".");
  } else if (lastDot >= 0 && s.length - lastDot - 1 === 3 && lastDot > 0) {
    normalized = s.replace(/\./g, "");
  } else {
    normalized = s;
  }
  const n = Number(normalized);
  return Number.isFinite(n) ? n : null;
}

/** Parses dd.mm.yyyy, dd/mm/yyyy or yyyy-mm-dd into an ISO date string. */
export function parseDateISO(raw: string | null | undefined): string | null {
  if (!raw) return null;
  const t = raw.trim();
  let m = t.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = t.match(/^(\d{1,2})[./](\d{1,2})[./](\d{4})$/);
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return null;
}

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** Parses "Jun-2026" style period cells. */
export function parsePeriod(raw: string | null | undefined): { start: string; end: string; key: string } | null {
  if (!raw) return null;
  const m = raw.trim().toLowerCase().match(/^([a-z]{3})[a-z]*[-\s](\d{4})$/);
  if (!m) return null;
  const idx = MONTHS.indexOf(m[1]!);
  if (idx < 0) return null;
  const year = Number(m[2]);
  const mm = String(idx + 1).padStart(2, "0");
  const lastDay = new Date(Date.UTC(year, idx + 1, 0)).getUTCDate();
  return {
    start: `${year}-${mm}-01`,
    end: `${year}-${mm}-${String(lastDay).padStart(2, "0")}`,
    key: `${year}${mm}`,
  };
}

const hashOf = (s: string) => {
  let h = 0;
  for (const c of s) h = (h * 33 + c.charCodeAt(0)) >>> 0;
  return h;
};

/**
 * Creates a simulated OCR document (plus extraction fields) for a batch and
 * moves the batch to PROCESSING / awaiting validation. Called on upload
 * creation and on retry, making every new batch immediately testable.
 */
export async function simulateExtraction(req: Request, uploadId: string): Promise<void> {
  const [batch] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!batch) return;
  const marketSites = await db.select().from(sites).where(eq(sites.market, batch.market));
  const pool = marketSites.filter((s) => s.status === "ACTIVE");
  const sitePool = pool.length > 0 ? pool : marketSites;
  if (sitePool.length === 0) return;

  const h = hashOf(uploadId);
  const site = sitePool[h % sitePool.length]!;
  const now = NOW();
  const existingDocs = await db.select().from(sourceDocuments).where(eq(sourceDocuments.uploadId, uploadId));
  const docId = `DOC-${uploadId.replace(/^UPL-/, "")}-${existingDocs.length + 1}`;
  const isDE = batch.market === "DE";
  const currency = isDE ? "EUR" : "GBP";
  const vatRate = isDE ? 0.19 : 0.2;
  const unitRate = isDE ? 0.2818 : 0.241;
  const net = round2(1800 + (h % 7000) + (h % 97) / 100);
  const tax = round2(net * vatRate);
  const gross = round2(net + tax);
  const kwh = round2(net / unitRate);
  const supplierName = batch.supplierName ?? (isDE ? "E.ON Energie Deutschland" : "British Gas Business");
  const supPrefix = (batch.supplierId ?? supplierName).replace(/^SUP-/, "").replace(/[^A-Za-z]/g, "").slice(0, 4).toUpperCase() || "SUPP";
  const invoiceNumber = `${supPrefix}-202607-${70000 + (h % 999)}`;
  const issue = new Date(Date.UTC(2026, 6, 28));
  const due = new Date(Date.UTC(2026, 7, 27));
  const mangle = (s: string) => (s.length > 2 ? `${s.slice(0, s.length - 2)}?${s.slice(s.length - 1)}` : s);

  const F = (
    n: number,
    fieldName: string,
    label: string,
    value: string,
    confidence: number,
    page: number,
    x: number,
    y: number,
    w: number,
    hgt: number,
    group: string,
  ) => ({
    id: `${docId}:f${String(n).padStart(2, "0")}`,
    documentId: docId,
    fieldName,
    label,
    extractedValue: value,
    correctedValue: null,
    confidence,
    page,
    bbox: { x, y, width: w, height: hgt },
    status: "EXTRACTED",
    fieldGroup: group,
  });

  const fieldRows = [
    F(1, "invoice_number", "Invoice number", invoiceNumber, 0.97, 1, 0.62, 0.08, 0.24, 0.03, "HEADER"),
    F(2, "issue_date", "Issue date", fmtDate(issue, batch.market), 0.93, 1, 0.62, 0.12, 0.16, 0.03, "HEADER"),
    F(3, "due_date", "Due date", fmtDate(due, batch.market), 0.91, 1, 0.62, 0.16, 0.16, 0.03, "HEADER"),
    F(4, "supplier_name", "Supplier", supplierName, 0.99, 1, 0.08, 0.08, 0.34, 0.03, "SUPPLIER"),
    F(5, "customer_ref", "Customer reference", `VOD-${batch.market}-ENERGY-01`, 0.95, 1, 0.08, 0.14, 0.28, 0.03, "SUPPLIER"),
    F(6, "period_start", "Period start", fmtDate(new Date(Date.UTC(2026, 6, 1)), batch.market), 0.94, 1, 0.08, 0.3, 0.14, 0.03, "PERIOD"),
    F(7, "period_end", "Period end", fmtDate(new Date(Date.UTC(2026, 6, 31)), batch.market), 0.92, 1, 0.24, 0.3, 0.14, 0.03, "PERIOD"),
    F(8, "site_ref", "Site name", site.name, 0.93, 1, 0.08, 0.34, 0.3, 0.03, "PERIOD"),
    F(9, "site_id", "Site key", mangle(site.siteId), 0.44, 1, 0.4, 0.34, 0.2, 0.03, "PERIOD"),
    F(10, "billed_kwh", "Billed consumption (kWh)", fmtNum(kwh, batch.market), 0.55, 2, 0.08, 0.22, 0.14, 0.03, "CONSUMPTION"),
    F(11, "unit_rate", `Unit rate (${currency}/kWh)`, fmtNum(unitRate, batch.market, 4), 0.91, 2, 0.26, 0.22, 0.12, 0.03, "CONSUMPTION"),
    F(12, "net_total", "Net total", fmtNum(net, batch.market), 0.62, 2, 0.62, 0.52, 0.16, 0.03, "AMOUNTS"),
    F(13, "tax_total", isDE ? "VAT 19%" : "VAT 20%", fmtNum(tax, batch.market), 0.58, 2, 0.62, 0.56, 0.16, 0.03, "AMOUNTS"),
    F(14, "gross_total", "Gross total", fmtNum(gross, batch.market), 0.71, 2, 0.62, 0.6, 0.16, 0.04, "AMOUNTS"),
    F(15, "currency", "Currency", currency, 0.95, 2, 0.8, 0.6, 0.06, 0.03, "AMOUNTS"),
  ];
  const lowCount = fieldRows.filter((f) => f.confidence < 0.9).length;

  await db.insert(sourceDocuments).values({
    id: docId,
    uploadId,
    invoiceKey: null,
    fileName: `${batch.fileName.replace(/\.[^.]+$/, "")}_p1_scan.pdf`,
    uri: null,
    mime: "application/pdf",
    pages: 2,
    hash: batch.hash,
    status: "EXTRACTED",
    supplierName,
    market: batch.market,
    receivedAt: now,
    extractionStatus: "EXTRACTED",
    lowConfidenceFields: lowCount,
    discrepancies: [
      {
        field: "site_id",
        extracted: mangle(site.siteId),
        expected: site.siteId,
        note: `Glyph unreadable — nearest VEB match ${site.siteId} (${site.name})`,
      },
    ],
    checklist: [
      { item: "Header fields confirmed", done: false, required: true },
      { item: "Amounts cross-checked (net + VAT = gross)", done: false, required: true },
      { item: "Site identifier resolved against VEB", done: false, required: true },
      { item: "Period continuity checked", done: true, required: false },
    ],
  });
  await db.insert(extractionFields).values(fieldRows);

  const lineage: Lineage[] = [
    ...(((batch.lineage ?? []) as Lineage[])),
    { step: "Parsed", status: "DONE", at: now.toISOString(), detail: "1 document detected" },
    {
      step: "OCR extracted",
      status: "DONE",
      at: now.toISOString(),
      detail: `${fieldRows.length} fields, ${lowCount} below the 90% confidence gate`,
    },
    { step: "Validation", status: "PENDING", at: now.toISOString(), detail: "Awaiting operator review" },
  ];
  await db
    .update(uploadBatches)
    .set({
      status: "PROCESSING",
      progressPct: 70,
      documentCount: existingDocs.length + 1,
      errorCount: 0,
      errorSummary: null,
      nextAction: "1 document awaiting OCR validation",
      lineage,
    })
    .where(eq(uploadBatches.id, uploadId));

  await writeTimeline(req, {
    entityType: "UPLOAD",
    entityId: uploadId,
    kind: "UPDATED",
    title: "OCR extraction complete",
    detail: `${docId}: ${lowCount} field(s) need review in the OCR Validation station`,
  });
}

async function nextInvoiceKey(baseKey: string, suffix: string): Promise<string> {
  const existing = await db.select({ invoiceKey: invoices.invoiceKey }).from(invoices);
  const keys = new Set(existing.map((i) => i.invoiceKey));
  let key = `${baseKey}-${suffix}`;
  let n = 2;
  while (keys.has(key)) key = `${baseKey}-${suffix}${n++}`;
  return key;
}

/**
 * Builds a real invoice (header, charges, site link) from a validated
 * document's effective field values. Returns the new invoice key.
 */
export async function createInvoiceFromDocument(req: Request, doc: Doc): Promise<string> {
  const fields = await db.select().from(extractionFields).where(eq(extractionFields.documentId, doc.id));
  const eff = (name: string) => {
    const f = fields.find((x) => x.fieldName === name);
    if (!f) return null;
    return (f.correctedValue ?? f.extractedValue)?.trim() || null;
  };
  const batch = doc.uploadId
    ? (await db.select().from(uploadBatches).where(eq(uploadBatches.id, doc.uploadId)))[0]
    : undefined;
  const market = doc.market ?? batch?.market ?? "DE";
  const isDE = market === "DE";

  // Site resolution: explicit key → VEB identifier → site name → market fallback.
  const marketSites = await db.select().from(sites).where(eq(sites.market, market));
  const keyRaw = (eff("site_id") ?? eff("malo_id") ?? eff("mpan") ?? "").toUpperCase();
  const nameRaw = (eff("site_ref") ?? "").toLowerCase();
  const site =
    marketSites.find((s) => s.siteId.toUpperCase() === keyRaw) ??
    marketSites.find((s) => (s.vebKey ?? "").toUpperCase() === keyRaw) ??
    marketSites.find((s) => s.name.toLowerCase() === nameRaw) ??
    marketSites[0];
  const siteMeters = site ? await db.select().from(meters).where(eq(meters.siteId, site.siteId)) : [];
  const meter = siteMeters[0];

  const supplierRows = await db.select().from(suppliers);
  const supplier =
    (batch?.supplierId ? supplierRows.find((s) => s.supplierId === batch.supplierId) : undefined) ??
    supplierRows.find((s) => s.name === (eff("supplier_name") ?? doc.supplierName)) ??
    supplierRows.find((s) => (s.markets ?? []).includes(market)) ??
    supplierRows[0];

  const net = parseAmount(eff("net_total")) ?? 0;
  const tax = parseAmount(eff("tax_total")) ?? round2(net * (isDE ? 0.19 : 0.2));
  const gross = parseAmount(eff("gross_total")) ?? round2(net + tax);
  const kwh = parseAmount(eff("billed_kwh"));
  const rate = parseAmount(eff("unit_rate"));
  const periodStart = parseDateISO(eff("period_start")) ?? "2026-07-01";
  const periodEnd = parseDateISO(eff("period_end")) ?? "2026-07-31";
  const issueDate = parseDateISO(eff("issue_date")) ?? periodEnd;
  const currency = (eff("currency") ?? (isDE ? "EUR" : "GBP")).toUpperCase().slice(0, 3);
  const periodKey = periodStart.slice(0, 7).replace("-", "");
  const dqScore = round2(
    (fields.reduce(
      (a, f) => a + (f.status === "CORRECTED" || f.status === "CONFIRMED" ? 1 : f.confidence),
      0,
    ) /
      Math.max(1, fields.length)) *
      100,
  );

  const baseKey = site ? `INV-${site.siteId}-${periodKey}` : `INV-${market}-${periodKey}`;
  const invoiceKey = await nextInvoiceKey(baseKey, "OCR");

  await db.insert(invoices).values({
    invoiceKey,
    invoiceNumber: eff("invoice_number") ?? invoiceKey,
    market,
    supplierId: supplier?.supplierId ?? "SUP-UNKNOWN",
    supplierName: eff("supplier_name") ?? doc.supplierName ?? supplier?.name ?? "Unknown supplier",
    siteCount: 1,
    periodStart,
    periodEnd,
    issueDate,
    currency,
    netTotal: net,
    taxTotal: tax,
    grossTotal: gross,
    expectedTotal: gross,
    status: "VALIDATED",
    source: "OCR",
    invoiceType: "STANDARD",
    dqScore,
    uploadId: doc.uploadId,
  });

  const energy = round2(net * 0.82);
  const network = round2(net - energy);
  const chargeBase = {
    invoiceKey,
    siteId: site?.siteId ?? null,
    siteName: site?.name ?? null,
    meterId: meter?.meterId ?? null,
    tariffCode: null,
    periodStart,
    periodEnd,
  };
  await db.insert(invoiceCharges).values([
    {
      ...chargeBase,
      chargeKey: `${invoiceKey}-C1`,
      chargeType: "COMMODITY",
      description: "Energy commodity",
      quantity: kwh,
      unit: "kWh",
      rate,
      amount: energy,
      expectedAmount: energy,
    },
    {
      ...chargeBase,
      chargeKey: `${invoiceKey}-C2`,
      chargeType: "NETWORK",
      description: "Grid & network fees",
      quantity: 1,
      unit: "period",
      rate: network,
      amount: network,
      expectedAmount: network,
    },
    {
      ...chargeBase,
      chargeKey: `${invoiceKey}-C3`,
      chargeType: "TAX",
      description: isDE ? "VAT 19%" : "VAT 20%",
      quantity: 1,
      unit: "period",
      rate: tax,
      amount: tax,
      expectedAmount: tax,
    },
  ]);

  if (site) {
    await db.insert(invoiceSiteLinks).values({
      id: `${invoiceKey}-S1`,
      invoiceKey,
      siteId: site.siteId,
      siteName: site.name,
      meterId: meter?.meterId ?? null,
      identifier: meter?.identifier ?? site.vebKey ?? site.siteId,
      identifierType: meter?.identifierType ?? (isDE ? "MALO" : "MPAN"),
      billedKwh: kwh ?? 0,
      meteredKwh: kwh ? round2(kwh * 0.996) : 0,
    });
  }

  await db.update(sourceDocuments).set({ invoiceKey }).where(eq(sourceDocuments.id, doc.id));

  await writeAudit(req, {
    action: "INVOICE_CREATED",
    entityType: "INVOICE",
    entityId: invoiceKey,
    market,
    after: { source: "OCR", documentId: doc.id, grossTotal: gross, currency },
    reason: "Created from validated OCR extraction",
  });
  await writeTimeline(req, {
    entityType: "INVOICE",
    entityId: invoiceKey,
    kind: "CREATED",
    title: "Invoice created from OCR validation",
    detail: `Document ${doc.id} validated by ${req.ctx.user.name}`,
  });
  return invoiceKey;
}

/** Marks a batch VALIDATED once every document has passed validation. */
export async function completeBatchIfDone(
  req: Request,
  uploadId: string | null,
  invoiceKey?: string,
): Promise<void> {
  if (!uploadId) return;
  const [batch] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!batch || batch.status === "VALIDATED") return;
  const docs = await db.select().from(sourceDocuments).where(eq(sourceDocuments.uploadId, uploadId));
  if (docs.length === 0 || !docs.every((d) => d.extractionStatus === "VALIDATED")) return;

  const now = NOW();
  const lineage: Lineage[] = [
    ...((batch.lineage ?? []) as Lineage[]).map((l) =>
      l.step === "Validation" && l.status !== "DONE"
        ? { ...l, status: "DONE", detail: "All documents validated" }
        : l,
    ),
    {
      step: "Released",
      status: "DONE",
      at: now.toISOString(),
      detail: invoiceKey ? `Invoice ${invoiceKey} created` : "Batch released",
    },
  ];
  await db
    .update(uploadBatches)
    .set({
      status: "VALIDATED",
      progressPct: 100,
      completedAt: now,
      errorCount: 0,
      errorSummary: null,
      nextAction: invoiceKey ? `Invoice ${invoiceKey} available in Invoice Explorer` : "Completed",
      lineage,
    })
    .where(eq(uploadBatches.id, uploadId));

  await writeAudit(req, {
    action: "UPLOAD_COMPLETED",
    entityType: "UPLOAD",
    entityId: uploadId,
    market: batch.market,
    before: { status: batch.status },
    after: { status: "VALIDATED", invoiceKey: invoiceKey ?? null },
  });
}

/**
 * Once every identifier decision on a quarantined mapping batch is resolved,
 * ingest its preview rows as real invoices and release the batch.
 * Returns the created invoice keys (empty if decisions remain).
 */
export async function releaseMappedBatchIfResolved(req: Request, uploadId: string): Promise<string[]> {
  const decisions = await db.select().from(mappingDecisions).where(eq(mappingDecisions.uploadId, uploadId));
  if (decisions.length === 0 || decisions.some((d) => d.status === "UNRESOLVED")) return [];
  const [batch] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!batch || batch.status === "VALIDATED") return [];
  const [ws] = await db.select().from(mappingWorkspaces).where(eq(mappingWorkspaces.uploadId, uploadId));

  const rows = ((ws?.previewRows ?? []) as { cells?: Record<string, string> }[]).filter((r) => r.cells);
  const marketSites = await db.select().from(sites).where(eq(sites.market, batch.market));
  const supplierRows = await db.select().from(suppliers);
  const supplier =
    (batch.supplierId ? supplierRows.find((s) => s.supplierId === batch.supplierId) : undefined) ??
    supplierRows.find((s) => (s.markets ?? []).includes(batch.market));
  const isDE = batch.market === "DE";
  const currency = isDE ? "EUR" : "GBP";
  const created: string[] = [];

  for (const row of rows) {
    const cells = row.cells!;
    const get = (...names: string[]) => {
      for (const n of names) {
        const k = Object.keys(cells).find((c) => c.toLowerCase() === n.toLowerCase());
        if (k && cells[k]) return cells[k]!;
      }
      return null;
    };
    const identifier = get("MPAN", "MaLo", "Identifier");
    const siteName = get("Site", "Site Name");
    const decision =
      decisions.find((d) => d.sourceValue === identifier) ??
      decisions.find((d) => d.sourceValue === siteName);
    const site =
      (decision?.targetKey ? marketSites.find((s) => s.siteId === decision.targetKey) : undefined) ??
      marketSites.find((s) => s.name.toLowerCase() === (siteName ?? "").toLowerCase()) ??
      marketSites[0];

    const net = parseAmount(get("Net")) ?? 0;
    const tax = parseAmount(get("VAT", "Tax")) ?? 0;
    const gross = parseAmount(get("Total", "Gross")) ?? round2(net + tax);
    const kwh = parseAmount(get("Consumption", "kWh"));
    const period = parsePeriod(get("Period")) ?? { start: "2026-06-01", end: "2026-06-30", key: "202606" };
    const invoiceNumber = get("Invoice No", "Invoice Number", "Invoice") ?? `${uploadId}-${created.length + 1}`;
    const baseKey = site ? `INV-${site.siteId}-${period.key}` : `INV-${batch.market}-${period.key}`;
    const invoiceKey = await nextInvoiceKey(baseKey, "M");

    await db.insert(invoices).values({
      invoiceKey,
      invoiceNumber,
      market: batch.market,
      supplierId: supplier?.supplierId ?? batch.supplierId ?? "SUP-UNKNOWN",
      supplierName: supplier?.name ?? batch.supplierName ?? "Unknown supplier",
      siteCount: 1,
      periodStart: period.start,
      periodEnd: period.end,
      issueDate: period.end,
      currency,
      netTotal: net,
      taxTotal: tax,
      grossTotal: gross,
      expectedTotal: gross,
      status: "VALIDATED",
      source: "STRUCTURED",
      invoiceType: "STANDARD",
      dqScore: 97.5,
      uploadId,
    });
    await db.insert(invoiceCharges).values([
      {
        chargeKey: `${invoiceKey}-C1`,
        invoiceKey,
        siteId: site?.siteId ?? null,
        siteName: site?.name ?? null,
        meterId: null,
        tariffCode: null,
        chargeType: "COMMODITY",
        description: "Energy commodity",
        quantity: kwh,
        unit: "kWh",
        rate: kwh && kwh > 0 ? round2(net / kwh) : null,
        amount: net,
        expectedAmount: net,
        periodStart: period.start,
        periodEnd: period.end,
      },
      {
        chargeKey: `${invoiceKey}-C2`,
        invoiceKey,
        siteId: site?.siteId ?? null,
        siteName: site?.name ?? null,
        meterId: null,
        tariffCode: null,
        chargeType: "TAX",
        description: "VAT 20%",
        quantity: 1,
        unit: "period",
        rate: tax,
        amount: tax,
        expectedAmount: tax,
        periodStart: period.start,
        periodEnd: period.end,
      },
    ]);
    if (site) {
      await db.insert(invoiceSiteLinks).values({
        id: `${invoiceKey}-S1`,
        invoiceKey,
        siteId: site.siteId,
        siteName: site.name,
        meterId: null,
        identifier: identifier ?? site.vebKey ?? site.siteId,
        identifierType: isDE ? "MALO" : "MPAN",
        billedKwh: kwh ?? 0,
        meteredKwh: kwh ? round2(kwh * 0.995) : 0,
      });
    }
    await writeTimeline(req, {
      entityType: "INVOICE",
      entityId: invoiceKey,
      kind: "CREATED",
      title: "Invoice ingested from mapped batch",
      detail: `${batch.fileName} row released after identifier resolution`,
    });
    created.push(invoiceKey);
  }

  const now = NOW();
  const lineage: Lineage[] = [
    ...((batch.lineage ?? []) as Lineage[]).map((l) =>
      l.step.toUpperCase() === "MAPPED" && l.status !== "DONE"
        ? { ...l, status: "DONE", detail: "All identifiers resolved" }
        : l,
    ),
    {
      step: "Released",
      status: "DONE",
      at: now.toISOString(),
      detail: `${created.length} invoice(s) ingested`,
    },
  ];
  await db
    .update(uploadBatches)
    .set({
      status: "VALIDATED",
      progressPct: 100,
      completedAt: now,
      errorCount: 0,
      errorSummary: null,
      errors: [],
      nextAction:
        created.length > 0
          ? `${created.length} invoice(s) ingested — view in Invoice Explorer`
          : "Completed",
      lineage,
    })
    .where(eq(uploadBatches.id, uploadId));

  await writeAudit(req, {
    action: "UPLOAD_RELEASED",
    entityType: "UPLOAD",
    entityId: uploadId,
    market: batch.market,
    before: { status: batch.status },
    after: { status: "VALIDATED", invoices: created },
    reason: "All mapping identifiers resolved",
  });
  return created;
}
