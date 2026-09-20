# ACMS / HCMS — CLINIC EDU + SYSTEM MAINTAINER P1

Date: 2026-08-22
Status: CANDIDATE FOR FOUNDER LOCAL DRY-RUN + RUNTIME QA
Parent: CORR_AMI_CLINIC_KB_001_R1_NATURAL_SOURCE_LEAD

## Purpose

Implements the Founder-approved expansion of Dokter Ami from a wellness-only experience into a medical-learning companion, while preserving clinical-action safeguards and source integrity. Also implements the mandatory System Maintainer P1 account-policy control plane for non-core features and Clinic citation presentation.

## Included decisions

- CLINIC-EDU-212 — Medical Education Depth Expansion
- CLINIC-RESEARCH-213 — Gemini Controlled Knowledge Elaboration
- CLINIC-CITE-214 — Reversible Citation Policy & Provenance Layer
- SYSTEM-MAINTAINER-P1 — Per-account non-core feature control

## Citation modes

- `generic` — generic Ami reference wording, default
- `transparent` — true available source labels
- `hybrid` — generic lecture attribution plus explicit eligible references
- `off` — suppress detailed citation display; external-search use is still disclosed when it actually occurs

Citation display does not alter internal provenance. No source claim may be generated unless the corresponding evidence/search was actually used.

## Account policy scope

Controllable: Fifi, Fafa, Dokter Ami, Klinik, Musik.

Core Treasury/finance is intentionally excluded from free disable/pause controls.

Administrative mutation contract: preview → recent step-up authentication → exact `ACC ACCOUNT POLICY` → execute → audit log.

## Database / RLS

No database migration. No RLS change. Existing database files are preserved.

## Security / privacy

- No service-role key introduced.
- Invitation implementation remains byte-identical to the frozen contract.
- Feature-policy read is fail-closed server-side when storage certainty is unavailable.
- Lecturer/source identities used by transparent mode are held server-side rather than in the public Clinic KB JSON.

## QA

Targeted current-contract harness: 30/30 PASS.
Syntax: 9/9 changed JS files PASS `node --check`.
Compatible regressions include UX Classic 18/18, capitalization 21/21, Remove Radio 17/17, Music 26/26, Inline Personalization 21/21, BG Alarm Push 17/17, Capability Unblock PASS, Invitation Finalization PASS.

Historical hard-source-only Clinic harnesses contain superseded expectations and are not the release gate for this Founder-approved policy change. See the QA report for exact details.

## Sandbox limitation

Wrangler dry-run is NOT verified. The sandbox dependency install left empty partial dependency directories, and `npm run dry-run` returns `wrangler: not found`. Founder/local verification must run `npm.cmd ci` before `npm.cmd run dry-run`.

## Runtime test minimum

Verify natural Ami responses for local-only, search-only, mixed local+search, and no-source/no-search turns; verify no false attribution; verify System Maintainer preview/step-up/ACC/apply/persistence; pause and restore a non-core feature; verify Clinic versus Dokter Ami separation; verify core finance remains available; smoke-test invitation/login and mobile/desktop.

## Rollback

Restore the exact parent candidate or revert files listed in `CLINIC_EDU_SYSTEM_MAINTAINER_P1_PATCH_MANIFEST.json`. No DB rollback required.
