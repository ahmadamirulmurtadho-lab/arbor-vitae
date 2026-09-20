# ACMS — MEDIA-MULTIMODAL-001 QA

**Date:** 2026-08-30  
**Lifecycle:** **INTEGRATED CANDIDATE — NOT DEPLOYED**  
**Founder scope:** ACC A — Stage 0–9 implementation, micro-sanity during work, full QA and deployment only at the final release gate.

## Direct parent

- Package: `acms_special_ed_wellness_nutrition_001_pubmed_typo_001_candidate_2026-08-30(1).zip`
- SHA-256: `74dcefd0e143d8031498a427db7f0bd685856d24ef63ef4532e46c52d1f5a2ca`
- Parent lifecycle: FINAL CANDIDATE — NOT DEPLOYED.

## Implemented work packages

- `ARCH-MEDIA-ROUTER-001` — capability-aware Document / Vision / Transcription routing reusing the existing ACMS Provider Router.
- `SEC-PROVIDER-CREDENTIAL-001` — Administrator/System Maintainer credential vault with AES-GCM ciphertext in a dedicated private R2 binding; API keys are never read back to the browser.
- `SYS-MEDIA-PROVIDER-001` — System Maintainer primary provider, model, privacy mode, and fallback configuration plus later API-key replacement without source edits when an adapter already exists.
- `PRIV-EPHEMERAL-001` — request-local media lifecycle; original PDF/image/audio is not persisted by ACMS.
- `AMI-FILE-001` — PDF/TXT/DOCX temporary document input; TXT uses deterministic local parsing.
- `AMI-VISION-001` — temporary image/photo/scan input for Dokter Ami.
- `COMP-VOICE-001` — Ami/Fifi/Fafa voice transcription with editable preview before send.
- `MEDIA-OBS-001` — metadata-only routing observability.
- `MEDIA-INTEGRATION-001` — frontend/Worker/System Maintainer integration.

## Provider contract

Provider adapters currently represented by the media router:

- Cloudflare Workers AI / Markdown Conversion + Whisper.
- Groq / Whisper.
- Gemini multimodal.
- Mistral OCR / Voxtral transcription.
- OpenRouter vision aggregation.
- OpenAI premium transcription slot.

A provider can remain `NOT CONFIGURED` until a key is available. For adapters already shipped, API keys may later be added/replaced through System Maintainer after existing Administrator authorization and Maintainer step-up authentication.

### Strict Ephemeral correction

Groq is **not** treated as Strict Ephemeral merely because a Groq key exists. Current Groq documentation says synchronous inference is not retained by default but reliability/abuse logging may occur unless Zero Data Retention is enabled. The router therefore allows Groq in `strict_ephemeral` only after an explicit ZDR confirmation is stored with the managed credential (or `GROQ_ZDR_CONFIRMED=true` is supplied for an environment-secret deployment).

Cloudflare remains strict-eligible by default. Gemini, Mistral, OpenRouter, and OpenAI premium remain conservative `standard_external` by default in this ACMS contract unless a future Founder-approved provider-privacy contract changes that status.

## Targeted QA

`tests/MEDIA_MULTIMODAL_001_harness.mjs`: **48/48 PASS**.

Coverage includes:

- capability-aware router and provider/model policy;
- Cloudflare document, vision, and Whisper mocks;
- Cloudflare → Groq failover only when Groq ZDR is confirmed;
- Gemini, Mistral OCR PDF/image contracts, OpenRouter ZDR request flags;
- managed credential-vault routing;
- dedicated `ACMS_SYSTEM_VAULT` isolation from general user assets;
- AES-GCM no-plaintext storage;
- Administrator + step-up credential mutation;
- consent v4 browser/Worker parity;
- authenticated + same-origin `/api/companion-media`;
- no media-object R2 write in the media endpoint;
- metadata-only telemetry;
- current-turn-only untrusted Ami media context;
- module-memory-only pending media;
- voice preview-before-send and stream release;
- Dokter Ami document/scan/voice controls and shared Fifi/Fafa voice;
- System Maintainer provider/model/privacy/fallback UI;
- explicit Groq ZDR confirmation UI.

## Protected regression

The selected unchanged modern harnesses rerun after the multimodal integration remained PASS:

- WELLNESS-NUTRITION-001 + AMI-PUBMED-TYPO-001: **17/17 PASS**.
- AMI-NCBI-001: **22/22 PASS**.
- AMI-MEDICAL-RUNTIME-003: **13/13 PASS**.
- AMI-MEDICAL-API-RESILIENCE-001: **17/17 PASS**.
- AMI-MEDICAL-PROVENANCE-001: **59/59 PASS**.
- Personal-health contract/runtime: **16/16 + 15/15 PASS**.
- AMI-NEXT-001: **26/26 PASS**.
- Referral/reward current harnesses: **48 assertions PASS + 54 assertions PASS**.
- Provider Observability: **76/76 PASS**.
- System Maintainer Reward/Chat static integrity: **39/39 PASS**.

## Full harness comparison against exact parent tree

- WIP: 116 harness files → 53 exit PASS / 63 exit FAIL.
- Parent: 115 harness files → 54 exit PASS / 61 exit FAIL.
- Only three status differences exist:
  1. `MEDIA_MULTIMODAL_001_harness.mjs`: new and PASS.
  2. `AI_PROVIDER_ROUTER_001D_harness.mjs`: parent PASS → WIP 81/82 because its historical disclosure assertion requires exactly Gemini/Cloudflare/Mistral.
  3. `PRIV_AI_001_harness.mjs`: parent PASS → WIP 66/72 because six historical assertions require provider-neutral consent v3 and the old three-provider set.

The two historical failures are intentional requirement deltas caused by the Founder-approved multimodal provider expansion and consent contract v4. The old harnesses were **not** edited merely to manufacture PASS. All other historical harness exit statuses match the parent. Many of the remaining FAIL harnesses are pre-existing legacy/superseded tests that also fail on the exact parent.

## Static integrity

- JavaScript/MJS syntax: **240/240 PASS**.
- Actual relative static imports: **108/108 resolved**.
- DOM IDs: **874 total, 0 duplicates**.
- Local HTML references: **178/178 valid**.
- Focused accidental secret-literal scan: **0 hits**.
- Source diff before documentation: 12 functional/config/test files changed; no deletion of parent functional files.

## Privacy / storage verification

- Original media is request-local and no media payload is written to Neon, R2 conversation vault, IndexedDB, localStorage, or media telemetry by the new path.
- The managed provider credential ciphertext is stored only in dedicated private R2 binding `ACMS_SYSTEM_VAULT` / bucket `acms-system-provider-vault`.
- `ACMS_PROVIDER_VAULT_KEY` is a server-only bootstrap secret and is not included in source.
- Provider credentials may fall back to existing server environment secrets when no managed vault override exists.
- The browser receives credential status only; `plaintext_readback` is false.

## Final toolchain / runtime gate

- `npm ci --ignore-scripts --no-audit --no-fund`: **TIMED OUT** in this environment.
- `npm ci --offline`: **FAIL / ENOTCACHED** because at least `youch-core-0.3.3.tgz` is not present in the local npm cache.
- `npm run dry-run`: **NOT RUN**, because Wrangler dependencies could not be installed here.
- Headless Chromium static runtime attempt: **NOT CLAIMED PASS**; Chromium did not terminate reliably in this container, so no browser/runtime PASS is claimed.
- Live provider calls: **NOT TESTED**.
- Live R2 media/credential-vault verification: **NOT TESTED**.
- Cloudflare deployment: **NOT PERFORMED** because the mandatory Wrangler dry-run gate could not be completed and this environment has no installed/authorized Cloudflare deployment path.

## Required infrastructure before deployment

Inherited parent requirements remain:

1. R2 `acms-ami-conversation-vault`.
2. Worker secret `ACMS_AMI_CHAT_VAULT_KEY`.
3. Optional/recommended Ami metadata index/secret as documented by the parent.

New multimodal requirement:

4. Create private R2 bucket `acms-system-provider-vault` bound as `ACMS_SYSTEM_VAULT`.
5. Set high-entropy server-only `ACMS_PROVIDER_VAULT_KEY` (>=32 chars).
6. Optional provider keys may be added later through System Maintainer; they are not deployment prerequisites if the corresponding provider is not selected.
7. If Groq is used in Strict Ephemeral, enable Groq Zero Data Retention first and explicitly confirm it in System Maintainer (or set `GROQ_ZDR_CONFIRMED=true` only for an environment-secret Groq key).

## Release decision

**CODE/DETERMINISTIC QA: PASS within documented scope.**  
**WRANGLER DRY-RUN: NOT COMPLETED.**  
**BROWSER/LIVE PROVIDER QA: NOT TESTED.**  
**DEPLOYMENT: NOT PERFORMED.**

Per ACMS no-fake-PASS governance, this package must remain a candidate and must not be promoted to deployed/baseline until the missing final gates are actually completed.
