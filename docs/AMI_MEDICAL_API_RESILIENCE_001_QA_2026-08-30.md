# AMI-MEDICAL-API-RESILIENCE-001 — QA Record

Date: 2026-08-30  
Status: **CANDIDATE — NOT DEPLOYED**

## Provenance

- Input WIP checkpoint: `acms_special_ed_medical_api_repair_WIP_NOT_FOR_DEPLOY.zip`
- Verified WIP SHA-256: `3b839973472993208aa3f6076e49a68ade33b79e102f047feb84a5aa3acb9882`
- Checkpoint-declared direct approved parent: `acms_special_ed_chat_channel_conversion_001b.zip`
- Checkpoint-declared parent SHA-256: `632ea384793f65bbc7090038da92114b062025d7cf9481c1bba390b3a4921b64`
- Limitation: the direct-parent archive itself was not supplied to this environment, so the direct-parent byte diff could not be independently reproduced. The final continuation delta was instead verified against the exact WIP checkpoint.

## Continuation audit findings

1. The WIP helper retried every thrown exception, not only network/timeout failures. This could duplicate requests for application/programming exceptions.
2. PubMed search still forced publication-date ordering. NCBI's official ESearch documentation identifies `relevance` as PubMed Best Match/default relevance ordering, so topic queries should use `sort=relevance` rather than always prioritizing newest records.
3. NCBI retry delay inherited the shared 180 ms delay. In no-key mode that could exceed the existing 3 requests/second discipline during transient retry. NCBI now uses 340 ms without an API key and 110 ms with an API key.
4. Final non-2xx responses did not consistently preserve `attempt_count` into normalized adapter errors. This reduced usefulness of metadata-only observability.

## Changes made after WIP checkpoint

- `worker/ami-medical-http.js`
  - Retry only `TypeError`/network-class and `AbortError`/timeout transport failures.
  - Keep HTTP retry restricted to 500/502/503/504.
  - Never retry 400/403/404/422/429.
- `worker/ami-ncbi.js`
  - `sort=relevance` for PubMed ESearch.
  - NCBI-specific retry spacing compatible with existing key/no-key rate discipline.
  - Preserve `attempt_count` on final HTTP upstream failures.
- `worker/ami-openmedcalc.js`, `worker/ami-rxnav.js`, `worker/ami-openfda.js`, `worker/ami-medlineplus.js`
  - Preserve `attempt_count` on final HTTP upstream failures.
- `tests/AMI_MEDICAL_API_RESILIENCE_001_harness.mjs`
  - Added no-retry tests for 400/403/404/422/429, exactly-one retry for 503, and no retry for arbitrary application `Error`.
- `tests/AMI_NCBI_001_harness.mjs`
  - Added assertion that literature ESearch uses `sort=relevance`.

No referral/reward/payment/subscription/Auth/RLS/database/Treasury/transaction code was edited.

## Focused medical regression

- AMI Medical API Resilience: **14/14 PASS**
- AMI Medical Provenance: **59/59 PASS**
- NCBI: **22/22 PASS**
- OpenMedCalc: **26/26 PASS**
- RxNorm: **25/25 PASS**
- openFDA: **29/29 PASS**
- MedlinePlus 001A: **22/22 PASS**
- MedlinePlus 001B: **27/27 PASS**
- SATUSEHAT disabled skeleton: **12/12 PASS**

**Focused medical total: 236/236 PASS.**

## Provider / privacy regression

- AI Provider Router 001D: **82/82 PASS**
- AI Provider Observability 001E: **76/76 PASS**
- PRIV-AI-001: **72/72 PASS**

**Provider/privacy total: 230/230 PASS.**

## Owner Library

- `AMI_LIB_RUNTIME_001C`: **26/26 PASS**
- Owner Library corpus tree: **5,313 files**, byte-identical checkpoint vs final continuation.
- Historical `AMI_OWNER_LIBRARY_RUNTIME_001A_R2...`: **18/22 PASS**. The same four failures reproduce on the WIP checkpoint and are therefore **PRE-EXISTING / NO DELTA**.

## Protected referral/payment/subscription checks

- REFERRAL-001A: **30/30 PASS**
- REFERRAL-001B: **41/41 PASS**
- REFERRAL-001C + REWARD-PAYOUT-001A runtime: **48/48 PASS**
- REFERRAL/PAYOUT static integrity: **46/46 PASS**
- REWARD-PAYOUT R2 conditional: **5/5 PASS**
- PAY-RETENTION-001D: **47/47 PASS**
- PAY-RETENTION logic: **10/10 PASS**
- Historical SUBSCRIPTION-001C static: **44/48 PASS**, with the same four failures on the WIP checkpoint (**PRE-EXISTING / NO DELTA**).
- Dependency-backed subscription/reward runtime tests requiring `@neondatabase/serverless`: **NOT RUN** because `npm ci` did not complete in this restricted environment.

## Syntax / imports

- JavaScript/MJS syntax: **228/228 files PASS**.
- Relative static imports: **87/87 resolved**.

## Retry safety verification

- Network/timeout retry: maximum **2 total attempts**.
- HTTP retries: only **500, 502, 503, 504**.
- No retry: **400, 403, 404, 422, 429**.
- Arbitrary thrown application `Error`: **no retry**.
- NCBI retry spacing: **340 ms no-key / 110 ms keyed**.

## Privacy / telemetry

Verified selected harnesses and source inspection show medical transport telemetry records only bounded operational metadata such as attempt count, upstream status, and transport error class. No query/body field was added. No user UUID/email/Health Profile/Treasury/reward/payment data or secret is added to medical-tool telemetry.

## Official documentation verification

- NCBI ESearch: `https://www.ncbi.nlm.nih.gov/books/NBK25499/` — PubMed supports `pub_date`, `Author`, `JournalName`, and `relevance`; `relevance` corresponds to Best Match/default relevance ordering.
- OpenMedCalc: `https://api.openmedcalc.org/docs`.
- RxNorm API: `https://lhncbc.nlm.nih.gov/RxNav/APIs/RxNormAPIs.html` / service domain `https://rxnav.nlm.nih.gov`.
- openFDA drug labeling: `https://open.fda.gov/apis/drug/label/`.
- MedlinePlus Web Service: `https://medlineplus.gov/about/developers/webservices/`.

## Live probes

Synthetic/general live probes were attempted from the sandbox after the patch. Outbound fetch timed out for all tested medical upstreams, so these are **NOT TESTED (environment-blocked)** rather than product FAIL:

- NCBI exact PMID `35147913`: **NOT TESTED**
- PubMed `antibody-dependent enhancement dengue`: **NOT TESTED**
- PubMed `patofisiologi demam`: **NOT TESTED**
- OpenMedCalc Wells DVT: **NOT TESTED**
- RxNorm aspirin: **NOT TESTED**
- openFDA aspirin: **NOT TESTED**
- MedlinePlus fever: **NOT TESTED**

External first-party/web verification independently confirms PubMed PMID `35147913` is **Maribavir: First Approval**; this is reference evidence only, not a runtime PASS for the candidate.

## Build / deployment gate

- `npm ci`: **NOT COMPLETED** — timed out in the restricted environment; partial install was removed from the final package.
- `npm run dry-run`: **NOT COMPLETED** — `wrangler` unavailable because dependency installation did not complete.
- `npm run deploy`: **NOT RUN**.

A local Founder machine must rerun `npm ci`, `npm run dry-run`, then runtime smoke tests before deployment approval.

## Rollback

Rollback target is the checkpoint-declared direct approved parent `acms_special_ed_chat_channel_conversion_001b.zip`, SHA-256 `632ea384793f65bbc7090038da92114b062025d7cf9481c1bba390b3a4921b64`, or the verified WIP checkpoint for continuation-only rollback.

## Final status

**CANDIDATE — NOT DEPLOYED.**
