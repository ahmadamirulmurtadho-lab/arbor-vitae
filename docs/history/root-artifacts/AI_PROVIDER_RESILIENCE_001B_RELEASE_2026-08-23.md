# AI_PROVIDER_RESILIENCE_001B — Cloudflare Workers AI Shadow Adapter

**Date:** 2026-08-23  
**Parent:** `AI_PROVIDER_RESILIENCE_001A-R1` candidate SHA-256 `59c4a253cfb74eec7f29645ab569deb83c15fd122ac5f2f44e0bf11c962fa98a`  
**Official product baseline beneath parent:** `AMI_MEDLINEPLUS_001B`, live version `bb3a9444-9e08-4783-9e91-8cff3b7567c8`

## Founder approval and scope

Founder approved `AI_PROVIDER_RESILIENCE_001A-R1` and requested the next phase `AI_PROVIDER_RESILIENCE_001B`.

001B implements a **Cloudflare Workers AI adapter in shadow-only mode**. It does not replace Gemini, does not enable provider failover, and does not send Companion/user traffic to Workers AI.

## Runtime changes

1. `worker/ai/providers/cloudflare-workers-ai.js` — **new**
   - adapter version `hcms.workers-ai-adapter.v1`;
   - converts canonical HCMS provider requests into Workers AI `messages` input;
   - supports text chat and evidence serialization for shadow testing;
   - rejects tool-bearing/function-continuation requests until tool parity is implemented;
   - requires provider-neutral external-AI authorization for non-benchmark traffic;
   - allows only explicit `benchmark_only` synthetic probes before `PRIV-AI-001`;
   - normalizes provider output into `hcms.ai-provider-contract.v1` results;
   - maps rate-limit/timeout/network/upstream/malformed-response errors into canonical provider error codes.
2. `worker/ai/provider-contract.js`
   - registry revision `hcms.ai-provider-registry.v1.2`;
   - Cloudflare Workers AI adapter state becomes `implemented_shadow_only`;
   - route remains disabled and provider remains non-selectable;
   - chat/evidence capabilities are marked `supported_adapter_unverified_live`, not production-verified;
   - tool calling remains `unsupported` in 001B;
   - provider summary phase becomes `AI_PROVIDER_RESILIENCE_001B`.
3. `worker/index.js`
   - imports the Workers AI adapter;
   - adds Administrator-only `/api/maintainer-workers-ai-probe`;
   - probe accepts only a fixed `case_id`, not arbitrary user prompt;
   - probe explicitly reports `user_data_sent:false`;
   - adds two synthetic benchmark fixtures (`indonesian_basic`, `evidence_basic`);
   - System Maintainer provider registry reports adapter/shadow probe enabled while router/failover remain disabled.
4. `wrangler.jsonc`
   - adds the official Workers AI binding `AI`;
   - adds non-secret shadow model variable `ACMS_WORKERS_AI_SHADOW_MODEL`;
   - candidate shadow model: `@cf/meta/llama-3.1-8b-instruct-fast`.

## Why this model is only a shadow candidate

Cloudflare currently lists `@cf/meta/llama-3.1-8b-instruct-fast` as an active multilingual Workers AI text-generation model with a 128k context window. It is used only for connectivity/adapter validation in 001B. It is **not** the final HCMS provider-model selection; HCMS-specific model benchmarking remains required before routing decisions.

Official references:
- https://developers.cloudflare.com/workers-ai/configuration/bindings/
- https://developers.cloudflare.com/ai/models/%40cf/meta/llama-3.1-8b-instruct-fast/

## Privacy and safety gate

`PRIV-AI-001` remains a mandatory dependency before Cloudflare Workers AI may receive real user/Companion content.

In 001B:
- `/api/companion-chat` still uses Gemini direct only;
- provider router is disabled;
- fallback execution is disabled;
- the only Workers AI runtime execution path is an Administrator synthetic benchmark with hard-coded non-user data;
- arbitrary prompt submission is not exposed by the probe endpoint;
- Fifi/Fafa tool requests are rejected by the adapter because tool-call parity is not implemented.

## Explicit non-changes

- No change to the Gemini direct production path.
- No Cloudflare Workers AI fallback from `/api/companion-chat`.
- No Mistral/OpenAI Premium/Gemini Premium activation.
- No provider selection UI.
- No provider-neutral consent UI yet.
- No database, Neon, Supabase, RLS, Auth, Finance, Treasury, Owner-Blind, Fifi/Fafa browser tool, Dokter Ami evidence, or MedlinePlus behavior change.
- No external library added.

## QA summary

- `AI_PROVIDER_RESILIENCE_001B`: **59/59 PASS**.
- `AMI_MEDLINEPLUS_001B`: **27/27 PASS**.
- `AMI_SOURCE_CONTEXT_001`: **26/26 PASS**.
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2`: **22/22 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1`: **16/16 PASS**.
- `FIN_EQ_001-R2`: **PASS**.
- JavaScript syntax: **91/91 PASS** (`worker/**/*.js` + `public/**/*.js`).
- Historical `AI_PROVIDER_RESILIENCE_001A_R1` harness: **67/74 PASS**, with exactly 7 expected phase-transition failures because it asserts the old v1.1 registry, no Workers AI binding, and no Workers AI adapter.
- `npm ci`: **TIMEOUT** in artifact environment; Wrangler dry-run **NOT CLAIMED**.
- Deployment: **NOT PERFORMED**.

## Runtime verification after deployment

1. Open System Maintainer as Administrator.
2. Verify `/api/maintainer-provider-registry` reports:
   - Cloudflare Workers AI `configured:true`;
   - `adapter_implemented:true`;
   - `route_enabled:false`;
   - `selectable_now:false`;
   - `provider_router_enabled:false`;
   - `fallback_execution_enabled:false`.
3. Run `/api/maintainer-workers-ai-probe` with `case_id=indonesian_basic`.
4. Run the same probe with `case_id=evidence_basic`.
5. Confirm both calls report `mode=maintainer_synthetic_provider_probe`, `user_data_sent=false`, provider `cloudflare_workers_ai`, and non-empty `output_text`.
6. Re-test Fifi/Fafa/Dokter Ami normal chat to confirm traffic still uses the existing Gemini path.

## Rollback

Restore these files from the exact 001A-R1 parent:
- `worker/ai/provider-contract.js`
- `worker/index.js`
- `wrangler.jsonc`

Delete:
- `worker/ai/providers/cloudflare-workers-ai.js`
- `tests/AI_PROVIDER_RESILIENCE_001B_harness.mjs`
- 001B QA/release/manifest files.

No database rollback is required. Removing the `ai` binding from `wrangler.jsonc` returns the Worker to the prior provider configuration.
