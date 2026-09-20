# CHANGE — ARBOR VITAE VISUAL CONTINUITY 006

Date: 2026-09-17  
Candidate: `ARBOR-VITAE-BETA-VISUAL-CONTINUITY-006-20260917`  
Direct parent: `ARBOR-VITAE-BETA-RUNTIME-CORRECTIVE-005-20260917`  
Parent SHA-256: `261807ae0b8ec4f6439bd53f3b1337f6b8bd1b130be177f5758bf87d7845a3a7`

## Founder runtime evidence
Runtime Corrective 005 passed the previously reported functional checks. Two visual defects remained on the post-login launcher:
1. the Senja/Anime background was still covered by a color/tint layer;
2. the Anime package visible on login was not reliably preserved after login because asynchronous account appearance restoration could overwrite launcher datasets.

## Changes
- `public/assets/arbor-vitae-launcher.css`
  - launcher/Learning surfaces now use the direct built-in Anime image with `!important`, no gradient tint;
  - launcher service surface is raised above legacy body pseudo overlays;
  - both `::before` and `::after` overlays are explicitly neutralized.
- `public/assets/app.js`
  - explicit auth appearance is marked as source `auth`;
  - asynchronous account appearance events cannot replace that captured launcher appearance during the same login flow;
  - restored/trusted sessions may still derive launcher appearance from the resolved account appearance;
  - launcher appearance source is reset on true logout/trusted-session live exit.
- `public/index.html`
  - candidate ID and launcher CSS cache revision advanced to 006.

## Database / Auth / Security impact
None. No schema, RLS, token, entitlement, payment, Privacy Vault, owner-blind, secret, or Worker route change.

## Risk
Low-medium visual/state risk. The patch changes only launcher appearance ownership/cascade. ACMS internal theme behavior remains untouched after entering ACMS.

## Rollback
Restore Runtime Corrective 005 artifact with SHA-256 above.
