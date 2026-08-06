/** Deterministic seed helpers. NOW is fixed so reseeding is reproducible. */

export const NOW = new Date("2026-08-06T07:30:00Z");

let rngState = 20260806;
export function rand(): number {
  // mulberry32
  rngState |= 0;
  rngState = (rngState + 0x6d2b79f5) | 0;
  let t = Math.imul(rngState ^ (rngState >>> 15), 1 | rngState);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(rand() * arr.length)]!;
}

export function between(min: number, max: number): number {
  return min + rand() * (max - min);
}

export function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

export function daysAgo(days: number, hourOffset = 0): Date {
  return new Date(NOW.getTime() - days * 86400000 + hourOffset * 3600000);
}

export function daysAhead(days: number): Date {
  return new Date(NOW.getTime() + days * 86400000);
}

export function iso(d: Date): string {
  return d.toISOString();
}

/** "2026-07" -> { start: "2026-07-01", end: "2026-07-31" } */
export function periodBounds(period: string): { start: string; end: string } {
  const [y, m] = period.split("-").map(Number);
  const last = new Date(Date.UTC(y!, m!, 0)).getUTCDate();
  const mm = String(m).padStart(2, "0");
  return { start: `${y}-${mm}-01`, end: `${y}-${mm}-${last}` };
}

/** Billing periods, oldest first: 2025-09 .. 2026-07 */
export const PERIODS = [
  "2025-09",
  "2025-10",
  "2025-11",
  "2025-12",
  "2026-01",
  "2026-02",
  "2026-03",
  "2026-04",
  "2026-05",
  "2026-06",
  "2026-07",
] as const;

const counters = new Map<string, number>();
export function nextId(prefix: string, pad = 4): string {
  const n = (counters.get(prefix) ?? 0) + 1;
  counters.set(prefix, n);
  return `${prefix}-${String(n).padStart(pad, "0")}`;
}

export function hashOf(input: string): string {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const hex = (h >>> 0).toString(16).padStart(8, "0");
  return `sha256:${hex}${hex.split("").reverse().join("")}`;
}

export function corr(): string {
  return `corr-${Math.floor(rand() * 0xffffffff)
    .toString(16)
    .padStart(8, "0")}`;
}

/** Seasonal factor for a period (winter heavier for energy). */
export function seasonal(period: string): number {
  const m = Number(period.split("-")[1]);
  const winter = [11, 12, 1, 2].includes(m) ? 1.22 : [6, 7, 8].includes(m) ? 0.86 : 1.0;
  return winter;
}

export const GBP_TO_EUR = 1.17;
