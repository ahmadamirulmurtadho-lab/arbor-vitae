# QA — Dokter Ami Medical Evidence & Tool Layer Marathon

Date: 2026-08-27  
Status: **CUMULATIVE CANDIDATE — NOT DEPLOYED**

## Baseline verified

`HCMS_OBS_UX_001_CHAT_AMI_READABILITY_GENERAL_PROVIDER_TELEMETRY_RESET_CANDIDATE_2026-08-27.zip`  
SHA-256: `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`  
Founder decision: accepted development baseline, **NOT DEPLOYED**.

## Candidate chain

1. Baseline `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`.
2. AMI-NCBI-001 PASS candidate `89aef5248651253fa170cd2be89041e7f37e5c32064880a80a96c165bd1da73f`.
3. AMI-OPENMEDCALC-001 PASS candidate `ec45d108859fb3c0bd3b2ce86785f554dc10c763b9d48c880c753a13ca8152b5`.
4. AMI-RXNAV-001 PASS candidate `974c6d9f47fdc613db86d2c14f85bdbc9849741681e799acfca316485ac44089`.
5. AMI-OPENFDA-001 PASS candidate `c0ccea83fb1bf2c67c988973da4a4ebe55d025563724188f369839907b2b5689`.
6. SATUSEHAT disabled continuity skeleton; no PASS checkpoint because status is `WAITING_FOR_OFFICIAL_CREDENTIAL`.
7. Final cumulative candidate SHA-256 is recorded in the external output manifest after packaging.

## Active automated gate

| Harness | Result |
|---|---:|
| AMI-NCBI-001 | 22/22 |
| AMI-OPENMEDCALC-001 | 26/26 |
| AMI-RXNAV-001 | 25/25 |
| AMI-OPENFDA-001 | 29/29 |
| AMI-SATUSEHAT-001 disabled skeleton | 12/12 |
| AMI-MEDLINEPLUS-001A | 22/22 |
| AMI-MEDLINEPLUS-001B | 27/27 |
| AMI-LIB-RUNTIME-001C | 26/26 |
| AI-PROVIDER-ROUTER-001D | 82/82 |
| AI-PROVIDER-OBSERVABILITY-001E | 76/76 |
| AMI-OWNER-LIBRARY-RUNTIME-001B | 51/51 |
| AMI-OWNER-LIBRARY-RUNTIME-001B-WORKER | 8/8 |
| PRIV-AI-001 | 72/72 |
| COMP-GUARD-001 | 42/42 |
| OBS-UX-001 aggregate | 12/12 |
| OBS-UX-001 | 25/25 |
| STORAGE-003A-R1 bridge | 6/6 |
| STORAGE-003A-R1 frontend | 7/7 |
| **Total** | **570/570** |

Harness files: **18/18 PASS**. The legacy Owner Library 001A harness with fixed 136-source expectations is superseded and excluded; active 001B harnesses pass and Owner Library is byte/hash-identical to the Founder baseline.

## Static and integrity gate

- JavaScript/MJS syntax: 211/211 PASS.
- HTML IDs inspected: 806; duplicate IDs: 0.
- HTML local references inspected: 173; missing: 0.
- Static ES module imports inspected: 43; missing: 0.
- Public medical-secret name/value scan: 0 findings.
- Database files: 4/4 unchanged; 0 hash differences.
- Ami Owner Library: 5,313/5,313 files unchanged; 0 hash differences.
- Scoped source/document/test changes: 37 files; no removal of baseline files.

## Live synthetic upstream probes

No user data was sent.

- NCBI/PubMed no-key: PASS, bounded ESearch + ESummary, returned PMID `42058263` for synthetic literature terms.
- OpenMedCalc: PASS, audited MELD synthetic inputs returned canonical score `6`.
- RxNorm: PASS, synthetic `metformin` returned RxCUI `6809`, term type `IN`.
- openFDA no-key: PASS for drug label `metformin` (3 bounded results), FAERS `aspirin` (3), and device 510(k) `pacemaker` (3).
- SATUSEHAT: **NOT TESTED LIVE**; zero request paths exist.

## Security/privacy and observability

Medical tools are separate from AI-provider identity/fallback. Upstream calls receive only minimal sanitized terms or explicit calculator parameters. No raw chat, Health Profile auto-read, name/email/user UUID, Treasury/transaction data, PIN, Personal Key, CryptoKey, or credential is sent. Optional NCBI/openFDA keys stay in Worker environment bindings. Per-response metadata uses namespace `ami-medical-tool-observability` and contains only tool/intent, called/ok/error class, latency, and cache status; query/result content is not stored in general provider telemetry. No new persistent telemetry store was added.

## Not tested

- Real `NCBI_API_KEY` or `OPENFDA_API_KEY` accounts; configured-key behavior is isolated/mock tested.
- Production concurrency, sustained rate/daily-limit exhaustion, live UI/provider synthesis, and Wrangler dry-run.
- SATUSEHAT OAuth token/resource calls, because official credentials and Founder authorization were not supplied.
- Deployment and production secrets/configuration.

## Rollback

Restore the immediate parent SHA recorded by each work package, or restore the verified Founder baseline SHA `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`. No database rollback is needed because database files/schema were not changed.

