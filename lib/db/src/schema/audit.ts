import { pgTable, text, timestamp } from "drizzle-orm/pg-core";

export const auditEvents = pgTable("audit_events", {
  id: text("id").primaryKey(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  actor: text("actor").notNull(),
  actorRole: text("actor_role"),
  action: text("action").notNull(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  market: text("market"),
  before: text("before"),
  after: text("after"),
  reason: text("reason"),
  correlationId: text("correlation_id").notNull(),
});

export const notifications = pgTable("notifications", {
  id: text("id").primaryKey(),
  persona: text("persona").notNull(),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  body: text("body").notNull(),
  status: text("status").notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull(),
  route: text("route"),
  entityType: text("entity_type"),
  entityId: text("entity_id"),
  slaDueAt: timestamp("sla_due_at", { withTimezone: true }),
});

export const timelineEvents = pgTable("timeline_events", {
  id: text("id").primaryKey(),
  entityType: text("entity_type").notNull(),
  entityId: text("entity_id").notNull(),
  at: timestamp("at", { withTimezone: true }).notNull(),
  actor: text("actor"),
  kind: text("kind").notNull(),
  title: text("title").notNull(),
  detail: text("detail"),
});

export type AuditEventRow = typeof auditEvents.$inferSelect;
export type NotificationRow = typeof notifications.$inferSelect;
export type TimelineEventRow = typeof timelineEvents.$inferSelect;
