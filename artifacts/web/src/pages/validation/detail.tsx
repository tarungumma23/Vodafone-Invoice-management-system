import { useGetExtractionWorkspace, useValidateOcr } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, ZoomIn, ZoomOut, Check, Save, AlertTriangle, ShieldCheck } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Input } from "@/components/ui/input";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";

export default function ValidationDetail({ params }: { params: { documentId: string } }) {
  const [, setLocation] = useLocation();
  const { data: workspace, isLoading, error } = useGetExtractionWorkspace(params.documentId);
  const validateOcr = useValidateOcr();
  const { toast } = useToast();
  const [edits, setEdits] = useState<Record<string, string>>({});

  if (isLoading) return <div className="p-8">Loading OCR station...</div>;
  if (error || !workspace) return <div className="p-8">Error loading OCR workspace.</div>;

  const handleSave = async () => {
    try {
      const fieldEdits = Object.entries(edits).map(([fieldId, correctedValue]) => ({
        fieldId,
        correctedValue,
        status: "CORRECTED" as const
      }));
      await validateOcr.mutateAsync({
        data: {
          documentId: params.documentId,
          action: "SAVE",
          fields: fieldEdits
        }
      });
      toast({ title: "Saved", description: "Progress saved." });
    } catch(e) {
      toast({ title: "Error", variant: "destructive" });
    }
  };

  return (
    <div className="flex flex-col h-screen bg-zinc-900 overflow-hidden">
      <div className="bg-zinc-950 border-b border-zinc-800 px-4 py-3 flex justify-between items-center shrink-0 shadow-sm z-10 text-white">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" className="text-zinc-400 hover:text-white" onClick={() => setLocation("/uploads")}>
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
            <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-green-500"/> {workspace.summary.highConfidence} High</span>
            <span className="flex items-center gap-1"><div className="w-2 h-2 rounded-full bg-red-500"/> {workspace.summary.lowConfidence} Low</span>
          </div>
          <Button variant="outline" size="sm" className="bg-zinc-800 border-zinc-700 text-zinc-300 hover:text-white" onClick={handleSave}>
            <Save className="h-3 w-3 mr-2" /> Save Draft
          </Button>
          <Button size="sm" className="bg-primary hover:bg-primary/90 text-white">
            <ShieldCheck className="h-3 w-3 mr-2" /> Submit Validation
          </Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left Pane: Document Mock */}
        <div className="flex-1 flex flex-col bg-zinc-800/50 relative overflow-hidden">
          <div className="absolute top-4 right-4 z-10 flex flex-col gap-2">
            <Button size="icon" variant="secondary" className="shadow-lg"><ZoomIn className="h-4 w-4"/></Button>
            <Button size="icon" variant="secondary" className="shadow-lg"><ZoomOut className="h-4 w-4"/></Button>
          </div>
          <div className="flex-1 overflow-auto p-8 flex justify-center items-start">
            {/* Simulated Document Page */}
            <div className="w-[800px] h-[1130px] bg-white shadow-2xl relative">
              <div className="absolute inset-0 opacity-10 bg-[radial-gradient(#000_1px,transparent_1px)] [background-size:16px_16px]"></div>
              <div className="p-12 text-black opacity-30 select-none">
                <h2 className="text-4xl font-bold mb-8">INVOICE</h2>
                <div className="w-1/3 h-4 bg-black/20 mb-4 rounded"/>
                <div className="w-1/4 h-4 bg-black/20 mb-12 rounded"/>
                
                <div className="w-full h-8 bg-black/10 mb-4 rounded"/>
                <div className="w-full h-8 bg-black/10 mb-4 rounded"/>
                <div className="w-full h-8 bg-black/10 mb-4 rounded"/>
                
                <div className="absolute bottom-12 right-12 text-right">
                  <div className="w-32 h-6 bg-black/20 mb-2 rounded ml-auto"/>
                  <div className="w-48 h-10 bg-black/30 rounded ml-auto"/>
                </div>
              </div>
              
              {/* Highlight Boxes based on fields */}
              {workspace.fields.map(f => {
                if (!f.bbox) return null;
                const isLow = f.confidence < 0.9;
                return (
                  <div 
                    key={f.id}
                    className={`absolute border-2 ${isLow ? 'border-red-500 bg-red-500/20' : 'border-green-500 bg-green-500/10'}`}
                    style={{
                      left: `${f.bbox.x * 100}%`,
                      top: `${f.bbox.y * 100}%`,
                      width: `${f.bbox.width * 100}%`,
                      height: `${f.bbox.height * 100}%`
                    }}
                  />
                );
              })}
            </div>
          </div>
        </div>

        {/* Right Pane: Data Entry */}
        <div className="w-96 flex flex-col bg-white border-l">
          <div className="p-3 border-b flex justify-between items-center bg-zinc-50">
            <h2 className="text-sm font-semibold">Extracted Data</h2>
            <Button variant="link" size="sm" className="h-auto p-0 text-primary">Accept All High Conf.</Button>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-6">
            
            {['HEADER', 'SUPPLIER', 'AMOUNTS'].map(group => {
              const groupFields = workspace.fields.filter(f => f.group === group);
              if (groupFields.length === 0) return null;
              
              return (
                <div key={group} className="space-y-3">
                  <h3 className="text-xs font-bold text-muted-foreground uppercase tracking-wider">{group}</h3>
                  <div className="space-y-3">
                    {groupFields.map(f => {
                      const isLow = f.confidence < 0.9;
                      return (
                        <div key={f.id} className="space-y-1">
                          <label className="text-xs font-medium flex justify-between">
                            {f.label}
                            <span className={`text-[10px] px-1 rounded ${isLow ? 'bg-red-100 text-red-700' : 'bg-green-100 text-green-700'}`}>
                              {Math.round(f.confidence * 100)}%
                            </span>
                          </label>
                          <div className="relative">
                            <Input 
                              value={edits[f.id] !== undefined ? edits[f.id] : (f.extractedValue || "")}
                              onChange={(e) => setEdits({...edits, [f.id]: e.target.value})}
                              className={`h-8 text-sm ${isLow ? 'border-red-300 focus-visible:ring-red-500' : ''}`}
                            />
                            {f.status === 'CORRECTED' && <Check className="absolute right-2 top-2 h-4 w-4 text-green-600"/>}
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
            
          </div>
        </div>
      </div>
    </div>
  );
}