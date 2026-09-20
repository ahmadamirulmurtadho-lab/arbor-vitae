# VOICE-TRANSCRIPT-PREFERENCE-013B — Change Record

**Date:** 2026-09-09  
**Package:** `MEDIA-VOICE-IMPORT-CORRECTIVE-013` — Stage B  
**Change ID:** `VOICE-TRANSCRIPT-PREFERENCE-013B`  
**Technical parent:** `MEDIA-GALLERY-013A` candidate SHA-256 `2df1135c4eb706ffbddf15afb48f6578a0e0a9336458e26724723656b0b871df`  
**Deployment:** NOT DEPLOYED — marathon stage only

## Founder requirement

Voice transcription must provide an option to stop showing the transcript after recording. If the user chooses not to show it again, a successful transcript must be automatically sent.

## Canonical owner

`public/assets/companion-ephemeral-media.js`

## Change

- Default behavior remains review/edit before send.
- Preview dialog now contains `Jangan tampilkan lagi sebelum dikirim`.
- The preference is persisted locally using `acms.companion.voice.review-before-send.v1`.
- When review is OFF:
  - transcription still occurs first;
  - non-empty transcript skips preview;
  - transcript is automatically sent through the existing canonical `ACMSCompanionAmiChat.sendMessage()` or `ACMSCompanionChat.sendMessage()` path.
- If auto-send cannot complete, the transcript is shown in the preview as a fail-safe so user text is not lost.
- Empty/failed transcription never auto-sends.
- User can re-enable review from the `+` media menu.
- Direct recording and post-consent retry converge on the same transcript-completion function.
- Audio trace records only metadata stages (`PREVIEW_SKIPPED`, `AUTO_SEND_REQUESTED`, `AUTO_SEND_OK`, `AUTO_SEND_FAILED`) and does not log transcript content.

## UI behavior

Default:

`Record → STT → Preview/Edit → Kirim`

After user disables review:

`Record → STT → Auto-send`

Auto-send failure:

`Record → STT → Auto-send rejected → Preview restored`

## Files changed in Stage B

Functional:
- `public/assets/companion-ephemeral-media.js`
- `public/assets/styles.css`

Test/docs:
- `tests/VOICE_TRANSCRIPT_PREFERENCE_013B_harness.mjs`
- `CURRENT_RELEASE.md`
- this change record
- Stage B QA record

## Explicitly untouched

No intentional change to:
- `public/assets/app.js`
- Auth early startup / trusted-device login
- Login / Registration / password validation
- Referral Paywall 009
- Payment routing
- `worker/index.js`
- media provider router / credentials
- 30-minute temporary media hard expiry
- 50 MB media limit
- Fifi/Fafa import/persona logic reserved for 013C/013D

## Risk

**Low–medium.** Main risk is losing a transcript when a canonical chat sender rejects an automatic send. The implementation fails safe by reopening preview with the transcript instead of discarding it.

## Rollback

Restore Stage A candidate:
`ACMS_MEDIA_VOICE_IMPORT_013_STAGE_A_GALLERY_CANDIDATE_2026-09-09.zip`
SHA-256 `2df1135c4eb706ffbddf15afb48f6578a0e0a9336458e26724723656b0b871df`.

No database/storage rollback is required.
