# AMI_OWNER_LIBRARY_RUNTIME_001A_R2 — Citation Intent & Clean Response UX

Date: 2026-08-24
Version type: corrective candidate
Parent: `AMI_OWNER_LIBRARY_RUNTIME_001A_R1 — Citation Relevance Guard`
Deployment status: NOT DEPLOYED
Baseline status: NOT BASELINE

## Purpose

Correct Dokter Ami response UX after live R1 proved explicit-source relevance but exposed three residual problems: casual conversation still received medical references, provider-generated source lines could duplicate the deterministic source block, and raw Markdown markers were visible because the UI intentionally renders safe plain text.

## User-visible behavior after R2

Casual conversation:
- no owner-library retrieval,
- no medical reference block,
- no book/PDF citation,
- normal companion conversation remains available through the configured AI provider.

Medical/source-grounded conversation:
- retrieval continues as before,
- explicit-source pinning from R1 remains,
- public provenance is rendered once as `📚 Sumber: ...`,
- repeated pages from one source are grouped,
- no raw Markdown `#` or `*` is shown.

Example target:

`🔹 Alur konduksi listrik jantung`

`SA node memulai impuls ...`

`📚 Sumber: Pathophysiology of Heart Disease, Fifth Edition (2011), Lippincott Williams & Wilkins / Wolters Kluwer, PDF hlm. 23.`

## Files changed

Production:
- `public/assets/companion-ami-chat.js`
- `worker/index.js`
- `public/index.html`

QA compatibility expectations updated where old harnesses asserted superseded Ami cache tokens or the old `Berdasarkan bahan rujukan Ami` wording. Semantic privacy/provenance assertions remain.

## Database / privacy / infrastructure impact

- Neon: none.
- Supabase: none.
- RLS: none.
- Auth/session: none.
- Owner-blind: none.
- R2 storage: none.
- Provider policy/router: unchanged.
- Telemetry schema/content: unchanged.
- JSON_001–JSON_007 corpus: byte/tree identical to R1.
- External libraries: none added.

## Risk

Main residual risk is deterministic intent classification for uncommon medical wording. It is intentionally conservative for casual conversation and must receive representative live tests before baseline ACC.

## Rollback

Current live R1 rollback point before R2 deployment:
`22c1a2ab-c2a7-4d25-a9b9-cd9c0860aad1`

No DB rollback or migration is required.

## Deployment gate

Windows PowerShell from extracted candidate directory:

1. `npm.cmd ci`
2. `npm.cmd run dry-run`
3. Only if both PASS: `npm.cmd run deploy`
4. Record `Current Version ID`.
5. Run live QA cases from the QA document.

