# MEDIA-GALLERY-013A — Change Record

**Date:** 2026-09-09  
**Package:** `MEDIA-VOICE-IMPORT-CORRECTIVE-013` — Stage A  
**Change ID:** `MEDIA-GALLERY-013A`  
**Base build:** `ACMS-LAUNCH-FINALIZATION-012-PERF-AUTH-FIRST-20260902` (Founder-confirmed deployed baseline)  
**Deployment:** NOT DEPLOYED — marathon stage only

## Problem

Post-deploy Founder QA found that **Foto / Scan** opened camera capture but did not expose a usable gallery path. The canonical media client created a single image file input with `capture="environment"`, which biases supported mobile browsers toward direct rear-camera capture.

## Canonical owner

`public/assets/companion-ephemeral-media.js`

## Change

- Keep one top-level `Unggah Foto / Scan` action.
- That action now opens an explicit sub-choice:
  - `Kamera / Scan`
  - `Pilih dari Galeri`
  - `Kembali`
- Camera uses its own file input with `capture="environment"`.
- Gallery uses a separate image file input **without** a `capture` attribute.
- Both paths call the existing `processFile(persona,file,"vision")` pipeline.
- Behavior applies identically to Ami, Fifi, and Fafa.
- No in-page `getUserMedia({video:...})` camera stack was introduced.

## Reason

Separate inputs are the smallest reliable patch that preserves the proven camera path while restoring gallery/file-picker access on mobile browsers.

## Functional impact

Expected user flow:

`+ → Unggah Foto / Scan → Kamera / Scan | Pilih dari Galeri`

After either source is selected, validation, temporary-media storage, consent, provider routing, 30-minute hard expiry, and Companion attachment behavior remain owned by the existing vision pipeline.

## Forbidden / untouched areas

No intentional modification to:
- Login / Registration / Auth
- Referral / Payment
- Supabase / RLS / database
- Worker media routing
- 50 MB upload policy
- accepted image MIME types
- voice/transcription behavior (reserved for Stage 013B)
- Fifi/Fafa persona/import behavior (reserved for 013C/013D)
- performance staging 012

## Risk

**Low.** Browser-specific file-picker presentation can vary. `capture="environment"` is a hint rather than a universal guarantee; gallery input deliberately omits `capture` so gallery/files remain available.

## Rollback

Restore `public/assets/companion-ephemeral-media.js` from exact 012 baseline package SHA-256:
`c5ab21d605a46444677593bd7a82fe97c3557588f48ed7ba617f475cc08e79ee`.

No database/storage rollback is required.
