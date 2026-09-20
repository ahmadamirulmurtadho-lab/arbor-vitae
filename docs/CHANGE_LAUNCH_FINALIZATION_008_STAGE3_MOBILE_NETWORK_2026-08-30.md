# CHANGE — LAUNCH FINALIZATION 008 STAGE 3 — Mobile & Network Reliability

Date: 2026-08-30
Status: CANDIDATE — NOT DEPLOYED

## Exact parent

- `ACMS_LAUNCH_FINALIZATION_008_STAGE2_AUTH_REGISTRATION_CANDIDATE_2026-08-30.zip`
- SHA-256: `501db4fa45e4456f12caf4719062dadc249a72869441203ac5fa4920d3b23350`

## Purpose

Harden login/registration behavior on unstable mobile networks without weakening Auth verification or replaying unsafe account-creation operations.

## Changes

### AUTH-MOBILE-NET-008-03A — Offline fail-fast

- Login and registration do not issue new Auth requests while `navigator.onLine === false`.
- Registration reports that no new account request was sent while offline.
- Login reports that credentials were not submitted while offline.

### AUTH-VERIFY-008-03B — Bounded post-grant verification recovery

- A session that already passed password grant but is waiting for `/auth/v1/user` verification now uses bounded staged retry delays: 1.2 s, 3 s, 7 s.
- Retry operates only on secondary session verification; it does not resend the password grant.
- Retry pauses offline and resumes immediately on reconnect.
- Explicit user retry resets the bounded verification backoff.

### AUTH-RESTORE-008-03C — Saved-session recovery after reload

- If a saved session exists but secondary identity verification fails transiently during startup, ACMS stages verification recovery instead of forcing another password grant.
- Identity remains locked until `/auth/v1/user` succeeds.

### ACCESS-NET-008-03D — Payment/access handoff resilience

- Access-status requests now have an explicit timeout.
- GET access checks receive at most one transient retry.
- `/api/access/register` also receives at most one transient retry because its existing Worker contract is idempotent per authenticated user.
- 429 and non-transient errors are not automatically retried.

### BUILD-008-STAGE3

Canonical candidate build ID:
`ACMS-LAUNCH-FINALIZATION-008-STAGE3-20260830`

## Preserved

- Stage-2 deterministic registration terminal routing.
- Supabase Auth identity verification.
- Referral economics and reward behavior.
- Payment entitlement rules.
- Existing server-side registration recovery contract.
- RLS / owner-blind / privacy design.
- Corrective 006 Companion/media behavior.

## Database / storage

- No migration.
- No R2 deletion.
- No Supabase Auth user mutation performed by QA.

## Rollback

Restore exact Stage-2 parent package above. No database rollback required.
