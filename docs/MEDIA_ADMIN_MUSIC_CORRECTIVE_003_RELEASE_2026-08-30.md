# MEDIA-ADMIN-MUSIC-CORRECTIVE-003 Release Record

Date: 2026-08-30
Parent: `acms_media_admin_marathon_002_packaging_candidate_2026-08-30.zip`
Parent SHA-256: `c01d4ee700b601811b0a90e281d00104b45d0c7874d33efb81f40562d5d6e50a`
Status: **CANDIDATE FOR FOUNDER REVIEW — NOT DEPLOYED**

## Implemented change IDs

- `UX-MEDIA-CORRECTIVE-001`, `BUG-MIC-PERMISSION-001`, `BUG-MEDIA-CONSENT-002`
- `BUG-COMP-DOC-003`, `COMP-MEDIA-002`, `PRIV-TEMP-MEDIA-002`, `COMP-MEDIA-CONTEXT-003`
- `COMP-RESPONSE-004`, `COMP-GENERAL-005`, `COMP-ROLEPLAY-006`
- `ADMIN-INVITE-NOTIFY-001`, `ADMIN-PERM-001`, `ADMIN-AUDIT-001`
- `REFERRAL-ADMIN-001` preserved and regression-checked
- `MEDIA-MUSIC-ADMIN-001`

## Runtime ownership and impact

- Companion attachment/microphone UI: `public/assets/companion-ephemeral-media.js`.
- Media TTL/storage and processing: `worker/ephemeral-media-store.js`, `worker/index.js`.
- Administrator roles/invitations: `worker/administrator.js`, `public/assets/system-maintainer-administrators.js`.
- Shared music persistence/catalog: `worker/shared-music-library.js`, `public/assets/system-maintainer-music-library.js`, `public/assets/settings-music.js`.
- No database migration, no new secret, no binding change. Existing private `ACMS_USER_ASSETS` R2 is reused with isolated lifecycle prefixes.

Temporary chat media has a fixed 30-minute logical access window and a one-minute physical sweep tolerance. Shared Administrator music persists until an authorized deletion. These lifecycles are intentionally separate.

## Security and privacy

- Shared uploads are authenticated, Maintainer step-up gated, endpoint-authorized with `music.manage`, size bounded at 20 MB, magic-byte typed, SHA-256 recorded, and streamed through an authenticated Worker endpoint.
- Founder-only Administrator hierarchy/commission operations remain Founder-only. Delegated Administrators receive no invite/revoke, provider-secret, deployment, or security-control capability.
- Invitation acceptance/rejection uses authenticated email matching. In-app delivery is active; email is `NOT_CONFIGURED`.
- No storage credentials or private object keys are returned to users. No music is stored as base64 in Neon, localStorage, or IndexedDB.

## Rollback

Restore the exact parent ZIP/hash above. No destructive conversion or database rollback is required. New R2 records under `__shared_music/v1/` and invitation v2 metadata may remain dormant or be removed later through authorized application paths.

## Deployment

**NOT DEPLOYED.** Separate Founder authorization and live runtime verification remain required.
