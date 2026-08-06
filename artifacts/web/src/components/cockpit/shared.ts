export const SEVERITY_ORDER = ["CRITICAL", "HIGH", "MEDIUM", "LOW"] as const;

export const SEVERITY_RANK: Record<string, number> = {
  CRITICAL: 4,
  HIGH: 3,
  MEDIUM: 2,
  LOW: 1,
};

export const SEVERITY_COLORS: Record<string, string> = {
  CRITICAL: "#dc2626",
  HIGH: "#ea580c",
  MEDIUM: "#f59e0b",
  LOW: "#a1a1aa",
};

/** Exceptions in these statuses no longer carry open financial exposure. */
export const CLOSED_EXCEPTION_STATUSES: ReadonlySet<string> = new Set(["RESOLVED", "FALSE_POSITIVE"]);

/** Mirrors the server-side consolidation rate (GBP amounts are reported in EUR at 1.17). */
export const GBP_TO_EUR = 1.17;

export function toEur(amount: number, currency: string | null | undefined): number {
  return currency === "GBP" ? amount * GBP_TO_EUR : amount;
}

export function compactCurrency(value: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function fullCurrency(value: number, currency: string): string {
  return new Intl.NumberFormat("en-GB", {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(value);
}
