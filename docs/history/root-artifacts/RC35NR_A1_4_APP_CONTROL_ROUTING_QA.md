# RC35NR-A1.4 — APPLICATION CONTROL ROUTING CORRECTIVE QA

Date: 2026-08-16  
Product: ACMS Reports / ACMS Personalized Treasury  
Parent: RC35NR-A1.3 deployed preview  
Status: LOCAL STATIC QA PASS / NOT DEPLOYED

## Founder-approved scope
`ACC RC35NR-A1.4 KONTROL APLIKASI + LOGOUT ROUTING + RELOAD FEEDBACK`

## Findings addressed

### BUG-016 — HIGH — Sidebar Logout not reliably routed
- Evidence: Founder runtime report: Companion/Fifi logout works, sidebar/dashboard `Keluar` does not.
- Static cause: A1.3 bound canonical logout only to `#logoutButton`; sidebar/settings Logout still depended on synthetic `.click()` forwarding in `personalization-hotfix7g.js`.
- Corrective: all topbar/sidebar/settings Logout buttons now bind directly to the same canonical `performTrueLogout` handler owned by `app.js`; legacy personalization forwarding removed.
- Risk if left: user may believe session ended while authenticated state remains active.
- Risk of change: duplicate handler invocation if legacy forwarding remained; mitigated by removing those forwarding listeners.
- Rollback: restore A1.3 `app.js`, `personalization-hotfix7g.js`, and `index.html`.

### UX-017 — MEDIUM — Reload gives no credible feedback
- Evidence: Founder runtime report: `Muat ulang` showed no visible activity.
- Corrective: canonical reload shows `Memuat ulang ACMS…`, marks reload pending, then performs `window.location.reload()` after a short render window.
- Risk if left: user interprets working reload as a dead control and repeats clicks.
- Rollback: restore direct `window.location.reload()` behavior from A1.3.

### UI-018 — MEDIUM — Four operational controls visually disturb sidebar hierarchy
- Evidence: Founder screenshot and direct UX feedback.
- Corrective: four controls grouped into dedicated `Kontrol Aplikasi` card with subtitle `Sinkronisasi, sesi & akses`; Settings terminology aligned.
- Scope: no navigation redesign, no feature removal, IDs preserved.

### UX-019 — LOW/MEDIUM — Sync operation lacked busy-state affordance on all entry points
- Corrective: Sync controls display `Sinkronisasi…` and are temporarily disabled during `loadAllData()`, while existing success/error toast remains.

## Files changed
- `public/index.html`
- `public/assets/app.js`
- `public/assets/personalization-hotfix7g.js`
- `public/assets/styles.css`
- `CURRENT_RELEASE.md`
- `PANDUAN_SETUP_DAN_DEPLOY_RC35NR_A1.md`
- `package.json`
- `DEPLOY_MANIFEST.json`
- this QA report

## Local QA performed
- JavaScript syntax check across deployable JS: PASS (56/56).
- Required session-control IDs unique in HTML: PASS (12/12).
- `Kontrol Aplikasi` sidebar card/title present: PASS.
- Direct canonical handler coverage:
  - Logout topbar/sidebar/settings: PASS.
  - Trusted Exit topbar/sidebar/settings: PASS.
  - Reload topbar/sidebar/settings: PASS.
  - Sync topbar/sidebar/settings: PASS.
- Legacy personalization synthetic forwarding for sidebar/settings Logout/Reload absent: PASS.
- Reload source contains visible loading feedback plus `window.location.reload()`: PASS.
- Sync source contains busy-state feedback and keeps `loadAllData({keepPeriod:true})`: PASS.
- Immutable cache identifiers bumped for styles/app/personalization: PASS.
- R2 production binding remains `ACMS_USER_ASSETS → acms-user-assets-production`: PASS.
- Production client config remains non-placeholder: PASS.
- Canonical Memory raw package excluded from deploy ZIP: PASS.
- No obvious service-role, Cloudflare token, Neon DB password, or private-key material introduced by this corrective: PASS heuristic scan.

## Not yet proven
- Browser click/runtime behavior of A1.4.
- True logout session invalidation after A1.4 deployment.
- Actual document reload and feedback visibility after deployment.
- Trusted Exit regression after deployment.
- Two-user RLS isolation.
- Invitation/password setup, R2 object runtime, Gemini/Fifi/Fafa E2E, complete mobile/desktop/print regression.

## Deployment gate
Do not deploy until Founder completes local Wrangler `deploy --dry-run` on the extracted ZIP and separately approves deployment.
