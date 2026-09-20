# OBS-UX-001 RELEASE RECORD

**Date:** 2026-08-27  
**Status:** CANDIDATE / NOT DEPLOYED BY AI  
**Build:** `A10S1R1O1`  
**Exact baseline:** `HCMS_STORAGE_003A_R1_LIVE_TELEMETRY_BRIDGE_CORRECTIVE_CANDIDATE_2026-08-27.zip`  
**Baseline SHA-256:** `7330648d8261ef87e78e7b547cb8252eca32ebcda69cc0ee91f8eaae5ed7934e`

## Founder-approved scope

1. Improve Chat Ami Data Wellness readability.
2. Provider Observability can read General aggregate across all users or a target user.
3. Administrator can reset provider telemetry for General or target-user scope.
4. Preserve privacy boundary and unrelated working features.

## Functional changes

- Chat Ami Wellness card uses a light high-contrast surface, darker text, larger labels/values, increased spacing, and larger immersive-desktop typography.
- Observability Provider defaults to `General — semua pengguna`; `Per pengguna` remains available through the existing target account field.
- General mode aggregates executions, success/failure/fallback, provider attempts, latency, error counts, pre-router rejection counts, and recent metadata-only runtime traces.
- General mode exposes only aggregate counts and provider metadata; no prompt, response text, transaction content, financial values, or per-user message content is exposed.
- Telemetry reset is a separate Administrator-only endpoint. It requires recent step-up authentication, exact Founder phrase `ACC RESET TELEMETRY`, explicit browser confirmation, and writes a minimal audit record.
- Reset deletes only `__system_maintainer/provider-observability/...` objects in the selected scope. It does not delete provider policy, Chat Ami, Treasury, transactions, Auth, or user application data.

## Files changed

- `public/index.html`
- `public/assets/companion-ami.css`
- `public/assets/system-maintainer-provider-observability.js`
- `worker/ai/provider-observability.js`
- `worker/index.js`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- tests/docs for OBS-UX-001

## Database / privacy / security impact

- Neon/PostgreSQL schema: **NONE**.
- RLS: **NONE**.
- Supabase Auth architecture: **UNCHANGED**.
- Owner-Blind / Privacy Vault: **UNCHANGED**.
- R2: existing provider-observability namespace is read/aggregated; reset can delete telemetry metadata only after Administrator step-up + Founder phrase.

## Rollback

Restore baseline ZIP SHA-256 `7330648d8261ef87e78e7b547cb8252eca32ebcda69cc0ee91f8eaae5ed7934e`.
