# CHANGE — LAUNCH FINALIZATION 008 STAGE 2 — AUTH & REGISTRATION

Date: 2026-08-30  
Status: CANDIDATE — NOT DEPLOYED

## Exact parent

- `ACMS_LAUNCH_AUTH_RELIABILITY_007_DEPLOYED_2026-08-30.zip`
- SHA-256: `0ee0c7a452c3bd6fb23c2005741277d75a885c0b546795228bd0f34ca9f0c998`
- Current live Worker Version ID remains `2602aa24-c0e4-4d48-8903-ed76b7e9dd7f` until a later deploy stage is explicitly executed.

## Change IDs

- `BUG-REG-POSTSUCCESS-008`
- `BUG-REG-VERIFY-008`
- `TEST-REG-HANDOFF-008`

## Confirmed problem

A successful registration could reach `enforceAccessGate()` and stop there. For `access.allowed === true`, the access function only returned an object; it did not unlock Privacy Vault, show the app, or provide another terminal UI transition. A real account could therefore exist while the ordinary registration form remained visible.

A provisional post-create session also intentionally stayed on the registration surface while secondary identity verification was pending. The state was truthful, but the UI looked too similar to a registration that had not succeeded.

## Corrective

### Explicit post-registration terminal continuation

Added `continuePostRegistrationAccess()`.

After the existing access-intent repair/write:

- denied/payment-required access remains owned by `enforceAccessGate()` and opens the existing payment/access recovery gate;
- allowed access now continues through the existing Privacy Vault unlock/setup flow and then opens the application;
- Privacy Vault failure becomes an explicit login/recovery path instead of silently leaving the registration form active.

No access entitlement rules were changed. Referral signup bonus behavior is preserved; if the account is legitimately already active, the user continues to PIN/Privacy/App rather than being forced into payment incorrectly.

### Explicit post-create registration state

Added `syncRegistrationPostCreateUi()`.

States:

- `READY`
- `VERIFYING_CREATED_ACCOUNT`
- `RESUMING_CREATED_ACCOUNT`

For a provisional session, email/referral/password fields are locked and the action becomes `Verifikasi Sesi`; the account is not recreated.

For an account that exists but whose session must be resumed, identity/referral fields are locked while password fields remain available and the action becomes `Lanjutkan Pendaftaran`.

### Cache token

The modified `app.js` URL gets the additional `postreg=008` token. The canonical live build ID itself remains Release 007 because this Stage-2 artifact is not deployed.

## Files changed

Functional:
- `public/assets/app.js`
- `public/index.html`
- `tests/LAUNCH_FINALIZATION_008_STAGE2_REGISTRATION_HANDOFF_harness.mjs`

Documentation:
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/ACMS_LAUNCH_FINALIZATION_008_STAGE1_AUDIT_2026-08-30.md`
- `docs/CHANGE_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_2026-08-30.md`
- `docs/QA_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_2026-08-30.md`
- `docs/LAUNCH_FINALIZATION_008_STAGE2_CHANGED_FILES.txt`

## Database / security impact

- Neon/PostgreSQL migration: none.
- Supabase Auth configuration: unchanged.
- RLS / owner-blind: unchanged.
- Referral economics: unchanged.
- Payment rules: unchanged.
- Service-role/client secret exposure: none added.

## Rollback

Restore exact deployed parent package:
`ACMS_LAUNCH_AUTH_RELIABILITY_007_DEPLOYED_2026-08-30.zip`

SHA-256:
`0ee0c7a452c3bd6fb23c2005741277d75a885c0b546795228bd0f34ca9f0c998`

No database rollback is required.
