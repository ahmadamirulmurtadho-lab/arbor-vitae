# MIG-M3A-001 — PORT COMPANION CAPABILITY MODULES

**Date:** 2026-08-18  
**Founder gate:** A03 — APPROVED  
**Parent:** M2 Core Runtime/API Bridge Parity  
**Migration source:** RC35L-R3M4B locked Generic baseline  
**Target:** Integrated Gemini architecture

## Problem
Integrated A1.8/M2 retained Gemini/Fafa and modern infrastructure but lacked the newer Generic Companion capability family. Copying the entire Generic chat stack would have overwritten Integrated provider/persona behavior and prematurely mixed M3B/M3C memory work.

## Root cause confidence
**CONFIRMED.** Static inventory showed the capability modules absent from Integrated while M2 had already exposed the necessary canonical bridge contracts.

## Implementation
- Ported 14 Generic capability modules byte-for-byte from locked Generic baseline.
- Extended `companion-chat-context.js` with Generic session-only conversational reference APIs while preserving existing runtime read APIs.
- Expanded `companion-chat-actions.js` to the Generic 69-capability/62-tool registry executor, preserving `fafa` as a valid Integrated Companion app and preserving Integrated runtime persona/consent metadata.
- Added `companion-fifi-generic-engine.js` as a Fifi-only deterministic capability adapter. M3B/M3C memory/persona blocks are deliberately excluded.
- Updated Integrated `companion-chat.js` so Fifi runs Generic local capability intelligence first and may fall back to Gemini only when needed and consented. Fafa never calls the Fifi Generic engine and keeps its Gemini provider path.
- Fifi local capability operation does not require Gemini consent. Gemini remains explicit opt-in and optional for Fifi.

## Runtime files modified
- `public/index.html`
- `public/assets/companion-chat-context.js`
- `public/assets/companion-chat-actions.js`
- `public/assets/companion-chat.js`
- New M3A capability files under `public/assets/` including `companion-fifi-generic-engine.js`.

## Protected areas preserved
- `public/assets/app.js` M2 bridge owner unchanged.
- `public/assets/companion-chat-provider-gemini.js` unchanged.
- `public/assets/companion-chat-personas.js` unchanged.
- `worker/index.js`, `wrangler.jsonc`, `public/config.js`, `public/assets/privacy-vault.js`, invitation source, R2/session corrective sources unchanged.
- No database/Auth/RLS/R2/data mutation.

## Tests
- JS syntax for changed/new modules: PASS.
- Capability registry integrity: 69 capabilities / 62 tools / PASS.
- Deterministic capability harness: 10/10 PASS, including greeting, finance read, preview-before-write, confirmed transaction write, confirmed category write, capability introspection.
- Fifi local-without-consent chat isolation harness: PASS.
- Fafa provider isolation harness: PASS; Generic engine calls = 0 for Fafa.
- Fifi unhandled → consented Gemini fallback harness: PASS.
- Full package static/syntax/manifest/ZIP parity gates are recorded in the M3A QA report.

## Security impact
Positive/controlled: local Fifi can act without external provider; all mutations still pass centralized capability policy and canonical owners. No secret exposure or direct database persistence path added.

## Known limitations
Real browser, deployed Worker, real authenticated Neon write, and mobile/desktop runtime are NOT TESTED.

## Rollback
Return to exact M2 package SHA-256 `f8800857e75186ea3c0078abe01595305fac5741397165ba1374f6dae4084ca7`.

## Status
LOCAL IMPLEMENTATION COMPLETE / NOT DEPLOYED / RUNTIME NOT TESTED / NOT BASELINE.
