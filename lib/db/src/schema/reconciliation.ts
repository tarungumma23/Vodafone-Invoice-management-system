import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  WaterfallStepJson,
  ConsumptionPointJson,
  SourceHierarchyLevelJson,
  NamedValueJson,
} from "./json-types";

export const reconciliations = pgTable("reconciliations", {
  invoiceKey: text("invoice_key").primaryKey(),
  status: text("status").notNull(),
  executedAt: timestamp("executed_at", { withTimezone: true }),
  actualTotal: doublePrecision("actual_total").notNull(),
  expectedTotal: doublePrecision("expected_total").notNull(),
  variance: doublePrecision("variance").notNull(),
  variancePct: doublePrecision("variance_pct").notNull(),
  toleranceBand: text("tolerance_band"),
  passCount: integer("pass_count").notNull(),
  flagCount: integer("flag_count").notNull(),
  waterfall: jsonb("waterfall").$type<WaterfallStepJson[]>().notNull(),
  consumptionSeries: jsonb("consumption_series")
    .$type<ConsumptionPointJson[]>()
    .notNull(),
  sourceHierarchy: jsonb("source_hierarchy")
    .$type<SourceHierarchyLevelJson[]>()
    .notNull(),
  warnings: text("warnings").array().notNull(),
});

export const reconciliationResults = pgTable("reconciliation_results", {
  id: text("id").primaryKey(),
  invoiceKey: text("invoice_key").notNull(),
  ruleId: text("rule_id").notNull(),
  ruleName: text("rule_name").notNull(),
  ruleVersion: integer("rule_version").notNull(),
  severity: text("severity").notNull(),
  status: text("status").notNull(),
  chargeKey: text("charge_key"),
  expected: doublePrecision("expected"),
  actual: doublePrecision("actual"),
  variance: doublePrecision("variance"),
  variancePct: doublePrecision("variance_pct"),
  tolerance: text("tolerance"),
  formula: text("formula").notNull(),
  inputs: jsonb("inputs").$type<NamedValueJson[]>().notNull(),
  intermediateValues: jsonb("intermediate_values")
    .$type<NamedValueJson[]>()
    .notNull(),
  message: text("message"),
  exceptionId: text("exception_id"),
});

export type ReconciliationRow = typeof reconciliations.$inferSelect;
export type ReconciliationResultRow =
  typeof reconciliationResults.$inferSelect;
