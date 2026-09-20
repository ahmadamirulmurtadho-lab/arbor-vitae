# UX-MAINT-002 Release Record — 2026-08-25

## Change ID
`UX-MAINT-002 — On-Demand System Maintainer Cards + Global Default Inheritance`

## Parent Baseline
`HCMS_UX_MAINT_001_SYSTEM_MAINTAINER_CARD_NAVIGATION_CANDIDATE_2026-08-24.zip`

Baseline SHA-256:
`65d83ae9213fc9a9db20e34248419e92668b3b8e171c2ffc5a172c3dd8837605`

## Founder Decision
UX-MAINT-001 accepted as baseline. Founder explicitly ACC'd UX-MAINT-002.

## Problem / Evidence
UX-MAINT-001 grouped System Maintainer controls into cards, but every card remained visible simultaneously. Founder requires:
- content cards to appear only after their navigation is selected;
- navigation titles to remain visible for fast switching;
- a global/default policy layer for all users, except where a per-user override exists.

## Implementation
### Navigation
- Added persistent sticky navigation dock.
- Added six navigation destinations: Audit, Account, Default, Payment, Provider AI, Observability.
- All content cards are initially hidden.
- A single navigation owner shows exactly one selected card and keeps navigation state synchronized with ARIA state.

### Global Defaults
- Added `Pengaturan Default` card.
- Global account feature/citation policy and global provider policy are stored in private R2.
- Effective policy resolution is:
  `USER_OVERRIDE if present; otherwise GLOBAL_DEFAULT; otherwise existing hardcoded safe default`.
- Existing per-user policy files are preserved as overrides.
- Added `Gunakan Default Global` for Account and Provider policy cards; it removes only the selected per-user override after existing Administrator authorization gates.
- Global-default mutation requires recent Administrator step-up + exact phrase `ACC GLOBAL DEFAULTS` and writes an audit record.
- Provider global defaults remain validated against configured/runtime provider capabilities.

## Scope Boundary
Not changed:
- Neon/Supabase schema or RLS;
- authentication model;
- Privacy Vault / owner-blind / encryption;
- Treasury/finance state;
- Companion behavior/persona;
- payment proof or subscription entitlement lifecycle;
- deployment/hosting/framework.

Payment amount, QR, auto-activation, subscription duration and Lifetime remain owned by the existing `Aktivasi & Pembayaran` card and are not duplicated into Global Defaults.

## Production Files Modified
- `public/index.html`
- `public/assets/styles.css`
- `public/assets/system-maintainer-account-policy.js`
- `public/assets/system-maintainer-provider-policy.js`
- `worker/index.js`

## Production Files Added
- `public/assets/system-maintainer-navigation.js`
- `public/assets/system-maintainer-defaults.js`

## Tests
- UX-MAINT-002: **93/93 PASS**
- Provider Control: **38/38 PASS**
- Provider Observability: **76/76 PASS**
- Provider Router: **82/82 PASS**
- SUBSCRIPTION-001C: **48/48 PASS**
- PRIV-AI: **72/72 PASS**
- UX-COMP-003: **17/17 PASS**
- JS/MJS syntax: **168/168 PASS**
- Duplicate DOM ID: **0**
- Missing local index assets: **0**

## Security / Privacy Impact
- Global/default control plane stays private in R2.
- No privileged key is added to frontend.
- Global/default writes remain Administrator-only and step-up protected.
- Per-user overrides remain explicit and reversible.
- No payment/auth/privacy bypass is introduced.

## Known Limitations
Live browser, real Worker/R2 mutation, Wrangler dry-run and deployment are not tested in this environment and are **NOT CLAIMED PASS**.

## Rollback
Restore the exact UX-MAINT-001 ZIP with SHA-256 above. Global-default R2 objects created during later live testing are control-plane state; if rollback is performed after live use, Administrator should reconcile/remove those two default objects only if required by the rollback plan. Existing per-user override objects are not deleted by this candidate.

## Status
**LOCAL STATIC/TARGETED QA PASS / NOT DEPLOYED / FOUNDER LIVE QA REQUIRED**
