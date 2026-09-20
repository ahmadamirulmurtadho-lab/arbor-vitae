# MIG-M3C-001 — Teach Fifi + Personal Echo + Persona Core

Date: 2026-08-18
Founder gate: A05
Status: LOCAL IMPLEMENTATION COMPLETE / DETERMINISTIC QA PASS / NOT DEPLOYED / BROWSER RUNTIME NOT TESTED / NOT BASELINE

## Parent
- Immediate parent: M3B — Conversation Memory + TXT Lifecycle
- Parent SHA-256: `048d3860e9f2994f766bce993c100cb8e50e5bcee35437fa4884864f4d28d1ea`
- Locked Generic migration baseline: RC35L-R3M4B
- Locked source SHA-256: `a2e252773b62ee2137b1f8fb91ed04d0fd98eded103a8d140822cf91f2f517b5`
- Generic behavior references: R3M3B Personal Conversation Echo + Teach Fifi and R3M3C Persona Core + Adaptive Human Context.

## Problem
Integrated M3B had the accepted encrypted Fifi Conversation Vault but did not yet activate the accepted Generic personal-learning and Persona Core layers. Unknown casual requests also did not yet follow the R3M3B Teach Fifi triage contract inside the Integrated Generic Fifi engine.

## Implementation
1. Added a Fifi-only API that derives User-Taught and ordinary User→Assistant Personal Conversation Echo pairs from the encrypted M3B Conversation Vault after transient decryption in browser memory.
2. User-Taught responses are stored as encrypted Conversation Vault message metadata `personal_taught`; no new persistent store, server database, localStorage transcript, or backup mirror is introduced.
3. Added Personal Memory retrieval precedence before existing canonical Fifi memory while preserving current ACMS facts/actions and structured command routes as higher priority.
4. Added accepted Read / Write / Casual unknown triage. Casual unknowns can enter Teach Fifi; Read/Write triage returns the next turn to canonical capability/risk gates.
5. Added Fifi Persona Core as a synthetic ACMS persona with sanitized identity, values, life-direction, self-esteem, relationship/commitment/trust/material-value principles.
6. Activated already-ported adaptive life-stage and contextual-emotion APIs so age/emotion is asked only when material to a conversational answer; state is session-only.
7. Preserved existing Integrated Gemini provider/consent and chat-level unhandled-engine fallback plumbing.
8. Preserved Fafa as separate: Fafa cannot read Fifi User-Taught Memory, Personal Conversation Echo, or Persona Core. Existing Fafa canonical memory/provider path remains available only within Fafa.
9. Fafa canonical training remains deferred to final-stage evaluation by Founder.

## Runtime files modified
- `public/assets/companion-chat-personas.js`
- `public/assets/companion-chat-store.js`
- `public/assets/companion-chat.js`
- `public/assets/companion-fifi-generic-engine.js`
- `public/assets/companion-memory-retriever.js`
- `public/index.html` — cache identity references only

## Files explicitly preserved byte-identical from M3B
- `worker/index.js`
- `wrangler.jsonc`
- `public/config.js`
- `public/service-worker.js`
- `public/assets/app.js`
- `public/assets/personalization-hotfix7g.js`
- `public/assets/companion-chat-provider-gemini.js`
- `public/assets/companion-chat-consent.js`
- `public/assets/privacy-vault.js`
- `public/assets/invite-password.js`
- `public/assets/companion-conversation-transfer.js`
- existing Integrated canonical-memory store/import/index modules
- all M3A capability/risk/language/general-conversation/life-stage modules
- Neon schema installer

## Memory precedence / boundary
Fifi behavior is governed by this structural priority:
1. Safety/security and structured ACMS capability/risk gates.
2. Current ACMS facts/actions and active conversation context.
3. User-Taught Memory.
4. Personal Conversation Echo.
5. Existing canonical Fifi memory.
6. Fifi Persona Core.
7. Synthetic General Conversation/Warmth/Life-stage support.
8. Read/Write/Casual teaching triage for remaining unknowns.

Fafa does not consume items 3, 4, 5 when they belong to Fifi, or item 6. Existing canonical Fafa material remains separately scoped to `persona=fafa`.

## Security/privacy impact
- Personal learning remains account-scoped and local to the encrypted Fifi Conversation Vault.
- No plaintext transcript or taught pair is added to localStorage/sessionStorage/server/R2/Neon/Supabase.
- No new long-lived plaintext index is created.
- Personal Echo is derived transiently from decrypted Conversation Vault records.
- Structured current-state queries outrank historical memory so stale echo cannot override current ACMS financial/runtime truth.
- Fafa cannot read the Fifi personal-memory API result.
- No privileged key/secret or backend authorization change was introduced.

## Deterministic QA
- JavaScript syntax: 72/72 PASS.
- M3B Conversation Vault regression: 43/43 PASS.
- M3C Personal Memory harness: 11/11 PASS.
- M3C Persona Core / Teach Fifi / Adaptive Context harness: 20/20 PASS.
- M3A Generic capability regression: 10/10 PASS.
- Fifi/Fafa chat isolation: PASS.
- Fafa provider isolation: PASS.
- Fifi/Fafa canonical-memory boundary: PASS.
- Chat-level Fifi → Gemini fallback plumbing with an intentionally unhandled local-engine stub: PASS.
- Teach Fifi metadata attached to the Fifi user message and encrypted-store path: PASS.
- Duplicate DOM ID: 0.
- Missing local asset references from index: 0.
- Protected infrastructure/privacy/provider/invitation/A1.8/capability files: byte-identical to M3B.

## Not tested
- Real Chrome/Edge/mobile IndexedDB + CryptoKey lifecycle after teaching.
- Real browser reload/restart of User-Taught / Personal Echo behavior.
- Real mobile/desktop Teach Fifi UI interaction and adaptive clarification flow.
- Real TXT download/file-picker roundtrip with M3C metadata.
- Real deployed Gemini provider behavior after M3C.
- Real authenticated Neon/Supabase/R2 runtime effects.
- Cloudflare deployment/cache behavior.

All above remain NOT TESTED and are not claimed PASS.

## Known open defects / out-of-scope
- Integrated invitation defect remains open. Founder direction is to adopt the working Generic invitation implementation in a dedicated corrective; invitation files were not changed in M3C.
- Panduan Fifi remains incomplete/visually problematic until M3D.
- Fafa canonical training remains deferred to final-stage evaluation.

## Rollback
Return to exact M3B package:
`ACMS_RC35NR_A1_8_M3B_CONVERSATION_MEMORY_TXT_LIFECYCLE_NOT_DEPLOYED.zip`
SHA-256 `048d3860e9f2994f766bce993c100cb8e50e5bcee35437fa4884864f4d28d1ea`.

## Next
A06/M3D only after explicit Founder ACC.
