# CHANGE — LAUNCH FINALIZATION 008 STAGE 5 — Freshness + Build Identity + Registration Music

Date: 2026-08-30
Status: CANDIDATE — NOT DEPLOYED
Build: `ACMS-LAUNCH-FINALIZATION-008-STAGE5-20260830`

## Exact parent
- `ACMS_LAUNCH_FINALIZATION_008_STAGE4_ACCESSIBILITY_SEO_CANDIDATE_2026-08-30.zip`
- SHA-256: `cb1c56e8eac8b9ea8d1951b497e668689ad83d442766745f0e31804e87baf38e`

## Scope
1. `CACHE-FRESHNESS-008` — preserve the safe revalidation contract already introduced in Release 007 and advance critical auth/music/app cache-bust identity to Stage 5.
2. `BUILD-ID-008` — remove runtime build-identity drift between HTML and Worker diagnostics.
3. `MUSIC-AUTH-DEFAULT-008` — ensure anonymous registration/login music waits for the current Administrator Global Default and cannot silently fall back to a stale built-in when a configured shared default is unresolved.
4. `MUSIC-REVISION-008` — revision the stable public auth-music stream URL so an already-open auth surface reloads the newly selected Global Default.

## Confirmed findings addressed

### Build identity drift
Parent HTML identified itself as Stage 4 while `worker/index.js` still returned Stage 2 from `/api/version`. This made device/runtime diagnostics ambiguous.

Corrective:
- HTML meta/data build IDs -> Stage 5.
- Worker `ACMS_BUILD_ID` -> Stage 5.
- `/api/version` work package -> Stage 5 and includes `X-ACMS-Build`.
- Service Worker diagnostic version -> Stage 5.
- critical `auth-early-startup.js`, `acms-boot-experience.js`, `settings-music.js`, and `app.js` cache-bust URLs -> Stage 5.

### Registration music old -> new transition risk
The anonymous auth-music endpoint already existed and the client already waited for it before initial playback. Two remaining reliability gaps were found:

1. The public auth stream path is intentionally stable (`/api/auth-music/default/file`). After Administrator changes Global Default, a client can resolve new metadata while its existing `<audio>` source URL remains identical. Without a revision token, the audio element is not guaranteed to reload the new source.
2. If the stored default declares a shared track but its metadata becomes unavailable/inconsistent, the previous public resolver could collapse to the old built-in default. For the registration surface this can create an undesirable old-track fallback.

Corrective:
- public auth manifest now carries a non-secret revision derived from the active default record.
- client appends `acms_default_rev=<revision>` to the stream URL.
- anonymous auth activation clears any previous source and re-resolves the current Global Default before arming playback.
- anonymous default is rechecked on focus/visibility/online with a bounded 30-second freshness interval.
- if a configured shared default cannot be resolved, auth music fails closed to silence instead of silently starting the old built-in.
- built-in music remains valid only when Global Default is actually builtin/unconfigured.

## Preserved behavior
- Administrator Shared Music Library remains persistent and unchanged.
- Existing per-user music selection precedence remains: explicit user selection > Global Default.
- Shared music upload limit remains 20 MB.
- No database/schema migration.
- No R2 deletion/migration.
- No Auth/RLS/owner-blind changes.
- Boot/click sound subsystem remains separate. Audit found trusted-device boot does not currently request automatic `playSound:true`, so no legacy audio asset was deleted.
- Existing `/assets/*` cache policy remains `max-age=0, must-revalidate` rather than one-year immutable caching.

## Files changed
- `public/index.html`
- `public/assets/settings-music.js`
- `public/service-worker.js`
- `worker/index.js`
- `worker/shared-music-library.js`
- `tests/LAUNCH_FINALIZATION_008_STAGE5_FRESHNESS_MUSIC_harness.mjs`
- documentation/state files

## Rollback
Restore exact Stage-4 parent package. No database/storage rollback required.
