import { useGetMyWork, useUpdateException } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { SeverityBadge, StatusBadge } from "@/components/ui/status-badge";
import { AlertCircle, CheckCircle2, Clock, Filter, AlertTriangle, RefreshCw } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";

export default function MyWork() {
  const { data: myWork, isLoading, error, refetch } = useGetMyWork();
  const [, setLocation] = useLocation();

  if (isLoading) {
    return <div className="p-8 space-y-6">
      <div className="h-8 w-48 bg-muted animate-pulse rounded" />
      <div className="h-10 w-full bg-muted animate-pulse rounded" />
      <div className="h-64 w-full bg-muted animate-pulse rounded" />
    </div>;
  }

  if (error || !myWork) {
    return (
      <div className="p-8">
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Error</AlertTitle>
          <AlertDescription>Failed to load work queue.</AlertDescription>
        </Alert>
      </div>
    );
  }

  const renderTable = (items: typeof myWork.assigned) => {
    if (!items || items.length === 0) {
      return (
        <div className="text-center py-12 border rounded-lg bg-card">
          <CheckCircle2 className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
          <h3 className="text-lg font-medium text-foreground">All caught up</h3>
          <p className="text-sm text-muted-foreground">No tasks in this queue.</p>
        </div>
      );
    }

    return (
      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Type</TableHead>
              <TableHead>Reference</TableHead>
              <TableHead>Title</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Due</TableHead>
              <TableHead>Age</TableHead>
              <TableHead className="text-right">Action</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => (
              <TableRow key={item.id} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(item.route)}>
                <TableCell className="font-medium text-xs text-muted-foreground uppercase">{item.kind}</TableCell>
                <TableCell className="font-mono text-xs">{item.entityId.substring(0,8)}</TableCell>
                <TableCell className="font-medium max-w-[200px] truncate">{item.title}</TableCell>
                <TableCell><SeverityBadge severity={item.severity || "LOW"} /></TableCell>
                <TableCell><StatusBadge status={item.status} /></TableCell>
                <TableCell>
                  {item.slaDueAt ? (
                    <div className={`text-xs ${item.slaStatus === 'OVERDUE' ? 'text-red-600 font-bold' : item.slaStatus === 'AT_RISK' ? 'text-amber-600' : 'text-muted-foreground'}`}>
                      {new Date(item.slaDueAt).toLocaleDateString()}
                    </div>
                  ) : <span className="text-muted-foreground">-</span>}
                </TableCell>
                <TableCell className="tnum text-muted-foreground">{item.ageDays}d</TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="sm" onClick={(e) => { e.stopPropagation(); setLocation(item.route); }}>
                    Open
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    );
  };

  return (
    <div className="p-6 max-w-[1400px] mx-auto space-y-6">
      <div className="flex justify-between items-center pb-4 border-b">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Work</h1>
          <p className="text-sm text-muted-foreground mt-1">Personal queue and assigned tasks.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => refetch()}>
            <RefreshCw className="mr-2 h-4 w-4" />
            Refresh
          </Button>
        </div>
      </div>

      <Tabs defaultValue="assigned" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="assigned">
            Assigned
            <span className="ml-2 bg-muted-foreground/20 px-2 py-0.5 rounded-full text-xs">{myWork.counts.assigned}</span>
          </TabsTrigger>
          <TabsTrigger value="approvals">
            Approvals
            <span className="ml-2 bg-muted-foreground/20 px-2 py-0.5 rounded-full text-xs">{myWork.counts.approvals}</span>
          </TabsTrigger>
          <TabsTrigger value="validation">
            Validation
            <span className="ml-2 bg-muted-foreground/20 px-2 py-0.5 rounded-full text-xs">{myWork.counts.validation}</span>
          </TabsTrigger>
          <TabsTrigger value="overdue" className="text-red-600 data-[state=active]:text-red-700 data-[state=active]:bg-red-50">
            Overdue
            <span className="ml-2 bg-red-100 text-red-800 px-2 py-0.5 rounded-full text-xs">{myWork.counts.overdue}</span>
          </TabsTrigger>
        </TabsList>

        <TabsContent value="assigned">{renderTable(myWork.assigned)}</TabsContent>
        <TabsContent value="approvals">{renderTable(myWork.approvals)}</TabsContent>
        <TabsContent value="validation">{renderTable(myWork.validation)}</TabsContent>
        <TabsContent value="overdue">{renderTable(myWork.overdue)}</TabsContent>
      </Tabs>
    </div>
  );
}