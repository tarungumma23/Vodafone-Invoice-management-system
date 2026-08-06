import { useGetDispute, useGenerateEvidencePack } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { ArrowLeft, Download, FileText, CheckCircle2, Clock, Send, PenTool } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useToast } from "@/hooks/use-toast";

export default function DisputeDetail({ params }: { params: { disputeId: string } }) {
  const [, setLocation] = useLocation();
  const { data: detail, isLoading, error } = useGetDispute(params.disputeId);
  const generatePack = useGenerateEvidencePack();
  const { toast } = useToast();

  if (isLoading) return <div className="p-8">Loading...</div>;
  if (error || !detail) return <div className="p-8">Error loading dispute.</div>;

  const dispute = detail.dispute; // Unwrap from DisputeDetail

  const handleGeneratePack = async () => {
    try {
      await generatePack.mutateAsync({ data: { disputeId: dispute.id, note: "Generated from UI" } });
      toast({ title: "Evidence Pack Generated", description: "The pack has been attached to the dispute record." });
    } catch (err) {
      toast({ title: "Error", description: "Failed to generate pack.", variant: "destructive" });
    }
  };

  const formatCurrency = (val: number) => {
    return new Intl.NumberFormat('en-GB', { style: 'currency', currency: dispute.currency, minimumFractionDigits: 2 }).format(val);
  };

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
              <Link href="/disputes" className="hover:text-foreground transition-colors flex items-center">
                <ArrowLeft className="h-3 w-3 mr-1" /> Disputes
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
              {dispute.id}
              <StatusBadge status={dispute.status} />
            </h1>
            <p className="text-muted-foreground text-sm mt-1">{dispute.supplierName} • {dispute.market}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline" onClick={handleGeneratePack} disabled={generatePack.isPending}>
              <Download className="mr-2 h-4 w-4" /> 
              {generatePack.isPending ? "Generating..." : "Generate Pack"}
            </Button>
            {dispute.status === "DRAFT" && (
              <Button>
                Submit for Approval
              </Button>
            )}
            {dispute.status === "APPROVED" && (
              <Button className="bg-primary hover:bg-primary/90">
                <Send className="mr-2 h-4 w-4" /> Send to Supplier
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1200px] mx-auto w-full grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between pb-2 border-b">
              <CardTitle className="text-lg">Dispute Narrative</CardTitle>
              {dispute.status === 'DRAFT' && <Button variant="ghost" size="sm"><PenTool className="h-4 w-4 mr-2"/> Edit</Button>}
            </CardHeader>
            <CardContent className="pt-6">
              <div className="prose prose-sm max-w-none text-zinc-700">
                {dispute.narrative ? (
                  <p className="whitespace-pre-wrap">{dispute.narrative}</p>
                ) : (
                  <p className="text-muted-foreground italic">No narrative provided yet.</p>
                )}
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="border-b">
              <CardTitle className="text-lg">Calculation Basis</CardTitle>
            </CardHeader>
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Target</TableHead>
                    <TableHead className="text-right">Billed Qty</TableHead>
                    <TableHead className="text-right">Billed Rate</TableHead>
                    <TableHead className="text-right">Expected Rate</TableHead>
                    <TableHead className="text-right">Variance</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {detail.calculationTable?.map((row, i) => (
                    <TableRow key={i}>
                      <TableCell className="font-mono text-xs">{row.label}</TableCell>
                      <TableCell className="text-right font-mono text-sm">-</TableCell>
                      <TableCell className="text-right font-mono text-sm">{row.actual}</TableCell>
                      <TableCell className="text-right font-mono text-sm">{row.expected}</TableCell>
                      <TableCell className="text-right font-bold text-sm text-red-600 tnum">{formatCurrency(row.variance)}</TableCell>
                    </TableRow>
                  ))}
                  <TableRow className="bg-muted/50 font-bold border-t-2">
                    <TableCell colSpan={4} className="text-right">Total Disputed Amount</TableCell>
                    <TableCell className="text-right text-lg text-primary tnum">{formatCurrency(dispute.amount)}</TableCell>
                  </TableRow>
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><CheckCircle2 className="h-4 w-4"/> Evidence</CardTitle>
            </CardHeader>
            <CardContent className="space-y-4">
              {detail.evidence.length === 0 ? (
                <p className="text-sm text-muted-foreground">No evidence attached.</p>
              ) : (
                <div className="space-y-3">
                  {detail.evidence.map(ev => (
                    <div key={ev.id} className="p-3 border rounded-md bg-zinc-50 flex justify-between items-center">
                      <div>
                        <div className="text-xs font-semibold">{ev.label}</div>
                        <div className="text-[10px] text-muted-foreground uppercase">{ev.type}</div>
                      </div>
                      <StatusBadge status="ATTACHED" size="sm" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-lg flex items-center gap-2"><FileText className="h-4 w-4"/> Versions</CardTitle>
            </CardHeader>
            <CardContent>
              {detail.versions.length === 0 ? (
                <div className="text-center py-6 text-sm text-muted-foreground bg-muted/30 rounded border border-dashed">
                  No generated packs yet.<br/>Click "Generate Pack" above.
                </div>
              ) : (
                <div className="space-y-2">
                  {detail.versions.map(v => (
                    <div key={v.version} className="flex justify-between items-center p-2 hover:bg-muted rounded transition-colors cursor-pointer border">
                      <div className="flex items-center gap-2">
                        <FileText className="h-4 w-4 text-red-600" />
                        <div>
                          <p className="text-xs font-medium">v{v.version}</p>
                          <p className="text-[10px] text-muted-foreground">{new Date(v.changedAt).toLocaleString()}</p>
                        </div>
                      </div>
                      <Download className="h-4 w-4 text-muted-foreground" />
                    </div>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}