import { useListSuppliers } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Building2, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function Suppliers() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const search = searchParams.get("q") || undefined;
  
  const { data: suppliers, isLoading } = useListSuppliers({});

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Building2 className="h-6 w-6 text-primary" />
            Suppliers
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Vendor performance and exception tracking.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search supplier name or ID..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Supplier ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Markets</TableHead>
              <TableHead className="text-right">YTD Spend</TableHead>
              <TableHead className="text-right">Exception Rate</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={5} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : suppliers?.map((sup) => (
              <TableRow key={sup.supplierId} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/suppliers/${sup.supplierId}`)}>
                <TableCell className="font-mono text-sm text-primary">{sup.supplierId}</TableCell>
                <TableCell className="font-medium text-sm">{sup.name}</TableCell>
                <TableCell className="font-mono text-xs uppercase">{sup.markets.join(", ")}</TableCell>
                <TableCell className="text-right font-medium tnum">
                  {new Intl.NumberFormat('en-GB', { style: 'currency', currency: sup.currency, maximumFractionDigits: 0 }).format(sup.spendYtd || 0)}
                </TableCell>
                <TableCell className="text-right tnum">
                  <span className={`px-2 py-0.5 rounded text-xs ${(sup.exceptionRatePct || 0) > 10 ? 'bg-red-100 text-red-800' : 'text-muted-foreground'}`}>
                    {((sup.exceptionRatePct || 0)).toFixed(1)}%
                  </span>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}