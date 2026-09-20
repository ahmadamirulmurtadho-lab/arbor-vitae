# QA RECORD — ARBOR-VITAE-AUTH-LAUNCHER-004

Date: 2026-09-17  
Candidate: `ARBOR-VITAE-BETA-AUTH-LAUNCHER-004-20260917`  
Parent SHA-256: `4aa1dff6aaeec5c7b664ec357628802bb403672570eb0cb6aeaf7daad66068ca`  
Status: **FOCUSED STATIC QA PARTIAL PASS — BROWSER/WRANGLER NOT VERIFIED — NOT DEPLOYED**

## Scope under test

- Arbor Vitae identity on login/registration/recovery.
- Senja / Anime default retained for auth and authenticated launcher.
- Two-logo launcher: Arbor Vitae Learning + ACMS.
- Learning entitlement recheck and token activation routing.
- Service exit from ACMS/Learning returns to launcher while preserving authenticated session.
- True logout remains launcher-level.
- Regression guard for Media Picker 014B.

## PASS evidence

- Production syntax checks: four directly relevant JS files PASS.
- Arbor Vitae auth identity harness: 6/6 PASS.
- Arbor Vitae launcher contract harness: 9/9 PASS.
- Learning token harness: 5/5 PASS.
- Media Picker 014B regression harness: 16/16 PASS.
- Mobile/network launcher inheritance assertions printed PASS.
- PERF 014B successor harness: 14/14 PASS.
- Duplicate DOM ID: 0.
- Local HTML references checked: 183; missing: 0.
- Exact-parent fidelity confirmed for package files, Wrangler config, Worker entrypoint, service worker, and manifest.

## NOT PASS / NOT CLAIMED

1. `LAUNCH_AUTH_RELIABILITY_007_harness.mjs`
   - Not completed in this environment because `@neondatabase/serverless` was not materialized correctly after local `npm ci`.
   - This is an execution-environment limitation; it is not treated as application PASS or FAIL.

2. `LAUNCH_FINALIZATION_008_STAGE4_A11Y_SEO_harness.mjs`
   - 17/19 PASS.
   - Remaining assertions concern a historical build identity and hidden memory-file input naming. The build identity expectation is stale relative to 014B/Arbor candidate lineage; the hidden-memory assertion predates this scope.
   - No unrelated corrective patch was made merely to force this legacy harness green.

3. Wrangler dry-run
   - Attempted; tool execution did not complete before timeout.
   - Status: NOT VERIFIED / NOT CLAIMED PASS.

4. Browser runtime
   - Desktop and mobile visual/runtime QA has not been executed in this environment.
   - Required Founder verification after deployment candidate is prepared.

## Required Founder runtime checks before promotion

- Login surface shows Arbor Vitae, not ACMS as global identity.
- Registration and recovery surfaces use Arbor Vitae identity.
- Default login/launcher background remains Senja / Anime Masculina when no account preference overrides it.
- Launcher has no large cut-off dark panel.
- Launcher shows exactly two primary entries: Arbor Vitae Learning and ACMS.
- Launcher Anime can be dragged without blocking service buttons.
- Locked Learning click opens token activation; active Learning click opens Learning directly.
- ACMS `Kembali ke Arbor Vitae` preserves account session and returns to launcher.
- Learning `Kembali ke Arbor Vitae` preserves account session and returns to launcher.
- Launcher `Keluar Akun` performs true account logout.
- Existing ACMS internal personalization and Media Picker 014B still behave correctly.

## Rollback

Use exact parent ZIP `Arbor_Vitae_Beta_1_Brand_Learning_Token_CANDIDATE_2026-09-17(1).zip` with SHA-256 `4aa1dff6aaeec5c7b664ec357628802bb403672570eb0cb6aeaf7daad66068ca`.
