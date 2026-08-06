import {
  pgTable,
  text,
  integer,
  doublePrecision,
  date,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  RuleParameterJson,
  RuleLastRunJson,
  RuleMonitoringJson,
  NamedValueJson,
} from "./json-types";

export const rules = pgTable("rules", {
  ruleId: text("rule_id").primaryKey(),
  name: text("name").notNull(),
  description: text("description").notNull(),
  category: text("category").notNull(),
  formula: text("formula").notNull(),
  severity: text("severity").notNull(),
  status: text("status").notNull(),
  version: integer("version").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }),
  effectiveTo: date("effective_to", { mode: "string" }),
  owner: text("owner").notNull(),
  approver: text("approver"),
  parameters: jsonb("parameters").$type<RuleParameterJson[]>().notNull(),
  inputs: text("inputs").array().notNull(),
  lastRun: jsonb("last_run").$type<RuleLastRunJson>(),
  monitoring: jsonb("monitoring").$type<RuleMonitoringJson>().notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const ruleVersions = pgTable("rule_versions", {
  id: text("id").primaryKey(),
  ruleId: text("rule_id").notNull(),
  version: integer("version").notNull(),
  status: text("status").notNull(),
  changedBy: text("changed_by").notNull(),
  changedAt: timestamp("changed_at", { withTimezone: true }).notNull(),
  note: text("note"),
});

export const ruleTests = pgTable("rule_tests", {
  id: text("id").primaryKey(),
  ruleId: text("rule_id").notNull(),
  name: text("name").notNull(),
  inputs: jsonb("inputs").$type<NamedValueJson[]>().notNull(),
  expected: text("expected").notNull(),
  actual: text("actual"),
  status: text("status").notNull(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
});

export const ruleExecutions = pgTable("rule_executions", {
  id: text("id").primaryKey(),
  ruleId: text("rule_id").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  scope: text("scope").notNull(),
  version: integer("version").notNull(),
  evaluated: integer("evaluated").notNull(),
  flagged: integer("flagged").notNull(),
  durationMs: doublePrecision("duration_ms").notNull(),
  status: text("status").notNull(),
});

export type RuleRow = typeof rules.$inferSelect;
export type RuleTestRow = typeof ruleTests.$inferSelect;
