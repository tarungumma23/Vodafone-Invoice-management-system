import {
  pgTable,
  text,
  integer,
  doublePrecision,
  date,
  jsonb,
} from "drizzle-orm/pg-core";
import type { SupplierContactJson } from "./json-types";

export const suppliers = pgTable("suppliers", {
  supplierId: text("supplier_id").primaryKey(),
  name: text("name").notNull(),
  markets: text("markets").array().notNull(),
  spendYtd: doublePrecision("spend_ytd").notNull(),
  invoiceCount: integer("invoice_count").notNull(),
  exceptionRatePct: doublePrecision("exception_rate_pct").notNull(),
  openDisputes: integer("open_disputes").notNull(),
  recoveredYtd: doublePrecision("recovered_ytd").notNull(),
  dqScore: doublePrecision("dq_score").notNull(),
  currency: text("currency").notNull(),
  contacts: jsonb("contacts").$type<SupplierContactJson[]>().notNull(),
});

export const tariffs = pgTable("tariffs", {
  tariffCode: text("tariff_code").primaryKey(),
  supplierId: text("supplier_id").notNull(),
  name: text("name").notNull(),
  market: text("market").notNull(),
  effectiveFrom: date("effective_from", { mode: "string" }).notNull(),
  effectiveTo: date("effective_to", { mode: "string" }),
  unitRate: doublePrecision("unit_rate").notNull(),
  unit: text("unit").notNull(),
  status: text("status").notNull(),
});

export type Supplier = typeof suppliers.$inferSelect;
export type TariffRow = typeof tariffs.$inferSelect;
