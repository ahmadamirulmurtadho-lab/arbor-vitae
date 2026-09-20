# UX-MAINT-001 — System Maintainer Card Navigation

**Date:** 2026-08-24

## Baseline
`HCMS_SUBSCRIPTION_001C_ACTIVATION_POLICY_REVIEW_ACCESS_LIFECYCLE_CANDIDATE_2026-08-24.zip`

Baseline SHA-256:
`4a67d52da9b9c606531239f90d2702a1fc6021d889c656c83820ec187f7ac77d`

Founder status: SUBSCRIPTION-001C accepted/PASS and designated as the baseline for this update.

## Purpose
Reorganize the existing **System Maintainer** interface into clear visual cards and add a compact card-based quick navigation surface so Administrator controls are easier to scan and reach.

## Production Changes
1. `public/index.html`
   - Added five quick-navigation cards: Audit & Pemeliharaan, Kontrol Akun, Aktivasi & Pembayaran, Provider AI, and Observability.
   - Wrapped the existing System Maintainer functional groups into five semantic cards.
   - Preserved all existing control IDs and event-listener hooks.
   - Advanced the `styles.css` cache marker to `ux-maint-001`.
2. `public/assets/styles.css`
   - Added scoped `UX-MAINT-001` card/navigation styling.
   - Added responsive layout at 720px and 480px.
   - Added explicit `[hidden]` guard so Administrator-only content remains visually fail-closed while restricted.

## Explicitly Not Changed
- No System Maintainer JavaScript owner changed.
- No Worker/API route changed.
- No Auth, RLS, Neon/Supabase schema, R2 data contract, payment/subscription logic, Treasury, Owner-Blind, Privacy Vault, Companion, provider routing, or observability logic changed.
- No deployment performed.

## Expected Behavior
Administrator opens System Maintainer and first sees a compact navigation row/grid of cards. Selecting a navigation card scrolls to the corresponding System Maintainer card. Existing controls continue operating through their original DOM IDs. On narrow screens navigation contracts to two columns and then one column.

## Rollback
Restore the exact SUBSCRIPTION-001C baseline ZIP and SHA-256 above. No database/storage rollback is required because this update is UI-only.

## Status
**LOCAL STATIC/TARGETED QA PASS / BROWSER VISUAL RUNTIME NOT VERIFIED / NOT DEPLOYED**
