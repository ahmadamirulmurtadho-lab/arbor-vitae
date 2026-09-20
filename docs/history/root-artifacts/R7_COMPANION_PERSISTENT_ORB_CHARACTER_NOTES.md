# R7 Companion Persistent Orb + Draggable Character Layer

Date: 2026-08-18
Status: RAPID DEPLOY CANDIDATE / FOUNDER RUNTIME QA REQUIRED / NOT BASELINE

Founder-approved scope:
- Fifi/Fafa character is a separate full-opacity foreground object inside its own Companion character box.
- Character can be dragged independently but is clamped to the stage bounds.
- Touch/drag produces a premium character glow.
- Companion phone is portalled to a global foreground layer so it remains available outside Focus First.
- Moving to another ACMS tab collapses an active Companion to a theme-aware premium orb instead of terminating the session.
- Tapping the orb restores the same live phone/device state.
- Short power/screen-off collapses to the orb; the conversation/memory session remains owned by Companion modules.
- Orb is draggable, viewport-bounded, theme-aware, and glows/pulses; it intensifies while Companion is busy.

Security exception:
- Privacy Vault/security overlays keep their higher z-index and may cover Companion. This intentionally preserves security-before-convenience.

Files changed from R6:
- public/index.html
- public/assets/focus-companion-phone.js
- public/assets/companion-chat.js

Files added:
- public/assets/companion-premium-presence-r7.css
- public/assets/companion-premium-presence-r7.js

No database, Neon, Supabase, RLS, Recovery/Auth, R2, secret, Worker API, Gemini reasoning, persona, or memory-contract change.

Minimum safety evidence:
- All public/assets JavaScript syntax checks pass.
- No duplicate DOM IDs.
- No missing local index.html assets.
- Runtime/visual behavior remains Founder-led QA after deployment.

Rollback:
Redeploy R6 `ACMS_M4A_COMPANION_R6_CANONICAL_PERSONALITY_GUIDE_DEPLOY_READY_2026-08-18.zip`.
