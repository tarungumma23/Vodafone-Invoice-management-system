import {
  useGetExtractionWorkspace,
  useValidateOcr,
  getGetExtractionWorkspaceQueryKey,
} from "@workspace/api-client-react";
import { useQueryClient } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  ZoomIn,
  ZoomOut,
  Check,
  Save,
  AlertTriangle,
  ShieldCheck,
  CheckCheck,
} from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

const GROUP_ORDER = ["HEADER", "SUPPLIER", "PERIOD", "AMOUNTS", "CONSUMPTION", "LINE_ITEM"];

function errText(e: unknown): string {
  const anyE = e as { data?: { error?: string; reason?: string }; message?: string };
  return anyE?.data?.error ?? anyE?.data?.reason ?? anyE?.message ?? "The API rejected the request.";
}

export default function ValidationDetail({ params }: { params: { documentId: string } }) {
  const [, setLocation] = useLocation();
  const { data: workspace, isLoading, error } = useGetExtractionWorkspace(params.documentId);
  const validateOcr = useValidateOcr();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [edits, setEdits] = useState<Record<string, string>>({});
  const [confirmedIds, setConfirmedIds] = useState<Set<string>>(new Set());

  if (isLoading) return <div className="p-8">Loading OCR station...</div>;
  if (error || !workspace) return <div className="p-8">Error loading OCR workspace.</div>;

  const serverResolved = (status?: string | null) =>
    status === "CORRECTED" || status === "CONFIRMED";
  const isResolved = (f: { id: string; status?: string | null; confidence: number }) =>
    f.confidence >= 0.9 || serverResolved(f.status) || edits[f.id] !== undefined || confirmedIds.has(f.id);
  const openLow = workspace.fields.filter((f) => !isResolved(f));
  const validated = workspace.document.extractionStatus === "VALIDATED";

  const buildFieldPayload = () => {
    const payload: { fieldId: string; correctedValue?: string | null; status?: "EXTRACTED" | "CORRECTED" | "CONFIRMED" | "UNREADABLE" | null }[] = [];
    for (const [fieldId, correctedValue] of Object.entries(edits)) {
      payload.push({ fieldId, correctedValue, status: "CORRECTED" });
    }
    for (const fieldId of confirmedIds) {
      if (edits[fieldId] === undefined) payload.push({ fieldId, status: "CONFIRMED" });
    }
    return payload;
  };

  const afterMutation = async () => {
    setEdits({});
    setConfirmedIds(new Set());
    await queryClient.invalidateQueries({ queryKey: getGetExtractionWorkspaceQueryKey(params.documentId) });
    await queryClient.invalidateQueries({
      predicate: (q) => {
        const k = String(q.queryKey[0] ?? "");
        return k.startsWith("/uploads") || k.startsWith("/invoices") || k.startsWith("/documents");
      },
    });
  };

  const run = async (action: "SAVE" | "ACCEPT_HIGH_CONFIDENCE" | "SUBMIT") => {
    try {
      const res = await validateOcr.mutateAsync({
        data: { documentId: params.documentId, action, fields: buildFieldPayload() },
      });
      await afterMutation();
      if (action === "SAVE") {
        toast({ title: "Draft saved", description: "Corrections stored on the document." });
      } else if (action === "ACCEPT_HIGH_CONFIDENCE") {
        toast({
          title: "High-confidence fields confirmed",
          description: "Fields at or above the 90% gate are now locked in. Review the remaining red fields.",
        });
      } else {
        const invoiceKey = res.document.invoiceKey;
        if (invoiceKey) {
          toast({
            title: `Invoice ${invoiceKey} created`,
            description: "The validated document was released as an invoice. Opening it now.",
          });
          setLocation(`/invoices/${invoiceKey}`);
        } else {
          toast({ title: "Document validated", description: "Trusted result submitted." });
          setLocation("/validation");
        }
      }
    } catch (e) {
      toast({ title: "Validation blocked", description: errText(e), variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-900 overflow-hidden">
      <div className="bg-zinc-950 border-b border-zinc-800 px-4 py-3 flex justify-between items-center shrink-0 shadow-sm z-10 text-white">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white" onClick={() => setLocation("/validation")} data-testid="button-back">
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight flex items-center gap-2">
              OCR Validation Station
              <StatusBadge status={workspace.document.extractionStatus} size="sm" variant="outline" className="border-zinc-700 text-zinc-300" />
            </h1>
            <p className="text-xs text-zinc-400 font-mono">{workspace.document.fileName}</p>
          </div>
        </div>
        <div className="flex items-center gap-4">
          <div className="text-xs text-zinc-400 flex items-center gap-3 bg-zinc-900 px-3 py-1.5 rounded-full border border-zinc-800">
            <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-green-500" /> {workspace.summary.highConfidence} High</span>
            <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-red-500" /> {openLow.length} Open</span>
          </div>
          <Button
            variant="outline"
            size="sm"
            className="bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white"
            onClick={() => run("SAVE")}
            disabled={validateOcr.isPending || validated}
            data-testid="button-save-draft"
          >
            <Save className="h-3 w-3 mr-2" /> Save Draft
          </Button>
          <Button
            size="sm"
            className="bg-primary hover:bg-primary/90 text-white"
            onClick={() => run("SUBMIT")}
            disabled={validateOcr.isPending || validated}
            data-testid="button-submit-validation"
          >
            <ShieldCheck className="h-3 w-3 mr-2" />
            {validated ? "Already validated" : openLow.length > 0 ? `Submit (${openLow.length} open)` : "Submit Validation"}
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left pane: document mock with field highlights */}
        <div className="flex-1 flex flex-col bg-zinc-800/50 relative overflow-hidden">
          <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
            <Button size="icon" variant="secondary" className="shadow-lg"><ZoomIn className="h-4 w-4" /></Button>
            <Button size="icon" variant="secondary" className="shadow-lg"><ZoomOut className="h-4 w-4" /></Button>
          </div>
          <div className="flex-1 overflow-auto p-8 flex justify-center items-start">
            <div className="w-[800px] h-[1130px] bg-white shadow-2xl relative">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:16px_16px]"></div>
              <div className="p-12 text-black opacity-30 select-none">
                <h2 className="text-4xl font-bold mb-8">INVOICE</h2>
                <div className="w-1/3 h-4 bg-black/20 mb-4 rounded" />
                <div className="w-1/4 h-4 bg-black/20 mb-12 rounded" />
                <div className="w-full h-8 bg-black/10 mb-4 rounded" />
                <div className="w-full h-8 bg-black/10 mb-4 rounded" />
                <div className="w-full h-8 bg-black/10 mb-4 rounded" />
                <div className="absolute bottom-12 right-12 text-right">
                  <div className="w-32 h-6 bg-black/20 mb-2 rounded ml-auto" />
                  <div className="w-48 h-10 bg-black/30 rounded ml-auto" />
                </div>
              </div>
              {workspace.fields.map((f) => {
                if (!f.bbox) return null;
                const open = !isResolved(f);
                return (
                  <div
                    key={f.id}
                    className={`absolute border-2 ${open ? "border-red-500 bg-red-500/20" : "border-green-500 bg-green-500/10"}`}
                    style={{
                      left: `${f.bbox.x * 100}%`,
                      top: `${f.bbox.y * 100}%`,
                      width: `${f.bbox.width * 100}%`,
                      height: `${f.bbox.height * 100}%`,
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right pane: data entry */}
        <div className="w-96 flex flex-col bg-white border-l">
          <div className="p-3 border-b flex justify-between items-center bg-zinc-50">
            <h2 className="text-sm font-semibold">Extracted Data</h2>
            <Button
              variant="link"
              size="sm"
              className="h-auto p-0 text-primary"
              onClick={() => run("ACCEPT_HIGH_CONFIDENCE")}
              disabled={validateOcr.isPending || validated}
              data-testid="button-accept-high-conf"
            >
              <CheckCheck className="h-3 w-3 mr-1" /> Accept All High Conf.
            </Button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            {validated && (
              <div className="text-xs bg-green-50 border border-green-200 text-green-800 p-2.5 rounded flex items-center gap-2">
                <Check className="h-3.5 w-3.5 shrink-0" />
                <span>
                  This document has been validated{workspace.document.invoiceKey ? (
                    <> — invoice <span className="font-mono font-semibold">{workspace.document.invoiceKey}</span> was created.</>
                  ) : "."}
                </span>
              </div>
            )}
            {GROUP_ORDER.map((group) => {
              const groupFields = workspace.fields.filter((f) => f.group === group);
              if (groupFields.length === 0) return null;
              return (
                <div key={group} className="space-y-3">
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{group.replace("_", " ")}</h3>
                  <div className="space-y-3">
                    {groupFields.map((f) => {
                      const low = f.confidence < 0.9;
                      const resolved = isResolved(f);
                      const locallyTouched = edits[f.id] !== undefined || confirmedIds.has(f.id);
                      return (
                        <div key={f.id} className="space-y-1">
                          <label className="text-xs font-medium flex justify-between items-center gap-2">
                            <span>{f.label}</span>
                            <span className="flex items-center gap-1.5">
                              {low && !resolved && (
                                <button
                                  type="button"
                                  className="text-[10px] px-1.5 py-0.5 rounded border border-zinc-300 text-zinc-600 hover:bg-zinc-100"
                                  onClick={() => setConfirmedIds((s) => new Set(s).add(f.id))}
                                  disabled={validated}
                                  data-testid={`button-confirm-${f.fieldName}`}
                                >
                                  Confirm as-is
                                </button>
                              )}
                              <span className={`text-[10px] px-1 rounded ${resolved ? "bg-green-100 text-green-700" : "bg-red-100 text-red-700"}`}>
                                {Math.round(f.confidence * 100)}%
                              </span>
                            </span>
                          </label>
                          <div className="relative">
                            <Input
                              value={edits[f.id] !== undefined ? edits[f.id] : ((f.correctedValue ?? f.extractedValue) || "")}
                              onChange={(e) => setEdits({ ...edits, [f.id]: e.target.value })}
                              disabled={validated}
                              className={`h-8 text-sm pr-8 ${!resolved ? "border-red-300 focus-visible:ring-red-500" : ""}`}
                              data-testid={`input-field-${f.fieldName}`}
                            />
                            {(serverResolved(f.status) || locallyTouched) && (
                              <Check className="absolute right-2 top-2 h-4 w-4 text-green-600" />
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}

            {workspace.discrepancies.length > 0 && (
              <div className="mt-8">
                <h3 className="text-xs font-bold text-amber-700 uppercase tracking-wider mb-2 flex items-center gap-1">
                  <AlertTriangle className="h-3 w-3" /> Discrepancies
                </h3>
                <div className="space-y-2">
                  {workspace.discrepancies.map((d, i) => (
                    <div key={i} className="text-xs bg-amber-50 border border-amber-100 p-2 rounded text-amber-900">
                      <span className="font-semibold">{d.field}:</span> {d.note}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {!validated && (
              <p className="text-[11px] text-muted-foreground leading-relaxed border-t pt-3">
                Fields below the 90% confidence gate must be corrected (type the right value) or
                confirmed as-is before the document can be submitted. Submitting creates the
                invoice in Invoice Explorer.
              </p>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
