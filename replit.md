# I&B — Energy Spend & Invoicing Intelligence

Enterprise demo (Vodafone-themed) that ingests energy invoices, validates OCR extraction,
reconciles billed vs expected cost, and manages exceptions → disputes → recoveries with full
auditability. Implements the "Invoice & Billing Product Master Artifact" spec v3.2.2, all 18
screens (SC-01…SC-18).

## Run & Operate

- Workflows: `artifacts/api-server: API Server` (port 8080, path `/api`) and `artifacts/web: web` (port 22333, path `/`)
- `pnpm run typecheck` — full typecheck across all packages
- `pnpm exec tsc -b lib/db lib/api-zod lib/rules lib/workflow` — rebuild shared lib types (required after changing lib exports, before artifact typechecks)
- `pnpm --filter @workspace/db run push` — apply DB schema (dev)
- `pnpm --filter @workspace/db run seed` — idempotent demo dataset (wipe + reload; "today" = 2026-08-06)
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client/schemas (avoid; contract is frozen, see docs/architecture.md)
- Required env: `DATABASE_URL`

## Stack

- pnpm workspaces, Node.js 24, TypeScript 5.9 (project references)
- Web: React 18 + Vite, wouter, TanStack Query, Tailwind + shadcn/ui
- API: Express 5 (ESM, esbuild bundle), zod request validation
- DB: PostgreSQL + Drizzle ORM
- Codegen: Orval from `lib/api-spec/openapi.yaml` (React Query hooks + zod, `useDates: true`)

## Where things live

- `lib/api-spec/openapi.yaml` — API contract source of truth; generated code in `lib/api-zod`, `lib/api-client-react`
- `lib/db/src/schema/` — DB schema (15 files); seed in `lib/db/src/seed/` (persona/user config: `@workspace/db/app-config`)
- `lib/rules`, `lib/workflow` — tolerance/simulation engine; state machines + SLA + four-eyes policy
- `artifacts/api-server/src/routes/` — 17 feature routers; persona context in `middlewares/context.ts`
- `artifacts/web/src/pages/` — one folder/file per screen; shell in `components/layout/Shell.tsx`
- `docs/architecture.md` — spec §10.1 mapping + GCP export guide; `docs/screen-catalogue.md` — SC-01…SC-18

## Architecture decisions

- Demo auth model: single-session persona switcher (`app_session_state` singleton, `POST /api/session/persona`); no real SSO. `/login` (SC-01) always renders as the persona picker.
- DTO date fields are `Date` objects end-to-end (orval `useDates`); DB jsonb blobs store ISO strings — conversion happens in the API mappers, never by casting.
- Currency: EUR consolidated; GBP converted at a fixed demo rate of 1.17. Financial year starts 1 April.
- Guardrail: detected ≥ disputed ≥ recovered is clamped sequentially in cockpit + recovery ledger funnels.
- Read-only personas (EXECUTIVE, AUDITOR) get 403 on all mutations via `requireWrite`; approval/manage actions are persona-gated per route and four-eyes is enforced (creator cannot approve).

## Product

- 18 screens: login/persona picker, executive cockpit, my work, upload centre, mapping studio, OCR validation, invoice explorer + detail, reconciliation, exception workbench + detail, disputes (list/new/detail), recovery tracker, sites, suppliers, rules studio, traceability, admin, audit.
- 11 personas with market scoping (DE/UK) and route-level permissions.

## User preferences

- User: Tarun Gumma. Product spec lives in `attached_assets/I&B_Web_Application_Requirements_Artifact_1786007314464.docx` (v3.2.2) — treat as requirements source of truth.

## Gotchas

- Always rebuild lib declaration outputs (`tsc -b lib/...`) after adding lib exports, or artifact typechecks report phantom TS2305 errors.
- Do not regenerate the API client casually: `lib/api-spec/orval.config.ts` carries a zod-v3 compatibility fix and both sides compile against the frozen contract.
- Literal API routes must be registered before `:param` routes inside each router (e.g. `/invoices/summary` before `/invoices/:id`).
- Re-run the seed after editing seed data modules; it is cheap and idempotent.

## Pointers

- See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details
