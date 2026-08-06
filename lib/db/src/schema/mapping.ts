import {
  pgTable,
  text,
  integer,
  doublePrecision,
  timestamp,
  jsonb,
} from "drizzle-orm/pg-core";
import type {
  MappingTemplateColumnJson,
  MappingSuggestionJson,
  MappingColumnJson,
  MappingTargetFieldJson,
  MappingPreviewRowJson,
} from "./json-types";

export const mappingTemplates = pgTable("mapping_templates", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  supplierId: text("supplier_id").notNull(),
  supplierName: text("supplier_name").notNull(),
  version: integer("version").notNull(),
  status: text("status").notNull(),
  updatedBy: text("updated_by").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
  columns: jsonb("columns").$type<MappingTemplateColumnJson[]>().notNull(),
});

export const mappingDecisions = pgTable("mapping_decisions", {
  id: text("id").primaryKey(),
  uploadId: text("upload_id").notNull(),
  sourceType: text("source_type").notNull(),
  sourceValue: text("source_value").notNull(),
  targetKey: text("target_key"),
  targetLabel: text("target_label"),
  status: text("status").notNull(),
  confidence: doublePrecision("confidence"),
  reviewer: text("reviewer"),
  decidedAt: timestamp("decided_at", { withTimezone: true }),
  suggestions: jsonb("suggestions").$type<MappingSuggestionJson[]>().notNull(),
});

export const mappingWorkspaces = pgTable("mapping_workspaces", {
  uploadId: text("upload_id").primaryKey(),
  templateId: text("template_id"),
  sourceColumns: jsonb("source_columns").$type<MappingColumnJson[]>().notNull(),
  targetFields: jsonb("target_fields")
    .$type<MappingTargetFieldJson[]>()
    .notNull(),
  previewRows: jsonb("preview_rows").$type<MappingPreviewRowJson[]>().notNull(),
  coveragePct: doublePrecision("coverage_pct").notNull(),
});

export type MappingTemplateRow = typeof mappingTemplates.$inferSelect;
export type MappingDecisionRow = typeof mappingDecisions.$inferSelect;
