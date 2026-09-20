# ACMS Companion R8 — Character Drag Isolation & Soft Touch

Date: 2026-08-18
Parent: R7 Persistent Orb + Draggable Character
Status: DEPLOY-READY / runtime Founder verification required

## Scope
- Fifi/Fafa character card is an isolated pointer zone; it cannot start whole-phone drag.
- Drag anywhere inside the character card moves only the character artwork.
- Character drag uses requestAnimationFrame + coalesced pointer samples for softer motion.
- Character remains bounded inside its own stage, with slightly wider usable travel.
- Character glow is fully hidden before press; it appears only after pointer/touch down and fades after release.
- No Companion intelligence, Gemini, memory, database, auth, Recovery, RLS, R2, or secret changes.

## Rollback
Redeploy exact R7 package.
