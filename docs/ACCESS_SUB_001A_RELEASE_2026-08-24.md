# ACCESS-SUB-001A — Registration + Access Gate

**Date:** 2026-08-24  
**Status:** CANDIDATE — local static/targeted QA complete; live Auth/R2/browser QA and deployment not performed.  
**Founder-approved baseline:** `HCMS_UX_COMP_003_CENTER_CONTROL_WAKE_HIERARCHY_CORRECTIVE_CANDIDATE_2026-08-24.zip`  
**Baseline SHA-256:** `2f0cf634df6cb58254d350fb58c687ea73160cf83e2e54bd4bc36a4ef9d6a17d`

## Founder Decision / Scope

Founder promoted UX-COMP-003 as the baseline for the next update and selected the first subscription work package: **001A Registration + Access Gate**.

This work package implements only:
1. **Daftar** button on Login.
2. Self-registration with name, email, password, and password confirmation.
3. Server-side **auto-confirmed Supabase account creation** using the already-existing server-only Supabase admin credential path used by the recovery/invitation bridge. No privileged key is added to frontend or `wrangler.jsonc`.
4. Access entitlement check before Privacy Vault / Treasury data load.
5. New accounts are routed to an Activation / Payment Gate.
6. Existing pre-gate accounts are grandfathered so this update does not unexpectedly lock existing users.
7. Administrator account bypasses the payment gate server-side using the existing `ACMS_FOUNDER_USER_ID` identity check.
8. Access service failures fail closed: authenticated session may remain, but ACMS private/financial data is not loaded until entitlement can be verified.

## Explicitly Not Included Yet

- QR payment image/configuration.
- Payment amount/instruction configuration.
- Payment proof upload.
- System Maintainer payment inbox.
- Approve / hold / reject actions.
- 10-minute auto-activation policy.
- Monthly/custom/lifetime subscription editing.
- Payment proof 30-day retention / cleanup.

Those remain for later packages (`PAY-PROOF-001B`, subscription activation/control, and retention/cleanup).

## Access Model

Private R2 namespace:

`__access/subscription/{user_id}.json`

Initial status vocabulary prepared by 001A:

- `ADMINISTRATOR` — allowed; payment bypass.
- `LEGACY_ACTIVE` — allowed; account predates activation gate and has no entitlement record.
- `PAYMENT_REQUIRED` — denied from app; shown Payment Gate.
- Future-compatible recognized statuses: `ACTIVE`, `AUTO_ACTIVE_UNVERIFIED`, `LIFETIME`, `ON_HOLD`, `SUSPENDED`, `EXPIRED`.

### Cutoff

`ACMS_ACCESS_GATE_CUTOFF_ISO = 2026-08-24T14:55:00.000Z` (21:55 WIB).

Accounts created at/after this cutoff and without an entitlement record are automatically repaired into `PAYMENT_REQUIRED`. Accounts created before it and without a record are treated as `LEGACY_ACTIVE`.

This preserves existing users while making the default for new accounts payment-gated. If Founder creates a legitimate pre-deployment account after this cutoff, the cutoff must be reviewed before deployment so that account is not unintentionally treated as new/payment-required.

## Auth / Auto-confirm Design

Browser -> same-origin `/api/auth/register-self` -> Worker -> existing server-only Supabase Admin credential -> create user with `email_confirm: true` -> verify password session -> return verified session -> create/check access entitlement -> Payment Gate.

The browser never receives or stores the Supabase admin credential. The new registration endpoint is same-origin, JSON-only, size-limited by the existing Auth bridge body parser, and rate-limited using the same in-memory policy family used by the current recovery bridge.

## Protected Startup Ordering

For ordinary Login, session restore, and trusted-device restore:

`authenticated session -> /api/access/status -> [allowed?] -> Privacy Vault -> showApp() -> loadAllData()`

If not allowed:

`authenticated session -> Payment Gate`

No Treasury / transaction load occurs from `showPaymentGate()`.

## Production Files Changed

- `public/index.html`
- `public/assets/app.js`
- `public/assets/access-subscription.css` (new canonical scoped style owner for registration/payment gate)
- `worker/index.js`
- `worker/recovery-auth.js`
- `wrangler.jsonc` (adds only the access-gate cutoff variable; no new secret)

## Database / RLS Impact

**None.** No Neon/Supabase database schema, table, RPC, RLS, or owner-blind rule changed.

## Storage Impact

One small JSON entitlement object may be created per new user in private R2. 001A stores no screenshots or payment proof files.

## Security / Privacy Impact

- No privileged Supabase credential is placed in frontend/static files.
- Existing server-only admin credential is reused for confirmed account creation.
- Access status is server-authoritative.
- Administrator bypass is server-side, not email-based and does not expose the Founder UUID in UI.
- Access check happens before Privacy Vault and financial data load.
- Access-store outage is fail-closed.
- Existing account protection: `/api/access/register` will not downgrade a pre-cutoff legacy account.

## Rollback

Restore exact UX-COMP-003 baseline package:

`HCMS_UX_COMP_003_CENTER_CONTROL_WAKE_HIERARCHY_CORRECTIVE_CANDIDATE_2026-08-24.zip`

SHA-256:

`2f0cf634df6cb58254d350fb58c687ea73160cf83e2e54bd4bc36a4ef9d6a17d`

R2 entitlement objects created during testing are control-plane data and should not be blindly deleted during rollback. If a test account needs cleanup, Administrator should remove only that test account's `__access/subscription/{user_id}.json` record after confirming it is not a real user.

## Known Limitations / Next Gate

1. Browser/live Auth + real R2 runtime QA is still required.
2. Headless browser test was attempted locally but localhost navigation was blocked by the execution environment (`ERR_BLOCKED_BY_ADMINISTRATOR`), therefore browser PASS is not claimed.
3. `npm ci` timed out in this environment; Wrangler dry-run was not completed.
4. Current in-memory signup rate limits reduce casual abuse but are not a durable distributed anti-bot system. Before broad public launch, registration-abuse controls should be reviewed (e.g. Cloudflare-native rate limiting/Turnstile if justified).
5. Payment Gate is intentionally incomplete until 001B: no QR and no proof upload yet.
