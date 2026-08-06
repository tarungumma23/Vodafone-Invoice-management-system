import {
  pgTable,
  text,
  integer,
  doublePrecision,
  date,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type { SiteAnomalyJson } from "./json-types";

export const sites = pgTable("sites", {
  siteId: text("site_id").primaryKey(),
  name: text("name").notNull(),
  market: text("market").notNull(),
  siteType: text("site_type").notNull(),
  status: text("status").notNull(),
  address: text("address"),
  city: text("city"),
  commissionedAt: date("commissioned_at", { mode: "string" }),
  removalDate: date("removal_date", { mode: "string" }),
  vebKey: text("veb_key").notNull(),
  sourceSystem: text("source_system").notNull(),
  refreshedAt: timestamp("refreshed_at", { withTimezone: true }).notNull(),
  dqScore: doublePrecision("dq_score").notNull(),
  spendYtd: doublePrecision("spend_ytd").notNull(),
  openExceptions: integer("open_exceptions").notNull(),
  supplierIds: text("supplier_ids").array().notNull(),
  anomalies: jsonb("anomalies").$type<SiteAnomalyJson[]>().notNull(),
});

export const meters = pgTable("meters", {
  meterId: text("meter_id").primaryKey(),
  siteId: text("site_id").notNull(),
  type: text("type").notNull(),
  status: text("status").notNull(),
  identifier: text("identifier"),
  identifierType: text("identifier_type"),
  lastReadingAt: timestamp("last_reading_at", { withTimezone: true }),
  source: text("source").notNull(),
});

export const consumptionFacts = pgTable("consumption_facts", {
  id: text("id").primaryKey(),
  siteId: text("site_id").notNull(),
  period: text("period").notNull(),
  billedKwh: doublePrecision("billed_kwh").notNull(),
  meteredKwh: doublePrecision("metered_kwh"),
  estimatedKwh: doublePrecision("estimated_kwh"),
});

export type Site = typeof sites.$inferSelect;
export type Meter = typeof meters.$inferSelect;
