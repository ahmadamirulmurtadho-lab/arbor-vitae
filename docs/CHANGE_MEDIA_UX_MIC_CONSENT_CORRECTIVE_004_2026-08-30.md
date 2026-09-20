# Change Record — MEDIA-UX-MIC-CONSENT-CORRECTIVE-004

**Date:** 2026-08-30  
**Parent:** `acms_media_admin_music_corrective_marathon_003_candidate_2026-08-30.zip`  
**Parent SHA-256:** `bb9a4ff38c83aa2a2f09802c85a47afee7ca315ffc925d2554f6673c7a437d38`

## Problem evidence

Founder reported four corrective needs on the current candidate:

- System Maintainer top status is visually over-detailed; it should only communicate **Aktif / Nonaktif**.
- Upload controls still consume too much visual space; `+` should be small and chat input dominant.
- Microphone can report permission denied even after browser permission is already granted.
- On mobile, accepting external-AI consent can trigger repeated consent requests and prevent document processing.

## Implementation

### SYS-MAINT-STATUS-004
`public/assets/ai-maintainer-companion-map.js`
- Top status badge is derived only from actual unlocked/visible Maintainer state.
- Visible value is now `Aktif` or `Nonaktif`.
- Detailed unlock/audit/error information remains in existing dedicated UI/output.

### UX-COMPOSER-COMPACT-004
`public/assets/styles.css`, `public/index.html`
- Reduced permanent `+` button footprint.
- Message input retains flex/full-width priority.
- Selected media display changed to compact inline chip styling.
- Cache-bust identifier updated.

### BUG-MIC-FALSE-DENIAL-004
`public/assets/companion-ephemeral-media.js`
- Removed Permissions API `denied` pre-block before `getUserMedia()`.
- `getUserMedia()` is attempted directly as the authoritative browser permission/device operation.
- Permissions API is now used only after a failure as a diagnostic hint.
- `granted` + stream failure receives a distinct OS/device/stream recovery message.
- Existing Stop/Cancel/track cleanup/transcript preview behavior is preserved.

### BUG-MEDIA-CONSENT-LOOP-004
`public/assets/companion-ephemeral-media.js`, `public/index.html`
- Removed automatic consent revoke from media `CONSENT_REQUIRED` recovery.
- If consent is already active when the initial response arrives, the same temporary `media_id` is retried automatically.
- Added per-persona single-flight retry guard.
- If server still returns `CONSENT_REQUIRED` after local consent is active, retry stops instead of reopening the consent UI indefinitely.
- Consent/media asset cache-bust identifiers updated to reduce stale-mobile-client risk after future deployment.

## Files intentionally not changed

- Worker media consent contract / provider router.
- Temporary-media R2 lifecycle.
- Supabase/Auth/RLS.
- Treasury/transactions/payment/referral/reward.
- Administrator hierarchy and permissions.
- Shared music implementation.
- Dokter Ami/Fifi/Fafa response/persona contracts outside this corrective.

## Rollback

Restore the exact parent ZIP above. No database or storage migration rollback is required.
