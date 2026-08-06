---
name: API codegen contract
description: How the OpenAPI → orval codegen pipeline works in this project and its sharp edges.
---

# API codegen contract

The API contract is OpenAPI-first: `lib/api-spec/openapi.yaml` generates `lib/api-zod`
(zod schemas + DTO types) and `lib/api-client-react` (React Query hooks). Server and client
both compile against the generated types.

**Rules:**
- Treat the spec as frozen once both sides are built against it. Regenerating rewrites the
  `generated/` folders (`clean: true`) — only do it deliberately, then rebuild lib d.ts and
  re-typecheck both artifacts.
- The orval config (`lib/api-spec/orval.config.ts`) contains a required workaround pinning
  output to zod v3-compatible schemas. If codegen output suddenly fails to compile against
  zod, check that config first — do not "fix" the generated files by hand.
- `useDates: true` applies to **lib/api-zod only**: its DTO date fields are typed `Date`
  (`z.coerce.date()`), and server mappers must emit `Date` objects (JSON serialization
  produces ISO strings on the wire). DB jsonb blobs, by contrast, store ISO **strings** —
  convert at the mapper boundary, never cast jsonb payload types straight to DTO types.
- `lib/api-client-react` (the React Query hooks the web app consumes) does **not** use
  `useDates`: its DTO date fields are ISO **strings**. Web pages must `new Date(x)` before
  calling date methods — assuming `Date` there causes TS2339/TS2345 batches.

**Why:** mixing the wire/DTO boundary (Date) with the jsonb storage boundary (string) caused
~38 type errors in one pass; the split above is the invariant that prevents recurrence.

## Orval query options quirk
Generated hooks' query-options type requires an explicit `queryKey` whenever any query option (e.g. `enabled`) is passed — include the matching generated key fn or typecheck fails.
