# COMP-UX-006A — Paper Default Enforcement + Auth Surface Neon Lock + Activation Visual Cleanup

Date: 2026-08-25  
Product: HCMS / ACMS v1.6.0-alpha5 family  
Lifecycle: **CANDIDATE — local static/targeted QA PASS; live browser/auth regression required; NOT DEPLOYED.**

## Technical parent
Parent candidate: `HCMS_COMP_UX_006_AUTH_CLEANUP_002_PAPER_DEFAULT_CLEAN_CHAT_REGISTER_PARITY_INVITATION_REMOVAL_CANDIDATE_2026-08-25.zip`  
Parent SHA-256: `bb441ff5ccc0536bb3fe455f9680fab44041e1c5932cf8e34e5725e3c87d1b65`

Founder previously supplied Worker Version ID `fa9a3366-662a-424c-b6af-9c63b43bb4cc` as the baseline marker before COMP-UX-006. The screenshots that triggered this corrective are treated as live visual evidence, but the exact deployed Worker Version ID for the screenshot build was not supplied; no ID is inferred.

## Live visual evidence that triggered 006A
Founder screenshots verified four corrective needs:
1. Companion entry/home remained visually dark/theme-driven despite Paper being the stored/default mode.
2. Daftar structure was accepted, but the card/input surface must remain fixed default Neon even when Anime changes the background.
3. Login must use the same size/position/style contract as Daftar; only the background may change with Anime.
4. Activation must not use colored blur/veil treatment; its card and form controls must remain fixed default Neon regardless of Anime/background.

## Implemented corrective
### Paper entry enforcement
- Paper variables now explicitly own `.focus-companion-screen`, `.companion-lock-screen`, and `.companion-home-screen`.
- Home text/muted labels are bound to Paper reading colors.
- The screen glass overlay is reduced to a minimal neutral reflection.
- Existing first-run/reset Paper logic remains untouched.

### Auth background-only Anime contract
- Anime/appearance can still select the Login/Daftar backdrop image.
- Login and Daftar card surfaces are locked to the same white/Neon auth system.
- Form fields remain white with fixed Neon focus treatment and do not inherit Masculina/Feminina tint.
- Login's separate Anime character/stage beside the form is hidden, making Anime a backdrop-only treatment as requested.
- Login and Daftar use the same centered 392px width family and matching min-height/padding/radius treatment.
- Existing Anime Experience selector remains functional; it changes the background identity, not the form card.

### Activation cleanup
- Activation view gets a direct background image with no colored gradient veil or backdrop blur from 006A.
- Activation card is locked to the fixed white/Neon auth surface.
- Payment proof inputs/selects/textarea remain white with fixed Neon focus treatment.
- Payment/access behavior, QR, proof submission, retention, and review logic are not changed.

## Files changed from technical parent
Production:
- `public/index.html` — registers the corrective stylesheet only.
- `public/assets/comp-ux-006a-corrective.css` — new isolated presentation corrective.

QA/documentation:
- `tests/COMP_UX_006A_harness.mjs`
- `CURRENT_RELEASE.md`
- `DEPLOY_MANIFEST.json`
- `docs/ACMS_STATE.md`
- `docs/COMP_UX_006A_RELEASE_2026-08-25.md`
- `docs/COMP_UX_006A_QA_2026-08-25.md`
- `docs/COMP_UX_006A_PATCH_MANIFEST.json`

No existing production JavaScript was modified by 006A.

## Preservation
- COMP-GUARD-001 logic unchanged.
- AMI-LIB-RUNTIME-001C logic unchanged.
- Dokter Ami Owner Library: **5,313/5,313 byte-identical** to parent.
- Invitation Auth remains removed as decided in AUTH-CLEANUP-002.
- Login, self-registration, password recovery, activation/payment gate remain.
- No DB/RLS/provider/Treasury/payment behavior mutation.

## QA summary
- COMP-UX-006A targeted harness: **21/21 PASS**.
- COMP-UX-006 + AUTH-CLEANUP-002 regression: **35/35 PASS**.
- COMP-GUARD-001 regression: **42/42 PASS**.
- AMI-LIB-RUNTIME-001C regression: **26/26 PASS**.
- Production JS/MJS syntax: **99/99 PASS**.
- Owner Library: **5,313/5,313 byte-identical**.
- HTML local asset refs: **0 missing**.
- CSS local URL refs: **0 missing**.

## Required live acceptance
1. Companion home/entry visibly uses Paper surface on fresh/default state.
2. Fifi/Fafa/Dokter Ami remain Paper on first/default entry.
3. Login and Daftar cards have the same centered size/position/style family.
4. Changing Anime changes only Login/Daftar background; card/fields remain fixed Neon.
5. Activation background changes with selected identity where applicable but has no colored blur/veil; card/fields remain fixed Neon.
6. Registration, login, recovery, activation/payment proof, and access refresh work normally.
7. Clean chat scrolling from COMP-UX-006 remains functional.
8. Fifi/Fafa guard and Dokter Ami `/CnD` smoke tests remain correct.

## Rollback
Restore the exact parent ZIP SHA-256 `bb441ff5ccc0536bb3fe455f9680fab44041e1c5932cf8e34e5725e3c87d1b65`. 006A is CSS/link-only at production level, so no database rollback is required.

## Deployment
**NOT RUN.** Founder controls deployment.
