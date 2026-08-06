import { Router, type IRouter } from "express";
import {
  db,
  sites,
  meters,
  consumptionFacts,
  suppliers,
  tariffs,
  invoices,
  invoiceSiteLinks,
  exceptions,
  timelineEvents,
  markets as marketsTable,
} from "@workspace/db";
import type { SiteDetail, SiteSummary } from "@workspace/api-zod";
import { and, eq, inArray } from "drizzle-orm";
import { ApiError, h, iso, isoOrNull, NOW, str } from "../lib/http";
import { visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { excStatsByInvoice, expItem, invSummary } from "../lib/mappers";

const router: IRouter = Router();

router.get("/sites", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const search = str(req.query.search)?.toLowerCase();
  const status = str(req.query.status);
  const [rows, meterRows, supplierRows, marketRows] = await Promise.all([
    db.select().from(sites).where(inArray(sites.market, scope)),
    db.select().from(meters),
    db.select().from(suppliers),
    db.select().from(marketsTable),
  ]);
  const meterCount = new Map<string, number>();
  for (const m of meterRows) meterCount.set(m.siteId, (meterCount.get(m.siteId) ?? 0) + 1);
  const out: SiteSummary[] = rows
    .filter(
      (s) =>
        (!status || s.status === status) &&
        (!search ||
          s.name.toLowerCase().includes(search) ||
          s.siteId.toLowerCase().includes(search) ||
          (s.city ?? "").toLowerCase().includes(search)),
    )
    .sort((a, b) => b.spendYtd - a.spendYtd)
    .map((s) => ({
      siteId: s.siteId,
      name: s.name,
      market: s.market,
      siteType: s.siteType as SiteSummary["siteType"],
      status: s.status as SiteSummary["status"],
      city: s.city,
      supplierNames: (s.supplierIds ?? [])
        .map((id) => supplierRows.find((x) => x.supplierId === id)?.name)
        .filter((n): n is string => Boolean(n)),
      meterCount: meterCount.get(s.siteId) ?? 0,
      spendYtd: s.spendYtd,
      openExceptions: s.openExceptions,
      currency: marketRows.find((m) => m.code === s.market)?.currency ?? "EUR",
    }));
  res.json(out);
}));

router.get("/sites/:siteId", h(async (req, res) => {
  const siteId = req.params.siteId as string;
  const [site] = await db.select().from(sites).where(eq(sites.siteId, siteId));
  if (!site) throw new ApiError(404, `Site ${siteId} not found`);
  assertMarketVisible(req, site.market);
  const now = NOW();

  const [meterRows, consumption, links, supplierRows, tariffRows, lifecycle, excRows, marketRows] =
    await Promise.all([
      db.select().from(meters).where(eq(meters.siteId, siteId)),
      db.select().from(consumptionFacts).where(eq(consumptionFacts.siteId, siteId)),
      db.select().from(invoiceSiteLinks).where(eq(invoiceSiteLinks.siteId, siteId)),
      db.select().from(suppliers),
      db.select().from(tariffs),
      db
        .select()
        .from(timelineEvents)
        .where(and(eq(timelineEvents.entityType, "SITE"), eq(timelineEvents.entityId, siteId))),
      db.select().from(exceptions).where(eq(exceptions.siteId, siteId)),
      db.select().from(marketsTable),
    ]);

  const invoiceKeys = [...new Set(links.map((l) => l.invoiceKey))];
  const invRows = invoiceKeys.length
    ? await db.select().from(invoices).where(inArray(invoices.invoiceKey, invoiceKeys))
    : [];
  const allExcForInvoices = invoiceKeys.length
    ? await db.select().from(exceptions).where(inArray(exceptions.invoiceKey, invoiceKeys))
    : [];
  const stats = excStatsByInvoice(allExcForInvoices);

  const siteShare = new Map<string, number>();
  for (const l of links) {
    // Approximate the site's share of a multi-site invoice by billed energy.
    const inv = invRows.find((i) => i.invoiceKey === l.invoiceKey);
    if (!inv) continue;
    const totalBilled = links
      .filter((x) => x.invoiceKey === l.invoiceKey)
      .reduce((a, x) => a + (x.billedKwh ?? 0), 0);
    siteShare.set(l.invoiceKey, totalBilled > 0 ? (l.billedKwh ?? 0) / totalBilled : 1);
  }

  const byPeriod = new Map<string, { amount: number; expected: number }>();
  for (const inv of invRows) {
    const period = inv.periodStart.slice(0, 7);
    const entry = byPeriod.get(period) ?? { amount: 0, expected: 0 };
    entry.amount += inv.grossTotal;
    entry.expected += inv.expectedTotal;
    byPeriod.set(period, entry);
  }
  const invoiceTrend = [...byPeriod.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([period, v]) => ({
      period,
      amount: Math.round(v.amount * 100) / 100,
      expected: Math.round(v.expected * 100) / 100,
    }));

  const activeTariff = (supplierId: string) =>
    tariffRows.find(
      (t) => t.supplierId === supplierId && t.market === site.market && t.status === "ACTIVE",
    );

  const body: SiteDetail = {
    site: {
      siteId: site.siteId,
      name: site.name,
      market: site.market,
      siteType: site.siteType,
      status: site.status,
      address: site.address,
      city: site.city,
      commissionedAt: isoOrNull(site.commissionedAt),
      removalDate: isoOrNull(site.removalDate),
      vebKey: site.vebKey,
      sourceSystem: site.sourceSystem,
      refreshedAt: iso(site.refreshedAt),
      dqScore: site.dqScore,
    },
    meters: meterRows.map((m) => ({
      meterId: m.meterId,
      type: m.type,
      status: m.status,
      identifier: m.identifier,
      identifierType: m.identifierType,
      lastReadingAt: isoOrNull(m.lastReadingAt),
      source: m.source,
    })),
    consumptionSeries: consumption
      .sort((a, b) => a.period.localeCompare(b.period))
      .map((c) => ({
        period: c.period,
        billedKwh: c.billedKwh,
        meteredKwh: c.meteredKwh,
        estimatedKwh: c.estimatedKwh,
      })),
    invoiceTrend,
    invoices: invRows
      .sort((a, b) => b.periodStart.localeCompare(a.periodStart))
      .map((i) => invSummary(i, stats.get(i.invoiceKey))),
    exceptions: excRows.map((e) => expItem(e, now)),
    anomalies: (site.anomalies ?? []) as SiteDetail["anomalies"],
    suppliers: (site.supplierIds ?? []).map((id) => {
      const sup = supplierRows.find((x) => x.supplierId === id);
      const tariff = activeTariff(id);
      return {
        supplierId: id,
        name: sup?.name ?? id,
        contractRef: `CTR-${id.replace("SUP-", "")}-${site.siteId.replace("SITE-", "")}`,
        tariffCode: tariff?.tariffCode ?? null,
      };
    }),
    lifecycle: lifecycle
      .sort((a, b) => a.at.getTime() - b.at.getTime())
      .map((e) => ({
        id: e.id,
        at: iso(e.at),
        actor: e.actor,
        kind: e.kind,
        title: e.title,
        detail: e.detail,
        entityType: e.entityType,
        entityId: e.entityId,
      })),
    currency: marketRows.find((m) => m.code === site.market)?.currency ?? "EUR",
  };
  res.json(body);
}));

export default router;
