import { useGetAdminOverview, useUpdateAdminUser } from "@workspace/api-client-react";
import { Link } from "wouter";
import { Users, Server, Shield, Database } from "lucide-react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { StatusBadge } from "@/components/ui/status-badge";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { useState } from "react";
import { useToast } from "@/hooks/use-toast";
import { AccessNotice } from "@/components/access-notice";

export default function Admin() {
  const { data: admin, isLoading, error } = useGetAdminOverview();
  const updateUser = useUpdateAdminUser();
  const { toast } = useToast();

  if (isLoading) return <div className="p-8">Loading administration panel...</div>;
  if ((error as { status?: number } | null)?.status === 403)
    return <AccessNotice required="Platform Admin (or Auditor, read-only)" />;
  if (error || !admin) return <div className="p-8">Error loading data.</div>;

  return (
    <div className="p-6 max-w-[1600px] mx-auto space-y-6">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 border-b pb-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight flex items-center gap-2">
            <Users className="h-6 w-6 text-primary" />
            Administration
          </h1>
          <p className="text-sm text-muted-foreground mt-1">System configuration, users, and health.</p>
        </div>
      </div>

      <Tabs defaultValue="users" className="w-full">
        <TabsList className="mb-4">
          <TabsTrigger value="users">Users & Roles</TabsTrigger>
          <TabsTrigger value="system">System Health</TabsTrigger>
          <TabsTrigger value="integrations">Integrations</TabsTrigger>
        </TabsList>

        <TabsContent value="users">
          <Card>
            <CardHeader>
              <CardTitle>Active Users</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>User</TableHead>
                    <TableHead>Roles</TableHead>
                    <TableHead>Markets</TableHead>
                    <TableHead>Status</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {admin.users.map(u => (
                    <TableRow key={u.id}>
                      <TableCell>
                        <div className="font-medium text-sm">{u.name}</div>
                        <div className="text-xs text-muted-foreground">{u.email}</div>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {u.personaRoles.map(r => (
                            <span key={r} className="text-[10px] uppercase bg-muted px-1.5 py-0.5 rounded font-semibold">{r}</span>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground font-mono">{u.markets.join(", ")}</TableCell>
                      <TableCell>
                        <StatusBadge status={u.active ? 'ACTIVE' : 'INACTIVE'} size="sm" />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="system">
          <Card>
            <CardHeader>
              <CardTitle>System Components</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="grid gap-4 md:grid-cols-2">
                {admin.systemHealth.map((j, i) => (
                  <div key={i} className="p-4 border rounded-lg flex justify-between items-center bg-white shadow-sm">
                    <div>
                      <h4 className="font-semibold text-sm">{j.component}</h4>
                      {j.latencyMs !== undefined && <p className="text-xs text-muted-foreground mt-1">Latency: {j.latencyMs}ms</p>}
                    </div>
                    <StatusBadge status={j.status} />
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}