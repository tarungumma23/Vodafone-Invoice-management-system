import { useMemo } from "react";
import type { ExceptionItem } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Legend,
} from "recharts";
import { CLOSED_EXCEPTION_STATUSES, SEVERITY_COLORS } from "./shared";

type AgeRow = {
  bucket: string;
  CRITICAL: number;
  HIGH: number;
  MEDIUM: number;
  LOW: number;
};

const BUCKETS: Array<{ label: string; max: number }> = [
  { label: "0–3d", max: 3 },
  { label: "4–7d", max: 7 },
  { label: "8–14d", max: 14 },
  { label: "15d+", max: Number.POSITIVE_INFINITY },
];

interface Props {
  exceptions?: ExceptionItem[];
  className?: string;
}

export function ExceptionAgeing({ exceptions, className }: Props) {
  const { rows, openCount, overdueCount } = useMemo(() => {
    const open = (exceptions ?? []).filter((ex) => !CLOSED_EXCEPTION_STATUSES.has(ex.status));
    const rows: AgeRow[] = BUCKETS.map((b) => ({ bucket: b.label, CRITICAL: 0, HIGH: 0, MEDIUM: 0, LOW: 0 }));
    for (const ex of open) {
      const idx = BUCKETS.findIndex((b) => ex.ageDays <= b.max);
      const row = rows[idx === -1 ? rows.length - 1 : idx];
      row[ex.severity as keyof Omit<AgeRow, "bucket">] += 1;
    }
    const overdueCount = open.filter((ex) => ex.slaStatus === "OVERDUE").length;
    return { rows, openCount: open.length, overdueCount };
  }, [exceptions]);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>Exception Ageing</CardTitle>
        <CardDescription>
          {exceptions
            ? `${overdueCount} of ${openCount} open exceptions are breaching SLA`
            : "Open exceptions by age bucket and severity"}
        </CardDescription>
      </CardHeader>
      <CardContent>
        {!exceptions ? (
          <div className="h-[280px] bg-muted animate-pulse rounded" />
        ) : (
          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rows} margin={{ top: 10, right: 10, bottom: 0, left: 0 }}>
                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                <XAxis dataKey="bucket" tick={{ fontSize: 12 }} tickLine={false} axisLine={false} />
                <YAxis allowDecimals={false} tick={{ fontSize: 12 }} tickLine={false} axisLine={false} width={30} />
                <RechartsTooltip
                  contentStyle={{ borderRadius: "6px", border: "1px solid hsl(var(--border))", fontSize: "12px" }}
                />
                <Legend iconType="circle" wrapperStyle={{ fontSize: "12px" }} />
                <Bar dataKey="CRITICAL" name="Critical" stackId="a" fill={SEVERITY_COLORS.CRITICAL} maxBarSize={48} />
                <Bar dataKey="HIGH" name="High" stackId="a" fill={SEVERITY_COLORS.HIGH} maxBarSize={48} />
                <Bar dataKey="MEDIUM" name="Medium" stackId="a" fill={SEVERITY_COLORS.MEDIUM} maxBarSize={48} />
                <Bar dataKey="LOW" name="Low" stackId="a" fill={SEVERITY_COLORS.LOW} maxBarSize={48} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
