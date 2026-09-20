# Change record — AMI-RXNAV-001

Status: **PASS candidate — NOT DEPLOYED**  
Parent SHA-256: `ec45d108859fb3c0bd3b2ce86785f554dc10c763b9d48c880c753a13ca8152b5`  
Candidate archive SHA-256: recorded in the external checkpoint manifest after packaging.

## Files changed

- `worker/ami-rxnav.js` — canonical RxNorm transport, sanitization, normalization, and deterministic identity block.
- `worker/ami-medical-tool-router.js` — `drug_normalization` intent and identity-only evidence/tool context.
- `worker/index.js` — RxNorm failure/canonical instructions and deterministic result rendering.
- `tests/AMI_RXNAV_001_harness.mjs` — isolated gate.
- This QA/change record.

## Security/privacy

Only one sanitized drug name is sent. No name, email, account identifier, Health Profile, raw conversation, finance data, or credential is sent or logged. RxNorm requires no API key.

## Failure policy

Failure or no-match never generates an RxCUI. Dokter Ami may continue with other available evidence/provider explanation but is instructed not to invent drug identity.

## Rollback

Restore the exact parent checkpoint above.

