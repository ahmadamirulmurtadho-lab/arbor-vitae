# AI_PROVIDER_OBSERVABILITY_001E — QA

Date: 2026-08-23  
Work package: `AI_PROVIDER_OBSERVABILITY_001E — Private Provider Runtime Observability + Bounded Telemetry Summary`  
Official technical parent: `AI_PROVIDER_ROUTER_001D`  
Parent candidate SHA-256: `ee66485945d55d5b9fac0c82e8c9e2ad93a78f16a206930bdc1673ba70e7519e`  
Parent live deployment: `eaf32a76-e9c7-4f21-a8f1-0399495121ed`

## Objective

Add measurable provider runtime evidence after 001D without changing router behavior and without persisting user conversation content.

## Targeted QA

`tests/AI_PROVIDER_OBSERVABILITY_001E_harness.mjs`: **74/74 PASS**

Verified areas include:

- fixed work-package/schema identifiers;
- bounded 24-event internal recent window;
- no fabricated start time before first event;
- cumulative execution/success/failure/fallback counters;
- tool/external-search requirement counters;
- per-provider attempt/success/failure counters;
- per-provider average and last latency;
- aggregate error-code counts;
- public UI view limited to the last 10 events;
- sample-state derivation with insufficient-sample protection;
- private R2 namespace and metadata purpose;
- preservation of 001D latest-runtime telemetry;
- best-effort/non-blocking telemetry write path;
- Administrator-only, GET-only observability endpoint;
- validated target UUID handling and current-Administrator default;
- explicit privacy flags for prompt/response/financial/transaction content;
- absence of prompt/query/message/output/transaction fields in telemetry persistence code;
- System Maintainer observability UI and cache-busting;
- stale 001A Gemini-only disclosure removal;
- corrected Fafa local-fallback disclosure;
- no obvious provider-secret literals in changed 001E sources.

## Related regression QA

- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**
- `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`: **38/38 PASS**
- `AI_PROVIDER_RESILIENCE_001C_harness.mjs`: **67/67 PASS**
- `AI_PROVIDER_RESILIENCE_001B_harness.mjs`: **59/59 PASS**
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**
- `COMP_MULTI_001_compound_planning_harness.mjs`: **53/53 PASS**
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS**
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION_harness.mjs`: **63/63 PASS**

## Static integrity

- Runtime JavaScript syntax (`public/**/*.js` + `worker/**/*.js`): **96/96 PASS**
- Duplicate DOM IDs: **0**
- Missing local assets referenced by `public/index.html`: **0**
- Obvious provider secret literal scan in 001E sources: **0 hits**

## Exact-parent full-suite comparison

Comparison file: `AI_PROVIDER_OBSERVABILITY_001E_FULL_SUITE_COMPARISON.json`

- Exact 001D parent harness files: **31 PASS / 54 total; 23 inherited FAIL**
- 001E candidate harness files: **32 PASS / 55 total; 23 inherited FAIL**
- New harness: `AI_PROVIDER_OBSERVABILITY_001E_harness.mjs` — **PASS**
- New failing harness files compared with exact parent: **0**
- Resolved inherited failing harness files: **0**
- Candidate inherited failing-harness set is identical to the 001D baseline package.

Therefore 001E introduces **no new failing harness file** relative to its exact baseline parent.

## Privacy review

Telemetry and public observability structures were audited for content-bearing fields. The persisted runtime metadata includes only identifiers/status/model/latency/error/capability flags and route metadata.

Explicitly excluded:

- `prompt`
- `query`
- `message`
- `input`
- `output_text`
- transaction content
- financial values
- secrets/tokens/passwords/private keys

The new observability endpoint is server-authorized under the existing System Maintainer Administrator gate and does not accept arbitrary write payloads.

## Functional boundaries preserved

- Provider routing owner remains `AI_PROVIDER_ROUTER_001D`.
- No provider route/order is changed by 001E.
- No provider is newly enabled/revoked.
- No tool-call parity is added.
- No mutation execution is added.
- Consent/auth/entitlement/safety/step-up/confirmation gates are unchanged.
- Supabase/Neon/RLS are unchanged.

## Known limitation / risk classification

**OBS-001 — Best-effort R2 accumulator concurrency**  
Priority: Medium  
Status: Accepted limitation for candidate; live QA required.

The per-account/app metrics object uses best-effort R2 read-modify-write. Simultaneous requests could theoretically overwrite a telemetry increment. This cannot corrupt user data or routing because telemetry persistence is isolated and non-blocking, but it can reduce diagnostic count precision.

Recommended treatment: retain for the current low-volume candidate and reassess if multi-user traffic or concurrent Companion calls make telemetry accuracy material. Do not add Durable Object/event infrastructure without a separate approved scope.

## Runtime QA required after deployment

Minimum:

1. `Observability Provider` section loads successfully for Administrator.
2. No historical metrics are invented before the first 001E event.
3. Real Fifi general chat increments execution and provider counts.
4. Real safe read-only Fifi tool/data route records fallback metadata when Mistral cannot own the tool call.
5. Provider average/last latency is visible.
6. Recent trace lists provider IDs/statuses only; no prompt/output/financial contents.
7. Provider policy remains the Founder-selected 001D policy.
8. No regression in Fifi/Fafa/Dokter Ami response path.

## Deployment gate

Artifact environment does not claim Wrangler deployment. On the Founder Windows machine:

1. `npm.cmd ci`
2. `npm.cmd run dry-run`
3. inspect bindings
4. `npm.cmd run deploy` only after dry-run PASS
5. perform the runtime QA above
6. promote to baseline only after explicit Founder ACC.

## Status

**CANDIDATE / LOCAL TARGETED QA PASS / EXACT-PARENT REGRESSION CLEAN / FINAL PACKAGING COMPLETE / WRANGLER DRY-RUN PENDING / NOT DEPLOYED / NOT BASELINE**
