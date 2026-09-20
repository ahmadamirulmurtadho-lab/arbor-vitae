# AMI-MEDICAL-API-RUNTIME-002 — QA Record

Date: 2026-08-30  
Status: **CANDIDATE — NOT DEPLOYED**

## Parent

- `acms_special_ed_medical_api_resilience_corrective_candidate_2026-08-30.zip`
- SHA-256: `0b0eb1a2c00002f94f3b4b36a73ea3de274d11fa7b4554a99bd8c3a99b1a1aa9`

## Runtime evidence

Founder runtime testing identified three actionable failures:

1. NCBI exact-PMID and ADE searches returned `NCBI_UNREACHABLE`.
2. RxNorm aspirin request with display instructions was locally rejected as `QUERY_TOO_BROAD`; a nonsense name reached transport but returned `RXNORM_UNREACHABLE`.
3. A model-written MedlinePlus Fever URL navigated to root `/fever.htm` and returned 404. The official health-topic page is currently `/fever.html`; MedlinePlus encyclopedia `.htm` pages remain valid.

OpenMedCalc `MISSING_PARAMETERS` for an incomplete Wells request was expected fail-closed behavior and is not a live-calculation PASS.

## Changes validated

- Exact user-style PubMed/RxNorm/openFDA query extraction.
- Final-host allowlist after redirect following for GET medical APIs.
- Foreign redirect rejection.
- MedlinePlus root health-topic `.htm` to `.html` canonicalization without altering encyclopedia `.htm`.
- MedlinePlus integrated into `ami_verified_source_links`.
- Model-generated official medical URLs/Markdown links neutralized before verified source rendering.
- Retry semantics preserved: max two attempts; no retry for 400/403/404/422/429.

## Test results

### Medical

- `AMI_MEDICAL_API_RUNTIME_002`: **13/13 PASS**
- `AMI_MEDICAL_API_RESILIENCE_001`: **17/17 PASS**
- `AMI_MEDICAL_PROVENANCE_001`: **59/59 PASS**
- `AMI_NCBI_001`: **22/22 PASS**
- `AMI_OPENMEDCALC_001`: **26/26 PASS**
- `AMI_RXNAV_001`: **25/25 PASS**
- `AMI_OPENFDA_001`: **29/29 PASS**
- `AMI_MEDLINEPLUS_001A`: **22/22 PASS**
- `AMI_MEDLINEPLUS_001B`: **27/27 PASS**

Active medical total: **240/240 PASS**.

- `AMI_SATUSEHAT_001`: **12/12 PASS**, disabled skeleton only.

### Protected regression

- AI Provider Router: **82/82 PASS**
- Provider Observability: **76/76 PASS**
- PRIV-AI: **72/72 PASS**
- Owner Library modern runtime: **51/51 PASS**
- Referral 001A: **30/30 PASS**
- Referral 001B: **41/41 PASS**

### Static

- JavaScript/MJS syntax: **229/229 PASS**
- Relative-import scan: **94 real relative imports resolved**. One regex-only hit was a source-code test string, not an import.

## Not tested

- Live NCBI, RxNorm, openFDA, OpenMedCalc, MedlinePlus after this patch: **NOT TESTED** because sandbox outbound DNS/network is unavailable.
- `npm ci`: timed out in restricted environment.
- `npm run dry-run`: not run because dependency installation did not complete.
- Browser/runtime UI after this R2 patch: requires Founder-machine validation.

## Risk / limitation

The redirect/final-host transport patch is a plausible corrective for the deployed `*_UNREACHABLE` state, but the actual upstream root cause cannot be declared confirmed until a live deployment test succeeds. Do not call NCBI/RxNorm/openFDA runtime PASS from synthetic harnesses alone.

## Rollback

Rollback to exact direct parent SHA `0b0eb1a2c00002f94f3b4b36a73ea3de274d11fa7b4554a99bd8c3a99b1a1aa9`. No database migration or data rewrite is involved.

## Deployment

**NOT DEPLOYED**
