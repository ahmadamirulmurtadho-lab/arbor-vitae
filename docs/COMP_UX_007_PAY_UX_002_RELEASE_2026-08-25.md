# COMP-UX-007 + PAY-UX-002 — Release Record

**Date:** 2026-08-25  
**Product:** HCMS / ACMS Reports / ACMS Personalized Treasury  
**Status:** LOCAL STATIC/TARGETED QA PASS — NOT DEPLOYED — LIVE VISUAL/PAYMENT FLOW QA REQUIRED

## Technical parent
Founder-accepted baseline package:

`COMP-UX-006B + SYS-MAINT-003`

SHA-256:

`440cc0893f6bf4d660672c21faa1835fbe84f41f105d19f4fbe863ad2da41c59`

No newer source parent is inferred or fabricated.

## Objective
### COMP-UX-007
1. Place the initial Masculina/Feminina Anime character on desktop Login immediately to the left of the canonical centered Login card, matching Founder visual direction.
2. Apply the same starting composition to Registration.
3. Keep Login and Registration cards identical in desktop width, frame height family, and fixed centered position; changing views must not shift the card laterally.
4. When Paper Mode is active, apply Paper continuity across the complete Companion surface set, not chat alone.

### PAY-UX-002
Split the activation/payment gate into two focused steps:
- **Step 1:** account status, package/payment instructions, QR, `Lanjut Bayar`.
- **Step 2:** user contact fields, proof upload, optional note, submission/status controls, `Kembali`.

## Production files changed
### `public/index.html`
- Build marker advanced to `A07P2`.
- Added `registrationAnimeStage` presentation surface.
- Activation payment markup split into `paymentGateStep1` and `paymentGateStep2` while preserving existing backend-bound element IDs exactly once.
- Loaded the new scoped CSS and two small presentation controllers.

### `public/assets/comp-ux-007-pay-ux-002.css` — new
- Desktop Login/Register geometry parity.
- Card-relative initial Anime placement.
- Full Paper Companion surface enforcement.
- Two-step payment presentation and viewport-safe layout.

### `public/assets/comp-ux-007-auth-character.js` — new
- Mirrors the current saved Login Anime choice onto Registration without altering Login appearance persistence or authentication logic.
- Uses the existing canonical full-body Masculina and Founder-canonical Feminina assets.

### `public/assets/pay-ux-002.js` — new
- Local UI-only two-step navigator.
- No network request, payment mutation, entitlement mutation, or authentication mutation.
- Resets to Step 1 whenever the payment gate is newly shown.

## Preserved behavior
- Supabase login/self-registration/recovery behavior.
- `AUTH-CLEANUP-002` Invitation Auth removal.
- Payment proof endpoint, validation, R2 storage, subscription policy and retention behavior.
- SYS-MAINT-003 global hard-pause.
- COMP-GUARD-001 Fifi/Fafa protected boundary.
- AMI-LIB-RUNTIME-001C and Owner Library JSON_001–010.
- Provider router/observability.
- Treasury, privacy vault, owner-blind behavior, database schema and RLS.

## Database / RLS / secrets
- Database migration: **none**.
- RLS changes: **none**.
- Supabase key/URL changes: **none**.
- Service-role key: **not added**.
- Provider secrets: **unchanged**.

## Risks
1. Exact character visual position depends on real browser viewport/aspect ratio; live desktop screenshot review remains mandatory.
2. Registration character is intentionally desktop-only under this scope; mobile retains the safer existing single-column Registration layout.
3. Full Paper continuity uses high-priority scoped presentation overrides and needs visual regression across Home, Fifi, Fafa, Pomodoro, Calendar, Dokter Ami and Settings.
4. Two-step payment navigation is client-side presentation; browser QA must prove Next/Back/focus and upload submission remain usable.

## Rollback
Restore the parent ZIP with SHA-256:

`440cc0893f6bf4d660672c21faa1835fbe84f41f105d19f4fbe863ad2da41c59`

No database/RLS/payment-data rollback is required because this candidate introduces no persistence/schema migration.

## Deployment
Not deployed by this build process. After deployment, run the live acceptance sequence documented in the QA report.
