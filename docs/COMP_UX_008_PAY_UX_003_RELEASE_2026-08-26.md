# COMP-UX-008 + PAY-UX-003 — Release Record

**Date:** 2026-08-26  
**Lifecycle:** CANDIDATE — local static/targeted QA PASS; live visual/payment-flow regression required; NOT DEPLOYED.

## Technical Parent
Exact uploaded parent candidate:

`HCMS_COMP_UX_007_PAY_UX_002_AUTH_CHARACTER_PAPER_CONTINUITY_TWO_STEP_PAYMENT_CANDIDATE_2026-08-25.zip`

SHA-256:

`3c4cdd2a5beebc9a7ebf12f8f1f34d720451f07aa79045abc11aef39909f88fd`

## Founder-Requested Scope
### COMP-UX-008 — Recovery Surface Theme Decontamination
- The **Lupa Kata Sandi / Recovery Key** screen no longer inherits the active ACMS theme tint, colored veil, blur, or theme button colors.
- Recovery keeps the selected Anime Experience as a **background image only** when available.
- Recovery card, recovery panels, inputs, textarea, focus ring, primary action, and back action use the fixed auth visual contract.
- No recovery/auth endpoint or cryptographic behavior is changed.

### PAY-UX-003 — Config-First Fixed Two-Step Payment Gate
- On the ordinary `PAYMENT_REQUIRED` Step 1, redundant non-configurable presentation blocks are hidden:
  - static activation brand/header block;
  - default status badge/lead text;
  - account-summary presentation block.
- Administrator-configurable content remains the primary payment content:
  - title;
  - nominal/amount text;
  - instructions;
  - QR;
  - additional message.
- Operational exceptional states (`PENDING_REVIEW`, `SUSPENDED`, `ON_HOLD`, `SCHEDULED`, `EXPIRED`, `ACCESS_UNAVAILABLE`) retain their status/lead visibility.
- Step 1 and Step 2 use the same fixed desktop payment-card frame; switching Next/Back does not resize the modal frame.
- Bottom navigation is sticky/fixed within the payment frame.
- `Lanjut Bayar`, `Keluar`, `Kembali`, and `Periksa Status Akses` use exact equal navigation geometry.
- Payment navigation is theme-isolated: forward action stays Neon blue; secondary navigation stays a fixed neutral navy instead of inheriting brown/pink theme colors.
- Existing proof-upload/payment/subscription endpoints and backend-bound DOM IDs are preserved.

## Production Changes
- `public/index.html`
  - build marker advanced to `A08P3`;
  - new corrective stylesheet registered after COMP-UX-007/PAY-UX-002.
- `public/assets/comp-ux-008-pay-ux-003.css`
  - new scoped corrective presentation layer.
- `public/assets/app.js`
  - exposes current payment access status as `data-payment-access-status` on the existing payment card so default-vs-exception presentation can be separated without changing access decisions.

## Explicitly Unchanged
- Supabase Auth contracts and routes.
- Recovery Key verification/recovery backend.
- Payment configuration storage and Administrator controls.
- Payment proof upload storage/retention.
- Subscription/entitlement rules and auto-activation logic.
- Database schema and RLS.
- Treasury calculations/data.
- Provider routing/observability.
- Companion runtime and Owner Library contents.

## Deployment
Not deployed by this package build. Live visual acceptance and payment-flow smoke test remain mandatory before promotion.

## Rollback
Restore the exact parent package SHA-256:

`3c4cdd2a5beebc9a7ebf12f8f1f34d720451f07aa79045abc11aef39909f88fd`

No database/RLS rollback is required.
