import {
  useGetMappingWorkspace,
  useResolveMappingDecision,
  getGetMappingWorkspaceQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { ArrowLeft, CheckCircle2, AlertTriangle, Columns, LayoutGrid, ExternalLink } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

function errText(e: unknown): string {
  const anyE = e as { data?: { error?: string }; message?: string };
  return anyE?.data?.error ?? anyE?.message ?? "The API rejected the request.";
}

export default function MappingDetail({ params }: { params: { uploadId: string } }) {
  const [, setLocation] = useLocation();
  const { data: workspace, isLoading, error } = useGetMappingWorkspace(params.uploadId);
  const resolveDecision = useResolveMappingDecision();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [manualKeys, setManualKeys] = useState<Record<string, string>>({});
  const [manualOpen, setManualOpen] = useState<Record<string, boolean>>({});

  if (isLoading) return <div className="p-8">Loading mapping studio...</div>;
  if (error || !workspace) return <div className="p-8">Error loading mapping workspace.</div>;

  const pending = workspace.unresolvedIdentifiers;
  const released = workspace.upload.status === "VALIDATED";

  const resolve = async (decisionId: string, targetKey: string) => {
    if (!targetKey.trim()) return;
    const isLast = pending.length === 1;
    try {
      await resolveDecision.mutateAsync({ data: { decisionId, targetKey: targetKey.trim() } });
      await queryClient.invalidateQueries({ queryKey: getGetMappingWorkspaceQueryKey(params.uploadId) });
      await queryClient.invalidateQueries({
        predicate: (q) => {
          const k = String(q.queryKey[0] ?? "");
          return k.startsWith("/uploads") || k.startsWith("/invoices");
        },
      });
      if (isLast) {
        toast({
          title: "All identifiers resolved — batch released",
          description: "The mapped rows were ingested as invoices. Check Invoice Explorer.",
        });
      } else {
        toast({ title: "Identifier resolved", description: `${decisionId} → ${targetKey.trim()}` });
      }
    } catch (e) {
      toast({ title: "Resolution failed", description: errText(e), variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-50 overflow-hidden">
      <div className="bg-white border-b px-4 py-3 flex justify-between items-center shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/uploads")} data-testid="button-back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              Mapping Studio
              <StatusBadge status={released ? "VALIDATED" : "IN_PROGRESS"} size="sm" />
            </h1>
            <p className="text-xs text-muted-foreground font-mono">{workspace.upload.fileName} • {workspace.upload.supplierName}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2 text-sm">
            <span className="text-muted-foreground">Mandatory Coverage:</span>
            <div className="w-24">
              <Progress value={workspace.coveragePct} className="h-2" />
            </div>
            <span className="font-mono">{workspace.coveragePct}%</span>
          </div>
          <div className="h-6 w-px bg-border mx-1" />
          {released ? (
            <Button size="sm" className="bg-primary hover:bg-primary/90" onClick={() => setLocation("/invoices")} data-testid="button-open-invoices">
              <ExternalLink className="h-3 w-3 mr-2" /> Open Invoice Explorer
            </Button>
          ) : (
            <Button size="sm" className="bg-primary hover:bg-primary/90" disabled data-testid="button-submit-mapping">
              Resolve {pending.length} identifier{pending.length === 1 ? "" : "s"} to release
            </Button>
          )}
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left/Center pane: source vs target */}
        <div className="flex-1 flex flex-col border-r bg-white">
          <div className="p-3 border-b bg-muted/20 flex justify-between items-center">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Columns className="h-4 w-4" /> Column Mapping
            </h2>
            {workspace.template && (
              <span className="text-xs text-muted-foreground">Template: <span className="font-mono">{workspace.template.name}</span></span>
            )}
          </div>
          <div className="flex-1 overflow-y-auto p-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[30%]">Source Column</TableHead>
                  <TableHead className="w-[30%]">Target Field</TableHead>
                  <TableHead className="w-[20%]">Transform</TableHead>
                  <TableHead className="w-[20%]">Sample Data</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspace.sourceColumns.map((col, i) => (
                  <TableRow key={i}>
                    <TableCell className="font-mono text-xs">{col.sourceColumn}</TableCell>
                    <TableCell>
                      {col.mappedTo ? (
                        <div className="flex items-center gap-2 text-sm">
                          <CheckCircle2 className="h-3 w-3 text-green-500" />
                          <span className="font-medium text-green-700 bg-green-50 px-2 py-0.5 rounded">{col.mappedTo}</span>
                        </div>
                      ) : (
                        <div className="flex items-center gap-2 text-sm">
                          <AlertTriangle className="h-3 w-3 text-amber-500" />
                          <span className="text-muted-foreground italic">Unmapped</span>
                          {col.required && <span className="text-[10px] text-red-500 uppercase font-bold">Required</span>}
                        </div>
                      )}
                    </TableCell>
                    <TableCell>
                      {col.transform ? (
                        <span className="text-[10px] font-mono bg-zinc-100 px-1.5 py-0.5 rounded border">{col.transform}</span>
                      ) : (
                        <span className="text-muted-foreground">-</span>
                      )}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground truncate max-w-[150px]">
                      {col.samples[0] || "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>

        {/* Right pane: identifier resolution */}
        <div className="w-80 flex flex-col bg-zinc-50">
          <div className="p-3 border-b bg-white flex justify-between items-center">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <LayoutGrid className="h-4 w-4" /> Identifier Resolution
            </h2>
            <StatusBadge status={pending.length > 0 ? "WARNING" : "SUCCESS"} size="sm">
              {pending.length} Pending
            </StatusBadge>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {released && (
              <div className="bg-green-50 border border-green-200 rounded-lg p-3 text-sm text-green-800 flex items-start gap-2">
                <CheckCircle2 className="h-4 w-4 mt-0.5 shrink-0" />
                <div>
                  <p className="font-semibold">Batch released</p>
                  <p className="text-xs mt-1">{workspace.upload.nextAction ?? "Rows ingested as invoices."}</p>
                </div>
              </div>
            )}
            {pending.length === 0 && !released && (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <CheckCircle2 className="h-8 w-8 text-green-500 mx-auto mb-2" />
                All identifiers resolved.
              </div>
            )}
            {pending.map((id) => (
              <div key={id.id} className="bg-white border rounded-lg p-3 shadow-sm">
                <div className="flex justify-between items-start mb-2">
                  <span className="text-xs font-semibold uppercase text-muted-foreground">{id.sourceType}</span>
                </div>
                <div className="font-mono text-sm mb-3 bg-muted p-1.5 rounded">{id.sourceValue}</div>

                <div className="space-y-2">
                  <p className="text-xs text-muted-foreground">Suggested Matches:</p>
                  {id.suggestions?.map((s, i) => (
                    <div key={i} className="flex justify-between items-center p-1.5 hover:bg-muted/50 rounded border border-transparent hover:border-border">
                      <div className="truncate max-w-[150px] text-xs" title={s.targetLabel ?? s.targetKey}>{s.targetLabel ?? s.targetKey}</div>
                      <div className="flex items-center gap-2">
                        <span className={`text-[10px] ${(s.confidence || 0) > 0.9 ? "text-green-600" : "text-amber-600"}`}>
                          {Math.round((s.confidence || 0) * 100)}%
                        </span>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-6 px-2 text-[10px]"
                          disabled={resolveDecision.isPending}
                          onClick={() => resolve(id.id, s.targetKey)}
                          data-testid={`button-select-${id.id}-${s.targetKey}`}
                        >
                          Select
                        </Button>
                      </div>
                    </div>
                  ))}
                  <div className="pt-2 mt-2 border-t space-y-2">
                    {manualOpen[id.id] ? (
                      <div className="flex gap-1.5">
                        <Input
                          placeholder="Site key e.g. UK-S004"
                          value={manualKeys[id.id] ?? ""}
                          onChange={(e) => setManualKeys({ ...manualKeys, [id.id]: e.target.value })}
                          className="h-7 text-xs font-mono"
                          data-testid={`input-manual-${id.id}`}
                        />
                        <Button
                          size="sm"
                          className="h-7 text-xs px-2"
                          disabled={resolveDecision.isPending || !(manualKeys[id.id] ?? "").trim()}
                          onClick={() => resolve(id.id, manualKeys[id.id] ?? "")}
                          data-testid={`button-manual-apply-${id.id}`}
                        >
                          Apply
                        </Button>
                      </div>
                    ) : (
                      <Button
                        variant="outline"
                        size="sm"
                        className="w-full text-xs h-7"
                        onClick={() => setManualOpen({ ...manualOpen, [id.id]: true })}
                        data-testid={`button-manual-${id.id}`}
                      >
                        Enter key manually
                      </Button>
                    )}
                  </div>
                </div>
              </div>
            ))}

            {workspace.resolvedIdentifiers.length > 0 && (
              <div className="pt-2">
                <p className="text-xs font-semibold uppercase text-muted-foreground mb-2">Resolved</p>
                <div className="space-y-2">
                  {workspace.resolvedIdentifiers.map((id) => (
                    <div key={id.id} className="bg-white border rounded-lg p-2.5 shadow-sm flex items-center justify-between gap-2">
                      <div className="min-w-0">
                        <p className="font-mono text-xs truncate">{id.sourceValue}</p>
                        <p className="text-[10px] text-muted-foreground truncate">→ {id.targetLabel ?? id.targetKey}</p>
                      </div>
                      <CheckCircle2 className="h-4 w-4 text-green-500 shrink-0" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
