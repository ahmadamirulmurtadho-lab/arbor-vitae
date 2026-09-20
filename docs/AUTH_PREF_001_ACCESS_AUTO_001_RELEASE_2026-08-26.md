# AUTH-PREF-001 + ACCESS-AUTO-001 — Release Record

**Date:** 2026-08-26  
**Founder decision:** ACC A — 2026-08-26  
**Lifecycle:** CANDIDATE — local static/targeted QA PASS; live browser + Worker endpoint QA required; NOT DEPLOYED.

## Technical Parent
Exact uploaded parent candidate:

`HCMS_COMP_UX_008_PAY_UX_003_RECOVERY_THEME_DECONTAMINATION_CONFIG_FIRST_FIXED_PAYMENT_FRAME_CANDIDATE_2026-08-26.zip`

SHA-256:

`6c1cda3989f6750a319abf013b89217da68de5d6715f22a56f0513c774577446`

## Work Package

### AUTH-PREF-001 — Masculina Default + Account-Synced Appearance
Founder requirement:
- new/unconfigured users default to **Anime Masculina** on Login, Registration, and related authentication surfaces;
- an account that already has a chosen appearance keeps that choice;
- the chosen appearance must survive moving to another device.

Implemented contract:
1. `login-appearance-hotfix7b.js` remains the canonical appearance-state owner.
2. Unresolved/new authentication state now starts from the existing approved `DEFAULT_APPEARANCE`, whose Anime mode is `masculina`.
3. Forgot Password / Recovery keeps the COMP-UX-008 isolation contract: the Masculina visual may be used as the backdrop, while the recovery card and controls remain fixed/decontaminated rather than inheriting theme tint/blur.
4. Authenticated account appearance is stored in the existing private `ACMS_USER_ASSETS` R2 binding at an account-scoped key:
   `__preferences/login-appearance/<authenticated-user-id>.json`.
5. The preference JSON does not persist raw email or `user_id`; account ownership is represented by the private object key and R2 `owner_id` metadata.
6. Remote preference is read **only after authentication**. A new device therefore shows the safe Masculina default before login, then applies the account preference after successful authentication. This avoids pre-auth account-preference disclosure/enumeration.
7. Existing same-device hashed-email local preferences remain as a compatibility cache. When authenticated remote storage has no record, an existing local preference is migrated to the account-scoped remote preference.
8. If remote preference storage is temporarily unavailable, the client may use a local/session/default appearance for the current device but does **not** automatically overwrite a potentially existing remote preference.
9. Theme/Anime changes made through existing Settings/Personalization paths request account synchronization.

### ACCESS-AUTO-001 — Auto-Active Feature Availability Contract
Founder requirement:
- when the automatic waiting period has elapsed and the account becomes auto-active while payment remains not yet Administrator-verified, the user must be able to enter the application and use the ordinary/default features.

Audit result before mutation:
- `worker/index.js` already included `AUTO_ACTIVE_UNVERIFIED` in `ACCESS_ALLOWED_STATUSES`;
- the subscription reconciler already promotes eligible overdue `PENDING_REVIEW` records to `AUTO_ACTIVE_UNVERIFIED`;
- `publicAccessState()` already returns `allowed: true` for that status;
- `public/assets/app.js` already opens the app and calls `loadAllData()` when the server reports `allowed: true`;
- default account feature policy already resolves Fifi, Fafa, Dokter Ami, Clinic, and Music as `active` in the absence of an override;
- System Maintainer global hard-pause intentionally remains an authoritative ceiling.

**Decision:** no access/subscription production logic was changed. ACCESS-AUTO-001 is a preservation/regression contract, not an unnecessary corrective patch. If a deployed account still shows closed features after becoming `AUTO_ACTIVE_UNVERIFIED`, live runtime/config/state evidence is required before changing the gate.

## Production Changes

- `public/assets/login-appearance-hotfix7b.js`
  - Masculina becomes unresolved/new auth default;
  - adds authenticated remote read/write/resolution with local migration/fail-safe behavior.
- `public/assets/app.js`
  - adds authenticated app bridge `requestLoginAppearancePreference()` for the account preference endpoint.
- `worker/index.js`
  - adds authenticated GET/POST `/api/account-login-appearance` backed by private account-scoped R2 storage.
- `public/assets/anime-settings-hotfix7b.js`
  - existing save path now reports/depends on account synchronization rather than claiming device-local-only persistence.
- `public/assets/login-anime-selector-hotfix7b.js`
  - pre-auth typed-email persistence is correctly described as a device cache that will synchronize after login.
- `public/assets/personalization-hotfix7g.js`
  - existing Identity & Appearance save requests login-appearance account synchronization and warns if only that sync fails.
- `public/index.html`
  - build marker advanced to `A09A1`;
  - modified runtime assets receive AUTH-PREF-001 cache-bust markers.

## Test Addition
- `tests/AUTH_PREF_001_ACCESS_AUTO_001_harness.mjs`
  - new deterministic contract/regression suite for the new default, account persistence/privacy boundaries, and preservation of auto-active access behavior.

## File Map Update
- `docs/PARENT_ACMS_FILE_MAP.md`
  - Login Appearance owner entry now records the state owner, authenticated app bridge, and Worker preference endpoint.

## Data / Storage Impact
- **PostgreSQL / Supabase schema:** none.
- **RLS:** none.
- **Supabase Auth contract:** unchanged.
- **Private R2:** one new account-scoped preference object family under `__preferences/login-appearance/`.
- **Service-role/secret exposure:** none introduced.
- **Treasury/customer financial data:** untouched.

## Privacy / Security Impact
- Remote preference is unavailable before successful authentication.
- POST is same-origin protected and bearer-authenticated.
- R2 object is scoped to the authenticated user ID by server-side key construction.
- Preference payload is enum-validated.
- Preference JSON contains presentation settings only; no email, transaction data, PIN, Personal Key, or medical/chat content.
- Existing owner-blind, RLS, Privacy Vault, and System Maintainer authorization boundaries are unchanged.

## Maintainability Gate
- **Maintainability:** GREEN — 18/21.
- **Canonical Owner Confidence:** HIGH.
- **Readability Blocker:** NO.
- **Refactor Required:** NO.
- **Change-size note:** the account-sync behavior crosses seven existing runtime/entry-point files, but responsibility remains centralized: one appearance state owner, one authenticated app bridge, one Worker persistence endpoint, existing save entry points, and one HTML cache/build registry. No duplicate state owner or new hotfix family was introduced.

## Explicitly Unchanged
- Subscription/auto-activation decision logic.
- Account feature-policy resolver and System Maintainer hard-pause semantics.
- Payment configuration/proof/retention.
- Recovery backend/cryptography.
- Invitation Auth remains removed per Founder decision.
- Treasury CRUD, transfers, recurring, balances, dashboard, reports, print/PDF.
- Provider routing/observability.
- Companion/Dokter Ami behavior.
- Owner Library contents.
- Database schema/RLS and owner-blind/privacy contracts.

## Deployment
**NOT DEPLOYED.** This package does not claim live Worker, Cloudflare, cross-device, or browser visual PASS.

Mandatory live acceptance is documented in the QA record.

## Rollback
Restore the exact uploaded parent package:

`HCMS_COMP_UX_008_PAY_UX_003_RECOVERY_THEME_DECONTAMINATION_CONFIG_FIRST_FIXED_PAYMENT_FRAME_CANDIDATE_2026-08-26.zip`

SHA-256:

`6c1cda3989f6750a319abf013b89217da68de5d6715f22a56f0513c774577446`

No database/RLS rollback is required. After rollback, any already-created `__preferences/login-appearance/` R2 object is inert because the parent has no route/client that consumes it; destructive storage cleanup is not required for rollback.
