# I&B — Architecture & Repository Mapping

Implementation of the **Invoice & Billing Product Master Artifact v3.2.2** (Energy Spend &
Invoicing Intelligence). This document maps the spec's §10.1 reference repository layout onto
this workspace and describes how to export the system to Google Cloud Platform.

## 1. Spec §10.1 → workspace mapping

| Spec §10.1 module          | Workspace location        | Contents                                                                                 |
| -------------------------- | ------------------------- | ---------------------------------------------------------------------------------------- |
| `apps/web`                 | `artifacts/web`           | React 18 + Vite SPA. wouter routing, TanStack Query, Tailwind + shadcn/ui, Vodafone theme |
| `apps/api`                 | `artifacts/api-server`    | Express 5 (TypeScript, ESM). Persona session middleware, 17 feature routers under `/api`  |
| `packages/api-contract`    | `lib/api-spec`            | `openapi.yaml` — single source of truth for the API contract (~50 operations)             |
| `packages/api-contract` (generated) | `lib/api-zod`, `lib/api-client-react` | orval codegen output: zod schemas + DTO types, React Query hooks (53)   |
| `packages/db`              | `lib/db`                  | Drizzle ORM schema (15 schema files), PostgreSQL pool, deterministic demo seed            |
| `packages/rules-engine`    | `lib/rules`               | Tolerance evaluation + what-if simulation (`evaluate`, `simulate`, `effectiveTolerancePct`) |
| `packages/workflow`        | `lib/workflow`            | Exception/dispute/recovery/rule state machines, SLA policy, four-eyes enforcement          |
| `docs`                     | `docs/`                   | This file + `screen-catalogue.md` (SC-01 … SC-18)                                         |
| `tests/e2e`                | `tests/e2e`               | Smoke-test guide (see `tests/e2e/README.md`)                                              |

Monorepo managed with pnpm workspaces + TypeScript project references
(`tsc -b lib/db lib/api-zod lib/rules lib/workflow` builds the shared declaration outputs).

## 2. Contract-first flow

```
lib/api-spec/openapi.yaml
        │  (orval; config in lib/api-spec/orval.config.ts)
        ├──► lib/api-zod            zod request/response schemas + TS DTO types
        └──► lib/api-client-react   typed fetch client + React Query hooks
artifacts/api-server  implements the DTOs (compile-time checked against lib/api-zod)
artifacts/web         consumes only the generated hooks — no hand-written fetches
```

Notes:
- `useDates: true` — generated DTOs carry `Date` objects for all date/date-time fields.
  The API mappers emit `Date` values; Express serializes them to ISO-8601 on the wire and
  the client's zod schemas (`z.coerce.date()`) revive them.
- The demo session model is a single-session persona switcher (spec §3.2): `app_session_state`
  is a singleton row; `POST /api/session/persona` swaps the active persona. Read-only personas
  (EXECUTIVE, AUDITOR) receive HTTP 403 on any mutation.

## 3. Runtime topology (Replit)

| Service    | Port  | Path routing                          |
| ---------- | ----- | ------------------------------------- |
| web        | 22333 | `/` (Vite dev server / static build)  |
| api-server | 8080  | `/api/*` (prefix preserved)           |

Both bind `0.0.0.0:$PORT`. The web app issues root-relative `/api/...` requests, which the
platform proxy routes to the API service — no CORS or base-URL configuration needed in dev.

PostgreSQL is the Replit-managed database (`DATABASE_URL`). Schema is applied with
`pnpm --filter @workspace/db run push`; demo data with `pnpm --filter @workspace/db run seed`
(idempotent wipe + reload; "today" is anchored to Aug 06 2026).

## 4. GCP export guide

The system is portable to GCP with no code changes — only environment and build wiring.

### 4.1 Target services

| Component  | GCP service                          | Notes                                              |
| ---------- | ------------------------------------ | -------------------------------------------------- |
| api-server | Cloud Run                            | Container listens on `$PORT` (Cloud Run sets 8080)  |
| web        | Cloud Run (nginx) or Cloud Storage + Cloud CDN | Static `dist/public` output; SPA rewrite `/* → /index.html` |
| database   | Cloud SQL for PostgreSQL             | Set `DATABASE_URL` to the Cloud SQL connection string (use the Cloud SQL connector or Auth Proxy) |
| routing    | Global external HTTPS LB or Firebase Hosting rewrites | Route `/api/*` → api-server, everything else → web |

### 4.2 Build & run commands

API server:
```bash
pnpm install
pnpm --filter @workspace/api-server run build   # esbuild bundle → artifacts/api-server/dist/index.mjs
node --enable-source-maps artifacts/api-server/dist/index.mjs
```

Web:
```bash
pnpm install
BASE_PATH=/ pnpm --filter @workspace/web run build   # → artifacts/web/dist/public
```

Database (one-time per environment):
```bash
pnpm --filter @workspace/db run push    # apply schema
pnpm --filter @workspace/db run seed    # optional: demo dataset
```

### 4.3 Environment variables

| Variable       | Used by    | Purpose                                   |
| -------------- | ---------- | ----------------------------------------- |
| `DATABASE_URL` | api-server, db scripts | PostgreSQL connection string  |
| `PORT`         | both       | Listen port (Cloud Run injects this)      |
| `NODE_ENV`     | api-server | `production` disables pretty logging      |
| `SESSION_SECRET` | reserved | For a future real-auth deployment          |

### 4.4 Hardening checklist before production

- Replace the demo persona switcher with real SSO (OIDC — e.g. Vodafone Entra ID) and
  server-side sessions; the permission model (`route:*` scopes per persona) already exists.
- Turn the demo seed off; wire uploads to GCS and OCR to Document AI (the upload/extraction
  routes are deterministic simulations of those integrations).
- Add Cloud SQL automated backups + read replica if reporting load grows.
- Keep `openapi.yaml` the contract gate in CI: regenerate clients and typecheck
  (`tsc -b` + per-artifact `typecheck`) on every PR.
