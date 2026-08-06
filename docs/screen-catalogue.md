# I&B — Invoice & Billing: Screen Catalogue (SC-01 … SC-18)

Energy Spend & Invoicing Intelligence for Vodafone. Enterprise operations product:
ingest supplier energy invoices → validate (OCR/mapping) → reconcile against expected
cost → raise exceptions → dispute → recover value. Data-dense, auditable, governed.

## Brand direction (Vodafone)

- Primary accent: Vodafone red `#E60000` (hover `#BD0000`). Used decisively but sparingly:
  primary buttons, active nav state, key deltas, the logo dot, focus rings.
- Neutral chrome: near-white app background (`#F4F4F4`-ish), white surfaces, charcoal text
  (`#0D0D0D`), slate secondary text. Dark charcoal (`#25282B`) top bar is acceptable.
- Typography: Vodafone's proprietary grotesque replaced with a free equivalent —
  use "Hanken Grotesk" (Google Fonts) for display/UI (its lowercase 'a', rounded terminals are
  close to Vodafone Rg), with tabular numerals for KPI/tables (font-feature-settings "tnum").
- Semantic colours: success green `#008A00`, warning amber `#EB9700`, error = Vodafone red family,
  info blue `#007C92` (Vodafone turquoise), plus severity ramp for exceptions.
- Feel: FY27 trading-update deck — confident numbers, thin rules, generous KPI typography,
  dense tables, no decoration for decoration's sake. NO emojis anywhere. Use lucide icons.
- Product name in shell: **I&B — Invoice & Billing** with a small "Energy Spend Intelligence" descriptor.
  Render the Vodafone-style speech-mark roundel as inline SVG (red circle + white quote mark) — do not fetch remote logo assets.

## Tech contract (MUST follow)

- All data comes from generated hooks in `@workspace/api-client-react` (already wired to `/api`
  via custom fetch + Vite proxy). Import hooks and types from `@workspace/api-client-react`.
- Never hand-write fetch calls; never invent response shapes — read `api.schemas.ts` types.
- Router: wouter. Keep `Route` definitions in `App.tsx`. Base path handled by scaffold.
- State: @tanstack/react-query via generated hooks only; UI state with local state/URL params.
- Components: shadcn/ui primitives in `artifacts/web/src/components/ui/` (already scaffolded),
  recharts for charts, lucide-react icons, framer-motion sparingly for drawers/transitions.
- Every list screen: loading skeletons, empty state (reason + next action), error state with retry.
- Every detail page shows canonical IDs, source refs, refresh time, DQ status where available.
- Currency: EUR for DE market, GBP for UK; format with Intl.NumberFormat, 2dp, thin space groups.
- Dates: ISO-ish compact `12 Jun 2026` / times `14:02`. SLA/ageing shown in days.

## Session & persona model (SC-01)

`useGetSession` returns `{ user, persona, personaLabel, defaultRoute, scopes, availablePersonas, environment }`.
`useSetPersona` switches persona (demo identity adapter standing in for enterprise SSO).
Personas: EXECUTIVE, MARKET_MANAGER, VALIDATOR, ANALYST, FINANCE, PROCUREMENT,
RULE_MANAGER, RULE_APPROVER, DATA_STEWARD, ADMIN, AUDITOR.
- `/login` (SC-01): brand panel left (red gradient, product narrative, environment badge,
  privacy/classification note), persona chooser right ("Continue as …" cards from
  `availablePersonas` with role description + scope note), "Start SSO" style primary button.
- `/access-denied`: reason card, correlation reference, support link, switch-persona action.
- After sign-in navigate to `session.defaultRoute`. Nav hides inaccessible routes based on
  `session.scopes.allowedRoutes` (server still enforces).
- User menu in top bar: persona label, market scope, switch persona (opens same chooser as dialog), sign out.

## Shell (applies to all authenticated screens)

- Top bar (dark charcoal): roundel + product name, environment chip (DEMO),
  global market filter (from `useListMarkets`), data-refresh status (from cockpit/meta where present),
  notifications bell (`useListNotifications`, unread count; mark-read via `useUpdateNotification`),
  help, user menu.
- Left nav (light, collapsible), grouped exactly:
  - **Overview**: Executive Cockpit `/cockpit`, My Work `/my-work`
  - **Intake**: Upload Centre `/uploads`, Mapping Studio (via upload), OCR Validation (via queue)
  - **Analysis**: Invoice Explorer `/invoices`, Sites `/sites`, Suppliers `/suppliers`
  - **Exceptions**: Exception Workbench `/exceptions`, Disputes `/disputes`
  - **Recovery**: Recovery Tracker `/recoveries`
  - **Configuration**: Business Rules `/rules`
  - **Administration**: Traceability `/traceability`, Admin & Audit `/admin`
- Breadcrumbs on detail pages (cockpit → invoice → exception → dispute chains).
- Right-side drawers pattern for evidence, lineage, formula explanation, audit context.
- Filters persist to URL query params on list screens.

## Screens

### SC-01 Sign-in / Access denied — `/login`, `/access-denied`
Hooks: `useGetSession`, `useSetPersona`, `useListMarkets`.
Acceptance: choosing a persona lands on its default route; unauthorized route → access denied card.

### SC-02 Executive Cockpit — `/cockpit` (EXECUTIVE, others read)
Hooks: `useGetCockpit` (KPIs, funnel, trends, heatmap, top exceptions, DQ banner, refresh meta),
`useGetExceptionSummary`, `useGetRecoverySummary`.
Components: filter bar (period/market/supplier), 5 KPI cards (detected, disputed, recovered,
open exception value, overdue cases) with deltas; detected→reviewed→disputed→accepted→recovered
funnel; spend vs expected variance trend (line/area, recharts); market×rule heatmap (drill to
exceptions); top exceptions table (drill); DQ banner when sources degraded.
Every visual click-throughs to the filtered detail screen (e.g. heatmap cell → `/exceptions?market=DE&rule=BRULE-007`).

### SC-03 My Work — `/my-work` (MARKET_MANAGER, VALIDATOR, ANALYST, approvers)
Hooks: `useGetMyWork`, `useListNotifications`, `useUpdateNotification`.
Tabs: Assigned, Approvals, Validation, Overdue — counts as chips. Sortable task table
(type, ref, title, severity, SLA due, age, action). Claim/approve/reject/open actions per row
(mutations via `useUpdateException` / navigation to case). Notification side panel with snooze/mark read.

### SC-04 Upload Centre — `/uploads` (VALIDATOR, DATA_STEWARD, ADMIN)
Hooks: `useListUploads`, `useCreateUpload`, `useGetUpload`, `useRetryUpload`, `useGetUploadDqMatrix`.
Components: drop-zone (simulated upload via `useCreateUpload` with filename/source/market/supplier
form), run list with per-file state machine chips (RECEIVED → PARSED → MAPPED → LOADED / FAILED /
NEEDS_MAPPING / NEEDS_OCR), progress, validation summary, error drawer (row-level errors +
download error report action), DQ matrix (source × completeness/validity/uniqueness/timeliness),
run history. Row actions: retry, open Mapping Studio, open OCR station, archive.
Duplicate-hash uploads show idempotent DUPLICATE state with pointer to original.

### SC-05 Mapping Studio — `/mappings/:uploadId` (DATA_STEWARD)
Hooks: `useGetMappingWorkspace`, `useSaveMappingTemplate`, `useResolveMappingDecision`.
Layout: 3-pane. Left: source sheet preview (first rows). Centre: source→target grid with
per-column mapping status, mandatory-field coverage meter, transform chips, sample values.
Right: site/meter identifier resolution panel (unresolved queue with candidate matches +
confidence, resolve action) and validation summary. Actions: auto-map, edit mapping, test
preview, save as versioned template, submit. Unresolved records never disappear — they queue.

### SC-06 OCR Validation Station — `/validation/:documentId` (VALIDATOR)
Hooks: `useGetExtractionWorkspace`, `useValidateOcr`.
Split view: left = document page mock (render an invoice facsimile from extraction data — a
styled DIV "scan" with field highlight boxes positioned from bbox data; zoom/page controls).
Right = field form grouped by section with confidence badges (high ≥0.9 green, mid amber,
low red), original vs corrected values, mark-unreadable, discrepancy summary, validation
checklist, accept-all-high-confidence, hold, submit trusted result.
Original extraction + correction + reviewer stay visible (traceability strip).

### SC-07 Invoice Explorer — `/invoices` (ANALYST, FINANCE, PROCUREMENT…)
Hooks: `useListInvoices`, `useGetInvoiceKpis`.
KPI strip (count, gross value, variance value, exceptions open), advanced filter bar
(market, supplier, site, status, period, has-exceptions), saved views (local), dense pageable
table (invoice no, supplier, site, period, gross, expected, variance ± with red/green, status
badge, exceptions count, DQ), column chooser, export control (respects scope), URL-persisted filters.

### SC-08 Invoice Detail — `/invoices/:invoiceId`
Hooks: `useGetInvoice`, `useRunReconciliation` (CTA), plus links out.
Header: canonical ID, supplier/site, period, status, source system, refresh, DQ.
Totals band: gross / net / tax / expected / variance (control-variance callout if header ≠ Σ charges).
Tabs: Charges (line table with unit, qty, rate, amount, expected, Δ), Reconciliation (result
summary + link to workbench), Documents (source docs w/ hash + lineage drawer), Site/Meter,
Exceptions (linked cases), Timeline, Audit. Evidence drawer pattern.

### SC-09 Reconciliation Workbench — `/reconciliation/:invoiceId` (ANALYST)
Hooks: `useGetReconciliation`, `useRunReconciliation`.
Actual vs expected KPI cards; cost waterfall (actual → components → expected, recharts bar
composition); billed vs metered consumption comparison; formula panel (rule version, formula
text, input values, intermediate values, result) — the heart of explainability; charge
comparison table; DQ warnings; source hierarchy note (billed/metered/estimated).
Actions: run/rerun (busy state), accept result, flag & create exception.

### SC-10 Exception Workbench — `/exceptions` (MARKET_MANAGER, ANALYST)
Hooks: `useListExceptions`, `useGetExceptionSummary`, `useUpdateException`.
Value-at-risk KPI card, severity/status/age chips (clickable filters), ageing histogram with
SLA overlay, bulk toolbar (assign, acknowledge, priority), dense queue table
(ID, rule, invoice, supplier, market, severity, status, age, amount at risk, owner, SLA, evidence completeness).

### SC-11 Exception Detail — `/exceptions/:exceptionId`
Hooks: `useGetException`, `useUpdateException`, `useAddExceptionComment`, `useAddExceptionEvidence`.
Summary banner (severity, status, SLA); actual/expected/variance triple; rule explanation panel
(what fired, formula, inputs, rule version link); evidence checklist (required vs attached);
comments thread; activity timeline; linked invoice/site/supplier cards; decision panel with
state-machine actions: acknowledge, request info, mark false positive (reason required),
escalate, submit for dispute, resolve (reason + evidence gate). Disabled transitions shown with why.

### SC-12 Evidence & Dispute Pack — `/disputes`, `/disputes/new`, `/disputes/:disputeId` (FINANCE, PROCUREMENT)
Hooks: `useListDisputes`, `useCreateDispute`, `useGetDispute`, `useUpdateDispute`, `useGenerateEvidencePack`.
List: dispute pipeline table (status: DRAFT → PENDING_APPROVAL → APPROVED → SUBMITTED →
SUPPLIER_REVIEW → ACCEPTED/REJECTED/PARTIAL → CLOSED, ageing, value).
Detail: pack sections (summary, calculation table, contractual basis, invoice/source previews,
narrative editor), version history, approval panel (four-eyes: submitter cannot approve own pack —
show the conflict check), record supplier response. Generate pack action produces versioned pack.

### SC-13 Recovery Tracker — `/recoveries` (FINANCE, EXECUTIVE)
Hooks: `useGetRecoveryLedger`, `useGetRecoverySummary`, `useCreateRecovery`, `useUpdateRecovery`.
Detected/disputed/recovered KPI cards + funnel; ageing bars; ledger table (case, dispute,
supplier, market, type credit/rebill/write-off, amount, status, credit-note ref, finance status);
adjustment drawer (record credit, link credit note, confirm recovery, approve adjustment).
Guardrail visible: recovered ≤ disputed ≤ detected (show adjustment approval when breached).

### SC-14 Site 360 — `/sites`, `/sites/:siteId` (ANALYST, operations)
Hooks: `useListSites` (index with search), `useGetSite`.
Header: site key, name, market, status, supplier(s). Inventory/meter cards; consumption trend
vs billed (source hierarchy visible: metered/estimated); invoice trend; billed-vs-metered
variance chart; anomalies list; lifecycle timeline. Same site key everywhere.

### SC-15 Supplier 360 — `/suppliers`, `/suppliers/:supplierId` (PROCUREMENT, FINANCE)
Hooks: `useListSuppliers`, `useGetSupplier`.
Header + contract/tariff links; spend & cost-component trend; exception-rate heatmap by
market×rule; recurring rule offender table; dispute ageing; recovered value; drill links.

### SC-16 Business Rules Configuration — `/rules`, `/rules/:ruleId` (RULE_MANAGER, RULE_APPROVER)
Hooks: `useListRules`, `useGetRule`, `useCreateRule`, `useUpdateRule`, `useAddRuleTest`,
`useSimulateRule`, `useTransitionRule`.
Library: table of BRULE-001… with status (DRAFT/IN_REVIEW/APPROVED/ACTIVE/SUPERSEDED/ROLLED_BACK),
version, severity, monitoring stats (last run, evaluated, flagged, pass rate).
Detail: metadata form, input selector (schema dictionary fields), expression editor (mono
font, formula), parameter/tolerance panel, test cases table (expected vs actual, run),
simulation panel (period/market scope → results: would-flag count/value, sample hits),
version diff strip, approval history, lifecycle actions with four-eyes guard
(self-approval blocked — show why when disabled).

### SC-17 Traceability Cockpit — `/traceability` (product/QA)
Hooks: `useGetTraceability`, `useAddTraceLink`.
Coverage KPI cards (Must/Should coverage %, gaps); matrix table requirement (MR-001…MR-050) ×
{screens, APIs, tables, rules, tests} with status pills; missing-link queue; requirement
detail drawer (statement, owner, acceptance, linked artefacts, evidence links); add/link artefact.

### SC-18 Administration & Audit — `/admin`, `/audit` (ADMIN, AUDITOR)
Hooks: `useGetAdminOverview`, `useUpdateAdminUser`, `useListAuditEvents`.
Admin tabs: Users/Roles (role/scope editor with reason-required dialog), Markets/Tenants,
Suppliers, Integrations (connection status + test action display), Reference Data,
Notifications, System Health (ingestion runs, job health). Audit: searchable event table
(time, actor, action, entity, correlation ID, reason), filters, export view; immutable feel
(no edit affordances). Sensitive changes require a reason (dialog) and render as audit rows.

## Shared component spec (Section 8.2 digest)

KPI Card (label, value, unit, delta, status, tooltip, drill on click) · Filter Bar (apply/clear/save,
URL persistence) · Data Table (sort/filter/pagination/column chooser/row selection, keyboard nav)
· Status Badge (governed enumerations, consistent colours) · Evidence Drawer (source ref,
preview, hash, version, lineage) · Formula Panel (rule version, formula, inputs, intermediates,
result) · Timeline (timestamp, actor, reason, evidence link, newest-first toggle) · Approval
Panel (decision, reason, eligibility, conflict check) · Chart Container (title, metric
definition, legend, DQ, drill) · Empty/Error state (reason, next action, correlation ID, retry).

Screen states required everywhere: loading skeletons preserving layout; empty w/ next action;
partial-data DQ warning; error w/ retry + correlation ID; no-access reason; stale refresh notice;
unsaved-changes warn; concurrency conflict message. Desktop-first dense layout; tablet stacks panes.
