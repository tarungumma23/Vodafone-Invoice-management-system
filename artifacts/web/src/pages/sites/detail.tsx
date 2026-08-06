import { useGetSite } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  ArrowLeft,
  MapPin,
  Gauge,
  FileText,
  ShieldAlert,
  Building2,
  AlertTriangle,
  History,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { KpiCard } from "@/components/ui/kpi-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";

const fmtMoney = (n: number, currency: string) =>
  new Intl.NumberFormat(currency === "EUR" ? "de-DE" : "en-GB", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(n);

const fmtKwh = (n: number) => `${n.toLocaleString("en-GB")} kWh`;

const fmtDate = (d?: Date | string | null) =>
  d
    ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" })
    : "—";

export default function SiteDetail({ params }: { params: { siteId: string } }) {
  const { data: detail, isLoading, error } = useGetSite(params.siteId);

  if (isLoading)
    return (
      <div className="p-8 animate-pulse space-y-4">
        <div className="h-8 w-64 bg-muted rounded" />
        <div className="h-24 bg-muted rounded" />
        <div className="h-64 bg-muted rounded" />
      </div>
    );
  if (error || !detail) return <div className="p-8 text-red-500">Error loading site.</div>;

  const site = detail.site;
  const currency = detail.currency || "EUR";
  const openExceptions = detail.exceptions.filter((e) => e.status !== "RESOLVED" && e.status !== "FALSE_POSITIVE");

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-2 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link href="/sites" className="hover:text-foreground transition-colors flex items-center">
            <ArrowLeft className="h-3 w-3 mr-1" /> Sites
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <MapPin className="h-6 w-6 text-primary" />
            {site.name}
            <Badge variant="outline" className="font-mono text-[10px] uppercase">{site.market}</Badge>
            <StatusBadge status={site.status} size="sm" />
          </h1>
          <p className="text-sm font-mono text-muted-foreground">{site.siteId}</p>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1500px] mx-auto w-full space-y-6">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard title="Site Type" value={site.siteType} />
          <KpiCard
            title="DQ Score"
            value={site.dqScore.toFixed(1)}
            status={site.dqScore >= 95 ? "success" : site.dqScore >= 90 ? "warning" : "error"}
          />
          <KpiCard title="Meters" value={detail.meters.length} />
          <KpiCard
            title="Open Exceptions"
            value={openExceptions.length}
            status={openExceptions.length > 0 ? "warning" : "success"}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            {/* Consumption: billed vs metered */}
            <Card data-testid="card-consumption">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Consumption — Billed vs Metered</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.consumptionSeries.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">No consumption history.</p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={detail.consumptionSeries} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v: number) => `${Math.round(v / 1000)}k`}
                          width={44}
                        />
                        <Tooltip formatter={(v: number | string) => fmtKwh(Number(v))} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="billedKwh" name="Billed" fill="#E60000" radius={[3, 3, 0, 0]} />
                        <Line dataKey="meteredKwh" name="Metered" stroke="#18181b" strokeWidth={2} dot={false} />
                        <Line
                          dataKey="estimatedKwh"
                          name="Estimated"
                          stroke="#a1a1aa"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Invoice trend */}
            <Card data-testid="card-invoice-trend">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Invoiced Amount vs Expected</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.invoiceTrend.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">No invoice history.</p>
                ) : (
                  <div className="h-56">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={detail.invoiceTrend} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v: number) =>
                            new Intl.NumberFormat("en-GB", { notation: "compact" }).format(v)
                          }
                          width={52}
                        />
                        <Tooltip formatter={(v: number | string) => fmtMoney(Number(v), currency)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="amount" name="Invoiced" fill="#E60000" radius={[3, 3, 0, 0]} />
                        <Line
                          dataKey="expected"
                          name="Expected"
                          stroke="#18181b"
                          strokeWidth={2}
                          strokeDasharray="5 4"
                          dot={false}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Invoices */}
            <Card data-testid="card-site-invoices">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" /> Invoices
                </CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Invoice</TableHead>
                      <TableHead>Supplier</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead className="text-right">Gross</TableHead>
                      <TableHead className="pr-6">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.invoices.slice(0, 8).map((inv) => (
                      <TableRow key={inv.invoiceKey} className="hover:bg-muted/40">
                        <TableCell className="pl-6">
                          <Link href={`/invoices/${inv.invoiceKey}`} className="font-mono text-xs text-primary hover:underline">
                            {inv.invoiceNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs">{inv.supplierName}</TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(inv.periodStart).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{fmtMoney(inv.grossTotal, inv.currency)}</TableCell>
                        <TableCell className="pr-6"><StatusBadge status={inv.status} size="sm" /></TableCell>
                      </TableRow>
                    ))}
                    {detail.invoices.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-8">
                          No invoices reference this site.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Exceptions */}
            <Card data-testid="card-site-exceptions">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4 text-muted-foreground" /> Exceptions
                </CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Exception</TableHead>
                      <TableHead>Severity</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="pr-6 text-right">Value at Risk</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.exceptions.slice(0, 6).map((e) => (
                      <TableRow key={e.id} className="hover:bg-muted/40">
                        <TableCell className="pl-6">
                          <Link href={`/exceptions/${e.id}`} className="text-xs text-primary hover:underline">
                            {e.title}
                          </Link>
                          <p className="text-[11px] text-muted-foreground">{e.ruleName}</p>
                        </TableCell>
                        <TableCell><StatusBadge status={e.severity} size="sm" /></TableCell>
                        <TableCell><StatusBadge status={e.status} size="sm" /></TableCell>
                        <TableCell className="pr-6 text-right font-mono text-xs">
                          {e.deltaAmount != null ? fmtMoney(e.deltaAmount, e.currency) : "—"}
                        </TableCell>
                      </TableRow>
                    ))}
                    {detail.exceptions.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-8">
                          No exceptions for this site.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>
          </div>

          {/* Right column */}
          <div className="space-y-6">
            <Card data-testid="card-site-info">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Site Information</CardTitle>
              </CardHeader>
              <CardContent>
                <dl className="space-y-2.5 text-sm">
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Address</dt>
                    <dd className="text-right">{site.address ?? "—"}{site.city ? `, ${site.city}` : ""}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Commissioned</dt>
                    <dd>{fmtDate(site.commissionedAt)}</dd>
                  </div>
                  {site.removalDate && (
                    <div className="flex justify-between gap-2">
                      <dt className="text-muted-foreground">Removal Date</dt>
                      <dd className="text-red-600 font-medium">{fmtDate(site.removalDate)}</dd>
                    </div>
                  )}
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">VEB Key</dt>
                    <dd className="font-mono text-xs">{site.vebKey}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Source System</dt>
                    <dd className="font-mono text-xs">{site.sourceSystem}</dd>
                  </div>
                  <div className="flex justify-between gap-2">
                    <dt className="text-muted-foreground">Last Refreshed</dt>
                    <dd className="text-xs">{fmtDate(site.refreshedAt)}</dd>
                  </div>
                </dl>
              </CardContent>
            </Card>

            <Card data-testid="card-site-suppliers">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Building2 className="h-4 w-4 text-muted-foreground" /> Suppliers
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.suppliers.map((s) => (
                  <div key={s.supplierId} className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <Link href={`/suppliers/${s.supplierId}`} className="text-sm text-primary hover:underline">
                        {s.name}
                      </Link>
                      <p className="text-[11px] font-mono text-muted-foreground">
                        {s.contractRef ?? "—"}{s.tariffCode ? ` · ${s.tariffCode}` : ""}
                      </p>
                    </div>
                  </div>
                ))}
                {detail.suppliers.length === 0 && (
                  <p className="text-sm text-muted-foreground">No supplier contracts linked.</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="card-site-meters">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Gauge className="h-4 w-4 text-muted-foreground" /> Meters
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.meters.map((m) => (
                  <div key={m.meterId} className="border rounded-md p-2.5 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs">{m.meterId}</span>
                      <StatusBadge status={m.status} size="sm" />
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {m.type} · {m.identifierType ?? "ID"}: <span className="font-mono">{m.identifier ?? "—"}</span>
                    </p>
                    <p className="text-[11px] text-muted-foreground">
                      Source {m.source} · Last reading {fmtDate(m.lastReadingAt)}
                    </p>
                  </div>
                ))}
                {detail.meters.length === 0 && <p className="text-sm text-muted-foreground">No meters registered.</p>}
              </CardContent>
            </Card>

            <Card data-testid="card-site-anomalies">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-muted-foreground" /> Anomalies
                </CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.anomalies.map((a, i) => (
                  <div key={i} className="flex items-start gap-2">
                    <StatusBadge status={a.severity} size="sm" />
                    <div className="min-w-0">
                      <p className="text-xs">{a.note}</p>
                      <p className="text-[11px] text-muted-foreground">{a.period}</p>
                    </div>
                  </div>
                ))}
                {detail.anomalies.length === 0 && (
                  <p className="text-sm text-muted-foreground">No anomalies flagged.</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="card-site-lifecycle">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <History className="h-4 w-4 text-muted-foreground" /> Lifecycle
                </CardTitle>
              </CardHeader>
              <CardContent>
                {detail.lifecycle.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No lifecycle events recorded.</p>
                ) : (
                  <ol className="relative border-l border-border ml-2 space-y-4">
                    {detail.lifecycle.map((ev) => (
                      <li key={ev.id} className="ml-4">
                        <span className="absolute -left-[5px] mt-1.5 h-2.5 w-2.5 rounded-full bg-primary" />
                        <p className="text-sm font-medium">{ev.title}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {fmtDate(ev.at)}{ev.actor ? ` · ${ev.actor}` : ""}
                        </p>
                        {ev.detail && <p className="text-xs text-muted-foreground mt-0.5">{ev.detail}</p>}
                      </li>
                    ))}
                  </ol>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
