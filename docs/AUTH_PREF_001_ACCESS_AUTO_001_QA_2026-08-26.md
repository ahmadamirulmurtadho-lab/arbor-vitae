# AUTH-PREF-001 + ACCESS-AUTO-001 — QA Report

**Date:** 2026-08-26  
**Status:** LOCAL STATIC/TARGETED QA PASS / LIVE BROWSER + WORKER ENDPOINT + CROSS-DEVICE QA REQUIRED / NOT DEPLOYED

## 1. New Targeted Suite

`tests/AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs`

**22/22 PASS**

Coverage includes:
- unresolved/new auth boot defaults to Masculina;
- Login and Registration share the appearance state;
- Recovery can retain the Masculina backdrop while the recovery card remains fixed/decontaminated;
- authenticated app bridge and Worker endpoint exist;
- remote preference is user-ID-keyed server-side;
- preference JSON excludes raw account email and user-ID fields;
- POST is same-origin protected and authenticated;
- enum validation for Anime/theme/background;
- existing remote preference wins over the new default;
- remote control-plane failure does not overwrite a potentially existing remote preference;
- legacy same-device local preference migration;
- Settings/Personalization account-sync hooks;
- new build/cache markers;
- `AUTO_ACTIVE_UNVERIFIED` remains server-allowed;
- frontend access gate opens on `allowed: true`;
- auto-active path opens app and loads data;
- auto-activation remains explicitly unverified rather than falsely Administrator-approved;
- default feature policy keeps ordinary/default features active;
- System Maintainer global hard-pause remains authoritative.

## 2. Parent/Inherited Regression

- COMP-UX-008 + PAY-UX-003 compatibility, with only the superseded build-marker expectation updated for the test run: **42/42 PASS**.
- COMP-UX-007 + PAY-UX-002 compatibility, with only the superseded historical build-marker expectation updated for the test run: **59/59 PASS**.
- COMP-UX-006B + SYS-MAINT-003: **27/27 PASS**.
- COMP-UX-006 + AUTH-CLEANUP-002: **35/35 PASS**.
- PAY-RETENTION-001D: **47/47 PASS**.
- COMP-GUARD-001: **42/42 PASS**.
- AMI-LIB-RUNTIME-001C: **26/26 PASS**.
- AI-PROVIDER-ROUTER-001D: **82/82 PASS**.
- AI-PROVIDER-OBSERVABILITY-001E_R1: **76/76 PASS**.

Historical note:
- `SUBSCRIPTION_001C_harness.mjs` was previously run against this work tree and returned **47/48** because its historical assertion expects retention cleanup to remain deferred; the current package already contains the later accepted PAY-RETENTION-001D implementation. Its auto-activation/access checks passed. This is recorded as a superseded historical expectation, not a new ACCESS-AUTO-001 regression.
- `COMP_UX_006A_harness.mjs` is hardcoded to an old `/mnt/data/comp_ux_006a_work` path in this package and is not used to claim current QA; the later Auth Cleanup suite provides the relevant current auth contract coverage.

## 3. Static Integrity

- Production JavaScript/MJS syntax: **102 files PASS** via `node --check`.
- `public/index.html`: **754 IDs / 754 unique / 0 duplicate**.
- HTML local `src`/`href` references: **166 checked / 0 missing**.
- Owner Library: **5,313/5,313 files byte-identical** to the exact uploaded parent.
- `database/` directory: **byte/file diff unchanged** from parent.
- `worker/account-feature-policy.js`: **unchanged** from parent.

## 4. Scoped-Diff Result

Before release/state documentation updates, the production/test diff against the uploaded parent is limited to:
- `public/assets/login-appearance-hotfix7b.js`;
- `public/assets/app.js`;
- `worker/index.js`;
- `public/assets/anime-settings-hotfix7b.js`;
- `public/assets/login-anime-selector-hotfix7b.js`;
- `public/assets/personalization-hotfix7g.js`;
- `public/index.html`;
- new `tests/AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs`.

Documentation/manifest/state files are then updated only to record this candidate and its evidence.

## 5. Tooling Limitation

Attempted:

`npm ci --ignore-scripts --no-audit --no-fund`

The install exceeded the available execution window and was stopped. Partial `node_modules` was removed and is **not** included in the candidate.

Therefore:
- full Worker-module runtime import: **NOT RUN / NOT CLAIMED** because the local package dependency set is unavailable;
- Wrangler dry-run: **NOT RUN / NOT CLAIMED**;
- Cloudflare deployment: **NOT RUN**;
- real browser visual QA: **NOT RUN**;
- real second-device synchronization: **NOT RUN**.

## 6. Mandatory Live Acceptance After Founder Deploys

### A. New / Unconfigured Auth Default
1. Use a fresh browser/device with no ACMS appearance cache.
2. Open Login: Masculina must be the default auth experience.
3. Open Registration: it must use the same Masculina default.
4. Open Forgot Password/Recovery: the Masculina backdrop may remain, but the Recovery card/inputs/actions must retain the fixed COMP-UX-008 visual contract with no theme blur/tint contamination.

### B. Existing Account Preference / Cross-Device
1. Device A: authenticate and choose a non-default appearance (for example Feminina or Anime OFF), then save.
2. Log out and sign in again on Device A: the account preference must restore.
3. Device B with no local ACMS cache: before authentication it must safely show Masculina default.
4. After successful authentication on Device B, it must switch to the saved account preference.
5. Change the appearance on Device B, save, then authenticate again on Device A; the latest account preference should restore.
6. Simulate temporary preference-endpoint failure if possible: the UI may fall back locally, but must not silently overwrite the previously stored remote preference.

### C. Existing Local Preference Migration
1. Use an account that has an older same-device local appearance preference but no remote `AUTH-PREF-001` record.
2. Authenticate on that same device.
3. Existing local preference should remain and be migrated to account storage rather than being replaced by Masculina.

### D. Auto-Active Access
1. Use a test account with `PENDING_REVIEW` and an elapsed auto-activation deadline.
2. Refresh/access status until the server reconciles it to `AUTO_ACTIVE_UNVERIFIED`.
3. `/api/access/status` must report `allowed: true`.
4. The application must open and load normal data instead of remaining on Payment Gate.
5. Default/ordinary features (Fifi, Fafa, Dokter Ami, Clinic, Music) must be available unless an Administrator/System Maintainer policy intentionally pauses a feature.
6. UI may state that payment is not yet Administrator-verified; it must not mislabel the account as Administrator-approved.
7. Later Administrator approval must continue through the existing subscription action path without requiring changes to this candidate.

### E. Core Smoke
At minimum after deployment: Login, logout, Registration, Forgot Password, Settings theme/Anime save, payment gate, auto-active account entry, Treasury data load, Companion entry, Dokter Ami entry, System Maintainer hard-pause behavior, mobile and desktop.

## 7. QA Conclusion

**LOCAL STATIC/TARGETED QA: PASS.**  
**LIVE WORKER/BROWSER/CROSS-DEVICE: NOT TESTED / NOT CLAIMED PASS.**  
**DEPLOYMENT: NOT RUN.**
