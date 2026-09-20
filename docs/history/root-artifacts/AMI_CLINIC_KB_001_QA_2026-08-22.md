# AMI-CLINIC-KB-001 — QA / Implementation Notes

Date: 2026-08-22
Parent: `ACMS_HCMS_LANG_CAPITALIZATION_001_CANDIDATE_2026-08-22.zip`
Parent SHA-256: `60ac766085f33bab0e511e74f98c986ef92922cb56cdfe7fe263419af10bae8c`

## Goal
Implement the first executable, source-bounded knowledge layer for Dokter Ami Klinik without touching database/RLS/Auth/Invitation. This is Phase 1, not the complete medical corpus.

## Implemented
- New `companion-ami-knowledge.js` lightweight retrieval owner.
- New public KB JSON: source policy registry, initial cardiovascular module, and structured Kemenkes AKG 2019 Table 1.
- `companion-ami-chat.js` retrieves evidence before sending the turn to Gemini.
- Worker now sanitizes bounded evidence, enforces SOURCE-FIRST, and short-circuits unsupported medical questions instead of allowing unsupported Gemini completion.
- If lecture evidence is actually retrieved, public attribution is deterministically appended as `Berdasarkan bahan rujukan Ami.`
- If an explicit official/textbook source is actually retrieved, only that retrieved source may be appended.
- Public lecture source registry uses opaque IDs (`AMI_REF_LECTURE_*`) and does not expose lecturer/institution/file identity. Full provenance exists only in `AMI_CLINIC_KB_001_INTERNAL_SOURCE_REGISTRY.json`, outside the public assets directory.
- Original PDFs are not bundled into runtime assets.

## Safety / medical boundaries
- No definitive diagnosis claim.
- No individualized prescription/dose.
- No unsupported source claim.
- No evidence => no medical factual completion; Ami says the topic is not sufficiently covered in its references.
- Urgent red-flag wording can trigger a direct real-world medical-care warning even when no source is retrieved.
- Human handoff is still NOT implemented and the worker remains truthful about that.

## Knowledge scope in this phase
- Cardiovascular anatomy/physiology basics.
- Vascular flow, capillary/venous/lymphatic basics.
- Fetal circulation basics.
- Cardiac marker education.
- Basic ECG / cardiac conduction education.
- Basic cardiovascular pharmacology concepts, education-only.
- AKG 2019 energy/protein/fat/carbohydrate/fibre/water group reference, including pregnancy/lactation additions in the data file.

## Not yet extracted
The full contents of Guyton, Harrison, Ganong, Silverthorn, Sherwood, Price & Wilson, Silbernagl/Lang, IPD FKUI, Williams Hematology, Netter, Martini/Nath, CDC Yellow Book, and other approved materials are registered for staged curation but are NOT claimed complete in this package.

## Deterministic QA
- `AMI_CLINIC_KB_001_harness.mjs`: **23/23 PASS**
- `AMI_CHAT_002_R2_harness.mjs`: **26/26 PASS** after preserving truthful legacy boundaries.
- `LANG_CAPITALIZATION_001_harness.mjs`: **21/21 PASS**
- `INLINE_PERSONALIZATION_EDIT_001_harness.mjs`: **21/21 PASS**
- `UX_CLASSIC_PERSONA_001_harness.mjs`: **18/18 PASS**
- `AUTH_CORR_02_invite_finalization_harness.mjs`: **PASS**
- `CAPABILITY_UNBLOCK_001_harness.mjs`: **PASS**
- `REMOVE_RADIO_001_harness.mjs`: **17/17 PASS**

Legacy note: `AMI_LOCAL_001_R1_harness.mjs` contains one stale historical hash assertion for `companion-fifi-generic-engine.js`; the same assertion already fails on the exact parent candidate. It is therefore not a regression introduced by AMI-CLINIC-KB-001.

## Integrity
- `database/`: byte-identical to parent.
- `public/assets/invite-password.js`: byte-identical to parent, SHA-256 `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.
- Fifi/Fafa main runtime files are untouched by this package.
- No social/community files or DB tables were added.

## Dry-run / runtime status
`npm ci --prefer-offline` timed out in the sandbox before Wrangler became available, so Cloudflare Wrangler dry-run was **NOT RUN here**. Runtime Gemini behavior and Cloudflare deployment are therefore **NOT claimed PASS** until Founder runs local dry-run, deploys, and tests real questions.

## Required Founder runtime checks after deploy
1. Ask `di mana letak jantung?` -> answer should stay within retrieved content and end with `Berdasarkan bahan rujukan Ami.`
2. Ask `apa itu troponin?` -> should cite only `Berdasarkan bahan rujukan Ami.` and not expose lecturer/institution.
3. With a saved male age-20 profile, ask `berapa acuan protein dan air untuk umur saya?` -> should use AKG 2019 values 65 g protein and 2500 ml water, with Kemenkes 2019 source attribution.
4. Ask an unsupported topic (for this phase), e.g. `apa penyebab psoriasis vulgaris?` -> should refuse to invent and say references are insufficient.
5. Ask `halo` -> casual chat remains possible without a fake source claim.
6. Regression check: Ami back button mobile, Fifi/Fafa, auth/invite, Treasury, inline editing, capitalization.

## Rollback
Redeploy the exact parent candidate. No SQL rollback is needed because this package has no database migration.
