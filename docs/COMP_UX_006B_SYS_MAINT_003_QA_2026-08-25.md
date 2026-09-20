# QA REPORT — COMP-UX-006B + SYS-MAINT-003

Date: 2026-08-25
Parent SHA-256: `26e80f989a8b043e6c7eeda51a10f7c989e0f62ddb5952503906a14a513ec8d3`
Status: **LOCAL STATIC/TARGETED QA PASS / LIVE QA REQUIRED / NOT DEPLOYED**

## Targeted Evidence
- `tests/COMP_UX_006B_SYS_MAINT_003_harness.mjs`: **27/27 PASS**.
- Pure resolver verifies global `paused`, `maintenance`, and `restricted` beat an `active` user override.
- Pure resolver verifies a user restriction still applies while global is Active.
- User override remains stored; only effective policy is capped.
- Worker `readAccountPolicy()` now returns the effective policy.
- Client policy endpoint exposes that same effective policy.
- System Maintainer Default and Account UI expose hard-pause/effective-state semantics.
- Bright-entry stylesheet removes theme veil/blur from the app backdrop layer, not from form/auth logic.

## Regression
- COMP-UX-006A: 21/21 PASS.
- COMP-UX-006 + AUTH-CLEANUP-002: 35/35 PASS.
- COMP-GUARD-001: 42/42 PASS.
- AMI-LIB-RUNTIME-001C: 26/26 PASS.
- AI_PROVIDER_ROUTER_001D: 82/82 PASS.
- AI_PROVIDER_OBSERVABILITY_001E_R1: 76/76 PASS.
- Production JS/MJS syntax: 100/100 PASS.
- DOM IDs: 746 total / 746 unique / 0 duplicate.
- HTML local assets: 0 missing.
- Owner Library: 5,313/5,313 byte-identical.

## Historical Test Note
`UX_MAINT_002_harness.mjs` encodes the superseded rule that a user override always wins over Global Defaults. SYS-MAINT-003 intentionally reverses that only when the global feature state is non-active. Its old assertion is therefore stale by Founder-approved design, not treated as a regression.

## Not Proven Locally
- Live R2 persistence/propagation after applying Global Defaults.
- Browser visual brightness on the actual deployed Anime backgrounds.
- Cross-browser cache refresh behavior.
- Wrangler dry-run/deploy.

## Release Gate
Do not declare LIVE PASS until a deployed test proves Global Fifi=Paused blocks Fifi even when that account has Fifi=Active override, and the live Focus First background is visually accepted by Founder.
