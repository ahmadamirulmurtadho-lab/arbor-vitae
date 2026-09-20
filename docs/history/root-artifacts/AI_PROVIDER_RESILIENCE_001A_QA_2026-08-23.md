# AI_PROVIDER_RESILIENCE_001A — QA Report

**Date:** 2026-08-23  
**Scope:** Canonical provider contract + capability registry only  
**Parent baseline:** `ACMS_HCMS_LANG_TITLE_BAKU_R2_FIN_EQ_001_R2_AMI_SOURCE_CONTEXT_001_AMI_MEDLINEPLUS_001A_R1_AMI_MEDLINEPLUS_001B_CANDIDATE_2026-08-23.zip`  
**Parent SHA-256:** `2d31ff9f1d504e2ea9be625d5dd3251e14ec70e640e399e97ecf7dac65b2fb68`  
**Parent live deployment evidence:** `Current Version ID: bb3a9444-9e08-4783-9e91-8cff3b7567c8`  
**Founder status:** AMI_MEDLINEPLUS_001B already ACC as official baseline before this work package.

## Objective

Create the provider-neutral contract that future HCMS provider adapters and router must obey, without changing the current Gemini execution path or activating failover. This phase is intentionally architectural and observable only.

## Runtime Changes

### `worker/ai/provider-contract.js` — NEW

Adds:

- `hcms.ai-provider-contract.v1` canonical request/result envelope.
- `hcms.ai-provider-registry.v1` registry with four provider identities:
  - Gemini
  - Cloudflare Workers AI
  - Mistral
  - Local deterministic engine
- Explicit capability states: current, partial current, planned/unverified, unsupported.
- Per-app requirements:
  - Fifi: `chat + tool_call`
  - Fafa: `chat + tool_call`
  - Dokter Ami: `chat + evidence_context`
- Compatibility gate that rejects providers whose adapter is not implemented or whose required capabilities are not current.
- Deterministic failover error classifier.
- Failover allow-list restricted to availability/capability failures.
- Failover block-list for safety, consent, authentication, entitlement, validation, step-up, strong confirmation, and execution gates.
- Provider registry exposes configuration booleans only; secret values are never returned.

### `worker/index.js` — MODIFIED

Adds only observability/wiring for the contract:

- `/api/companion-status` gains `provider_contract` summary.
- New administrator-only read endpoint:
  - `GET /api/maintainer-provider-registry`
- Endpoint explicitly reports:
  - current direct Gemini path remains active;
  - provider router disabled;
  - fallback execution disabled;
  - Workers AI adapter disabled;
  - Mistral adapter disabled;
  - local router adapter disabled.

The existing `/api/companion-chat` Gemini call remains unchanged and still calls Google Interactions directly.

## Security / Privacy / Control Assertions

- No new provider receives user data in 001A.
- No Cloudflare Workers AI binding added.
- No Mistral API secret/configuration added to Wrangler.
- No provider selection/failover executes.
- No provider-shopping can bypass safety, consent, auth, feature entitlement, strong-confirmation, or step-up gates.
- Fifi/Fafa mutation ownership remains browser-authorized ACMS tools.
- Existing Gemini-specific consent remains unchanged; therefore non-Gemini routing is **not permitted to activate** until a separate provider-neutral consent/disclosure corrective (`PRIV-AI-001`) is approved and implemented.
- No service-role credential introduced.

## Primary QA

`tests/AI_PROVIDER_RESILIENCE_001A_harness.mjs`

**Result: 57/57 PASS**

Coverage includes:

- deterministic provider IDs/versioning;
- no secret exposure;
- provider adapter/routing states;
- Fifi/Fafa/Ami capability requirements;
- compatibility behavior;
- availability-only failover eligibility;
- safety/auth/entitlement/confirmation gate non-bypass;
- canonical request envelope;
- canonical result envelope;
- Worker import/status/maintainer endpoint integration;
- current Gemini direct endpoint preservation;
- absence of Workers AI binding and Mistral Wrangler config.

## Targeted Regression Results

- `AMI_MEDLINEPLUS_001B`: **27/27 PASS**
- `AMI_MEDLINEPLUS_001A_R1`: **22/22 PASS**
- `AMI_SOURCE_CONTEXT_001`: **26/26 PASS**
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2`: **22/22 PASS**
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1`: **16/16 PASS**
- `FIN_EQ_001_R2`: **6/6 PASS**
- `CAPABILITY_UNBLOCK_001`: **PASS**
- JavaScript syntax: **90/90 PASS**
- Duplicate DOM IDs: **0**
- Missing local assets: **0**

### Inherited QA limitations (not introduced by 001A)

- `CLINIC_EDU_MAINTAINER_P1_harness.mjs`: **29/30 PASS** in both parent and candidate. The stale assertion still expects `amiSearchPolicy(body.input,memoryContext)` while the already-approved MedlinePlus baseline uses `effectiveMemoryContext`.
- `system_maintainer_am2_static_harness.mjs` and `ai_maintainer_am1_static_harness.mjs` contain an inherited fixed source-count assertion (`expected 69`, observed 71 already in the parent baseline).
- `system_maintainer_am2_worker_runtime_harness.mjs` could not run after `npm ci` timed out and Wrangler dependencies were unavailable in the artifact environment.
- `AM2_C2_fast_execution_harness.mjs` has an inherited stale assertion expecting `max_output_tokens:900`; the approved parent already uses a separate `1200` limit for Ami.

Parent-vs-candidate comparison confirms these are inherited rather than regressions caused by `AI_PROVIDER_RESILIENCE_001A`.

## npm / Wrangler

`npm ci`: **TIMEOUT in artifact environment**.  
Wrangler dry-run: **NOT RUN here**.  
Deployment: **NOT PERFORMED**.

Founder should use the established Windows PowerShell sequence:

```powershell
npm.cmd ci
npm.cmd run dry-run
npm.cmd run deploy
```

only after reviewing/accepting this candidate.

## Runtime QA After Deployment

Administrator/System Maintainer may read the new contract with:

`GET /api/maintainer-provider-registry`

Expected invariants:

- `work_package = AI_PROVIDER_RESILIENCE_001A`
- `contract.routing_mode = legacy_gemini_only`
- `contract.failover_active = false`
- `execution_state.current_provider_path = gemini_direct_unchanged`
- all new adapter/fallback flags remain `false`
- registry includes exactly four provider identities without returning any key/token/secret.

Normal Fifi/Fafa/Dokter Ami responses should remain behaviorally unchanged because no router/failover is active in 001A.

## Rollback

Restore:

- `worker/index.js` from the exact parent baseline;
- remove `worker/ai/provider-contract.js`.

No database, RLS, Supabase, storage, or data rollback is required.
