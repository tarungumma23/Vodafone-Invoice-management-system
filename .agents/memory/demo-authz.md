---
name: Demo persona authz pattern
description: How persona permissions gate both nav and API mutations in the I&B demo.
---

# Demo persona authz pattern

Persona permissions are `route:/x` strings from `personaMetas`, built programmatically —
grepping the seed for a literal `route:/uploads` finds nothing. Inspect
`GET /api/session` → `scopes.permissions` to see a persona's effective list.

**Rule:** every workflow mutation route must call `requireRoutePermission(req, "/<route>")`
(from api-server middlewares/context) in addition to `requireWrite`. Nav filtering in the
web Shell is presentation-only and must mirror, never replace, the server guard.

**Why:** a review round found any writable persona could call upload/OCR/mapping mutations
directly because only the navigation was permission-filtered.

**How to apply:** when adding a screen+API pair: add the route permission to the persona
seed, filter the nav item by `route:<href>`, guard the API mutations, and surface 403s via
the AccessNotice card. Batch state machine: duplicate-hash quarantines are terminal (retry
returns 409); mapping quarantines release only by resolving decisions, never by retry.
