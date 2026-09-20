# ACMS RC35NR-A1.3 — Session Control Corrective QA

Date: 2026-08-16  
Candidate: v1.6.0-alpha5 R7 FIX9 RC35NR-A1.3  
Status: LOCAL STATIC QA PASS / NOT DEPLOYED

## Trigger evidence
Real browser QA on deployed RC35NR-A1.2 found that the visible `Keluar` control did not always perform logout: on a trusted device it preserved the persistent session and attempted to close the browser surface. `Muat ulang` only called `loadAllData()` and did not reload the document. This was verified against the deployed candidate source.

## Findings addressed
- **BUG-014 — HIGH — Logout semantic mismatch:** `Keluar` now performs remote Supabase sign-out when possible, always clears local/session runtime state, and returns to the Login view. It no longer calls the trusted-exit path.
- **BUG-015 — MEDIUM — Reload semantic mismatch:** `Muat ulang` now executes a real browser reload.
- **UX-016 — MEDIUM — Preserve existing data refresh:** prior `loadAllData({keepPeriod:true})` behavior remains as an explicit `Sinkronkan data` action.
- **AUTH-017 — HIGH — Preserve Trusted Exit:** prior trusted-session-preserving close path is retained separately as `Tutup ACMS`; it requires an enabled Trusted Device and otherwise warns instead of silently changing session semantics.

## Files changed
- `public/assets/app.js`
- `public/index.html`
- `public/config.js` (version comment only)
- `package.json`
- `CURRENT_RELEASE.md`
- `PANDUAN_SETUP_DAN_DEPLOY_RC35NR_A1.md`
- `DEPLOY_MANIFEST.json`
- `RC35NR_A1_3_SESSION_CONTROL_CORRECTIVE_QA.md` (new)

## Local QA evidence
- JavaScript syntax: **56/56 PASS**.
- `performTrueLogout()` contains Supabase sign-out + `clearSession()` + `showLogin()` and does **not** call `attemptCloseApplication`: **PASS**.
- `performTrustedExit()` retains `setTrustedSessionPersistence(true)` + `clearRuntimeForTrustedExit()` + trusted closed-view path: **PASS**.
- `Muat ulang` path calls `window.location.reload()`: **PASS**.
- `Sinkronkan data` path retains `loadAllData({keepPeriod:true})`: **PASS**.
- Session-control DOM IDs are unique across topbar/sidebar/settings: **PASS**.
- `app.js` immutable cache query bumped to `rc35nr-a1-3`: **PASS**.
- R2 binding still targets `acms-user-assets-production`: **PASS**.
- Production config placeholders remain absent: **PASS**.
- Canonical Memory raw package remains excluded: **PASS**.
- ZIP integrity/checksum: generated after manifest finalization.

## Limitations / runtime gates
Static QA cannot prove browser logout, reload navigation, Trusted Exit startup, network sign-out, or two-user RLS isolation. Those remain mandatory after Wrangler dry-run and an explicitly approved deployment.

## Test plan after deployment
1. Login User A.
2. Click `Sinkronkan data`; verify data refresh without full page reload.
3. Click `Muat ulang`; verify document reload and expected session restoration.
4. With Simpan Login enabled click `Tutup ACMS`; verify trusted startup remains available.
5. Re-enter User A, click `Keluar`; verify Login view appears and a page reload does not silently restore the signed-out session.
6. Login User B and verify User A Treasury/transaction markers are invisible (RLS isolation).

## Rollback
Use RC35NR-A1.2 for preview forensic rollback or RC34-R1 as the official product rollback baseline. No database rollback is required because A1.3 makes no database change.
