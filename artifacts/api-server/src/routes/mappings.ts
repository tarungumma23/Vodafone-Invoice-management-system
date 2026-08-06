import { Router, type IRouter } from "express";
import {
  db,
  uploadBatches,
  mappingTemplates,
  mappingDecisions,
  mappingWorkspaces,
  suppliers,
  sites,
} from "@workspace/db";
import { SaveMappingTemplateBody, ResolveMappingDecisionBody } from "@workspace/api-zod";
import type { MappingWorkspace, MappingColumn, MappingTargetField } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { ApiError, h, NOW } from "../lib/http";
import { requireWrite, requireRoutePermission, assertMarketVisible } from "../middlewares/context";
import { uploadDto, templateDto, decisionDto } from "../lib/mappers";
import { writeAudit } from "../lib/audit";
import { releaseMappedBatchIfResolved } from "../lib/simulation";

const router: IRouter = Router();

async function workspaceFor(uploadId: string): Promise<MappingWorkspace> {
  const [ws] = await db.select().from(mappingWorkspaces).where(eq(mappingWorkspaces.uploadId, uploadId));
  if (!ws) throw new ApiError(404, `No mapping workspace exists for upload ${uploadId}`);
  const [upload] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!upload) throw new ApiError(404, `Upload ${uploadId} not found`);
  const templates = await db.select().from(mappingTemplates);
  const decisions = await db.select().from(mappingDecisions).where(eq(mappingDecisions.uploadId, uploadId));
  const template = templates.find((t) => t.id === ws.templateId);
  // Only offer templates from suppliers operating in the upload's market —
  // cross-market template names/suppliers must not leak into scoped personas.
  const supplierRows = await db.select().from(suppliers);
  const marketSuppliers = new Set(
    supplierRows.filter((s) => (s.markets ?? []).includes(upload.market)).map((s) => s.supplierId),
  );
  const availableTemplates = templates.filter(
    (t) => marketSuppliers.has(t.supplierId) || t.id === ws.templateId,
  );
  return {
    upload: uploadDto(upload),
    template: template ? templateDto(template) : undefined,
    availableTemplates: availableTemplates.map(templateDto),
    sourceColumns: (ws.sourceColumns ?? []) as MappingColumn[],
    targetFields: (ws.targetFields ?? []) as MappingTargetField[],
    coveragePct: ws.coveragePct,
    unresolvedIdentifiers: decisions.filter((d) => d.status === "UNRESOLVED").map(decisionDto),
    resolvedIdentifiers: decisions.filter((d) => d.status !== "UNRESOLVED").map(decisionDto),
    previewRows: (ws.previewRows ?? []) as MappingWorkspace["previewRows"],
  };
}

router.get("/uploads/:uploadId/mapping", h(async (req, res) => {
  const ws = await workspaceFor(req.params.uploadId as string);
  assertMarketVisible(req, ws.upload.market);
  res.json(ws);
}));

router.post("/mapping-templates", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/mappings");
  const body = SaveMappingTemplateBody.parse(req.body);
  const [ws] = await db
    .select()
    .from(mappingWorkspaces)
    .where(eq(mappingWorkspaces.uploadId, body.uploadId));
  if (!ws) throw new ApiError(404, `No mapping workspace exists for upload ${body.uploadId}`);
  const [upload] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, body.uploadId));
  if (!upload) throw new ApiError(404, `Upload ${body.uploadId} not found`);
  assertMarketVisible(req, upload.market);
  const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, body.supplierId));
  if (!sup) throw new ApiError(400, `Unknown supplier ${body.supplierId}`);

  const now = NOW();
  const existing = await db.select().from(mappingTemplates);
  const prior = existing.find((t) => t.supplierId === body.supplierId && t.name === body.name);
  const id = prior ? prior.id : `TPL-${now.getTime().toString(36).toUpperCase()}`;
  const version = prior ? prior.version + 1 : 1;
  const status = body.submitForApproval ? "IN_REVIEW" : "DRAFT";
  const row = {
    id,
    name: body.name,
    supplierId: body.supplierId,
    supplierName: sup.name,
    version,
    status,
    updatedBy: req.ctx.user.name,
    updatedAt: now,
    columns: body.columns,
  };
  if (prior) {
    await db.update(mappingTemplates).set(row).where(eq(mappingTemplates.id, id));
  } else {
    await db.insert(mappingTemplates).values(row);
  }

  // Applying the template updates workspace coverage.
  const targetFields = ((ws.targetFields ?? []) as MappingTargetField[]).map((f) => ({
    ...f,
    mapped: f.mapped || body.columns.some((c) => c.targetField === f.field),
  }));
  const sourceColumns = ((ws.sourceColumns ?? []) as MappingColumn[]).map((c) => {
    const match = body.columns.find((b) => b.sourceColumn === c.sourceColumn);
    return match ? { ...c, mappedTo: match.targetField, transform: match.transform ?? c.transform } : c;
  });
  const required = targetFields.filter((f) => f.required);
  const coveragePct = required.length
    ? Math.round((required.filter((f) => f.mapped).length / required.length) * 100)
    : 100;
  await db
    .update(mappingWorkspaces)
    .set({ templateId: id, targetFields, sourceColumns, coveragePct })
    .where(eq(mappingWorkspaces.uploadId, body.uploadId));

  await writeAudit(req, {
    action: prior ? "MAPPING_TEMPLATE_UPDATED" : "MAPPING_TEMPLATE_CREATED",
    entityType: "MAPPING_TEMPLATE",
    entityId: id,
    before: prior ? { version: prior.version, status: prior.status } : null,
    after: { version, status, columns: body.columns.length },
  });
  const [saved] = await db.select().from(mappingTemplates).where(eq(mappingTemplates.id, id));
  res.status(201).json(templateDto(saved!));
}));

router.post("/mapping-decisions", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/mappings");
  const body = ResolveMappingDecisionBody.parse(req.body);
  const [decision] = await db
    .select()
    .from(mappingDecisions)
    .where(eq(mappingDecisions.id, body.decisionId));
  if (!decision) throw new ApiError(404, `Mapping decision ${body.decisionId} not found`);
  const [decisionUpload] = await db
    .select()
    .from(uploadBatches)
    .where(eq(uploadBatches.id, decision.uploadId));
  if (!decisionUpload) throw new ApiError(404, `Upload ${decision.uploadId} not found`);
  assertMarketVisible(req, decisionUpload.market);
  if (decision.status !== "UNRESOLVED") {
    throw new ApiError(422, `Decision ${decision.id} is already ${decision.status.toLowerCase()}`);
  }
  const suggestions = (decision.suggestions ?? []) as {
    targetKey: string;
    targetLabel: string;
    confidence: number;
  }[];
  let targetLabel = suggestions.find((s) => s.targetKey === body.targetKey)?.targetLabel ?? null;
  if (!targetLabel) {
    const [site] = await db.select().from(sites).where(eq(sites.siteId, body.targetKey));
    targetLabel = site ? site.name : body.targetKey;
  }
  const now = NOW();
  await db
    .update(mappingDecisions)
    .set({
      status: "RESOLVED",
      targetKey: body.targetKey,
      targetLabel,
      reviewer: req.ctx.user.name,
      decidedAt: now,
    })
    .where(eq(mappingDecisions.id, decision.id));
  await writeAudit(req, {
    action: "MAPPING_DECISION_RESOLVED",
    entityType: "MAPPING_DECISION",
    entityId: decision.id,
    before: { sourceValue: decision.sourceValue, status: "UNRESOLVED" },
    after: { targetKey: body.targetKey, targetLabel },
  });
  // When the last identifier is resolved, the batch is released and its
  // preview rows are ingested as real invoices.
  await releaseMappedBatchIfResolved(req, decision.uploadId);
  const [updated] = await db.select().from(mappingDecisions).where(eq(mappingDecisions.id, decision.id));
  res.json(decisionDto(updated!));
}));

export default router;
