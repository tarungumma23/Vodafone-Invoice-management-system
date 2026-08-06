import { useListUploads, getUpload, getGetUploadQueryKey } from "@workspace/api-client-react";
import type { SourceDocument, UploadBatch } from "@workspace/api-client-react";
import { useQueries } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { CheckSquare, CheckCircle2, AlertTriangle, ArrowRight } from "lucide-react";

type QueueEntry = { doc: SourceDocument; upload: UploadBatch };

function DocTable({ entries, cta, onOpen }: { entries: QueueEntry[]; cta: string; onOpen: (id: string) => void }) {
  return (
    <div className="border rounded-md bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Document</TableHead>
            <TableHead>Batch</TableHead>
            <TableHead>Supplier</TableHead>
            <TableHead>Market</TableHead>
            <TableHead>Extraction</TableHead>
            <TableHead>Low-Confidence Fields</TableHead>
            <TableHead className="text-right">Action</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {entries.map(({ doc, upload }) => (
            <TableRow
              key={doc.id}
              className="cursor-pointer hover:bg-muted/50"
              onClick={() => onOpen(doc.id)}
              data-testid={`row-validation-${doc.id}`}
            >
              <TableCell>
                <div className="font-medium text-sm">{doc.fileName}</div>
                <div className="font-mono text-[10px] text-muted-foreground mt-1">
                  {doc.id} • {doc.pages} {doc.pages === 1 ? "page" : "pages"}
                </div>
              </TableCell>
              <TableCell className="font-mono text-xs text-muted-foreground">{upload.id}</TableCell>
              <TableCell className="text-sm truncate max-w-[160px]">{doc.supplierName || upload.supplierName || "-"}</TableCell>
              <TableCell className="font-mono text-sm uppercase">{doc.market || upload.market}</TableCell>
              <TableCell><StatusBadge status={doc.extractionStatus} /></TableCell>
              <TableCell>
                {doc.lowConfidenceFields > 0 ? (
                  <span className="inline-flex items-center text-sm font-medium text-red-600">
                    <AlertTriangle className="h-3.5 w-3.5 mr-1" /> {doc.lowConfidenceFields}
                  </span>
                ) : (
                  <span className="text-sm text-muted-foreground">0</span>
                )}
              </TableCell>
              <TableCell className="text-right">
                <Button
                  size="sm"
                  variant="outline"
                  className="border-blue-200 text-blue-700 hover:bg-blue-50"
                  onClick={(e) => { e.stopPropagation(); onOpen(doc.id); }}
                  data-testid={`button-validate-${doc.id}`}
                >
                  {cta} <ArrowRight className="h-3.5 w-3.5 ml-1.5" />
                </Button>
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export default function Validation() {
  const { data: uploads, isLoading, error } = useListUploads({});
  const [, setLocation] = useLocation();

  const candidates = (uploads ?? []).filter(
    (u) => u.status === "PROCESSING" || (u.nextAction ?? "").toLowerCase().includes("ocr"),
  );

  const detailQueries = useQueries({
    queries: candidates.map((u) => ({
      queryKey: getGetUploadQueryKey(u.id),
      queryFn: () => getUpload(u.id),
    })),
  });

  if (isLoading || detailQueries.some((q) => q.isLoading)) {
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
          <AlertDescription>Failed to load the validation queue.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const failedBatches = candidates.filter((_, i) => detailQueries[i]?.isError);
  const entries: QueueEntry[] = detailQueries.flatMap((q, i) =>
    q.data ? q.data.documents.map((doc) => ({ doc, upload: candidates[i] })) : [],
  );
  const needsReview = entries.filter(
    ({ doc }) =>
      doc.extractionStatus === "IN_VALIDATION" ||
      (doc.extractionStatus === "EXTRACTED" && doc.lowConfidenceFields > 0),
  );
  const processed = entries.filter((e) => !needsReview.includes(e));
  const open = (id: string) => setLocation(`/validation/${id}`);

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="pb-4 border-b">
        <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
          <CheckSquare className="h-6 w-6 text-primary" />
          OCR Validation
        </h1>
        <p className="text-sm text-muted-foreground mt-1">
          Review extracted invoice fields that fell below the 90% confidence gate.
        </p>
      </div>

      {failedBatches.length > 0 && (
        <Alert variant="destructive" data-testid="alert-validation-load-failed">
          <AlertTitle>Some batches could not be loaded</AlertTitle>
          <AlertDescription>
            Documents from {failedBatches.map((u) => u.id).join(", ")} are missing from this queue
            because the batch detail failed to load. The counts below may be incomplete.
          </AlertDescription>
        </Alert>
      )}

      <div>
        <h2 className="text-sm font-semibold mb-2">
          Needs review{needsReview.length > 0 && <span className="ml-2 text-xs font-normal text-red-600">{needsReview.length} pending</span>}
        </h2>
        {needsReview.length === 0 ? (
          <div className="border rounded-md bg-card py-12 flex flex-col items-center justify-center text-center">
            <CheckCircle2 className="h-10 w-10 text-green-500 mb-3" />
            <p className="font-medium">Validation queue is clear</p>
            <p className="text-sm text-muted-foreground mt-1 max-w-md">
              Documents land here when OCR extraction produces fields below the confidence
              threshold. New batches arrive via the Upload Centre.
            </p>
          </div>
        ) : (
          <DocTable entries={needsReview} cta="Validate" onOpen={open} />
        )}
      </div>

      {processed.length > 0 && (
        <div>
          <h2 className="text-sm font-semibold mb-2 text-muted-foreground">Recently processed in active batches</h2>
          <DocTable entries={processed} cta="View" onOpen={open} />
        </div>
      )}
    </div>
  );
}
