import type { NextFunction, Request, Response } from "express";
import { ZodError } from "zod";
import { ApiError } from "../lib/http";
import { logger } from "../lib/logger";

export function notFoundHandler(_req: Request, res: Response): void {
  res.status(404).json({ error: "Not found", correlationId: null, reason: null });
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction,
): void {
  const cid = req.ctx?.correlationId ?? null;
  if (err instanceof ApiError) {
    res.status(err.status).json({ error: err.message, correlationId: cid, reason: err.reason ?? null });
    return;
  }
  if (err instanceof ZodError) {
    const first = err.issues[0];
    res.status(400).json({
      error: "Invalid request",
      correlationId: cid,
      reason: first ? `${first.path.join(".")}: ${first.message}` : "Validation failed",
    });
    return;
  }
  logger.error({ err, correlationId: cid }, "Unhandled error");
  res.status(500).json({ error: "Internal server error", correlationId: cid, reason: null });
}
