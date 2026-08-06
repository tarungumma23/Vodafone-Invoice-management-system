import { useMemo } from "react";
import type { ExceptionSummary } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  ComposedChart,
  Bar,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
} from "recharts";
import { compactCurrency, fullCurrency } from "./shared";

type ParetoRow = {
  rule: string;
  ruleName: string;
  count: number;
  value: number;
  cum: number;
};

interface Props {
  summary?: ExceptionSummary;
  currency: string;
  onViewAll?: () => void;
  className?: string;
}

function ParetoTip({ active, payload, currency }: { active?: boolean; payload?: Array<{ payload: ParetoRow }>; currency: string }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="rounded-md border bg-background p-3 shadow-md text-xs space-y-1 max-w-[240px]">
      <div className="font-semibold">{r.ruleName}</div>
      <div className="flex justify-between gap-6">
        <span className="text-muted-foreground">Open exceptions</span>
        <span className="font-medium tnum">{r.count}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-muted-foreground">Value at risk</span>
        <span className="font-medium tnum">{fullCurrency(r.value, currency)}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-muted-foreground">Cumulative share</span>
        <span className="font-medium tnum">{r.cum}%</span>
      </div>
    </div>
  );
}

export function ExceptionPareto({ summary, currency, onViewAll, className }: Props) {
  const rows = useMemo<ParetoRow[]>(() => {
    const byRule = summary?.byRule ?? [];
    const sorted = [...byRule].sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    const total = sorted.reduce((acc, r) => acc + (r.value ?? 0), 0);
    let running = 0;
    return sorted.map((r) => {
      running += r.value ?? 0;
      const num = parseInt(r.ruleId.split("-")[1] ?? "0", 10);
      return {
        rule: `R${Number.isNaN(num) ? r.ruleId : num}`,
        ruleName: r.ruleName,
        count: r.count,
        value: r.value ?? 0,
        cum: total > 0 ? Math.round((running / total) * 100) : 0,
      };
    });
  }, [summary]);

  const topShare = rows.length > 0 ? rows[0].cum : 0;

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader className="flex flex-row items-start justify-between space-y-0">
        <div>
          <CardTitle>Leakage Drivers (Pareto)</CardTitle>
          <CardDescription>
            {rows.length > 0
              ? `${rows[0].ruleName} alone drives ${topShare}% of open value at risk`
              : "Value at risk by validation rule with cumulative share"}
          </CardDescription>
        </div>
        {onViewAll && (
          <Button variant="ghost" size="sm" onClick={onViewAll}>
            View all
          </Button>
        )}
      </CardHeader>
      <CardContent>
        {!summary ? (
          <div className="h-[280px] bg-muted animate-pulse rounded" />
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={rows} margin={{ top: 10, right: 0, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="rule" tick={{ fontSize: 11 }} tickLine={false} axisLine={false} />
                <YAxis
                  yAxisId="val"
                  tickFormatter={(v: number) => compactCurrency(v, currency)}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={60}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[0, 100]}
                  tickFormatter={(v: number) => `${v}%`}
                  tick={{ fontSize: 11 }}
                  tickLine={false}
                  axisLine={false}
                  width={40}
                />
                <RechartsTooltip content={<ParetoTip currency={currency} />} />
                <Bar
                  yAxisId="val"
                  dataKey="value"
                  name="Value at risk"
                  fill="hsl(var(--primary))"
                  radius={[3, 3, 0, 0]}
                  maxBarSize={32}
                />
                <Line
                  yAxisId="pct"
                  dataKey="cum"
                  name="Cumulative %"
                  stroke="#18181b"
                  strokeWidth={2}
                  dot={{ r: 3 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
