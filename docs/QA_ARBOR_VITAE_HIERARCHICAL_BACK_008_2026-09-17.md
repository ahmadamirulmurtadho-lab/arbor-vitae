# QA — ARBOR VITAE HIERARCHICAL BACK 008

**Date:** 2026-09-17  
**Candidate:** `ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008-20260917`  
**Status:** Focused deterministic QA PASS; Founder mobile/browser runtime verification required; NOT DEPLOYED.

## Focused Contract

1. Login is history depth 0.
2. Launcher is history depth 1.
3. ACMS, Learning, and Learning Activation are history depth 2.
4. Service Back returns to Launcher without account logout.
5. Launcher Back performs true logout and returns to Login.
6. Login Back is not trapped by Arbor Vitae and is handed to browser/OS.
7. Token activation replaces Activation with Learning so Back returns directly to Launcher.
8. Explicit in-app Return/Exit controls follow the same history stack as Android/browser Back.

## Deterministic Results

- `ARBOR_VITAE_HIERARCHICAL_BACK_008_harness.mjs`: **8/8 PASS**.
- `ARBOR_VITAE_BRAND_LIFECYCLE_007_harness.mjs`: **7/7 PASS**.
- `ARBOR_VITAE_VISUAL_CONTINUITY_006_harness.mjs`: **4/4 PASS**.
- `ARBOR_VITAE_RUNTIME_CORRECTIVE_005_harness.mjs`: **8/8 PASS**.
- `ARBOR_VITAE_AUTH_IDENTITY_003_harness.mjs`: **6/6 PASS**.
- `ARBOR_VITAE_LAUNCHER_001_harness.mjs`: **9/9 PASS**.
- `ARBOR_VITAE_LEARNING_TOKEN_001_harness.mjs`: **5/5 PASS**.
- `MEDIA_PICKER_SIMPLIFY_014B_harness.mjs`: **16/16 PASS**.
- `PERF_LAUNCH_012_014B_SUCCESSOR_harness.mjs`: **14/14 PASS**.
- `public/assets/app.js` syntax: **PASS**.
- Duplicate DOM IDs: **0**.
- Local `public/index.html` src/href/data-href refs: **183 checked / 0 missing**.
- `package.json`: byte-equivalent to parent.
- `package-lock.json`: byte-equivalent to parent.
- `wrangler.jsonc`: byte-equivalent to parent.
- `worker/index.js`: byte-equivalent to parent.
- `public/service-worker.js`: byte-equivalent to parent.
- `public/manifest.webmanifest`: byte-equivalent to parent.

## Runtime Verification Required

On Android Chrome and, if installed, PWA/standalone:

1. Login -> Launcher -> ACMS -> physical Back -> Launcher.
2. Launcher -> Learning -> physical Back -> Launcher.
3. Launcher -> Learning Activation -> physical Back -> Launcher.
4. Launcher -> ACMS -> in-app Exit -> Launcher -> physical Back -> Login.
5. Launcher -> Learning -> in-app Return -> Launcher -> physical Back -> Login.
6. After Launcher -> Login, confirm the account session is actually cleared.
7. At Login, press Back again and confirm the browser/PWA handles the final leave/exit naturally.
8. Repeat service entry/back cycles to confirm no history loop and no need for multiple Back presses.
9. Confirm logo lifecycle, Anime continuity, Learning entitlement, and ACMS data behavior remain as in Founder-PASS Brand Lifecycle 007.

## Not Claimed

- No Cloudflare deployment performed.
- No Android device/PWA physical Back test performed in this environment.
- No claim that a browser tab can be forcibly closed by web code.
