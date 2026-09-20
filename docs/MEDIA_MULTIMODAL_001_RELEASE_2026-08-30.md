# ACMS — MEDIA-MULTIMODAL-001 Release Record

**Date:** 2026-08-30  
**Status:** **INTEGRATED CANDIDATE — NOT DEPLOYED**

## Purpose

Add configurable multimodal media capabilities without hard-coding one AI provider and without persisting original document/image/audio payloads in ACMS.

## Founder decision implemented

Founder approved Plan A: implement stages 0–9 as one controlled workstream, postpone full QA and deployment until the final gate, and allow free/premium provider API keys plus primary/fallback/model configuration to be managed later through Administrator/System Maintainer where adapters already exist.

## Changes

- Capability-aware media routing for document, vision, and transcription.
- Ephemeral PDF/TXT/DOCX input for Dokter Ami.
- Ephemeral image/photo/scan input for Dokter Ami.
- Shared voice transcription for Dokter Ami, Fifi, and Fafa with editable transcript preview.
- Provider/API management UI in System Maintainer.
- Dedicated encrypted provider credential vault.
- Metadata-only media observability.
- Provider-neutral multimodal consent contract v4.
- Groq Strict Ephemeral eligibility requires explicit ZDR confirmation.

## Files changed from direct parent before final documentation

Modified:
- `public/assets/app.js`
- `public/assets/companion-ami-chat.js`
- `public/assets/companion-chat-consent.js`
- `public/assets/styles.css`
- `public/index.html`
- `worker/index.js`
- `wrangler.jsonc`

Added:
- `public/assets/companion-ephemeral-media.js`
- `public/assets/system-maintainer-media-provider.js`
- `worker/ai/media-provider-router.js`
- `worker/ai/provider-credential-vault.js`
- `tests/MEDIA_MULTIMODAL_001_harness.mjs`

Documentation/config sample updated at release gate:
- `.dev.vars.example`
- `docs/MEDIA_MULTIMODAL_001_QA_2026-08-30.md`
- `docs/MEDIA_MULTIMODAL_001_RELEASE_2026-08-30.md`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `DEPLOY_MANIFEST.json`

## Database impact

- PostgreSQL/Neon schema migration: **none**.
- Supabase Auth/RLS: **unchanged**.
- New Cloudflare R2 infrastructure: `ACMS_SYSTEM_VAULT` → `acms-system-provider-vault`.
- New required bootstrap secret: `ACMS_PROVIDER_VAULT_KEY`.

## Security impact

- Provider credentials are server-side only and encrypted with AES-GCM before R2 storage.
- Existing Maintainer authorization + step-up authentication protect credential mutation.
- Original user media is not intentionally persisted by the new ACMS pipeline.
- Upstream-provider privacy remains provider-dependent; Strict Ephemeral filters providers according to the explicit ACMS provider-privacy contract.

## Rollback

Restore the exact direct parent archive:

`acms_special_ed_wellness_nutrition_001_pubmed_typo_001_candidate_2026-08-30(1).zip`  
SHA-256 `74dcefd0e143d8031498a427db7f0bd685856d24ef63ef4532e46c52d1f5a2ca`.

No database migration was introduced by this multimodal work package. If the new `acms-system-provider-vault` bucket was created before rollback, it can remain unused; do not delete it if it contains provider credentials unless Founder explicitly requests credential destruction.

## Deployment

**NOT DEPLOYED.** Final deployment was correctly blocked because dependency installation timed out, Wrangler dry-run could not be performed, and therefore the ACMS final deployment gate is incomplete.
