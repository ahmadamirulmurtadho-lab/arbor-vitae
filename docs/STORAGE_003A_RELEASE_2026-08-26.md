# STORAGE-003A — Release Record

**Date:** 2026-08-26  
**Status:** CANDIDATE / NOT DEPLOYED BY AI  
**Founder decision:** ACC — Storage Health Controller first  
**Technical parent:** `HCMS_ADMIN_CHAT_002_CLEAN_CHAT_CONSENTED_WELLNESS_ADMIN_CLEANUP_CANDIDATE_2026-08-26.zip`  
**Parent SHA-256:** `bb40229215b887035b0d6a228ed23c335efe56460857fdd35f9a1f517cd3770d`  
**Current live Worker Version ID:** `2ff2263f-cd72-48af-a324-a5dd8f56c628` (package/hash mapping unverified)  
**Build marker:** `A10S1`

## Goal

Implement the first read-only Storage Health Controller before Branch Manager work, following the Future Design Storage Health thresholds and the rule that capacity pressure must not silently delete user data.

## Implementation

- New System Maintainer card: `Kapasitas Infrastruktur` / `Storage Health Controller`.
- New Administrator-only GET endpoint: `/api/maintainer-storage-health`.
- Neon surface: usage, remaining bytes, status, branch usage, data-source label.
- R2 surface: bounded live object metadata scan, object count, used bytes, reference free allowance.
- Supabase surface: audited DB/Auth snapshot + live Auth reachability probe; no privileged management credential.
- Preliminary Neon customer headroom estimate uses 70% target utilization and audited distinct-user count.
- Thresholds: Healthy <70%, Observe 70–84%, Warning 85–94%, Critical >=95%.
- Controller is observability-only. No delete, archive, migration, local-first switching, branch provisioning, or automatic cleanup.

## Data-quality contract

- Neon: live only when `ACMS_NEON_MANAGEMENT_API_KEY` exists server-side; otherwise shows `audited_snapshot` with timestamp.
- R2: live bucket scan when Worker binding exists; capped to 25 × 1000-object list pages and marks incomplete scan explicitly.
- Supabase: DB/Auth usage is audited snapshot; only Auth service reachability is probed live.
- Customer headroom is `PRELIMINARY`, not a sales/capacity guarantee.

## Production files changed

1. `public/index.html`
2. `public/assets/styles.css`
3. `public/assets/system-maintainer-storage-health.js` (new)
4. `worker/index.js`
5. `wrangler.jsonc`
6. `.dev.vars.example`

## Test/evidence changes

- `tests/STORAGE_003A_harness.mjs` (new)
- `tests/STORAGE_003A_runtime_logic_harness.mjs` (new)
- ADMIN-CHAT-002 and AUTH-PREF successor build-marker assertions updated only for `A10S1`.

## Protected areas unchanged

- Database SQL/RLS: unchanged.
- Supabase Auth URL/publishable key: unchanged.
- No service-role key.
- Treasury/transactions/Privacy Vault/PIN/Personal Key: unchanged.
- Chat Ami Wellness/cleanup behavior: unchanged.
- Provider router/Owner Library: unchanged.
- No deployment.

## Rollback

Restore exact parent ZIP SHA-256 `bb40229215b887035b0d6a228ed23c335efe56460857fdd35f9a1f517cd3770d`. No database or storage rollback is required because STORAGE-003A is read-only.
