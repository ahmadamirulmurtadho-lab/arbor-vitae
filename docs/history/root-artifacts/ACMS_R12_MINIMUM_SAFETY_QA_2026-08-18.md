# ACMS R12 Minimum Safety QA — Music Settings

Date: 2026-08-18
Candidate: M4A-COMPANION-R12-MUSIC-SETTINGS
Parent source: R11 Dashboard + Alert + UI Defaults
Status: MINIMUM STATIC SAFETY PASS / RUNTIME NOT RUN / NOT BASELINE

## Scope
- Dedicated Music card in Settings.
- Founder-supplied MP3 bundled as default background music.
- Default enabled for accounts/devices with no saved preference.
- One local audio upload up to 5 MiB stored account-scoped in IndexedDB.
- Enable/disable, Default/Local source, volume, delete local track.
- Autoplay restriction handled by first-user-interaction retry.

## Static evidence
- JavaScript syntax: PASS — 74 JS files checked with `node --check`.
- Duplicate DOM IDs: 0.
- Missing HTML local assets: 0.
- Default MP3 size: 2,459,361 bytes (< 5 MiB).
- Default MP3 SHA-256: `92a7f877701c305e05811417731d696f3ad28d18668cb05d54481c1b02bebbba`.
- Music module contains no `fetch`, Supabase, Neon, R2, or `restRequest` path.
- Required Music DOM hooks present: 6/6.
- Parent -> R12 deleted files: 0.

## Privacy/data contract
- Local audio Blob: IndexedDB `acms-local-music-v1`, keyed by authenticated ACMS user ID.
- Preferences: account-scoped localStorage only.
- Logout/account switch: playback stops and local Blob object URL is revoked.
- No server/database/storage mutation added.

## Runtime status
NOT RUN. Browser audio autoplay behavior, IndexedDB upload lifecycle, theme rendering, and real playback remain Founder runtime QA.

## Rollback
Redeploy exact R11 package.
