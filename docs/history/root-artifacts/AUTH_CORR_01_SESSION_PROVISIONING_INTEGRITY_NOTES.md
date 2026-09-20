# AUTH-CORR-01 — Session Refresh + Provisioning/Invite Integrity

Parent: ACMS R12 AM2-C2 Fast Execution + Authorization Expansion
Date: 2026-08-20

## Purpose

Correct intermittent authentication failures without deleting/recreating users and without changing database ownership identifiers.

## Corrected contracts

1. **Proactive session refresh**
   - Refresh is attempted before the access token reaches expiry.
   - Refresh is also retried once when the Auth server explicitly reports an expired/bad JWT.

2. **Single-flight refresh**
   - Concurrent protected requests share one in-flight refresh operation.
   - Prevents parallel requests from racing on the same refresh token.
   - Rotated refresh tokens are persisted immediately.

3. **Authentication is separated from workspace startup**
   - A successful Supabase login is verified with `/auth/v1/user` before being accepted.
   - Privacy Vault or data-loading failure after successful Auth no longer clears a valid Auth session.
   - Transient restore failures no longer erase a stored session.
   - Trusted-device Vault failures no longer erase Simpan Login.

4. **Invite password is verify-before-success**
   - Invite session is refreshed when near expiry and retried once for explicit expired JWT.
   - After `updateUser(password)`, ACMS performs a fresh password sign-in against the same invited identity.
   - The UI may say the password was successfully created only after that login succeeds.
   - If verification is not ready, the invite state is retained; the user is told not to recreate the account.

5. **More accurate login errors**
   - `invalid_credentials`: email/password do not match; do not recreate the account as the first response.
   - `email_not_confirmed`: confirmation must be completed.
   - post-auth Vault/workspace failures are shown separately from Auth failure.

## Manual create-user behavior

This corrective does not invent or inspect user passwords and does not expose privileged Supabase keys to the browser. If a user was created manually through an administrator path, ACMS can verify the credentials only by a real password sign-in. A true `invalid_credentials` response from Supabase is therefore treated as an Auth/provisioning issue, not hidden by delete/recreate automation.

For an administrator-created account intended for immediate email/password login, the provisioning path must actually set a password and satisfy the project's email-confirmation/password policy. Account deletion/recreation is explicitly not used as an automatic repair because changing the Auth UUID can break ownership continuity in downstream data.

## Security invariants

- No database migration.
- No Auth user deletion/recreation/reset performed by this corrective.
- No service-role/secret key added to browser assets.
- Existing Administrator/System Maintainer gates unchanged.
- Existing Risk-D destructive action block unchanged.
