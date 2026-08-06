import { Router, type IRouter } from "express";
import {
  db,
  appUsers,
  appSessionState,
  markets as marketsTable,
  suppliers,
  sites,
  tariffs,
  rules,
  integrations,
  auditEvents,
  requirementTraces,
} from "@workspace/db";
import { UpdateAdminUserBody } from "@workspace/api-zod";
import type { AdminOverview, AdminUser, AuditPage } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, intParam, iso, isoOrNull, str } from "../lib/http";
import { requireWrite } from "../middlewares/context";
import { auditDto } from "../lib/mappers";
import { writeAudit } from "../lib/audit";

const router: IRouter = Router();

function requireRoute(req: Request, route: string): void {
  if (!req.ctx.permissions.includes(`route:${route}`)) {
    throw new ApiError(403, "Your persona does not have access to this area", `Requires ${route}`);
  }
}

function adminUserDto(u: typeof appUsers.$inferSelect): AdminUser {
  return {
    id: u.id,
    name: u.name,
    email: u.email,
    personaRoles: u.personaRoles ?? [],
    markets: u.markets ?? [],
    active: u.active,
    lastActiveAt: isoOrNull(u.lastActiveAt),
  };
}

router.get("/admin/overview", h(async (req, res) => {
  requireRoute(req, "/admin");
  const [users, marketRows, supplierRows, siteRows, tariffRows, ruleRows, integrationRows, traceRows] =
    await Promise.all([
      db.select().from(appUsers),
      db.select().from(marketsTable),
      db.select().from(suppliers),
      db.select().from(sites),
      db.select().from(tariffs),
      db.select().from(rules),
      db.select().from(integrations),
      db.select().from(requirementTraces),
    ]);
  const refreshedAt = iso(req.ctx.environment.dataRefreshedAt);
  const emailIngest = integrationRows.find((i) => i.kind === "EMAIL" || /email/i.test(i.name));
  const body: AdminOverview = {
    users: users.sort((a, b) => a.name.localeCompare(b.name)).map(adminUserDto),
    markets: marketRows.map((m) => ({ code: m.code, name: m.name, currency: m.currency, active: m.active })),
    suppliers: supplierRows
      .sort((a, b) => a.name.localeCompare(b.name))
      .map((s) => ({ supplierId: s.supplierId, name: s.name })),
    integrations: integrationRows.map((i) => ({
      id: i.id,
      name: i.name,
      kind: i.kind,
      status: i.status,
      lastRunAt: isoOrNull(i.lastRunAt),
      lastError: i.lastError,
    })),
    referenceData: [
      { name: "VEB site registry", count: siteRows.length, updatedAt: refreshedAt },
      { name: "Suppliers", count: supplierRows.length, updatedAt: refreshedAt },
      { name: "Tariff schedules", count: tariffRows.length, updatedAt: refreshedAt },
      { name: "Business rules", count: ruleRows.length, updatedAt: refreshedAt },
      { name: "Requirement traces", count: traceRows.length, updatedAt: refreshedAt },
    ],
    notificationSettings: [
      { event: "EXCEPTION_ASSIGNED", channel: "IN_APP", enabled: true },
      { event: "SLA_BREACH", channel: "EMAIL", enabled: true },
      { event: "DISPUTE_APPROVAL_REQUESTED", channel: "IN_APP", enabled: true },
      { event: "SUPPLIER_RESPONSE_RECEIVED", channel: "EMAIL", enabled: true },
      { event: "UPLOAD_FAILED", channel: "EMAIL", enabled: true },
      { event: "WEEKLY_DIGEST", channel: "EMAIL", enabled: false },
    ],
    systemHealth: [
      { component: "API gateway", status: "OK", latencyMs: 42, note: null },
      { component: "PostgreSQL", status: "OK", latencyMs: 6, note: null },
      { component: "OCR pipeline", status: "OK", latencyMs: 480, note: "Batch mode" },
      emailIngest && emailIngest.status !== "OK"
        ? {
            component: "Email ingest",
            status: emailIngest.status,
            latencyMs: null,
            note: emailIngest.lastError,
          }
        : { component: "Email ingest", status: "OK", latencyMs: 210, note: null },
    ],
  };
  res.json(body);
}));

router.patch("/admin/users/:userId", h(async (req, res) => {
  requireWrite(req);
  if (req.ctx.persona !== "ADMIN") {
    throw new ApiError(403, "Only the administrator can change user scopes");
  }
  const userId = req.params.userId as string;
  const body = UpdateAdminUserBody.parse(req.body);
  const [user] = await db.select().from(appUsers).where(eq(appUsers.id, userId));
  if (!user) throw new ApiError(404, `User ${userId} not found`);
  const [state] = await db.select().from(appSessionState).limit(1);
  if (body.active === false && state?.userId === userId) {
    throw new ApiError(422, "You cannot deactivate the account you are currently using");
  }
  const changes: Record<string, unknown> = {};
  if (body.personaRoles != null) changes.personaRoles = body.personaRoles;
  if (body.markets != null) changes.markets = body.markets;
  if (body.active != null) changes.active = body.active;
  if (Object.keys(changes).length === 0) {
    res.json(adminUserDto(user));
    return;
  }
  await db.update(appUsers).set(changes).where(eq(appUsers.id, userId));
  await writeAudit(req, {
    action: "USER_SCOPE_CHANGED",
    entityType: "USER",
    entityId: userId,
    before: { personaRoles: user.personaRoles, markets: user.markets, active: user.active },
    after: changes,
    reason: body.reason,
  });
  const [saved] = await db.select().from(appUsers).where(eq(appUsers.id, userId));
  res.json(adminUserDto(saved!));
}));

router.get("/audit", h(async (req, res) => {
  requireRoute(req, "/audit");
  const q = req.query;
  const search = str(q.search)?.toLowerCase();
  const entityType = str(q.entityType);
  const entityId = str(q.entityId);
  const actor = str(q.actor);
  const action = str(q.action);
  const page = intParam(q.page, 1);
  const pageSize = intParam(q.pageSize, 50, 1, 200);

  const rows = await db.select().from(auditEvents);
  const filtered = rows
    .filter(
      (a) =>
        (!entityType || a.entityType === entityType) &&
        (!entityId || a.entityId === entityId) &&
        (!actor || a.actor === actor) &&
        (!action || a.action === action) &&
        (!a.market || req.ctx.markets.includes(a.market)) &&
        (!search ||
          a.entityId.toLowerCase().includes(search) ||
          a.action.toLowerCase().includes(search) ||
          a.actor.toLowerCase().includes(search) ||
          (a.reason ?? "").toLowerCase().includes(search)),
    )
    .sort((a, b) => b.at.getTime() - a.at.getTime());

  const body: AuditPage = {
    items: filtered.slice((page - 1) * pageSize, page * pageSize).map(auditDto),
    total: filtered.length,
    page,
    pageSize,
  };
  res.json(body);
}));

export default router;
