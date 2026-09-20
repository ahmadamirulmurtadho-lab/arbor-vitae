# RC35NR-A1.1 — R2 PRODUCTION BINDING CORRECTIVE QA

Date: 2026-08-15  
Status: NOT DEPLOYED  
Founder approval: `ACC BINDING R2 PRODUCTION`  
Rollback baseline: RC34-R1  
Parent candidate: RC35NR-A1

## Finding
**ID:** R2-001  
**Area:** Cloudflare R2 / Wrangler configuration  
**Priority:** High  
**Evidence:** Founder-verified Wrangler output lists `acms-user-assets-production`, while the parent candidate `wrangler.jsonc` pointed `ACMS_USER_ASSETS` to `acms-user-assets-preview`.

## Approved change
- `wrangler.jsonc`: `ACMS_USER_ASSETS.bucket_name` changed from `acms-user-assets-preview` to `acms-user-assets-production`.
- `PANDUAN_SETUP_DAN_DEPLOY_RC35NR_A1.md`: R2 setup instructions synchronized to the canonical production bucket and private-access rule.
- `CURRENT_RELEASE.md`: candidate status synchronized as RC35NR-A1.1 corrective; deployment remains explicitly blocked pending Founder approval.
- `DEPLOY_MANIFEST.json`: regenerated after the scoped change.

## Deliberately not changed
- Worker name `acms-companion-neon-preview`.
- `worker/index.js` route/auth/R2 logic.
- Frontend assets and application logic.
- Supabase keys/configuration.
- Neon schema/RLS.
- Gemini integration.

## Static validation performed
1. `wrangler.jsonc` parses as JSON and contains exactly one R2 binding to `acms-user-assets-production`.
2. `ACMS_USER_ASSETS` remains the binding name expected by `worker/index.js`.
3. The obsolete `acms-user-assets-preview` bucket string is absent from active Wrangler configuration and setup instructions; it appears only in this QA record as the documented parent value.
4. No `r2.dev` public-access configuration is introduced.
5. JavaScript syntax validation is rerun with Node `--check`.
6. Unchanged-file hash comparison against parent candidate is performed to detect accidental edits.
7. ZIP integrity is tested after packaging.

## Runtime validation still required
- `wrangler deploy --dry-run` using the Founder workstation Wrangler installation.
- Worker preview deployment only after separate Founder ACC.
- Authenticated R2 upload/read/delete E2E.
- Supabase JWT → Neon CRUD and two-user RLS runtime tests.
- Gemini and browser regression gates.

## Risk and rollback
**Risk if left unchanged:** a later Worker deployment would bind to a non-canonical/nonexistent preview bucket and R2 routes could fail at runtime.

**Risk of this change:** low; limited to infrastructure target selection. A wrong production bucket binding could direct writes to an unintended bucket, which is why the actual bucket was verified before the edit.

**Rollback:** restore `bucket_name` to the parent candidate value and use the original RC35NR-A1 ZIP. No database/data rollback is required because this artifact is not deployed.
