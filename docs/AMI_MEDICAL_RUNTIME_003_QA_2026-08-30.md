# AMI-MEDICAL-RUNTIME-003 — QA Record

Date: 2026-08-30  
Status: **CANDIDATE — NOT DEPLOYED**

## Parent

- Candidate: `acms_special_ed_medical_api_runtime_002_candidate_2026-08-30.zip`
- SHA-256: `4dc6962ffa69d51f276700891dc8d77748ed9c8e80d130b93406d12e06cc8a6d`

## Verified runtime defects

1. `PMID` output-format mentions were mistaken for exact PMID lookup.
2. `Wells Score DVT` natural-language form bypassed the OpenMedCalc route, allowing an incorrect LLM-computed score.
3. General FAERS causality education unnecessarily attempted an openFDA query.
4. Explicit MedlinePlus requests did not reliably surface the structured verified clickable source.

## Fixes

### NCBI
- Exact PMID requires a numeric identifier.
- Direct malformed exact request remains fail-closed.
- Presentation/table mentions of `PMID` remain literature-search requests.
- Query extraction covers the two Founder runtime prompts.

### OpenMedCalc
- Router and extractor recognize `Wells Score/Skor/Criteria/Kriteria DVT`.
- Bounded natural-language parsing maps audited Wells DVT booleans only.
- `lainnya/sisanya tidak` fills only missing fields with false.
- `diagnosis alternatif tidak lebih mungkin` maps to `alternative_diagnosis_as_likely=false`.
- Numeric score remains upstream canonical.

### openFDA
- General adverse-event causality question returns deterministic safety policy.
- No upstream fetch is performed for that conceptual question.

### MedlinePlus
- Explicit MedlinePlus request with verified evidence uses deterministic output.
- Clickable source continues through `ami_verified_source_links` and existing safe DOM anchor rendering.

## Test evidence

- `AMI_MEDICAL_RUNTIME_003_harness.mjs`: **13/13 PASS**.
- `AMI_MEDICAL_API_RUNTIME_002_harness.mjs`: **13/13 PASS**.
- `AMI_MEDICAL_PROVENANCE_001_harness.mjs`: **59/59 PASS**.
- `AMI_MEDICAL_API_RESILIENCE_001_harness.mjs`: **17/17 PASS**.
- `AMI_NCBI_001_harness.mjs`: **22/22 PASS**.
- `AMI_OPENMEDCALC_001_harness.mjs`: **26/26 PASS**.
- `AMI_RXNAV_001_harness.mjs`: **25/25 PASS**.
- `AMI_OPENFDA_001_harness.mjs`: **29/29 PASS**.
- `AMI_MEDLINEPLUS_001A_harness.mjs`: **22/22 PASS**.
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**.
- Combined active medical: **253/253 PASS**.
- SATUSEHAT disabled: **12/12 PASS**.
- Provider Router + Observability + PRIV-AI: **230/230 PASS**.
- Referral 001A: **30/30 PASS**; Referral 001B: **41/41 PASS**.
- JavaScript/MJS syntax: **231/231 PASS**.
- Relative imports: **97/97 resolved**.

## Clinical rule cross-check

NICE two-level DVT Wells score confirms:
- each specified positive feature = +1;
- alternative diagnosis at least as likely as DVT = -2;
- therefore `alternative diagnosis tidak lebih mungkin` must not add points.

The Founder test case supplies four positive criteria and explicitly says the alternative diagnosis is not more likely; the canonical expected score for that input is **4**.

## Environment limitations

- `npm ci`: **NOT COMPLETED**; timed out in this restricted environment.
- `npm run dry-run`: **NOT COMPLETED** because dependencies were not installed.
- Live external medical API requests: **NOT TESTED from this environment**.

## Isolation / rollback

Only medical-runtime files and documentation/tests were changed. Referral/reward/payment/subscription/access, Auth/RLS, database, Treasury/transactions, Owner-Blind, provider identity, and SATUSEHAT activation remain untouched.

Rollback: restore the direct parent ZIP above.

## Deployment

**NOT DEPLOYED**
