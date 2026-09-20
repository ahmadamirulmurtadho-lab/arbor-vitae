# R12 — Music Settings + IndexedDB Local Track

**Date:** 2026-08-18  
**Parent:** M4A Companion R11 — Dashboard + Alert + UI Defaults  
**Founder decision:** APPROVED / IMPLEMENT NOW

## Change ID
- UX-MUSIC-001 — Dedicated Music Settings card
- DATA-MUSIC-002 — Account-scoped local music in IndexedDB, max 5 MB
- ASSET-MUSIC-003 — Founder-supplied default track bundled locally

## Implemented behavior
- Settings contains a dedicated `Musik` card.
- Default state is enabled when the account/device has no previous music preference.
- Default source is `A Gloomy Day — Kim Moongo` from the exact MP3 supplied by Founder.
- Default track loops as background music.
- Browser autoplay restrictions are respected: if autoplay is blocked, ACMS waits for the first pointer/keyboard interaction and retries playback.
- User can disable/enable music, choose Default/Local, and set volume.
- One local audio file can be uploaded up to 5 MiB.
- Local audio blob is stored only in IndexedDB keyed by the authenticated ACMS user ID.
- UI preferences are localStorage account-scoped; audio file itself is not stored in localStorage.
- Logout/session end pauses music. Switching users reloads only that account's local music record.
- Deleting local music falls back to the default track when local was selected.

## Privacy/security
- No server upload path exists in the music module.
- No Supabase/Neon/R2/Worker data mutation.
- No auth/session/Recovery/RLS changes.
- Object URLs for IndexedDB blobs are revoked on user switch/logout/unload.

## Files changed/added
Changed:
- `public/index.html`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`

Added:
- `public/assets/settings-music.js`
- `public/assets/settings-music.css`
- `public/assets/audio/a-gloomy-day-default.mp3`
- `R12_MUSIC_SETTINGS_NOTES.md`

## Default audio provenance
- Source supplied directly by Founder in the active project conversation.
- Bundled path: `public/assets/audio/a-gloomy-day-default.mp3`
- SHA-256: `92a7f877701c305e05811417731d696f3ad28d18668cb05d54481c1b02bebbba`
- Bytes: `2459361`

## Runtime test status
NOT RUN / NOT CLAIMED PASS.

## Rollback
Redeploy exact R11 package.
