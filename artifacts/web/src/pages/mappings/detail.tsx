import { useGetMappingWorkspace } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Save, Play, CheckCircle2, AlertTriangle, Columns, LayoutGrid } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Progress } from "@/components/ui/progress";

export default function MappingDetail({ params }: { params: { uploadId: string } }) {
  const [, setLocation] = useLocation();
  const { data: workspace, isLoading, error } = useGetMappingWorkspace(params.uploadId);

  if (isLoading) return <div className="p-8">Loading mapping studio...</div>;
  if (error || !workspace) return <div className="p-8">Error loading mapping workspace.</div>;

  return (
    <div className="flex flex-col h-screen bg-zinc-50 overflow-hidden">
      <div className="bg-white border-b px-4 py-3 flex justify-between items-center shrink-0 shadow-sm z-10">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => setLocation("/uploads")}>
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div>
            <h1 className="text-lg font-bold tracking-tight text-foreground flex items-center gap-2">
              Mapping Studio
              <StatusBadge status="IN_PROGRESS" size="sm" />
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
          <Button variant="outline" size="sm"><Play className="h-3 w-3 mr-2" /> Test Preview</Button>
          <Button variant="outline" size="sm"><Save className="h-3 w-3 mr-2" /> Save Template</Button>
          <Button size="sm" className="bg-primary hover:bg-primary/90">Submit Mapping</Button>
        </div>
      </div>

      <div className="flex flex-1 overflow-hidden">
        {/* Left/Center Pane: Source vs Target */}
        <div className="flex-1 flex flex-col border-r bg-white">
          <div className="p-3 border-b bg-muted/20 flex justify-between items-center">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <Columns className="h-4 w-4" /> Column Mapping
            </h2>
            <Button variant="link" size="sm" className="h-auto p-0 text-primary">Auto-map (AI)</Button>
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

        {/* Right Pane: Identifier Resolution */}
        <div className="w-80 flex flex-col bg-zinc-50">
          <div className="p-3 border-b bg-white flex justify-between items-center">
            <h2 className="text-sm font-semibold flex items-center gap-2">
              <LayoutGrid className="h-4 w-4" /> Identifier Resolution
            </h2>
            <StatusBadge status={workspace.unresolvedIdentifiers.length > 0 ? "WARNING" : "SUCCESS"} size="sm">
              {workspace.unresolvedIdentifiers.length} Pending
            </StatusBadge>
          </div>
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            {workspace.unresolvedIdentifiers.length === 0 ? (
              <div className="text-center py-8 text-muted-foreground text-sm">
                <CheckCircle2 className="h-8 w-8 text-green-500 mx-auto mb-2" />
                All identifiers resolved.
              </div>
            ) : (
              workspace.unresolvedIdentifiers.map(id => (
                <div key={id.id} className="bg-white border rounded-lg p-3 shadow-sm">
                  <div className="flex justify-between items-start mb-2">
                    <span className="text-xs font-semibold uppercase text-muted-foreground">{id.sourceType}</span>
                  </div>
                  <div className="font-mono text-sm mb-3 bg-muted p-1.5 rounded">{id.sourceValue}</div>
                  
                  <div className="space-y-2">
                    <p className="text-xs text-muted-foreground">Suggested Matches:</p>
                    {id.suggestions?.map((s, i) => (
                      <div key={i} className="flex justify-between items-center p-1.5 hover:bg-muted/50 rounded cursor-pointer border border-transparent hover:border-border">
                        <div className="truncate max-w-[150px] text-xs" title={s.targetLabel}>{s.targetLabel}</div>
                        <div className="flex items-center gap-2">
                          <span className={`text-[10px] ${(s.confidence || 0) > 0.9 ? 'text-green-600' : 'text-amber-600'}`}>
                            {Math.round((s.confidence || 0) * 100)}%
                          </span>
                          <Button variant="ghost" size="sm" className="h-6 px-2 text-[10px]">Select</Button>
                        </div>
                      </div>
                    ))}
                    <div className="pt-2 mt-2 border-t">
                      <Button variant="outline" size="sm" className="w-full text-xs h-7">Manual Search</Button>
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}