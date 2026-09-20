# MIG-M4A-001 — Integrated Recovery/Auth Bridge

**Date:** 2026-08-18  
**Founder gate:** A07  
**Parent:** A06B — Generic Invitation Adoption Corrective  
**Parent SHA-256:** `2f3e26d55553b89ca8f9088693b7b6a19151c4e9fe6d69001367cbf205ad13c6`  
**Status:** LOCAL IMPLEMENTATION COMPLETE / DETERMINISTIC QA PASS / DB PRIVILEGE SETUP NOT APPLIED / NOT DEPLOYED / RUNTIME NOT TESTED.

## Problem
Integrated ACMS had only an informational Forgot Password view. Founder requires the same Recovery Key used by Privacy Vault to recover the Supabase Auth password while logged out, without storing/logging the Recovery Key.

## Architecture decision
A logged-out browser cannot legitimately read `acms_privacy_vaults` through normal Neon Data API RLS because there is no authenticated user JWT. Weakening RLS or granting anonymous vault access is rejected.

M4A therefore uses the existing Cloudflare Worker as the trusted bridge:

1. Resolve the Supabase Auth user ID from the submitted account email using a server-only Supabase admin credential.
2. Query only the encrypted Recovery proof fields from Neon through a dedicated least-privilege login role and narrow SECURITY DEFINER function.
3. Verify the Recovery Key cryptographically in Worker memory using the existing Privacy Vault AES-GCM AAD/marker contract.
4. Only after proof succeeds, update the Supabase Auth password server-side.
5. Attempt global refresh-session revocation by authenticating with the new password and performing global logout.

## Files modified
- `public/index.html`
- `public/assets/auth-experience.css`
- `public/assets/app.js`
- `worker/index.js`
- `.dev.vars.example`
- `package.json`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `DEPLOY_MANIFEST.json` during packaging

## Files added
- `worker/recovery-auth.js`
- `database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql`
- `docs/M4A_RECOVERY_AUTH_BRIDGE_RUNTIME_SETUP.md`
- `docs/MIG_M4A_INTEGRATED_RECOVERY_AUTH_BRIDGE_2026-08-18.md`
- `M4A_INTEGRATED_RECOVERY_AUTH_BRIDGE_QA.md`

## Security impact
High-sensitivity Auth/Recovery work. Recovery Key authority expands from Privacy Vault recovery to logged-out Auth recovery exactly as Founder approved. The trusted server boundary expands only to transient request memory. Raw key/password persistence is prohibited.

Production read-only audit confirmed:
- dedicated role `acms_recovery_bridge_login`: **ABSENT**
- function `public.acms_recovery_get_vault_record(uuid)`: **ABSENT**
- `neondb_owner`: **BYPASSRLS = true** and therefore prohibited for the recovery bridge.

No production role/function/schema/data mutation occurred.

## Maintainability
Canonical owner confidence: **HIGH**. Frontend recovery form is in existing auth UI/app owner; privileged recovery route is isolated in one Worker module; database privilege contract is isolated in one explicitly NOT-APPLIED SQL artifact. No corrective hotfix stack was introduced into unrelated modules.

## Known limitation
Until M5 identity migration is finalized, user lookup uses Supabase Auth admin pagination because Integrated currently has no canonical indexed `acms_profiles` identity mapping table. This is acceptable for the current very small user count but should be reconciled with M5 identity mapping before high-scale production.

## Rollback
Restore exact A06B parent. The prepared SQL was not applied, so M4A source rollback requires no database rollback at this stage.
