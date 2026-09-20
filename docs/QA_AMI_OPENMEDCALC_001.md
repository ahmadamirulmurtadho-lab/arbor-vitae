# QA — AMI-OPENMEDCALC-001

Date: 2026-08-27  
Status: **PASS candidate — NOT DEPLOYED**

## Parent checkpoint

`HCMS_AMI_NCBI_001_PASS_CANDIDATE_2026-08-27.zip`  
SHA-256: `89aef5248651253fa170cd2be89041e7f37e5c32064880a80a96c165bd1da73f`

## Verified upstream contract

Official OpenAPI `https://api.openmedcalc.org/openapi.json`, title `OpenMedCalc API`, version `0.1.0`, was retrieved during audit. Active POST paths were `/meld`, `/meld-na`, `/caprini-vte`, `/wells-dvt`, and `/psi-port`. V1 intentionally enables only `meld`, `meld_na`, and `wells_dvt`; no calculator ID is invented.

## Automated gate

- Harness files: 15/15 PASS.
- Assertions/checks: 504/504 PASS.
- AMI-OPENMEDCALC-001 isolated harness: 26/26 PASS.
- Cumulative NCBI + inherited regression: PASS.
- Syntax: OpenMedCalc module, medical tool router, Worker, and harness PASS.

Required cases include input allowlist/ranges, incomplete inputs, unsupported calculator, 429, 422, timeout, malformed JSON/result, failure isolation, exact upstream number preservation, deterministic canonical result block, educational warning, no automatic Health Profile, minimum request body, no public endpoint/secret, and separation from AI provider registry.

## Live upstream probe

Synthetic MELD input only: dialysis false, creatinine 1.0, bilirubin 1.0, INR 1.0.  
Result: PASS; upstream returned canonical score `6`. No user or production health data was used.

## Not tested

- Real user/patient calculation.
- Caprini VTE and PSI/PORT (not enabled in V1).
- Production concurrency, deployment, and live UI/provider synthesis.

## Rollback

Restore parent checkpoint SHA-256 `89aef5248651253fa170cd2be89041e7f37e5c32064880a80a96c165bd1da73f`. No database, Auth, RLS, secret, or deployment state changed.

