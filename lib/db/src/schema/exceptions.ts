import {
  pgTable,
  text,
  integer,
  doublePrecision,
  boolean,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type { RuleExplanationJson, ChecklistItemJson } from "./json-types";

export const exceptions = pgTable("exceptions", {
  id: text("id").primaryKey(),
  title: text("title").notNull(),
  ruleId: text("rule_id").notNull(),
  ruleName: text("rule_name").notNull(),
  ruleVersion: integer("rule_version").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  invoiceKey: text("invoice_key"),
  invoiceNumber: text("invoice_number"),
  siteId: text("site_id"),
  siteName: text("site_name"),
  supplierId: text("supplier_id"),
  supplierName: text("supplier_name"),
  market: text("market").notNull(),
  severity: text("severity").notNull(),
  status: text("status").notNull(),
  owner: text("owner"),
  assignee: text("assignee"),
  slaDueAt: timestamp("sla_due_at", { withTimezone: true }),
  deltaAmount: doublePrecision("delta_amount"),
  currency: text("currency").notNull(),
  evidenceComplete: boolean("evidence_complete").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  tags: text("tags").array().notNull(),
  disputeId: text("dispute_id"),
  explanation: jsonb("explanation").$type<RuleExplanationJson>().notNull(),
  evidenceChecklist: jsonb("evidence_checklist")
    .$type<ChecklistItemJson[]>()
    .notNull(),
});

export const caseComments = pgTable("case_comments", {
  id: text("id").primaryKey(),
  exceptionId: text("exception_id").notNull(),
  author: text("author").notNull(),
  authorRole: text("author_role").notNull(),
  body: text("body").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  attachmentUri: text("attachment_uri"),
});

export const evidenceObjects = pgTable("evidence_objects", {
  id: text("id").primaryKey(),
  exceptionId: text("exception_id"),
  disputeId: text("dispute_id"),
  type: text("type").notNull(),
  label: text("label").notNull(),
  source: text("source").notNull(),
  hash: text("hash").notNull(),
  version: integer("version").notNull(),
  uri: text("uri"),
  addedBy: text("added_by").notNull(),
  addedAt: timestamp("added_at", { withTimezone: true }).notNull(),
});

export type ExceptionRow = typeof exceptions.$inferSelect;
export type CaseCommentRow = typeof caseComments.$inferSelect;
export type EvidenceObjectRow = typeof evidenceObjects.$inferSelect;
