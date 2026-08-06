import { useListDisputes } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Scale, Plus, Filter, Search, Download } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function Disputes() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const market = searchParams.get("market") || undefined;
  
  const { data: page, isLoading } = useListDisputes({ market });

  const formatCurrency = (val: number, currency: string = "EUR") => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency, maximumFractionDigits: 0 }).format(val);
  };

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Scale className="h-6 w-6 text-primary" />
            Dispute Tracker
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage active supplier disputes and evidence packs.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setLocation("/disputes/new")} className="bg-primary hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" />
            New Dispute
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search dispute ref, supplier..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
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
              <TableHead>Reference</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Exceptions Linked</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Disputed Value</TableHead>
              <TableHead className="text-right">Date</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={7} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : page?.map((disp) => (
              <TableRow key={disp.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/disputes/${disp.id}`)}>
                <TableCell>
                  <div className="font-medium font-mono text-sm">{disp.id}</div>
                  <div className="text-xs text-muted-foreground">v{disp.packVersion}</div>
                </TableCell>
                <TableCell className="font-medium text-sm">{disp.supplierName}</TableCell>
                <TableCell className="font-mono text-xs uppercase">{disp.market}</TableCell>
                <TableCell>
                  <span className="inline-flex items-center justify-center px-2 py-1 rounded bg-muted text-xs font-medium">
                    {disp.exceptionIds.length} item(s)
                  </span>
                </TableCell>
                <TableCell><StatusBadge status={disp.status} /></TableCell>
                <TableCell className="text-right font-bold tnum">
                  {formatCurrency(disp.amount, disp.currency)}
                </TableCell>
                <TableCell className="text-right text-muted-foreground tnum">
                  {new Date(disp.createdAt).toLocaleDateString()}
                </TableCell>
              </TableRow>
            ))}
            {page?.length === 0 && (
              <TableRow>
                <TableCell colSpan={7} className="text-center py-12 text-muted-foreground border-dashed">
                  No disputes active.
                </TableCell>
              </TableRow>
            )}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}