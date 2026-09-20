# Change record — AMI-OPENMEDCALC-001

Status: **PASS candidate — NOT DEPLOYED**  
Parent SHA-256: `89aef5248651253fa170cd2be89041e7f37e5c32064880a80a96c165bd1da73f`  
Candidate archive SHA-256: recorded in the external checkpoint manifest after packaging.

## Files changed

- `worker/ami-openmedcalc.js` — canonical audited calculator contracts, validation, upstream transport, normalization, and canonical renderer.
- `worker/ami-medical-tool-router.js` — `clinical_calculation` routing and normalized tool context/evidence.
- `worker/index.js` — read-only tool context in Ami prompt and deterministic canonical result rendering.
- `tests/AMI_OPENMEDCALC_001_harness.mjs` — isolated gate.
- `tests/AMI_MEDLINEPLUS_001B_harness.mjs` — cumulative integration expectation only.
- This QA/change record.

## Security/privacy boundary

Only explicitly named calculator parameters are sent. Full Health Profile, identity, raw chat, history, finance data, and unrelated medical data are rejected or never selected. Calculation results are not written to general telemetry.

## Safety boundary

OpenMedCalc output is educational only / not for patient care. The upstream numeric result is canonical, is appended deterministically after model synthesis, and must not be recalculated by the model. If the tool is unavailable or inputs are incomplete, the model is instructed not to guess a score.

## Rollback

Restore the exact parent checkpoint above.

