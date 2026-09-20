# AI_PROVIDER_RESILIENCE_001C — QA Report

Date: 2026-08-23
Status: CANDIDATE / LOCAL STATIC+DETERMINISTIC QA PASS / LIVE MISTRAL PROBE PENDING
Parent baseline: PRIV-AI-001
Parent SHA-256: `5221dc90e4d56d80b159c56f83ca1024394e49b21dbf6d010aba87be1fa6bf04`

## Scope

`AI_PROVIDER_RESILIENCE_001C` adds a Mistral API adapter as a **shadow-only**, Administrator-maintained synthetic benchmark path. It does **not** enable Mistral for Fifi, Fafa, Dokter Ami, provider routing, or automatic failover.

## Files changed

- `worker/ai/providers/mistral.js` — new Mistral adapter.
- `worker/ai/provider-contract.js` — Mistral registry state becomes implemented shadow-only; chat/evidence marked adapter-ready pending live verification; HCMS tool-call parity remains unsupported; provider credential failure class added for future routing policy.
- `worker/index.js` — imports adapter, adds Administrator-only `/api/maintainer-mistral-probe`, updates provider registry execution state.
- `wrangler.jsonc` — adds non-secret `ACMS_MISTRAL_SHADOW_MODEL="mistral-small-2603"`.
- `tests/AI_PROVIDER_RESILIENCE_001C_harness.mjs` — new deterministic 001C harness.
- `tests/AI_PROVIDER_RESILIENCE_001B_harness.mjs` — forward-compatible lineage assertion only; runtime/feature assertions remain intact.

## Security/privacy invariants

- No Mistral API key is stored in source, `wrangler.jsonc`, ZIP, test fixtures, or documentation.
- Runtime key is read only from Worker secret `MISTRAL_API_KEY`.
- Endpoint is fixed to `https://api.mistral.ai/v1/chat/completions`; no caller-supplied upstream URL is accepted.
- Administrator synthetic probe accepts only a predefined `case_id`; arbitrary user prompts cannot be submitted through the probe endpoint.
- Synthetic probe response explicitly reports `user_data_sent:false`.
- Non-benchmark adapter calls require explicit external-processing authorization; otherwise fail closed with `CONSENT_REQUIRED`.
- HCMS tool-bearing requests and function-continuation steps fail closed with `PROVIDER_CAPABILITY_MISMATCH` until a later tool-parity work package.
- Gemini remains the only user route.
- Workers AI remains shadow-only.
- Mistral remains shadow-only.
- Provider router and automatic failover remain disabled.
- PRIV-AI-001 provider-neutral consent remains in force; no new provider was added to the consent allow-list in this package because `mistral` was already included in PRIV-AI-001.

## Model selection

Shadow model is pinned to `mistral-small-2603` for deterministic benchmarking. Model choice is not declared final for production. Production selection requires the planned benchmark/parity phase.

## Deterministic QA

- `AI_PROVIDER_RESILIENCE_001C_harness.mjs`: **67/67 PASS**.
- `AI_PROVIDER_RESILIENCE_001B_harness.mjs`: **59/59 PASS** after a test-only forward-compatible phase-lineage assertion.
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**.
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**.
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS**.
- `COMP_MULTI_001_compound_planning_harness.mjs`: **53/53 PASS**.
- `FIN_EQ_001_equity_actual_snapshot_harness.mjs`: PASS.
- JavaScript/module syntax scan: **145/145 PASS**.
- Credential literal scan: **0 hits**.

### Full historical harness comparison

The artifact environment currently produces many inherited historical harness failures unrelated to 001C. Therefore the candidate was compared directly with the exact parent under the same environment:

- Parent: 51 harness files → 19 PASS / 32 FAIL.
- Candidate: 52 harness files → 20 PASS / 32 FAIL.
- **New failing harness files introduced by 001C: 0.**
- New 001C harness: PASS.

This comparison is evidence of no additional harness-file regression in the artifact environment; it is not a substitute for live runtime regression.

## Artifact-environment limitation

`npm ci` did not complete within the artifact execution window, so Wrangler `dry-run` and live deployment are **not claimed** here. These must be run locally before deployment promotion.

## Required local/live QA before Founder promotion

1. Extract candidate to a short Windows path.
2. `npm.cmd ci`.
3. `npm.cmd run dry-run` and verify existing bindings plus `ACMS_MISTRAL_SHADOW_MODEL`.
4. Configure `MISTRAL_API_KEY` as a Cloudflare Worker secret; never paste the key into project files or chat logs.
5. Deploy only after dry-run review.
6. Run Administrator synthetic probes `indonesian_basic` and `evidence_basic` against `/api/maintainer-mistral-probe`.
7. Verify `status:200`, `ok:true`, `provider_id:"mistral"`, nonempty output, `route_enabled:false`, `mode:"shadow_only"`, `user_data_sent:false`.
8. Verify existing Workers AI shadow probe still passes.
9. Verify Dokter Ami/Fifi/Fafa still use the current Gemini production path.

## Rollback

Redeploy exact `PRIV-AI-001` parent ZIP with SHA-256 `5221dc90e4d56d80b159c56f83ca1024394e49b21dbf6d010aba87be1fa6bf04`. The `MISTRAL_API_KEY` secret may remain unused or may be removed separately after rollback; no database migration is involved.
