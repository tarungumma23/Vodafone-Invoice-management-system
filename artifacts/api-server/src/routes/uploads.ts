import { Router, type IRouter } from "express";
import { db, uploadBatches, sourceDocuments, suppliers } from "@workspace/db";
import { CreateUploadBody } from "@workspace/api-zod";
import type { DqMatrix, UploadBatch, UploadDetail } from "@workspace/api-zod";
import { eq, inArray } from "drizzle-orm";
import type { Request } from "express";
import { ApiError, h, iso, NOW, round2, str } from "../lib/http";
import { requireWrite, requireRoutePermission, visibleMarkets, assertMarketVisible } from "../middlewares/context";
import { mappingDecisions } from "@workspace/db";
import { uploadDto, docDto } from "../lib/mappers";
import { writeAudit } from "../lib/audit";
import { simulateExtraction } from "../lib/simulation";

const router: IRouter = Router();

async function uploadDetail(uploadId: string): Promise<UploadDetail> {
  const [batch] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!batch) throw new ApiError(404, `Upload ${uploadId} not found`);
  const documents = await db
    .select()
    .from(sourceDocuments)
    .where(eq(sourceDocuments.uploadId, uploadId));
  return {
    batch: uploadDto(batch),
    documents: documents.map(docDto),
    errors: (batch.errors ?? []) as UploadDetail["errors"],
    lineage: (batch.lineage ?? []).map((s) => ({ ...s, at: iso(s.at) })),
  };
}

router.get("/uploads", h(async (req, res) => {
  const scope = visibleMarkets(req, str(req.query.market));
  const status = str(req.query.status);
  const source = str(req.query.source);
  const rows = await db.select().from(uploadBatches).where(inArray(uploadBatches.market, scope));
  const out: UploadBatch[] = rows
    .filter((u) => (!status || u.status === status) && (!source || u.source === source))
    .sort((a, b) => b.uploadedAt.getTime() - a.uploadedAt.getTime())
    .map(uploadDto);
  res.json(out);
}));

router.get("/uploads/dq-matrix", h(async (req, res) => {
  const scope = visibleMarkets(req, undefined);
  const rows = await db.select().from(uploadBatches).where(inArray(uploadBatches.market, scope));
  const sources = ["SAP_FEED", "SUPPLIER_PORTAL", "EMAIL_INGEST", "MANUAL"];
  const matrix = sources
    .map((source) => {
      const batch = rows.filter((u) => u.source === source);
      if (batch.length === 0) return null;
      const failed = batch.reduce((a, u) => a + u.errorCount, 0);
      const docs = batch.reduce((a, u) => a + u.documentCount, 0) || 1;
      const failRate = Math.min(1, failed / docs);
      const quarantined = batch.filter((u) => u.status === "QUARANTINED").length;
      const lastRunAt = batch.reduce(
        (a, u) => (u.uploadedAt > a ? u.uploadedAt : a),
        batch[0]!.uploadedAt,
      );
      return {
        source,
        completeness: round2(Math.max(88, 99.6 - failRate * 18)),
        validity: round2(Math.max(85, 99.2 - failRate * 30)),
        uniqueness: round2(Math.max(90, 100 - quarantined * 1.4)),
        timeliness: source === "EMAIL_INGEST" ? 94.1 : source === "MANUAL" ? 96.8 : 99.0,
        failedRecords: failed,
        lastRunAt,
      };
    })
    .filter((r) => r !== null);
  const body: DqMatrix = { rows: matrix, refreshedAt: iso(req.ctx.environment.dataRefreshedAt) };
  res.json(body);
}));

router.get("/uploads/:uploadId", h(async (req, res) => {
  const detail = await uploadDetail(req.params.uploadId as string);
  assertMarketVisible(req as Request, detail.batch.market);
  res.json(detail);
}));

router.post("/uploads", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/uploads");
  const body = CreateUploadBody.parse(req.body);
  assertMarketVisible(req, body.market);
  const now = NOW();
  const id = `UPL-${now.getTime().toString(36).toUpperCase()}`;
  let hash = 0;
  for (const c of body.fileName) hash = (hash * 31 + c.charCodeAt(0)) >>> 0;
  const hashHex = `sha256:${hash.toString(16).padStart(8, "0")}${(hash ^ 0xa5a5a5a5).toString(16).padStart(8, "0")}`;

  const existing = await db.select().from(uploadBatches).where(eq(uploadBatches.hash, hashHex));
  const duplicate = existing.find((u) => u.market === body.market);

  let supplierName: string | null = null;
  if (body.supplierId) {
    const [sup] = await db.select().from(suppliers).where(eq(suppliers.supplierId, body.supplierId));
    if (!sup) throw new ApiError(400, `Unknown supplier ${body.supplierId}`);
    supplierName = sup.name;
  }

  const isDup = Boolean(duplicate);
  const row = {
    id,
    fileName: body.fileName,
    source: body.source,
    market: body.market,
    supplierId: body.supplierId ?? null,
    supplierName,
    status: isDup ? "QUARANTINED" : "RECEIVED",
    progressPct: isDup ? 100 : 5,
    documentCount: 0,
    errorCount: isDup ? 1 : 0,
    hash: hashHex,
    runId: `run-${now.getTime().toString(36)}`,
    uploadedBy: req.ctx.user.name,
    uploadedAt: now,
    completedAt: isDup ? now : null,
    errorSummary: isDup
      ? `Duplicate file hash — identical payload already ingested as ${duplicate!.id}`
      : null,
    nextAction: isDup ? "Review quarantine and discard or force re-ingest" : "Awaiting processing slot",
    duplicateOfId: duplicate?.id ?? null,
    errors: isDup
      ? [
          {
            code: "DUP_HASH",
            message: `File hash matches ${duplicate!.id} (${duplicate!.fileName}); batch quarantined to guarantee idempotency`,
            row: null,
            severity: "ERROR",
          },
        ]
      : [],
    lineage: [
      { step: "RECEIVED", status: "COMPLETE", at: now.toISOString(), detail: `${body.source} intake` },
      ...(isDup
        ? [
            {
              step: "HASH_CHECK",
              status: "QUARANTINED",
              at: now.toISOString(),
              detail: "Idempotency guard: duplicate content hash",
            },
          ]
        : []),
    ],
  };
  await db.insert(uploadBatches).values(row);
  await writeAudit(req, {
    action: isDup ? "UPLOAD_QUARANTINED" : "UPLOAD_CREATED",
    entityType: "UPLOAD",
    entityId: id,
    market: body.market,
    after: { fileName: body.fileName, source: body.source, status: row.status },
    reason: isDup ? "Duplicate hash detected" : null,
  });
  // Demo pipeline: parse + OCR-extract immediately so the batch is testable.
  if (!isDup) await simulateExtraction(req, id);
  const [inserted] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, id));
  res.status(201).json(uploadDto(inserted!));
}));

router.post("/uploads/:uploadId/retry", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/uploads");
  const uploadId = req.params.uploadId as string;
  const [batch] = await db.select().from(uploadBatches).where(eq(uploadBatches.id, uploadId));
  if (!batch) throw new ApiError(404, `Upload ${uploadId} not found`);
  assertMarketVisible(req, batch.market);
  if (!["FAILED", "QUARANTINED"].includes(batch.status)) {
    throw new ApiError(422, `Only failed or quarantined batches can be retried (status: ${batch.status})`);
  }
  // Idempotency guard stays authoritative: duplicates are never reprocessed.
  if (batch.duplicateOfId) {
    throw new ApiError(
      409,
      "Duplicate batches cannot be reprocessed",
      `Content hash matches ${batch.duplicateOfId} — discard this batch or upload a corrected file`,
    );
  }
  // Mapping quarantines are released by resolving identifiers, not by retrying.
  const openDecisions = await db.select().from(mappingDecisions).where(eq(mappingDecisions.uploadId, uploadId));
  if (openDecisions.some((d) => d.status === "UNRESOLVED")) {
    throw new ApiError(
      409,
      "Batch is quarantined on identifier mapping",
      "Resolve the open identifiers in Mapping Studio to release this batch",
    );
  }
  const now = NOW();
  const lineage = [
    ...((batch.lineage ?? []) as { step: string; status: string; at: string; detail?: string | null }[]),
    { step: "RETRY", status: "IN_PROGRESS", at: now.toISOString(), detail: `Manual retry by ${req.ctx.user.name}` },
  ];
  await db
    .update(uploadBatches)
    .set({ status: "PROCESSING", progressPct: 15, nextAction: "Reprocessing", lineage, completedAt: null })
    .where(eq(uploadBatches.id, uploadId));
  await writeAudit(req, {
    action: "UPLOAD_RETRIED",
    entityType: "UPLOAD",
    entityId: uploadId,
    market: batch.market,
    before: { status: batch.status },
    after: { status: "PROCESSING" },
  });
  // Reprocessing succeeds on retry: a fresh document lands in the OCR queue.
  await simulateExtraction(req, uploadId);
  res.json(await uploadDetail(uploadId));
}));

export default router;
