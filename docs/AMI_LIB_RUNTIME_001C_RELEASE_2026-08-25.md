# AMI-LIB-RUNTIME-001C — Scoped Source Context & Payload Budget Corrective

Date: 2026-08-25  
Target product: HCMS / ACMS Personalized Treasury — Klinik Dokter Ami  
Parent baseline: `AMI_OWNER_LIBRARY_RUNTIME_001B — JSON_008–010 Expansion + Transparent Locator Citation`  
Exact parent ZIP SHA-256: `6ae3d5d4e2e58a9df94e2172cb8241836415263dcf9788e15b9bd7c211e995b6`

## Problem / verified evidence
After the JSON_008–010 expansion, the live deployed Dokter Ami could answer a casual greeting but a medical `/CnD` turn returned HTTP 413 / `REQUEST_TOO_LARGE`. Provider observability still showed Gemini success because the rejected request never reached the provider router.

Root cause reproduced locally:
- Combined Ami source registry: 398 sources.
- Serialized full source catalog: 113,744 characters.
- Representative `/CnD` request using the old transport pattern: 128,587 characters, exceeding the former 120,000-character Worker ingress limit.
- The source catalog was not needed by the provider for ordinary medical turns; actual provider reasoning uses scoped evidence and source constraints.

## Production changes
### `public/assets/companion-ami-chat.js`
- Full source registry is no longer transported in ordinary Dokter Ami requests.
- Medical turns carry only per-turn knowledge evidence / source constraints.
- Source-catalog/list requests are answered deterministically from the local source registry without calling an external provider.
- Ami history sent per request is bounded to the most recent 24 steps and 30,000 serialized characters.
- HTTP 413 / `REQUEST_TOO_LARGE` now has a truthful pre-provider error message and is no longer described as an all-provider outage.

### `worker/index.js`
- A temporary authenticated compatibility ingress cushion raises the raw request ceiling from 120,000 to 180,000 characters so stale/cached pre-001C clients can survive deployment transition.
- This is explicitly not the primary fix; the current client stays far below the old 120,000-character gate.
- If an older client still supplies `source_catalog`, the Worker keeps it only for the deterministic bibliography path and strips it before provider context for all other Ami turns.
- Oversized pre-router requests record metadata-only rejection telemetry when a Companion persona can be identified.

### `worker/ai/provider-observability.js`
- Adds a backward-compatible `pre_router` observability section.
- Pre-router rejections are tracked separately from provider executions, so provider success/failure rates retain their original meaning.
- Stored rejection metadata is limited to timestamp, error code, HTTP status, request length, and configured limit. Chat/prompt/response content is not stored.

### `public/assets/system-maintainer-provider-observability.js`
- System Maintainer now displays `Pre-router ditolak` separately from provider executions.
- UI explains that pre-router rejection does not reduce provider success rate.

### `public/index.html`
- Cache-busts the Ami chat and observability assets for 001C rollout.

## Scope deliberately unchanged
- Owner Library JSON_001–010 corpus and all 5,313 runtime Owner Library files.
- Source/page/slide/paragraph/table/worksheet provenance contract.
- Database, Supabase Auth, Neon, RLS, owner-blind privacy, payment/subscription, Treasury, Fifi/Fafa routing, provider order, consent contract.

## Expected behavior
Representative `/CnD` context after 001C:
- full registry transported: 0 sources;
- evidence: up to 8 scoped entries;
- representative memory snapshot: 6,713 characters;
- representative full request: 14,845 characters.

The same representative request with the legacy full catalog was 128,587 characters.

## Rollback
Restore the exact parent candidate:
`HCMS_AMI_OWNER_LIBRARY_RUNTIME_001B_JSON_008_010_EXPANSION_TRANSPARENT_LOCATOR_CANDIDATE_2026-08-25.zip`
SHA-256 `6ae3d5d4e2e58a9df94e2172cb8241836415263dcf9788e15b9bd7c211e995b6`.

No database or migration rollback is required. Any pre-router telemetry written after deployment is diagnostic metadata and can remain without affecting runtime behavior.

## Deployment
NOT RUN in this environment. Founder/live deployment verification is required before production PASS.
