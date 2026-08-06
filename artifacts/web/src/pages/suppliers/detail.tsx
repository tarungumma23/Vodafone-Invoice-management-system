import { useGetSupplier } from "@workspace/api-client-react";
import { Link } from "wouter";
import {
  ArrowLeft,
  Building2,
  Mail,
  TrendingDown,
  TrendingUp,
  Minus,
  FileText,
  Scale,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { KpiCard } from "@/components/ui/kpi-card";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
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

const fmtCompact = (n: number, currency: string) =>
  new Intl.NumberFormat("en-GB", { notation: "compact", maximumFractionDigits: 1 }).format(n) +
  (currency === "EUR" ? " €" : " £");

export default function SupplierDetail({ params }: { params: { supplierId: string } }) {
  const { data: detail, isLoading, error } = useGetSupplier(params.supplierId);

  if (isLoading)
    return (
      <div className="p-8 animate-pulse space-y-4">
        <div className="h-8 w-64 bg-muted rounded" />
        <div className="h-24 bg-muted rounded" />
        <div className="h-64 bg-muted rounded" />
      </div>
    );
  if (error || !detail) return <div className="p-8 text-red-500">Error loading supplier.</div>;

  const s = detail.supplier;
  const currency = detail.currency || s.currency || "EUR";
  const trendIcon = (t: string) =>
    t === "UP" ? (
      <TrendingUp className="h-3.5 w-3.5 text-red-500" />
    ) : t === "DOWN" ? (
      <TrendingDown className="h-3.5 w-3.5 text-green-600" />
    ) : (
      <Minus className="h-3.5 w-3.5 text-zinc-400" />
    );
  const maxAgeing = Math.max(1, ...detail.disputeAgeing.map((b) => b.value));

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-2 sticky top-0 z-10 shadow-sm">
        <div className="flex items-center gap-2 text-sm text-muted-foreground">
          <Link href="/suppliers" className="hover:text-foreground transition-colors flex items-center">
            <ArrowLeft className="h-3 w-3 mr-1" /> Suppliers
          </Link>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
            <Building2 className="h-6 w-6 text-primary" />
            {s.name}
            {s.markets.map((m) => (
              <Badge key={m} variant="outline" className="font-mono text-[10px] uppercase">{m}</Badge>
            ))}
          </h1>
          <p className="text-sm font-mono text-muted-foreground">ID: {s.supplierId}</p>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1500px] mx-auto w-full space-y-6">
        {/* KPI row */}
        <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
          <KpiCard title="Spend YTD" value={fmtCompact(s.spendYtd, currency)} tooltip="Gross billed spend, year to date" />
          <KpiCard title="Invoices" value={s.invoiceCount} />
          <KpiCard
            title="Exception Rate"
            value={`${s.exceptionRatePct.toFixed(1)}%`}
            status={s.exceptionRatePct > 10 ? "error" : s.exceptionRatePct > 5 ? "warning" : "success"}
          />
          <KpiCard title="Open Disputes" value={s.openDisputes} status={s.openDisputes > 0 ? "warning" : "default"} />
          <KpiCard title="Recovered YTD" value={fmtCompact(detail.recoveredValue, currency)} status="success" />
          <KpiCard
            title="DQ Score"
            value={s.dqScore.toFixed(1)}
            status={s.dqScore >= 95 ? "success" : s.dqScore >= 90 ? "warning" : "error"}
          />
        </div>

        <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
          <div className="xl:col-span-2 space-y-6">
            {/* Spend trend */}
            <Card data-testid="card-spend-trend">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Spend Trend — Cost Components</CardTitle>
              </CardHeader>
              <CardContent>
                {detail.spendTrend.length === 0 ? (
                  <p className="text-sm text-muted-foreground py-8 text-center">No spend history.</p>
                ) : (
                  <div className="h-64">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart data={detail.spendTrend} margin={{ top: 4, right: 8, bottom: 0, left: 8 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e4e4e7" />
                        <XAxis dataKey="period" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                        <YAxis
                          tick={{ fontSize: 11 }}
                          tickLine={false}
                          axisLine={false}
                          tickFormatter={(v: number) => fmtCompact(v, currency)}
                          width={70}
                        />
                        <Tooltip formatter={(v: number | string) => fmtMoney(Number(v), currency)} />
                        <Legend wrapperStyle={{ fontSize: 12 }} />
                        <Bar dataKey="commodity" name="Commodity" stackId="a" fill="#E60000" />
                        <Bar dataKey="nonCommodity" name="Non-commodity" stackId="a" fill="#52525b" />
                        <Bar dataKey="taxes" name="Taxes & levies" stackId="a" fill="#f59e0b" radius={[3, 3, 0, 0]} />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </CardContent>
            </Card>

            {/* Recent invoices */}
            <Card data-testid="card-recent-invoices">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <FileText className="h-4 w-4 text-muted-foreground" /> Recent Invoices
                </CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Invoice</TableHead>
                      <TableHead>Period</TableHead>
                      <TableHead className="text-right">Gross</TableHead>
                      <TableHead>DQ</TableHead>
                      <TableHead className="pr-6">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.invoices.slice(0, 8).map((inv) => (
                      <TableRow key={inv.invoiceKey} className="cursor-pointer hover:bg-muted/40">
                        <TableCell className="pl-6">
                          <Link href={`/invoices/${inv.invoiceKey}`} className="font-mono text-xs text-primary hover:underline">
                            {inv.invoiceNumber}
                          </Link>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {new Date(inv.periodStart).toLocaleDateString("en-GB", { month: "short", year: "numeric" })}
                        </TableCell>
                        <TableCell className="text-right font-mono text-xs">{fmtMoney(inv.grossTotal, inv.currency)}</TableCell>
                        <TableCell className="text-xs">{inv.dqScore.toFixed(0)}</TableCell>
                        <TableCell className="pr-6"><StatusBadge status={inv.status} size="sm" /></TableCell>
                      </TableRow>
                    ))}
                    {detail.invoices.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={5} className="text-center text-sm text-muted-foreground py-8">
                          No invoices for this supplier.
                        </TableCell>
                      </TableRow>
                    )}
                  </TableBody>
                </Table>
              </CardContent>
            </Card>

            {/* Disputes */}
            <Card data-testid="card-disputes">
              <CardHeader className="pb-2">
                <CardTitle className="text-base flex items-center gap-2">
                  <Scale className="h-4 w-4 text-muted-foreground" /> Disputes
                </CardTitle>
              </CardHeader>
              <CardContent className="px-0 pb-0">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="pl-6">Reference</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead className="text-right">Amount</TableHead>
                      <TableHead className="pr-6 text-right">Age (days)</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {detail.disputes.slice(0, 6).map((d) => (
                      <TableRow key={d.id}>
                        <TableCell className="pl-6">
                          <Link href={`/disputes/${d.id}`} className="font-mono text-xs text-primary hover:underline">
                            {d.reference}
                          </Link>
                        </TableCell>
                        <TableCell><StatusBadge status={d.status} size="sm" /></TableCell>
                        <TableCell className="text-right font-mono text-xs">{fmtMoney(d.amount, d.currency)}</TableCell>
                        <TableCell className="pr-6 text-right text-xs">{d.ageDays}</TableCell>
                      </TableRow>
                    ))}
                    {detail.disputes.length === 0 && (
                      <TableRow>
                        <TableCell colSpan={4} className="text-center text-sm text-muted-foreground py-8">
                          No disputes with this supplier.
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
            <Card data-testid="card-contacts">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Contacts</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {(detail.contacts ?? []).map((c, i) => (
                  <div key={i} className="flex items-start justify-between gap-2">
                    <div>
                      <p className="text-sm font-medium">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.role}</p>
                    </div>
                    <a href={`mailto:${c.email}`} className="text-xs text-primary flex items-center gap-1 hover:underline">
                      <Mail className="h-3 w-3" /> Email
                    </a>
                  </div>
                ))}
                {(detail.contacts ?? []).length === 0 && (
                  <p className="text-sm text-muted-foreground">No contacts on file.</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="card-recurring-issues">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Recurring Issues</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.recurringIssues.map((r) => (
                  <div key={r.ruleId} className="flex items-center justify-between gap-2 text-sm">
                    <div className="min-w-0">
                      <p className="truncate">{r.ruleName}</p>
                      <p className="text-xs text-muted-foreground">{r.count}× · {fmtMoney(r.value, currency)}</p>
                    </div>
                    {trendIcon(r.trend)}
                  </div>
                ))}
                {detail.recurringIssues.length === 0 && (
                  <p className="text-sm text-muted-foreground">No recurring issues detected.</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="card-dispute-ageing">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Dispute Ageing</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2.5">
                {detail.disputeAgeing.map((b) => (
                  <div key={b.bucket} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{b.bucket}</span>
                      <span className="font-mono">{b.count} · {fmtMoney(b.value, currency)}</span>
                    </div>
                    <div className="h-1.5 bg-muted rounded overflow-hidden">
                      <div className="h-full bg-primary rounded" style={{ width: `${(b.value / maxAgeing) * 100}%` }} />
                    </div>
                  </div>
                ))}
                {detail.disputeAgeing.length === 0 && (
                  <p className="text-sm text-muted-foreground">No open dispute value.</p>
                )}
              </CardContent>
            </Card>

            <Card data-testid="card-tariffs">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Tariffs</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {detail.tariffs.map((t) => (
                  <div key={t.tariffCode} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-sm truncate">{t.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">{t.tariffCode}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-xs font-mono">{t.unitRate.toFixed(4)} {t.unit}</p>
                      <StatusBadge status={t.status} size="sm" />
                    </div>
                  </div>
                ))}
                {detail.tariffs.length === 0 && <p className="text-sm text-muted-foreground">No tariffs on file.</p>}
              </CardContent>
            </Card>

            <Card data-testid="card-exception-heatmap">
              <CardHeader className="pb-2">
                <CardTitle className="text-base">Exceptions by Rule</CardTitle>
              </CardHeader>
              <CardContent className="space-y-2">
                {detail.exceptionHeatmap.map((cell, i) => (
                  <div key={i} className="flex items-center justify-between text-xs gap-2">
                    <span className="truncate">{cell.ruleName}</span>
                    <span className="font-mono shrink-0 text-muted-foreground">
                      {cell.market} · {cell.exceptionCount}× · {fmtMoney(cell.value, currency)}
                    </span>
                  </div>
                ))}
                {detail.exceptionHeatmap.length === 0 && (
                  <p className="text-sm text-muted-foreground">No exceptions recorded.</p>
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  );
}
