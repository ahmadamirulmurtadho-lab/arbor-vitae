# AI_PROVIDER_RESILIENCE_001A-R1 — Premium Provider Slot Expansion

**Date:** 2026-08-23  
**Parent:** `AI_PROVIDER_RESILIENCE_001A` candidate SHA-256 `76f654da116a0e0918b4f1c8c2070e285fbf834b36da9850942270fe5bc2b7f4`  
**Official product baseline beneath parent:** `AMI_MEDLINEPLUS_001B`, live version `bb3a9444-9e08-4783-9e91-8cff3b7567c8`

## Founder request

Add reserved places for **OpenAI Premium** and **Gemini Premium** to the provider resilience architecture without activating routing, adding secrets, changing consent, or disturbing the existing Gemini production path.

## Architecture decision

The labels requested by Founder are preserved in the registry, but they are explicitly modeled as **paid developer-API slots**, not as reuse of consumer subscriptions.

- `gemini_premium` — Google Gemini family, `paid_api_slot`, planned/unverified, non-routable.
- `openai_premium` — OpenAI family, `paid_api_slot`, planned/unverified, non-routable.

A consumer Gemini/Google AI subscription is not treated as Gemini API paid-tier entitlement. A ChatGPT Plus/Pro/Business subscription is not treated as OpenAI API entitlement. The actual adapters, API credentials/billing verification, privacy consent, and routing remain future work.

## Runtime changes

1. `worker/ai/provider-contract.js`
   - registry revision `hcms.ai-provider-registry.v1.1`;
   - provider slots expanded from 4 to 6;
   - premium slots include provider family, service profile, billing scope, and subscription note;
   - premium slots intentionally report `configured=false`, `adapter_implemented=false`, `route_enabled=false`, `selectable_now=false` in 001A-R1;
   - current Gemini remains the only implemented/active route.
2. `worker/index.js`
   - maintainer provider-registry response identifies `AI_PROVIDER_RESILIENCE_001A_R1`;
   - execution-state explicitly reports `gemini_premium_slot_enabled:false` and `openai_premium_slot_enabled:false`.

## Explicit non-changes

- No OpenAI API call.
- No Gemini paid-tier routing.
- No `OPENAI_API_KEY` or new Gemini key added.
- No Wrangler binding/variable added.
- No provider router or failover enabled.
- No System Maintainer provider selection UI added yet.
- No change to Gemini direct production route.
- No change to Fifi/Fafa tools, Dokter Ami, MedlinePlus, Finance, Neon, Supabase, RLS, Auth, Owner-Blind, or database schema.
- `PRIV-AI-001` remains required before any new external provider may receive user content.

## QA

- `AI_PROVIDER_RESILIENCE_001A_R1`: **74/74 PASS**.
- `AMI_MEDLINEPLUS_001B`: **27/27 PASS**.
- `AMI_SOURCE_CONTEXT_001`: **26/26 PASS**.
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2`: **22/22 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1`: **16/16 PASS**.
- JavaScript syntax: **88/88 PASS** for `worker/**/*.js` + `public/assets/**/*.js`.
- `npm ci`: **TIMEOUT** in artifact environment; Wrangler dry-run not claimed.
- Deployment: **NOT PERFORMED**.

## Rollback

Restore `worker/ai/provider-contract.js` and `worker/index.js` from exact `AI_PROVIDER_RESILIENCE_001A` parent. Remove the R1 QA/release/manifest files. No database rollback is required.
