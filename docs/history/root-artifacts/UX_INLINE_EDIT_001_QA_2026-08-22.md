# UX_INLINE_EDIT_001 — Direct Inline Text Editing

- Date: 2026-08-22
- Parent: `ACMS_HCMS_UX_CLASSIC_PERSONA_001_CANDIDATE_2026-08-21.zip`
- Parent SHA-256: `252ca8bac4444a619acd116dd719020cd48ade467f69b330a08606f734dfb31f`
- Scope: inline editing only; no redesign, no route/navigation change, no DB/RLS migration.
- Status: STATIC QA PASS; Cloudflare dry-run NOT COMPLETED in build sandbox because local `wrangler` dependency was unavailable after the package install command timed out. Founder/runtime browser QA remains required.

## Founder request
The identity header shown in the first screenshot and the Focus First hero shown in the second screenshot must be editable directly by clicking the visible text, without opening Settings or another page.

## Implementation

### UX-INLINE-001 — Application identity
Editable directly in place:
- application name (`headerAppName`, `workspaceAppName`, `sidebarAppName`)
- application subtitle (`headerAppSubtitle`, `workspaceAppSubtitle`, `sidebarAppSubtitle`)

Persistence uses the existing canonical `acms_user_branding` owner through `personalization-hotfix7g.js`. It keeps `logo_path`, `background_path`, `use_custom_background`, `app_short_name`, and `theme_key` intact. Existing RLS remains authoritative.

### UX-INLINE-002 — Focus First hero copy
Editable directly in place:
- `Ruang pribadi`
- `Focus First`
- description line under Focus First

To avoid a database migration for cosmetic copy, Focus First hero copy is stored locally with an account-scoped key. It persists on that browser/device but does not sync across devices in this candidate. Do not use these cosmetic labels for sensitive/private content.

### UX behavior
- Click text: edit in place.
- Enter: save.
- Click outside: save.
- Esc: cancel and restore the previous text.
- Paste: plaintext only.
- Empty values are rejected.
- Text lengths are bounded to match existing branding constraints / safe UI limits.
- No Settings navigation and no new modal/page.
- No visible edit chrome while idle; only the actively edited text gets a subtle outline.
- Print output suppresses edit UI.

## Files changed
- `public/index.html`
- `public/assets/personalization-hotfix7g.js`
- `public/assets/inline-personalization-edit.js` (new)
- `public/assets/inline-personalization-edit.css` (new)
- `tests/INLINE_PERSONALIZATION_EDIT_001_harness.mjs` (new)

## Files intentionally unchanged / regression evidence
- `database/` byte-identical to parent (`diff -qr`: no differences)
- `public/assets/invite-password.js` SHA-256 remains `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`
- `worker/index.js` SHA-256 remains `5e6469c126e5fa9594c1550cb481f51e0bb8761a726c8d2fe821a2c407d16697`
- `public/assets/companion-ami-chat.js` SHA-256 remains `6df750ed90cdc7bf749128985854a80bcf2945265100b53336e7cc161eaf8219`
- `public/assets/acms-classic-typeface.css` SHA-256 remains `2d7b7f1b4d8bb6b8b222f2df7f5923c0fad8e1ba680b7766b8352ca649166808`

## Static tests executed
- `INLINE_PERSONALIZATION_EDIT_001_harness.mjs`: 21/21 PASS
- `UX_CLASSIC_PERSONA_001_harness.mjs`: 18/18 PASS
- `AUTH_CORR_02_invite_finalization_harness.mjs`: PASS
- `CAPABILITY_UNBLOCK_001_harness.mjs`: PASS
- `CORR_CAL_001_R1_runtime_harness.mjs`: 21/21 PASS
- `COMP_MUSIC_001_harness.mjs`: 26/26 PASS
- `TREASURY_SLIDE_HEADER_CLEANUP_001_harness.mjs`: 13/13 PASS
- `REMOVE_RADIO_001_harness.mjs`: 17/17 PASS
- `node --check` changed JS files and Worker: PASS

## Runtime test required after deploy
1. Click application name; edit; press Enter; verify all app-name copies update without opening Settings.
2. Edit application subtitle; click outside; refresh page; verify persisted from existing branding storage.
3. Edit each Focus First hero line; refresh; verify persistence on the same browser/device.
4. Press Esc during editing; verify value is restored.
5. Verify mobile tap opens the keyboard and does not navigate away.
6. Verify app navigation, Dashboard, Treasury quick action, Ami, Fifi/Fafa, print/PDF, auth/invite remain normal.
7. Cross-device note: Focus First hero copy is intentionally local-only in this candidate.

## Risk
- Low-to-medium UI risk: contenteditable behavior can differ slightly by browser/mobile keyboard.
- No DB/RLS/security surface added.
- Focus hero personalization is local-only; cross-device sync would require a separately approved storage/schema design.

## Rollback
Deploy the exact parent `ACMS_HCMS_UX_CLASSIC_PERSONA_001_CANDIDATE_2026-08-21.zip` (SHA-256 above), or remove the two new inline-edit assets and restore the parent versions of `public/index.html` and `public/assets/personalization-hotfix7g.js`.
