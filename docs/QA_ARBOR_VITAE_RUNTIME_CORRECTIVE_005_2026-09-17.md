# QA — ARBOR VITAE RUNTIME CORRECTIVE 005

Date: 17 September 2026

## PASS — deterministic/static

- Syntax: 5 changed/relevant JS files PASS.
- Runtime corrective harness: 8/8 PASS.
- Auth identity: 6/6 PASS.
- Launcher contract: 9/9 PASS.
- Learning token static contract: 5/5 PASS.
- Media Picker 014B: 16/16 PASS.
- PERF 014B successor: 14/14 PASS.
- Duplicate DOM IDs: 0.
- Local index refs: 183/183 available.
- Manifest JSON: valid.
- Dependency/tooling files and service worker: byte-identical to direct parent.

## NOT CLAIMED

- Browser visual parity after this patch: NOT TESTED here.
- Live Learning token redemption with deployed R2 binding: NOT TESTED here.
- Wrangler dry-run: NOT COMPLETED; local `npm ci` timed out.
- Production deployment: NOT PERFORMED.

## Founder re-test matrix

1. Login with Masculina -> launcher must remain Masculina and show direct untinted Senja background.
2. Login with Feminina -> launcher must remain Feminina.
3. Open Learning while locked -> activation screen; press Kembali -> only launcher remains and viewport returns to top.
4. Redeem a fresh System Maintainer token -> Learning workspace should open immediately; logout from Learning returns to launcher.
5. Install-app surface/browser prompt should identify Arbor Vitae and use Arbor Vitae app icon where the browser honors the manifest.
6. Trusted-device boot should show Arbor Vitae logo/copy; saved-login persistence must still work.
