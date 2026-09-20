# STORAGE-003A-R1 — Release Record

**Change ID:** BUG-STORAGE-003A-001 / STORAGE-003A-R1  
**Date:** 2026-08-27  
**Parent:** STORAGE-003A SHA-256 `3d3e0a3f1403e1e614824f4d7a142d00c76ee2e0b085d5226cc58cc9764c7d81`  
**Founder evidence:** Live screenshot: card visible, status `UNKNOWN`, all provider values `—`.

## Root cause

**CONFIRMED.** Frontend referenced `window.ACMSAIMaintainerBridge`, which does not exist. Canonical app runtime exports `window.ACMS_APP_BRIDGE` with `requestAIMaintainer`.

## Files changed

- `public/assets/system-maintainer-storage-health.js`
- `public/index.html` (build/cache marker only)
- targeted tests and release/state documentation

## Behavior

Before: Storage Health refresh failed before issuing the authenticated request.  
After: refresh uses the canonical authenticated app bridge; successful endpoint data renders Neon/R2/Supabase/headroom. HTTP errors show their status.

## Security / data impact

None. Worker endpoint and Administrator authorization are unchanged. No DB/RLS/Auth/storage mutation. No secret added. No auto-delete.

## Rollback

Restore parent STORAGE-003A package.

## Status

**LOCAL CORRECTIVE QA PASS — LIVE DEPLOYED BROWSER QA REQUIRED — NOT DEPLOYED BY AI.**
