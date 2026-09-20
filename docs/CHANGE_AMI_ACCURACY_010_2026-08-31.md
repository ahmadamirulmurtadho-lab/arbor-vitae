# CHANGE — AMI-ACCURACY-010

Date: 2026-08-31
Status: Limited corrective candidate, not deployed

## Problem

Dokter Ami answered a hypertension classification question with a numeric threshold from one classification system while presenting MedlinePlus as the verified source, even though the MedlinePlus classification used a different Stage 2 threshold. The defect is broader than one hypertension number: model elaboration could fill a numeric gap while deterministic citation UI still displayed a retrieved source.

## Root cause

1. The Ami system contract allowed model elaboration after source retrieval without a hard deterministic check for clinical numeric claims.
2. Stage/grade terminology was not explicitly required to be guideline-disambiguated.
3. Citation rendering and structured MedlinePlus links were based on retrieved evidence presence, not whether the displayed numeric claim overlapped the source evidence.
4. MedlinePlus evidence was truncated to 900 characters even though normalized summaries can be much longer, increasing the chance that a classification table was retrieved but not exposed to the model.

## Changes

- Add clinical numeric extraction and evidence-overlap checks.
- Add a deterministic fail-closed guard for classification/numeric-sensitive queries when generated numeric values are unsupported by evidence.
- Current-turn Search execution is recognized as a verification path; an unexecuted/claimed search is not.
- Strengthen the Ami system prompt for evidence-bound numeric claims and guideline classification disambiguation.
- Expand MedlinePlus evidence claim window to 2400 characters.
- Filter numeric citation labels by claim support.
- Add output-aware MedlinePlus verified-link filtering on normal provider responses.
- Preserve the original two-argument `collectAmiVerifiedSourceLinks()` for deterministic medical-tool/runtime compatibility.

## Files

- `worker/index.js`
- `public/index.html` (build identity/cache-bust only)
- `public/service-worker.js` (build identity only)
- `tests/AMI_ACCURACY_010_harness.mjs`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- this change record / QA record / changed-file list

## Rollback

Restore exact parent:
`ACMS_LAUNCH_FINALIZATION_009_REFERRAL_PAYWALL_CANDIDATE_2026-08-31.zip`
SHA-256 `cdad29754d2a83f1436f9bbf1d309ffbe0e48ad68b7281701685640c117c2bdf`.
