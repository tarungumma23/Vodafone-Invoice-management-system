import { useListInvoices, useGetInvoiceKpis } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { FileText, Filter, Download, Search } from "lucide-react";
import { KpiCard } from "@/components/ui/kpi-card";
import { Input } from "@/components/ui/input";

export default function Invoices() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const market = searchParams.get("market") || undefined;
  
  const { data: page, isLoading } = useListInvoices({ market, pageSize: 20 });
  const { data: kpis } = useGetInvoiceKpis({ market });

  const formatCurrency = (val: number, currency: string = "EUR") => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            Invoice Explorer
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Search, filter, and drill into energy invoices.</p>
        </div>
      </div>

      {kpis && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <KpiCard title="Total Invoices" value={kpis.invoiceCount} />
          <KpiCard title="Total Spend" value={formatCurrency(kpis.totalSpend, kpis.currency)} />
          <KpiCard title="Exceptions Open" value={kpis.openExceptions} status="warning" />
          <KpiCard title="Value at Risk" value={formatCurrency(kpis.openExceptionValue, kpis.currency)} status="error" />
        </div>
      )}

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search invoice number, supplier, or site..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="border-dashed">
            <Filter className="mr-2 h-4 w-4" />
            Filter
          </Button>
          <Button variant="outline">
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Invoice No.</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Period</TableHead>
              <TableHead className="text-right">Net</TableHead>
              <TableHead className="text-right">Gross</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Exceptions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={8} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : page?.items.map((inv) => (
              <TableRow key={inv.invoiceKey} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/invoices/${inv.invoiceKey}`)}>
                <TableCell>
                  <div className="font-medium text-sm">{inv.invoiceNumber}</div>
                  <div className="text-[10px] text-muted-foreground uppercase">{inv.source}</div>
                </TableCell>
                <TableCell className="text-sm">{inv.supplierName}</TableCell>
                <TableCell className="font-mono text-sm uppercase">{inv.market}</TableCell>
                <TableCell className="text-sm text-muted-foreground">
                  {new Date(inv.periodStart).toLocaleDateString(undefined, { month: 'short', year: '2-digit'})} - {new Date(inv.periodEnd).toLocaleDateString(undefined, { month: 'short', year: '2-digit'})}
                </TableCell>
                <TableCell className="text-right tnum">{formatCurrency(inv.netTotal, inv.currency)}</TableCell>
                <TableCell className="text-right font-medium tnum">{formatCurrency(inv.grossTotal, inv.currency)}</TableCell>
                <TableCell>
                  <StatusBadge status={inv.status} />
                </TableCell>
                <TableCell>
                  {inv.exceptionCount > 0 ? (
                    <div className="flex flex-col">
                      <span className="text-xs font-bold text-red-600">{inv.exceptionCount}</span>
                      <span className="text-[10px] text-muted-foreground tnum">{formatCurrency(inv.openExceptionValue || 0, inv.currency)}</span>
                    </div>
                  ) : (
                    <span className="text-xs text-muted-foreground">-</span>
                  )}
                </TableCell>
              </TableRow>
            ))}
            {page?.items.length === 0 && (
              <TableRow>
                <TableCell colSpan={8} className="text-center py-12 text-muted-foreground">
                  No invoices found matching criteria.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}