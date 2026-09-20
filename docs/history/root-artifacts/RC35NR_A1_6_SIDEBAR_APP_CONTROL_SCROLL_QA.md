# QA REPORT — RC35NR-A1.6 Sidebar Kontrol Aplikasi + Internal Scroll

**Date:** 2026-08-16  
**Status:** LOCAL STATIC QA PASS / NOT DEPLOYED  
**Parent:** RC35NR-A1.5 deployed preview  
**Official baseline:** RC34-R1

## Founder-approved scope
One change only: move `Kontrol Aplikasi` from Dashboard to the desktop sidebar. When opened, the existing four actions must stay inside the sidebar and be scrollable within that control area.

## Findings / decisions

### UI-022 — Application-control placement should move from Dashboard to Sidebar
- Area: Dashboard / desktop sidebar.
- Evidence: Founder reported A1.5 successful with note and explicitly requested the control to be moved out of Dashboard.
- Priority: MEDIUM.
- Decision: ACCEPTED and implemented.
- Change: Dashboard card removed; a native collapsible `Kontrol Aplikasi` section is added inside the sidebar.
- Risk if changed: primary control IDs change location and could break routing.
- Mitigation: `app.js` bindings were changed only from Dashboard IDs to Sidebar IDs; canonical handlers themselves were preserved.

### UX-023 — Open control list must scroll without leaving or scrolling the sidebar/page
- Area: desktop sidebar interaction.
- Priority: MEDIUM.
- Decision: ACCEPTED and implemented.
- Evidence in code: summary/header is outside the scroll body; body has bounded max height, `overflow-y:auto`, `overscroll-behavior:contain`, stable scrollbar gutter, and touch scrolling.
- Layout protection: desktop sidebar remains fixed; its navigation row can scroll independently if vertical space is constrained.

### BUG-016 / UX-017 — Existing application-control semantics
- Founder runtime evidence from A1.4/A1.5: four application controls work.
- A1.6 decision: preserve semantics; no handler rewrite.
- Status: PARENT RUNTIME PASS / A1.6 RETEST REQUIRED AFTER RELOCATION.

## Files changed
- `public/index.html`
- `public/assets/styles.css`
- `public/assets/app.js`
- `package.json`
- `CURRENT_RELEASE.md`
- `PANDUAN_SETUP_DAN_DEPLOY_RC35NR_A1.md`
- `RC35NR_A1_6_SIDEBAR_APP_CONTROL_SCROLL_QA.md`
- `DEPLOY_MANIFEST.json` (regenerated after QA/docs)

## Static QA results
- JavaScript parse/syntax: **54/54 PASS** (`node --check`), same executable-JS count as parent A1.5 package.
- HTML IDs parsed: **541**, duplicate IDs: **0**.
- Dashboard application-control IDs/classes: **absent**.
- Sidebar `sidebarAppControl` + four action IDs: **present exactly once**.
- Settings fallback IDs: **preserved**.
- Hidden compatibility `#logoutButton`: **preserved**.
- Sidebar Sync / Reload / Trusted Exit / Logout mapped directly to canonical handlers: **PASS**.
- Internal-scroll invariants: bounded body + `overflow-y:auto` + `overscroll-behavior:contain` + header outside body: **PASS static**.
- Protected files `public/config.js`, `wrangler.jsonc`, Worker runtime, Neon schema, Companion provider/runtime, and Privacy Vault: **byte-for-byte unchanged from A1.5**.

## Database / security impact
None. No change to Neon schema/RLS/data, Supabase Auth, R2 binding, Gemini secrets, owner-blind persistence, Privacy Vault, or Canonical Memory.

## Runtime QA required
Static QA cannot prove actual wheel/touch scroll containment, theme rendering, reload feedback, Trusted Exit, or logout invalidation. Runtime browser verification is required after deployment.

## Rollback
Direct preview rollback is RC35NR-A1.5. Official baseline remains RC34-R1.
