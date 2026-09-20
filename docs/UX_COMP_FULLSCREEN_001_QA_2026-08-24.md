# UX-COMP-FULLSCREEN-001 — QA Report

Date: 2026-08-24

## Scope
True immersive Companion fullscreen on mobile and desktop. Entering existing Focus Background while Companion is active must hide the iPhone mockup and all non-Companion ACMS surfaces, fill the viewport with the Companion screen, and use the center/home control to exit immersive mode and restore the prior docked Companion layout.

## Technical Parent
- `ARCH-CLEANUP-001 — Evidence-Guided Legacy Artifact Removal`
- Founder status: PASS / ACC baseline.
- Exact parent ZIP SHA-256: `97a34d3e03e8f55fe78a7656a9de369c46fd97f7974b5a6816ce1fa8c4c68d64`
- Parent live Worker Version ID was not provided in this chat after ARCH-CLEANUP-001 PASS/ACC; it is intentionally not inferred.
- Previous known Worker rollback point: `d4f64213-550d-4aea-9ec4-397672e893cb`.

## Files Changed
- `public/assets/focus-companion-phone.js`
- `public/assets/focus-companion-phone.css`
- `public/assets/focus-board.js`
- `public/assets/companion-chat.css`
- `public/index.html`
- release/test metadata only outside production.

## Targeted QA
- `UX_COMP_FULLSCREEN_001_harness.mjs`: **23/23 PASS**
- Parent `ARCH_INVENTORY_001_UX_COMP_001_harness.mjs`: **14/14 PASS**
- Parent `ARCH_CLEANUP_001_harness.mjs`: **21/21 PASS**
- `COMP_MUSIC_001_harness.mjs`: **26/26 PASS**
- `AI_PROVIDER_ROUTER_001D_harness.mjs`: **82/82 PASS**
- `PRIV_AI_001_harness.mjs`: **72/72 PASS**
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**
- `AMI_MEDLINEPLUS_001B_harness.mjs`: **27/27 PASS**
- Owner Library runtime/citation R1/citation R2 harnesses: exit **PASS**
- Source coverage: **1172/1172 PASS**
- JavaScript syntax: **84/84 PASS**

## Full Historical Suite
- Exact parent ARCH-CLEANUP-001: **37/60 PASS; 23 historical/stale FAIL**
- UX-COMP-FULLSCREEN-001 candidate: **38/61 PASS; 23 historical/stale FAIL**
- New failing harnesses: **0**
- The same 23 historical/stale harness names fail in both parent and candidate.

## Owner Library Integrity
- Files: **1,592 / 1,592 identical**
- Bytes: **46,195,728 / 46,195,728**
- Content mismatches: **0**
- Parent-declared owner-library tree SHA-256 remains `cc4fb62b7a4e810060df7aa6d197d0c85bb75005b792b8039e50e2a56edb2b1b`.

## Behavior Contract
### Mobile
- Companion active + `Mode latar penuh` => Companion screen fills viewport.
- ACMS background/features and iPhone frame/hardware chrome are not visible.
- Center/home control exits immersive mode even if Companion is not on the Home app screen.
- Exiting restores the previous docked layout.

### Desktop
- Same immersive path as mobile; no separate phone-maximization behavior.
- Chat header/messages/input become larger and centered for readability.
- Fifi, Fafa, Dokter Ami remain the same runtime/apps; only presentation changes.

## Security / Data / DB
No DB, RLS, auth, provider, consent, citation, owner-blind, or data-flow change. Existing safe `textContent` rendering remains unchanged.

## Live QA Required
1. Mobile: open Companion, open Fifi/Fafa/Ami, enter `Mode latar penuh`; verify edge-to-edge screen and no phone frame/background.
2. Press center/home control; verify restore to the prior docked Companion without losing the active app/chat.
3. Desktop: repeat and verify only Companion is visible and chat is comfortably readable.
4. Press Escape as secondary exit path; verify normal Focus view returns.
5. Verify normal non-fullscreen Companion drag/resize still works.

## Result
**LOCAL QA PASS / PACKAGED NEXT / NOT DEPLOYED / NOT BASELINE**
