import { useListUploads } from "@workspace/api-client-react";
import { useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { FileSpreadsheet, ArrowRight, CheckCircle2, Upload } from "lucide-react";

export default function Mappings() {
  const { data: uploads, isLoading, error } = useListUploads({});
  const [, setLocation] = useLocation();

  if (isLoading) {
    return (
      <div className="p-8 space-y-6">
        <div className="h-8 w-48 bg-muted animate-pulse rounded" />
        <div className="h-64 w-full bg-muted animate-pulse rounded" />
      </div>
    );
  }

  if (error || !uploads) {
    return (
      <div className="p-8">
        <Alert variant="destructive">
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>Failed to load the mapping queue.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const queue = uploads.filter((u) => (u.nextAction ?? "").toLowerCase().includes("mapping"));

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="pb-4 border-b">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <FileSpreadsheet className="h-6 w-6 text-primary" />
          Mapping Studio
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Resolve column mappings and unknown identifiers for stalled ingest batches.
        </p>
      </div>

      {queue.length === 0 ? (
        <div className="border rounded-md bg-card py-16 flex flex-col items-center justify-center text-center">
          <CheckCircle2 className="h-10 w-10 text-green-500 mb-3" />
          <p className="font-medium">No batches waiting on mapping</p>
          <p className="text-sm text-muted-foreground mt-1 max-w-md">
            When an ingest run stalls on unmapped columns or unknown site / meter identifiers, the
            batch appears here for resolution.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => setLocation("/uploads")}
            data-testid="button-goto-uploads"
          >
            <Upload className="h-3.5 w-3.5 mr-2" /> Open Upload Centre
          </Button>
        </div>
      ) : (
        <div className="border rounded-md bg-card">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>File / Batch ID</TableHead>
                <TableHead>Market</TableHead>
                <TableHead>Supplier</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Required Action</TableHead>
                <TableHead>Uploaded</TableHead>
                <TableHead className="text-right">Workspace</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {queue.map((u) => (
                <TableRow
                  key={u.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setLocation(`/mappings/${u.id}`)}
                  data-testid={`row-mapping-${u.id}`}
                >
                  <TableCell>
                    <div className="font-medium text-sm">{u.fileName}</div>
                    <div className="font-mono text-[10px] text-muted-foreground mt-1">{u.id}</div>
                  </TableCell>
                  <TableCell className="font-mono text-sm uppercase">{u.market}</TableCell>
                  <TableCell className="text-sm truncate max-w-[150px]">{u.supplierName || "-"}</TableCell>
                  <TableCell><StatusBadge status={u.status} /></TableCell>
                  <TableCell className="text-sm text-muted-foreground max-w-[260px] truncate" title={u.nextAction ?? undefined}>
                    {u.nextAction}
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(u.uploadedAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      className="border-amber-200 text-amber-700 hover:bg-amber-50"
                      onClick={(e) => { e.stopPropagation(); setLocation(`/mappings/${u.id}`); }}
                      data-testid={`button-open-mapping-${u.id}`}
                    >
                      Open <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                    </Button>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}
    </div>
  );
}
