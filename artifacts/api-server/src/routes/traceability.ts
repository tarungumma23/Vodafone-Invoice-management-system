import { Router, type IRouter } from "express";
import { db, requirementTraces } from "@workspace/db";
import { AddTraceLinkBody } from "@workspace/api-zod";
import type { RequirementTrace, TraceabilityReport, TraceLink } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { ApiError, h, round2, str } from "../lib/http";
import { requireWrite } from "../middlewares/context";
import { writeAudit } from "../lib/audit";

const router: IRouter = Router();

type TraceRow = typeof requirementTraces.$inferSelect;

function coverageOf(links: TraceLink[]): RequirementTrace["coverage"] {
  const has = (t: string) => links.some((l) => l.objectType === t);
  return {
    screen: has("SCREEN"),
    api: has("API"),
    data: has("TABLE"),
    rule: has("RULE"),
    test: has("TEST"),
  };
}

function traceDto(row: TraceRow): RequirementTrace {
  const links = (row.links ?? []) as TraceLink[];
  return {
    masterId: row.masterId,
    originalId: row.originalId,
    title: row.title,
    description: row.description,
    kind: row.kind as RequirementTrace["kind"],
    priority: row.priority,
    status: row.status,
    owner: row.owner,
    links,
    coverage: coverageOf(links),
  };
}

router.get("/traceability", h(async (req, res) => {
  const priority = str(req.query.priority);
  const status = str(req.query.status);
  const kind = str(req.query.kind);
  const rows = await db.select().from(requirementTraces);
  const all = rows.map(traceDto).sort((a, b) => a.masterId.localeCompare(b.masterId));

  const kpis = {
    totalRequirements: all.length,
    mustCount: all.filter((r) => r.priority === "MUST").length,
    coveredPct: all.length
      ? round2((all.filter((r) => r.status === "COVERED").length / all.length) * 100)
      : 0,
    implementedPct: all.length
      ? round2((all.filter((r) => r.coverage.screen && r.coverage.api).length / all.length) * 100)
      : 0,
    testedPct: all.length ? round2((all.filter((r) => r.coverage.test).length / all.length) * 100) : 0,
    gaps: all.filter((r) => r.status === "GAP").length,
  };

  const body: TraceabilityReport = {
    kpis,
    requirements: all.filter(
      (r) =>
        (!priority || r.priority === priority) &&
        (!status || r.status === status) &&
        (!kind || r.kind === kind),
    ),
  };
  res.json(body);
}));

router.post("/requirements/traces", h(async (req, res) => {
  requireWrite(req);
  const body = AddTraceLinkBody.parse(req.body);
  const [row] = await db
    .select()
    .from(requirementTraces)
    .where(eq(requirementTraces.masterId, body.masterId));
  if (!row) throw new ApiError(404, `Requirement ${body.masterId} not found`);
  const links = [
    ...((row.links ?? []) as TraceLink[]),
    {
      objectType: body.objectType,
      objectId: body.objectId,
      label: body.label ?? null,
      status: body.status ?? null,
      evidence: body.evidence ?? null,
    },
  ];
  await db.update(requirementTraces).set({ links }).where(eq(requirementTraces.masterId, body.masterId));
  await writeAudit(req, {
    action: "TRACE_LINK_ADDED",
    entityType: "REQUIREMENT",
    entityId: body.masterId,
    after: { objectType: body.objectType, objectId: body.objectId },
  });
  const [saved] = await db
    .select()
    .from(requirementTraces)
    .where(eq(requirementTraces.masterId, body.masterId));
  res.status(201).json(traceDto(saved!));
}));

export default router;
