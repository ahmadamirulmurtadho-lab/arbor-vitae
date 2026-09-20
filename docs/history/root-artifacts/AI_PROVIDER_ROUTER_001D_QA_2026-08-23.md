# AI_PROVIDER_ROUTER_001D — QA

Date: 2026-08-23  
Work package: `AI_PROVIDER_ROUTER_001D — Runtime Default + Ordered Failover Execution`  
Technical parent: `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A` (Founder declared LIVE PASS and instructed continuation to 001D)  
Parent candidate SHA-256: `ad471f4047eeeb902eef91db63c28f2fc59767db54927518568fe4233f7a423a`  
Parent live deployment: `749ae5c4-ecc2-4d34-93de-7ad2fc71eebe`

> Governance note: the last explicitly promoted canonical baseline before this work package is `AI_PROVIDER_RESILIENCE_001C`. `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A` is used here as the Founder-authorized technical parent after LIVE PASS; this document does not retroactively claim a baseline promotion that the Founder did not explicitly issue.

## Purpose

Turn the server-authoritative provider policy created by 001A into actual runtime behavior:

`default provider -> ordered fallback #1..#N`

The router must let the Founder test a selected provider as the real first responder while preserving automatic fallback for eligible provider availability/capability failures.

## Runtime contract implemented

- Provider registry: `hcms.ai-provider-registry.v1.3`
- Router: `hcms.ai-provider-router.v1`
- Routing mode: `policy_default_plus_ordered_failover`
- Failover: active
- Configured/routable external providers: Gemini, Cloudflare Workers AI, Mistral
- Reserved Gemini Premium and OpenAI Premium slots remain non-routable until separately implemented/configured.
- System Maintainer policy remains the server-authoritative source for default provider, ordered fallback, and allowed/revoked providers.

## Safety / privacy invariants

Fallback is allowed only for provider availability/capability classes such as rate limit, timeout/network, unavailable/not configured, upstream 5xx, malformed response, capability mismatch, or provider credential failure.

Fallback is blocked for safety/policy refusal, consent/auth/feature entitlement failure, account-policy uncertainty, validation/contract failure, step-up failure, strong confirmation, or action authorization failure. Provider fallback therefore cannot be used to bypass ACMS security or mutation gates.

Provider-neutral consent is checked before provider policy execution. Feature entitlement is checked before the router. Provider policy is read strictly and routing fails closed if policy cannot be verified.

Runtime telemetry written to private R2 contains only provider metadata (route, provider IDs, model, latency, status/error, fallback flag, capability requirements). It does not persist prompt, chat text, query, output text, transaction content, or user financial content.

## Tool / mutation boundary

Cross-provider tool-call parity is intentionally **not** claimed in 001D.

For Fifi/Fafa requests requiring ACMS tools or tool continuation:

1. the canonical request is marked tool-bearing;
2. Mistral and Workers AI fail closed with `PROVIDER_CAPABILITY_MISMATCH` before their upstream is called;
3. the router may fall back to Gemini, which remains the tool-capable provider;
4. actual mutation execution remains browser-authorized through the existing ACMS action/tool gates.

This prevents alternate providers from replaying mutation execution and preserves the existing strong-confirmation / step-up / action-plan behavior.

## App-specific fallback behavior

### Fifi

- General provider-preferred chat follows the configured default and ordered external fallback.
- If all eligible external routes fail and `local_deterministic` is the terminal fallback, the Worker returns `LOCAL_FALLBACK_REQUIRED`; Fifi then uses the existing browser-local ACMS Generic/canonical path.

### Fafa

- General chat follows the configured external route.
- `local_deterministic` is normalized out for Fafa in 001D because the current Fafa runtime does not have a proven full local fallback engine.
- If all permitted external providers fail, Fafa fails closed rather than falsely claiming a local route.

### Dokter Ami

- Evidence/context is prepared before provider selection so providers are compared against the same evidence boundary.
- If a turn requires Google Search/external-search capability, non-Gemini providers return capability mismatch and the ordered router may fall back to Gemini.
- Full-chat local fallback is not used after all external providers fail, per Founder decision that Dokter Ami local/canonical memory is not sufficient for full medical chat.

## Safe live-router probe

New Administrator-only endpoint:

`POST /api/maintainer-provider-router-probe`

Fixed synthetic cases only; no arbitrary prompt and no user data:

- `default_success`
- `eligible_failover`
- `blocked_safety`
- `local_terminal`

This lets runtime QA prove router behavior without invalidating real provider keys or forcing a production outage.

## Targeted QA

`tests/AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**

Verified areas include:

- default/fallback ordering and de-duplication;
- allowed/revoked filtering;
- eligible failover and blocked-gate behavior;
- thrown provider error normalization;
- Fifi local terminal semantics;
- registry v1.3 and provider routability;
- premium placeholders stay non-routable;
- Mistral/Workers production-route metadata;
- provider policy strict read and fail-closed behavior;
- consent and feature-gate ordering;
- Ami search-capability routing;
- tool-bearing Fifi/Fafa fallback to tool-capable route;
- Fafa/Ami local full-chat exclusion;
- privacy-safe R2 runtime telemetry;
- provider runtime display in System Maintainer;
- provider-neutral client readiness;
- actual-provider UI metadata;
- synthetic router probe restrictions;
- updated consent disclosure;
- cache-bust markers for changed runtime assets;
- production source credential literal scan.

## Related regression QA

- `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`: **38/38 PASS**
- `AI_PROVIDER_RESILIENCE_001C_harness.mjs`: **67/67 PASS**
- `AI_PROVIDER_RESILIENCE_001B_harness.mjs`: **59/59 PASS**
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**
- `COMP_MULTI_001_compound_planning_harness.mjs`: **53/53 PASS**
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS** (lineage assertion updated because 001D intentionally supersedes Dokter Ami full-chat local provider fallback)
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION_harness.mjs`: **63/63 PASS**
- JavaScript syntax: **94/94 PASS**
- Duplicate DOM IDs: **0**
- Missing local assets referenced by `public/index.html`: **0**
- Production credential literal scan: **0 hits**

Historical phase harnesses for 001B/001C/PRIV/Provider Control were updated only where later-phase 001D behavior legitimately supersedes earlier “router off / Gemini only” assertions. Historical safety, consent, adapter, and secret-protection assertions remain in place.

## Exact-parent full suite comparison

Comparison file: `AI_PROVIDER_ROUTER_001D_FULL_SUITE_COMPARISON.json`

- Exact technical parent harness files: **30 PASS / 53 total; 23 FAIL**
- Candidate harness files: **31 PASS / 54 total; 23 FAIL**
- New harness: `AI_PROVIDER_ROUTER_001D_harness.mjs` — **PASS**
- New failing harness files compared with exact technical parent: **0**
- Candidate inherited failing-harness set is exactly identical to the technical parent failing-harness set.

Therefore this work package introduces **no new failing harness file** relative to its exact technical parent.

## Environment limitation

`npm ci --ignore-scripts` was attempted in the artifact environment and timed out. `package.json` and `package-lock.json` are unchanged from the technical parent. Therefore this artifact does **not** claim Wrangler dry-run, deployment, live provider routing, or live failover PASS.

Local release gate remains:

1. `npm.cmd ci`
2. `npm.cmd run dry-run`
3. inspect all existing bindings/vars
4. deploy only after gate review
5. run live router probes and real app provider-selection QA

## Runtime QA required after deployment

Minimum:

1. System Maintainer shows Router **AKTIF** and Fallback **AKTIF**.
2. Existing Fifi policy remains Mistral -> Gemini -> Workers AI -> Local after load.
3. Fifi general provider-preferred question is actually answered by Mistral and runtime telemetry says Mistral.
4. Fixed `eligible_failover` router probe shows Mistral failure -> Gemini success.
5. Fixed `blocked_safety` router probe proves Gemini is **not** attempted after a safety refusal.
6. A Fifi tool/data request with Mistral default falls to Gemini without duplicate tool execution.
7. Dokter Ami uses configured default for ordinary evidence-based chat; search-required turns can fall to Gemini when needed.
8. Dokter Ami fails closed if all permitted external providers fail; no full-chat local medical fallback is claimed.
9. System Maintainer telemetry contains provider/latency/error metadata only, not user prompt/content.

## Status

**CANDIDATE / LOCAL TARGETED QA PASS / EXACT-PARENT REGRESSION CLEAN / NPM CI ARTIFACT TIMEOUT / WRANGLER DRY-RUN PENDING / NOT DEPLOYED / NOT BASELINE**
