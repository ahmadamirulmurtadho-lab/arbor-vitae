# CHANGE — ARBOR VITAE BRAND LIFECYCLE 007

**Change ID:** BUG-AV-008 + UX-AV-009 + BRAND-AV-010/011  
**Date:** 2026-09-17  
**Base:** `ARBOR-VITAE-BETA-VISUAL-CONTINUITY-006-20260917`  
**Parent SHA-256:** `5b0f7e34f0e7f53aa40dbff70c08ba83e1473cb4e21abe85430b3ac8b4c3a176`

## Evidence

Founder runtime screenshots showed launcher service marks intermittently disappearing after returning from ACMS or Arbor Vitae Learning. Founder requested the text `Keluar Akun` control be reduced to a circular power symbol. Founder then supplied and approved a new ACMS finance-tree logo and instructed that the old ACMS logo be removed in the next update.

## Implementation

- Launcher service mark sources are canonicalized and restored every time `showLauncher()` runs, with a second restoration on the next animation frame to survive asynchronous UI/branding lifecycle work.
- Optimized WebP assets have canonical PNG fallback sources.
- CSS prevents launcher service images from remaining `display:none`, `visibility:hidden`, or `opacity:0` after service transitions.
- Launcher account logout is now a circular icon-only power button with `aria-label` and `title` retained for accessibility.
- Founder ACMS finance-tree image is packaged as source PNG plus optimized 640px WebP.
- All active default ACMS logo consumers were migrated from the Shield + EKG asset to the Founder-approved finance-tree asset.
- Old `acms-shield-ekg.svg` was removed after active public references reached zero.

## Risk

- User-uploaded/custom ACMS branding must continue to override the built-in default where that feature already applies.
- Launcher rehydration must not create duplicate DOM nodes or duplicate event handlers.
- Branding replacement touches several default-logo consumers; regression therefore includes auth identity, launcher, Learning, Media Picker, and PERF contracts.

## Rollback

Restore Visual Continuity 006 candidate ZIP and its SHA-256 above.

## Deployment

Not performed. Founder performs deployment separately.
