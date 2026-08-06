import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  UploadErrorJson,
  LineageStepJson,
  BoundingBoxJson,
  ExtractionDiscrepancyJson,
  ChecklistItemJson,
} from "./json-types";

export const uploadBatches = pgTable("upload_batches", {
  id: text("id").primaryKey(),
  fileName: text("file_name").notNull(),
  source: text("source").notNull(),
  market: text("market").notNull(),
  supplierId: text("supplier_id"),
  supplierName: text("supplier_name"),
  status: text("status").notNull(),
  progressPct: doublePrecision("progress_pct").notNull(),
  documentCount: integer("document_count").notNull(),
  errorCount: integer("error_count").notNull(),
  hash: text("hash").notNull(),
  runId: text("run_id").notNull(),
  uploadedBy: text("uploaded_by").notNull(),
  uploadedAt: timestamp("uploaded_at", { withTimezone: true }).notNull(),
  completedAt: timestamp("completed_at", { withTimezone: true }),
  errorSummary: text("error_summary"),
  nextAction: text("next_action"),
  duplicateOfId: text("duplicate_of_id"),
  errors: jsonb("errors").$type<UploadErrorJson[]>().notNull(),
  lineage: jsonb("lineage").$type<LineageStepJson[]>().notNull(),
});

export const sourceDocuments = pgTable("source_documents", {
  id: text("id").primaryKey(),
  uploadId: text("upload_id"),
  invoiceKey: text("invoice_key"),
  fileName: text("file_name").notNull(),
  uri: text("uri"),
  mime: text("mime").notNull(),
  pages: integer("pages").notNull(),
  hash: text("hash").notNull(),
  status: text("status").notNull(),
  supplierName: text("supplier_name"),
  market: text("market"),
  receivedAt: timestamp("received_at", { withTimezone: true }).notNull(),
  extractionStatus: text("extraction_status").notNull(),
  lowConfidenceFields: integer("low_confidence_fields").notNull(),
  discrepancies: jsonb("discrepancies")
    .$type<ExtractionDiscrepancyJson[]>()
    .notNull(),
  checklist: jsonb("checklist").$type<ChecklistItemJson[]>().notNull(),
});

export const extractionFields = pgTable("extraction_fields", {
  id: text("id").primaryKey(),
  documentId: text("document_id").notNull(),
  fieldName: text("field_name").notNull(),
  label: text("label").notNull(),
  extractedValue: text("extracted_value"),
  correctedValue: text("corrected_value"),
  confidence: doublePrecision("confidence").notNull(),
  page: integer("page").notNull(),
  bbox: jsonb("bbox").$type<BoundingBoxJson>(),
  status: text("status").notNull(),
  fieldGroup: text("field_group").notNull(),
});

export type UploadBatchRow = typeof uploadBatches.$inferSelect;
export type SourceDocumentRow = typeof sourceDocuments.$inferSelect;
export type ExtractionFieldRow = typeof extractionFields.$inferSelect;
