import {
  useListUploads,
  useCreateUpload,
  useRetryUpload,
  useGetUpload,
  useGetUploadDqMatrix,
  useListSuppliers,
  useGetSession,
  getUpload,
  getListUploadsQueryKey,
  getGetUploadQueryKey,
  getGetUploadDqMatrixQueryKey,
} from "@workspace/api-client-react";
import type { UploadBatch, UploadInputSource } from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/ui/status-badge";
import { Upload, Plus, FileText, AlertTriangle, RotateCcw, ExternalLink } from "lucide-react";
import { Progress } from "@/components/ui/progress";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { useState } from "react";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";

const SOURCE_OPTIONS: { value: UploadInputSource; label: string }[] = [
  { value: "MANUAL", label: "Manual upload" },
  { value: "SUPPLIER_PORTAL", label: "Supplier portal" },
  { value: "EMAIL_INGEST", label: "Email ingest" },
  { value: "SAP_FEED", label: "SAP feed" },
];

function lineageDot(status: string) {
  if (status === "COMPLETE") return "bg-green-500";
  if (status === "QUARANTINED" || status === "FAILED") return "bg-red-500";
  return "bg-amber-400";
}

export default function Uploads() {
  const { data: uploads, isLoading, error } = useListUploads({});
  const { data: session } = useGetSession();
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [dqOpen, setDqOpen] = useState(false);
  const [detailId, setDetailId] = useState<string | null>(null);

  const [fileName, setFileName] = useState("");
  const [source, setSource] = useState<UploadInputSource>("MANUAL");
  const [market, setMarket] = useState<string>("");
  const [supplierId, setSupplierId] = useState<string>("none");

  const createUpload = useCreateUpload();
  const retryUpload = useRetryUpload();
  const { data: suppliers } = useListSuppliers();
  const { data: dqMatrix, isLoading: dqLoading } = useGetUploadDqMatrix({
    query: { enabled: dqOpen, queryKey: getGetUploadDqMatrixQueryKey() },
  });
  const { data: detail, isLoading: detailLoading } = useGetUpload(detailId ?? "", {
    query: { enabled: !!detailId, queryKey: getGetUploadQueryKey(detailId ?? "") },
  });

  const readOnly = session?.scopes.readOnly ?? true;
  const markets = session?.scopes.markets?.length ? session.scopes.markets : ["DE", "UK"];
  const effectiveMarket = market || markets[0];
  const marketSuppliers = (suppliers ?? []).filter((s) => s.markets.includes(effectiveMarket));

  const refreshList = () => queryClient.invalidateQueries({ queryKey: getListUploadsQueryKey() });

  const resetForm = () => {
    setFileName("");
    setSource("MANUAL");
    setMarket("");
    setSupplierId("none");
  };

  const submitUpload = async () => {
    try {
      const created = await createUpload.mutateAsync({
        data: {
          fileName: fileName.trim(),
          source,
          market: effectiveMarket,
          supplierId: supplierId === "none" ? undefined : supplierId,
        },
      });
      await refreshList();
      setDialogOpen(false);
      resetForm();
      if (created.status === "QUARANTINED") {
        toast({
          title: "Duplicate detected — batch quarantined",
          description: created.errorSummary ?? "An identical file hash has already been ingested.",
          variant: "destructive",
        });
      } else {
        toast({
          title: "Upload processed",
          description: `${created.id}: 1 document is ready for review in OCR Validation.`,
        });
      }
      setDetailId(created.id);
    } catch (e: any) {
      toast({
        title: "Upload rejected",
        description: e?.message ?? "The API refused the upload.",
        variant: "destructive",
      });
    }
  };

  const handleRetry = async (u: UploadBatch) => {
    try {
      await retryUpload.mutateAsync({ uploadId: u.id });
      await refreshList();
      toast({ title: "Reprocessing started", description: `${u.id} was requeued.` });
    } catch (e: any) {
      toast({ title: "Retry failed", description: e?.message ?? "The API refused the retry.", variant: "destructive" });
    }
  };

  const jumpToOcr = async (u: UploadBatch) => {
    try {
      const d = await getUpload(u.id);
      const target =
        d.documents.find((doc) => doc.extractionStatus === "IN_VALIDATION") ??
        d.documents.find((doc) => doc.extractionStatus === "EXTRACTED" && doc.lowConfidenceFields > 0) ??
        d.documents[0];
      setLocation(target ? `/validation/${target.id}` : "/validation");
    } catch {
      setLocation("/validation");
    }
  };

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
          <AlertDescription>Failed to load uploads.</AlertDescription>
        </Alert>
      </div>
    );
  }

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="flex justify-between items-center pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Upload className="h-6 w-6 text-primary" />
            Upload Centre
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Manage data intake, OCR routing, and manual uploads.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => setDqOpen(true)} data-testid="button-dq-matrix">
            DQ Matrix
          </Button>
          {!readOnly && (
            <Button size="sm" onClick={() => setDialogOpen(true)} data-testid="button-new-upload">
              <Plus className="mr-2 h-4 w-4" />
              New Upload
            </Button>
          )}
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>File / Batch ID</TableHead>
              <TableHead>Source</TableHead>
              <TableHead>Market</TableHead>
              <TableHead>Supplier</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="w-[150px]">Progress</TableHead>
              <TableHead>Uploaded</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {uploads.map((upload) => {
              const next = (upload.nextAction ?? "").toLowerCase();
              const needsMapping = next.includes("mapping");
              const needsOcr = upload.status === "PROCESSING" || next.includes("ocr");
              return (
                <TableRow
                  key={upload.id}
                  className="cursor-pointer hover:bg-muted/50"
                  onClick={() => setDetailId(upload.id)}
                  data-testid={`row-upload-${upload.id}`}
                >
                  <TableCell>
                    <div className="font-medium text-sm text-foreground flex items-center gap-2">
                      <FileText className="h-4 w-4 text-muted-foreground" />
                      {upload.fileName}
                    </div>
                    <div className="font-mono text-[10px] text-muted-foreground mt-1">{upload.id}</div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">{upload.source.replace(/_/g, " ")}</TableCell>
                  <TableCell className="font-mono text-sm uppercase">{upload.market}</TableCell>
                  <TableCell className="text-sm truncate max-w-[150px]">{upload.supplierName || "-"}</TableCell>
                  <TableCell>
                    <div className="flex items-center">
                      <StatusBadge status={upload.status} />
                      {upload.errorCount > 0 && (
                        <span className="inline-flex items-center ml-2 text-xs font-medium text-red-600">
                          <AlertTriangle className="mr-1 h-3 w-3" />
                          {upload.errorCount}
                        </span>
                      )}
                    </div>
                    {upload.nextAction && (
                      <div className="text-[10px] text-muted-foreground mt-1 max-w-[200px] truncate" title={upload.nextAction}>
                        {upload.nextAction}
                      </div>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex flex-col gap-1.5">
                      <Progress value={upload.progressPct} className="h-1.5" />
                      <span className="text-[10px] text-muted-foreground">{upload.documentCount} docs</span>
                    </div>
                  </TableCell>
                  <TableCell className="text-sm text-muted-foreground">
                    {new Date(upload.uploadedAt).toLocaleString()}
                  </TableCell>
                  <TableCell className="text-right" onClick={(e) => e.stopPropagation()}>
                    {needsMapping ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-amber-200 text-amber-700 hover:bg-amber-50"
                        onClick={() => setLocation(`/mappings/${upload.id}`)}
                        data-testid={`button-map-${upload.id}`}
                      >
                        Map Data
                      </Button>
                    ) : needsOcr ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-blue-200 text-blue-700 hover:bg-blue-50"
                        onClick={() => jumpToOcr(upload)}
                        data-testid={`button-ocr-${upload.id}`}
                      >
                        Review OCR
                      </Button>
                    ) : upload.status === "FAILED" && !readOnly ? (
                      <Button
                        size="sm"
                        variant="outline"
                        className="border-red-200 text-red-700 hover:bg-red-50"
                        disabled={retryUpload.isPending}
                        onClick={() => handleRetry(upload)}
                        data-testid={`button-retry-${upload.id}`}
                      >
                        <RotateCcw className="h-3.5 w-3.5 mr-1.5" /> Retry
                      </Button>
                    ) : (
                      <Button size="sm" variant="ghost" onClick={() => setDetailId(upload.id)} data-testid={`button-view-${upload.id}`}>
                        View
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {/* New Upload dialog */}
      <Dialog open={dialogOpen} onOpenChange={(o) => { setDialogOpen(o); if (!o) resetForm(); }}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Manual Upload</DialogTitle>
            <DialogDescription>
              Registers a new intake batch. Re-submitting a file name that was already ingested
              demonstrates the duplicate-hash quarantine guard.
            </DialogDescription>
          </DialogHeader>
          <div className="grid gap-4 py-2">
            <div className="space-y-1.5">
              <Label htmlFor="upload-filename">File name</Label>
              <Input
                id="upload-filename"
                placeholder="e.g. EON_batch_2026-08.csv"
                value={fileName}
                onChange={(e) => setFileName(e.target.value)}
                data-testid="input-upload-filename"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Source</Label>
                <Select value={source} onValueChange={(v) => setSource(v as UploadInputSource)}>
                  <SelectTrigger data-testid="select-upload-source"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {SOURCE_OPTIONS.map((o) => (
                      <SelectItem key={o.value} value={o.value}>{o.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Market</Label>
                <Select value={effectiveMarket} onValueChange={setMarket}>
                  <SelectTrigger data-testid="select-upload-market"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {markets.map((m) => (
                      <SelectItem key={m} value={m}>{m}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Supplier (optional)</Label>
              <Select value={supplierId} onValueChange={setSupplierId}>
                <SelectTrigger data-testid="select-upload-supplier"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Not linked to a supplier</SelectItem>
                  {marketSuppliers.map((s) => (
                    <SelectItem key={s.supplierId} value={s.supplierId}>{s.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
            <Button
              onClick={submitUpload}
              disabled={!fileName.trim() || createUpload.isPending}
              data-testid="button-submit-upload"
            >
              {createUpload.isPending ? "Submitting..." : "Submit Upload"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* DQ Matrix dialog */}
      <Dialog open={dqOpen} onOpenChange={setDqOpen}>
        <DialogContent className="sm:max-w-2xl">
          <DialogHeader>
            <DialogTitle>Data Quality Matrix</DialogTitle>
            <DialogDescription>
              Per-source data quality scores from the latest ingest runs
              {dqMatrix ? ` — refreshed ${new Date(dqMatrix.refreshedAt).toLocaleString()}` : ""}.
            </DialogDescription>
          </DialogHeader>
          {dqLoading ? (
            <div className="h-40 bg-muted animate-pulse rounded" />
          ) : dqMatrix ? (
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Source</TableHead>
                  <TableHead className="text-right">Completeness</TableHead>
                  <TableHead className="text-right">Validity</TableHead>
                  <TableHead className="text-right">Uniqueness</TableHead>
                  <TableHead className="text-right">Timeliness</TableHead>
                  <TableHead className="text-right">Failed Records</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {dqMatrix.rows.map((r) => (
                  <TableRow key={r.source} data-testid={`row-dq-${r.source}`}>
                    <TableCell className="font-medium text-sm">{r.source.replace(/_/g, " ")}</TableCell>
                    {[r.completeness, r.validity, r.uniqueness, r.timeliness].map((v, i) => (
                      <TableCell key={i} className={`text-right font-mono text-sm ${v < 99 ? "text-amber-600" : ""}`}>
                        {v.toFixed(1)}%
                      </TableCell>
                    ))}
                    <TableCell className={`text-right font-mono text-sm ${r.failedRecords > 0 ? "text-red-600 font-semibold" : ""}`}>
                      {r.failedRecords}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          ) : (
            <p className="text-sm text-muted-foreground">No data quality runs recorded.</p>
          )}
        </DialogContent>
      </Dialog>

      {/* Batch detail sheet */}
      <Sheet open={!!detailId} onOpenChange={(o) => !o && setDetailId(null)}>
        <SheetContent className="sm:max-w-xl overflow-y-auto">
          {detailLoading || !detail ? (
            <div className="space-y-4 mt-8">
              <div className="h-6 w-2/3 bg-muted animate-pulse rounded" />
              <div className="h-40 w-full bg-muted animate-pulse rounded" />
            </div>
          ) : (
            <>
              <SheetHeader>
                <SheetTitle className="flex items-center gap-2 text-left">
                  {detail.batch.fileName}
                  <StatusBadge status={detail.batch.status} size="sm" />
                </SheetTitle>
                <SheetDescription className="font-mono text-xs text-left">
                  {detail.batch.id} • {detail.batch.runId}
                </SheetDescription>
              </SheetHeader>

              <div className="grid grid-cols-2 gap-x-6 gap-y-3 mt-6 text-sm">
                <div><span className="text-muted-foreground block text-xs">Source</span>{detail.batch.source.replace(/_/g, " ")}</div>
                <div><span className="text-muted-foreground block text-xs">Market</span><span className="font-mono uppercase">{detail.batch.market}</span></div>
                <div><span className="text-muted-foreground block text-xs">Supplier</span>{detail.batch.supplierName || "-"}</div>
                <div><span className="text-muted-foreground block text-xs">Uploaded by</span>{detail.batch.uploadedBy}</div>
                <div><span className="text-muted-foreground block text-xs">Uploaded at</span>{new Date(detail.batch.uploadedAt).toLocaleString()}</div>
                <div><span className="text-muted-foreground block text-xs">Content hash</span><span className="font-mono text-xs">{detail.batch.hash}</span></div>
              </div>

              <div className="mt-4">
                <div className="flex justify-between text-xs text-muted-foreground mb-1">
                  <span>Progress</span>
                  <span>{detail.batch.progressPct}% • {detail.batch.documentCount} docs</span>
                </div>
                <Progress value={detail.batch.progressPct} className="h-1.5" />
              </div>

              {detail.batch.errorSummary && (
                <Alert variant="destructive" className="mt-4">
                  <AlertTitle>Batch issue</AlertTitle>
                  <AlertDescription>{detail.batch.errorSummary}</AlertDescription>
                </Alert>
              )}

              <div className="mt-6">
                <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Processing lineage</h3>
                <ol className="space-y-3 border-l pl-4 ml-1">
                  {detail.lineage.map((step, i) => (
                    <li key={i} className="relative">
                      <span className={`absolute -left-[22.5px] top-1 h-3 w-3 rounded-full ${lineageDot(step.status)}`} />
                      <div className="text-sm font-medium">{step.step.replace(/_/g, " ")}</div>
                      <div className="text-xs text-muted-foreground">
                        {new Date(step.at).toLocaleString()}{step.detail ? ` — ${step.detail}` : ""}
                      </div>
                    </li>
                  ))}
                </ol>
              </div>

              {detail.errors.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">Errors</h3>
                  <div className="space-y-2">
                    {detail.errors.map((err, i) => (
                      <div key={i} className="text-xs bg-red-50 border border-red-100 rounded p-2 text-red-900">
                        <span className="font-mono font-semibold">{err.code}</span>
                        {err.row != null && <span className="text-red-500"> (row {err.row})</span>}: {err.message}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {detail.documents.length > 0 && (
                <div className="mt-6">
                  <h3 className="text-xs font-bold uppercase tracking-wider text-muted-foreground mb-3">
                    Documents ({detail.documents.length})
                  </h3>
                  <div className="space-y-2">
                    {detail.documents.map((doc) => (
                      <div key={doc.id} className="flex items-center justify-between gap-2 border rounded p-2">
                        <div className="min-w-0">
                          <div className="text-sm font-medium truncate">{doc.fileName}</div>
                          <div className="text-[10px] font-mono text-muted-foreground">{doc.id}</div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0">
                          {doc.lowConfidenceFields > 0 && (
                            <span className="text-xs text-red-600 font-medium">{doc.lowConfidenceFields} low-conf</span>
                          )}
                          <StatusBadge status={doc.extractionStatus} size="sm" />
                          <Button
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2"
                            onClick={() => setLocation(`/validation/${doc.id}`)}
                            data-testid={`button-doc-${doc.id}`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </Button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </SheetContent>
      </Sheet>
    </div>
  );
}
