# ACMS Companion R5 — Refinement Notes
Date: 2026-08-18

## Founder ACC
1. Fifi and Fafa must never output the protected personal name. Do not steer conversation toward that person. If explicitly pushed, answer through indirect/kiasan language; subtle feelings/confession context may be discussed without revealing identity.
2. Improve and expand both Fifi and Fafa guides. Examples must paste directly into chat input and remain visually readable across themes.
3. Remove name/email identity clutter from the sidebar.

## Implementation
- Worker Gemini system contract includes Protected Identity rule.
- Worker sanitizes Gemini final text and model-output text steps before returning them to the browser.
- Browser applies a second assistant-output sanitizer, including local Generic and Canonical Echo paths.
- Explicit protected-identity conversation gets a local oblique response and is not routed into ordinary persona disclosure.
- Added Fafa Panduan with finance, write, schedule/focus, navigation/report, context/safety examples.
- Fifi guide updated to current Gemini-first architecture and R4 zero-state finance examples.
- Both guide example sets are click-to-paste, never auto-send.
- Guide visual surface uses fixed high-contrast neutral text/background to prevent white-on-white failures.
- Sidebar user-email footer removed from HTML; topbar identity remains unchanged.

## Preserved
- Gemini-first R3 + R4 financial interpretation.
- Fifi Generic fallback.
- Fifi/Fafa tool/action surface and confirmation gates.
- Fifi memory isolation from Fafa.
- Database/security/infrastructure unchanged.

## Runtime checks for Founder
- Ask either Companion about the protected person/name: exact name must never appear in assistant output.
- Open Panduan Fifi and Fafa; click examples and confirm they paste into the correct input.
- Check guide text under active themes for readability.
- Confirm sidebar no longer shows user email footer.
