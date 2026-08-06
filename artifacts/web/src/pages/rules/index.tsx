import { useListRules } from "@workspace/api-client-react";
import { Link, useLocation } from "wouter";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Settings2, Plus, Filter, Search } from "lucide-react";
import { Input } from "@/components/ui/input";

export default function Rules() {
  const [, setLocation] = useLocation();
  const { data: rules, isLoading } = useListRules({});

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Settings2 className="h-6 w-6 text-primary" />
            Business Rules
          </h1>
          <p className="text-sm text-muted-foreground mt-1">Configure automated validation and reconciliation logic.</p>
        </div>
        <div className="flex gap-2">
          <Button className="bg-primary hover:bg-primary/90">
            <Plus className="mr-2 h-4 w-4" />
            New Rule
          </Button>
        </div>
      </div>

      <div className="flex flex-col sm:flex-row gap-4 items-center bg-card p-3 rounded-lg border">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input placeholder="Search rule ID, name, or condition..." className="pl-9 bg-muted/50 border-0 focus-visible:ring-1" />
        </div>
        <div className="flex gap-2">
          <Button variant="outline" className="border-dashed">
            <Filter className="mr-2 h-4 w-4" />
            Category
          </Button>
        </div>
      </div>

      <div className="border rounded-md bg-card">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Rule ID</TableHead>
              <TableHead>Name</TableHead>
              <TableHead>Category</TableHead>
              <TableHead>Severity</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Last Run</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {isLoading ? (
              <TableRow><TableCell colSpan={6} className="text-center py-8">Loading...</TableCell></TableRow>
            ) : rules?.map((rule) => (
              <TableRow key={rule.ruleId} className="cursor-pointer hover:bg-muted/50" onClick={() => setLocation(`/rules/${rule.ruleId}`)}>
                <TableCell>
                  <div className="font-mono text-sm text-primary">{rule.ruleId}</div>
                  <div className="text-[10px] text-muted-foreground">v{rule.version}</div>
                </TableCell>
                <TableCell className="font-medium text-sm">{rule.name}</TableCell>
                <TableCell><span className="text-xs uppercase bg-muted px-2 py-1 rounded">{rule.category}</span></TableCell>
                <TableCell><SeverityBadge severity={rule.severity} /></TableCell>
                <TableCell><StatusBadge status={rule.status} size="sm" /></TableCell>
                <TableCell className="text-right text-xs text-muted-foreground">
                  {rule.lastRun ? new Date(rule.lastRun.at).toLocaleDateString() : '-'}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
    </div>
  );
}