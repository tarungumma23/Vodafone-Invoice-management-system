import type { TraceLinkJson } from "../schema/json-types";

/** Master requirement register MR-001..MR-047 (spec section 11). */

type L = TraceLinkJson;
const S = (id: string, label?: string): L => ({ objectType: "SCREEN", objectId: id, label: label ?? null, status: "IMPLEMENTED" });
const API = (id: string): L => ({ objectType: "API", objectId: id, status: "IMPLEMENTED" });
const T = (id: string): L => ({ objectType: "TABLE", objectId: id, status: "DEPLOYED" });
const R = (id: string): L => ({ objectType: "RULE", objectId: id, status: "ACTIVE" });
const TE = (id: string, status = "PASS"): L => ({ objectType: "TEST", objectId: id, status });
const K = (id: string): L => ({ objectType: "KPI", objectId: id, status: "REPORTED" });

interface Trace {
  masterId: string;
  originalId: string | null;
  title: string;
  description: string | null;
  kind: string;
  priority: string;
  status: string;
  owner: string | null;
  links: L[];
}

const t = (
  n: number,
  originalId: string | null,
  title: string,
  kind: string,
  priority: string,
  status: string,
  owner: string,
  links: L[],
  description: string | null = null,
): Trace => ({
  masterId: `MR-${String(n).padStart(3, "0")}`,
  originalId,
  title,
  description,
  // API contract only distinguishes FUNCTIONAL vs NON_FUNCTIONAL.
  kind: kind === "NON_FUNCTIONAL" ? "NON_FUNCTIONAL" : "FUNCTIONAL",
  priority,
  status,
  owner,
  links,
});

export const traceRows: Trace[] = [
  t(1, "FR-1.1", "Persona-scoped sign-in and landing", "FUNCTIONAL", "MUST", "COVERED", "Sam Becker", [S("SC-01", "Login"), API("getSession"), API("setPersona"), T("app_session_state"), TE("E2E-AUTH-01")]),
  t(2, "FR-1.2", "Role-based navigation and permissions", "GOVERNANCE", "MUST", "COVERED", "Sam Becker", [S("SC-01"), S("SC-02"), API("getSession"), T("app_users")]),
  t(3, "FR-2.1", "Executive cockpit KPI ribbon", "FUNCTIONAL", "MUST", "COVERED", "Katharina Vogel", [S("SC-02", "Cockpit"), API("getCockpit"), K("KPI-SPEND"), K("KPI-RECOVERY")]),
  t(4, "FR-2.2", "Detection-to-recovery funnel", "FUNCTIONAL", "MUST", "COVERED", "Katharina Vogel", [S("SC-02"), API("getCockpit"), T("exceptions"), T("disputes"), T("recoveries")]),
  t(5, "FR-2.3", "Market and supplier drill-down filters", "UX", "SHOULD", "COVERED", "Katharina Vogel", [S("SC-02"), API("listMarkets"), API("getCockpit")]),
  t(6, "FR-3.1", "Personal work queue with SLA state", "FUNCTIONAL", "MUST", "COVERED", "Jonas Weber", [S("SC-03", "My Work"), API("getMyWork"), T("exceptions"), T("notifications")]),
  t(7, "FR-3.2", "Approvals inbox by persona", "FUNCTIONAL", "MUST", "COVERED", "Lena Fischer", [S("SC-03"), API("getMyWork"), T("disputes"), T("rules")]),
  t(8, "FR-4.1", "Multi-channel upload intake", "FUNCTIONAL", "MUST", "COVERED", "Priya Nair", [S("SC-04", "Upload Centre"), API("listUploads"), API("createUpload"), T("upload_batches")]),
  t(9, "FR-4.2", "Idempotent duplicate-hash handling", "DATA", "MUST", "COVERED", "Sofia Lindqvist", [S("SC-04"), API("retryUpload"), T("upload_batches"), R("BRULE-001"), TE("E2E-UPL-03")], "Re-uploading an identical file must never double-load invoices."),
  t(10, "FR-4.3", "Pipeline lineage per batch", "DATA", "SHOULD", "COVERED", "Sofia Lindqvist", [S("SC-04"), API("getUpload"), T("upload_batches")]),
  t(11, "FR-4.4", "Data-quality matrix on intake", "DATA", "SHOULD", "COVERED", "Sofia Lindqvist", [S("SC-04"), API("getUploadDqMatrix")]),
  t(12, "FR-5.1", "Mapping studio with template library", "FUNCTIONAL", "MUST", "COVERED", "Sofia Lindqvist", [S("SC-05", "Mapping Studio"), API("getMappingWorkspace"), API("saveMappingTemplate"), T("mapping_templates")]),
  t(13, "FR-5.2", "Identifier resolution with suggestions", "FUNCTIONAL", "MUST", "COVERED", "Sofia Lindqvist", [S("SC-05"), API("resolveMappingDecision"), T("mapping_decisions")]),
  t(14, "FR-6.1", "OCR extraction with confidence scores", "FUNCTIONAL", "MUST", "COVERED", "Priya Nair", [S("SC-06", "OCR Validation"), API("getExtractionWorkspace"), T("extraction_fields")]),
  t(15, "FR-6.2", "Field-level validation and correction", "FUNCTIONAL", "MUST", "COVERED", "Priya Nair", [S("SC-06"), API("validateOcr"), T("extraction_fields"), TE("E2E-OCR-02")]),
  t(16, "FR-6.3", "Cross-check discrepancies before submit", "DATA", "MUST", "COVERED", "Priya Nair", [S("SC-06"), API("validateOcr"), T("source_documents")]),
  t(17, "FR-7.1", "Invoice explorer with saved filters", "FUNCTIONAL", "MUST", "COVERED", "Tom Hardwick", [S("SC-07", "Invoices"), API("listInvoices"), API("getInvoiceKpis"), T("invoices")]),
  t(18, "FR-7.2", "Invoice 360 with charges and documents", "FUNCTIONAL", "MUST", "COVERED", "Tom Hardwick", [S("SC-08", "Invoice 360"), API("getInvoice"), T("invoice_charges"), T("source_documents")]),
  t(19, "FR-8.1", "Expected-vs-billed reconciliation", "FUNCTIONAL", "MUST", "COVERED", "Tom Hardwick", [S("SC-09", "Reconciliation"), API("getReconciliation"), API("runReconciliation"), T("reconciliations")]),
  t(20, "FR-8.2", "Variance waterfall visualisation", "UX", "SHOULD", "COVERED", "Tom Hardwick", [S("SC-09"), API("getReconciliation")]),
  t(21, "FR-8.3", "Source hierarchy: metered before estimated", "DATA", "MUST", "COVERED", "Sofia Lindqvist", [S("SC-09"), T("consumption_facts"), R("BRULE-004"), R("BRULE-007")]),
  t(22, "FR-9.1", "Exception queue with summary bands", "FUNCTIONAL", "MUST", "COVERED", "Jonas Weber", [S("SC-10", "Exceptions"), API("listExceptions"), API("getExceptionSummary"), T("exceptions")]),
  t(23, "FR-9.2", "Case file with rule explanation", "FUNCTIONAL", "MUST", "COVERED", "Jonas Weber", [S("SC-11", "Case File"), API("getException"), T("evidence_objects"), T("case_comments")], "Every flag must show formula, inputs and intermediate values."),
  t(24, "FR-9.3", "Guarded lifecycle transitions", "GOVERNANCE", "MUST", "COVERED", "Jonas Weber", [S("SC-11"), API("updateException"), TE("E2E-EXC-04")]),
  t(25, "FR-9.4", "False-positive closure with reason", "GOVERNANCE", "MUST", "COVERED", "Jonas Weber", [S("SC-11"), API("updateException"), T("audit_events")]),
  t(26, "FR-10.1", "Dispute creation from exceptions", "FUNCTIONAL", "MUST", "COVERED", "Marco Ricci", [S("SC-12", "Disputes"), API("createDispute"), T("disputes")]),
  t(27, "FR-10.2", "Evidence pack generation with versions", "FUNCTIONAL", "MUST", "COVERED", "Marco Ricci", [S("SC-13", "Dispute Detail"), API("generateEvidencePack"), T("evidence_packs")]),
  t(28, "FR-10.3", "Four-eyes dispute approval", "GOVERNANCE", "MUST", "COVERED", "Lena Fischer", [S("SC-13"), API("updateDispute"), T("audit_events"), TE("E2E-DSP-02")], "Submitter cannot approve their own pack."),
  t(29, "FR-10.4", "Supplier response tracking", "FUNCTIONAL", "MUST", "COVERED", "Marco Ricci", [S("SC-13"), API("updateDispute"), T("disputes")]),
  t(30, "FR-11.1", "Recovery ledger with outcomes", "FUNCTIONAL", "MUST", "COVERED", "Lena Fischer", [S("SC-14", "Recoveries"), API("getRecoveryLedger"), API("getRecoverySummary"), T("recoveries")]),
  t(31, "FR-11.2", "Recovery confirmation and reconciliation", "FUNCTIONAL", "MUST", "COVERED", "Lena Fischer", [S("SC-14"), API("createRecovery"), API("updateRecovery"), TE("E2E-REC-01")]),
  t(32, "FR-12.1", "Site 360 with meters and consumption", "FUNCTIONAL", "MUST", "COVERED", "Sofia Lindqvist", [S("SC-15", "Sites"), API("listSites"), API("getSite"), T("sites"), T("meters")]),
  t(33, "FR-12.2", "Supplier 360 with performance metrics", "FUNCTIONAL", "MUST", "COVERED", "Marco Ricci", [S("SC-15"), API("listSuppliers"), API("getSupplier"), T("suppliers")]),
  t(34, "FR-13.1", "Rule library with lifecycle states", "FUNCTIONAL", "MUST", "COVERED", "Aisha Khan", [S("SC-16", "Rules"), API("listRules"), API("getRule"), T("rules"), T("rule_versions")]),
  t(35, "FR-13.2", "Rule authoring with parameters and tests", "FUNCTIONAL", "MUST", "COVERED", "Aisha Khan", [S("SC-16"), API("createRule"), API("updateRule"), API("addRuleTest"), T("rule_tests")]),
  t(36, "FR-13.3", "Simulation before activation", "GOVERNANCE", "MUST", "COVERED", "Aisha Khan", [S("SC-16"), API("simulateRule"), TE("E2E-RUL-03")], "No rule goes live without a dry run over historical invoices."),
  t(37, "FR-13.4", "Four-eyes rule approval and rollback", "GOVERNANCE", "MUST", "COVERED", "David Okafor", [S("SC-16"), API("transitionRule"), T("rule_versions"), T("audit_events")]),
  t(38, "FR-13.5", "Rule monitoring: flag and FP rates", "FUNCTIONAL", "SHOULD", "COVERED", "Aisha Khan", [S("SC-16"), API("getRule"), K("KPI-FP-RATE")]),
  t(39, "FR-14.1", "Requirement-to-implementation traceability", "GOVERNANCE", "MUST", "COVERED", "Grace Osei", [S("SC-17", "Traceability"), API("getTraceability"), API("addTraceLink"), T("requirement_traces")]),
  t(40, "FR-15.1", "Admin: users, scopes and integrations", "FUNCTIONAL", "MUST", "COVERED", "Sam Becker", [S("SC-18", "Admin"), API("getAdminOverview"), API("updateAdminUser"), T("app_users"), T("integrations")]),
  t(41, "FR-15.2", "Immutable audit with correlation ids", "GOVERNANCE", "MUST", "COVERED", "Grace Osei", [S("SC-18"), API("listAuditEvents"), T("audit_events")], "Append-only; every mutation writes actor, before/after and reason."),
  t(42, "FR-15.3", "In-app notification centre", "FUNCTIONAL", "SHOULD", "COVERED", "Sam Becker", [API("listNotifications"), API("updateNotification"), T("notifications")]),
  t(43, "NFR-1", "SLA clocks on exceptions and approvals", "NON_FUNCTIONAL", "MUST", "COVERED", "Jonas Weber", [S("SC-03"), S("SC-10"), T("exceptions"), K("KPI-SLA")]),
  t(44, "NFR-2", "Multi-currency handling (EUR/GBP)", "NON_FUNCTIONAL", "MUST", "PARTIAL", "Lena Fischer", [S("SC-02"), API("getCockpit"), T("markets")], "Group KPIs consolidate GBP at a fixed demo FX rate; live FX feed is out of demo scope."),
  t(45, "NFR-3", "Enterprise SSO via OIDC", "NON_FUNCTIONAL", "MUST", "GAP", "Sam Becker", [S("SC-01"), API("getSession")], "Demo uses persona-based sign-in; production requires Vodafone IdP integration (OIDC/SAML)."),
  t(46, "NFR-4", "Automated email ingest of supplier PDFs", "NON_FUNCTIONAL", "SHOULD", "PARTIAL", "Priya Nair", [S("SC-04"), T("upload_batches")], "Email intake is represented in demo data; the live mailbox connector is configured but degraded."),
  t(47, "NFR-5", "GCP-portable deployment architecture", "NON_FUNCTIONAL", "SHOULD", "COVERED", "Sam Becker", [T("requirement_traces")], "Cloud Run + Cloud SQL mapping documented in docs/architecture.md."),
];
