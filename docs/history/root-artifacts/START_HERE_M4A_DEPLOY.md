# ACMS M4A — START HERE / MANUAL POWERSHELL DEPLOY PACKAGE

**Package status:** READY FOR FOUNDER-MANUAL DEPLOYMENT PREPARATION / NOT YET DEPLOYED / NOT BASELINE  
**Date:** 2026-08-18  
**Founder approvals recorded:** A07 source + A07-DB configuration + manual deployment preparation.

## Exact infrastructure to preserve

- Existing Integrated Supabase Auth project: `ahmhaankoxbnywkqyrdd`
- Existing Integrated Neon project: `allahummabarik` / `small-term-68708547`
- Existing Neon DB: `neondb`
- Existing Cloudflare Worker name: `acms-companion-neon-preview`
- Existing R2 binding: `ACMS_USER_ASSETS`
- Existing R2 bucket: `acms-user-assets-production`
- Gemini provider and existing bindings remain unchanged.

**Do not create replacement Supabase/Neon/R2/Cloudflare projects.**

## What is already reconciled

Worker runtime uses the canonical approved names:

- DB role: `acms_recovery_bridge_login`
- function: `public.acms_recovery_get_vault_record(uuid)`
- Worker secret: `ACMS_NEON_RECOVERY_DATABASE_URL`
- Supabase server secret: `ACMS_SUPABASE_SECRET_KEY`

No privileged secret is included in this ZIP.

## Safe sequence

1. Extract ZIP to a normal Windows folder.
2. Send ChatGPT the **folder path only**. Do not send any secret/password/token.
3. Open PowerShell in that exact root folder.
4. Run the local pre-deploy check (`scripts/01_PREDEPLOY_CHECK.ps1`). It runs `npm install` + Wrangler **dry-run only**.
5. Apply the approved Neon SQL from `database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql` using an authenticated Neon admin channel.
6. Set a strong password for `acms_recovery_bridge_login` through a secure interactive/admin channel. The password is not stored in this package.
7. Run the read-only verification SQL `database/ACMS_M4A_RECOVERY_BRIDGE_POST_APPLY_VERIFY.sql`.
8. Configure Worker secrets with `scripts/02_SET_M4A_WORKER_SECRETS.ps1` or equivalent Wrangler prompts. Never paste secret values into chat.
9. Run Wrangler dry-run again.
10. Only then execute the deployment command (`npm run deploy` / `scripts/04_WRANGLER_DEPLOY.ps1`).
11. Perform real runtime QA with a disposable/test account before any baseline promotion.

## Required runtime QA after deployment

- ordinary login still works;
- fresh invitation still works;
- wrong email / wrong Recovery Key returns generic failure;
- correct Recovery Key + valid new password succeeds;
- old password fails and new password works;
- Privacy Vault unlock remains intact;
- no Recovery Key/password appears in URL/browser storage/logs/source;
- Neon/R2/Gemini/Fifi/Fafa normal paths remain operational.

## Important status language

A successful `wrangler deploy` is **not** equal to M4A runtime PASS. M4A becomes eligible for Founder acceptance only after the runtime recovery flow and related regression are actually tested.

## Rollback

Application/source rollback parent: A06B SHA-256  
`2f3e26d55553b89ca8f9088693b7b6a19151c4e9fe6d69001367cbf205ad13c6`

Optional DB bridge removal exists at `database/ACMS_M4A_RECOVERY_BRIDGE_ROLLBACK_OPTIONAL.sql`, but **do not run it automatically**. The inert bridge may be left in place during application rollback unless Founder explicitly orders DB cleanup.
