import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, Clock, XCircle, Info, ShieldAlert, AlertTriangle } from "lucide-react";

const badgeVariants = cva(
  "inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium transition-colors border",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "text-foreground",
        success: "border-transparent bg-green-100 text-green-800 dark:bg-green-900/30 dark:text-green-400",
        warning: "border-transparent bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-400",
        error: "border-transparent bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-400",
        info: "border-transparent bg-blue-100 text-blue-800 dark:bg-blue-900/30 dark:text-blue-400",
        neutral: "border-transparent bg-zinc-100 text-zinc-800 dark:bg-zinc-800 dark:text-zinc-300",
      },
      size: {
        sm: "text-[10px] px-1.5",
        default: "text-xs",
        lg: "text-sm px-2.5 py-1",
      }
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface StatusBadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {
  status?: string;
  showIcon?: boolean;
}

export function StatusBadge({ 
  className, 
  variant, 
  size, 
  status, 
  showIcon = false, 
  children, 
  ...props 
}: StatusBadgeProps) {
  
  // Auto-map status strings to variants if variant not explicitly provided
  let derivedVariant = variant;
  if (!variant && status) {
    const s = status.toUpperCase();
    if (s.includes('SUCCESS') || s === 'PASS' || s === 'RESOLVED' || s === 'ACCEPTED' || s === 'ON_TRACK' || s === 'APPROVED') {
      derivedVariant = 'success';
    } else if (s.includes('WARN') || s === 'PENDING' || s === 'IN_PROGRESS' || s === 'HOLD' || s === 'AT_RISK' || s.includes('INFO') || s.includes('REVIEW')) {
      derivedVariant = 'warning';
    } else if (s.includes('ERR') || s === 'FAILED' || s === 'FLAG' || s === 'OVERDUE' || s === 'REJECTED' || s === 'CRITICAL' || s === 'HIGH') {
      derivedVariant = 'error';
    } else if (s === 'DRAFT' || s === 'NEW') {
      derivedVariant = 'neutral';
    } else {
      derivedVariant = 'info';
    }
  }

  const iconMap = {
    success: <CheckCircle2 className="mr-1 h-3 w-3" />,
    warning: <Clock className="mr-1 h-3 w-3" />,
    error: <XCircle className="mr-1 h-3 w-3" />,
    info: <Info className="mr-1 h-3 w-3" />,
    neutral: null,
    default: null,
    secondary: null,
    outline: null,
  };

  // Replace underscores and capitalize properly
  const formattedStatus = status ? status.replace(/_/g, ' ').replace(/\w\S*/g, (txt) => txt.charAt(0).toUpperCase() + txt.substr(1).toLowerCase()) : null;

  return (
    <div className={cn(badgeVariants({ variant: derivedVariant, size }), className)} {...props}>
      {showIcon && derivedVariant && iconMap[derivedVariant as keyof typeof iconMap]}
      {children || formattedStatus}
    </div>
  );
}

export function SeverityBadge({ severity }: { severity: string }) {
  const map: Record<string, { v: any, i: any }> = {
    CRITICAL: { v: 'error', i: <ShieldAlert className="mr-1 h-3 w-3" /> },
    HIGH: { v: 'error', i: <AlertTriangle className="mr-1 h-3 w-3" /> },
    MEDIUM: { v: 'warning', i: <AlertCircle className="mr-1 h-3 w-3" /> },
    LOW: { v: 'info', i: <Info className="mr-1 h-3 w-3" /> }
  };
  
  const config = map[severity?.toUpperCase()] || { v: 'neutral', i: null };
  
  return (
    <StatusBadge variant={config.v} className="font-semibold uppercase tracking-wider text-[10px]">
      {config.i}
      {severity}
    </StatusBadge>
  );
}