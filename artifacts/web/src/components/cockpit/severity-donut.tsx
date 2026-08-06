import { useMemo } from "react";
import type { ExceptionSummary } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { ResponsiveContainer, PieChart, Pie, Cell, Tooltip as RechartsTooltip } from "recharts";
import { SEVERITY_COLORS, SEVERITY_ORDER, fullCurrency } from "./shared";

interface Props {
  summary?: ExceptionSummary;
  currency: string;
  className?: string;
}

export function SeverityDonut({ summary, currency, className }: Props) {
  const data = useMemo(() => {
    const entries = summary?.bySeverity ?? [];
    return SEVERITY_ORDER.map((sev) => entries.find((e) => e.key === sev))
      .filter((e): e is NonNullable<typeof e> => Boolean(e))
      .map((e) => ({ key: e.key, count: e.count, value: e.value ?? 0 }));
  }, [summary]);

  const openTotal = data.reduce((acc, d) => acc + d.count, 0);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>Open Exceptions by Severity</CardTitle>
        <CardDescription>
          {summary ? `${fullCurrency(summary.openValue, currency)} open value across ${openTotal} exceptions` : "Severity mix of the open workload"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!summary ? (
          <div className="h-[240px] bg-muted animate-pulse rounded" />
        ) : (
          <div className="flex items-center gap-4">
            <div className="relative h-[240px] w-[55%] min-w-0">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="count"
                    nameKey="key"
                    innerRadius={55}
                    outerRadius={85}
                    paddingAngle={2}
                    strokeWidth={0}
                    isAnimationActive={false}
                  >
                    {data.map((d) => (
                      <Cell key={d.key} fill={SEVERITY_COLORS[d.key] ?? "#a1a1aa"} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(count: number, key: string) => [`${count} exceptions`, key]}
                    contentStyle={{ borderRadius: "6px", border: "1px solid hsl(var(--border))", fontSize: "12px" }}
                  />
                </PieChart>
              </ResponsiveContainer>
              <div className="absolute inset-0 flex flex-col items-center justify-center pointer-events-none">
                <span className="text-3xl font-bold tnum">{openTotal}</span>
                <span className="text-xs text-muted-foreground">open</span>
              </div>
            </div>
            <div className="flex-1 space-y-2.5">
              {data.map((d) => (
                <div key={d.key} className="flex items-center justify-between gap-2 text-sm">
                  <span className="flex items-center gap-2 min-w-0">
                    <span
                      className="h-2.5 w-2.5 rounded-full shrink-0"
                      style={{ backgroundColor: SEVERITY_COLORS[d.key] ?? "#a1a1aa" }}
                    />
                    <span className="capitalize truncate">{d.key.toLowerCase()}</span>
                  </span>
                  <span className="text-right shrink-0">
                    <span className="font-semibold tnum">{d.count}</span>
                    <span className="text-xs text-muted-foreground tnum block">{fullCurrency(d.value, currency)}</span>
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
