# M4A DEPLOY-READY PACKAGE RECORD — 2026-08-18

## Change ID
A07-DEPLOY-PREP

## Parent
M4A Integrated Recovery/Auth Bridge source candidate.

## Founder decision
A07 source approved. A07-DB approved. Founder requested a ZIP prepared for manual Windows PowerShell/Wrangler deployment.

## Runtime behavior change in this packaging step
None. `public/`, `worker/`, `wrangler.jsonc`, and `package.json` remain the M4A runtime implementation.

## Deployment-preparation changes
- Canonical Neon apply SQL promoted from NOT-APPLIED proposal naming to an APPROVED manual-apply script.
- Role creation made idempotent and passwordless-at-file-level; no credential is committed.
- Added read-only post-apply privilege verification SQL.
- Added optional DB rollback SQL.
- Added PowerShell precheck, secret-entry, dry-run, and deploy wrappers.
- Added `START_HERE_M4A_DEPLOY.md` and reconciled current project state to A07-DB APPROVED / production still unchanged.

## Security
- No password, Supabase secret, Neon credential, Gemini key, Cloudflare token, or customer data is embedded.
- Recovery runtime refuses any Neon URL whose username is not exactly `acms_recovery_bridge_login`.
- Production `public` schema was read-only verified to grant PUBLIC `USAGE` but not `CREATE`.

## Testing status
Static/package QA only. Real npm dependency download/Wrangler dry-run could not be completed in the packaging environment because package installation exceeded the execution window. This is NOT a deployment or runtime failure; local Founder PowerShell precheck remains mandatory before deploy.

## Production status
NOT DEPLOYED. Neon Recovery Bridge NOT APPLIED by this packaging step. No production mutation performed.
