import { ReactNode } from "react";
import { ArrowDownRight, ArrowUpRight, Minus, AlertCircle } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { cn } from "@/lib/utils";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";

interface KpiCardProps {
  title: string;
  value: string | number;
  unit?: string;
  delta?: number;
  deltaType?: "positive" | "negative" | "neutral";
  status?: "default" | "success" | "warning" | "error";
  tooltip?: string;
  icon?: ReactNode;
  onClick?: () => void;
  className?: string;
  isLoading?: boolean;
}

export function KpiCard({
  title,
  value,
  unit,
  delta,
  deltaType,
  status = "default",
  tooltip,
  icon,
  onClick,
  className,
  isLoading
}: KpiCardProps) {
  const isClickable = !!onClick;
  
  const statusColors = {
    default: "bg-white border-border",
    success: "border-green-200 bg-green-50/30",
    warning: "border-amber-200 bg-amber-50/30",
    error: "border-red-200 bg-red-50/30"
  };

  const deltaColors = {
    positive: "text-green-600 bg-green-50",
    negative: "text-red-600 bg-red-50",
    neutral: "text-zinc-600 bg-zinc-50"
  };

  if (isLoading) {
    return (
      <Card className={cn("overflow-hidden", className)}>
        <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
          <div className="h-4 w-24 bg-muted animate-pulse rounded" />
          <div className="h-4 w-4 bg-muted animate-pulse rounded-full" />
        </CardHeader>
        <CardContent>
          <div className="h-8 w-32 bg-muted animate-pulse rounded mt-1" />
          <div className="h-4 w-16 bg-muted animate-pulse rounded mt-2" />
        </CardContent>
      </Card>
    );
  }

  const content = (
    <Card 
      className={cn(
        "overflow-hidden transition-all duration-200", 
        statusColors[status],
        isClickable && "hover:shadow-md hover:border-primary/50 cursor-pointer active:scale-[0.98]",
        className
      )}
      onClick={onClick}
    >
      <CardHeader className="flex flex-row items-center justify-between pb-2 space-y-0">
        <CardTitle className="text-sm font-medium text-muted-foreground flex items-center gap-1.5">
          {title}
          {tooltip && (
            <Tooltip>
              <TooltipTrigger asChild>
                <AlertCircle className="h-3.5 w-3.5 text-muted-foreground/50 hover:text-muted-foreground" />
              </TooltipTrigger>
              <TooltipContent>{tooltip}</TooltipContent>
            </Tooltip>
          )}
        </CardTitle>
        {icon && <div className="text-muted-foreground/60">{icon}</div>}
      </CardHeader>
      <CardContent>
        <div className="flex items-baseline gap-1">
          <div className="text-2xl font-bold tracking-tight tnum text-foreground">
            {value}
          </div>
          {unit && <span className="text-sm text-muted-foreground font-medium">{unit}</span>}
        </div>
        
        {delta !== undefined && deltaType && (
          <div className="mt-2 flex items-center">
            <span className={cn(
              "inline-flex items-center px-1.5 py-0.5 rounded text-xs font-medium tnum",
              deltaColors[deltaType]
            )}>
              {deltaType === "positive" && <ArrowUpRight className="mr-1 h-3 w-3" />}
              {deltaType === "negative" && <ArrowDownRight className="mr-1 h-3 w-3" />}
              {deltaType === "neutral" && <Minus className="mr-1 h-3 w-3" />}
              {Math.abs(delta)}%
            </span>
            <span className="ml-2 text-xs text-muted-foreground">vs last month</span>
          </div>
        )}
      </CardContent>
    </Card>
  );

  return content;
}