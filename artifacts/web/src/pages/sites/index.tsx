import { useListSites } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { MapPin, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function Sites() {
  const [, setLocation] = useLocation();
  const searchParams = new URLSearchParams(window.location.search);
  const search = searchParams.get("q") || undefined;
  
  const { data: sites, isLoading } = useListSites({ search });

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <MapPin className="h-6 w-6 text-primary" />
            Sites & Inventory
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage global energy locations and meter inventory.</p>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search by site key, name, or MPAN/POD..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Site Key</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Meters</TableHead>
              <TableHead className="text-right">YTD Spend</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : sites?.map((site) => (
              <TableRow key={site.siteId} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/sites/${site.siteId}`)}>
                <TableCell className="font-mono text-sm text-primary">{site.siteId}</TableCell>
                <TableCell className="font-medium text-sm">{site.name}</TableCell>
                <TableCell className="font-mono text-xs uppercase">{site.market}</TableCell>
                <TableCell><StatusBadge status={site.status} size="sm" /></TableCell>
                <TableCell className="text-right tnum">{site.meterCount}</TableCell>
                <TableCell className="text-right font-medium tnum">
                  {new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0 }).format(site.spendYtd || 0)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}