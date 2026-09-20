# MIG-M3B-001 — Conversation Memory + TXT Lifecycle

Date: 2026-08-18
Founder gate: A04
Status: LOCAL IMPLEMENTATION COMPLETE / DETERMINISTIC QA PASS / NOT DEPLOYED / BROWSER RUNTIME NOT TESTED / NOT BASELINE

## Parent
- Immediate parent: M3A — Port Companion Capability Modules
- Parent SHA-256: `3f0ac68c754e193aa620f712f93d7b5fd3dbe5d19a77d6a14960a9f6089c92e0`
- Locked Generic migration baseline: RC35L-R3M4B
- Locked source SHA-256: `a2e252773b62ee2137b1f8fb91ed04d0fd98eded103a8d140822cf91f2f517b5`
- R3M3A A3 reference/provenance used for lifecycle contract: `ACMS_RC35L_R3M3A_A3_TXT_PLAINTEXT_EXPORT_IMPORT_WIP_NOT_TESTED_NOT_DEPLOYABLE.zip`

## Problem
Integrated M3A still kept Companion transcript in session memory only. It did not yet have the accepted Generic encrypted Conversation Vault, account-scoped restore lifecycle, or TXT portability contract.

## Implementation
1. Reconciled the Generic R3M3A Conversation Vault into Integrated `companion-chat-store.js` instead of bulk-copying the Generic chat runtime.
2. Preserved Integrated dual-persona store API and Gemini provider-history API.
3. Applied persistent encrypted Conversation Vault only to **Fifi** in M3B.
4. Preserved **Fafa as session-only**, preventing Fafa from writing/reading Fifi Conversation Vault.
5. Added Companion Settings controls for Fifi Conversation Memory ON/OFF, statistics, New Conversation, TXT Export, Merge Import, Replace Import, and permanent local delete.
6. Added `companion-conversation-transfer.js` for plaintext TXT serialization/parsing/download/import orchestration.
7. Integrated Fifi restore on session/open lifecycle while clearing plaintext/runtime provider state on session changes.
8. Kept canonical/imported persona memory lifecycle separate from Conversation Vault lifecycle.

## Runtime files modified
- `public/assets/companion-chat-store.js`
- `public/assets/companion-chat.js`
- `public/index.html`
- NEW `public/assets/companion-conversation-transfer.js`

## Documentation/release files modified
- `CURRENT_RELEASE.md`
- `DEPLOY_MANIFEST.json`
- `docs/ACMS_STATE.md`
- NEW `docs/MIG_M3B_CONVERSATION_MEMORY_TXT_LIFECYCLE_2026-08-18.md`

## Security/privacy contract
- Persistent Fifi transcript: encrypted IndexedDB only.
- AES-GCM 256-bit account/device key is non-extractable.
- No transcript in localStorage/sessionStorage.
- localStorage is used only for account-scoped enable preference and active-thread pointer.
- No Supabase/Neon/server transcript copy.
- No secondary local backup/mirror/snapshot.
- TXT export is plaintext by Founder decision and explicitly warns the user.
- TXT import is transient in browser RAM; valid data is encrypted directly into IndexedDB.
- Invalid Replace input is rejected before destructive replacement.
- Cross-account TXT import is rejected by owner ID.
- Fafa is session-only and does not access the Fifi Conversation Vault.

## Deterministic QA
Actual M3B Conversation Store code was executed under Node WebCrypto with an in-memory IndexedDB contract shim.

Result: **43/43 PASS**.

Covered:
- Fafa does not create Fifi Conversation Vault.
- Fifi persistence and 48-message active-window contract.
- ciphertext/no plaintext persistent record.
- non-extractable CryptoKey.
- same-account restore.
- cross-account isolation.
- runtime clear/log-out style lifecycle retains ciphertext.
- new conversation retains old vault history.
- memory OFF does not delete old history and stops new persistence.
- TXT plaintext serialize/parse.
- direct export payload decrypt path.
- Merge duplicate handling and novel import.
- cross-account import rejection.
- invalid Replace preserves old history.
- valid Replace semantics.
- Demo remains session-only.
- delete-all Fifi memory removes Fifi key/history but not Fafa runtime.

M3A regressions also PASS for capability engine, Fifi local path, Fafa provider path, Gemini fallback, and Fifi/Fafa canonical-memory boundary.

## Not tested
- Real browser IndexedDB implementation.
- Browser restart/reload lifecycle on Chrome/Edge/mobile.
- Real TXT download, file picker, Merge/Replace UX.
- Mobile/desktop settings layout.
- Cloudflare deployment/runtime.

These remain NOT TESTED and are not claimed PASS.

## Rollback
Return to exact M3A package:
`ACMS_RC35NR_A1_8_M3A_PORT_COMPANION_CAPABILITY_MODULES_NOT_DEPLOYED.zip`
SHA-256 `3f0ac68c754e193aa620f712f93d7b5fd3dbe5d19a77d6a14960a9f6089c92e0`.

## Next
A05/M3C only after explicit Founder ACC.
