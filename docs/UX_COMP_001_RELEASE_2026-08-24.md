# UX-COMP-001 — Remove ACMS Boot Sequence Inside Companion Mockup

Date: 2026-08-24
Parent: `AMI_OWNER_LIBRARY_RUNTIME_001A_R2 — Citation Intent & Clean Response UX`
Founder decision: ACC `ARCH-INVENTORY-001 + UX-COMP-001`

## Problem

The Companion phone mockup displayed a second ACMS boot animation when powered on. This duplicated the product boot metaphor inside an already-running ACMS session and added avoidable delay/friction.

## Change

### `public/assets/focus-companion-phone.js`
- Preserve the public/internal `boot()` and `powerOn()` compatibility path.
- Remove Companion-only `booting` state transition.
- Remove call to `ACMSBootExperience.runBootSequence()` from Companion power-on.
- Remove local Companion boot-chime helper and unused boot volume constant.
- Power-on now immediately enters the existing lock screen.

### `public/index.html`
- Remove Companion boot-screen markup/logo/progress element.
- Update Companion sound-setting helper copy so it no longer promises a boot chime.
- Cache-bust `focus-companion-phone.js` for UX-COMP-001.

## Explicitly unchanged

- Main/trusted-device ACMS startup boot remains intact.
- Login/session restore behavior remains intact.
- `acms-boot-experience.js` remains loaded because it is still used by trusted-device/global startup.
- No database, Supabase, Neon, RLS, owner-blind, privacy, provider, citation, or owner-library changes.
- No redesign/fullscreen work included in this package.

## Test

`tests/ARCH_INVENTORY_001_UX_COMP_001_harness.mjs` validates that the Companion boot path is removed while global login/trusted-device boot remains preserved.

## Rollback

Restore the exact parent baseline package / live Worker Version ID `57179472-15f5-47ac-ad58-5530d1f397f3`.
