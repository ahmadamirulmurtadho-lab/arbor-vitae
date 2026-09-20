# CHANGE — AMI-EVIDENCE-ORCHESTRATION-011

Date: 2026-08-31
Status: Candidate / not deployed

## Problem

Medical integrations were individually functional but lacked one canonical-first decision layer. MedlinePlus could be called even when local canonical evidence was already sufficient, while PubMed/OpenMedCalc/RxNorm/openFDA were mostly explicit-command tools and there was no verified `OFFER_ENRICHMENT` state.

## Changes

- Added `worker/ami-evidence-orchestrator.js`.
- Added claim-aware canonical sufficiency states.
- Added `CANONICAL_ONLY`, `AUTO_ENRICH`, `OFFER_ENRICHMENT`, and `TOOL_REQUIRED` planning.
- Gated MedlinePlus by the orchestration plan while preserving explicit MedlinePlus requests.
- Added optional PubMed and OpenMedCalc offers without automatic tool execution.
- Added accepted-offer continuation for PubMed/OpenMedCalc using the prior conversation topic.
- Added safe medical-tool route override support.
- Added adaptive RxNorm drug-identity normalization path and tightened the query cleaner for generik/merek/brand wording.
- Reused existing current-search logic for freshness/guideline gaps.
- Added orchestration metadata to Ami provenance.
- Synchronized `/api/version` work package and build identity.

## Files changed

Functional:
- `worker/ami-evidence-orchestrator.js` (new)
- `worker/ami-medical-tool-router.js`
- `worker/ami-rxnav.js`
- `worker/index.js`
- `public/index.html` (build/cache identity only)
- `public/service-worker.js` (build identity only)

Tests/docs:
- `tests/AMI_EVIDENCE_ORCHESTRATION_011_harness.mjs` (new)
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- this change record
- QA record

## Risk controls

- No multi-API fan-out by default.
- Default external medical enrichment budget remains one tool per ordinary turn.
- No tool offer is represented as an executed tool result.
- Existing provenance/fail-closed contracts remain authoritative.
- No database/Auth/RLS/R2/provider-credential changes.

## Rollback

Restore exact parent:
`ACMS_LAUNCH_FINALIZATION_010_AMI_ACCURACY_CANDIDATE_2026-08-31.zip`

SHA-256:
`58140221d88fecf33dbe95efc57fe3f8e77da0ddd3b6913b1dc53545698dc237`
