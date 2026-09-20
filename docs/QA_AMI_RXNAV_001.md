# QA — AMI-RXNAV-001

Date: 2026-08-27  
Status: **PASS candidate — NOT DEPLOYED**

## Parent checkpoint

`HCMS_AMI_OPENMEDCALC_001_PASS_CANDIDATE_2026-08-27.zip`  
SHA-256: `ec45d108859fb3c0bd3b2ce86785f554dc10c763b9d48c880c753a13ca8152b5`

## Scope

Official NLM RxNorm API only: `/REST/rxcui.json` followed sequentially by `/REST/rxcui/{rxcui}/properties.json`. V1 normalizes a drug name to RxCUI, canonical name, synonym, and term type. Universal interaction checking is explicitly disabled.

## Automated gate

- Harness files: 16/16 PASS.
- Assertions/checks: 529/529 PASS.
- AMI-RXNAV-001 isolated harness: 25/25 PASS.
- Cumulative NCBI, OpenMedCalc, MedlinePlus, provider, privacy, Owner Library, OBS UX, and Storage regression: PASS.

Cases cover sanitization, empty/oversized/sensitive query, minimum drug-name extraction, interaction-scope rejection, duplicate RxCUI, zero results, official sequential endpoints, 429, timeout, malformed JSON/search/properties, deterministic RxCUI rendering, failure isolation/no invented RxCUI, local coexistence, no frontend transport/secret, and AI-provider separation.

## Live upstream probe

Synthetic term `metformin` returned RxCUI `6809`, canonical name `metformin`, term type `IN`: PASS. No user data was used.

## Not tested

- Real user medication list.
- Drug-drug interaction checking (out of scope/disabled).
- Production concurrency, deployment, and live UI/provider synthesis.

## Rollback

Restore parent checkpoint SHA-256 `ec45d108859fb3c0bd3b2ce86785f554dc10c763b9d48c880c753a13ca8152b5`.

