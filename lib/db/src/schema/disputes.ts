import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  ApprovalRecordJson,
  DisputePackSectionJson,
  CalculationRowJson,
  ContractualBasisJson,
  PackVersionJson,
} from "./json-types";

export const disputes = pgTable("disputes", {
  id: text("id").primaryKey(),
  reference: text("reference").notNull(),
  supplierId: text("supplier_id").notNull(),
  supplierName: text("supplier_name").notNull(),
  market: text("market").notNull(),
  status: text("status").notNull(),
  amount: doublePrecision("amount").notNull(),
  currency: text("currency").notNull(),
  exceptionIds: text("exception_ids").array().notNull(),
  narrative: text("narrative"),
  packVersion: integer("pack_version").notNull(),
  createdBy: text("created_by").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  submittedAt: timestamp("submitted_at", { withTimezone: true }),
  respondedAt: timestamp("responded_at", { withTimezone: true }),
  supplierResponse: text("supplier_response"),
  responseAmount: doublePrecision("response_amount"),
  approvals: jsonb("approvals").$type<ApprovalRecordJson[]>().notNull(),
  sections: jsonb("sections").$type<DisputePackSectionJson[]>().notNull(),
  calculationTable: jsonb("calculation_table")
    .$type<CalculationRowJson[]>()
    .notNull(),
  contractualBasis: jsonb("contractual_basis")
    .$type<ContractualBasisJson[]>()
    .notNull(),
  versions: jsonb("versions").$type<PackVersionJson[]>().notNull(),
});

export const evidencePacks = pgTable("evidence_packs", {
  id: text("id").primaryKey(),
  disputeId: text("dispute_id").notNull(),
  version: integer("version").notNull(),
  generatedBy: text("generated_by").notNull(),
  generatedAt: timestamp("generated_at", { withTimezone: true }).notNull(),
  sectionCount: integer("section_count").notNull(),
  evidenceCount: integer("evidence_count").notNull(),
  uri: text("uri"),
});

export type DisputeRow = typeof disputes.$inferSelect;
