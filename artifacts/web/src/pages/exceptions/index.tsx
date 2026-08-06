import { useListExceptions, useGetExceptionSummary } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { SeverityBadge, StatusBadge } from "@/components/ui/status-badge";
import { ShieldAlert, Filter, Search, ArrowRight } from "lucide-react";
import { KpiCard } from "@/components/ui/kpi-card";
import { Input } from "@/components/ui/input";

export default function Exceptions() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const market = searchParams.get("market") || undefined;
  
  const { data: page, isLoading } = useListExceptions({ market, pageSize: 20 });
  const { data: summary } = useGetExceptionSummary({ market });

  const formatCurrency = (val: number, currency: string = "EUR") => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-primary" />
            Exception Workbench
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage and resolve energy spend anomalies.</p>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard title="Open Exceptions" value={summary.open} />
          <KpiCard title="Value at Risk" value={formatCurrency(summary.openValue, summary.currency)} status="error" />
          <KpiCard title="Overdue SLA" value={summary.overdue} status="warning" />
          <div className="flex gap-2 col-span-1 overflow-x-auto p-2 bg-card border rounded-xl">
            {summary.bySeverity.map(s => (
              <div key={s.key} className="flex-1 text-center py-2 px-1 border-r last:border-0">
                <div className="text-[10px] font-semibold text-muted-foreground uppercase">{s.key}</div>
                <div className={`font-bold text-lg tnum ${s.key === 'CRITICAL' ? 'text-red-600' : ''}`}>{s.count}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search rule, supplier, invoice..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">Acknowledge</Button>
          <Button variant="outline" size="sm">Assign</Button>
          <Button variant="outline" className="border-dashed ml-2">
            <Filter className="mr-2 h-4 w-4" />
            Filter
          </Button>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-12"></TableHead>
              <TableHead>Exception ID</TableHead>
              <TableHead>Rule / Description</TableHead>
              <TableHead>Supplier / Entity</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Value at Risk</TableHead>
              <TableHead className="text-right">Age</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : page?.items.map((ex) => (
              <TableRow key={ex.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/exceptions/${ex.id}`)}>
                <TableCell>
                  <input type="checkbox" onClick={e => e.stopPropagation()} className="rounded border-gray-300" />
                </TableCell>
                <TableCell className="font-mono text-xs">{ex.id.substring(0,8)}</TableCell>
                <TableCell>
                  <div className="font-medium text-sm text-primary">{ex.ruleName}</div>
                  <div className="text-xs text-muted-foreground truncate max-w-[300px]">{ex.title}</div>
                </TableCell>
                <TableCell>
                  <div className="text-sm">{ex.supplierName || ex.entityId}</div>
                  <div className="font-mono text-[10px] uppercase text-muted-foreground">{ex.market}</div>
                </TableCell>
                <TableCell><SeverityBadge severity={ex.severity} /></TableCell>
                <TableCell><StatusBadge status={ex.status} /></TableCell>
                <TableCell className="text-right font-medium tnum text-red-600">
                  {formatCurrency(ex.deltaAmount || 0, ex.currency)}
                </TableCell>
                <TableCell className="text-right">
                  <div className={`tnum ${ex.slaStatus === 'OVERDUE' ? 'text-red-600 font-bold' : ''}`}>
                    {ex.ageDays}d
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {page?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                  No exceptions found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}