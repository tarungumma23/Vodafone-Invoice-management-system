---
name: Currency normalization for client-side aggregations
description: Which API fields are market-currency vs pre-consolidated EUR, and the GBP rate rule.
---

# Currency normalization for client-side aggregations

The demo consolidates everything to EUR at **GBP × 1.17** (server `toEur`).

**Rule:** raw list endpoints return amounts in the entity's own market currency —
site `spendYtd` and exception `deltaAmount` are GBP for UK entities (each item carries a
`currency` field). Summary/cockpit endpoints (`/exceptions/summary`, `/cockpit`, KPI values)
are already EUR-consolidated server-side.

**Why:** a review round caught a cockpit chart summing raw GBP+EUR amounts and labelling
the total as EUR (~17% error on UK values).

**How to apply:** any client-side aggregation over list endpoints must convert per item
(web: `toEur` in the cockpit shared helpers, mirroring the server constant) before summing
or plotting; never mix list-endpoint amounts with summary-endpoint values without checking
which side is consolidated.
