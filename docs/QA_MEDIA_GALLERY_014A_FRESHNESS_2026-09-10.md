# QA REPORT — MEDIA-GALLERY-CORRECTIVE-014A-FRESHNESS

**Date:** 2026-09-10  
**Candidate:** `ACMS-MEDIA-GALLERY-014A-FRESHNESS-RC1-20260910`  
**Parent baseline:** `ACMS-MEDIA-VOICE-IMPORT-013-FINAL-RC1-20260910`  
**Live parent Version ID:** `2c76e23d-c194-4a81-8650-97348c5f2b1a`

## Scope verified
The corrective is deliberately freshness-only. The canonical media module `public/assets/companion-ephemeral-media.js` is byte-identical to the accepted baseline. The effective functional delivery change is that `public/index.html` now requests that already-correct media module using `?v=media-014a-gallery-freshness`. Build/provenance identifiers are advanced in HTML, Worker, and service worker.

## Focused + inherited results

| Gate | Result |
|---|---:|
| MEDIA-GALLERY-014A-FRESHNESS | **12/12 PASS** |
| MEDIA-GALLERY-013A successor | **12/12 PASS** |
| Voice Transcript 013B | **16/16 PASS** |
| Persona Import 013C | **23/23 PASS** |
| Native Persona 013D | **19/19 PASS** |
| Corrective 006 current successor | **12/12 PASS** |
| PERF-LAUNCH-012 current successor | **14/14 PASS** |
| Marathon 013 inheritance under 014A | **11/11 PASS** |
| Registration Handoff | **11/11 PASS** |
| Login Resilience | **PASS** |
| Referral Paywall 009 | **31/31 PASS** |
| Referral 001B | **41 assertions PASS** |
| Payment Retention | **47/47 + 10/10 PASS** |
| Fifi correction routing | **20/20 PASS** |
| Ami Medical Provenance | **59/59 PASS** |
| Ami Medical Runtime | **13/13 PASS** |
| Production JS/MJS syntax | **130/130 PASS** |
| Relative ESM imports | **48/48 resolved** |
| Duplicate DOM ID | **0** |
| Local index refs | **181/181 valid** |

## Fidelity evidence
- `package.json` SHA-256 remains `a7281cdbcbee912c5244b761333b47f4fd041953b0db4487e65013f14f39e2f8`.
- `package-lock.json` SHA-256 remains `6648333e3b4cbb00d88d4b817e9159f92e893c399f0bcfe79e1a09f7ac6a727d`.
- `public/assets/companion-ephemeral-media.js` is byte-identical to the accepted live baseline.
- Camera retains `capture=environment`.
- Gallery retains a separate input with no capture attribute.
- Both still enter `processFile(persona,file,"vision")`.
- No provider, R2, MIME, Auth, database, RLS, owner-blind, Payment, Referral, or dependency logic was changed.

## Historical test note
The original Corrective 006 harness contains a literal expectation for the historical media URL `media-006-attach-audio-trace`. The 014A successor harness advances only that freshness expectation and passes 12/12. Historical tests are not rewritten to disguise the intentional cache-revision change.

## Runtime status
**NOT TESTED / NOT CLAIMED PASS.** The defect was observed on a real deployed device. Static/source QA proves the candidate contract and preservation, but only post-deploy device testing can confirm that the browser now displays:

`Unggah Foto / Scan -> Kamera / Scan | Pilih dari Galeri`

## Deployment status
**NOT DEPLOYED.** Founder-machine `npm ci` and Wrangler dry-run remain required before any deployment.
