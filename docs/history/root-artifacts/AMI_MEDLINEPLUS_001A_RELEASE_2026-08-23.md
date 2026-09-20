# AMI_MEDLINEPLUS_001A — Candidate Release Note

## Purpose

Prepare the first MedlinePlus integration layer for Klinik Dokter Ami without changing current chat answers. The patch adds an isolated, administrator-testable MedlinePlus adapter that only accepts sanitized medical concepts, normalizes official NLM health-topic responses, and caches public results.

## Why this is separated from 001B

Connecting MedlinePlus directly into Dokter Ami in the same patch would make it difficult to distinguish adapter/network/parser failures from evidence-ranking or citation failures. 001A therefore proves the external boundary first. `AMI_MEDLINEPLUS_001B` may consume the adapter only after live runtime verification.

## Files affected

- **NEW:** `worker/ami-medlineplus.js`
- **MODIFIED:** `worker/index.js`
- **NEW TEST:** `tests/AMI_MEDLINEPLUS_001A_harness.mjs`
- documentation/manifest only otherwise.

## Security and privacy boundary

The external MedlinePlus request is intended to contain only a short medical concept. The adapter rejects common personal identifiers and long conversational input. No MedlinePlus API key exists or is needed. No user-specific MedlinePlus response is persisted to Neon/Supabase/R2; the optional cache contains only normalized public-topic results keyed by the sanitized concept.

## Deployment

**Not performed.** Follow the established ACMS PowerShell flow only after Founder chooses to deploy:

`npm.cmd ci` → `npm.cmd run dry-run` → if PASS, `npm.cmd run deploy`.

## Next dependency

`AMI_MEDLINEPLUS_001B` — merge verified MedlinePlus evidence into the existing Dokter Ami evidence/citation pipeline while preserving Transparent/Hybrid/Generic/Off source behavior and turn-context isolation.
