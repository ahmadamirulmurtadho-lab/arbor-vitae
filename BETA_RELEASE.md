# Arbor Vitae Candidate — Learning Dashboard 016

Build: ARBOR-VITAE-LEARNING-DASHBOARD-016-20260921.
Parent: `44430e6cf1cbc10bb98a026d846033daa818afc5` (AUTH-POSTLOGIN-015).
Local QA: all 11 current CI core suites, 12 JavaScript syntax checks, 180 fixture browser checks across six widths, and Wrangler dry-run PASS.
GitHub CI / deployment status must be read from the exact commit's Actions run; pending at authoring.

Five compact module entries, native scoped CSS, NeuroScribe availability panel, and corrected Sinaps activation history. No library/video/editor backend or fabricated learning progress.
See [release record](docs/LEARNING_DASHBOARD_016_RELEASE.md).

Historical entries below describe older builds. Their public Learning policy and release statuses are superseded by AUTH-ACCESS-LAUNCHER-014, AUTH-POSTLOGIN-015 and the current Founder instructions.

---

# Arbor Vitae Beta Candidate — Finance Planning 001

Current build: ARBOR-VITAE-FINANCE-PLANNING-001-20260921.
Parent: Learning Experience 011 at commit `8c895adf8d590b7ed8875d8fa9e816dbae9e2c9d`.
Status: CODED / STATIC REGRESSION PASS / NEON TEMP-MIGRATION PASS / PRODUCTION MIGRATION PENDING / NOT YET DEPLOYED.

Finance Planning 001 adds an incremental owner-blind Budget / Non-Budget planning layer to existing Treasury objects without creating a nested Kantong entity. Dynamic Budget is derived; Potential Income is planning-only in this version.

---

# Arbor Vitae Beta Candidate — Learning Experience 011

Current build: ARBOR-VITAE-BETA-LEARNING-EXPERIENCE-011-20260917.
Current parent: ACCOUNT-REGISTRATION-010. See CURRENT_RELEASE.md and docs/QA_LEARNING_EXPERIENCE_011.md.
Current status: PARTIAL PASS — 71 static/deterministic checks pass; browser/live QA NOT TESTED; NOT DEPLOYED.

## Historical Parent Notes — 1.1.6 / 010

- Date: 2026-09-17
- Candidate build: `ARBOR-VITAE-BETA-ACCOUNT-REGISTRATION-010-20260917`
- Direct parent: `ARBOR-VITAE-BETA-LEARNING-SCAFFOLD-009-20260917`
- Direct parent artifact: `Arbor_Vitae_Beta_1_1_LEARNING_SCAFFOLD_009_CANDIDATE_2026-09-17.zip`
- Direct parent SHA-256 verified: `b2451d7e217a94e17cf635470242d9c4e0d2fe6771774abcb953c2e6b9195cd4`
- Founder parent status: Learning Scaffold 009 runtime PASS.
- Status: **CANDIDATE — IMPLEMENTED LOCALLY — STATIC/DETERMINISTIC QA PASS — BROWSER RUNTIME NOT TESTED — NOT DEPLOYED**

## Founder direction implemented

Registration now creates an **Arbor Vitae ecosystem account**, not an ACMS-only identity. A new account must finish the registration/session-verification path before the user can proceed to the normal Arbor Vitae login and then to the service launcher. Registration completion no longer auto-enters the launcher.

Service entitlements remain separate:
- Arbor Vitae account identity is global.
- Arbor Vitae Learning public shell remains public.
- Ruang Sinaps keeps the existing exclusive token entitlement.
- ACMS access/payment remains service-specific and is checked when ACMS is opened.

## Canonical owners audited

- `public/index.html` — active auth/registration UI.
- `public/assets/app.js` — active registration, login/session, launcher, and ACMS-access entry logic.
- `worker/index.js` — existing registration/auth/access backend owner; **read-only, unchanged**.

No new auth provider, registration endpoint, router, framework, database, RLS policy, token format, or external library was added.

## Files changed vs direct parent

Runtime:
- `public/index.html`
- `public/assets/app.js`

Regression contracts:
- `tests/ARBOR_VITAE_ACCOUNT_REGISTRATION_010_harness.mjs` — new
- `tests/ARBOR_VITAE_AUTH_IDENTITY_003_harness.mjs` — updated for Founder-overridden registration identity contract
- `tests/ARBOR_VITAE_AUTH_LAUNCHER_005_harness.mjs` — updated for inherited Ruang Sinaps / successor cache contract
- `tests/ARBOR_VITAE_HIERARCHICAL_BACK_008_harness.mjs` — successor identity/cache acceptance
- `tests/ARBOR_VITAE_LEARNING_SCAFFOLD_009_harness.mjs` — successor identity/cache acceptance

Documentation:
- `BETA_RELEASE.md`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/CHANGE_ARBOR_VITAE_ACCOUNT_REGISTRATION_010_2026-09-17.md`
- `docs/QA_ARBOR_VITAE_ACCOUNT_REGISTRATION_010_2026-09-17.md`

## Behavioral changes

1. Registration CTA and form now explicitly say `Daftar Arbor Vitae` / `Buat Akun Arbor Vitae`.
2. Registration referral copy no longer presents ACMS/HCMS as the account identity.
3. Existing `/api/auth/register-self` flow is preserved.
4. After a registration is truly completed and its session verified, the provisional registration session is signed out/cleared and the user is returned to **Arbor Vitae Login** with email retained and a success notice.
5. Only after the user logs in normally can they enter the Arbor Vitae launcher.
6. `/api/access/register` is no longer called as part of generic Arbor Vitae account registration; ACMS access intent is registered only when the user actually chooses ACMS.
7. Existing public Learning / Ruang Sinaps behavior from 009 is unchanged.

## Security / backend impact

- `worker/index.js`: unchanged.
- `worker/administrator.js`: unchanged.
- database files: unchanged.
- RLS: unchanged.
- Supabase/Neon config: unchanged.
- secrets/keys: unchanged.
- Ruang Sinaps token system: unchanged.
- no deployment performed.

## QA summary

Deterministic/static:
- Account Registration 010: **6/6 PASS**
- Learning Scaffold 009 successor: **9/9 PASS**
- Hierarchical Back 008 successor: **8/8 PASS**
- Brand Lifecycle 007: **7/7 PASS**
- Visual Continuity 006: **4/4 PASS**
- Runtime Corrective 005: **8/8 PASS**
- Auth Identity 003 successor: **6/6 PASS**
- Auth Launcher 005 successor: **10/10 PASS**
- Launcher contract: **9/9 PASS**
- Ruang Sinaps token contract: **5/5 PASS**
- Media Picker 014B: **16/16 PASS**
- PERF 014B successor: **14/14 PASS**
- JS syntax: **PASS**
- Duplicate DOM IDs: **0**
- Local HTML asset references: **187 checked, 0 missing**

Browser/runtime registration on a deployed device: **NOT TESTED** in this environment. Do not promote to runtime PASS until Founder verifies account creation -> return to login -> login -> launcher.

## Founder runtime test requested

1. Logout fully to Arbor Vitae login.
2. Choose `Daftar Arbor Vitae`.
3. Create a fresh test account.
4. Confirm registration completes and returns to Arbor Vitae login, not directly to launcher.
5. Confirm email is retained in the login field and a success notice appears.
6. Login with the newly created account.
7. Confirm launcher opens only after successful login.
8. Confirm Arbor Vitae Learning public access still works.
9. Confirm Ruang Sinaps remains token-exclusive.
10. Open ACMS and verify existing ACMS entitlement/payment behavior remains intact.

## Rollback

Restore exact parent:
`Arbor_Vitae_Beta_1_1_LEARNING_SCAFFOLD_009_CANDIDATE_2026-09-17.zip`

SHA-256:
`b2451d7e217a94e17cf635470242d9c4e0d2fe6771774abcb953c2e6b9195cd4`
# Latest candidate: Learning Experience 011 — 2026-09-17

Current status and parent: see CURRENT_RELEASE.md.
Frontend-only Learning experience; static/deterministic QA PASS, browser/live QA NOT TESTED.
No deployment. Historical entries above describe earlier stages, not current QA.
