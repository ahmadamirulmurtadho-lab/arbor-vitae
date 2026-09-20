# QA REPORT — RC35NR-A1.5 Dashboard Kontrol Aplikasi + Internal Scroll

**Date:** 2026-08-16  
**Status:** LOCAL STATIC QA PASS / NOT DEPLOYED  
**Parent:** RC35NR-A1.4 deployed preview  
**Official baseline:** RC34-R1

## Founder-approved scope
- Permanent `Kontrol Aplikasi` card inside Dashboard.
- Four working controls placed in that Dashboard card.
- Remove subtitle `Sinkronisasi, sesi & akses`.
- Card position/height remains stable while its contents scroll independently.
- Preserve the already-working control logic from A1.4.

## Findings / decisions

### UI-019 — Redundant application-control subtitle
- Area: Dashboard application controls.
- Evidence: Founder explicitly rejected `Sinkronisasi, sesi & akses` as unnecessary because the controls below already explain the card.
- Priority: LOW / UI clarity.
- Decision: ACCEPTED and implemented.
- Validation: exact subtitle is absent from runtime HTML.

### UI-020 — Application controls should be a permanent Dashboard card
- Area: Dashboard / navigation hierarchy.
- Evidence: Founder runtime review found the previous sidebar presentation visually disruptive and requested the card in Dashboard.
- Priority: MEDIUM.
- Decision: ACCEPTED and implemented.
- Change: visible primary controls removed from sidebar/topbar and placed in `#dashboardAppControlCard`; Settings remains a secondary fallback surface.
- Risk if changed: existing scripts could depend on old logout anchor.
- Mitigation: hidden `#logoutButton` compatibility anchor retained and bound to the canonical logout handler, preserving Companion and print-cleanup integrations.

### UX-021 — Card content must scroll without moving Dashboard/card
- Area: Dashboard control card interaction.
- Priority: MEDIUM.
- Decision: ACCEPTED and implemented.
- Evidence in code: fixed card height; header outside scroll container; body has `overflow-y:auto`, `overscroll-behavior:contain`, `scrollbar-gutter:stable`, and touch scrolling.
- Current control list is vertical so internal scrolling is actually available with the four present controls.

### BUG-016 / UX-017 — Control behavior from A1.4
- Founder runtime evidence: all four controls now work after A1.4 deployment.
- A1.5 decision: preserve semantics; do not rewrite handlers.
- Status: FUNCTION RUNTIME PASS IN PARENT / A1.5 RETEST REQUIRED AFTER LAYOUT RELOCATION.

## Files changed
- `public/index.html`
- `public/assets/styles.css`
- `public/assets/app.js`
- `package.json`
- `CURRENT_RELEASE.md`
- `PANDUAN_SETUP_DAN_DEPLOY_RC35NR_A1.md`
- `RC35NR_A1_5_DASHBOARD_APP_CONTROL_CARD_QA.md`
- `DEPLOY_MANIFEST.json` (regenerated after QA/docs)

## Static QA results
- JavaScript parse/syntax: **56/56 PASS** (`node --check`).
- HTML duplicate IDs: **0**.
- Required control IDs: **PASS**.
- Exact rejected subtitle absent: **PASS**.
- Old visible sidebar/topbar control IDs absent: **PASS**.
- Hidden compatibility logout anchor present: **PASS**.
- Dashboard buttons mapped to canonical handlers: **PASS**.
- Sync busy-state includes Dashboard button: **PASS**.
- Fixed-height/internal-scroll CSS invariants: **PASS**.

## Database / security impact
None. No change to Neon schema/RLS/data, Supabase Auth, R2 binding, Gemini secrets, owner-blind persistence, Privacy Vault, or Canonical Memory.

## Runtime QA required
Static QA cannot prove actual wheel/touch scroll behavior, theme rendering, browser reload, Trusted Exit, or logout session invalidation. After deployment, Founder should test the Dashboard card first, then re-test the four controls and Companion logout.

## Rollback
Direct preview rollback is RC35NR-A1.4. Official baseline remains RC34-R1.
