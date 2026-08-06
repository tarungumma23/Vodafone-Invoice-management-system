import {
  pgTable,
  text,
  boolean,
  integer,
  doublePrecision,
  timestamp,
} from "drizzle-orm/pg-core";

export const markets = pgTable("markets", {
  code: text("code").primaryKey(),
  name: text("name").notNull(),
  currency: text("currency").notNull(),
  active: boolean("active").notNull().default(true),
});

export const appUsers = pgTable("app_users", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull(),
  initials: text("initials").notNull(),
  personaRoles: text("persona_roles").array().notNull(),
  markets: text("markets").array().notNull(),
  active: boolean("active").notNull().default(true),
  lastActiveAt: timestamp("last_active_at", { withTimezone: true }),
});

/** Single-row table holding the active demo persona (survives restarts). */
export const appSessionState = pgTable("app_session_state", {
  id: text("id").primaryKey(),
  persona: text("persona").notNull(),
  userId: text("user_id").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true })
    .notNull()
    .defaultNow(),
});

export const integrations = pgTable("integrations", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  kind: text("kind").notNull(),
  status: text("status").notNull(),
  lastRunAt: timestamp("last_run_at", { withTimezone: true }),
  lastError: text("last_error"),
});

export const referenceDataSets = pgTable("reference_data_sets", {
  name: text("name").primaryKey(),
  count: integer("count").notNull(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull(),
});

export const notificationSettings = pgTable("notification_settings", {
  event: text("event").primaryKey(),
  channel: text("channel").notNull(),
  enabled: boolean("enabled").notNull(),
});

export const systemHealthItems = pgTable("system_health_items", {
  component: text("component").primaryKey(),
  status: text("status").notNull(),
  latencyMs: doublePrecision("latency_ms"),
  note: text("note"),
});

export type Market = typeof markets.$inferSelect;
export type AppUser = typeof appUsers.$inferSelect;
