# UX-COMP-003 — Center Control Wake + Hierarchical Return Corrective

**Date:** 2026-08-24  
**Change ID:** UX-COMP-003  
**Founder direction:** direct execution authorized after promoting UX-COMP-002 as the next-update baseline.

## Exact baseline
- Package: `HCMS_UX_COMP_002_PROPORTIONAL_DESKTOP_HIERARCHICAL_MOBILE_CENTER_CONTROL_CANDIDATE_2026-08-24.zip`
- SHA-256: `9c9252a800002eef30ebef8bc717c9ba7d34a15b2c363e6b3427cc75bab07259`
- Founder status: **ACCEPTED AS BASELINE FOR THE NEXT UPDATE**.

## Runtime evidence from Founder
1. The physical/mockup center indicator could not reliably power/wake the Companion screen; the separate mockup power control was still needed.
2. On mobile, pressing the center indicator from inside a Companion app could immediately exit fullscreen instead of returning to Companion Home first.

## Root cause
**Root Cause Confidence: CONFIRMED at source/branch-contract level.**

- Historical CSS disabled pointer interaction for `.companion-home-indicator-button` while the device was `off` or `sleep`, with a later exception limited to one mobile-immersive selector. This made center-control wake behavior dependent on a narrow state/surface combination.
- `goHome()` handled off/sleep/locked recovery and app -> Home hierarchy only inside `MOBILE_QUERY && isCompanionImmersive()`. Outside that exact branch, `requestExitCompanionImmersive()` was evaluated before the generic awake/Home behavior. A runtime surface that missed that exact branch could therefore exit fullscreen directly from an app.

## Minimal implementation
Production changes are limited to:
1. `public/assets/focus-companion-phone.js`
   - Advance runtime marker to `ux-comp-003`.
   - Make off/sleep/locked recovery the first center-control behavior regardless of immersive branch.
   - Make `currentView !== "home" -> showView("home")` occur before any fullscreen-exit request.
   - Preserve mobile Home -> dismiss Companion only while Focus Background stays fullscreen.
   - Preserve desktop/other immersive exit behavior only after Companion Home is already active.
2. `public/assets/focus-companion-phone.css`
   - Keep the mockup center indicator actionable while visible and device state is `off` or `sleep`.
3. `public/index.html`
   - Cache-bust only the two changed Companion phone assets to `ux-comp-003`.

## Forbidden / untouched areas
No change to:
- Supabase / Neon / schema / RLS.
- Auth, invitation, recovery, session.
- Privacy Vault, owner-blind, PIN, Personal Key, encryption.
- Treasury, transaction, finance, reports.
- Fifi/Fafa persona, memory, action router, provider policy.
- Dokter Ami evidence, citation, MedlinePlus, provider routing.
- Cloudflare deployment configuration.

## Expected behavior
### Center indicator on mockup
- Off -> center press powers/unlocks Companion.
- Sleep -> center press wakes/unlocks Companion.
- Locked -> center press unlocks Companion.

### Navigation hierarchy
- Any Companion app -> first center press returns to Companion Home.
- Mobile fullscreen + Companion Home -> next center press dismisses Companion only, while Focus Background remains fullscreen.
- The persistent mobile center launcher can summon Companion again.
- Desktop immersive behavior remains available after reaching Companion Home.

## Rollback
Redeploy/re-extract the exact UX-COMP-002 baseline package with SHA-256 above.

## Deployment
**NOT PERFORMED.** Founder deployment remains a separate explicit action.
