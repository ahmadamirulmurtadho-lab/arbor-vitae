# UX-COMP-002 — Release Notes

Date: 2026-08-24

## Purpose
Apply the Founder-approved small UX corrective on top of the accepted true-immersive Companion baseline.

## Founder-approved behavior
### Desktop
- True Companion fullscreen remains edge-to-edge and phone hardware/mockup stays hidden.
- Internal content uses bounded desktop widths and larger proportional typography/controls.
- Companion Home keeps its existing two-column app hierarchy, but the grid is centered and no longer stretches across the full monitor width.
- Dokter Ami, Pomodoro, Calendar, and Settings use desktop-safe readable widths.
- Existing Fifi/Fafa immersive chat rules remain owned by `companion-chat.css` and are not rewritten by this change.

### Mobile
The center control becomes state-aware and hierarchical:
1. Focus Background + Companion hidden -> center control summons, powers on/wakes, unlocks, and lands on Companion Home.
2. Companion app open -> center control returns to Companion Home first.
3. Companion Home -> center control dismisses Companion back to Focus Background.
4. Dismissing Companion does **not** exit Focus Background.
5. Existing desktop immersive center/home exit path remains unchanged outside the mobile branch.

## Production files changed
- `public/assets/focus-companion-phone.js`
  - Adds center-control state synchronization.
  - Adds mobile Focus Background summon path.
  - Adds mobile Home-first navigation and Companion-to-Focus dismissal path.
  - Preserves desktop exit request behavior.
- `public/assets/focus-companion-phone.css`
  - Adds mobile persistent center launcher when Companion is hidden in Focus Background.
  - Adds bounded desktop immersive sizing for Home, Dokter Ami, Pomodoro, Calendar, and Settings.
  - Preserves true immersive edge-to-edge shell and hides the new launcher in print.
- `public/index.html`
  - Adds one persistent center launcher outside the hidden Companion panel.
  - Advances cache-bust markers only for the changed Companion phone CSS/JS.

## Not changed
- `focus-board.js`
- `companion-chat.css`
- Fifi/Fafa persona, memory, provider routing, consent, tool routing, or financial execution.
- Dokter Ami source/citation/provider logic.
- Supabase, Neon, schema, RLS, Auth, Recovery, owner-blind, Privacy Vault, PIN, Personal Key, R2, or secrets.
- Treasury, transactions, balance, reports, charts, print/PDF behavior.

## Rollback
Redeploy the exact Founder-approved baseline package:
`HCMS_UX_COMP_FULLSCREEN_001_TRUE_FOCUS_MODE_CANDIDATE_2026-08-24(1).zip`

SHA-256:
`dede7242f53d4532d7b98a5ea94b9c8c0537fa4a77de9be19a4c4cdf5304d3d8`
