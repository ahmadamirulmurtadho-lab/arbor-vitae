# ACMS — CORRECTIVE 006 STAGE 2 CHANGE RECORD

**Date:** 2026-08-30  
**Parent:** `acms_media_mic_50mb_provider_corrective_005_candidate_2026-08-30.zip`  
**Parent SHA-256:** `1ef17093e518f04b9cc05283b7872fad20bd6222fc8bc32d8e670910a2feae90`  
**Deployment:** NOT DEPLOYED

## Founder-approved scope
- `UX-COMPOSER-006`
- `COMP-ATTACH-SEND-006`
- `COMP-ATTACH-TURN-006`
- `BUG-AUDIO-E2E-006`
- `MEDIA-AUDIO-TRACE-006`
- `GEMINI-AUDIO-LIVE-006` (instrumentation/readiness only; live provider probe not executed)
- `FIFI-GREETING-TONE-006`
- `REGRESSION-PRESERVE-006`

## Changes
1. Media-enabled Companion composer keeps compact `+` but now vertically centers it with the input/send row.
2. Ami/Fifi/Fafa accept a temporary attachment as a valid user turn even when text is empty. The visible user turn shows the attachment label while an internal neutral prompt plus existing ephemeral media context drives provider processing.
3. Attachment source remains available under the existing fixed 30-minute temporary-media lifecycle; the conversation turn itself remains normal chat history.
4. Audio path now has metadata-only stage tracing from microphone request through transcript preview. No audio/transcript content or provider secrets are placed in the trace.
5. MediaRecorder selects a browser-supported audio MIME when available and uses periodic data collection. One request ID is carried across capture and transcription.
6. Gemini inline media MIME is normalized from values such as `audio/webm;codecs=opus` to `audio/webm` before provider transport.
7. Server transcription responses expose a small metadata-only diagnostic object with request ID, policy source, selected primary, provider attempts, and final stage.
8. Fifi neutral greeting responses use close non-romantic greetings; provider prompt explicitly prevents Fifi from initiating romantic pet names on a neutral greeting while still allowing mirroring after user initiation.
9. Cache-bust identifiers advance to Corrective 006.

## Database / storage impact
- No PostgreSQL/Neon migration.
- No Supabase Auth/RLS change.
- Temporary media TTL remains fixed at 30 minutes.
- Shared music storage unchanged.
- Provider credential vault unchanged.

## Rollback
Restore the exact parent ZIP/hash above. No destructive data rollback is required.
