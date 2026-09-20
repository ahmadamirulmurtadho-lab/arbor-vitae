# AI_PROVIDER_OBSERVABILITY_001E — Release Notes

Date: 2026-08-23  
Title: `Private Provider Runtime Observability + Bounded Telemetry Summary`

## Technical parent / official baseline

Official baseline: `AI_PROVIDER_ROUTER_001D`  
Parent candidate SHA-256: `ee66485945d55d5b9fac0c82e8c9e2ad93a78f16a206930bdc1673ba70e7519e`  
Parent live deployment: `Current Version ID: eaf32a76-e9c7-4f21-a8f1-0399495121ed`

Founder explicitly promoted `AI_PROVIDER_ROUTER_001D` to the official ACMS/HCMS baseline and then instructed the project to continue with `001E observability/telemetry`.

## Purpose

001D made provider routing real. 001E makes that routing measurable from System Maintainer without storing user conversation content.

The package adds provider-level runtime evidence for Fifi, Fafa, and Dokter Ami so the Founder can compare reliability, fallback frequency, latency, and recent routing behavior using actual HCMS traffic.

## What changes

### 1. Privacy-safe observability accumulator

New module:

- `worker/ai/provider-observability.js`

For each account/app it maintains a bounded observability object in private R2 with:

- total routed executions;
- success/failure counts and percentages;
- fallback count/rate;
- local-terminal count;
- tool-required and external-search-required counts;
- per-provider attempts, successes, failures;
- per-provider average/last latency;
- last provider error;
- aggregate error-code counts;
- last 24 sanitized runtime events internally;
- last 10 events in the System Maintainer public view.

The metrics start when 001E receives its first runtime event. Historical 001D traffic is **not backfilled or reconstructed**.

### 2. Existing 001D latest telemetry preserved

The existing private latest-runtime object:

`__system_maintainer/provider-runtime/{user}/{app}.json`

remains intact for backward compatibility with the 001D provider-control display.

001E adds a separate object:

`__system_maintainer/provider-observability/{user}/{app}.json`

No provider policy object or routing rule is changed.

### 3. Administrator-only read endpoint

New read-only endpoint:

`GET /api/maintainer-provider-observability`

Optional query:

`target_user_id=<uuid>`

When omitted, it uses the authenticated Administrator account. Authorization uses the existing server-side System Maintainer gate. The endpoint does not accept arbitrary telemetry writes or arbitrary prompt data.

### 4. System Maintainer UI

A new **Observability Provider** section is added under provider controls with:

- total executions;
- success/failure rates;
- fallback rate;
- provider attempt counts;
- average/last latency;
- recent error code;
- sample-status indicator;
- five most recent routing traces.

The existing stale 001A notice stating that routing was still Gemini-only is corrected to reflect the Founder-approved 001D baseline.

The Fafa disclosure is also corrected: Fafa and Dokter Ami do not claim a full-chat `local_deterministic` fallback on the 001D baseline; Fifi may use local deterministic as a terminal fallback.

## Privacy contract

001E deliberately does **not** store in provider observability:

- prompt text;
- user chat messages;
- model response text;
- financial values/nominal amounts;
- transaction content;
- account names or treasury names;
- calendar note/title content;
- secrets, API keys, tokens, passwords, private keys, or service-role keys.

Only operational provider metadata is persisted.

## Health/sample semantics

The UI does not claim global provider uptime. Provider `sample_state` is based only on HCMS runtime attempts recorded for the target account:

- `NO_DATA` — no runtime attempts;
- `INSUFFICIENT_SAMPLE` — fewer than 3 attempts;
- `HEALTHY_SAMPLE` — success rate >= 80%;
- `DEGRADED_SAMPLE` — success rate >= 50% and < 80%;
- `UNSTABLE_SAMPLE` — success rate < 50%.

This is an HCMS traffic sample, not an external SLA monitor.

## Safety boundary

001E is observability-only. It does not:

- change provider selection;
- change ordered fallback rules;
- add tool-call parity;
- execute mutations;
- bypass consent/auth/entitlement/safety/step-up/confirmation gates;
- change Supabase/Neon/RLS;
- change provider secrets;
- add an external library;
- change hosting.

`AI_PROVIDER_ROUTER_001D` remains the execution owner for provider routing.

## Files changed

Runtime:

- `worker/index.js`
- `public/index.html`
- `public/assets/system-maintainer-provider-policy.js`

New runtime modules:

- `worker/ai/provider-observability.js`
- `public/assets/system-maintainer-provider-observability.js`

QA/documentation:

- `tests/AI_PROVIDER_OBSERVABILITY_001E_harness.mjs`
- `AI_PROVIDER_OBSERVABILITY_001E_FULL_SUITE_COMPARISON.json`
- `AI_PROVIDER_OBSERVABILITY_001E_QA_2026-08-23.md`
- `AI_PROVIDER_OBSERVABILITY_001E_RELEASE_2026-08-23.md`
- `AI_PROVIDER_OBSERVABILITY_001E_PATCH_MANIFEST.json`

## Database / infrastructure impact

- PostgreSQL / Neon schema: **none**
- Supabase schema: **none**
- RLS: **unchanged**
- Supabase URL/key: **unchanged**
- Worker name/hosting: **unchanged**
- Existing Workers AI binding: **unchanged**
- Existing Mistral secret/model settings: **unchanged**
- New external library: **none**
- R2: one additional bounded observability object per account/app in the private System Maintainer namespace.

## Known limitation

The bounded R2 accumulator uses best-effort read-modify-write telemetry. Extremely concurrent requests for the same account/app could theoretically cause one telemetry increment to be overwritten by another. This does **not** affect Companion responses, routing, provider policy, financial data, or mutations; only observability precision could be affected. The package therefore treats telemetry as operational diagnostics, not billing/compliance accounting.

If production scale later makes concurrent telemetry loss material, a dedicated atomic event/aggregation design (for example Durable Object aggregation or append-only event processing) should be evaluated in a separate approved work package.

## Rollback

Rollback code to the exact Founder-approved `AI_PROVIDER_ROUTER_001D` baseline.

Live rollback version:

`Current Version ID: eaf32a76-e9c7-4f21-a8f1-0399495121ed`

Observability objects written by 001E contain metadata only and may remain inert after rollback. Do not delete them without separate Founder approval.

## Deployment guide

Use the candidate package from a short Windows folder path:

```powershell
npm.cmd ci
npm.cmd run dry-run
```

Review bindings and ensure the existing `ACMS_USER_ASSETS`, `AI`, Durable Object, and provider vars remain present. Only after dry-run PASS:

```powershell
npm.cmd run deploy
```

Do not use ad-hoc `npx wrangler deploy`.

## Required live QA after deployment

1. System Maintainer loads **Observability Provider** for the current Administrator without exposing a UUID/token/secret.
2. Before new 001E traffic, metrics may correctly show no data; historical 001D traffic must not be fabricated.
3. A real Fifi general-chat request increments Fifi execution/provider metrics and records the actual first/final provider.
4. A safe read-only Fifi tool/data question with Mistral default should show capability fallback to Gemini when applicable, without duplicate tool execution.
5. Average/last latency and fallback rate update after new traffic.
6. Observability output contains provider metadata only and no chat text, financial values, or transaction content.
7. Provider policy/routing remains unchanged from 001D.

## Status

**CANDIDATE / LOCAL TARGETED QA PASS / EXACT-PARENT REGRESSION CLEAN / FINAL PACKAGING COMPLETE / WRANGLER DRY-RUN PENDING / NOT DEPLOYED / NOT BASELINE**
