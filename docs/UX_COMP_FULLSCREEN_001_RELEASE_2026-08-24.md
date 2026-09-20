# UX-COMP-FULLSCREEN-001 — Release Notes

Date: 2026-08-24

## Purpose
Replace the previous fullscreen behavior that merely enlarged the iPhone mockup with a true Companion-only immersive workspace on both mobile and desktop.

## Changes
- Added explicit `companion-immersive-mode` lifecycle tied to existing Focus Background mode only when Companion is active.
- Removed iPhone frame, side buttons, power button, dynamic island, drag handle, resize hitboxes, perimeter aura, rounded screen frame, and ACMS fullscreen exit button while immersive.
- Companion screen and active app become edge-to-edge viewport content.
- Center/home control becomes the primary immersive exit control and restores the exact pre-immersive dock layout.
- Shutdown/emergency dismissal exits immersive Focus Background safely.
- Drag/resize/nudge are disabled only while immersive and preserved in normal docked mode.
- Desktop immersive chat receives larger text/input controls and a centered readable content width.
- Mobile uses the same full-screen architecture with safe-area-aware padding.
- No new fullscreen button was added; existing `Mode latar penuh` remains the entry control.

## Files
Production: `focus-companion-phone.js`, `focus-companion-phone.css`, `focus-board.js`, `companion-chat.css`, `index.html`.

## Database / Security / Privacy
None. No schema, RLS, auth, provider, consent, telemetry, owner-blind, or citation changes.

## Rollback
Redeploy exact `ARCH-CLEANUP-001` parent ZIP SHA-256 `97a34d3e03e8f55fe78a7656a9de369c46fd97f7974b5a6816ce1fa8c4c68d64`. Previous known Worker fallback before that baseline is `d4f64213-550d-4aea-9ec4-397672e893cb`.
