import { useGetRecoveryLedger, useGetRecoverySummary } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Activity, Download, Filter, Search } from "lucide-react";
import { KpiCard } from "@/components/ui/kpi-card";
import { Input } from "@/components/ui/input";

export default function Recoveries() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const market = searchParams.get("market") || undefined;
  
  const { data: ledger, isLoading } = useGetRecoveryLedger({ market });
  const { data: summary } = useGetRecoverySummary({ market });

  const formatCurrency = (val: number, currency: string = "EUR") => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            Recovery Tracker
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Financial ledger of realized and pending recoveries.</p>
        </div>
      </div>

      {summary && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <KpiCard title="Total Detected" value={formatCurrency(summary.detected, summary.currency)} />
          <KpiCard title="Total Disputed" value={formatCurrency(summary.disputed, summary.currency)} status="warning" />
          <KpiCard title="Total Recovered" value={formatCurrency(summary.recovered, summary.currency)} status="success" />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search supplier, dispute ref, credit note..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="border-dashed">
            <Filter className="mr-2 h-4 w-4" />
            Filter
          </Button>
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export Ledger
          </Button>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Recovery ID</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Type</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Linked Ref</TableHead>
              <TableHead className="text-right">Amount</TableHead>
              <TableHead className="text-right">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : ledger?.items.map((rec) => (
              <TableRow key={rec.id} className="hover:bg-muted/50">
                <TableCell className="font-mono text-xs text-primary">{rec.id}</TableCell>
                <TableCell>
                  <div className="font-medium text-sm">{rec.supplierName}</div>
                  <div className="text-[10px] text-muted-foreground uppercase">{rec.market}</div>
                </TableCell>
                <TableCell><span className="text-xs uppercase bg-muted px-2 py-1 rounded">{rec.outcome}</span></TableCell>
                <TableCell><StatusBadge status={rec.status} /></TableCell>
                <TableCell>
                  {rec.disputeId ? (
                    <Link href={`/disputes/${rec.disputeId}`} className="text-xs font-mono text-primary hover:underline block">
                      {rec.disputeId}
                    </Link>
                  ) : <span className="text-xs text-muted-foreground">-</span>}
                  {rec.reference && <div className="text-xs font-mono mt-1 text-zinc-500">CN: {rec.reference}</div>}
                </TableCell>
                <TableCell className="text-right font-bold tnum text-green-600">
                  {formatCurrency(rec.amount, rec.currency)}
                </TableCell>
                <TableCell className="text-right text-sm text-muted-foreground">
                  {new Date(rec.recordedAt).toLocaleDateString()}
                </TableCell>
              </TableRow>
            ))}
            {ledger?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                  No recovery records found.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}