/** Row → API DTO mappers. Derived fields (age, SLA state) are computed at read time. */
import type {
  AuditEvent,
  CaseComment,
  Dispute,
  ExceptionItem,
  ExtractionField,
  InvoiceSummary,
  MappingDecision,
  MappingTemplate,
  Recovery,
  RuleDefinition,
  SourceDocument,
  TimelineEvent,
  UploadBatch,
} from "@workspace/api-zod";
import type {
  exceptions,
  invoices,
  uploadBatches,
  sourceDocuments,
  extractionFields,
  disputes,
  recoveries,
  caseComments,
  timelineEvents,
  auditEvents,
  mappingTemplates,
  mappingDecisions,
  rules,
} from "@workspace/db";
import { ageDaysFrom, slaStatusFor, OPEN_EXCEPTION_STATUSES } from "@workspace/workflow";
import { iso, isoOrNull, round2, toEur } from "./http";

type ExceptionRow = typeof exceptions.$inferSelect;
type InvoiceRow = typeof invoices.$inferSelect;
type UploadRow = typeof uploadBatches.$inferSelect;
type DocRow = typeof sourceDocuments.$inferSelect;
type FieldRow = typeof extractionFields.$inferSelect;
type DisputeRow = typeof disputes.$inferSelect;
type RecoveryRow = typeof recoveries.$inferSelect;
type CommentRow = typeof caseComments.$inferSelect;
type TimelineRow = typeof timelineEvents.$inferSelect;
type AuditRow = typeof auditEvents.$inferSelect;
type TemplateRow = typeof mappingTemplates.$inferSelect;
type DecisionRow = typeof mappingDecisions.$inferSelect;
type RuleRow = typeof rules.$inferSelect;

export function expItem(row: ExceptionRow, now: Date): ExceptionItem {
  return {
    id: row.id,
    title: row.title,
    ruleId: row.ruleId,
    ruleName: row.ruleName,
    ruleVersion: row.ruleVersion,
    entityType: row.entityType,
    entityId: row.entityId,
    invoiceKey: row.invoiceKey,
    invoiceNumber: row.invoiceNumber,
    siteId: row.siteId,
    siteName: row.siteName,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    market: row.market,
    severity: row.severity as ExceptionItem["severity"],
    status: row.status as ExceptionItem["status"],
    owner: row.owner,
    assignee: row.assignee,
    slaDueAt: isoOrNull(row.slaDueAt),
    slaStatus: slaStatusFor(row.status, row.slaDueAt, now),
    ageDays: ageDaysFrom(row.createdAt, now),
    deltaAmount: row.deltaAmount,
    currency: row.currency,
    evidenceComplete: row.evidenceComplete,
    createdAt: iso(row.createdAt),
    tags: row.tags ?? [],
  };
}

export interface ExcStats {
  count: number;
  openValue: number;
}

/** Per-invoice exception rollup (count + open EUR-equivalent value in invoice currency). */
export function excStatsByInvoice(rows: ExceptionRow[]): Map<string, ExcStats> {
  const map = new Map<string, ExcStats>();
  for (const e of rows) {
    if (!e.invoiceKey) continue;
    const entry = map.get(e.invoiceKey) ?? { count: 0, openValue: 0 };
    entry.count += 1;
    if (OPEN_EXCEPTION_STATUSES.has(e.status)) {
      entry.openValue = round2(entry.openValue + Math.abs(e.deltaAmount ?? 0));
    }
    map.set(e.invoiceKey, entry);
  }
  return map;
}

export function invSummary(row: InvoiceRow, stats?: ExcStats): InvoiceSummary {
  return {
    invoiceKey: row.invoiceKey,
    invoiceNumber: row.invoiceNumber,
    market: row.market,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    siteCount: row.siteCount,
    periodStart: iso(row.periodStart),
    periodEnd: iso(row.periodEnd),
    issueDate: iso(row.issueDate),
    currency: row.currency,
    netTotal: row.netTotal,
    taxTotal: row.taxTotal,
    grossTotal: row.grossTotal,
    status: row.status as InvoiceSummary["status"],
    source: row.source as InvoiceSummary["source"],
    invoiceType: row.invoiceType as InvoiceSummary["invoiceType"],
    exceptionCount: stats?.count ?? 0,
    openExceptionValue: stats ? round2(stats.openValue) : null,
    dqScore: row.dqScore,
  };
}

export function uploadDto(row: UploadRow): UploadBatch {
  return {
    id: row.id,
    fileName: row.fileName,
    source: row.source as UploadBatch["source"],
    market: row.market,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    status: row.status as UploadBatch["status"],
    progressPct: row.progressPct,
    documentCount: row.documentCount,
    errorCount: row.errorCount,
    hash: row.hash,
    runId: row.runId,
    uploadedBy: row.uploadedBy,
    uploadedAt: iso(row.uploadedAt),
    completedAt: isoOrNull(row.completedAt),
    errorSummary: row.errorSummary,
    nextAction: row.nextAction,
  };
}

export function docDto(row: DocRow): SourceDocument {
  return {
    id: row.id,
    uploadId: row.uploadId,
    invoiceKey: row.invoiceKey,
    fileName: row.fileName,
    uri: row.uri,
    mime: row.mime,
    pages: row.pages,
    hash: row.hash,
    status: row.status,
    supplierName: row.supplierName,
    market: row.market,
    receivedAt: iso(row.receivedAt),
    extractionStatus: row.extractionStatus as SourceDocument["extractionStatus"],
    lowConfidenceFields: row.lowConfidenceFields,
  };
}

export function fieldDto(row: FieldRow): ExtractionField {
  return {
    id: row.id,
    documentId: row.documentId,
    fieldName: row.fieldName,
    label: row.label,
    extractedValue: row.extractedValue,
    correctedValue: row.correctedValue,
    confidence: row.confidence,
    page: row.page,
    bbox: row.bbox ?? undefined,
    status: row.status as ExtractionField["status"],
    group: row.fieldGroup as ExtractionField["group"],
  };
}

export function disputeDto(row: DisputeRow, now: Date): Dispute {
  return {
    id: row.id,
    reference: row.reference,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    market: row.market,
    status: row.status as Dispute["status"],
    amount: row.amount,
    currency: row.currency,
    exceptionIds: row.exceptionIds ?? [],
    narrative: row.narrative,
    packVersion: row.packVersion,
    createdBy: row.createdBy,
    createdAt: iso(row.createdAt),
    submittedAt: isoOrNull(row.submittedAt),
    respondedAt: isoOrNull(row.respondedAt),
    supplierResponse: row.supplierResponse,
    responseAmount: row.responseAmount,
    ageDays: ageDaysFrom(row.createdAt, now),
    approvals: (row.approvals ?? []) as Dispute["approvals"],
  };
}

export function recoveryDto(row: RecoveryRow): Recovery {
  return {
    id: row.id,
    disputeId: row.disputeId,
    disputeReference: row.disputeReference,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    market: row.market,
    outcome: row.outcome as Recovery["outcome"],
    amount: row.amount,
    currency: row.currency,
    reference: row.reference,
    status: row.status as Recovery["status"],
    recordedBy: row.recordedBy,
    recordedAt: iso(row.recordedAt),
    confirmedBy: row.confirmedBy,
    confirmedAt: isoOrNull(row.confirmedAt),
    notes: row.notes,
  };
}

export function commentDto(row: CommentRow): CaseComment {
  return {
    id: row.id,
    exceptionId: row.exceptionId,
    author: row.author,
    authorRole: row.authorRole,
    text: row.body,
    createdAt: iso(row.createdAt),
    attachmentUri: row.attachmentUri,
  };
}

export function timelineDto(row: TimelineRow): TimelineEvent {
  return {
    id: row.id,
    at: iso(row.at),
    actor: row.actor,
    kind: row.kind,
    title: row.title,
    detail: row.detail,
    entityType: row.entityType,
    entityId: row.entityId,
  };
}

export function auditDto(row: AuditRow): AuditEvent {
  return {
    id: row.id,
    at: iso(row.at),
    actor: row.actor,
    actorRole: row.actorRole,
    action: row.action,
    entityType: row.entityType,
    entityId: row.entityId,
    market: row.market,
    before: row.before,
    after: row.after,
    reason: row.reason,
    correlationId: row.correlationId,
  };
}

export function templateDto(row: TemplateRow): MappingTemplate {
  return {
    id: row.id,
    name: row.name,
    supplierId: row.supplierId,
    supplierName: row.supplierName,
    version: row.version,
    status: row.status as MappingTemplate["status"],
    updatedBy: row.updatedBy,
    updatedAt: iso(row.updatedAt),
    columns: (row.columns ?? []) as MappingTemplate["columns"],
  };
}

export function decisionDto(row: DecisionRow): MappingDecision {
  return {
    id: row.id,
    uploadId: row.uploadId,
    sourceType: row.sourceType as MappingDecision["sourceType"],
    sourceValue: row.sourceValue,
    targetKey: row.targetKey,
    targetLabel: row.targetLabel,
    status: row.status as MappingDecision["status"],
    confidence: row.confidence,
    reviewer: row.reviewer,
    decidedAt: isoOrNull(row.decidedAt),
    suggestions: (row.suggestions ?? []) as MappingDecision["suggestions"],
  };
}

export function ruleDto(row: RuleRow): RuleDefinition {
  return {
    ruleId: row.ruleId,
    name: row.name,
    description: row.description,
    category: row.category as RuleDefinition["category"],
    formula: row.formula,
    severity: row.severity as RuleDefinition["severity"],
    status: row.status as RuleDefinition["status"],
    version: row.version,
    effectiveFrom: isoOrNull(row.effectiveFrom),
    effectiveTo: isoOrNull(row.effectiveTo),
    owner: row.owner,
    approver: row.approver,
    parameters: (row.parameters ?? []) as RuleDefinition["parameters"],
    inputs: row.inputs ?? [],
    lastRun: (row.lastRun ?? undefined) as RuleDefinition["lastRun"],
    updatedAt: iso(row.updatedAt),
  };
}

/** Sum an amount list into consolidated EUR. */
export function sumEur(rows: { amount: number; currency: string }[]): number {
  return round2(rows.reduce((a, r) => a + toEur(r.amount, r.currency), 0));
}
