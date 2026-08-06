import { useGetTraceability } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Activity, Target } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { KpiCard } from "@/components/ui/kpi-card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { StatusBadge } from "@/components/ui/status-badge";
import { Progress } from "@/components/ui/progress";

export default function Traceability() {
  const { data: trace, isLoading, error } = useGetTraceability();

  if (isLoading) return <div className="p-8">Loading traceability matrix...</div>;
  if (error || !trace) return <div className="p-8">Error loading data.</div>;

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Activity className="h-6 w-6 text-primary" />
            Requirements Traceability
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Map MR/SR requirements to screens, rules, and tests.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard title="Total Requirements" value={trace.kpis.totalRequirements} />
        <Card className="col-span-2">
          <CardContent className="pt-6">
            <div className="flex justify-between text-sm mb-2 font-medium">
              <span>Overall Implementation Coverage</span>
              <span>{Math.round(trace.kpis.coveredPct)}%</span>
            </div>
            <Progress value={trace.kpis.coveredPct} className="h-3" />
          </CardContent>
        </Card>
        <KpiCard title="Must-Have" value={`${trace.kpis.mustCount}`} status="success" />
      </div>

      <div className="border rounded-md bg-card mt-8">
        <div className="p-4 border-b bg-muted/20 font-semibold">Traceability Matrix</div>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-[120px]">Req ID</TableHead>
              <TableHead className="w-[300px]">Statement</TableHead>
              <TableHead>Priority</TableHead>
              <TableHead>Links</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {trace.requirements.map(r => (
              <TableRow key={r.masterId}>
                <TableCell className="font-mono text-xs font-bold text-primary">{r.masterId}</TableCell>
                <TableCell className="text-sm">{r.title}</TableCell>
                <TableCell><span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded ${r.priority === 'MUST' ? 'bg-red-100 text-red-800' : 'bg-amber-100 text-amber-800'}`}>{r.priority}</span></TableCell>
                <TableCell>
                  {r.links.map((link, i) => (
                    <div key={i} className="text-[10px] font-mono text-muted-foreground mr-1 mb-1 truncate max-w-[150px]">
                      {link.objectType}: {link.objectId}
                    </div>
                  ))}
                  {r.links.length === 0 && <span className="text-xs text-muted-foreground">-</span>}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}