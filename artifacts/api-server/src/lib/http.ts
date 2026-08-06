import type { Request, Response, NextFunction, RequestHandler } from "express";

/** Reference "now" for the demo dataset — keeps SLA/age math coherent. */
export const NOW = () => new Date();

export const GBP_TO_EUR = 1.17;

/** Convert an amount in a given currency to consolidated EUR. */
export function toEur(amount: number, currency: string): number {
  return currency === "GBP" ? amount * GBP_TO_EUR : amount;
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

export class ApiError extends Error {
  status: number;
  reason?: string;
  constructor(status: number, message: string, reason?: string) {
    super(message);
    this.status = status;
    this.reason = reason;
  }
}

/** Express 5 async wrapper that forwards rejections to the error handler. */
export function h(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void> | void,
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

export function correlationId(): string {
  return `cor-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

export function str(v: unknown): string | undefined {
  return typeof v === "string" && v.length > 0 ? v : undefined;
}

export function intParam(v: unknown, fallback: number, min = 1, max = 10000): number {
  const n = typeof v === "string" ? Number.parseInt(v, 10) : NaN;
  if (Number.isNaN(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

export function boolParam(v: unknown): boolean | undefined {
  if (v === "true") return true;
  if (v === "false") return false;
  return undefined;
}

// DTOs are generated with `useDates: true`, so date fields are `Date` objects;
// Express serializes them to ISO strings on the wire.
export const iso = (d: Date | string | null | undefined): Date =>
  d == null ? new Date(0) : typeof d === "string" ? new Date(d) : d;

export const isoOrNull = (d: Date | string | null | undefined): Date | null =>
  d == null ? null : typeof d === "string" ? new Date(d) : d;
