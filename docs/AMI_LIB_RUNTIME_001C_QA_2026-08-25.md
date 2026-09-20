# AMI-LIB-RUNTIME-001C QA — 2026-08-25

## Corrective acceptance harness
`tests/AMI_LIB_RUNTIME_001C_harness.mjs`: **26/26 PASS**.

Verified:
- 398-source expanded registry remains present.
- Full registry serialization reproduces the previous >110k payload risk.
- `/CnD` medical snapshot transports no source catalog.
- Scoped evidence remains <=8 entries.
- Scoped memory context remains <15k characters.
- Ami history is capped at 24 steps / 30,000 serialized characters.
- Representative new `/CnD` request remains below the original 120k gate.
- Representative old full-catalog request crosses the original 120k gate.
- Source catalog can be rendered locally in Transparent mode, including Robbins and MedlinePlus.
- Pre-router rejection telemetry is separate from provider execution totals.
- 413 is no longer mislabeled as provider outage.
- Cache-bust markers are updated.

## Representative payload reproduction
- Source catalog: **113,744 chars**.
- Scoped memory snapshot: **6,713 chars**.
- 001C request: **14,845 chars**.
- Legacy full-catalog request: **128,587 chars**.
- Scoped evidence: **8**.

## Regression
- `AMI_OWNER_LIBRARY_RUNTIME_001B_harness.mjs`: **51/51 PASS**.
- `AMI_OWNER_LIBRARY_RUNTIME_001B_WORKER_harness.mjs`: **8/8 PASS**.
- `AI_PROVIDER_OBSERVABILITY_001E_harness.mjs`: **76/76 PASS**.
- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**.
- `COMP_UX_004_harness.mjs`: **32/32 PASS**.
- `PAY_RETENTION_001D_harness.mjs`: **47/47 PASS**.
- `UX_MAINT_002_harness.mjs`: **93/93 PASS**.
- Production JS/MJS syntax: **99/99 PASS**.
- Owner Library runtime files against exact 001B baseline: **5,313 / 5,313 byte-identical PASS**.

## Historical stale harness
`AMI_CMD_001_harness.mjs`: **46/48 PASS**. The two failures are stale cache-marker expectations:
1. it expects `ami-chat-011`, while 001C intentionally cache-busts Ami chat to `ami-chat-013...payload=001c`;
2. it expects pre-001B knowledge cache `clinic-kb-runtime-007-command-source-profile`, while current baseline is already `clinic-kb-runtime-008-owner-library-008-010`.
All AMI-CMD functional/route/guard assertions are PASS.

## Not run / not claimed
- Live browser against deployed Worker.
- Live `/CnD`, `/FM`, `/Gizi`, `/Diet` provider responses.
- Real R2 persistence of the new pre-router counter.
- Wrangler dry-run: NOT RUN because `npm ci` timed out in this environment. Partial `node_modules` was removed before packaging.
- Deployment: NOT RUN.

## Required live acceptance after deployment
1. Re-run the exact Founder `/CnD` case that previously produced 413; it must reach a provider and return an answer.
2. Verify `/FM`, `/Gizi`, `/Diet`, ordinary medical questions, and explicit-source questions.
3. Ask for the list of Ami sources and confirm it is answered locally without a provider attempt.
4. Verify transparent printed/PDF/slide locator rendering remains correct.
5. Check System Maintainer observability: provider traffic remains separate from `Pre-router ditolak`.
