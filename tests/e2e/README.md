# End-to-end smoke tests

Automated Playwright coverage is not part of the demo deliverable yet. Until it lands, the
API surface can be verified with the curl battery below (the same checks used during
development). Run them against the dev proxy (`http://localhost:80`).

## Health & session

```bash
curl -s localhost:80/api/healthz                     # {"status":"ok"}
curl -s localhost:80/api/session | jq .persona       # active persona
curl -s -X POST localhost:80/api/session/persona \
     -H 'Content-Type: application/json' -d '{"persona":"ANALYST"}'
```

## Guardrails worth re-checking after data or logic changes

1. **Funnel monotonicity** — detected ≥ disputed ≥ recovered (values), both on
   `/api/cockpit` (`.funnel`) and `/api/recoveries/summary` (`.funnel`).
2. **Read-only personas** — as `EXECUTIVE` or `AUDITOR`, any `PATCH`/`POST` mutation must
   return 403 with a persona-specific reason.
3. **Four-eyes** — a dispute's creator must never see `APPROVE` in `allowedActions` on
   `/api/disputes/:id`.
4. **Exception lifecycle** — `PATCH /api/exceptions/:id` with an illegal transition returns
   422; `RESOLVED` is blocked until the evidence checklist is complete.
5. **Rule immutability** — `PATCH /api/rules/:id` on an `ACTIVE` rule returns 422
   (supersede first).

## Suggested Playwright flows (when added)

- Login (SC-01) → pick each persona → landing route matches `defaultRoute`.
- Cockpit KPI drill-through → filtered list screens.
- Exception detail: assign → add comment → attach evidence → resolve (checklist gate).
- Dispute: create from exceptions → approval by a second user → record supplier response →
  close → recovery confirmation appears in the ledger.
- Admin: deactivate a user (reason required), verify audit trail entry.
