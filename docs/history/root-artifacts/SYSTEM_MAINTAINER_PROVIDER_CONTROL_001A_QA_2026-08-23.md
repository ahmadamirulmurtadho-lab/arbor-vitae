# SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A — QA

Date: 2026-08-23
Parent baseline: `AI_PROVIDER_RESILIENCE_001C`
Parent SHA-256: `92f8f7c7a0c4c92e89791f1335db3d4a20f2f019fe08ec063372bec65f7d84fa`
Work package: `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A — Live Default + Ordered Fallback Policy`

## Scope

Adds a server-authoritative per-account AI provider control plane to System Maintainer for Fifi, Fafa, and Dokter Ami. The policy stores:

- default provider per app;
- ordered fallback chain per app;
- provider allow/revoke list per app;
- Administrator step-up + exact Founder ACC before apply;
- R2-backed audit log;
- provider registry/configuration visibility.

This phase **does not execute cross-provider routing yet**. Effective runtime remains Gemini and automatic failover remains OFF until `AI_PROVIDER_ROUTER_001D` passes QA. Workers AI and Mistral remain shadow-only.

## Safety / Privacy invariants

- Server-authoritative storage under `__system_maintainer/provider-policy/<user_id>.json`.
- Apply requires recent Administrator step-up.
- Apply requires exact phrase `ACC PROVIDER POLICY`.
- Audit record captures actor, target, before/after state, and gate metadata.
- API keys/secrets are not accepted by the provider-policy UI or persisted in policy documents.
- Default/fallback provider must be configured and have an implemented adapter; unconfigured premium placeholders cannot be selected as active policy routes.
- Dokter Ami cannot use `local_deterministic` as full-chat fallback.
- Fallback safety invariant remains unchanged: failover may never bypass consent, authentication, entitlement, safety/policy, validation, step-up, strong confirmation, or mutation gates.
- Current Gemini production route is unchanged.

## Targeted QA

`tests/SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`: **38/38 PASS**.

Verified:

- maintainer and account-read provider policy endpoints;
- fixed policy schema;
- R2 policy and audit namespaces;
- step-up and Founder ACC gates;
- default/fallback/allow-list persistence;
- Ami local fallback exclusion;
- runtime remains Gemini with router/failover disabled;
- UI editor, default selector, ordered fallback selectors, allow/revoke toggles;
- no secret input/persistence;
- existing provider registry and fallback safety contract preserved.

## Regression QA

- `AI_PROVIDER_RESILIENCE_001C_harness.mjs`: **67/67 PASS**
- `AI_PROVIDER_RESILIENCE_001B_harness.mjs`: **59/59 PASS**
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**
- `COMP_MULTI_001_compound_planning_harness.mjs`: **53/53 PASS**
- JS syntax: **94/94 PASS**
- Duplicate DOM IDs: **0**
- Missing local assets referenced by `public/index.html`: **0**

`CLINIC_EDU_MAINTAINER_P1_harness.mjs` remains **29/30 PASS**; the same failure exists in the exact parent baseline and is not introduced by this work package.

`system_maintainer_am2_static_harness.mjs` also remains an inherited stale-count failure (`71 !== 69`) in both exact parent and candidate.

## Exact-parent full suite comparison

- Parent harness files: **29 PASS / 52 total**
- Candidate harness files: **30 PASS / 53 total**
- New harness added by this package: **PASS**
- New failing harness files compared with exact parent: **0**
- Resolved inherited failing harness files: **0**

Comparison evidence: `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_FULL_SUITE_COMPARISON.json`.

## Files changed

- `worker/index.js`
  - provider-policy schema/validation/storage/audit;
  - `/api/provider-policy` read endpoint;
  - `/api/maintainer-provider-policy` Administrator endpoint.
- `public/index.html`
  - System Maintainer provider control section.
- `public/assets/styles.css`
  - responsive provider-control layout.

## Files added

- `public/assets/system-maintainer-provider-policy.js`
- `tests/SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_harness.mjs`
- `SYSTEM_MAINTAINER_PROVIDER_CONTROL_001A_FULL_SUITE_COMPARISON.json`
- this QA report, release notes, and patch manifest.

## Environment limitation

`npm ci --ignore-scripts` timed out in the artifact environment, so Wrangler dry-run and deployment are **not claimed** here. Local deployment gate remains:

1. `npm.cmd ci`
2. `npm.cmd run dry-run`
3. inspect bindings/output;
4. deploy only after Founder/QA approval.

## Status

**CANDIDATE / LOCAL TARGETED QA PASS / WRANGLER DRY-RUN PENDING / NOT DEPLOYED / NOT BASELINE**
