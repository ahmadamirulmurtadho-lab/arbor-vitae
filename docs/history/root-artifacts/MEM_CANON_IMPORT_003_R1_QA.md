# MEM-CANON-IMPORT-003/R1 — Static / Deterministic QA

Date: 2026-08-20  
Mode: direct corrective + implementation + static/deterministic QA  
Verdict: **STATIC / DETERMINISTIC PASS**  
Browser/runtime QA: **NOT RUN**  
Deployment: **NOT RUN**

## Technical parent and Founder correction

Technical parent:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

MEM-IMPORT-002/R1 had routed external files into the encrypted Fifi Conversation Vault. Founder rejected that target. This corrective first restored the exact pre-MEM-IMPORT Conversation Vault parent, then implemented TXT/MD/JSON/JS-data ingestion through the existing Canonical/User Imported Memory owners.

No deployment, browser runtime, database operation, schema migration, RLS change, network call, or secret/configuration change was performed.

## Rejected-package rollback evidence

| Rejected package file | Rejected state | Restored/final state |
|---|---|---|
| `public/assets/companion-conversation-import-adapters.js` | `f2a379871a164b827649ddc06bab26e6981d84fcf2fab94d9383a0c882e339c7` | ABSENT |
| `public/assets/companion-conversation-transfer.js` | `b62841ba3af93295986a9043dd264f79b710683d9fc206c680057fa657bc0eef` | `415a08fa74c228727fee3c6b978c9f8f1e896658a724b62b8338bcb1e83f4105` |
| `public/assets/companion-chat-store.js` | `d7ff197096eff6cb3a9984f05969d6f54296baf234eb6008a36bb655d435e82b` | `e7e6ff44905fbba062d6b1938f0fac73a4134e59ccaf31a19c335cec073575d6` |
| `public/assets/companion-chat.js` | `2810ff5365deceb55aa14a085f9fbc3c2b01eafa2d786aabf444b6f8f41d4429` | `d6dd508d9519c75eae35991a1555dce7055b16d22334b054d820a924b7b1cf9b` |
| `public/index.html` | `7ebc79b513601daf1a6a1c43b6709787016db6a97d1b31ad5d00c2026b4a0685` | restored first to `d1cf8a829fa5bf9fc3793845c3459b45a932eb1f9ef16a8e2a5129391021a83a`, then changed only for the canonical picker/script/cache integration below |
| `tests/MEM_IMPORT_002_R1_harness.mjs` | `faf4d908e020ccb3256488bed0127c6e63484c598a95d9011fac7e5a5a1df20f` | ABSENT |
| `MEM_IMPORT_002_R1_QA.md` | `78f85b2af3fc27f136cdd6951249ea098b235be6bcb647de98c69e61b2248006` | ABSENT |

The restored Conversation Vault transfer/store/controller hashes are asserted by the new deterministic harness. The Conversation Vault picker remains TXT-only and no new canonical adapter references any Conversation Vault API.

## Exact canonical-memory owner and boundary

- Ingestion/source registry/quota owner: `public/assets/companion-memory-importer.js`.
- Encrypted account-scoped persistence owner: unchanged `public/assets/companion-memory-store.js`.
- Exact/keyword index owner: unchanged `public/assets/companion-memory-index.js`.
- Retrieval/arbitration owner: `public/assets/companion-memory-retriever.js`.
- Actual UI control: `#companionMemoryFile` in `public/index.html`.

The pipeline is:

`TXT/MD/JSON/JS-data File` → side-effect-free canonical adapter → one source + canonical Echo pairs → canonical importer validation/merge → existing AES-GCM account-scoped memory store → existing index → fair source-aware Fifi retrieval.

It is not:

`File` → Conversation Vault → longitudinal conversation history.

Current ACMS runtime truth and action/safety routing still run before canonical-memory retrieval. New User Imported sources and their pairs are Fifi-only. Existing Canonical package records for Fafa remain supported; Fafa cannot consume the new Fifi User Imported sources.

## Formats and normalized schema

- TXT: speaker prefixes, timestamped/WhatsApp-style prefixes, multiline turns, quoted lines, date separators, and ordinary paragraphs.
- Markdown: headings, lists, blockquotes, speaker labels, paragraphs, code/script/HTML as untrusted text only.
- JSON: top-level arrays, `messages`, `conversation`, bounded known nested equivalents, common sender/content/timestamp/thread aliases.
- JS-data: only anchored simple assignments/default export containing strict JSON. Extra statements or non-JSON payloads are rejected.

All four formats produce the existing canonical source-plus-pairs representation. New pair fields include `id`, `persona`, `prompt_text`, `reply_text`, `source_id`, `role_source`, participant labels when present, genuine timestamps when present, thread ID when present, source format, and source order. Missing speakers/timestamps are not fabricated. Unpaired/plain content becomes a deterministic self-Echo canonical note so ordinary corpus text remains usable.

Source provenance labels are:

- `imported-txt`
- `imported-markdown`
- `imported-json`
- `imported-js-data`

Each source retains original filename, SHA-256, original byte count, format, enabled state, message/pair counts, participant labels when present, and private/raw-off-deploy flags. Raw file text and arbitrary object metadata are not persisted.

## Registry, quota, fairness, and dedupe

- User Imported source limit: 5.
- Aggregate original-source byte budget: 5,242,880 bytes (5 MiB).
- All four formats consume the same count and byte quota.
- Existing legacy Founder Canonical package import remains JSON/GZ, up to 32 MiB and 50,000 total pairs.
- Importing a legacy Canonical package preserves already stored User Imported source segments.
- Re-import by stable source SHA/source ID replaces that source segment and does not consume another slot.
- Equal text in distinct source files is not removed merely because the text matches.
- Enable/disable and delete APIs mutate only the selected User Imported source and its pairs through the same canonical store.
- Fair retrieval first creates relevance-eligible pools per active source, chooses uniformly among eligible sources, then chooses a relevant pair inside that source. Source pair count cannot increase file-level selection probability.

## JS safety

The adapter contains and uses none of the following:

- direct code evaluation;
- constructed code execution;
- dynamic module loading;
- script injection or DOM execution;
- network or persistence APIs.

JS-data accepts strict JSON only inside a small recognized wrapper. Embedded Markdown HTML/script and unsupported JS remain inert data or fail validation.

## Files changed and SHA-256

| File | Before | After |
|---|---|---|
| `public/assets/companion-canonical-memory-import-adapters.js` | ABSENT | `585ec009558adbd0f30b0e1af46c4c3c3523188ba8ad83f9ac67e827fa37567a` |
| `public/assets/companion-memory-importer.js` | `28f34803f74cb5612a00c5efabec0288ecd274c450518f645b6982a034ecb295` | `4ba1069918c9e57b1a8d930690ae23c1c515b8e4005134c6fdf0ec32be9695ed` |
| `public/assets/companion-memory-retriever.js` | `3ef9cf8366cdbe581e4e985f0ea739688e3360bcaba1504a71e1e15173faba0a` | `747ca5ae0a94ff2965ea2a091fdcf6d70d4d734ffc623b6904715e821bb7fd5d` |
| `public/index.html` | `d1cf8a829fa5bf9fc3793845c3459b45a932eb1f9ef16a8e2a5129391021a83a` | `346dac117e4fd3245d1017ec3189dd753638f53c44e4839b971526ba00072385` |
| `tests/MEM_CANON_IMPORT_003_R1_harness.mjs` | ABSENT | `85c9c9df06cf93f3e7db12ca1a64094908fa107c77f8513146a9615a351ef902` |
| `MEM_CANON_IMPORT_003_R1_QA.md` | ABSENT | Self-referential artifact; final SHA-256 is reported in the handoff. |

The `index.html` pre-image was reconstructed in memory by reversing exactly the canonical picker/copy changes, one new adapter include, and two required cache changes. It matched `d1cf8a829fa5bf9fc3793845c3459b45a932eb1f9ef16a8e2a5129391021a83a`.

## Deterministic tests and results

| Gate | Result |
|---|---|
| `node tests/MEM_CANON_IMPORT_003_R1_harness.mjs` | **63/63 PASS** |
| `node tests/MEM_FIFI_001_longitudinal_recall_harness.mjs` | **26/26 PASS** |
| `node tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` | **20/20 PASS** |
| `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | **32/32 PASS** |
| `node tests/COMP_MULTI_001_compound_planning_harness.mjs` | **53/53 PASS** |
| `node tests/BUG_COMP_004_followup_harness.mjs` | **7/7 PASS** |
| `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` | **PASS** |
| AM2-C1 reload/identity + Worker harnesses | **PASS** |
| AM2-C2 fast-execution harness | **PASS** |
| System Maintainer AM2 static + Worker harnesses | **PASS** |
| JS/MJS syntax under `public`, `worker`, `tests` | **93/93 PASS** |
| Canonical `index.html` scoped-diff reconstruction | **PASS** |
| No-touch SHA-256 gate | **PASS** |
| Browser/runtime QA | **NOT RUN** |
| Live IndexedDB/AES-GCM import/reload | **NOT RUN** |
| Deployment | **NOT RUN** |

The new harness executes the real adapter/importer/index/retriever owners in isolated deterministic runtimes. It covers all four formats, invalid/zero input, bounded JSON, inert JS, canonical shape/provenance, five-source and 5 MiB quota, sixth-source rejection, stable source replacement, non-destructive same-text handling, source activation/deletion, fair source selection, Fifi/Fafa isolation, current-finance precedence, actual picker ownership, and Conversation Vault isolation.

## No-touch evidence and DB/RLS impact

Verified unchanged SHA-256 includes:

- Conversation transfer/store/controller: `415a08fa...`, `e7e6ff44...`, `d6dd508d...`.
- Canonical memory store/index: `167ebd30...`, `0a5fba9f...`.
- Fifi engine, COMP-MULTI planner/action executor: `c3058f42...`, `e7188330...`, `88047d35...`.
- Capability Registry/Gemini/app: `66f1c547...`, `777740ad...`, `8a8748ef...`.
- Worker/recovery/Auth/Invite: `b1f156a1...`, `3b94b939...`, `db466f43...`, `9cc7a480...`.
- Papan Fokus/personalization/character/anime owners: unchanged.
- `public/config.js`, `wrangler.jsonc`, and `DEPLOY_MANIFEST.json`: unchanged.
- All four database SQL files: unchanged.

Database/schema/RLS impact: **NONE**. The existing device-local, AES-GCM, account-scoped IndexedDB owner remains the sole canonical-memory persistence path.

## Manual Founder runtime QA plan

1. Open Companion Settings → Memori Canonical Fifi & Fafa.
2. Confirm an ordinary WhatsApp-style TXT is visible in the Windows picker.
3. Import it and verify the canonical source count increases while Conversation Vault count does not.
4. Reload ACMS and ask Fifi about one unique imported topic.
5. Confirm Fifi retrieves it, while current finance/runtime truth remains canonical.
6. Repeat with one Markdown file, one supported chat JSON file, and one safe strict-JSON JS-data file.
7. Verify a sixth source and aggregate content above 5 MiB fail truthfully.
8. Verify importing the same source again replaces that source rather than duplicating it.
9. Verify Fafa does not retrieve the Fifi User Imported source.

## Known limitations

- The adapter supports bounded common structures, not arbitrary export schemas or a JavaScript language interpreter.
- JSON is limited to 10,000 records, depth 12, and 50,000 inspected nodes; each normalized item is capped at 65,536 characters.
- Plain/unpaired corpus text becomes a self-Echo note; it has no invented speaker or timestamp.
- The current compact Settings UI exposes import and clear-all. Per-source enable/delete behavior is implemented in the canonical importer API but no new source-management panel was added in this scoped corrective.
- Fair source choice is intentionally nondeterministic at runtime; deterministic QA controls the random source to prove distribution and disabled/irrelevant filtering.
- Live browser picker behavior, IndexedDB encryption/reload, actual large-file memory pressure, and live Fifi retrieval remain runtime-QA work.

## Rollback

Rollback parent is the exact post-CORR-MEM-FIFI technical parent after the rejected MEM-IMPORT-002/R1 rollback.

1. Remove `public/assets/companion-canonical-memory-import-adapters.js`, `tests/MEM_CANON_IMPORT_003_R1_harness.mjs`, and this QA file.
2. Restore only `public/assets/companion-memory-importer.js` to `28f34803f74cb5612a00c5efabec0288ecd274c450518f645b6982a034ecb295`.
3. Restore only `public/assets/companion-memory-retriever.js` to `3ef9cf8366cdbe581e4e985f0ea739688e3360bcaba1504a71e1e15173faba0a`.
4. Restore only `public/index.html` to `d1cf8a829fa5bf9fc3793845c3459b45a932eb1f9ef16a8e2a5129391021a83a`.
5. Preserve the restored Conversation Vault hashes and all WP01/COMP-MULTI/MEM-FIFI/CORR-MEM-FIFI/Auth/System Maintainer owners.
6. No DB rollback is required. Re-run the full deterministic regression set.

## Recommendation

**READY FOR RUNTIME QA.** Do not deploy until Founder runtime QA and QA authority review are complete.
