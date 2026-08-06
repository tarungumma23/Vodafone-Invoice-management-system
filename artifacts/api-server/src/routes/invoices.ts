import { Router, type IRouter } from "express";
import {
  db,
  invoices,
  invoiceCharges,
  invoiceSiteLinks,
  sourceDocuments,
  exceptions,
  reconciliations,
  timelineEvents,
  auditEvents,
} from "@workspace/db";
import type { InvoiceDetail, InvoiceKpis, InvoicePage, StatusCount } from "@workspace/api-zod";
import { and, eq, inArray } from "drizzle-orm";
import { ApiError, boolParam, h, intParam, isoOrNull, NOW, round2, str, toEur } from "../lib/http";
import { visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { excStatsByInvoice, expItem, invSummary, timelineDto, auditDto, docDto } from "../lib/mappers";
import { OPEN_EXCEPTION_STATUSES } from "@workspace/workflow";

const router: IRouter = Router();

router.get("/invoices", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const q = req.query;
  const search = str(q.search)?.toLowerCase();
  const supplierId = str(q.supplierId);
  const status = str(q.status);
  const invoiceType = str(q.invoiceType);
  const siteId = str(q.siteId);
  const hasExceptions = boolParam(q.hasExceptions);
  const periodFrom = str(q.periodFrom);
  const periodTo = str(q.periodTo);
  const sort = str(q.sort) ?? "-periodStart";
  const page = intParam(q.page, 1);
  const pageSize = intParam(q.pageSize, 25, 1, 200);

  const [rows, excRows] = await Promise.all([
    db.select().from(invoices).where(inArray(invoices.market, scope)),
    db.select().from(exceptions).where(inArray(exceptions.market, scope)),
  ]);
  const stats = excStatsByInvoice(excRows);

  let linkedKeys: Set<string> | null = null;
  if (siteId) {
    const links = await db.select().from(invoiceSiteLinks).where(eq(invoiceSiteLinks.siteId, siteId));
    linkedKeys = new Set(links.map((l) => l.invoiceKey));
  }

  let filtered = rows.filter(
    (i) =>
      (!supplierId || i.supplierId === supplierId) &&
      (!status || i.status === status) &&
      (!invoiceType || i.invoiceType === invoiceType) &&
      (!linkedKeys || linkedKeys.has(i.invoiceKey)) &&
      (!periodFrom || i.periodStart >= periodFrom) &&
      (!periodTo || i.periodStart <= periodTo) &&
      (hasExceptions === undefined ||
        (hasExceptions ? (stats.get(i.invoiceKey)?.count ?? 0) > 0 : (stats.get(i.invoiceKey)?.count ?? 0) === 0)) &&
      (!search ||
        i.invoiceNumber.toLowerCase().includes(search) ||
        i.supplierName.toLowerCase().includes(search) ||
        i.invoiceKey.toLowerCase().includes(search)),
  );

  const dir = sort.startsWith("-") ? -1 : 1;
  const key = sort.replace(/^-/, "");
  filtered = filtered.sort((a, b) => {
    switch (key) {
      case "grossTotal":
        return dir * (a.grossTotal - b.grossTotal);
      case "dqScore":
        return dir * (a.dqScore - b.dqScore);
      case "supplierName":
        return dir * a.supplierName.localeCompare(b.supplierName);
      case "issueDate":
        return dir * a.issueDate.localeCompare(b.issueDate);
      default:
        return dir * a.periodStart.localeCompare(b.periodStart) || a.invoiceKey.localeCompare(b.invoiceKey);
    }
  });

  const total = filtered.length;
  const items = filtered
    .slice((page - 1) * pageSize, page * pageSize)
    .map((i) => invSummary(i, stats.get(i.invoiceKey)));
  const body: InvoicePage = { items, total, page, pageSize };
  res.json(body);
}));

router.get("/invoices/summary", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const supplierId = str(req.query.supplierId);
  const [rows, excRows] = await Promise.all([
    db.select().from(invoices).where(inArray(invoices.market, scope)),
    db.select().from(exceptions).where(inArray(exceptions.market, scope)),
  ]);
  const inv = rows.filter((i) => !supplierId || i.supplierId === supplierId);
  const exc = excRows.filter((e) => !supplierId || e.supplierId === supplierId);
  const openExc = exc.filter((e) => OPEN_EXCEPTION_STATUSES.has(e.status));

  const count = <T extends string>(items: { [k: string]: unknown }[], field: T): StatusCount[] => {
    const m = new Map<string, number>();
    for (const it of items) {
      const v = String(it[field]);
      m.set(v, (m.get(v) ?? 0) + 1);
    }
    return [...m.entries()].map(([key, c]) => ({ key, count: c, value: null }));
  };

  const body: InvoiceKpis = {
    invoiceCount: inv.length,
    totalSpend: round2(inv.reduce((a, i) => a + toEur(i.grossTotal, i.currency), 0)),
    openExceptions: openExc.length,
    openExceptionValue: round2(
      openExc.reduce((a, e) => a + toEur(Math.abs(e.deltaAmount ?? 0), e.currency), 0),
    ),
    avgDqScore: inv.length ? round2(inv.reduce((a, i) => a + i.dqScore, 0) / inv.length) : 0,
    currency: "EUR",
    byStatus: count(inv, "status"),
    bySource: count(inv, "source"),
  };
  res.json(body);
}));

router.get("/invoices/:invoiceKey", h(async (req, res) => {
  const invoiceKey = req.params.invoiceKey as string;
  const [inv] = await db.select().from(invoices).where(eq(invoices.invoiceKey, invoiceKey));
  if (!inv) throw new ApiError(404, `Invoice ${invoiceKey} not found`);
  assertMarketVisible(req, inv.market);
  const now = NOW();

  const [charges, links, docs, excRows, rec, timeline, audit] = await Promise.all([
    db.select().from(invoiceCharges).where(eq(invoiceCharges.invoiceKey, invoiceKey)),
    db.select().from(invoiceSiteLinks).where(eq(invoiceSiteLinks.invoiceKey, invoiceKey)),
    db.select().from(sourceDocuments).where(eq(sourceDocuments.invoiceKey, invoiceKey)),
    db.select().from(exceptions).where(eq(exceptions.invoiceKey, invoiceKey)),
    db.select().from(reconciliations).where(eq(reconciliations.invoiceKey, invoiceKey)),
    db
      .select()
      .from(timelineEvents)
      .where(and(eq(timelineEvents.entityType, "INVOICE"), eq(timelineEvents.entityId, invoiceKey))),
    db
      .select()
      .from(auditEvents)
      .where(and(eq(auditEvents.entityType, "INVOICE"), eq(auditEvents.entityId, invoiceKey))),
  ]);

  charges.sort((a, b) => a.chargeKey.localeCompare(b.chargeKey));
  const chargeTotal = round2(charges.reduce((a, c) => a + c.amount, 0));
  const recRow = rec[0];
  const stats = excStatsByInvoice(excRows);

  const body: InvoiceDetail = {
    summary: invSummary(inv, stats.get(invoiceKey)),
    charges: charges.map((c) => ({
      chargeKey: c.chargeKey,
      invoiceKey: c.invoiceKey,
      siteId: c.siteId,
      siteName: c.siteName,
      meterId: c.meterId,
      tariffCode: c.tariffCode,
      chargeType: c.chargeType as InvoiceDetail["charges"][number]["chargeType"],
      description: c.description,
      quantity: c.quantity,
      unit: c.unit,
      rate: c.rate,
      amount: c.amount,
      periodStart: isoOrNull(c.periodStart),
      periodEnd: isoOrNull(c.periodEnd),
    })),
    chargeTotal,
    controlVariance: round2(inv.grossTotal - chargeTotal),
    reconciliation: {
      status: recRow?.status ?? "NOT_RUN",
      lastRunAt: isoOrNull(recRow?.executedAt),
      passCount: recRow?.passCount ?? 0,
      flagCount: recRow?.flagCount ?? 0,
    },
    documents: docs.map(docDto),
    sites: links.map((l) => ({
      siteId: l.siteId,
      siteName: l.siteName,
      meterId: l.meterId,
      identifier: l.identifier,
      identifierType: l.identifierType,
      billedKwh: l.billedKwh,
      meteredKwh: l.meteredKwh,
    })),
    exceptions: excRows.map((e) => expItem(e, now)),
    timeline: timeline.sort((a, b) => b.at.getTime() - a.at.getTime()).map(timelineDto),
    audit: audit.sort((a, b) => b.at.getTime() - a.at.getTime()).map(auditDto),
  };
  res.json(body);
}));

export default router;
