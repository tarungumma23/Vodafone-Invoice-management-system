import { NOW, daysAgo, iso } from "./helpers";

export const marketRows = [
  { code: "DE", name: "Germany", currency: "EUR", active: true },
  { code: "UK", name: "United Kingdom", currency: "GBP", active: true },
];

export interface PersonaMeta {
  persona: string;
  label: string;
  description: string;
  defaultRoute: string;
  scopeNote: string;
  markets: string[];
  readOnly: boolean;
  permissions: string[];
}

const ALL_ROUTES = [
  "/cockpit",
  "/my-work",
  "/uploads",
  "/mappings",
  "/validation",
  "/invoices",
  "/reconciliation",
  "/exceptions",
  "/disputes",
  "/recoveries",
  "/sites",
  "/suppliers",
  "/rules",
  "/traceability",
  "/admin",
  "/audit",
];

function routes(...allowed: string[]): string[] {
  return allowed.map((r) => `route:${r}`);
}

export const personaMetas: PersonaMeta[] = [
  {
    persona: "EXECUTIVE",
    label: "Executive Viewer",
    description: "Group energy leadership. Cross-market portfolio view of value, risk and recovery.",
    defaultRoute: "/cockpit",
    scopeNote: "All markets, read-only",
    markets: ["DE", "UK"],
    readOnly: true,
    permissions: routes("/cockpit", "/invoices", "/exceptions", "/recoveries", "/sites", "/suppliers", "/traceability"),
  },
  {
    persona: "MARKET_MANAGER",
    label: "Market Energy Manager",
    description: "Owns the German market exception queue, assignments and SLA performance.",
    defaultRoute: "/my-work",
    scopeNote: "Germany only",
    markets: ["DE"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/my-work", "/invoices", "/exceptions", "/disputes", "/recoveries", "/sites", "/suppliers"), "exceptions:manage"],
  },
  {
    persona: "VALIDATOR",
    label: "Invoice Validator",
    description: "Runs the intake queue: uploads, OCR field validation and trusted submission.",
    defaultRoute: "/uploads",
    scopeNote: "All markets, intake scope",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/my-work", "/uploads", "/validation", "/invoices"), "uploads:manage", "ocr:validate"],
  },
  {
    persona: "ANALYST",
    label: "Energy Analyst",
    description: "Reconciles expected versus billed cost and prepares recommendations.",
    defaultRoute: "/invoices",
    scopeNote: "All markets, analysis scope",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/my-work", "/invoices", "/reconciliation", "/exceptions", "/sites", "/suppliers"), "reconciliation:run", "exceptions:manage"],
  },
  {
    persona: "FINANCE",
    label: "Finance / AP",
    description: "Approves financial disposition, tracks disputes and confirms recoveries.",
    defaultRoute: "/recoveries",
    scopeNote: "All markets, financial approvals",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/my-work", "/invoices", "/exceptions", "/disputes", "/recoveries", "/suppliers"), "disputes:approve", "recoveries:manage"],
  },
  {
    persona: "PROCUREMENT",
    label: "Procurement / VPC",
    description: "Supplier performance, dispute packs and commercial follow-up.",
    defaultRoute: "/suppliers",
    scopeNote: "All markets, supplier scope",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/invoices", "/exceptions", "/disputes", "/recoveries", "/sites", "/suppliers"), "disputes:manage"],
  },
  {
    persona: "RULE_MANAGER",
    label: "Rule Manager",
    description: "Drafts, tests and simulates business rules. Cannot approve own drafts.",
    defaultRoute: "/rules",
    scopeNote: "Rule authoring scope",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/my-work", "/rules", "/exceptions", "/traceability"), "rules:edit", "rules:simulate"],
  },
  {
    persona: "RULE_APPROVER",
    label: "Rule Approver",
    description: "Reviews and approves rule versions under the four-eyes control.",
    defaultRoute: "/rules",
    scopeNote: "Rule governance scope",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/cockpit", "/my-work", "/rules", "/traceability"), "rules:approve"],
  },
  {
    persona: "DATA_STEWARD",
    label: "Data Steward",
    description: "Owns mapping templates, identifier resolution and data quality.",
    defaultRoute: "/uploads",
    scopeNote: "All markets, mapping and DQ",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes("/my-work", "/uploads", "/mappings", "/validation", "/invoices", "/sites"), "mappings:manage"],
  },
  {
    persona: "ADMIN",
    label: "Platform Admin",
    description: "Technical operations: users, scopes, integrations and system health.",
    defaultRoute: "/admin",
    scopeNote: "Platform scope, no financial approval",
    markets: ["DE", "UK"],
    readOnly: false,
    permissions: [...routes(...ALL_ROUTES), "admin:manage"],
  },
  {
    persona: "AUDITOR",
    label: "Auditor",
    description: "Read and export the immutable audit history. No mutation rights.",
    defaultRoute: "/audit",
    scopeNote: "All markets, read-only audit",
    markets: ["DE", "UK"],
    readOnly: true,
    permissions: routes("/cockpit", "/invoices", "/exceptions", "/disputes", "/recoveries", "/rules", "/traceability", "/admin", "/audit"),
  },
];

export const userRows = [
  { id: "u-executive", name: "Katharina Vogel", email: "katharina.vogel@vodafone.com", initials: "KV", personaRoles: ["EXECUTIVE"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -2) },
  { id: "u-market-manager", name: "Jonas Weber", email: "jonas.weber@vodafone.com", initials: "JW", personaRoles: ["MARKET_MANAGER"], markets: ["DE"], active: true, lastActiveAt: daysAgo(0, -1) },
  { id: "u-validator", name: "Priya Nair", email: "priya.nair@vodafone.com", initials: "PN", personaRoles: ["VALIDATOR"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -3) },
  { id: "u-analyst", name: "Tom Hardwick", email: "tom.hardwick@vodafone.com", initials: "TH", personaRoles: ["ANALYST"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(1) },
  { id: "u-finance", name: "Lena Fischer", email: "lena.fischer@vodafone.com", initials: "LF", personaRoles: ["FINANCE"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -5) },
  { id: "u-procurement", name: "Marco Ricci", email: "marco.ricci@vodafone.com", initials: "MR", personaRoles: ["PROCUREMENT"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(2) },
  { id: "u-rule-manager", name: "Aisha Khan", email: "aisha.khan@vodafone.com", initials: "AK", personaRoles: ["RULE_MANAGER"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -8) },
  { id: "u-rule-approver", name: "David Okafor", email: "david.okafor@vodafone.com", initials: "DO", personaRoles: ["RULE_APPROVER"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(3) },
  { id: "u-data-steward", name: "Sofia Lindqvist", email: "sofia.lindqvist@vodafone.com", initials: "SL", personaRoles: ["DATA_STEWARD"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -4) },
  { id: "u-admin", name: "Sam Becker", email: "sam.becker@vodafone.com", initials: "SB", personaRoles: ["ADMIN"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(0, -1) },
  { id: "u-auditor", name: "Grace Osei", email: "grace.osei@vodafone.com", initials: "GO", personaRoles: ["AUDITOR"], markets: ["DE", "UK"], active: true, lastActiveAt: daysAgo(5) },
  { id: "u-suspended", name: "Felix Braun", email: "felix.braun@vodafone.com", initials: "FB", personaRoles: ["ANALYST"], markets: ["DE"], active: false, lastActiveAt: daysAgo(64) },
];

export function userForPersona(persona: string) {
  return userRows.find((u) => u.personaRoles.includes(persona)) ?? userRows[0]!;
}

export const integrationRows = [
  { id: "int-veb", name: "VEB Data Platform", kind: "DATA_PLATFORM", status: "CONNECTED", lastRunAt: daysAgo(0, -1), lastError: null },
  { id: "int-sap", name: "SAP Invoice Feed", kind: "ERP_FEED", status: "CONNECTED", lastRunAt: daysAgo(0, -6), lastError: null },
  { id: "int-ocr", name: "Document AI OCR", kind: "OCR_SERVICE", status: "CONNECTED", lastRunAt: daysAgo(0, -2), lastError: null },
  { id: "int-email", name: "Email Ingest Gateway", kind: "INGEST", status: "DEGRADED", lastRunAt: daysAgo(1), lastError: "Mailbox quota warning: 2 attachments deferred" },
  { id: "int-sso", name: "Enterprise SSO (OIDC)", kind: "IDENTITY", status: "DEMO_MODE", lastRunAt: null, lastError: null },
];

export const systemHealthRows = [
  { component: "API Gateway", status: "HEALTHY", latencyMs: 42, note: null },
  { component: "PostgreSQL (primary)", status: "HEALTHY", latencyMs: 4, note: null },
  { component: "Rules Engine", status: "HEALTHY", latencyMs: 118, note: "Last full evaluation 06:10 UTC" },
  { component: "Ingestion Pipeline", status: "DEGRADED", latencyMs: 890, note: "Email ingest backlog: 2 files" },
  { component: "OCR Queue", status: "HEALTHY", latencyMs: 260, note: "1 document awaiting validation" },
];

export const referenceDataRows = [
  { name: "Schema dictionary (VEB/I&B)", count: 184, updatedAt: daysAgo(12) },
  { name: "Tariff catalogue", count: 14, updatedAt: daysAgo(5) },
  { name: "Site master extract", count: 28, updatedAt: daysAgo(1) },
  { name: "Supplier master", count: 6, updatedAt: daysAgo(9) },
  { name: "Currency & FX reference", count: 2, updatedAt: daysAgo(1) },
];

export const notificationSettingRows = [
  { event: "Exception assigned to me", channel: "IN_APP", enabled: true },
  { event: "Approval requested", channel: "IN_APP", enabled: true },
  { event: "SLA at risk (24h)", channel: "IN_APP", enabled: true },
  { event: "Upload failed", channel: "IN_APP", enabled: true },
  { event: "Dispute response received", channel: "EMAIL", enabled: true },
  { event: "Rule review requested", channel: "EMAIL", enabled: false },
];

export const sessionDefault = {
  id: "singleton",
  persona: "EXECUTIVE",
  userId: "u-executive",
  updatedAt: NOW,
};

export const environmentMeta = {
  name: "DEMO",
  version: "3.2.2",
  dataRefreshedAt: iso(daysAgo(0, -1)),
};
