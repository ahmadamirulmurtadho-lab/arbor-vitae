# QA — MEDIA-MIC-50MB-PROVIDER-CORRECTIVE-005
Date: 2026-08-30
Lifecycle: CORRECTIVE CANDIDATE — NOT DEPLOYED

## Parent
- File: `acms_media_ux_mic_consent_corrective_004_candidate_2026-08-30.zip`
- SHA-256: `e7be49ef0e07f22b43963f7bfbfe67ef4975c0e519cdb63cdc918c8f6113698c`

## Implemented Founder-approved scope
- `BUG-MIC-RUNTIME-002`: `getUserMedia()` remains runtime authority. A `NotAllowedError` while Permissions API reports `granted` is now treated as stale-page permission state and offers **Muat Ulang & Coba Lagi**, rather than falsely describing the permission as denied.
- `UX-COMPOSER-005`: media-enabled chat forms use a three-column compact layout: small `+`, `minmax(0,1fr)` chat input, compact send button. Higher selector specificity intentionally overrides the older two-column `.companion-chat-form` rule loaded later from `companion-chat.css`.
- `MEDIA-UPLOAD-050`: document/image/audio source upload limit is 50 MB in both client guard and server policy.
- `MEDIA-PROVIDER-SELECTION-005`: legacy `privacy_mode` is retained only for backward-compatible stored policies; it no longer removes Administrator-selected Gemini/Mistral providers from the execution route.
- `MEDIA-LIFECYCLE-006`: ephemeral media means temporary-storage lifecycle only. Existing hard logical TTL remains 30 minutes from initial upload and does not slide on reads.

## Deterministic QA
- New `MEDIA_MIC_50MB_PROVIDER_CORRECTIVE_005_harness.mjs`: **10/10 PASS**.
- Gemini mocked-transport routing: document/image/audio selected under legacy `strict_ephemeral` policy -> **Gemini adapter actually executed**.
- Mistral mocked-transport routing: document/image/audio selected under legacy `strict_ephemeral` policy -> **Mistral OCR/Voxtral adapter actually executed**.
- Missing selected Gemini credential -> configured Cloudflare fallback follows Administrator route order: **PASS**.
- Prior `MEDIA_ADMIN_MUSIC_CORRECTIVE_003`: **14/14 PASS**.
- `AMI_MEDICAL_RUNTIME_003`: **13/13 PASS**.
- `AMI_NEXT_001`: **26/26 PASS**.
- `AI_PROVIDER_OBSERVABILITY_001E_R1`: **76/76 PASS**.
- `AI_PROVIDER_ROUTER_001D`: **81/82**, with the same single stale consent-copy assertion already failing on exact parent 004. **PRE-EXISTING / NO DELTA**.

## Static QA
- Active `public/` + `worker/` JS/MJS syntax: **128/128 PASS**.
- Relative source imports checked: **47/47 resolved**.
- DOM IDs: **893 total, 0 duplicates**.
- Local HTML refs: **180 checked, 0 missing**.
- Touched-file obvious secret scan: **0 hits**.

## Historical harness notes
- `MEDIA_UX_MIC_CONSENT_CORRECTIVE_004` now fails three literal assertions because composer selector/cache marker and granted-permission recovery were intentionally superseded by 005. The functional successor is the 005 harness.
- `MEDIA_MULTIMODAL_001` contains historical assumptions that media is request-local only and that strict privacy blocks non-strict providers. Those contracts were superseded by Founder decisions: temporary Cloudflare retention = 30 minutes and provider selection is Administrator-controlled. Do not edit the old harness merely to manufacture PASS.

## Build environment
- `npm ci --ignore-scripts --no-audit --no-fund`: **TIMED OUT** in this environment.
- One diagnostic offline attempt: **FAIL ENOTCACHED** for `youch-core-0.3.3.tgz`.
- Wrangler binary unavailable afterward.
- `npm run dry-run`: **NOT RUN**.

## Runtime limitations
- Real browser/hardware microphone after permission-change/reload: **NOT TESTED**.
- Real live Gemini API media calls using Administrator credential: **NOT TESTED**.
- Real live Mistral API OCR/Voxtral calls using Administrator credential: **NOT TESTED**.
- Founder-device visual composer validation: **NOT TESTED**.

## Database / storage / security impact
- PostgreSQL/Neon migration: none.
- Auth/RLS: unchanged.
- Temporary media store: unchanged R2 namespace/lifecycle; hard logical TTL remains 1,800 seconds.
- Provider credential vault: unchanged; raw keys remain server-side and are not read back to browser.
- No deployment performed.
