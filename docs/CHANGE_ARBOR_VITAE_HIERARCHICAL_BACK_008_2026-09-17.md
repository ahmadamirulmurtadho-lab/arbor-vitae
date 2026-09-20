# CHANGE — ARBOR VITAE HIERARCHICAL BACK 008

**Date:** 2026-09-17  
**Change ID:** UX-AV-012  
**Candidate:** `ARBOR-VITAE-BETA-HIERARCHICAL-BACK-008-20260917`  
**Direct parent:** `ARBOR-VITAE-BETA-BRAND-LIFECYCLE-007-20260917`  
**Parent SHA-256:** `9bbab495d8fa7cf1005dceaaa32393839e895cfdfed0436856fbb87febb45b28`

## Founder Decision

Founder approved hierarchical mobile/browser Back behavior after Brand Lifecycle 007 passed runtime review.

Target navigation contract:

`ACMS / Arbor Vitae Learning / Learning Activation -> Back -> Arbor Vitae Launcher -> Back -> Arbor Vitae Login -> Back -> browser/OS handles leaving the Arbor Vitae context.`

The first Back from a service must **not** log the account out. The Back from the launcher to Login **does** end the Arbor Vitae account session. At the Login surface, Arbor Vitae no longer intercepts an unknown/prior browser-history entry, allowing the browser, installed PWA shell, or future native wrapper to decide the final exit behavior.

## Implementation

### `public/assets/app.js`

- Added a scoped Arbor Vitae History API contract using `history.pushState`, `replaceState`, `back`, `go`, and `popstate`.
- Added explicit navigation levels:
  - Login: depth 0
  - Launcher: depth 1
  - ACMS / Learning / Learning Activation: depth 2
- Initial page entry becomes the Arbor Vitae Login history base without adding an extra page entry.
- Successful authenticated entry pushes the Launcher once above Login.
- Opening ACMS or Learning pushes one service-level entry.
- Learning token activation replaces the Activation service entry with Learning instead of adding a third internal Back step.
- Physical/browser Back from ACMS clears ACMS workspace state and returns to Launcher while retaining the authenticated account session.
- Physical/browser Back from Learning/Activation returns to Launcher and hides the prior service surface.
- Back from Launcher invokes true logout and displays Arbor Vitae Login.
- Forward-history restoration is supported for authenticated launcher/service entries without adding duplicate history entries.
- Unknown history entries are deliberately not intercepted, so Back from the Login base remains browser/OS controlled.
- Existing on-screen service Exit controls now unwind the same history hierarchy instead of creating a parallel navigation path.

### `public/index.html`

- Candidate identity advanced to Hierarchical Back 008.
- `app.js` revision advanced to `arbor=008` to prevent stale runtime code after deployment.

## Explicit Non-Changes

No changes to:

- database/schema/RLS;
- Supabase/Auth configuration;
- Learning entitlement/token server logic;
- Privacy Vault/owner-blind/PIN/Personal Key;
- Worker routes;
- service worker or PWA manifest;
- Anime theme/background assets;
- ACMS/Arbor Vitae logos;
- dependencies, Wrangler configuration, or hosting.

## Important Platform Boundary

A normal website cannot reliably force-close a browser tab. Therefore the final Back action from Arbor Vitae Login is intentionally delegated to the browser/OS. In a standalone PWA it may close/minimize the app according to Android/browser behavior. A future native APK wrapper can map the exhausted navigation stack to native Activity exit separately.

## Rollback

Restore `Arbor_Vitae_Beta_1_1_BRAND_LIFECYCLE_007_CANDIDATE_2026-09-17.zip` with SHA-256 `9bbab495d8fa7cf1005dceaaa32393839e895cfdfed0436856fbb87febb45b28`.
