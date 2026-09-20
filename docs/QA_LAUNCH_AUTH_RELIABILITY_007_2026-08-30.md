# QA — LAUNCH AUTH RELIABILITY 007

Date: 2026-08-30  
Canonical build: `ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830`

## Deterministic Auth transaction harness

`tests/LAUNCH_AUTH_RELIABILITY_007_harness.mjs`: **10/10 PASS**.

Runtime scenarios:

1. ordinary registration without referral creates exactly one user and returns a verified session;
2. valid referral capture succeeds without a second user create;
3. transient referral store failure preserves successful Auth and reports pending referral;
4. post-create sign-in failure returns truthful 202 and `resume_session` recovers without another create;
5. transient `/user` verification preserves a provisional unverified session;
6. an existing identity with the correct password recovers safely;
7. password-policy rejection returns explicit sanitized `PASSWORD_POLICY_REJECTED`;
8. unknown create outcome is reconciled by sign-in and create is not retried;
9. anonymous desktop/mobile controls stay gated until `acms:auth-ready`;
10. canonical build/cache/single-flight/silent-music guards are present.

## Static and structural QA

- JS/MJS syntax: **250/250 PASS**.
- DOM IDs: **893 checked, 0 duplicates**.
- Local HTML references: **180 checked, 0 missing**.
- Relative import scan: one historical test-only missing helper (`tests/ami-medlineplus.js`), also absent in the exact parent; no production import failure.
- Potential hardcoded secret value scan: **0 files**.
- Public secret identifier scan: one safe warning comment in `public/config.js`; no secret value.

## Focused regression matrix

Direct PASS suites include:

- `AUTH_OPT_003_login_resilience_harness.mjs`
- `LAUNCH_AUTH_RELIABILITY_007_harness.mjs`
- `REFERRAL_001B_harness.mjs` — 41 assertions
- `REFERRAL_001C_REWARD_PAYOUT_001A_harness.mjs` — 48 assertions
- `REFERRAL_001C_REWARD_PAYOUT_001A_static_integrity_harness.mjs` — 58 assertions
- `SUBSCRIPTION_001C_runtime_harness.mjs`
- `PAY_RETENTION_001D_logic_harness.mjs`
- `REWARD_ACCESS_CONVERSION_001A_runtime_harness.mjs`
- `REWARD_PAYOUT_001A_runtime_harness.mjs`
- `REWARD_PAYOUT_001B_R2_CONDITIONAL_harness.mjs`
- `MEDIA_ADMIN_MUSIC_CORRECTIVE_003_harness.mjs` — 14/14
- `CORRECTIVE_006_STAGE2_harness.mjs` — 12/12
- other protected runtime suites in the 21-suite focused run.

Eight legacy suites failed in the current tree and the exact pristine parent with the same exit status. Causes include old build-marker literals, exact source-order/literal assertions, old authorization-copy expectations, and unrelated baseline test debt. They are not new regressions. `ACCESS_SUB_001A` also fails identically because its extraction range includes later administrator endpoints containing `body.user_id`.

`REFERRAL_001A` passes on the parent but is **SUPERSEDED CONTRACT** on this release because it explicitly requires the removed browser referral preflight and old request literal. The new runtime harness plus `REFERRAL_001B/001C` test the replacement contract.

## npm and build gates

- `npm ci`: PASS; 35 packages installed, 36 audited, **0 vulnerabilities**.
- npm emitted an allow-scripts review warning for `esbuild@0.28.1` and `workerd@1.20260825.1`; install exited 0.
- Wrangler: `4.126.0`.
- `npm run dry-run`: PASS; 5,946 assets read; Worker upload 1,021.69 KiB / 220.29 KiB gzip; all expected bindings resolved.

## Local browser QA

- Desktop viewport: 1440×900 — login visible, Auth runtime `ready`, Login/Daftar enabled, no horizontal overflow, no console error/warning.
- Mobile viewport: 390×844 — login width ~354.9 px, registration width 370 px, no overflow, password minimum 8, controls enabled only after ready.
- Anonymous audio before interaction: no MP3/WAV request after the final corrective; only the default manifest is resolved.

## Production browser and HTTP QA

- Desktop and mobile live browser smoke: PASS with canonical build and no console error/warning.
- Pre-interaction live asset inventory: **0 MP3/WAV assets**.
- `/api/version`: 200, canonical build ID confirmed.
- HTML and Auth music API: `no-store`.
- Critical JS: 200, ETag present, `public, max-age=0, must-revalidate`.
- Auth music manifest: 200, `READY`; production current default during smoke was builtin.

## Real Auth mutation status

No real production registration/login was executed. `ACMS_QA_AUTH_EMAIL` and `ACMS_QA_AUTH_PASSWORD` were not available, and QA intentionally did not create or alter a production user. This is recorded as NOT TESTED, not inferred PASS.
