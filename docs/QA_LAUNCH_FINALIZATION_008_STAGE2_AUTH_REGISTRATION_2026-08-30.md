# QA — LAUNCH FINALIZATION 008 STAGE 2 — AUTH & REGISTRATION

Date: 2026-08-30  
Scope: Stage-2 micro/focused QA only. Full launch QA belongs to the later workflow gate.  
Deployment: NOT DEPLOYED.

## New focused harness

`tests/LAUNCH_FINALIZATION_008_STAGE2_REGISTRATION_HANDOFF_harness.mjs`

Result: **10/10 PASS**.

Behavior proven with controlled function execution / source contract:

1. Payment-required registration terminates at the existing payment/access gate without running Privacy unlock.
2. Already-active access proceeds through Privacy unlock to App/data load.
3. Privacy failure after successful registration becomes explicit recovery rather than stale registration.
4. Normal registration remains editable in `READY`.
5. Provisional session becomes `VERIFYING_CREATED_ACCOUNT` with `Verifikasi Sesi`.
6. Existing-created-account resume becomes `RESUMING_CREATED_ACCOUNT` while keeping password input available.
7. `finishRegistration()` now calls explicit post-registration continuation rather than ending at a bare access check.
8. User-facing provisional copy states that the account has already been created.
9. Existing single-flight and `resume_session` idempotency safeguards remain present.
10. Modified app asset receives `postreg=008` cache token.

## Focused protected regression

`tests/AUTH_OPT_003_login_resilience_harness.mjs`: **PASS**.

Confirmed preserved:
- bounded login retry;
- invalid credential no-retry semantics;
- rate-limit no-retry semantics;
- provisional session preservation;
- `/user` verification retry without a second password grant;
- identity mismatch rejection;
- rotated token preservation;
- deprecated invitation flow remains removed.

`tests/AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs`: 20 behavioral checks PASS; two historical exact build/cache marker assertions FAIL because their expected legacy marker predates the current Release 007/Stage-2 token. Classified **SUPERSEDED STATIC CONTRACT**, not a new functional regression.

`tests/ACCESS_SUB_001A_harness.mjs`: passes through the original registration/Auth assertions, then fails one historical ordered-token assertion expecting `enforceAccessGate` directly inside the registration submit block. Stage 2 intentionally routes that same gate through `continuePostRegistrationAccess()`. Classified **SUPERSEDED STATIC CONTRACT**. The historical test was not edited merely to manufacture PASS.

## Syntax

- `public/assets/app.js`: `node --check` PASS.
- new Stage-2 harness: `node --check` + execution PASS.
- focused secret-value scan on changed functional files: PASS.
- modified `app.js` local asset reference: PASS.

## NOT TESTED in Stage 2

- Real production new-account registration mutation.
- Real payment-page transition on Cloudflare deployment.
- Real referral-bonus account transition.
- Real mobile browser/network behavior.
- Full regression suite.
- Lighthouse/PageSpeed canonical URL.
- `npm ci` / Wrangler dry-run for this Stage-2 candidate.
- Deployment.

These are intentionally reserved for later workflow stages/gates.

## QA decision

**STAGE 2 FOCUSED QA PASS — CANDIDATE MAY PROCEED TO STAGE 3 AFTER FOUNDER ACC.**
