import { useGetRule } from "@workspace/api-client-react";
import { Link } from "wouter";
import { ArrowLeft, Settings2, Code, Play } from "lucide-react";
import { StatusBadge, SeverityBadge } from "@/components/ui/status-badge";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

export default function RuleDetail({ params }: { params: { ruleId: string } }) {
  const { data: ruleDetail, isLoading, error } = useGetRule(params.ruleId);

  if (isLoading) return <div className="p-8">Loading...</div>;
  if (error || !ruleDetail) return <div className="p-8">Error loading rule.</div>;

  const rule = ruleDetail.rule;

  return (
    <div className="flex flex-col h-full bg-zinc-50">
      <div className="bg-white border-b px-6 py-4 flex flex-col gap-4 sticky top-0 z-10 shadow-sm">
        <div className="flex justify-between items-start">
          <div>
            <div className="flex items-center gap-2 mb-1 text-sm text-muted-foreground">
              <Link href="/rules" className="hover:text-foreground transition-colors flex items-center">
                <ArrowLeft className="h-3 w-3 mr-1" /> Rules
              </Link>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-3">
              <Settings2 className="h-6 w-6 text-primary" />
              {rule.name}
              <StatusBadge status={rule.status} />
              <SeverityBadge severity={rule.severity} />
            </h1>
            <p className="text-sm font-mono text-muted-foreground mt-1">ID: {rule.ruleId} • Version: {rule.version}</p>
          </div>
          <div className="flex gap-2">
            <Button variant="outline"><Play className="h-4 w-4 mr-2"/> Simulate</Button>
            {rule.status === 'DRAFT' && <Button>Submit for Approval</Button>}
          </div>
        </div>
      </div>

      <div className="flex-1 p-6 overflow-y-auto max-w-[1400px] mx-auto w-full">
        <Tabs defaultValue="definition" className="w-full">
          <TabsList className="mb-4">
            <TabsTrigger value="definition">Definition</TabsTrigger>
            <TabsTrigger value="testing">Test Cases ({ruleDetail.tests?.length || 0})</TabsTrigger>
          </TabsList>

          <TabsContent value="definition" className="space-y-6">
            <Card>
              <CardHeader>
                <CardTitle className="text-lg flex items-center gap-2">
                  <Code className="h-4 w-4" /> Expression Logic
                </CardTitle>
              </CardHeader>
              <CardContent>
                <div className="bg-zinc-950 p-4 rounded-lg">
                  <pre className="text-green-400 font-mono text-sm overflow-x-auto whitespace-pre-wrap">
                    {rule.formula}
                  </pre>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="text-lg">Parameters</CardTitle>
                <CardDescription>Configurable thresholds for this rule</CardDescription>
              </CardHeader>
              <CardContent>
                {rule.parameters?.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No parameters defined.</p>
                ) : (
                  <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {rule.parameters?.map((p, i) => (
                      <div key={i} className="p-3 border rounded bg-white">
                        <div className="text-xs font-medium text-muted-foreground uppercase">{p.name}</div>
                        <div className="text-lg font-bold font-mono text-primary">{p.value}</div>
                        <div className="text-xs text-muted-foreground mt-1">{p.unit || 'units'}</div>
                      </div>
                    ))}
                  </div>
                )}
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="testing">
            <Card>
              <CardContent className="py-12 text-center text-muted-foreground">
                Test cases view placeholder
              </CardContent>
            </Card>
          </TabsContent>
        </Tabs>
      </div>
    </div>
  );
}