# CHANGE RECORD — MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS

**Change ID:** `MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS`  
**Date:** 2026-09-10  
**Parent baseline:** `ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910`  
**Parent Version ID:** `2c76e23d-c194-4a81-8650-97348c5f2b1a`  
**Parent package SHA-256:** `f8e7d1f300c0294171d85d18b3e74f4e5965d58d0745736bf28075fe382f2ce9`  
**Candidate build:** `ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910`

## Evidence
Founder reports that Profile Picture upload works and Companion Camera / Scan works, but tapping Companion `Unggah Foto / Scan` still behaves as camera-only on the deployed Final 013 baseline. The expected second-level `Kamera / Scan | Pilih dari Galeri` menu is not seen at runtime.

## Confirmed source state
The exact parent source already contains the 013A submenu and separate Camera/Gallery inputs. `public/index.html`, however, still referenced that changed media file using the historical token `media-006-attach-audio-trace`.

## Implementation
1. Advance the Companion media script request token to `media-014a-gallery-freshness`.
2. Keep `public/assets/companion-ephemeral-media.js` byte-identical to the accepted baseline so no Camera/Gallery/voice logic changes.
3. Advance candidate build identity in HTML, Worker, and service worker.
4. Do **not** change Camera/Gallery event behavior, provider routing, storage, MIME policy, or backend media processing.

## Expected behavior
A fresh deployment must request the 014A media URL, execute the existing canonical media module through the new revision URL, and expose the existing two-step interaction:

`+ -> Unggah Foto / Scan -> Kamera / Scan | Pilih dari Galeri`

## Risk
Low. The user-facing logic is preserved; the corrective changes resource identity/freshness and release provenance. Runtime success still requires real-device verification because the defect was observed only after deployment.

## Rollback
Restore/deploy the accepted baseline `ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910` / Version ID `2c76e23d-c194-4a81-8650-97348c5f2b1a`.
