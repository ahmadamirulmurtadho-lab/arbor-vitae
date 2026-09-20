# AI_PROVIDER_RESILIENCE_001B — QA Report

**Date:** 2026-08-23  
**Finding IDs:** `ARCH-AIP-004`, `PRIV-AIP-005`, `SEC-AIP-006`, `QA-AIP-007`

## Scope

Validate a Cloudflare Workers AI adapter and binding while keeping it shadow-only, non-routable, non-failover, and isolated from real Companion/user traffic.

## ARCH-AIP-004 — Workers AI adapter foundation

**Status:** PASS (static/deterministic)  
**Priority:** High

Verified:
- Workers AI binding declared as `AI` in `wrangler.jsonc`.
- Adapter exists at `worker/ai/providers/cloudflare-workers-ai.js`.
- Registry advances to `hcms.ai-provider-registry.v1.2`.
- Adapter state is `implemented_shadow_only`.
- Routing state is `maintainer_synthetic_probe_only_001b`.
- Adapter remains `route_enabled=false` and `selectable_now=false`.
- Gemini remains the only provider with an enabled route.

## PRIV-AIP-005 — No user traffic before provider-neutral consent

**Status:** PASS  
**Priority:** Critical gate before future activation

The adapter fails closed with `CONSENT_REQUIRED` for non-benchmark calls unless `external_processing_authorized=true` is explicitly supplied by a future authorized router.

The current Worker does not supply that authorization from `/api/companion-chat` and does not call the adapter from Companion chat at all.

The Administrator probe:
- accepts only fixed `case_id` values;
- sends hard-coded synthetic data;
- reports `user_data_sent:false`;
- uses `benchmark_only:true`.

Therefore 001B can validate binding/inference without silently expanding the existing Gemini consent to a new external provider.

## SEC-AIP-006 — Tool/mutation containment

**Status:** PASS  
**Priority:** Critical

Workers AI tool-call parity is not enabled in 001B. The adapter rejects:
- canonical requests containing `tools`;
- function-call/function-result continuation steps.

The rejection happens before `env.AI.run()`. This prevents the new adapter from participating in Fifi/Fafa mutation planning before tool-call semantics, confirmation gates, and duplicate-mutation protection are verified.

## QA-AIP-007 — Canonical normalization and failure mapping

**Status:** PASS

The deterministic harness verifies:
- canonical request → Workers AI `messages` conversion;
- evidence serialization;
- `max_tokens` cap and non-streaming mode;
- normalized output into `hcms.ai-provider-contract.v1`;
- `PROVIDER_NOT_CONFIGURED` on missing binding;
- `PROVIDER_MALFORMED_RESPONSE` on invalid upstream output;
- HTTP/rate-limit-like 429 → `PROVIDER_RATE_LIMIT`;
- contract mismatch → non-failover `CONTRACT_MISMATCH`;
- no secrets exposed in public registry/adapter status.

## Harness results

`node tests/AI_PROVIDER_RESILIENCE_001B_harness.mjs`

**59/59 PASS**

Regression:
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**.
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS**.
- `FIN_EQ_001_equity_actual_snapshot_harness.mjs`: **PASS**.
- JavaScript syntax: **91/91 PASS**.

Historical 001A-R1 harness is now intentionally stale: **67/74 PASS**, 7 failures, all caused by assertions that must change in 001B (registry v1.1, adapter unimplemented, no AI binding, phase label 001A-R1). No unrelated regression was identified from those failures.

## Environment limitation

`npm ci` timed out in the artifact environment. Therefore:
- Wrangler dry-run is **NOT RUN / NOT CLAIMED**;
- live Workers AI binding inference is **NOT RUN / NOT CLAIMED**;
- deployment is **NOT PERFORMED**.

## Decision recommendation

**ACCEPT AS CANDIDATE FOR FOUNDER DRY-RUN + LIVE SYNTHETIC PROBE.**

Do not enable real user routing or fallback after probe PASS. `PRIV-AI-001` and subsequent routing/tool-parity work remain mandatory before any user content is processed by Workers AI.
