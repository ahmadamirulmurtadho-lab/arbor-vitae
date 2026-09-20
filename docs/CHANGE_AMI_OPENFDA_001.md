# Change record — AMI-OPENFDA-001

Status: **PASS candidate — NOT DEPLOYED**  
Parent SHA-256: `974c6d9f47fdc613db86d2c14f85bdbc9849741681e799acfca316485ac44089`  
Candidate archive SHA-256: recorded in the external checkpoint manifest after packaging.

## Files changed

- `worker/ami-openfda.js` — official transport, strict sanitization, bounded response, dataset normalization, and deterministic regulatory warning.
- `worker/ami-medical-tool-router.js` — explicit `fda_public_data` intent and dataset-scoped evidence/tool context.
- `worker/index.js` — openFDA dataset boundary and deterministic result rendering.
- `tests/AMI_OPENFDA_001_harness.mjs` — isolated gate.
- This QA/change record.

## Security/privacy

Only a short sanitized drug/device term is sent. No name, email, account identifier, Health Profile, raw conversation, Treasury/transaction data, PIN, Personal Key, CryptoKey, or credential is sent or stored. `OPENFDA_API_KEY`, when configured, is read only from the Worker environment. No query or health result is added to general telemetry.

## Failure and interpretation policy

openFDA failure remains nonfatal and does not generate FDA data. FAERS results always retain a deterministic warning that a reported association is not proof of causality, incidence, or treatment guidance.

## Rollback

Restore the exact parent checkpoint above.

