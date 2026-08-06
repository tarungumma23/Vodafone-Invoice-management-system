import { useGetReconciliation } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Play, Download, Settings2, FileText, CheckCircle2, ShieldAlert } from "lucide-react";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip as RechartsTooltip, Cell } from "recharts";

export default function ReconciliationDetail({ params }: { params: { invoiceId: string } }) {
  const [, setLocation] = useLocation();
  const { data: recon, isLoading, error } = useGetReconciliation(params.invoiceId);

  if (isLoading) return <div className="p-8">Loading reconciliation workbench...</div>;
  if (error || !recon) return <div className="p-8 text-red-500">Error loading reconciliation data.</div>;

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: recon.currency, minimumFractionDigits: 2 }).format(val);
  };

  // Process waterfall data for Recharts (handling custom colors per step)
  const waterfallData = recon.waterfall.map(step => ({
    name: step.label,
    value: step.value,
    kind: step.kind,
  }));

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
              <Link href={`/invoices/${params.invoiceId}`} className="hover:text-foreground transition-colors flex items-center">
                <ArrowLeft className="h-3 w-3 mr-1" /> Back to Invoice
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
              Reconciliation Workbench
              <StatusBadge status={recon.status} />
            </h1>
            <p className="text-muted-foreground text-sm mt-1">
              Invoice: <span className="font-mono text-primary">{recon.invoiceNumber}</span> • {recon.supplierName} • {recon.market}
            </p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline"><Settings2 className="h-4 w-4 mr-2"/> Params</Button>
            <Button className="bg-primary hover:bg-primary/90"><Play className="h-4 w-4 mr-2"/> Re-run Engine</Button>
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1600px] mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        
        {/* KPI Strip & Chart */}
        <div className="lg:col-span-2 space-y-6">
          <div className="grid grid-cols-3 gap-4">
            <Card className="bg-zinc-900 text-white border-zinc-800">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-zinc-400 uppercase tracking-wider mb-2">Actual Billed</p>
                <p className="text-3xl font-bold tnum">{formatCurrency(recon.kpis.actualTotal)}</p>
              </CardContent>
            </Card>
            <Card className="bg-zinc-50">
              <CardContent className="p-6">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">Engine Expected</p>
                <p className="text-3xl font-bold text-zinc-700 tnum">{formatCurrency(recon.kpis.expectedTotal)}</p>
              </CardContent>
            </Card>
            <Card className={recon.kpis.variance > 0 ? "border-red-200 bg-red-50/30" : "border-green-200 bg-green-50/30"}>
              <CardContent className="p-6">
                <p className="text-sm font-medium text-muted-foreground uppercase tracking-wider mb-2">Total Variance</p>
                <div className="flex items-baseline gap-3">
                  <p className={`text-3xl font-bold tnum ${recon.kpis.variance > 0 ? "text-red-600" : "text-green-600"}`}>
                    {recon.kpis.variance > 0 ? "+" : ""}{formatCurrency(recon.kpis.variance)}
                  </p>
                  <p className={`font-semibold tnum ${recon.kpis.variance > 0 ? "text-red-600" : "text-green-600"}`}>
                    {recon.kpis.variancePct}%
                  </p>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Cost Waterfall</CardTitle>
              <CardDescription>Composition of actual billed vs calculated cost</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="h-[300px] w-full mt-4">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={waterfallData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" tick={{fontSize: 12}} tickLine={false} axisLine={false} />
                    <YAxis tickFormatter={(val) => `€${(val/1000).toFixed(0)}k`} tick={{fontSize: 12}} tickLine={false} axisLine={false} />
                    <RechartsTooltip formatter={(value: number) => formatCurrency(value)} />
                    <Bar dataKey="value" radius={[4,4,0,0]}>
                      {waterfallData.map((entry, index) => {
                        let color = "hsl(var(--primary))"; // Default red for billed total
                        if (entry.kind === "COMPONENT") color = "hsl(var(--chart-5))"; // Gray for expected comps
                        if (entry.kind === "VARIANCE") color = entry.value > 0 ? "hsl(var(--destructive))" : "hsl(var(--chart-3))";
                        if (entry.name === "Expected Total") color = "hsl(var(--chart-2))";
                        return <Cell key={`cell-${index}`} fill={color} />;
                      })}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Rule Execution Results</CardTitle>
              <CardDescription>Line-item and header validations</CardDescription>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Rule</TableHead>
                    <TableHead>Target</TableHead>
                    <TableHead className="text-right">Expected</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                    <TableHead>Result</TableHead>
                    <TableHead></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {recon.results.map(res => (
                    <TableRow key={res.id}>
                      <TableCell>
                        <div className="font-medium text-sm">{res.ruleName}</div>
                        <div className="text-[10px] font-mono text-muted-foreground">v{res.ruleVersion}</div>
                      </TableCell>
                      <TableCell className="font-mono text-xs">{res.chargeKey || "HEADER"}</TableCell>
                      <TableCell className="text-right tnum">{res.expected !== null ? formatCurrency(res.expected!) : "-"}</TableCell>
                      <TableCell className="text-right tnum">{res.actual !== null ? formatCurrency(res.actual!) : "-"}</TableCell>
                      <TableCell className={`text-right font-medium tnum ${res.variance && res.variance > 0 ? 'text-red-600' : ''}`}>
                        {res.variance !== null ? formatCurrency(res.variance!) : "-"}
                      </TableCell>
                      <TableCell>
                        <StatusBadge status={res.status} />
                      </TableCell>
                      <TableCell>
                        {res.status === "FLAG" && !res.exceptionId && (
                          <Button size="sm" variant="outline" className="text-red-600 border-red-200 hover:bg-red-50 h-7 text-xs">Raise</Button>
                        )}
                        {res.exceptionId && (
                          <Button size="sm" variant="ghost" className="h-7 text-xs text-primary" onClick={() => setLocation(`/exceptions/${res.exceptionId}`)}>
                            View EX
                          </Button>
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        {/* Right Column - Data Lineage & Context */}
        <div className="space-y-6">
          {recon.warnings.length > 0 && (
            <Card className="border-amber-200 bg-amber-50">
              <CardHeader className="py-4">
                <CardTitle className="text-amber-800 text-sm flex items-center gap-2">
                  <ShieldAlert className="h-4 w-4" /> Execution Warnings
                </CardTitle>
              </CardHeader>
              <CardContent className="pt-0">
                <ul className="list-disc pl-4 text-xs text-amber-700 space-y-1">
                  {recon.warnings.map((w, i) => <li key={i}>{w}</li>)}
                </ul>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="border-b py-4">
              <CardTitle className="text-sm font-semibold uppercase tracking-wider text-muted-foreground flex items-center gap-2">
                Data Lineage Hierarchy
              </CardTitle>
            </CardHeader>
            <CardContent className="pt-4">
              <div className="space-y-4">
                {recon.sourceHierarchy.map(lvl => (
                  <div key={lvl.level} className={`flex items-start gap-3 ${lvl.used ? 'opacity-100' : 'opacity-40 grayscale'}`}>
                    <div className="mt-0.5">
                      {lvl.used ? <CheckCircle2 className="h-4 w-4 text-green-500"/> : <div className="h-4 w-4 rounded-full border-2 border-muted"/>}
                    </div>
                    <div>
                      <p className="text-sm font-medium leading-none mb-1">{lvl.source}</p>
                      <p className="text-xs text-muted-foreground">L{lvl.level} Quality: {lvl.quality}</p>
                    </div>
                    {lvl.used && <div className="ml-auto text-[10px] font-bold uppercase bg-primary text-white px-2 py-0.5 rounded">Active</div>}
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </div>

      </div>
    </div>
  );
}