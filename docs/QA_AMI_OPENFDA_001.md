# QA — AMI-OPENFDA-001

Date: 2026-08-27  
Status: **PASS candidate — NOT DEPLOYED**

## Parent checkpoint

`HCMS_AMI_RXNAV_001_PASS_CANDIDATE_2026-08-27.zip`  
SHA-256: `974c6d9f47fdc613db86d2c14f85bdbc9849741681e799acfca316485ac44089`

## Scope

Official HTTPS openFDA API with three bounded V1 datasets: public drug labeling, public FAERS adverse-event reports, and public device 510(k) records. `OPENFDA_API_KEY` is optional and server-side only. Bulk dataset download is disabled.

## Automated gate

- Active harness files: 17/17 PASS.
- Assertions/checks: 558/558 PASS.
- AMI-OPENFDA-001 isolated harness: 29/29 PASS.
- Cumulative NCBI, OpenMedCalc, RxNorm, MedlinePlus, provider router/observability, privacy, active Owner Library, OBS UX, and Storage regression: PASS.
- Owner Library integrity: 5,313/5,313 files unchanged; 0 hash differences from the Founder baseline.

Cases cover empty/oversized/broad/sensitive query rejection, minimum query extraction, explicit-only routing, three dataset normalizers, bounded results/body, no-key/key request modes, 403, 404/zero result, 429/daily-limit class, timeout, malformed response, nonfatal failure, local-evidence coexistence, no client secret, AI-provider separation, and deterministic FAERS non-causality warning.

The legacy `AMI_OWNER_LIBRARY_RUNTIME_001A_harness.mjs` was not counted because its fixed expectations describe a superseded 136-source/17,561-page runtime. The current baseline has 373 Owner Library sources/60,785 page records; active `AMI_OWNER_LIBRARY_RUNTIME_001B*` harnesses pass 59/59. Existing expected behavior was not changed to satisfy the stale harness.

## Live upstream probes

Synthetic, no-key, read-only probes used no user data:

- drug label `metformin`: PASS, 3 bounded results (392 reported total);
- FAERS drug event `aspirin`: PASS, 3 bounded results (617,935 reported total);
- device 510(k) `pacemaker`: PASS, 3 bounded results (185 reported total).

## Not tested

- `OPENFDA_API_KEY` against a real key/account; key mode was mock-tested only.
- Production concurrency, daily limit exhaustion, deployment, and live UI/provider synthesis.
- Causality, incidence, or treatment conclusions from FAERS (explicitly prohibited by the contract).

## Rollback

Restore parent checkpoint SHA-256 `974c6d9f47fdc613db86d2c14f85bdbc9849741681e799acfca316485ac44089`.

