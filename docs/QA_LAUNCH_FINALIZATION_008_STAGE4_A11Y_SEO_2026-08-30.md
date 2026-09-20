# QA — LAUNCH FINALIZATION 008 STAGE 4 — Accessibility & SEO

**Date:** 2026-08-30  
**Deployment:** NOT RUN

## Targeted Stage-4 harness

`tests/LAUNCH_FINALIZATION_008_STAGE4_A11Y_SEO_harness.mjs`

Result: **19/19 PASS**

Coverage:
- exactly one canonical main landmark;
- `.main` visual layout remains a non-landmark div;
- `lang="id"`;
- non-empty meta description;
- canonical Worker root;
- no meta refresh;
- accessible names for login/registration/payment/recovery forms;
- registration referral/password helper associations;
- payment-proof helper association;
- assertive login/registration/payment error regions;
- named System Maintainer media output;
- named hidden memory import controls;
- Stage-4 build identity;
- critical assets retain revalidation rather than one-year immutable semantics;
- all local HTML refs resolve;
- zero duplicate DOM IDs.

## Protected micro-regression

- `LAUNCH_FINALIZATION_008_STAGE2_REGISTRATION_HANDOFF_harness.mjs`: **11/11 PASS**.
- `CORRECTIVE_006_STAGE2_harness.mjs`: **12/12 PASS**.
- Stage-3 mobile/network harness: **12 behavioral assertions PASS** before its final exact literal `STAGE3` build-ID assertion. That final assertion is classified **SUPERSEDED CONTRACT**, because this candidate intentionally moves to `STAGE4`.
- `node --check public/assets/app.js`: PASS.
- `node --check worker/index.js`: PASS.

## Lighthouse / PageSpeed status

A valid live Lighthouse score was **not produced in this execution environment**.

The previously supplied screenshots are not accepted as the canonical ACMS score because that PageSpeed run audited a top-level 404/error document and reported elements (`meta refresh`, no meta description) that are not present in the exact deployed ACMS source.

Required later:
- run PageSpeed/Lighthouse against exactly `https://acms-companion-neon-preview.acmsreports.workers.dev/`;
- verify HTTP 200 and the expected build marker first;
- then require Performance, Accessibility, Best Practices, and SEO all >90 before final GO.

## Known open launch issue outside Stage-4 scope

`public/_headers` still contains `microphone=()` in Permissions-Policy, which conflicts with ACMS microphone capture. This was identified in Stage 1 and is intentionally not silently changed in the Accessibility/SEO stage.
