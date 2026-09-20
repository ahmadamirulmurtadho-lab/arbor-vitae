# UX_CLASSIC_PERSONA_001 — QA 2026-08-21

Parent exact candidate:
- ACMS_HCMS_TREASURY_SLIDE_HEADER_CLEANUP_001_CANDIDATE_2026-08-21.zip
- SHA-256: 627cf887230a65e88721d5ba6eb6bfa8c728480d4106c1a114c8342d75dc657e

## Scope

### BUG-AMI-MOB-001 — Mobile Back Button Reliability
Status: IMPLEMENTED / STATIC PASS / RUNTIME MOBILE NOT RUN
Priority: High

Changes:
- `public/assets/companion-ami-chat.js`
  - reset scroll on chat open/close;
  - avoid auto-focus/virtual keyboard on coarse-pointer/mobile;
  - mobile Back owns pointer/touch/click event and stops propagation;
  - Back marked `data-companion-no-drag=true`;
  - return focus to Chat Dokter Ami launcher after close.
- `public/assets/companion-chat.css`
  - touch target hardened with `touch-action: manipulation`, z-index, and mobile minimum size.

Reason:
- Prevent touch/scroll/phone-drag interactions from making Back appear unresponsive on mobile.

Rollback:
- Restore the two files from the exact parent candidate.

### UI-TYPE-001 — Classic Times New Roman Screen UI
Status: IMPLEMENTED / STATIC PASS / VISUAL RUNTIME NOT RUN
Priority: Medium / visual identity

Changes:
- New `public/assets/acms-classic-typeface.css` loaded last.
- Screen UI uses `Times New Roman`, with `Times` / `Liberation Serif` fallback.
- No external font/library/network dependency.
- Print/PDF intentionally unchanged.
- Recovery technical textarea and code/pre remain monospace for legibility/safety.

Risk:
- Typeface metrics can alter wrapping at some viewport widths; mobile/desktop visual regression is still required.

Rollback:
- Remove the stylesheet link and file.

### UX-PERSONA-001 — Expressive Concise Fifi/Fafa
Status: IMPLEMENTED / STATIC PASS / LIVE GEMINI QA NOT RUN
Priority: Medium

Changes:
- Worker persona contracts make Fifi warm/playful/centil and Fafa playful/jahil/centil in casual contexts.
- Natural 1–2 emoji guideline.
- Light controls should normally answer in one short sentence / max 1–2 short sentences.
- Financial analysis, mutation preview, strong-confirmation, errors, safety and security override playful style.
- Fifi local deterministic music/navigation/Pomodoro receipts updated to short expressive wording.
- Fifi memory style instruction carries the same behavior.

Security/function boundaries preserved:
- No success claim before canonical tool success.
- Strong confirmation remains mandatory.
- Protected Identity remains.
- No DB/RLS changes.

## Changed production files
- public/index.html
- public/assets/acms-classic-typeface.css (new)
- public/assets/companion-ami-chat.js
- public/assets/companion-chat.css
- public/assets/companion-fifi-generic-engine.js
- public/assets/companion-chat.js
- worker/index.js

## Regression evidence
- UX_CLASSIC_PERSONA_001: 18/18 PASS
- AMI_CHAT_002_R2: 26/26 PASS
- WP-01 Hybrid Confidence Arbitration: 32/32 PASS
- COMP-MUSIC-001: 26/26 PASS
- CORR-CAL-001-R1: PASS
- CAPABILITY_UNBLOCK_001: PASS
- REMOVE-RADIO-001: 17/17 PASS
- TREASURY-SLIDE-HEADER-CLEANUP-001: 13/13 PASS
- AUTH-CORR-02: PASS
- JavaScript syntax sweep: PASS
- Invitation asset SHA unchanged: 9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5
- Database SQL hashes unchanged vs parent.

## Required runtime QA before claiming final PASS
1. Android/mobile browser: open Dokter Ami chat, scroll/use keyboard, tap Kembali; local Ami screen must return immediately and remain scrollable.
2. Desktop + mobile: verify Times New Roman does not cause clipping/overflow in sidebar, Dashboard, Transaksi, Saldo, Laporan, Pengaturan, Companion, dialogs and auth.
3. Print/PDF: verify print remains visually unchanged from parent.
4. Fifi light control examples: buka Dashboard, musik on/off, Pomodoro start/pause; responses should be brief and expressive.
5. Fafa Gemini light control examples: same intent; brief expressive response after actual tool result.
6. Risk-D sample: delete/finalize must remain clear and require strong confirmation; no playful shortening of material warning.

## Rollback
Deploy exact parent candidate:
`ACMS_HCMS_TREASURY_SLIDE_HEADER_CLEANUP_001_CANDIDATE_2026-08-21.zip`
