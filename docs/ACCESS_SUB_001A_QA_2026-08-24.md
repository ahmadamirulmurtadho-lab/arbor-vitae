# ACCESS-SUB-001A QA — 2026-08-24

## Targeted Contract

`tests/ACCESS_SUB_001A_harness.mjs`: **29/29 PASS**

Validated contracts include:
- Login contains Daftar entry.
- Registration view has name/email/password/confirmation fields.
- Minimum password length is 8.
- Browser registration uses same-origin Auth bridge.
- Server creates user with `email_confirm: true` and returns `auto_confirmed: true` session contract.
- Self-registration is rate-limited and same-origin.
- No privileged Supabase credential is exposed in frontend or deploy vars.
- Access status and registration endpoints are authenticated/self-scoped as applicable.
- Administrator bypass is server-side and UI does not expose Founder ID.
- Existing login / restored session / trusted startup enforce access before Privacy Vault and `loadAllData()`.
- Access-service failure fails closed.
- New account after cutoff -> `PAYMENT_REQUIRED`.
- Existing pre-cutoff account -> `LEGACY_ACTIVE`.
- Legacy account cannot be downgraded by self-registration endpoint.
- R2 entitlement uses dedicated private namespace.
- Payment page intentionally defers QR/proof to 001B.

## Static Verification

- `public/assets/app.js`: Node syntax PASS.
- `worker/index.js`: Node syntax PASS.
- `worker/recovery-auth.js`: Node syntax PASS.
- Public asset JS syntax: **84/84 PASS**.
- Duplicate DOM IDs: **0**.
- Missing local HTML asset references: **0**.

## Targeted Regression

- `AUTH_CORR_02_invite_finalization_harness.mjs`: PASS.
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**.
- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**.
- `AMI_OWNER_LIBRARY_RUNTIME_001A_R2_CITATION_INTENT_CLEAN_UX_harness.mjs`: **22/22 PASS**.
- `ARCH_INVENTORY_001_UX_COMP_001_harness.mjs`: **14/14 PASS**.
- `UX_COMP_003_harness.mjs`: **17/17 PASS**.

## Historical Harnesses with Baseline-Identical Stale Expectations

The following already fail on the exact UX-COMP-003 baseline before ACCESS-SUB-001A changes and are not claimed as new regressions:
- `AUTH_CORR_01_session_provisioning_harness.mjs` — stale exact copy/cache assertions.
- `AUTH_OPT_003_login_resilience_harness.mjs` — stale exact `app.js` cache marker assertion.
- `system_maintainer_am2_static_harness.mjs` — expected count mismatch already present on baseline.

## Browser / Runtime

Attempted headless Chromium + Playwright against local actual files. Environment blocked localhost navigation with `ERR_BLOCKED_BY_ADMINISTRATOR`.

**Browser runtime status: NOT RUN / NOT CLAIMED PASS.**

## Wrangler

`npm ci --no-audit --no-fund` timed out. Worker imports therefore could not be fully executed locally with production dependencies.

**Wrangler dry-run: NOT RUN / NOT CLAIMED PASS.**

## Required Founder Live QA

1. Existing user login -> ACMS opens normally (grandfathered / allowed).
2. Administrator login -> never sees Payment Gate.
3. New email -> Daftar -> account auto-confirmed -> Payment Gate appears.
4. Payment-gated account -> app/Treasury data does not appear behind the gate.
5. Logout from Payment Gate -> returns to Login.
6. Reload Payment Gate session -> returns to Payment Gate.
7. Invitation/password setup still functions.
8. Mobile 390x844 and desktop 1440x900 visual sanity for Login/Daftar/Payment Gate.
