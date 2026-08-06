import { Router, type IRouter } from "express";
import { db, appSessionState, appUsers, markets } from "@workspace/db";
import { personaMetas, userForPersona, environmentMeta } from "@workspace/db/app-config";
import { SetPersonaBody } from "@workspace/api-zod";
import type { Market, SessionInfo } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, iso } from "../lib/http";
import { writeAudit } from "../lib/audit";

const router: IRouter = Router();

function sessionInfo(req: Request): SessionInfo {
  const ctx = req.ctx;
  return {
    user: ctx.user,
    persona: ctx.persona as SessionInfo["persona"],
    personaLabel: ctx.personaLabel,
    defaultRoute: ctx.defaultRoute,
    scopes: { markets: ctx.markets, readOnly: ctx.readOnly, permissions: ctx.permissions },
    availablePersonas: personaMetas.map((p) => ({
      persona: p.persona as SessionInfo["persona"],
      label: p.label,
      description: p.description,
      defaultRoute: p.defaultRoute,
      scopeNote: p.scopeNote,
    })),
    environment: { ...environmentMeta, dataRefreshedAt: iso(environmentMeta.dataRefreshedAt) },
  };
}

router.get("/session", h(async (req, res) => {
  res.json(sessionInfo(req));
}));

router.post("/session/persona", h(async (req, res) => {
  const body = SetPersonaBody.parse(req.body);
  const meta = personaMetas.find((p) => p.persona === body.persona);
  if (!meta) throw new ApiError(400, `Unknown persona ${body.persona}`);
  const seedUser = userForPersona(body.persona);
  const [user] = await db.select().from(appUsers).where(eq(appUsers.id, seedUser.id));
  if (!user || !user.active) {
    throw new ApiError(403, "No active user is provisioned for this persona");
  }
  const [state] = await db.select().from(appSessionState).limit(1);
  if (!state) throw new ApiError(500, "Session state is not seeded");
  await db
    .update(appSessionState)
    .set({ persona: body.persona, userId: user.id, updatedAt: new Date() })
    .where(eq(appSessionState.id, state.id));
  await db.update(appUsers).set({ lastActiveAt: new Date() }).where(eq(appUsers.id, user.id));
  await writeAudit(req, {
    action: "PERSONA_SWITCH",
    entityType: "SESSION",
    entityId: state.id,
    before: { persona: state.persona },
    after: { persona: body.persona },
  });
  req.ctx = {
    ...req.ctx,
    persona: body.persona,
    personaLabel: meta.label,
    defaultRoute: meta.defaultRoute,
    scopeNote: meta.scopeNote,
    user: { id: user.id, name: user.name, email: user.email, initials: user.initials },
    markets: meta.markets,
    readOnly: meta.readOnly,
    permissions: meta.permissions,
  };
  res.json(sessionInfo(req));
}));

router.get("/markets", h(async (_req, res) => {
  const rows = await db.select().from(markets);
  const out: Market[] = rows.map((m) => ({
    code: m.code,
    name: m.name,
    currency: m.currency,
    active: m.active,
  }));
  res.json(out);
}));

export default router;
