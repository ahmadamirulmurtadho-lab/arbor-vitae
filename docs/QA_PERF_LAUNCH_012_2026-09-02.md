# QA — PERF-LAUNCH-012

**Date:** 2026-09-02  
**Mode:** local deterministic/static regression; no deployment.

## New focused QA

- PERF-LAUNCH-012: 14/14 PASS
  - build/work-package identity
  - auth boot gate preservation
  - auth/payment critical CSS preservation
  - 25 app-only stylesheet staging
  - staging never disables/prevents auth controls
  - LCP high-priority optimized image
  - hidden app image lazy delivery
  - no four-frame anonymous startup preload
  - optimized image derivatives exist and are materially smaller
  - responsive Anime background derivatives
  - Login/Registration reliability contracts still present
  - Referral Paywall 009 contract still present

## Protected regressions

- LAUNCH_FINALIZATION_008_STAGE2_REGISTRATION_HANDOFF: 11/11 PASS
- AUTH_OPT_003_login_resilience: PASS
- REFERRAL_PAYWALL_BYPASS_009: 31/31 PASS
- REFERRAL_001B: 41 assertions PASS
- PAY_RETENTION_001D: 47/47 PASS
- PAY_RETENTION_001D_logic: 10/10 PASS
- CORRECTIVE_006_STAGE2: 12/12 PASS
- AMI_MEDICAL_PROVENANCE_001: 59/59 PASS

## Static integrity

- Production JS/MJS syntax: 128/128 PASS
- Production relative imports: 48/48 resolved
- DOM IDs: 898 total / 0 duplicate
- Local HTML refs (src/href/data-href/data-src/data-anime-thumb-src): 181/181 valid

## Exact-parent no-delta historical failures

The following harness failures were reproduced on exact Candidate 011 and therefore are not introduced by PERF-LAUNCH-012:

- `AUTH_CORR_01_session_provisioning_harness.mjs` — historical listener literal mismatch.
- `COMP_UX_006_AUTH_CLEANUP_002_harness.mjs` — historical registration call literal mismatch.
- `COMP_UX_007_PAY_UX_002_harness.mjs` — pre-existing assertion failure.
- `COMP_UX_008_PAY_UX_003_harness.mjs` — pre-existing assertion failure.
- `LAUNCH_AUTH_RELIABILITY_007_harness.mjs` — missing historical module/import in package.
- `LAUNCH_FINALIZATION_008_STAGE3_MOBILE_NETWORK_harness.mjs` — exact Stage-3 build literal.
- Stage 4/5/6A historical build-token assertions are stale on Candidate 011 as well.
- `AMI_ACCURACY_010_harness.mjs` retains 14 behavioral PASS with its exact Corrective-010 build assertion stale.

`AMI_EVIDENCE_ORCHESTRATION_011_harness.mjs` becomes superseded only at its `/api/version` work-package assertion because Candidate 012 correctly reports `PERF-LAUNCH-012`; its orchestration behavior is not modified.

## Environment limitations

- Chromium is installed, but navigation to both localhost and file:// was blocked by environment administrator policy (`ERR_BLOCKED_BY_ADMINISTRATOR`), so real browser acceptance is NOT claimed.
- `npm ci --ignore-scripts --no-audit --no-fund` timed out. Wrangler was not available as a complete install. The partial `node_modules` directory was removed.
- No Cloudflare deploy and no post-deploy PageSpeed rerun were performed.

## Release gate

Candidate may proceed to deployment only after Founder approval and then must be verified with real Login/Registration/Payment smoke tests plus PageSpeed Mobile/Desktop. Target remains >90 Performance while keeping Accessibility/Best Practices/SEO at 100.
