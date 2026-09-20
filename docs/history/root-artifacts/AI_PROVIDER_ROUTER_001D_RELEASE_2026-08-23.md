# AI_PROVIDER_ROUTER_001D — Release Notes

Date: 2026-08-23  
Title: `Runtime Default + Ordered Failover Execution`

## Technical parent

`SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A — Live Default + Ordered Fallback Policy`

Parent SHA-256: `ad471f4047eeeb902eef91db63c28f2fc59767db54927518568fe4233f7a423a`

Founder declared 001A **LIVE PASS** and directly instructed the project to start `AI_PROVIDER_ROUTER_001D`. The last separately promoted canonical baseline remains `AI_PROVIDER_RESILIENCE_001C`; this package does not invent an unissued baseline promotion.

## What changes

001D activates the provider policy that 001A already stores server-side.

A configured account route now behaves as:

`Default Provider -> Fallback #1 -> Fallback #2 -> ...`

Example of the Founder-validated Fifi policy:

`Mistral -> Gemini -> Cloudflare Workers AI -> Local deterministic`

If Mistral succeeds, it is the actual responder. If Mistral fails with an eligible availability/capability error, Gemini is tried next, then Workers AI, then Fifi's local terminal path.

## Eligible fallback

Fallback may occur for provider availability/capability failures including rate limit, timeout/network, unavailable/not configured, upstream 5xx, malformed response, capability mismatch, or invalid upstream provider credential.

Fallback does **not** occur to bypass:

- safety/policy refusal;
- provider-neutral consent;
- login/authentication;
- account/feature entitlement;
- account/provider-policy uncertainty;
- input/contract validation;
- step-up authentication;
- strong confirmation;
- action authorization or mutation gates.

## Fifi / Fafa tool safety

Mistral and Workers AI remain non-tool-capable in the HCMS contract for 001D.

When Fifi/Fafa require ACMS tools, those adapters fail with capability mismatch before upstream execution and the router can fall back to Gemini. Tool execution itself remains in the existing browser-authorized ACMS action layer. Cross-provider tool parity and alternate-provider function calling are **not** claimed.

This separation is intentional to avoid double transaction, calendar, transfer, or other mutation execution.

## Dokter Ami

Dokter Ami receives the same prepared evidence/context before provider choice, enabling a fairer provider-quality comparison.

When a turn requires external Google Search capability, a provider without that capability is skipped by an eligible capability mismatch and Gemini can serve as fallback.

If all permitted external providers fail, Dokter Ami fails closed. 001D does not use its local evidence layer as a replacement full medical chat provider.

## Fafa local fallback correction

001A could display `local_deterministic` for Fafa because Fifi/Fafa shared the initial policy shape. Runtime inspection shows the current Fafa client does not have a proven full local fallback equivalent to Fifi. 001D therefore normalizes `local_deterministic` out of Fafa execution policy until a dedicated Fafa local engine is implemented and tested.

## Observability

Private R2 receives one latest runtime record per account/app under the System Maintainer namespace. It contains only operational metadata:

- configured route;
- attempted provider IDs;
- success/error status;
- model identifier;
- latency;
- final provider;
- whether fallback occurred;
- whether a tool/search capability was required.

It does not store prompt/chat text, model answer text, financial values, transaction content, or other user conversation content.

System Maintainer can display the actual last provider and attempt trace so the Founder can compare real quality/latency and see when fallback occurred.

## Safe router runtime probe

Administrator-only fixed synthetic endpoint:

`POST /api/maintainer-provider-router-probe`

Supported cases: `default_success`, `eligible_failover`, `blocked_safety`, `local_terminal`.

The endpoint accepts no arbitrary prompt and marks `user_data_sent:false`.

## Consent disclosure

The existing provider-neutral consent version is retained. UI disclosure is corrected so it no longer says Gemini is the only production route or that Workers AI is always shadow-only. It now explains that the active provider is selected by account policy and may change through ordered fallback among configured/authorized providers.

No new provider is added to the consent allow-list in this package.

## Files changed

Runtime:

- `worker/index.js`
- `worker/ai/provider-contract.js`
- `worker/ai/providers/cloudflare-workers-ai.js`
- `worker/ai/providers/mistral.js`
- `public/index.html`
- `public/assets/companion-chat-provider-gemini.js` (legacy internal filename retained; runtime behavior is provider-router-neutral)
- `public/assets/companion-chat.js`
- `public/assets/companion-ami-chat.js`
- `public/assets/system-maintainer-provider-policy.js`

New runtime module:

- `worker/ai/provider-router.js`

QA lineage/tests:

- `tests/AI_PROVIDER_ROUTER_001D_harness.mjs`
- forward-compatible assertions in affected prior provider/privacy/clinic harnesses
- `AI_PROVIDER_ROUTER_001D_FULL_SUITE_COMPARISON.json`

## Database / infrastructure impact

- PostgreSQL/Supabase schema: **none**
- RLS: **unchanged**
- Supabase URL/key: **unchanged**
- Cloudflare Worker name/hosting: **unchanged**
- New external library: **none**
- Existing Workers AI binding: preserved
- Existing Mistral secret/model config: preserved
- R2: adds privacy-safe provider runtime telemetry objects in the existing private System Maintainer namespace

## Risks

### If left unimplemented

System Maintainer default/fallback choices would remain informational only, preventing real provider quality testing and provider resilience.

### If changed incorrectly

Bad routing could bypass consent/entitlement, silently use the wrong provider, misreport provider identity, or duplicate tool/mutation execution.

Mitigations in 001D include fail-closed gate ordering, capability mismatch before alternate provider tool execution, existing browser action gates, fixed failover error classes, provider telemetry, and synthetic router probes.

## Rollback

Rollback code to the exact `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A` candidate/deployment.

Parent deployment evidence: `Current Version ID: 749ae5c4-ecc2-4d34-93de-7ad2fc71eebe`.

Provider policy objects already stored in R2 remain valid control-plane records. Under 001A they become inert for cross-provider execution because effective runtime remains Gemini. Runtime telemetry objects written by 001D are metadata-only and may remain safely unless Founder separately authorizes cleanup.

## Deployment guide

Use the short candidate package and a short Windows extraction path when practical.

```powershell
npm.cmd ci
npm.cmd run dry-run
```

Inspect bindings before deploy. Do not use ad-hoc `npx wrangler deploy`.

After dry-run PASS and QA review:

```powershell
npm.cmd run deploy
```

Then run the fixed router probes plus app-level provider QA before any baseline promotion.

## Status

**Candidate only. Local QA PASS. Wrangler dry-run/deployment/runtime QA not yet claimed.**
