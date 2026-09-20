# RELEASE RECORD — COMP-UX-006B + SYS-MAINT-003

Date: 2026-08-25
Product: HCMS / ACMS Personalized Treasury
Status: **CANDIDATE — LOCAL STATIC/TARGETED QA PASS; NOT DEPLOYED; LIVE VISUAL + FEATURE-GATE QA REQUIRED**

## Technical Parent
- Founder-accepted baseline: `COMP-UX-006A — Paper Default Enforcement + Auth Surface Neon Lock + Activation Visual Cleanup`
- Exact parent package SHA-256: `26e80f989a8b043e6c7eeda51a10f7c989e0f62ddb5952503906a14a513ec8d3`
- Exact live Worker Version ID for the deployed 006A screenshot build was not supplied in this thread and is not invented here.

## Scope
### COMP-UX-006B — Bright Entry Background Corrective
- Authenticated app/Focus First Anime backdrop now uses the approved Anime image without the previous dark theme-colored veil on `#appView`.
- `#appView::after` theme glow overlay is disabled for Anime background mode.
- Background image itself is not blurred; functional panels retain a lighter blur only on their own surfaces for readability.
- Login/Daftar/Activation contracts from 006A are preserved.

### SYS-MAINT-003 — Global Feature Hard-Pause Enforcement
- Global state `paused`, `maintenance`, or `restricted` is now a hard ceiling across accounts.
- A stored user override cannot reactivate a globally non-active feature.
- If the global feature returns to `active`, the stored per-user override becomes effective again.
- The server computes one effective account policy before Companion/provider routing.
- `/api/account-feature-policy` returns the effective policy, so browser gating and server gating use the same result.
- System Maintainer UI distinguishes the stored override from the effective policy and shows globally enforced feature states.
- Existing step-up authentication + explicit ACC gates remain unchanged.

## Functional Example
- Global Fifi = `paused` + User override Fifi = `active` → **Effective Fifi = paused**.
- Global Fifi = `active` + User override Fifi = `restricted` → **Effective Fifi = restricted**.

## Files Changed
- `public/index.html`
- `public/assets/system-maintainer-defaults.js`
- `public/assets/system-maintainer-account-policy.js`
- `worker/index.js`

## Files Added
- `public/assets/comp-ux-006b-bright-entry.css`
- `worker/account-feature-policy.js`
- `tests/COMP_UX_006B_SYS_MAINT_003_harness.mjs`


## Protected Areas
- Database schema: unchanged.
- RLS: unchanged.
- Supabase Auth: unchanged.
- Owner-blind/privacy vault: unchanged.
- Payment/subscription entitlement: unchanged.
- Provider order/fallback: unchanged.
- Dokter Ami Owner Library JSON_001–010: 5,313/5,313 files byte-identical to parent.
- COMP-GUARD-001: unchanged.

## QA Summary
- COMP-UX-006B + SYS-MAINT-003 targeted harness: **27/27 PASS**.
- COMP-UX-006A: **21/21 PASS**.
- COMP-UX-006 + AUTH-CLEANUP-002: **35/35 PASS**.
- COMP-GUARD-001: **42/42 PASS**.
- AMI-LIB-RUNTIME-001C: **26/26 PASS**.
- AI_PROVIDER_ROUTER_001D: **82/82 PASS**.
- AI_PROVIDER_OBSERVABILITY_001E_R1: **76/76 PASS**.
- Production JS/MJS syntax: **100/100 PASS**.
- DOM IDs: **746/746 unique**.
- HTML local asset references missing: **0**.
- Owner Library: **5,313/5,313 byte-identical**.
- Historical `UX_MAINT_002_harness` is superseded on the old override-precedence assertion and is not used as the release gate for SYS-MAINT-003.

## Runtime/Deployment Limits
- Browser visual QA: NOT RUN in this environment.
- `npm ci` / Wrangler dry-run: not completed; deployment is NOT claimed.
- Live gate must verify Fifi global pause using the actual System Maintainer/R2 policy store.

## Live Acceptance Tests
1. Set Global Fifi = Dijeda and keep/currently create User override Fifi = Aktif.
2. Apply Global Defaults with required step-up + ACC.
3. Confirm Fifi entry/button becomes unavailable after policy refresh.
4. Attempt direct Fifi chat: must be blocked before provider; Worker must return `FEATURE_UNAVAILABLE` if a stale client attempts the route.
5. Set Global Fifi = Aktif again: stored per-user override should resume without data loss.
6. Confirm Fafa/Dokter Ami remain unaffected when their global states are Active.
7. Confirm Focus First Anime background is visibly brighter and sharp, while panel text remains readable.

## Rollback
Redeploy exact parent package SHA `26e80f989a8b043e6c7eeda51a10f7c989e0f62ddb5952503906a14a513ec8d3`. No database/RLS migration rollback is required. Note: if global non-active policies were saved while SYS-MAINT-003 was live, rolling code back to 006A restores the older override-precedence behavior; the stored R2 policy objects themselves are not deleted by rollback.
