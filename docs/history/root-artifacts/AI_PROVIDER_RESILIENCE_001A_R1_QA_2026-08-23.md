# AI_PROVIDER_RESILIENCE_001A-R1 — QA Report

**Date:** 2026-08-23  
**Finding IDs:** `ARCH-AIP-001`, `ARCH-AIP-002`, `PRIV-AIP-003`

## Scope

Validate the Founder-requested addition of disabled registry places for **Gemini Premium** and **OpenAI Premium** while preserving all 001A safety invariants and current Gemini runtime behavior.

## Verified findings

### ARCH-AIP-001 — Gemini Premium reserved slot

**Status:** PASS  
**Priority:** Medium / architectural readiness

Evidence from runtime contract:

- ID `gemini_premium` exists.
- Label `Gemini Premium` exists.
- Provider family `google_gemini`.
- Service profile `paid_api_slot`.
- Adapter is not implemented.
- Routing is disabled.
- It is not selectable.
- Existing `GEMINI_API_KEY` alone does not cause the premium slot to be treated as configured or paid.

### ARCH-AIP-002 — OpenAI Premium reserved slot

**Status:** PASS  
**Priority:** Medium / architectural readiness

Evidence from runtime contract:

- ID `openai_premium` exists.
- Label `OpenAI Premium` exists.
- Provider family `openai`.
- Service profile `paid_api_slot`.
- Adapter is not implemented.
- Routing is disabled.
- It is not selectable.
- No OpenAI secret or Wrangler configuration was added.

### PRIV-AIP-003 — Subscription/API boundary

**Status:** PASS  
**Priority:** High before activation

The registry explicitly states that consumer subscriptions are not API entitlement. This prevents System Maintainer or future routing logic from interpreting a ChatGPT or Gemini consumer subscription as permission/configuration for server API use.

## Harness result

`node tests/AI_PROVIDER_RESILIENCE_001A_R1_harness.mjs`

**74/74 PASS**

The harness covers:

- deterministic six-slot registry;
- premium-slot disabled state;
- provider-family/service-profile metadata;
- secret non-exposure;
- compatibility blocking;
- unchanged app capability requirements;
- non-bypass failover policy;
- canonical request/result compatibility;
- maintainer observability;
- no OpenAI/Mistral/Workers-AI Wrangler config;
- current Gemini path preservation.

## Regression results

- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**.
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS**.
- Syntax check: **88/88 JS files PASS**.

## Environment limitation

`npm ci` timed out in the artifact environment, so Wrangler dry-run is **NOT RUN / NOT CLAIMED**. Deployment is **NOT PERFORMED**.

## Decision recommendation

**ACCEPT AS CANDIDATE WITH LIVE DRY-RUN/REGISTRY PROBE REQUIRED.**

This is a low-risk registry extension because both premium slots remain non-routable and no user content can reach them.
