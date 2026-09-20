# ACMS MEDIA / VOICE / IMPORT 013 — FINAL RC1 REPORT

**Date:** 2026-09-10  
**Product:** ACMS v1.6.0-alpha5  
**Work package:** `MEDIA-VOICE-IMPORT-CORRECTIVE-013`  
**Build ID:** `ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910`  
**Status:** FINAL RC1 STATIC/REGRESSION PASS — NOT DEPLOYED

## 1. Purpose

Consolidate the complete Marathon 013 sequence into one release candidate while preserving the Founder-confirmed live 012 baseline until real deployment and post-deploy acceptance.

## 2. Included stages

### 013A — MEDIA-GALLERY
Companion Foto/Scan provides explicit Camera/Scan and Gallery routes while preserving the same canonical vision pipeline, image MIME contract, consent path, provider path, 50 MB cap, and temporary-media behavior.

### 013B — VOICE-TRANSCRIPT-PREFERENCE
Voice defaults to STT preview/edit before send. User may persistently skip preview; successful STT can auto-send through the canonical text sender. Failed send or empty transcript cannot silently lose content.

### 013C — COMP-PERSONA-IMPORT
Fifi/Fafa imported chat is treated as prior real-conversation context. Exact/near-exact history and historical language/style can outrank generic persona style when relevant. Fifi and Fafa imports remain isolated. Imported data is context, not system instruction.

### 013D — COMP-PERSONA NATIVE IDENTITY
Fifi and Fafa speak as their own native personas without routinely announcing technical implementation labels. Explicit ontology questions remain truthful. Source-person impersonation remains prohibited. User-established scenes are entered naturally and maintained across turns without unnecessary meta-announcement.

## 3. Final packaging changes

Final RC1 itself adds no new feature behavior. It advances release identity and provenance:

- HTML build metadata -> Final RC1.
- Worker `ACMS_BUILD_ID` -> Final RC1.
- `/version` work package -> Marathon 013.
- Service worker release VERSION -> Final RC1.
- Deploy manifest/state/release documents reconciled.
- Successor regression harnesses added for historical tests whose only obsolete assertions are build/version literals.

## 4. Dependency decision

Founder explicitly decided to document the current upstream Cloudflare development-tool dependency warning, avoid a forced npm override, and continue finalization.

Dependency files are unchanged from Stage 013D:

- `package.json` SHA-256: `a7281cdbcbee912c5244b761333b47f4fd041953b0db4487e65013f14f39e2f8`
- `package-lock.json` SHA-256: `6648333e3b4cbb00d88d4b817e9159f92e893c399f0bcfe79e1a09f7ac6a727d`

Known chain:

`wrangler 4.126.0 → miniflare 5.20260825.0-alpha → sharp 0.35.2`

Classification: **KNOWN UPSTREAM DEV-TOOL WARNING / PRODUCTION EXPOSURE NOT CONFIRMED**.

No `overrides` entry was added.

## 5. Regression evidence

- 013A successor: **12/12 PASS**
- 013B: **16/16 PASS**
- 013C: **23/23 PASS**
- 013D: **19/19 PASS**
- Final RC contract: **11/11 PASS**
- PERF 012 successor/inheritance: **14/14 PASS**
- Corrective 006: **12/12 PASS**
- Registration Handoff: **11/11 PASS**
- Login Resilience: **PASS**
- Referral Paywall 009: **31/31 PASS**
- Referral 001B: **41 assertions PASS**
- Payment Retention: **47/47 + 10/10 PASS**
- Fifi correction routing: **20/20 PASS**
- Ami Medical Provenance: **59/59 PASS**
- Ami Medical Runtime: **13/13 PASS**

Static integrity:

- Production JS/MJS: **130/130 syntax PASS**
- Relative ESM imports: **48/48 resolved**
- DOM IDs: **899 unique / 0 duplicate**
- Local HTML refs: **181/181 valid**

## 6. Historical test provenance

Historical test files remain intact.

- Original 013A harness has a stale literal owner-version expectation after 013B took over the media owner; new successor gate verifies the complete 12/12 current contract.
- Original PERF 012 harness expects the historical 012 build identity; Final RC1 intentionally advances build identity, so a successor harness verifies the inherited 14/14 performance/auth contract.
- COMP_GUARD_001 retains the previously documented stale source-shape assertion.
- MEM_FIFI_001 remains 22/26, documented as pre-existing and not introduced by 013D/final packaging.

## 7. Database / privacy / security impact

- Database migration: none.
- RLS change: none.
- Auth contract change: none.
- Referral/Payment business-rule change: none.
- owner-blind/privacy architecture change: none.
- Provider credential change: none.
- Production data deletion: none.
- Forced dependency override: none.

## 8. Deployment evidence and remaining gate

Founder-machine evidence for exact Stage 013D parent:

`npm ci PASS → Wrangler 4.126.0 → 5,959 public assets read → wrangler deploy --dry-run PASS → no deployment.`

Final RC1 changes build identity/provenance files. Therefore the exact Final RC1 package still requires one fresh Founder-machine `npm ci` + `wrangler deploy --dry-run` before deployment.

**Final RC1 Wrangler dry-run:** NOT RUN / NOT CLAIMED PASS.  
**Deployment:** NOT RUN.  
**Post-deploy browser/mobile/provider regression:** NOT RUN.

## 9. Rollback

Immediate technical parent:

`ACMS_MEDIA_VOICE_IMPORT_013_STAGE_D_NATIVE_PERSONA_CANDIDATE_2026-09-10.zip`

SHA-256:

`eb18ba3335292bd735773bb1de68a3b0025fa8f9a561ade75bb9f7c0096871d1`

Production remains on live 012 until Founder explicitly deploys and accepts Final 013.

## 10. Next exact steps

1. Extract exact Final RC1 ZIP on Founder machine.
2. Run `npm ci` without `npm audit fix` and without dependency override.
3. Run `npx.cmd wrangler deploy --dry-run`.
4. If dry-run PASS, return evidence to the project.
5. Deployment only after explicit Founder instruction.
6. After deployment, verify `/version`, auth, registration, referral/payment, media gallery/camera, voice preview/auto-send, Fifi/Fafa import continuity, Fifi/Fafa native identity/scene behavior, Ami, mobile, desktop, print/PDF, and protected privacy/security paths as relevant.
7. Only then may Founder promote Final 013 to a new baseline.
