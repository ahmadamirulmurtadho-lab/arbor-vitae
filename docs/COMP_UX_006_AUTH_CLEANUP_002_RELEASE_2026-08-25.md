# COMP-UX-006 + AUTH-CLEANUP-002 — Paper Default, Clean Chat Scroll, Register/Login Parity & Invitation Auth Removal

Date: 2026-08-25  
Product: HCMS / ACMS v1.6.0-alpha5 family  
Lifecycle: **CANDIDATE — local static/targeted QA PASS; live browser/auth regression required; NOT DEPLOYED.**

## Exact parent
Founder-supplied source artifact: `HCMS_COMP_GUARD_001_FIFI_FAFA_PROTECTED_BOUNDARY_ISLAMIC_CANONICAL_12_CANDIDATE_2026-08-25(1).zip`  
Parent SHA-256: `1e63d7b5c1c1b45999ec72d57537e86f95b6d2488131b64a1d1b1dbd1f8dc3f1`  
Founder-supplied current live Worker Version ID: `fa9a3366-662a-424c-b6af-9c63b43bb4cc`

The parent artifact hash was re-verified before packaging. This candidate is built directly from that source workspace.

## Founder-approved scope
1. Make **Paper Mode** the default Companion appearance on first paint, first run, and Companion reset.
2. Remove the visible vertical drag/scroll chrome inside Companion chat while preserving normal mouse-wheel, touchpad, touch, keyboard, and programmatic scrolling.
3. Make **Daftar** visually match **Login** in size/geometry, remove backdrop blur against the background, and keep the visible credential structure exactly: **Email → Kata sandi → Ulangi kata sandi**.
4. Completely remove the obsolete **Invitation Auth** implementation: page/flow, client code, Worker finalization endpoint, invitation runtime state, and invitation-only media/assets.

## Implemented behavior
### Companion Paper default
- `body[data-companion-appearance]` first-paints as `paper`.
- first-run fallback is `paper`.
- storage-read failure falls back to `paper`.
- Companion reset applies `paper`.
- an explicit saved `classic` preference is still accepted and preserved.
- settings ARIA/default status now reflects Paper.

### Chat scroll cleanup
- visible scrollbar/drag chrome is hidden for Companion chat messages and guide groups.
- overflow/scroll capability is not disabled.

### Registration/Login parity
- registration form contains only Email, Password, and Confirm Password credentials.
- Name field is removed from visible registration and request payload.
- registration form stage uses login-like width geometry (`clamp(336px, 30vw, 392px)`, max 392px card).
- backdrop blur is explicitly disabled on the registration card.
- login appearance/background datasets are also applied to registration.
- existing Masculina/Feminina registration background parity is retained.
- server self-registration keeps downstream compatibility by writing generic metadata `full_name: "Pengguna"`.

### Invitation Auth removal
Production search after corrective returns **0 invitation/auth invitation references** under `public/`, `worker/`, and `database/`.
Removed or retired components include:
- `public/assets/invite-password.js`;
- invitation password setup view/DOM;
- invitation startup callback/pending state;
- invitation anime presentation state;
- Worker `/api/auth/finalize-invite` handler and route;
- invitation-only `public/assets/anime/common/success-accent.svg`;
- invitation-specific historical migration/QA artifacts and obsolete invite finalization harness.

Shared asset `public/assets/anime/common/acms-shield.svg` is deliberately preserved because it is still used by non-invitation Focus/App anime surfaces.

## Preservation
- Main Supabase login remains.
- Self-registration remains.
- Password recovery remains.
- Access/payment gate remains.
- No browser service-role key is introduced.
- Owner Library runtime: **5,313/5,313 files byte-identical** to parent.
- COMP-GUARD-001 behavior preserved by regression harness.
- AMI-LIB-RUNTIME-001C behavior preserved by regression harness.
- No RLS change.
- No provider-order/model change.
- No Treasury logic change.
- No Owner Library content/index change.

## Database impact
No schema migration and no runtime data migration. The greenfield SQL installer only updates comments that previously instructed invitation-based account creation so documentation matches self-registration.

## Known compatibility consequence
Old invitation links and invitation password-setup routes are intentionally no longer supported. This is an explicit Founder decision, not an accidental regression.

New self-registered accounts created while this candidate is active receive generic Supabase user metadata `full_name = "Pengguna"` because the registration name field has been removed. Existing account metadata is not rewritten.

## QA summary
- New targeted harness: **35/35 PASS**.
- COMP-GUARD-001: **42/42 PASS**.
- AMI-LIB-RUNTIME-001C: **26/26 PASS**.
- AUTH-OPT-003 login resilience: **PASS** on candidate.
- Production JS/MJS syntax: **99/99 PASS**.
- DOM IDs: **746/746 unique; 0 duplicates**.
- HTML local asset refs: **0 missing**.
- CSS local asset refs: **0 missing**.
- Owner Library: **5,313/5,313 byte-identical**.

Historical parent-existing/stale harness assertions are documented in the QA report and are not promoted to PASS.

## Rollback
Restore/deploy the exact parent ZIP with SHA-256 `1e63d7b5c1c1b45999ec72d57537e86f95b6d2488131b64a1d1b1dbd1f8dc3f1`. No database migration rollback is required.

## Deployment
**NOT RUN.** Founder controls deployment. After deployment, live gates must verify Paper-first behavior, registration visual parity/readability, registration/login/auth, normal chat scrolling, absence of invitation flow, password recovery, access gate, and Fifi/Fafa/Dokter Ami regressions.

## Candidate package
`HCMS_COMP_UX_006_AUTH_CLEANUP_002_PAPER_DEFAULT_CLEAN_CHAT_REGISTER_PARITY_INVITATION_REMOVAL_CANDIDATE_2026-08-25.zip`  
Final ZIP SHA-256 is supplied in the sibling `.sha256` file generated after packaging.
