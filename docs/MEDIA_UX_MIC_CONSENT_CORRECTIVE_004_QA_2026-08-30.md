# QA — MEDIA-UX-MIC-CONSENT-CORRECTIVE-004

**Date:** 2026-08-30  
**Lifecycle:** CORRECTIVE CANDIDATE — NOT DEPLOYED

## Exact parent

- File: `acms_media_admin_music_corrective_marathon_003_candidate_2026-08-30.zip`
- SHA-256 verified from the uploaded archive: `bb9a4ff38c83aa2a2f09802c85a47afee7ca315ffc925d2554f6673c7a437d38`

## Founder-approved corrective scope

1. `SYS-MAINT-STATUS-004` — top System Maintainer status is simplified to **Aktif / Nonaktif** only. Operational details remain in the relevant controls/output and authorization behavior is unchanged.
2. `UX-COMPOSER-COMPACT-004` — the `+` attachment button is smaller and the chat composer remains the dominant surface; selected upload is shown as a compact chip rather than a large upload panel.
3. `BUG-MIC-FALSE-DENIAL-004` — `getUserMedia()` is now the authoritative microphone attempt. The Permissions API no longer pre-blocks recording on mobile/stale permission state. If `getUserMedia()` still fails while permission reports `granted`, the UI reports a stream/OS failure instead of falsely saying permission is denied.
4. `BUG-MEDIA-CONSENT-LOOP-004` — a `CONSENT_REQUIRED` response no longer revokes already accepted local consent. If consent became active while the first request was in flight, the same `media_id` is retried automatically once. Retry is single-flight, and repeated server rejection after a local grant stops with an explicit contract-mismatch message instead of reopening consent indefinitely.

## Targeted QA

- `MEDIA_UX_MIC_CONSENT_CORRECTIVE_004_harness.mjs`: **9/9 PASS**.
- Parent/current high-value scope harness `MEDIA_ADMIN_MUSIC_CORRECTIVE_003_harness.mjs`: **14/14 PASS**.
- JS/MJS syntax: **247/247 PASS** across `public`, `worker`, and `tests`.
- DOM IDs in `public/index.html`: **893 checked, 0 duplicates**.
- Local HTML references: **0 missing**.
- Focused secret scan on touched runtime files: **no secret literal found**.

## Build environment

- `npm ci --ignore-scripts --no-audit --no-fund`: **TIMED OUT / environment transport timeout**.
- Diagnostic follow-up: Wrangler binary was **not present**, therefore `npm run dry-run` was **NOT RUN** for this corrective package.
- Parent documentation records a prior dry-run PASS for the parent candidate, but that evidence is not reused as a PASS claim for this new candidate.

## Runtime limitations

The following remain **NOT TESTED live** in this environment:

- real mobile microphone permission and recording hardware;
- mobile browser permission change followed by retry;
- real mobile AI-consent accept → same-media retry path;
- actual live provider document read after consent;
- visual Founder-device confirmation of compact composer.

Therefore this package does **not** claim live microphone or mobile consent runtime PASS.

## Database / storage / security impact

- PostgreSQL/Neon migration: **none**.
- R2/storage lifecycle: **unchanged**.
- Auth/RLS: **unchanged**.
- Administrator authorization: **unchanged**.
- Provider credentials: **unchanged**.
- Temporary media 30-minute lifecycle: **unchanged**.

## Rollback

Restore the exact parent archive SHA-256:
`bb9a4ff38c83aa2a2f09802c85a47afee7ca315ffc925d2554f6673c7a437d38`.

## Deployment

**NOT DEPLOYED.**
