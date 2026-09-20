# AMI-MEDICAL-API-RESILIENCE-001 — Release Notes

Date: 2026-08-30  
Lifecycle: **CANDIDATE — NOT DEPLOYED**

## Purpose

Complete the interrupted medical API resilience/provenance corrective without adding new APIs or changing ACMS referral/reward/payment/subscription behavior.

## Functional changes

- Medical upstream retry remains bounded to two attempts and is now restricted to true transport failures or HTTP 500/502/503/504.
- 400/403/404/422/429 are not retried.
- PubMed topic search uses NCBI `relevance`/Best Match instead of forced publication-date sorting.
- NCBI retry timing respects existing key/no-key request discipline.
- Normalized upstream errors retain attempt-count diagnostics while telemetry remains metadata-only.

## Preserved behavior

- Exact PMID provenance and content-bound PubMed synthesis.
- Deterministic OpenMedCalc result ownership.
- Deterministic RxCUI ownership and honest no-match output.
- openFDA canonical dataset/record ownership and adverse-event non-causality warning.
- Bounded MedlinePlus XML processing.
- SATUSEHAT disabled pending official credentials.
- Referral, Reward, payout, payment, subscription/access, Auth/RLS, database, Treasury, transaction, provider identity, and Owner-Blind behavior unchanged.

## Deployment requirements

Before any deployment on the Founder machine:

1. Verify candidate SHA-256.
2. Run `npm ci`.
3. Run `npm run dry-run`.
4. Do not deploy if either command fails.
5. Run live smoke tests for NCBI exact PMID/search, OpenMedCalc, RxNorm, openFDA, and MedlinePlus.
6. Verify PMID `35147913` resolves to `Maribavir: First Approval`.
7. Confirm no regression in ACMS Reward/referral/payment/subscription.
8. Only then request Founder deployment approval.

## Rollback

Restore the checkpoint-declared direct parent SHA-256 `632ea384793f65bbc7090038da92114b062025d7cf9481c1bba390b3a4921b64` if the final candidate fails local dry-run or runtime smoke testing.

**NOT DEPLOYED.**
