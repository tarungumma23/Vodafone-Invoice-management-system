import {
  pgTable,
  text,
  doublePrecision,
  timestamp,
} from "drizzle-orm/pg-core";

export const recoveries = pgTable("recoveries", {
  id: text("id").primaryKey(),
  disputeId: text("dispute_id").notNull(),
  disputeReference: text("dispute_reference").notNull(),
  supplierId: text("supplier_id"),
  supplierName: text("supplier_name").notNull(),
  market: text("market").notNull(),
  outcome: text("outcome").notNull(),
  amount: doublePrecision("amount").notNull(),
  currency: text("currency").notNull(),
  reference: text("reference"),
  status: text("status").notNull(),
  recordedBy: text("recorded_by").notNull(),
  recordedAt: timestamp("recorded_at", { withTimezone: true }).notNull(),
  confirmedBy: text("confirmed_by"),
  confirmedAt: timestamp("confirmed_at", { withTimezone: true }),
  notes: text("notes"),
});

export type RecoveryRow = typeof recoveries.$inferSelect;
