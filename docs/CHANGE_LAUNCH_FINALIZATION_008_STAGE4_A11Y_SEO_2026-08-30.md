# CHANGE — LAUNCH FINALIZATION 008 STAGE 4 — Accessibility & SEO Semantic Hardening

**Date:** 2026-08-30  
**Status:** CANDIDATE — NOT DEPLOYED

## Parent

`ACMS_LAUNCH_FINALIZATION_008_STAGE3_MOBILE_NETWORK_CANDIDATE_2026-08-30.zip`

SHA-256:
`4fc6e7b4fbd854fcde8802f0d4fec956518ce87300389ede069a8e18ccf183b4`

## Changes

### ACCESS-008-SEMANTIC-01 — one canonical main landmark

The authenticated visual layout previously used `<main class="main">`, while launch/auth/payment views lived outside that landmark. Stage 4 now creates one outer canonical `<main id="acmsMainLandmark">` around the auth, registration, payment, recovery, and application surfaces. The existing `.main` layout owner remains a `<div class="main">`, so CSS/layout contracts remain intact without nested/multiple main landmarks.

### ACCESS-008-FORMS-02 — launch-critical form naming

Added explicit accessible names/relationships for:
- login form;
- registration form;
- payment-proof form;
- password-recovery form;
- referral/password helper copy;
- payment proof file helper copy;
- login/registration/payment error announcement regions.

### ACCESS-008-CONTROLS-03 — explicit names for diagnostic/media controls

Added accessible names to the two hidden file inputs used by memory import and the read-only System Maintainer media-provider output.

### SEO-008-CANONICAL-04 — canonical launch URL

Added:
`https://acms-companion-neon-preview.acmsreports.workers.dev/`
as the canonical URL for the current Worker launch root.

Existing source already contained:
- Indonesian `lang="id"`;
- a non-empty meta description;
- a document title;
- no `<meta http-equiv="refresh">`;
- local favicon assets;
- revalidating critical asset cache policy.

No fake fix was added for the previously supplied PageSpeed 404/error document.

## Files changed

- `public/index.html`
- `tests/LAUNCH_FINALIZATION_008_STAGE4_A11Y_SEO_harness.mjs`
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/CHANGE_LAUNCH_FINALIZATION_008_STAGE4_A11Y_SEO_2026-08-30.md`
- `docs/QA_LAUNCH_FINALIZATION_008_STAGE4_A11Y_SEO_2026-08-30.md`

## Not changed

- Auth server transaction
- Supabase configuration
- RLS / owner-blind
- referral economics
- payment entitlement rules
- database schema
- cache header policy
- music behavior
- microphone Permissions-Policy conflict (remains a separately tracked launch issue)
- deployment

## Rollback

Restore the exact Stage-3 parent package. No database/storage rollback is needed.
