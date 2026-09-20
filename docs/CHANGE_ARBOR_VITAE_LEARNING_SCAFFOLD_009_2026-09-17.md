# CHANGE — Arbor Vitae Learning Scaffold 009

**Change ID:** UX-AVL-009  
**Date:** 17 September 2026  
**Parent:** `ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008-20260917`  
**Parent SHA-256:** `edaefb7929876e74f10fb084cf01af0801da08863f15be25b7a3674ae0261820`  
**Status:** Implemented locally; no deployment.

## Founder decision

Arbor Vitae Learning is generally accessible to all users without login/token. The existing token system is retained exclusively for `Ruang Sinaps`. Canonical Learning navigation is `Encephalon`, `Area 17`, and `Ruang Sinaps`; `NeuroMetric` is nested inside Ruang Sinaps.

## Canonical owner audit

- `public/index.html`: Learning DOM/layout + current System Maintainer Learning card.
- `public/assets/app.js`: section switching, launcher/service entry, Learning activation, History API navigation.
- `public/assets/arbor-vitae-launcher.css`: launcher/Learning visual and responsive layout.
- `public/assets/system-maintainer-learning.js`: current admin UI for existing token/direct-grant/revoke operations.
- `worker/index.js`: existing token/entitlement backend; audited but not modified.

No architecture rewrite or new router was required.

## Runtime changes

### `public/index.html`
- Adds public Learning entry from login.
- Replaces gated Learning placeholder workspace with public Learning shell.
- Adds exact canonical top-level menu labels Encephalon, Area 17, Ruang Sinaps.
- Adds exact approved placeholder copy.
- Nests Area Bimbel + NeuroMetric under unlocked Ruang Sinaps.
- Relabels existing Learning activation UI as Ruang Sinaps token activation.
- Relabels System Maintainer Learning token controls as Ruang Sinaps controls.

### `public/assets/app.js`
- Learning service no longer requires entitlement before opening.
- Existing Learning entitlement is interpreted as Ruang Sinaps permission in UI.
- Adds section switching for home/Encephalon/Area 17/Ruang Sinaps/Area Bimbel/NeuroMetric.
- Blocks Area Bimbel and NeuroMetric section access when existing entitlement is absent.
- Ruang Sinaps checks existing server access only when needed.
- Unauthenticated Ruang Sinaps entry routes to existing Arbor Vitae login.
- Token activation reuses `/api/learning/activate`; successful activation returns to Learning/Ruang Sinaps.
- Preserves 008 History API hierarchy with activation nested below Learning.

### `public/assets/arbor-vitae-launcher.css`
- Adds Learning shell styles using existing Arbor Vitae visual language.
- Desktop primary menu uses compact three-column layout.
- Mobile <=720px uses one-column navigation and submenu.
- No new library/framework.

### `public/assets/system-maintainer-learning.js`
- Changes user-facing Learning-token terminology to Ruang Sinaps.
- Existing endpoint, permissions, payloads, and business logic preserved.

## Explicit non-changes

- No Worker/backend edit.
- No database/schema/RLS edit.
- No auth provider/config edit.
- No token format or endpoint replacement.
- No YouTube/Google Drive/video/PDF integration.
- No learning content/database/student grade schema.
- No deployment.

## Risk

Main remaining risk is runtime navigation/state interaction across anonymous Learning -> login -> authenticated launcher and real token activation. Static contracts pass, but live browser runtime remains unverified in this environment.

## Rollback

Restore 008 parent artifact and SHA listed above.
