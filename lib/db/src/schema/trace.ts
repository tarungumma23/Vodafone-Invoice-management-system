import { pgTable, text, jsonb } from "drizzle-orm/pg-core";
import type { TraceLinkJson } from "./json-types";

export const requirementTraces = pgTable("requirement_traces", {
  masterId: text("master_id").primaryKey(),
  originalId: text("original_id"),
  title: text("title").notNull(),
  description: text("description"),
  kind: text("kind").notNull(),
  priority: text("priority"),
  status: text("status").notNull(),
  owner: text("owner"),
  links: jsonb("links").$type<TraceLinkJson[]>().notNull(),
});

export type RequirementTraceRow = typeof requirementTraces.$inferSelect;
