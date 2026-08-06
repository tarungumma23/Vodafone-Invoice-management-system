import type { NextFunction, Request, Response } from "express";
import { db, appSessionState, appUsers } from "@workspace/db";
import { personaMetas, environmentMeta } from "@workspace/db/app-config";
import { eq } from "drizzle-orm";
import { ApiError, correlationId, h } from "../lib/http";

export interface RequestContext {
  persona: string;
  personaLabel: string;
  defaultRoute: string;
  scopeNote: string;
  user: { id: string; name: string; email: string; initials: string };
  markets: string[];
  readOnly: boolean;
  permissions: string[];
  correlationId: string;
  environment: typeof environmentMeta;
}

declare global {
  namespace Express {
    interface Request {
      ctx: RequestContext;
    }
  }
}

/** Loads the active demo persona (single-session model, spec section 3.2). */
export const sessionContext = h(async (req: Request, _res: Response, next: NextFunction) => {
  const [state] = await db.select().from(appSessionState).limit(1);
  if (!state) throw new ApiError(500, "Session state is not seeded");
  const meta = personaMetas.find((p) => p.persona === state.persona);
  if (!meta) throw new ApiError(500, `Unknown persona ${state.persona}`);
  const [user] = await db.select().from(appUsers).where(eq(appUsers.id, state.userId));
  if (!user) throw new ApiError(500, `Session user ${state.userId} not found`);
  req.ctx = {
    persona: state.persona,
    personaLabel: meta.label,
    defaultRoute: meta.defaultRoute,
    scopeNote: meta.scopeNote,
    user: { id: user.id, name: user.name, email: user.email, initials: user.initials },
    markets: meta.markets,
    readOnly: meta.readOnly,
    permissions: meta.permissions,
    correlationId: correlationId(),
    environment: environmentMeta,
  };
  next();
});

/** Rejects mutations for read-only personas (EXECUTIVE, AUDITOR). */
export function requireWrite(req: Request): void {
  if (req.ctx.readOnly) {
    throw new ApiError(
      403,
      "Your current persona is read-only",
      `${req.ctx.personaLabel} may view but not modify records`,
    );
  }
}

/** Server-side mirror of the nav gating: persona must hold the route permission. */
export function requireRoutePermission(req: Request, route: string): void {
  if (!req.ctx.permissions.includes(`route:${route}`)) {
    throw new ApiError(
      403,
      "Your persona does not have access to this area",
      `${req.ctx.personaLabel} lacks ${route} access — switch persona to continue`,
    );
  }
}

/** Restricts an entity's market to the persona scope. */
export function assertMarketVisible(req: Request, market: string | null | undefined): void {
  if (market && !req.ctx.markets.includes(market)) {
    throw new ApiError(403, "Out of market scope", `Persona scope: ${req.ctx.markets.join(", ")}`);
  }
}

/** Market filter helper — returns the markets visible to this persona. */
export function visibleMarkets(req: Request, requested?: string): string[] {
  if (requested) {
    if (!req.ctx.markets.includes(requested)) {
      throw new ApiError(403, "Out of market scope", `Persona scope: ${req.ctx.markets.join(", ")}`);
    }
    return [requested];
  }
  return req.ctx.markets;
}
