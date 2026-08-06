/**
 * BRULE evaluation and simulation helpers (spec section 6).
 * Pure functions over reconciliation observations — no I/O.
 * The database stores the outcome of past runs; this package answers
 * "what would this rule flag with these parameters?" deterministically.
 */

export interface RuleParameterLike {
  name: string;
  value: number;
}

export interface Observation {
  /** Invoice key or entity the rule was evaluated against. */
  entityId: string;
  invoiceNumber?: string | null;
  expected: number;
  actual: number;
  /** Whether the stored run flagged this observation. */
  currentlyFlagged: boolean;
}

export interface EvaluationOutcome {
  variance: number;
  variancePct: number;
  wouldFlag: boolean;
}

export interface SimulationOutcome {
  evaluated: number;
  flagged: number;
  flagRatePct: number;
  valueFlagged: number;
  flaggedDelta: number;
  valueDelta: number;
  samples: {
    entityId: string;
    invoiceNumber?: string | null;
    expected: number;
    actual: number;
    variance: number;
    wouldFlag: boolean;
  }[];
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Resolve the effective tolerance for a rule: overrides win over the
 * stored parameters; the first parameter whose name mentions
 * tolerance/threshold/pct is treated as a percentage band.
 */
export function effectiveTolerancePct(
  parameters: RuleParameterLike[],
  overrides?: RuleParameterLike[] | null,
): { name: string; value: number } {
  const merged = new Map<string, number>();
  for (const p of parameters) merged.set(p.name, p.value);
  for (const o of overrides ?? []) merged.set(o.name, o.value);
  for (const [name, value] of merged) {
    if (/tolerance|threshold|pct|deviation/i.test(name)) return { name, value };
  }
  return { name: "tolerance_pct", value: 2 };
}

export function evaluate(
  expected: number,
  actual: number,
  tolerancePct: number,
): EvaluationOutcome {
  const variance = round2(actual - expected);
  const variancePct = expected !== 0 ? round2((variance / Math.abs(expected)) * 100) : 0;
  return { variance, variancePct, wouldFlag: Math.abs(variancePct) > tolerancePct };
}

/** Dry-run a rule with candidate parameters over historical observations. */
export function simulate(
  observations: Observation[],
  parameters: RuleParameterLike[],
  overrides?: RuleParameterLike[] | null,
  sampleLimit = 8,
): SimulationOutcome {
  const tolerance = effectiveTolerancePct(parameters, overrides);
  const evaluatedRows = observations.map((o) => {
    const outcome = evaluate(o.expected, o.actual, tolerance.value);
    return { ...o, ...outcome };
  });
  const flaggedRows = evaluatedRows.filter((r) => r.wouldFlag);
  const currentFlagged = observations.filter((o) => o.currentlyFlagged).length;
  const valueFlagged = round2(flaggedRows.reduce((a, r) => a + Math.abs(r.variance), 0));
  const currentValue = round2(
    evaluatedRows.filter((r) => r.currentlyFlagged).reduce((a, r) => a + Math.abs(r.variance), 0),
  );
  const samples = [...evaluatedRows]
    .sort((a, b) => Math.abs(b.variance) - Math.abs(a.variance))
    .slice(0, sampleLimit)
    .map((r) => ({
      entityId: r.entityId,
      invoiceNumber: r.invoiceNumber ?? null,
      expected: round2(r.expected),
      actual: round2(r.actual),
      variance: r.variance,
      wouldFlag: r.wouldFlag,
    }));
  return {
    evaluated: observations.length,
    flagged: flaggedRows.length,
    flagRatePct: observations.length
      ? round2((flaggedRows.length / observations.length) * 100)
      : 0,
    valueFlagged,
    flaggedDelta: flaggedRows.length - currentFlagged,
    valueDelta: round2(valueFlagged - currentValue),
    samples,
  };
}
