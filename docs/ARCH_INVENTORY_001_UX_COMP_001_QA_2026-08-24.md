# ARCH-INVENTORY-001 + UX-COMP-001 — QA Report

Date: 2026-08-24
Parent baseline: `AMI_OWNER_LIBRARY_RUNTIME_001A_R2 — Citation Intent & Clean Response UX`
Parent live Worker Version ID: `57179472-15f5-47ac-ad58-5530d1f397f3`

## Scope

1. Inventory current package and classify cleanup candidates without bulk deletion.
2. Remove the ACMS boot sequence inside the Companion phone mockup only.
3. Preserve the main/trusted-device ACMS startup boot for later mobile/login profiling.

## Changed runtime files

- `public/index.html`
- `public/assets/focus-companion-phone.js`

No database, Worker routing, provider, auth, RLS, owner-blind, privacy, or owner-library runtime files were changed.

## Targeted QA

`tests/ARCH_INVENTORY_001_UX_COMP_001_harness.mjs`

Result: 14/14 PASS

Validated:
- Companion boot markup removed.
- Companion boot logo/progress removed.
- Companion runtime never enters `booting` state.
- Companion does not activate boot screen.
- Companion no longer calls global boot animation.
- Companion-specific boot chime helper removed.
- `powerOn()` compatibility API preserved.
- Power-on lands immediately on the existing lock screen.
- Sound setting copy updated.
- Cache key updated.
- Global trusted-device boot markup preserved.
- Global boot runtime preserved.
- Login startup still uses trusted-device boot path.
- Login boot code remains unchanged.

## JavaScript syntax

153/153 JavaScript/MJS files PASS `node --check`.

## Full historical harness comparison

Current candidate: 36/59 PASS, 23 FAIL.
Parent R2: 35/58 PASS, 23 FAIL.

The candidate adds one new passing harness. The exact set of 23 failing historical/stale harnesses is identical to the parent. New failing harnesses: 0.

Therefore no new regression is detected by the available full historical suite.

## Protected-file parity

Byte/SHA-256 parity against parent R2 confirmed for:
- `worker/index.js`
- `public/assets/companion-ami-chat.js`
- `public/assets/companion-ami-knowledge.js`
- `public/assets/companion-chat-provider-gemini.js`
- `public/assets/app.js`
- `public/assets/trusted-device-login.js`
- `public/assets/acms-boot-experience.js`
- `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql`

Owner-library tree parity:
- 1,592 files
- 46,195,728 bytes
- tree SHA-256: `8d7233340372a082ce5041cf1c261ad783932e858bb054dcf3ef5981bd6689a8`
- identical to parent: PASS

## Remaining live QA after deployment

Minimum Founder live verification:
1. Open Papan Fokus and summon Companion from OFF state.
2. Power on Companion: ACMS logo/progress boot must not appear; existing lock screen should appear immediately.
3. Unlock and open Fifi/Fafa/Dokter Ami to confirm app navigation still works.
4. Sleep/wake and shutdown/power-on behavior remain functional.
5. Login/reload path still retains the global ACMS boot behavior; this work package must not remove it.
6. Mobile spot-check: summon/power-on should not add the old Companion boot delay.

## Rollback

Rollback to the exact parent live Worker Version ID:
`57179472-15f5-47ac-ad58-5530d1f397f3`
