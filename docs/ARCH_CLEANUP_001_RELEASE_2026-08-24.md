# ARCH-CLEANUP-001 — Release Notes

Date: 2026-08-24
Version family: `1.6.0-alpha5-arch-cleanup-001`
Parent live Worker Version ID: `d4f64213-550d-4aea-9ec4-397672e893cb`

## Purpose

Remove only evidence-confirmed inactive runtime residue and package clutter without deleting active features, development-in-progress features, owner-library data, or historical audit evidence.

## Production changes

Changed:
- `public/index.html` — removes stale Radio cache-version residue.
- `public/assets/focus-companion-phone.css` — removes dead Companion boot CSS only; shutdown UI is retained.
- `public/assets/companion-chat-actions.js` — removes dead Radio app/error residue.
- `public/assets/companion-fifi-generic-engine.js` — removes obsolete Radio structured-intent residue.
- `public/assets/settings-music.js` — removes dead Radio-only external-audio suspension path.
- `public/assets/companion-capability-registry.js` — normalizes stale version residue.

Deleted from runtime:
- `public/assets/companion-premium-presence-r7.js`
- `public/assets/companion-premium-presence-r7.css`
- `public/assets/audio/acms-reminder-alarm.wav`

Relocated out of runtime `public/`:
- Companion/Reminder/Rain audio provenance TXT files → `docs/provenance/audio/`.

Historical package evidence:
- 171 root-level historical artifacts moved to `docs/history/`; evidence is preserved, not discarded.

## Protected / unchanged

- Dokter Ami Owner Library JSON/runtime: byte-identical.
- Fifi/Fafa/Ami active modules except the explicitly listed cleanup residues.
- Auth, recovery, database, RLS, owner-blind privacy.
- System Maintainer and provider routing.
- Global/trusted-device ACMS boot.
- Companion R8 presence implementation.
- Reminder behavior and active Web Audio tones.

## Database impact

None.

## Security/privacy impact

No policy relaxation and no new data handling.

## Rollback

Redeploy exact parent package / Worker Version ID `d4f64213-550d-4aea-9ec4-397672e893cb`.

## Live QA after deployment

Verify Companion immediate power-on, Companion R8 character/UI, Music, Reminder/Alarm tone, Fifi/Fafa/Ami opening/chat, login, System Maintainer, and a brief mobile check.
