# QA — CLINIC EDU / RESEARCH / CITATION + SYSTEM MAINTAINER P1

Date: 2026-08-22
Candidate status: STATIC QA PASS / RUNTIME QA REQUIRED

## Scope

- CLINIC-EDU-212 — Medical Education Depth Expansion
- CLINIC-RESEARCH-213 — Gemini Controlled Knowledge Elaboration
- CLINIC-CITE-214 — Reversible Citation Policy & Provenance Layer
- SYSTEM-MAINTAINER-P1 — Per-account non-core feature control + citation control

## New targeted harness

`tests/CLINIC_EDU_MAINTAINER_P1_harness.mjs`

Result: **30/30 PASS**

Validated statically:

- Ami role includes medical education.
- Physiology, pathophysiology, disease and educational differential reasoning are permitted.
- Local-source policy is source-first, not source-only.
- Ami request is configured with the Google Search tool.
- Search provenance is asserted only from an actual `google_search_call` step.
- Old fixed no-source refusal is removed from the request path.
- Personal emergency override remains narrow.
- Generic citation supports one deterministic lead.
- Citation modes generic / transparent / hybrid / off exist; default is generic.
- Lecturer identities are absent from public Clinic KB JSON; transparent labels are held server-side.
- Account-policy feature list is limited to Fifi, Fafa, Dokter Ami, Klinik, Musik; Treasury/core finance is absent.
- Own-policy and administrator-policy endpoints exist.
- Apply requires recent step-up authentication and exact `ACC ACCOUNT POLICY`.
- Account-policy mutation writes an audit object.
- System Maintainer remains administrator-gated.
- Preview is available before apply.
- Citation mode is exposed in System Maintainer.
- Runtime policy client loads after the app bridge.
- Fifi/Fafa/Ami are server-side gated; Ami Clinic has an additional Clinic gate.
- Client navigation/chat/music guards are present.
- Client preserves last-known policy during a transient policy-read error.
- Server Companion policy read is strict/fail-closed on storage uncertainty.
- No new service-role credential identifier was introduced.
- Frozen invitation implementation hash is preserved.
- Database aggregate is unchanged.

## Syntax validation

`node --check` PASS for 9 files:

- worker/index.js
- public/assets/app.js
- public/assets/account-feature-policy.js
- public/assets/focus-companion-phone.js
- public/assets/companion-chat.js
- public/assets/companion-ami-chat.js
- public/assets/companion-ami-ui.js
- public/assets/settings-music.js
- public/assets/system-maintainer-account-policy.js

## Regression checks

- CAPABILITY_UNBLOCK_001_harness.mjs — PASS
- AUTH_CORR_02_invite_finalization_harness.mjs — PASS
- UX_CLASSIC_PERSONA_001_harness.mjs — **18/18 PASS**
- LANG_CAPITALIZATION_001_harness.mjs — **21/21 PASS**
- `database/*` — byte-identical to parent CORR-AMI-CLINIC-KB-001-R1
- `public/assets/invite-password.js` SHA-256 — `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`

Legacy Clinic hard-source-only harnesses are not used as the release gate for this candidate because their source-only requirement is intentionally superseded by the Founder-approved source-first + controlled elaboration/search policy. Confirmatory run: `AMI_CLINIC_KB_001_harness.mjs` = **19/23 PASS**, with the four failures mapping to intentionally superseded requirements (hard source-only rule, fixed no-source refusal, old exact safety wording, and permanent hiding of transparent citation identities). `CORR_AMI_CLINIC_KB_001_R1_harness.mjs` also contains an exact implementation-pattern assertion from the previous citation decorator and is superseded by the new multi-mode citation layer. These must not be misreported as current regressions.

Additional compatible regression checks executed after the Founder policy change:

- REMOVE_RADIO_001_harness.mjs — **17/17 PASS**
- COMP_MUSIC_001_harness.mjs — **26/26 PASS**
- INLINE_PERSONALIZATION_EDIT_001_harness.mjs — **21/21 PASS**
- BG_ALARM_PUSH_001_harness.mjs — **17/17 PASS**

## Not verified in sandbox

- Dependency bootstrap in this sandbox is incomplete: `node_modules/wrangler` and `node_modules/@neondatabase/serverless` are empty partial directories from the timed-out install.
- A fresh `npm run dry-run` attempt on 2026-08-22 returned `wrangler: not found`. This is an **environment/dependency-bootstrap failure**, not a Wrangler configuration PASS/FAIL result.
- Therefore Wrangler dry-run remains **NOT VERIFIED** in the sandbox and must be run locally after `npm.cmd ci`.
- No Cloudflare deployment was performed.
- No live Gemini/Google Search turn was executed against production credentials.
- No live R2 account-policy mutation was executed.

These require Founder/local runtime QA before this candidate can be treated as a runtime-verified baseline.

## Minimum runtime QA after dry-run/deploy

1. Ami local-reference question: answer is natural and generic attribution appears once at the beginning.
2. Ami question outside local KB that needs elaboration/search: answer can proceed; external search disclosure must appear only if an actual search is used.
3. Ami mixed local + search: generic mode should state both local reference and additional search once.
4. Ami no local/no search: no false `Berdasarkan bahan rujukan Ami` claim.
5. System Maintainer: load own policy, preview generic→hybrid, step-up, exact Founder ACC, apply, reload and confirm persistence/audit indication.
6. Feature pause/resume: pause a non-core feature (recommended Fafa), verify it is blocked, then restore active and verify recovery.
7. Dokter Ami vs Klinik separation: pausing Klinik blocks chat while Dokter Ami shell/Health Profile can remain available; pausing Dokter Ami blocks the Ami app.
8. Finance regression: Treasury/dashboard/transactions remain accessible regardless of non-core feature policy.
9. Invitation/login regression remains normal.
10. Mobile/desktop visual smoke test for System Maintainer and Clinic chat.

## Rollback

No DB rollback is needed. Restore the exact parent candidate or revert the changed files listed in `CLINIC_EDU_SYSTEM_MAINTAINER_P1_PATCH_MANIFEST.json`.
