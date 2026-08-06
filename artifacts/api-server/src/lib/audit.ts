import type { Request } from "express";
import { db, auditEvents, timelineEvents } from "@workspace/db";

let auditSeq = 0;
let timelineSeq = 0;

/** Append-only audit trail — every mutation records actor, before/after and reason. */
export async function writeAudit(
  req: Request,
  input: {
    action: string;
    entityType: string;
    entityId: string;
    market?: string | null;
    before?: unknown;
    after?: unknown;
    reason?: string | null;
  },
): Promise<void> {
  auditSeq += 1;
  await db.insert(auditEvents).values({
    id: `AUD-${Date.now().toString(36)}-${auditSeq}`,
    at: new Date(),
    actor: req.ctx.user.name,
    actorRole: req.ctx.personaLabel,
    action: input.action,
    entityType: input.entityType,
    entityId: input.entityId,
    market: input.market ?? null,
    before: input.before == null ? null : JSON.stringify(input.before),
    after: input.after == null ? null : JSON.stringify(input.after),
    reason: input.reason ?? null,
    correlationId: req.ctx.correlationId,
  });
}

export async function writeTimeline(
  req: Request,
  input: {
    entityType: string;
    entityId: string;
    kind: string;
    title: string;
    detail?: string | null;
  },
): Promise<void> {
  timelineSeq += 1;
  await db.insert(timelineEvents).values({
    id: `TL-${Date.now().toString(36)}-${timelineSeq}`,
    entityType: input.entityType,
    entityId: input.entityId,
    at: new Date(),
    actor: req.ctx.user.name,
    kind: input.kind,
    title: input.title,
    detail: input.detail ?? null,
  });
}
