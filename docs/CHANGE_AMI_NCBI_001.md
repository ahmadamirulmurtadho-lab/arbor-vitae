# Change record — AMI-NCBI-001

Status: **PASS candidate — NOT DEPLOYED**  
Parent SHA-256: `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`  
Candidate archive SHA-256: recorded in the external checkpoint manifest generated after packaging (an archive cannot contain its own stable hash).

## Files changed

- `worker/ami-ncbi.js` — canonical NCBI E-utilities owner.
- `worker/ami-medical-tool-router.js` — deterministic non-AI medical tool router.
- `worker/index.js` — imports, trigger policy, evidence merge, provenance, and Administrator-only fixed probe endpoint.
- `public/assets/companion-ami-chat.js` — transparent source catalogue label and cache version only.
- `public/index.html` — Ami asset cache marker.
- `tests/AMI_NCBI_001_harness.mjs` — isolated NCBI gate.
- Existing active harnesses — Windows path portability and accepted cache-token compatibility only.
- `docs/QA_AMI_NCBI_001.md` and this record.

## Security and privacy

Only a bounded, sanitized scientific query is sent. No raw chat, account identity, Health Profile, finance data, credentials, or secrets are sent or persisted. Optional NCBI credentials remain Worker environment bindings.

## Limitations

V1 retrieves ESearch PMIDs and ESummary metadata. Abstract fetching is disabled, so the model is explicitly forbidden from inferring study findings from metadata alone.

## Rollback

Restore the parent ZIP above. Database and deployment state are unchanged.

