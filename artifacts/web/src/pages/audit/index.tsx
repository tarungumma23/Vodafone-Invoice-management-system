import { useListAuditEvents } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Search, Database, Download } from "lucide-react";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { AccessNotice } from "@/components/access-notice";

export default function Audit() {
  const { data: page, isLoading, error } = useListAuditEvents({ pageSize: 50 });

  if ((error as { status?: number } | null)?.status === 403)
    return <AccessNotice required="Auditor or Platform Admin" />;

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Database className="h-6 w-6 text-primary" />
            Audit Log
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Immutable record of all system actions and decisions.</p>
        </div>
        <Button variant="outline">
          <Download className="mr-2 h-4 w-4" /> Export CSV
        </Button>
      </div>

      <div className="flex gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1 max-w-md">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search correlation ID or entity..." className="pl-9 bg-muted/50" />
        </div>
      </div>

      <Card className="border rounded-md bg-card overflow-hidden">
        <Table>
          <TableHeader className="bg-muted/50">
            <TableRow>
              <TableHead>Timestamp</TableHead>
              <TableHead>Actor</TableHead>
              <TableHead>Action</TableHead>
              <TableHead>Entity</TableHead>
              <TableHead>Correlation ID</TableHead>
              <TableHead>Reason</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : page?.items.map((log) => (
              <TableRow key={log.id} className="text-sm font-mono hover:bg-muted/50">
                <TableCell className="text-xs whitespace-nowrap text-muted-foreground">
                  {new Date(log.at).toISOString().replace('T', ' ').substring(0,19)}
                </TableCell>
                <TableCell>
                  <span className="font-semibold text-foreground">{log.actor}</span>
                  <div className="text-[10px] text-muted-foreground uppercase">{log.actorRole}</div>
                </TableCell>
                <TableCell>
                  <span className="px-2 py-0.5 rounded bg-zinc-100 text-zinc-800 border font-bold text-[10px]">
                    {log.action}
                  </span>
                </TableCell>
                <TableCell>
                  <span className="text-muted-foreground">{log.entityType}</span> / <span className="text-primary">{log.entityId}</span>
                </TableCell>
                <TableCell className="text-[10px] text-zinc-500">{log.correlationId}</TableCell>
                <TableCell className="font-sans italic text-muted-foreground max-w-[200px] truncate" title={log.reason || ""}>
                  {log.reason || "-"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}