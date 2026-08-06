import { Router, type IRouter } from "express";
import { db, sourceDocuments, extractionFields, invoices } from "@workspace/db";
import { ValidateOcrBody } from "@workspace/api-zod";
import type { ExtractionWorkspace, ChecklistItem } from "@workspace/api-zod";
import { eq } from "drizzle-orm";
import { ApiError, h, NOW } from "../lib/http";
import { requireWrite, requireRoutePermission, assertMarketVisible } from "../middlewares/context";
import { docDto, fieldDto } from "../lib/mappers";
import { writeAudit, writeTimeline } from "../lib/audit";
import { createInvoiceFromDocument, completeBatchIfDone } from "../lib/simulation";

const router: IRouter = Router();

const GROUP_ORDER = ["HEADER", "SUPPLIER", "PERIOD", "AMOUNTS", "CONSUMPTION", "LINE_ITEM"];

async function workspaceFor(documentId: string): Promise<ExtractionWorkspace> {
  const [doc] = await db.select().from(sourceDocuments).where(eq(sourceDocuments.id, documentId));
  if (!doc) throw new ApiError(404, `Document ${documentId} not found`);
  const fields = await db
    .select()
    .from(extractionFields)
    .where(eq(extractionFields.documentId, documentId));
  fields.sort(
    (a, b) =>
      GROUP_ORDER.indexOf(a.fieldGroup) - GROUP_ORDER.indexOf(b.fieldGroup) ||
      a.label.localeCompare(b.label),
  );
  const effective = (f: (typeof fields)[number]) =>
    f.status === "CORRECTED" || f.status === "CONFIRMED" || f.confidence >= 0.9;
  return {
    document: docDto(doc),
    invoiceKey: doc.invoiceKey,
    fields: fields.map(fieldDto),
    summary: {
      total: fields.length,
      highConfidence: fields.filter((f) => f.confidence >= 0.9).length,
      lowConfidence: fields.filter((f) => f.confidence < 0.9).length,
      corrected: fields.filter((f) => f.status === "CORRECTED").length,
      unreadable: fields.filter((f) => f.status === "UNREADABLE").length,
    },
    discrepancies: (doc.discrepancies ?? []) as ExtractionWorkspace["discrepancies"],
    checklist: ((doc.checklist ?? []) as ChecklistItem[]).map((item) => ({
      ...item,
      // Field-driven checklist items resolve as the operator works.
      done:
        item.done ||
        (/field|confidence|correct/i.test(item.item) && fields.every(effective)),
    })),
  };
}

router.get("/documents/:documentId/extraction", h(async (req, res) => {
  const ws = await workspaceFor(req.params.documentId as string);
  assertMarketVisible(req, ws.document.market);
  res.json(ws);
}));

router.post("/ocr/validate", h(async (req, res) => {
  requireWrite(req);
  requireRoutePermission(req, "/validation");
  const body = ValidateOcrBody.parse(req.body);
  const [doc] = await db.select().from(sourceDocuments).where(eq(sourceDocuments.id, body.documentId));
  if (!doc) throw new ApiError(404, `Document ${body.documentId} not found`);
  assertMarketVisible(req, doc.market);
  if (doc.extractionStatus === "VALIDATED") {
    throw new ApiError(422, "Document is already validated");
  }

  const fields = await db
    .select()
    .from(extractionFields)
    .where(eq(extractionFields.documentId, body.documentId));

  for (const edit of body.fields) {
    const field = fields.find((f) => f.id === edit.fieldId);
    if (!field) throw new ApiError(400, `Field ${edit.fieldId} does not belong to this document`);
    const status =
      edit.status ?? (edit.correctedValue != null && edit.correctedValue !== field.extractedValue ? "CORRECTED" : field.status);
    await db
      .update(extractionFields)
      .set({ correctedValue: edit.correctedValue ?? field.correctedValue, status })
      .where(eq(extractionFields.id, edit.fieldId));
  }

  let refreshed = await db
    .select()
    .from(extractionFields)
    .where(eq(extractionFields.documentId, body.documentId));

  let extractionStatus = doc.extractionStatus;
  if (body.action === "ACCEPT_HIGH_CONFIDENCE") {
    for (const f of refreshed) {
      if (f.confidence >= 0.9 && f.status === "EXTRACTED") {
        await db.update(extractionFields).set({ status: "CONFIRMED" }).where(eq(extractionFields.id, f.id));
      }
    }
    refreshed = await db
      .select()
      .from(extractionFields)
      .where(eq(extractionFields.documentId, body.documentId));
  } else if (body.action === "HOLD") {
    extractionStatus = "HELD";
  } else if (body.action === "SUBMIT") {
    const unresolved = refreshed.filter(
      (f) => f.confidence < 0.9 && !["CORRECTED", "CONFIRMED"].includes(f.status),
    );
    if (unresolved.length > 0) {
      throw new ApiError(
        422,
        "Low-confidence fields must be corrected or confirmed before submission",
        `${unresolved.length} field(s) still open: ${unresolved.slice(0, 3).map((f) => f.label).join(", ")}${unresolved.length > 3 ? "…" : ""}`,
      );
    }
    extractionStatus = "VALIDATED";
  }

  const lowConfidenceFields = refreshed.filter(
    (f) => f.confidence < 0.9 && !["CORRECTED", "CONFIRMED"].includes(f.status),
  ).length;
  await db
    .update(sourceDocuments)
    .set({
      extractionStatus,
      lowConfidenceFields,
      status: extractionStatus === "VALIDATED" ? "PROCESSED" : doc.status,
    })
    .where(eq(sourceDocuments.id, doc.id));

  if (extractionStatus === "VALIDATED") {
    if (doc.invoiceKey) {
      const [inv] = await db.select().from(invoices).where(eq(invoices.invoiceKey, doc.invoiceKey));
      if (inv && inv.status === "IN_VALIDATION") {
        await db.update(invoices).set({ status: "VALIDATED" }).where(eq(invoices.invoiceKey, inv.invoiceKey));
      }
      await completeBatchIfDone(req, doc.uploadId, doc.invoiceKey);
    } else {
      // A trusted submission with no linked invoice creates one — this is the
      // manual-entry path: upload → OCR extraction → validation → invoice.
      const invoiceKey = await createInvoiceFromDocument(req, doc);
      await completeBatchIfDone(req, doc.uploadId, invoiceKey);
    }
  }

  await writeAudit(req, {
    action: `OCR_${body.action}`,
    entityType: "DOCUMENT",
    entityId: doc.id,
    market: doc.market,
    before: { extractionStatus: doc.extractionStatus, lowConfidenceFields: doc.lowConfidenceFields },
    after: { extractionStatus, lowConfidenceFields, editedFields: body.fields.length },
  });
  await writeTimeline(req, {
    entityType: "DOCUMENT",
    entityId: doc.id,
    kind: body.action === "SUBMIT" ? "VALIDATED" : "UPDATED",
    title:
      body.action === "SUBMIT"
        ? "Extraction validated and released"
        : body.action === "HOLD"
          ? "Document placed on hold"
          : `Extraction ${body.action === "ACCEPT_HIGH_CONFIDENCE" ? "high-confidence fields accepted" : "corrections saved"}`,
    detail: `${body.fields.length} field(s) touched (${NOW().toISOString()})`,
  });

  res.json(await workspaceFor(doc.id));
}));

export default router;
