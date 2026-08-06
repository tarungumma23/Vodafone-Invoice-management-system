import { useGetCockpit, useGetSession, useGetExceptionSummary, useListSites, useListExceptions } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { KpiCard } from "@/components/ui/kpi-card";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { AlertTriangle, Download, Filter, LayoutDashboard, RefreshCw, AlertCircle } from "lucide-react";
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Legend } from "recharts";
import { SiteAnomalyScatter } from "@/components/cockpit/site-anomaly-scatter";
import { DqRadar } from "@/components/cockpit/dq-radar";
import { ExceptionPareto } from "@/components/cockpit/exception-pareto";
import { ExceptionAgeing } from "@/components/cockpit/exception-ageing";
import { MarketRuleHeatmap } from "@/components/cockpit/market-rule-heatmap";
import { SeverityDonut } from "@/components/cockpit/severity-donut";

export default function Cockpit() {
  const { data: session } = useGetSession();
  const { data: cockpit, isLoading, error } = useGetCockpit();
  const { data: sites } = useListSites({});
  const { data: exceptionPage } = useListExceptions({ pageSize: 200 });
  const { data: exceptionSummary } = useGetExceptionSummary({});
  const [, setLocation] = useLocation();

  if (isLoading) {
    return <div className="p-8 space-y-6">
      <div className="flex justify-between items-center mb-6">
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="h-8 w-24 bg-muted animate-pulse rounded" />
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {[...Array(5)].map((_, i) => <KpiCard key={i} title="" value="" isLoading />)}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 h-[400px] bg-muted animate-pulse rounded-lg" />
        <div className="h-[400px] bg-muted animate-pulse rounded-lg" />
      </div>
    </div>;
  }

  if (error || !cockpit) {
    return (
      <div className="p-8">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error loading cockpit</AlertTitle>
          <AlertDescription>Failed to fetch executive data. Please try again later.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: cockpit.currency, maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="p-6 space-y-6 max-w-[1600px] mx-auto">
      {/* Header & Filter Bar Mock */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <LayoutDashboard className="h-6 w-6 text-primary" />
            Executive Cockpit
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            Global view of energy spend, exceptions, and recovery across {session?.scopes.markets.join(', ') || 'all markets'}.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="h-8">
            <Filter className="mr-2 h-3.5 w-3.5" />
            FY24
          </Button>
          <Button variant="outline" size="sm" className="h-8">
            <Download className="mr-2 h-3.5 w-3.5" />
            Export
          </Button>
        </div>
      </div>

      {cockpit.dq.score < 90 && (
        <Alert className="bg-amber-50 border-amber-200 text-amber-900">
          <AlertTriangle className="h-4 w-4 text-amber-600" />
          <AlertTitle className="text-amber-800">Data Quality Warning</AlertTitle>
          <AlertDescription className="text-amber-700">
            System DQ score is {cockpit.dq.score}%. {cockpit.dq.note || "Some recent invoices may be missing or incomplete."}
          </AlertDescription>
        </Alert>
      )}

      {/* KPI Ribbon */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-4">
        {cockpit.kpis.map((kpi, idx) => (
          <KpiCard
            key={idx}
            title={kpi.label}
            value={kpi.currency ? formatCurrency(kpi.value) : kpi.value}
            unit={kpi.unit ?? undefined}
            delta={kpi.deltaPct ?? undefined}
            deltaType={kpi.deltaPct && kpi.deltaPct > 0 ? (kpi.key.includes('recovered') ? 'positive' : 'negative') : (kpi.deltaPct && kpi.deltaPct < 0 ? 'positive' : 'neutral')}
            status={(kpi.status as any) ?? undefined}
            tooltip={kpi.tooltip ?? undefined}
            onClick={kpi.drillRoute ? () => setLocation(kpi.drillRoute!) : undefined}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Trend Chart */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Spend vs Expected Variance</CardTitle>
            <CardDescription>Actual invoiced amount vs calculated expected cost</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-[350px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={cockpit.spendTrend} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="colorSpend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                    </linearGradient>
                    <linearGradient id="colorExpected" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="hsl(var(--chart-5))" stopOpacity={0.1}/>
                      <stop offset="95%" stopColor="hsl(var(--chart-5))" stopOpacity={0}/>
                    </linearGradient>
                  </defs>
                  <XAxis dataKey="period" tick={{fontSize: 12}} tickLine={false} axisLine={false} />
                  <YAxis 
                    tickFormatter={(val) => `€${(val/1000000).toFixed(1)}M`} 
                    tick={{fontSize: 12}} 
                    tickLine={false} 
                    axisLine={false} 
                    width={80}
                  />
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <RechartsTooltip 
                    formatter={(value: number) => formatCurrency(value)}
                    contentStyle={{ borderRadius: '6px', border: '1px solid hsl(var(--border))' }}
                  />
                  <Legend iconType="circle" wrapperStyle={{ fontSize: '12px' }} />
                  <Area type="monotone" dataKey="expected" name="Expected" stroke="hsl(var(--chart-5))" fillOpacity={1} fill="url(#colorExpected)" strokeWidth={2} />
                  <Area type="monotone" dataKey="spend" name="Actual Billed" stroke="hsl(var(--primary))" fillOpacity={1} fill="url(#colorSpend)" strokeWidth={2} />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </CardContent>
        </Card>

        {/* Top Exceptions Table */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Top Value Exceptions</CardTitle>
              <CardDescription>Highest value-at-risk items</CardDescription>
            </div>
            <Button variant="ghost" size="sm" onClick={() => setLocation('/exceptions')}>View All</Button>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {cockpit.topExceptions.map((ex) => (
                <div 
                  key={ex.id} 
                  className="flex flex-col gap-2 p-3 rounded-lg border bg-card hover:bg-muted/50 cursor-pointer transition-colors"
                  onClick={() => setLocation(`/exceptions/${ex.id}`)}
                >
                  <div className="flex justify-between items-start">
                    <div className="font-medium text-sm line-clamp-1">{ex.supplierName} - {ex.invoiceNumber}</div>
                    <div className="font-bold text-sm tnum whitespace-nowrap">{formatCurrency(ex.deltaAmount || 0)}</div>
                  </div>
                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    <div className="flex items-center gap-2">
                      <SeverityBadge severity={ex.severity} />
                      <span className="truncate max-w-[120px]">{ex.ruleName}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <span className="uppercase">{ex.market}</span>
                      <span className="text-zinc-300">•</span>
                      <span>{ex.ageDays}d</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Anomaly & Data Quality Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <SiteAnomalyScatter
          className="lg:col-span-2"
          sites={sites}
          exceptions={exceptionPage?.items}
          currency={cockpit.currency}
          onOpenSite={(siteId) => setLocation(`/sites/${siteId}`)}
        />
        <DqRadar dq={cockpit.dq} />
      </div>

      {/* Leakage Drivers Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ExceptionPareto
          summary={exceptionSummary}
          currency={cockpit.currency}
          onViewAll={() => setLocation("/exceptions")}
        />
        <ExceptionAgeing exceptions={exceptionPage?.items} />
      </div>

      {/* Funnel & Market Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card>
          <CardHeader>
            <CardTitle>Recovery Funnel</CardTitle>
            <CardDescription>Value progression from detection to recovery</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-6 pt-4">
              {cockpit.funnel.map((stage, idx) => {
                const maxVal = Math.max(...cockpit.funnel.map(s => s.value));
                const pct = (stage.value / maxVal) * 100;
                return (
                  <div key={stage.stage} className="relative">
                    <div className="flex justify-between text-sm mb-1">
                      <span className="font-medium">{stage.label}</span>
                      <span className="font-bold tnum">{formatCurrency(stage.value)}</span>
                    </div>
                    <div className="h-3 w-full bg-secondary rounded-full overflow-hidden">
                      <div 
                        className={`h-full rounded-full ${idx === cockpit.funnel.length - 1 ? 'bg-green-500' : 'bg-primary'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                    <div className="text-xs text-muted-foreground mt-1 text-right">
                      {stage.count} cases
                    </div>
                  </div>
                );
              })}
            </div>
          </CardContent>
        </Card>
        
        <Card>
          <CardHeader>
            <CardTitle>Market Performance</CardTitle>
            <CardDescription>Spend and DQ across regions</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="border-b text-left text-muted-foreground">
                    <th className="pb-3 font-medium">Market</th>
                    <th className="pb-3 font-medium text-right">Spend</th>
                    <th className="pb-3 font-medium text-right">Variance</th>
                    <th className="pb-3 font-medium text-right">Recovered</th>
                    <th className="pb-3 font-medium text-right">DQ</th>
                  </tr>
                </thead>
                <tbody>
                  {cockpit.marketPerformance.map((m) => (
                    <tr key={m.market} className="border-b last:border-0 hover:bg-muted/30 cursor-pointer" onClick={() => setLocation(`/invoices?market=${m.market}`)}>
                      <td className="py-3 font-medium">{m.marketName} <span className="text-xs text-muted-foreground ml-1 uppercase">{m.market}</span></td>
                      <td className="py-3 text-right tnum">{formatCurrency(m.spend)}</td>
                      <td className="py-3 text-right tnum text-red-600">+{formatCurrency(m.variance)}</td>
                      <td className="py-3 text-right tnum text-green-600">{formatCurrency(m.recoveredValue)}</td>
                      <td className="py-3 text-right tnum">
                        <span className={`px-2 py-0.5 rounded-full text-xs ${m.dqScore >= 95 ? 'bg-green-100 text-green-800' : m.dqScore >= 90 ? 'bg-amber-100 text-amber-800' : 'bg-red-100 text-red-800'}`}>
                          {m.dqScore}%
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Exception Landscape Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <MarketRuleHeatmap
          cells={cockpit.marketHeatmap}
          currency={cockpit.currency}
          onOpenExceptions={() => setLocation("/exceptions")}
        />
        <SeverityDonut summary={exceptionSummary} currency={cockpit.currency} />
      </div>
    </div>
  );
}