# COMP-UX-006 + AUTH-CLEANUP-002 QA — 2026-08-25

Status: **LOCAL STATIC/TARGETED QA PASS / NOT DEPLOYED / LIVE BROWSER-AUTH REGRESSION REQUIRED**

Parent artifact SHA-256: `1e63d7b5c1c1b45999ec72d57537e86f95b6d2488131b64a1d1b1dbd1f8dc3f1`  
Founder current live Worker Version ID marker: `fa9a3366-662a-424c-b6af-9c63b43bb4cc`

## New targeted harness
`tests/COMP_UX_006_AUTH_CLEANUP_002_harness.mjs`: **35/35 PASS**

Coverage includes:
- Paper first paint;
- Paper first-run/storage-failure fallback;
- Paper reset behavior;
- saved Classic remains valid;
- initial settings ARIA/status selects Paper;
- visible Companion chat/guide scrollbar chrome hidden;
- native scroll capability not disabled;
- registration credentials exactly Email → Password → Confirm Password;
- registration Name field absent;
- registration geometry matches Login target width;
- registration backdrop blur disabled;
- registration receives login appearance datasets and Anime Masculina/Feminina background parity;
- registration payload no longer submits `full_name`;
- server registration no longer requires a name and supplies generic `full_name: "Pengguna"` metadata;
- invitation password page/DOM absent;
- invitation client asset removed;
- invitation-only success accent asset removed;
- shared ACMS shield preserved;
- Worker invite-finalize endpoint removed;
- early startup invitation state removed;
- anime invitation state removed;
- main app invitation bridge removed;
- main Supabase Login preserved;
- self-registration preserved;
- password recovery preserved;
- access/payment gate preserved;
- no browser service-role credential introduced.

## Regression PASS
- `COMP_GUARD_001_harness.mjs`: **42/42 PASS**.
- `AMI_LIB_RUNTIME_001C_harness.mjs`: **26/26 PASS**.
- `AUTH_OPT_003_login_resilience_harness.mjs`: **PASS** on candidate (includes invitation-flow-removed expectation).
- Production JS/MJS `node --check`: **99/99 PASS**.
- Duplicate DOM IDs: **0 / 746**.
- Missing local HTML assets: **0**.
- Missing local CSS URL assets: **0**.
- Ami Owner Library runtime: **5,313/5,313 byte-identical** to parent.
- Production grep for `invite|invitation|finalize-invite|pending_invite` under `public/`, `worker/`, `database/`: **0 references**.

## Parent-existing / historical assertions
The following are not treated as new regressions because the same assertion state exists on the exact parent or the expectation is intentionally superseded:

- `AUTH_CORR_01_session_provisioning_harness.mjs`: FAIL on both exact parent and candidate on the same trusted-vault message expectation.
- `ACCESS_SUB_001A_harness.mjs`: FAIL on both exact parent and candidate on the same historical `body.user_id` assertion.
- `PRIV_AI_001_harness.mjs`: **71/72** on both exact parent and candidate due the same stale Ami/cache-marker expectation.
- `COMP_UX_004_harness.mjs`: parent **32/32 PASS**, but candidate historical assertion is intentionally stale because COMP-UX-004 expects **Classic** as reset/default and the Founder explicitly changed the default to **Paper** in COMP-UX-006; it also expects older cache markers.

No historical failure is promoted to PASS.

## Preservation evidence
- Owner Library runtime: 5,313 source/runtime files unchanged byte-for-byte.
- New change does not modify Fifi/Fafa Islamic canonical guard semantics.
- New change does not modify Ami library payload corrective semantics.
- No RLS/schema migration.
- No provider configuration/order/model change.
- No payment/Treasury mutation change.

## NOT RUN / release gates
- Real desktop/mobile browser visual inspection of Login vs Daftar geometry and readability.
- Real browser wheel/touchpad/touch/keyboard scroll verification after scrollbar chrome removal.
- Live self-registration against Supabase and post-registration login.
- Live password recovery.
- Live payment/access gate regression.
- Live verification that legacy invitation URL is unavailable/ignored as intended.
- Wrangler dry-run in a fully installed dependency workspace.
- Deployment.

## Required live acceptance after deploy
1. Fresh/new browser: Companion first appearance = Paper.
2. Existing browser with saved Classic: Classic remains honored; reset returns to Paper.
3. Fifi, Fafa, Dokter Ami chat: no visible vertical drag/scroll chrome; scroll remains normal.
4. Daftar: same visual width family as Login, no backdrop blur, readable against selected background.
5. Daftar field order: Email → Kata sandi → Ulangi kata sandi; registration succeeds; subsequent login succeeds.
6. Password recovery still works.
7. Invitation link/old setup flow no longer appears and cannot finalize an account.
8. Access/payment gate still functions.
9. Fifi/Fafa COMP-GUARD-001 live smoke test remains correct.
10. Dokter Ami `/CnD` payload corrective remains functional and does not return the former oversized request error.
