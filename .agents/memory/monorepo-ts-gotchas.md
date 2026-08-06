---
name: Monorepo TS gotchas
description: TypeScript project-reference and pnpm strict-layout pitfalls in this workspace.
---

# Monorepo TS gotchas

1. **Stale/missing lib declaration builds poison artifact typechecks.** Artifact tsconfigs
   reference `lib/*` projects and resolve their types from `lib/<pkg>/dist/*.d.ts`, not from
   source. After adding exports to a lib (new schema tables, new functions), run
   `pnpm exec tsc -b lib/db lib/api-zod lib/rules lib/workflow` before `run typecheck`.
   **Symptom:** phantom `TS2305 no exported member` for things that clearly exist in source,
   or `TS6305 output file has not been built`.

2. **pnpm strict node_modules breaks `declare module "express-serve-static-core"`.**
   `@types/express-serve-static-core` is only a transitive dep, so TS can't resolve the
   augmentation target (`TS2664`). Augment the **global `Express` namespace** instead
   (`declare global { namespace Express { interface Request { ... } } }`).

3. Direct imports (like `zod`) must be declared in the artifact's own `package.json`
   (`catalog:` version) — transitive availability doesn't exist under pnpm strict layout.
