# Change record — Dokter Ami Medical Evidence & Tool Layer Marathon

Status: **CUMULATIVE CANDIDATE — NOT DEPLOYED**

## Files changed from Founder baseline

New canonical owners:

- `worker/ami-medical-tool-router.js`
- `worker/ami-ncbi.js`
- `worker/ami-openmedcalc.js`
- `worker/ami-rxnav.js`
- `worker/ami-openfda.js`
- `worker/ami-satusehat.js` (disabled skeleton)

Integration/UI wiring:

- `worker/index.js`
- `public/assets/companion-ami-chat.js`
- `public/index.html`

New package harnesses:

- `tests/AMI_NCBI_001_harness.mjs`
- `tests/AMI_OPENMEDCALC_001_harness.mjs`
- `tests/AMI_RXNAV_001_harness.mjs`
- `tests/AMI_OPENFDA_001_harness.mjs`
- `tests/AMI_SATUSEHAT_001_harness.mjs`

Test portability/cache expectation updates without product-behavior changes:

- `tests/AI_PROVIDER_OBSERVABILITY_001E_harness.mjs`
- `tests/AI_PROVIDER_ROUTER_001D_harness.mjs`
- `tests/AMI_LIB_RUNTIME_001C_harness.mjs`
- `tests/AMI_MEDLINEPLUS_001B_harness.mjs`
- `tests/OBS_UX_001_harness.mjs`
- `tests/PRIV_AI_001_harness.mjs`
- `tests/STORAGE_003A_R1_bridge_harness.mjs`
- `tests/STORAGE_003A_R1_frontend_runtime_harness.mjs`

Documentation:

- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/PARENT_ACMS_FILE_MAP.md`
- Five individual QA records and five individual change records.
- This cumulative QA record and change record.

Total scoped changed/new files: **37**. Removed baseline files: **0**.

## Protected/unchanged

Database SQL/schema, RLS, Auth, Owner-Blind/Privacy Vault, Owner Library content, AI provider fallback policy, provider persistent observability, production secrets, and deployment state are unchanged.

## Candidate and rollback

The cumulative ZIP is a review artifact only. Its SHA-256 is stored beside it in the output manifest. Rollback uses the checkpoint chain in the cumulative QA record; the final fallback is the verified Founder baseline.

