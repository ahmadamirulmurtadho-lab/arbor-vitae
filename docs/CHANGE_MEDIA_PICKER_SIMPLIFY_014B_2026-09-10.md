# CHANGE RECORD — MEDIA-PICKER-SIMPLIFY-014B

**Change ID:** `MEDIA-PICKER-SIMPLIFY-014B`  
**Date:** 2026-09-10  
**Parent:** `ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910`  
**Parent SHA-256:** `99a9e080289507ada398185df79f2663feddb1d415120c6c640b1a440e0efde7`  
**Candidate:** `ACMS-MEDIA-PICKER-SIMPLIFY-014B-RC1-20260910`

## Founder evidence / decision

After the 014A freshness attempt, the runtime photo entry remained unreliable. Founder explicitly requested simplification: expose separate Camera and Gallery buttons directly, as originally intended, instead of routing through an intermediate `Unggah Foto / Scan` chooser.

## Problem

The media menu had an unnecessary nested state:

`+ -> Unggah Foto / Scan -> Kamera / Scan | Pilih dari Galeri | Kembali`

The runtime evidence showed this extra interaction layer was not delivering a reliable user-facing path.

## Implementation

Canonical owner: `public/assets/companion-ephemeral-media.js`.

New first-level contract:

`+ -> Kamera / Scan`

`+ -> Galeri / Foto`

The implementation removes the active `vision` submenu action and `vision-back` action. Camera remains a dedicated file input with `capture="environment"`; Gallery remains a separate image input with no `capture`. Both reuse `processFile(persona,file,"vision")`.

Build/provenance identity is advanced in `public/index.html`, `public/service-worker.js`, `worker/index.js`, and `DEPLOY_MANIFEST.json`. The media script URL is advanced to `media-014b-direct-camera-gallery`.

## Functional files changed

- `public/assets/companion-ephemeral-media.js`
- `public/index.html`
- `public/service-worker.js`
- `worker/index.js`

Documentation/test artifacts are updated separately.

## Explicitly unchanged

- `package.json` and `package-lock.json` are byte-identical to parent.
- Auth/login/registration.
- Referral/payment.
- Database/schema/RLS.
- Owner-blind/Privacy Vault/PIN/Personal Key.
- Media provider routing and R2 lifecycle.
- Voice transcript preference behavior.
- Fifi/Fafa import and native persona logic.

## Risk

Low-to-medium. The media menu presentation and direct picker actions change; the underlying canonical processing pipeline is preserved. Runtime browser/device verification remains required.

## Rollback

Code rollback: 014A Freshness RC1 SHA-256 `99a9e080289507ada398185df79f2663feddb1d415120c6c640b1a440e0efde7`.

Known production baseline reference before this corrective chain: Cloudflare Version ID `2c76e23d-c194-4a81-8650-97348c5f2b1a`. A newer deployed 014A Version ID was not supplied, so it is not invented here.
