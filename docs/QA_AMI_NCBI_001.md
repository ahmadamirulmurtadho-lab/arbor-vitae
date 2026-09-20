# QA — AMI-NCBI-001

Date: 2026-08-27  
Status: **PASS candidate — NOT DEPLOYED**

## Parent

`HCMS_OBS_UX_001_CHAT_AMI_READABILITY_GENERAL_PROVIDER_TELEMETRY_RESET_CANDIDATE_2026-08-27.zip`  
SHA-256: `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`

Founder decision recorded: OBS-UX-001 SHA `22c87a...` is the accepted development baseline, **NOT DEPLOYED**.

## Dependency map

`companion-ami-chat.js` → `/api/companion-chat` → `worker/index.js` policy/merge → `ami-medical-tool-router.js` → `ami-ncbi.js` → NCBI ESearch + ESummary → normalized PubMed evidence → existing Ami evidence context → existing AI provider router for explanation.

NCBI is not registered in `AI_PROVIDER_IDS` and is not part of the Mistral/Gemini/Workers AI fallback chain.

## Automated gate

- Harness files: 14/14 PASS.
- Assertions/checks: 478/478 PASS.
- AMI-NCBI-001 isolated harness: 22/22 PASS.
- Syntax checks: `ami-ncbi.js`, `ami-medical-tool-router.js`, `worker/index.js`, `companion-ami-chat.js`, and NCBI harness PASS.
- Existing MedlinePlus: 49/49 PASS.
- AI Provider Router: 82/82 PASS.
- AI Provider Observability: 76/76 PASS.
- Privacy: 72/72 PASS.
- Owner Library: 59/59 PASS.
- OBS UX: 37/37 PASS.
- Storage 003A-R1: 13/13 PASS.

## Required NCBI cases

Query sanitization, empty query, oversized query, sensitive content, 429, timeout, malformed search/summary/JSON, no-key mode, API-key mode mock, citation normalization, duplicate PMID, local + NCBI coexistence, casual non-trigger, failure isolation, maintainer-only fixed probe, and no secret in public sources: PASS.

## Live upstream probe

Synthetic query: `hypertension systematic review`; no user data; no API key.  
Result: PASS, one normalized PMID, two sequential requests, `source_provider=ncbi_pubmed`.

## Not tested

- Live NCBI request with a real `NCBI_API_KEY`.
- Production traffic concurrency and production Cache API behavior.
- Deployment/Wrangler production dry-run.

## Rollback

Restore the exact parent ZIP SHA-256 `22c87a9bb63cb55303f907ba8eb96d9d47a473bdf4bf62b913ca78ecd1824ac7`. No schema, RLS, Auth, secret, or deployment rollback is required.

