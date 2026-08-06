# Memory index

- [API codegen contract](api-codegen.md) — OpenAPI is the frozen contract; orval `useDates: true` means DTOs carry `Date` objects; zod-v3 workaround lives in the orval config. Don't regenerate casually.
- [Monorepo TS gotchas](monorepo-ts-gotchas.md) — run `tsc -b` on lib/* before artifact typecheck (stale dist → phantom TS2305); augment global `Express` namespace, not `express-serve-static-core` (pnpm strict).
- [Demo persona authz](demo-authz.md) — route:* perms are generated (grep fails; check /api/session); every workflow mutation needs requireRoutePermission mirroring the nav filter.
- [Currency normalization](currency-normalization.md) — list endpoints return market-currency amounts (UK=GBP); summaries are EUR-consolidated at ×1.17; convert per item before client-side sums.
