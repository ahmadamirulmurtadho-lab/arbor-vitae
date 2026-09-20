# COMP-UX-004 — Release Record

**Date:** 2026-08-25  
**Change ID:** COMP-UX-004  
**Title:** Companion Readability, Theme Modes & Full Chat Simplification  
**Parent baseline:** `HCMS_AMI_CMD_001_STRUCTURED_MEDICAL_LEARNING_COMMANDS_CANDIDATE_2026-08-25.zip`  
**Parent SHA-256:** `8dbd54667cfbc05f34d9b75bb0d1adc8b9b040870f6a9f026da799eb14d01204`  
**Founder ACC:** Explicit `ACC COMP-UX-004` and instruction to continue above AMI-CMD-001.

## Problem / Evidence
Founder live screenshot of Klinik Dokter Ami showed that Companion remained difficult to read: low/soft contrast, very small secondary text, decorative surfaces competing with long-form medical text, and a full-chat presentation that did not yet feel like a simple reading/writing workspace.

## Implementation
1. Added `companion-readable-modes.css` as a final Companion presentation layer.
2. Added dedicated higher-contrast Companion Classic palettes for conventional Neon, Senja, Feminina and Anime Feminina/Masculina surfaces.
3. Added Paper Mode with a neutral paper-like background/surface/text system plus theme-specific accent colors.
4. Added `companion-appearance-mode.js` as the single local owner for appearance state and persistence.
5. Added Companion Settings UI for Classic/Paper selection.
6. Added deterministic client-side appearance commands to Fifi/Fafa/Dokter Ami. These commands do not call external AI or mutate financial/user data.
7. Immersive/full-chat Fifi/Fafa/Dokter Ami now automatically uses a reading-first layout: character stage hidden, simpler message treatment, wider readable measure, larger type, 50px composer, and 16px mobile input.
8. Removed blur-heavy guide presentation in the new readability layer.
9. Existing AMI-CMD-001 command behavior and source routing remain intact.

## Files Modified
Production:
- `public/index.html`
- `public/assets/companion-chat.js`
- `public/assets/companion-ami-chat.js`

Production added:
- `public/assets/companion-appearance-mode.js`
- `public/assets/companion-readable-modes.css`

Tests added:
- `tests/COMP_UX_004_harness.mjs`
- `tests/COMP_UX_004_runtime_harness.mjs`

Documentation:
- `CURRENT_RELEASE.md`
- `docs/ACMS_STATE.md`
- `docs/COMP_UX_004_RELEASE_2026-08-25.md`
- `docs/COMP_UX_004_QA_2026-08-25.md`
- `docs/COMP_UX_004_PATCH_MANIFEST.json`

## Forbidden / Unchanged Areas
No intentional change to Worker business logic, Neon/Supabase database/schema/RLS, Auth, Privacy Vault, owner-blind, payment/subscription/retention, System Maintainer, Provider Router policy, Owner Library, Treasury/transactions, or Fifi/Fafa/Ami provider prompts except deterministic local appearance-command interception in the two chat clients.

## Data / Privacy Impact
- One local preference key: `acms_companion_appearance_mode_v1`.
- No new server storage.
- No user message is sent to a provider when it is recognized as a display-mode command.
- Reset Companion restores display mode to Classic.

## Rollback
Restore the exact AMI-CMD-001 parent ZIP. The local appearance preference can remain harmlessly in localStorage; the parent build ignores the unknown key. If desired it may be removed manually. No database rollback or data migration is required.

## Deployment
Not performed. Founder retains deployment authority.
