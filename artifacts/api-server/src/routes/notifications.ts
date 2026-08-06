import { Router, type IRouter } from "express";
import { db, notifications } from "@workspace/db";
import { UpdateNotificationBody } from "@workspace/api-zod";
import type { AppNotification } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { ApiError, h, iso, isoOrNull } from "../lib/http";

const router: IRouter = Router();

function dto(row: typeof notifications.$inferSelect): AppNotification {
  return {
    id: row.id,
    kind: row.kind,
    title: row.title,
    body: row.body,
    status: row.status as AppNotification["status"],
    createdAt: iso(row.createdAt),
    route: row.route,
    entityType: row.entityType,
    entityId: row.entityId,
    slaDueAt: isoOrNull(row.slaDueAt),
  };
}

router.get("/notifications", h(async (req, res) => {
  const rows = await db
    .select()
    .from(notifications)
    .where(eq(notifications.persona, req.ctx.persona));
  rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
  res.json(rows.map(dto));
}));

router.patch("/notifications/:notificationId", h(async (req, res) => {
  const id = req.params.notificationId as string;
  const body = UpdateNotificationBody.parse(req.body);
  const [row] = await db.select().from(notifications).where(eq(notifications.id, id));
  if (!row) throw new ApiError(404, `Notification ${id} not found`);
  if (row.persona !== req.ctx.persona) {
    throw new ApiError(403, "This notification belongs to a different persona inbox");
  }
  await db.update(notifications).set({ status: body.status }).where(eq(notifications.id, id));
  const [updated] = await db.select().from(notifications).where(eq(notifications.id, id));
  res.json(dto(updated!));
}));

export default router;
