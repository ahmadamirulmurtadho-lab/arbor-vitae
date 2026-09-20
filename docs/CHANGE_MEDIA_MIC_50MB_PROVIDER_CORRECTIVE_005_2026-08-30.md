# Change Record — MEDIA-MIC-50MB-PROVIDER-CORRECTIVE-005
Date: 2026-08-30
Status: CANDIDATE — NOT DEPLOYED

## Change IDs
- BUG-MIC-RUNTIME-002
- UX-COMPOSER-005
- MEDIA-UPLOAD-050
- MEDIA-PROVIDER-SELECTION-005
- MEDIA-LIFECYCLE-006
- REGRESSION-PRESERVE-005

## Parent
`acms_media_ux_mic_consent_corrective_004_candidate_2026-08-30.zip`
SHA-256 `e7be49ef0e07f22b43963f7bfbfe67ef4975c0e519cdb63cdc918c8f6113698c`

## Functional delta
1. Microphone stale granted-permission state now provides a reload-and-retry recovery instead of false denial wording.
2. Composer is chat-dominant with a compact 26 px desktop / 24 px mobile `+` and a flexible `minmax(0,1fr)` text-input column.
3. Supported Companion source-media limit is 50 MB.
4. Administrator-selected Gemini/Mistral are no longer filtered by legacy strict-privacy eligibility; provider selection and fallback order drive execution.
5. Temporary media still expires after 30 minutes. This lifecycle exists to prevent storage accumulation, not to restrict AI provider selection.

## Files changed
- `public/assets/companion-ephemeral-media.js`
- `public/assets/styles.css`
- `public/assets/system-maintainer-media-provider.js`
- `public/index.html`
- `worker/ai/media-provider-router.js`
- `worker/index.js`
- `tests/MEDIA_MIC_50MB_PROVIDER_CORRECTIVE_005_harness.mjs` (new)
- current state/release/QA/change documentation

## Rollback
Restore exact parent ZIP/hash above. No destructive database migration or data conversion is required.
