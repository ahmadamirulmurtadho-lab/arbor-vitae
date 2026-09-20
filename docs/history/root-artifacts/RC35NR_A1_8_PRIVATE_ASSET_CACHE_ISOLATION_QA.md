# RC35NR-A1.8 — Private Asset Cache Isolation Corrective QA

- Product: ACMS Reports / ACMS Personalized Treasury
- Candidate: v1.6.0-alpha5 R7 FIX9 RC35NR-A1.8
- Date: 2026-08-16
- Status: NOT DEPLOYED / LOCAL CORRECTIVE QA ONLY
- Parent artifact: RC35NR-A1.7 — Invitation Handoff + Error Classification Corrective
- Parent ZIP SHA-256: `7b45485a8711735ddb288f260344e8857c61a66dcd8c046c82dcf18638d81965`
- Official rollback baseline: RC34-R1

## Finding

**SEC-026 — Private Asset Cache Isolation**

Runtime evidence supplied by Founder showed:
1. User B loaded a real private R2 branding object.
2. After switching to User A, a normal request to the exact same object URL returned HTTP 200.
3. Identity verification confirmed the active runtime and JWT both belonged to User A, not User B.
4. The same foreign-object request with a unique query value and `cache: "no-store"` reached the network and returned `403` with `no-store, max-age=0`.

Conclusion: server-side R2 tenant authorization remained effective, but the browser could reuse a previously cached authenticated private-object response on the same device/account-switch flow. This is a privacy isolation defect and release blocker even though remote cross-user R2 IDOR was not reproduced.

## Root cause verified in exact A1.7 source

`worker/index.js` returned successful private R2 objects with:

`Cache-Control: private, max-age=3600`

`private` permits a private/user-agent cache to retain the response. The browser-side asset fetches in `public/assets/app.js` and `public/assets/personalization-hotfix7g.js` also did not explicitly request `cache: "no-store"`.

Both modules used `URL.createObjectURL(...)` for private assets and cleared their in-memory maps without consistently revoking existing `blob:` URLs during logout, trusted exit, account/session reinitialization, replacement, or deletion.

## Corrective implemented

### `worker/index.js`
- Successful private object responses now set `Cache-Control: private, no-store, max-age=0`.
- Successful private object responses now set `Vary: Authorization` as defense-in-depth.
- New R2 object HTTP metadata uses `private, no-store, max-age=0` instead of a one-hour browser-cache policy.
- Existing path ownership rule (`path.startsWith(user.id + "/")`) is unchanged.
- Existing authenticated Supabase user verification is unchanged.

### `public/assets/app.js`
- Private `/api/assets/object` fetches now use `cache: "no-store"`.
- Added scoped blob URL revocation helpers.
- Cached object URLs are revoked before map deletion/replacement.
- Logout and trusted exit revoke all private object URLs before clearing the asset map.

### `public/assets/personalization-hotfix7g.js`
- Private `/api/assets/object` fetches now use `cache: "no-store"`.
- Added scoped blob URL revocation helpers.
- Branding/private-setting asset replacement and deletion revoke prior blob URLs.
- Reset/account-session initialization revokes all prior private asset URLs before clearing the map.

### `public/index.html`
- Cache identities bumped only for `app.js` and `personalization-hotfix7g.js` to A1.8.

### Package metadata
- Candidate metadata moved from A1.7 to A1.8.

## Explicitly unchanged

- Neon schema, tables, RPCs, triggers, indexes, policies, and RLS.
- Supabase Auth project/configuration and JWKS.
- R2 bucket name/binding and owner path convention.
- Transaction, Treasury, balance, period, report, chart, owner-blind, and Privacy Vault logic.
- Invitation/password corrective from A1.7.
- Sidebar Kontrol Aplikasi behavior from A1.6.
- Fifi/Fafa, Gemini, Companion memory, consent, and finance-tool behavior.
- Cloudflare Worker name/routes and deployment target.

## Local QA evidence

1. JavaScript syntax check: **56/56 PASS**.
2. Worker mocked micro-runtime — owner private object: **200 PASS**.
3. Worker mocked micro-runtime — owner response header: `private, no-store, max-age=0` **PASS**.
4. Worker mocked micro-runtime — `Vary: Authorization`: **PASS**.
5. Worker mocked micro-runtime — foreign user path: **403 FORBIDDEN PASS**.
6. Legacy successful-object cache directive `private, max-age=3600` remaining in Worker: **0**.
7. Browser private-asset fetch in both scoped modules explicitly uses `cache: "no-store"`: **PASS**.
8. Blob URL revocation exists in both scoped modules: **PASS**.
9. Logout/trusted-exit and personalization account/session reset now call asset-clear helpers that revoke blob URLs: **PASS**.
10. A1.8 cache-bust references for the two modified browser JS modules: **PASS**.
11. `wrangler.jsonc` remains bound to `ACMS_USER_ASSETS -> acms-user-assets-production`: **PASS by static inspection**.
12. No deployment performed by this artifact build.

## Runtime QA required after deployment

Use two test users and one browser/device:

1. Login User B and load a real private R2 logo/background so the object is actually fetched.
2. Confirm User B can still read its own object: expected HTTP 200.
3. Logout User B using true logout.
4. Login User A.
5. Request the exact User B private-object path with a normal authenticated fetch: expected HTTP 403, not a cached 200.
6. Repeat with `cache: "no-store"` and unique query: expected HTTP 403.
7. Confirm successful owner private-object responses carry `Cache-Control: private, no-store, max-age=0` and `Vary: Authorization`.
8. Verify User A private logo/background/cap still renders normally.
9. Switch back to User B and confirm its own private assets still render normally.
10. Regression smoke: login/logout, invitation/password, Treasury/transaksi, personalization, Sidebar Kontrol Aplikasi, dashboard/Cash Flow/Equity, privacy/owner-blind, mobile/desktop.

## Release decision

- **SEC-026 server-side tenant authorization:** current evidence PASS.
- **SEC-026 browser-cache isolation:** corrective implemented; runtime re-test still required.
- **Baseline promotion:** HOLD until post-deploy two-user cache-isolation regression passes.

## Rollback

- Direct candidate rollback: redeploy RC35NR-A1.7.
- Official product rollback baseline remains RC34-R1.
