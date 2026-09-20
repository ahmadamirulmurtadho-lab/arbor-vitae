# MIG-M3D-001 — Panduan Fifi Visual/Discoverability Corrective

## Control
- Founder gate: A06 — ACC on 2026-08-18.
- Parent: M3C — Teach Fifi + Personal Echo + Persona Core.
- Parent SHA-256: `7dcfebd5d86dfbaed9803c8ea300acec023e3ab10763f9695a1de3ba1b91410e`.
- Integrated ancestry: RC35NR-A1.8.
- Locked migration source: RC35L-R3M4B.
- Status: LOCAL IMPLEMENTATION COMPLETE / DETERMINISTIC QA PASS / NOT DEPLOYED / BROWSER RUNTIME NOT TESTED / NOT BASELINE.

## Problem / evidence
Founder runtime feedback on the Generic line established two defects in the Fifi guide family: the guide was too sparse and the white opaque block reduced readability. During Integrated migration, the M3C Fifi surface had no corresponding guide at all, while M3A–M3C had already restored a substantially broader capability set. Therefore source presence from the old 15-example guide was no longer sufficient or current.

## Canonical owner confidence
HIGH.
- Structure: `public/index.html` Fifi surface.
- Visual owner: `public/assets/companion-chat.css`.
- Interaction owner: `public/assets/companion-chat.js`.
- Capability truth source: `public/assets/companion-capability-registry.js` plus the current Generic Fifi engine.

## Files functionally changed
1. `public/index.html`
   - Fifi-only Panduan button.
   - Fifi guide panel and grounded examples.
   - M3D cache-busting/build metadata.
2. `public/assets/companion-chat.css`
   - Transparent/material guide surface and grouped responsive content.
   - No hard opaque-white guide background.
3. `public/assets/companion-chat.js`
   - Fifi-only guide open/close.
   - Accessible ARIA state and Escape close.
   - Example-to-input behavior that never auto-submits.
4. `package.json`
   - Migration candidate tooling metadata only.

Documentation/state/manifest are updated as release bookkeeping and are not runtime feature owners.

## Maintainability health gate
- Score: **19/21 — GREEN**.
- Canonical Owner Confidence: **HIGH**.
- Readability blocker: **NO**.
- Refactor required: **NO**.
- Technical debt impact: **LOW**; real browser surface QA remains required before any baseline promotion.

## Guide structure
- Baca & analisis keuangan.
- Catat & kelola keuangan.
- Edit, hapus & Undo.
- Kalender, reminder & fokus.
- Navigasi & laporan.
- Memory & belajar dari Anda — explanatory, Fifi-only.
- Batas aman yang perlu diketahui.

There are 30 clickable prompt examples. Each inserts text into the Fifi input and closes the guide; it does not invoke submit or mutation automatically.

## Safety / privacy preservation
- Create/update/delete examples remain subject to the existing Generic capability confirmation/Risk Gate.
- Permanent Treasury deletion, period deletion, and app reset are described as UI-limited rather than advertised as chat-executable.
- Fifi User-Taught/Personal Echo/Persona Core remain Fifi-only.
- Fafa canonical/provider path is untouched.
- Gemini consent/provider path is untouched.
- Conversation Vault, TXT lifecycle, Privacy Vault, owner-blind, Neon, Supabase Auth, R2, Worker, Wrangler and A1.8 isolation are untouched.
- Integrated invitation remains untouched in M3D.

## Deterministic QA
- 30/30 guide example prompts semantically matched the intended current Generic Fifi capability under deterministic runtime stubs.
- 8/8 guide UI contract checks PASS: button opens guide, ARIA changes, close focus, example fills input, guide closes, no auto-submit message, Escape closes.
- 72/72 JavaScript syntax PASS.
- 43/43 Conversation Vault regression PASS.
- 11/11 Personal Memory regression PASS.
- 20/20 Persona/Teach/Adaptive regression PASS.
- 10/10 Generic capability regression PASS.
- Fifi/Fafa isolation regressions PASS.
- Duplicate DOM IDs = 0; missing local assets = 0.

## Not tested / no fake PASS
- Real browser desktop/mobile visual layout.
- Actual backdrop-filter behavior across themes/devices.
- Real touch scrolling and keyboard focus in production browser.
- Cloudflare deployment/cache behavior.
These remain NOT TESTED.

## Rollback
Rollback the candidate package to exact M3C SHA-256 `7dcfebd5d86dfbaed9803c8ea300acec023e3ab10763f9695a1de3ba1b91410e`.

## Next controlled step
Before M4, execute the already Founder-directed **Generic Invitation Adoption Corrective** under a dedicated scoped execution gate. Do not conflate it with M3D or M4.
