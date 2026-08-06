import { useMemo } from "react";
import type { HeatmapCell } from "@workspace/api-client-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { compactCurrency } from "./shared";

interface Props {
  cells?: HeatmapCell[];
  currency: string;
  onOpenExceptions?: () => void;
  className?: string;
}

export function MarketRuleHeatmap({ cells, currency, onOpenExceptions, className }: Props) {
  const { markets, rules, lookup, max } = useMemo(() => {
    const cs = cells ?? [];
    const markets = Array.from(new Set(cs.map((c) => c.market))).sort();
    const ruleTotals = new Map<string, { ruleId: string; ruleName: string; total: number }>();
    for (const c of cs) {
      const cur = ruleTotals.get(c.ruleId) ?? { ruleId: c.ruleId, ruleName: c.ruleName, total: 0 };
      cur.total += c.value ?? 0;
      ruleTotals.set(c.ruleId, cur);
    }
    const rules = Array.from(ruleTotals.values()).sort((a, b) => b.total - a.total);
    const lookup = new Map(cs.map((c) => [`${c.market}:${c.ruleId}`, c]));
    const max = Math.max(1, ...cs.map((c) => c.value ?? 0));
    return { markets, rules, lookup, max };
  }, [cells]);

  return (
    <Card className={cn("h-full", className)}>
      <CardHeader>
        <CardTitle>Exception Heatmap — Market × Rule</CardTitle>
        <CardDescription>Where exception value concentrates; darker cells carry more value at risk</CardDescription>
      </CardHeader>
      <CardContent>
        {!cells ? (
          <div className="h-[260px] bg-muted animate-pulse rounded" />
        ) : (
          <div
            className="grid gap-1.5"
            style={{ gridTemplateColumns: `minmax(150px, 1.4fr) repeat(${markets.length}, minmax(88px, 1fr))` }}
          >
            <div className="text-xs font-medium text-muted-foreground self-end pb-1">Rule</div>
            {markets.map((m) => (
              <div key={m} className="text-xs font-medium text-muted-foreground text-center self-end pb-1 uppercase">
                {m}
              </div>
            ))}
            {rules.map((rule) => (
              <div key={rule.ruleId} className="contents">
                <div
                  className="text-xs leading-tight self-center pr-2 py-1 line-clamp-2"
                  title={`${rule.ruleId} — ${rule.ruleName}`}
                >
                  {rule.ruleName}
                </div>
                {markets.map((m) => {
                  const cell = lookup.get(`${m}:${rule.ruleId}`);
                  if (!cell) {
                    return (
                      <div
                        key={m}
                        className="rounded-md bg-muted/40 text-muted-foreground/50 text-xs flex items-center justify-center py-2"
                      >
                        —
                      </div>
                    );
                  }
                  const ratio = (cell.value ?? 0) / max;
                  const alpha = 0.07 + 0.58 * ratio;
                  const intense = ratio > 0.5;
                  return (
                    <div
                      key={m}
                      onClick={onOpenExceptions}
                      className={cn(
                        "rounded-md px-2 py-1.5 text-center transition-transform",
                        onOpenExceptions && "cursor-pointer hover:scale-[1.03]",
                      )}
                      style={{ backgroundColor: `rgba(230, 0, 0, ${alpha})` }}
                      title={`${rule.ruleName} • ${m}: ${cell.exceptionCount} exceptions`}
                    >
                      <div className={cn("text-sm font-semibold tnum", intense && "text-white")}>
                        {cell.exceptionCount}
                      </div>
                      <div className={cn("text-[11px] tnum", intense ? "text-white/85" : "text-muted-foreground")}>
                        {compactCurrency(cell.value ?? 0, currency)}
                      </div>
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        )}
      </CardContent>
    </Card>
  );
}
