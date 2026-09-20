# QA — ACMS CORRECTIVE 006 STAGE 2

**Date:** 2026-08-30  
**Lifecycle:** CORRECTIVE CANDIDATE — NOT DEPLOYED

## New focused harness
`tests/CORRECTIVE_006_STAGE2_harness.mjs`: **12/12 PASS**

Covers:
- compact/centered plus + dominant input contract;
- attachment-only send contract for Ami/Fifi/Fafa;
- attachment conversation turn metadata;
- consent-before-duplicate-turn guard;
- audio stage trace contract;
- one request ID across capture/transcription;
- browser-supported recorder MIME selection;
- server metadata-only audio diagnostics;
- Gemini codec MIME normalization;
- Fifi neutral non-romantic greeting contract;
- fixed 30-minute media TTL;
- Corrective 006 cache bust.

## Static QA
- Active `public/assets` + `worker` JS/MJS syntax: **126/126 PASS**.
- Relative imports: **47/47 resolved**.
- DOM IDs: **893 total, 0 duplicates**.
- Local HTML refs: **180/180 valid**.
- Obvious secret scan on changed functional files: **0 hits**.

## Selected protected regression
- `MEDIA_ADMIN_MUSIC_CORRECTIVE_003`: **14/14 PASS**.
- `AI_PROVIDER_OBSERVABILITY_001E_R1`: **76/76 PASS**.
- `AMI_MEDICAL_RUNTIME_003`: **13/13 PASS**.
- `AMI_NEXT_001`: **26/26 PASS**.
- `AI_PROVIDER_ROUTER_001D`: **81/82**; the single failure is the known stale consent-copy assertion already present on the parent family and is unrelated to Corrective 006.
- `MEDIA_MIC_50MB_PROVIDER_CORRECTIVE_005`: 9 behavioral assertions PASS; old cache-bust assertion expects `media=005` and is **SUPERSEDED CONTRACT** by Corrective 006.
- `MEDIA_UX_MIC_CONSENT_CORRECTIVE_004`: current core consent-loop assertions pass; several older literal CSS/microphone/cache identifiers are **SUPERSEDED CONTRACT** by later 005/006 implementations.

## Build gate
- `npm ci --ignore-scripts --no-audit --no-fund`: **TIMED OUT** due environment transport timeout.
- One offline diagnostic: **FAIL / ENOTCACHED**, missing cached `youch-core-0.3.3.tgz`.
- `npm run dry-run`: **NOT RUN** because dependencies/Wrangler could not be installed in this environment.

## Runtime not tested
- Real Founder-device microphone capture.
- Real browser permission lifecycle after refresh.
- Live Gemini transcription with the actual configured API key.
- Real attachment-only document turn on deployed browser UI.
- Founder-device visual alignment of the plus button.
- Cloudflare deployment.

No live/runtime claim is promoted to PASS without those tests.
