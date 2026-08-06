import {
  pgTable,
  text,
  integer,
  doublePrecision,
  date,
} from "drizzle-orm/pg-core";

export const invoices = pgTable("invoices", {
  invoiceKey: text("invoice_key").primaryKey(),
  invoiceNumber: text("invoice_number").notNull(),
  market: text("market").notNull(),
  supplierId: text("supplier_id").notNull(),
  supplierName: text("supplier_name").notNull(),
  siteCount: integer("site_count").notNull(),
  periodStart: date("period_start", { mode: "string" }).notNull(),
  periodEnd: date("period_end", { mode: "string" }).notNull(),
  issueDate: date("issue_date", { mode: "string" }).notNull(),
  currency: text("currency").notNull(),
  netTotal: doublePrecision("net_total").notNull(),
  taxTotal: doublePrecision("tax_total").notNull(),
  grossTotal: doublePrecision("gross_total").notNull(),
  expectedTotal: doublePrecision("expected_total").notNull(),
  status: text("status").notNull(),
  source: text("source").notNull(),
  invoiceType: text("invoice_type").notNull(),
  dqScore: doublePrecision("dq_score").notNull(),
  uploadId: text("upload_id"),
});

export const invoiceCharges = pgTable("invoice_charges", {
  chargeKey: text("charge_key").primaryKey(),
  invoiceKey: text("invoice_key").notNull(),
  siteId: text("site_id"),
  siteName: text("site_name"),
  meterId: text("meter_id"),
  tariffCode: text("tariff_code"),
  chargeType: text("charge_type").notNull(),
  description: text("description").notNull(),
  quantity: doublePrecision("quantity"),
  unit: text("unit"),
  rate: doublePrecision("rate"),
  amount: doublePrecision("amount").notNull(),
  expectedAmount: doublePrecision("expected_amount"),
  periodStart: date("period_start", { mode: "string" }),
  periodEnd: date("period_end", { mode: "string" }),
});

export const invoiceSiteLinks = pgTable("invoice_site_links", {
  id: text("id").primaryKey(),
  invoiceKey: text("invoice_key").notNull(),
  siteId: text("site_id").notNull(),
  siteName: text("site_name").notNull(),
  meterId: text("meter_id"),
  identifier: text("identifier"),
  identifierType: text("identifier_type"),
  billedKwh: doublePrecision("billed_kwh"),
  meteredKwh: doublePrecision("metered_kwh"),
});

export type InvoiceRow = typeof invoices.$inferSelect;
export type InvoiceChargeRow = typeof invoiceCharges.$inferSelect;
