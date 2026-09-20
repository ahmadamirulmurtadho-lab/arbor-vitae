# UI_CONSISTENCY_DEFAULTS_R1 — QA Report

Date: 2026-08-22  
Version: `1.6.0-alpha5+ui-consistency-r1`  
Parent: `ACMS_HCMS_AMI_CLINIC_KB_002_CORR_GEMINI_SEARCH_ROUTER_R2_CANDIDATE_2026-08-22.zip`  
Parent SHA-256: `8370df967386269f184085d9b02f99ae0a11c3fecd5d9eac974fca4137221083`

## Founder-approved scope

1. Normalize visible title capitalization to Indonesian sentence case in the affected Dashboard/report surfaces.
2. Make status badges fit their text on mobile instead of stretching as blocks.
3. Hide explanatory interface notes by default on desktop and mobile while preserving the global Show/Hide control.
4. Prevent guidance/settings surfaces from leaking legacy Senja/Neon colors when another theme is active.
5. Remove only the `Ringkasan posisi periode` heading and its description; keep numeric cards and other Dashboard content intact.

## Static QA

Targeted contract: **22/22 PASS**.

- PASS — `Ringkasan posisi periode` heading removed.
- PASS — its description removed.
- PASS — report title is `Laporan keuangan`.
- PASS — negative-balance alert uses sentence case.
- PASS — `Evaluasi penggunaan dana` uses sentence case.
- PASS — `Buka saldo bulanan` uses sentence case.
- PASS — interface notes default to hidden when no saved preference exists.
- PASS — explicit `shown` preference persists after the user chooses to show notes.
- PASS — mobile/settings status badges use content-sized pill geometry (`max-content`, non-growing flex).
- PASS — warning/help surfaces use active theme variables rather than legacy amber/Senja constants.
- PASS — settings sub-surfaces that previously contained fixed dark-blue/Neon values are overridden by active theme variables.
- PASS — corrective stylesheet loads last in `index.html`.
- PASS — `companion-ami-chat.js` byte-identical to parent.
- PASS — `companion-ami-knowledge.js` byte-identical to parent.
- PASS — `system-maintainer-account-policy.js` byte-identical to parent.
- PASS — `account-feature-policy.js` byte-identical to parent.
- PASS — `companion-chat-provider-gemini.js` byte-identical to parent.
- PASS — Invitation code byte-identical to parent.
- PASS — database aggregate byte-identical to parent.

JavaScript syntax checks: **PASS** for all three modified JS files.

Invitation SHA-256 remains: `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.

## Limitations / runtime gate

`npm ci` was attempted in the sandbox but timed out, so Wrangler dry-run is **NOT CLAIMED**. No deployment was performed. Runtime visual verification is still required on desktop and mobile.

## Required runtime checks after local dry-run/deploy

- Dashboard: alert/guidance cards follow the currently active theme; no legacy Senja surface remains when another theme is active.
- Dashboard numeric summary: cards remain present; only the removed heading/description are absent.
- Settings mobile: `Aktif`, `Nonaktif`, `Paket aktif`, and similar status pills remain proportional to text.
- New/default account/device: explanatory interface notes start hidden and the control reads `Tampilkan semua catatan`.
- Toggle notes on, reload, and confirm the explicit shown preference persists.
- Switch active themes and inspect Dashboard + Settings + guidance panels.
- Confirm Fifi, Fafa, Dokter Ami, System Maintainer, invitation, finance, print/PDF are unaffected.
