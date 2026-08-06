import type { CockpitSummary } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Tooltip as RechartsTooltip,
} from "recharts";

interface Props {
  dq: CockpitSummary["dq"];
  className?: string;
}

export function DqRadar({ dq, className }: Props) {
  const data = [
    { dim: "Completeness", value: dq.completeness },
    { dim: "Validity", value: dq.validity },
    { dim: "Uniqueness", value: dq.uniqueness },
    { dim: "Timeliness", value: dq.timeliness },
  ];

  return (
    <Card className={cn("h-full flex flex-col", className)}>
      <CardHeader>
        <CardTitle>Data Quality Profile</CardTitle>
        <CardDescription>Composite score {dq.score}% across the four DQ dimensions</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 flex flex-col">
        <div className="h-[250px] w-full">
          <ResponsiveContainer width="100%" height="100%">
            <RadarChart data={data} cx="50%" cy="50%" outerRadius="72%">
              <PolarGrid stroke="hsl(var(--border))" />
              <PolarAngleAxis dataKey="dim" tick={{ fontSize: 11 }} />
              <PolarRadiusAxis domain={[80, 100]} tick={{ fontSize: 9 }} tickCount={5} angle={90} axisLine={false} />
              <Radar
                dataKey="value"
                stroke="hsl(var(--primary))"
                fill="hsl(var(--primary))"
                fillOpacity={0.25}
                strokeWidth={2}
              />
              <RechartsTooltip
                formatter={(v: number) => [`${v}%`, "Score"]}
                contentStyle={{ borderRadius: "6px", border: "1px solid hsl(var(--border))", fontSize: "12px" }}
              />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-auto pt-2 text-xs text-muted-foreground border-t">
          <span className="font-medium text-foreground tnum">{dq.failedRecords}</span> failed records in latest loads
          {dq.note ? <span className="block truncate mt-0.5" title={dq.note}>{dq.note}</span> : null}
        </div>
      </CardContent>
    </Card>
  );
}
