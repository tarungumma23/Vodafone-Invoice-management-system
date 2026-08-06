import { useMemo } from "react";
import type { SiteSummary, ExceptionItem } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import {
  ResponsiveContainer,
  ScatterChart,
  Scatter,
  XAxis,
  YAxis,
  ZAxis,
  CartesianGrid,
  Tooltip as RechartsTooltip,
  Cell,
} from "recharts";
import { CLOSED_EXCEPTION_STATUSES, SEVERITY_COLORS, SEVERITY_RANK, compactCurrency, fullCurrency, toEur } from "./shared";

const CLEAN_COLOR = "#10b981";

type SitePoint = {
  siteId: string;
  name: string;
  market: string;
  siteType: string;
  spend: number;
  risk: number;
  count: number;
  worst: string | null;
  color: string;
};

interface Props {
  sites?: SiteSummary[];
  exceptions?: ExceptionItem[];
  currency: string;
  onOpenSite: (siteId: string) => void;
  className?: string;
}

function PointTip({ active, payload, currency }: { active?: boolean; payload?: Array<{ payload: SitePoint }>; currency: string }) {
  if (!active || !payload?.length) return null;
  const p = payload[0].payload;
  return (
    <div className="rounded-md border bg-background p-3 shadow-md text-xs space-y-1 max-w-[240px]">
      <div className="font-semibold text-sm">{p.name}</div>
      <div className="text-muted-foreground capitalize">
        {p.market} • {p.siteType.replace(/_/g, " ").toLowerCase()}
      </div>
      <div className="flex justify-between gap-6 pt-1">
        <span className="text-muted-foreground">YTD spend</span>
        <span className="font-medium tnum">{fullCurrency(p.spend, currency)}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-muted-foreground">Open exposure</span>
        <span className="font-medium tnum">{fullCurrency(p.risk, currency)}</span>
      </div>
      <div className="flex justify-between gap-6">
        <span className="text-muted-foreground">Open exceptions</span>
        <span className="font-medium tnum">{p.count}</span>
      </div>
      {p.worst && (
        <div className="flex justify-between gap-6">
          <span className="text-muted-foreground">Worst severity</span>
          <span className="font-medium">{p.worst}</span>
        </div>
      )}
      <div className="text-[10px] text-muted-foreground pt-1">Click to open site</div>
    </div>
  );
}

const LEGEND: Array<{ label: string; color: string }> = [
  { label: "Critical", color: SEVERITY_COLORS.CRITICAL },
  { label: "High", color: SEVERITY_COLORS.HIGH },
  { label: "Medium", color: SEVERITY_COLORS.MEDIUM },
  { label: "Low", color: SEVERITY_COLORS.LOW },
  { label: "Clean", color: CLEAN_COLOR },
];

export function SiteAnomalyScatter({ sites, exceptions, currency, onOpenSite, className }: Props) {
  const points = useMemo<SitePoint[]>(() => {
    if (!sites || !exceptions) return [];
    const bySite = new Map<string, { count: number; value: number; worst: string | null }>();
    for (const ex of exceptions) {
      if (!ex.siteId || CLOSED_EXCEPTION_STATUSES.has(ex.status)) continue;
      const cur = bySite.get(ex.siteId) ?? { count: 0, value: 0, worst: null };
      cur.count += 1;
      cur.value += toEur(Math.abs(ex.deltaAmount ?? 0), ex.currency);
      if (!cur.worst || (SEVERITY_RANK[ex.severity] ?? 0) > (SEVERITY_RANK[cur.worst] ?? 0)) {
        cur.worst = ex.severity;
      }
      bySite.set(ex.siteId, cur);
    }
    return sites.map((s) => {
      const agg = bySite.get(s.siteId);
      return {
        siteId: s.siteId,
        name: s.name,
        market: s.market,
        siteType: s.siteType,
        spend: toEur(s.spendYtd, s.currency),
        risk: agg?.value ?? 0,
        count: agg?.count ?? 0,
        worst: agg?.worst ?? null,
        color: agg?.worst ? SEVERITY_COLORS[agg.worst] : CLEAN_COLOR,
      };
    });
  }, [sites, exceptions]);

  const isLoading = !sites || !exceptions;

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>Site Anomaly Map</CardTitle>
        <CardDescription>
          Open exception exposure vs YTD spend — large dots in the top-right are the priority sites
        </CardDescription>
      </CardHeader>
      <CardContent>
        {isLoading ? (
          <div className="h-[320px] bg-muted animate-pulse rounded" />
        ) : (
          <>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-muted-foreground mb-2">
              {LEGEND.map((l) => (
                <span key={l.label} className="flex items-center gap-1.5">
                  <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: l.color }} />
                  {l.label}
                </span>
              ))}
              <span className="ml-auto italic">Bubble size = open exceptions</span>
            </div>
            <div className="h-[300px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    type="number"
                    dataKey="spend"
                    name="YTD spend"
                    tickFormatter={(v: number) => compactCurrency(v, currency)}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    domain={[0, "dataMax + 15000"]}
                  />
                  <YAxis
                    type="number"
                    dataKey="risk"
                    name="Open exposure"
                    scale="sqrt"
                    tickFormatter={(v: number) => compactCurrency(v, currency)}
                    tick={{ fontSize: 12 }}
                    tickLine={false}
                    axisLine={false}
                    width={70}
                  />
                  <ZAxis type="number" dataKey="count" range={[60, 320]} />
                  <RechartsTooltip
                    content={<PointTip currency={currency} />}
                    cursor={{ strokeDasharray: "3 3" }}
                  />
                  <Scatter
                    data={points}
                    onClick={(d: unknown) => {
                      const point = d as Partial<SitePoint> & { payload?: SitePoint };
                      const siteId = point?.siteId ?? point?.payload?.siteId;
                      if (siteId) onOpenSite(siteId);
                    }}
                  >
                    {points.map((p) => (
                      <Cell
                        key={p.siteId}
                        fill={p.color}
                        fillOpacity={0.82}
                        stroke="#fff"
                        strokeWidth={1}
                        cursor="pointer"
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </>
        )}
      </CardContent>
    </Card>
  );
}
