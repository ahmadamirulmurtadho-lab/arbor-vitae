# CHANGE — LAUNCH AUTH RELIABILITY 007

Date: 2026-08-30  
Scope: audit and minimum corrective for Auth, referral coupling, cache/build freshness, and registration/login music.  
Explicit non-goal: no new product feature, no RLS/schema/provider-policy expansion.

## Exact parent

- Archive: `acms_corrective_006_attachment_audio_trace_candidate_2026-08-30.zip`
- Verified SHA-256: `039a9a75998dab32428c3d312436def5091e0cdfd6303894ebed57cc96389d4b`
- Pre-deploy live version: `d7a07366-e0fe-4652-9598-ee38aa3b4bce`

## Validated root causes

1. Browser registration performed a mandatory referral validation request before Auth, while the server repeated validation; a temporary referral store failure could therefore block an otherwise valid account creation.
2. Account creation, password sign-in, `/user` verification, and referral capture were presented as one undifferentiated success/failure boundary. A later transient failure could be reported as registration failure even after the account existed.
3. Registration had no single-flight guard or bounded browser timeout. Retrying the visible operation could repeat work without an explicit recovery-only contract.
4. A successful password grant followed by transient `/user` failure did not have a durable browser recovery state.
5. Early anonymous rendering could reveal interactive controls before application handlers and the Auth client were ready.
6. `/assets/*` used one-year immutable caching even though filenames were not content hashed.
7. Music catalog failure silently selected the built-in track, which could play an old default before the Administrator-selected default was resolved.
8. Boot audio initialized eagerly on the anonymous surface.

## Corrective applied

### Auth and referral

- Removed mandatory browser referral preflight. Server remains the canonical syntax/deterministic-validation boundary.
- Referral storage/network errors no longer block account creation; they return `PENDING_RETRY` without inventing a successful capture.
- Added sanitized Supabase error classification, 12-second upstream timeout, and one bounded retry only for safe sign-in and `/user` reads. The create request is never automatically retried.
- Added explicit transaction states: `create_outcome`, `account_created`, `session_ready`, `recovery_pending`, and provisional `session.verified`.
- Added `resume_session:true`, which skips user creation and only re-establishes/verifies the session.
- Existing identity plus the correct password safely recovers through sign-in; wrong credentials return conflict guidance.
- Added browser registration single-flight and 18-second request timeout.
- Password-grant-accepted login stores a provisional session and retries `/user` on online/focus/explicit retry without submitting the password grant again.

### Mobile/desktop readiness

- Anonymous Login and Daftar controls are initially disabled by the early startup module.
- Premature form submits are blocked with a neutral preparation notice.
- Controls are released only after `bindEvents`, valid Auth/data configuration, and API client initialization, via `acms:auth-ready`.

### Cache and build

- Canonical build ID: `ACMS-LAUNCH-AUTH-RELIABILITY-007-20260830` in HTML root/body/meta and Worker `/api/version`.
- Critical scripts use the same canonical cache-bust.
- `/assets/*` changed from one-year immutable to `public, max-age=0, must-revalidate`; ETag remains available.

### Music

- Catalog lifecycle is explicit: `UNRESOLVED`, `LOADING`, `READY`, `ERROR`.
- The global source remains silent during unresolved/error state and on shared-file failure; it never silently substitutes the old built-in track.
- A user may still explicitly choose `builtin:default`.
- Added a narrow unauthenticated current-default manifest and stream route; no arbitrary music ID/list is exposed.
- The login page fetches only the small manifest at boot and waits for the first user interaction before loading/playing audio.
- Trusted boot sound defaults to off and no longer preloads audio eagerly.

## Files changed

- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/CHANGE_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`
- `docs/QA_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`
- `docs/DEPLOY_LAUNCH_AUTH_RELIABILITY_007_2026-08-30.md`
- `docs/LAUNCH_007_PRE_VERSIONS.json`
- `docs/LAUNCH_007_PRE_DEPLOYMENTS.json`
- `docs/LAUNCH_007_POST_VERSIONS.json`
- `docs/LAUNCH_007_POST_DEPLOYMENTS.json`
- `public/_headers`
- `public/index.html`
- `public/assets/acms-boot-experience.js`
- `public/assets/app.js`
- `public/assets/auth-early-startup.js`
- `public/assets/settings-music.js`
- `tests/LAUNCH_AUTH_RELIABILITY_007_harness.mjs`
- `worker/index.js`
- `worker/recovery-auth.js`
- `worker/shared-music-library.js`

## Data and security impact

- No Supabase/Neon schema migration.
- No RLS or Auth provider policy change.
- No production R2 object cleanup/migration.
- No service-role/secret added to frontend.
- No user, referral, reward, payment, or music record mutated by QA.

## Rollback

Deploy Cloudflare version `d7a07366-e0fe-4652-9598-ee38aa3b4bce`. No database or storage rollback is required.
