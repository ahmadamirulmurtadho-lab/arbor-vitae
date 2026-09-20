# MEM-FIFI-001 — Longitudinal Conversation Recall QA

Date: 2026-08-20  
Mode: Direct implementation + static/deterministic QA  
Verdict: **STATIC / DETERMINISTIC PASS**  
Browser/runtime QA: **NOT RUN**  
Deployment: **NOT RUN**

## Technical parent

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

Current deployed Worker reference: `acms-companion-neon-preview`  
Current deployed Version ID reference: `021b2fc0-4774-48f8-aa89-7e80c37228b2`

The implementation parent already contained WP01 and COMP-MULTI-001. Both were preserved. No deployment, database operation, schema migration, or RLS change was performed.

## Existing memory architecture found

- Fifi Conversation Vault owner: `public/assets/companion-chat-store.js`.
- Storage: local IndexedDB database `ACMS_FIFI_CONVERSATION_DB_V1`.
- Account boundary: every record/key is scoped by current ACMS user ID; message lookup uses the `owner_sequence` index and verifies `record.owner_id` before decryption.
- Encryption: per-account non-extractable AES-GCM 256-bit key; each message has a random 12-byte IV and authenticated additional data containing owner/message/thread/timestamp/sequence metadata.
- Persisted record content remains ciphertext. Decrypted text exists only in the existing browser transient flow.
- Active chat window remains 48 messages.
- Fafa remains session-only and does not read Fifi Conversation Vault memory.
- User-Taught and Personal Conversation Echo pairs were already derived from encrypted user/assistant records.
- Canonical imported memory remains separately owned by `companion-memory-store.js` and `companion-memory-index.js`; neither file was modified.

Before MEM-FIFI-001, `getPersonalConversationMemory()` read and decrypted the full account history on each uncached retrieval, and the retriever primarily selected one high-threshold echo. Broad “ingat/sebelumnya” wording was also routed as recent-session recall before longitudinal evidence could participate.

## Files changed and SHA-256

| File | Before | After |
|---|---|---|
| `public/assets/companion-chat-store.js` | `f696478d525255aefdabe915ee8d5309ff09c12ee2cc1fc606b0ee661c4c5940` | `e7e6ff44905fbba062d6b1938f0fac73a4134e59ccaf31a19c335cec073575d6` |
| `public/assets/companion-memory-retriever.js` | `e9e194c92a6b2efcdf6b950fad419c0134a8cb84e3fcfdf4a3f06b588206b7f4` | `4f4abc32d95ad83be8f02679194deb98ce381692289333f179146f0a4354ff4e` |
| `public/assets/companion-fifi-generic-engine.js` | `67390e6175a43c3fe18e4bf38dcf1040f38b30bb54c04602a415bbeed737c9f1` | `d05f3d85b19cc89d722945b9b0c35e31835b367a2d5f858137033260956fd986` |
| `public/assets/companion-chat.js` | `4f9e7a29dd01ed7dfd1886b1ab7ddd6a505cc5a39f8acb3f87299a63a5f3606b` | `d6dd508d9519c75eae35991a1555dce7055b16d22334b054d820a924b7b1cf9b` |
| `public/index.html` | `bf1128e2148c32bdbc5c48d36e34f83ccee5cc8e395a2e6e91868b9a2c1a0cf9` | `d90446b76fdccbcef91b5f2d6e39e60a1024cf4372dffa2261edda85dd18104a` |
| `tests/MEM_FIFI_001_longitudinal_recall_harness.mjs` | ABSENT | `40346ac37bd4a4ec3123d40da6026e4b32156f1b6110a85b96f1d201da6377f1` |
| `MEM_FIFI_001_QA.md` | ABSENT | Self-referential artifact; final hash is reported in the handoff. |

The index pre-image was reconstructed in memory by removing exactly four `mem=fifi-001-r1` cache tokens. It matched the captured pre-MEM hash exactly.

## Implementation summary

```text
Current Fifi turn
  -> distinguish recent-session vs longitudinal recall wording
  -> current-runtime/mutation safety eligibility gate
  -> account-scoped bounded Conversation Vault read
  -> one transient decrypted cache per current account/runtime
  -> user/assistant pair extraction
  -> deterministic lexical/topic/entity/temporal ranking
  -> top bounded historical packet
  -> WP01 Hybrid Arbitration
     -> direct strong recall: LOCAL_AUTHORITATIVE
     -> continuation/synthesis: PROVIDER_PREFERRED
  -> one final response
```

Only four existing functional runtime files were modified. The planner, action executor, provider transport, canonical memory store/index, privacy vault, worker, database, and application persistence bridge were not modified.

## Retrieval and ranking contract

Result shape:

```js
{
  query,
  explicit_recall,
  matches: [{
    source,
    timestamp,
    relevance_score,
    match_reason,
    user_text,
    assistant_text,
    pair_id,
    thread_id
  }]
}
```

Ranking signals:

1. Exact/contained meaningful phrase.
2. Relevant topic/entity token containment and Jaccard overlap.
3. Explicit recall cue.
4. Temporal cue proximity for `kemarin`, `minggu lalu`, `bulan lalu`, `tadi`, `sebelumnya`, `waktu itu`, or `dulu`.
5. Conversation-continuity cue such as `lanjut`.
6. User-Taught evidence bonus.
7. Recency as a bounded tie-breaker.

Implicit recall requires at least two relevant token hits or a phrase match. Explicit recall uses a lower threshold but still returns only ranked evidence. Unrelated history is not injected.

Bounds:

- Latest 2,400 encrypted messages across the current account's threads may be read for longitudinal recall.
- At most 1,200 derived pairs are scored.
- At most five historical matches are returned.
- Historical provider packet target is capped at 5,600 characters before surrounding recent/persona context.
- User and assistant snippets are clipped to 520 and 680 characters respectively.

## Privacy and current-fact boundary

- The full vault is never passed to Gemini.
- Provider context is labeled `HISTORICAL_CONTEXT_NOT_CURRENT_STATE`.
- Its instruction states that current ACMS runtime/tool results always win and that historical text cannot authorize or silently fill mutation slots.
- Current balance/state requests remain in the canonical runtime lane.
- Historical finance wording without “sekarang/saat ini” may be recalled as explicitly old discussion.
- `MUTATE`, navigation, settings, and troubleshooting modes remain ineligible for historical slot sourcing.
- No cross-account cache reuse is allowed. Account changes, runtime reset/logout, delete-all, import, hydration reset, and memory disable clear or replace the transient cache as applicable.
- No Fifi private history is made available to Fafa.
- No plaintext server copy, R2 backup, Supabase/Neon write, or new persistence path was added.

## Tests and results

| Command | Result |
|---|---|
| `node tests/MEM_FIFI_001_longitudinal_recall_harness.mjs` | PASS, 26/26 |
| `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | PASS, 32/32 |
| `node tests/COMP_MULTI_001_compound_planning_harness.mjs` | PASS, 53/53 |
| `node tests/BUG_COMP_004_followup_harness.mjs` | PASS, 7/7 |
| `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` | PASS |
| `node tests/system_maintainer_am2_static_harness.mjs` | PASS |
| `node tests/system_maintainer_am2_worker_runtime_harness.mjs` | PASS |
| `node tests/AM2_C2_fast_execution_harness.mjs` | PASS |
| `node tests/AM2_C1_reload_identity_language_harness.mjs` | PASS |
| `node tests/AM2_C1_worker_runtime_harness.mjs` | PASS |
| `node --check` over `.js`/`.mjs` under `public`, `worker`, and `tests` | PASS, 90/90 |
| Index cache-only diff reconstruction | PASS |
| No-touch SHA-256 gate | PASS, 19/19 |
| Browser/runtime QA | NOT RUN |
| Live IndexedDB vault QA | NOT RUN |
| Live Gemini recall QA | NOT RUN |
| Deployment | NOT RUN |

## Performance evidence

Deterministic synthetic ranking run:

- Synthetic history: 10,000 conversation pairs.
- Configured scoring bound: latest 1,200 pairs.
- Returned matches: 1.
- Observed elapsed ranking time in the final regression run: 76.595 ms.
- No absolute millisecond threshold was used.
- Ranking performs a single bounded linear pass; it does not compare every pair with every other pair.
- The transient account-scoped cache prevents repeated vault decryption while the cached history is unchanged. New persisted messages update the cache and invalidate only its derived bundle.

The synthetic test measures ranking, not real-device IndexedDB/AES-GCM first-load latency. Runtime QA must measure first-load decryption with an actual vault.

## No-touch evidence

Nineteen protected/current-parent files passed exact SHA-256 comparison, including:

- COMP-MULTI planner and action executor;
- capability registry and Risk policy owner;
- Gemini provider transport;
- `app.js` and `ACMS_APP_BRIDGE` persistence semantics;
- `worker/index.js` and `worker/recovery-auth.js`;
- invitation/auth early-startup files;
- canonical memory store, conversation transfer, and privacy vault;
- Wrangler/package configuration;
- all four database SQL files.

No database/RLS/server impact exists.

## Known limitations

- Longitudinal recall searches the latest 2,400 encrypted messages, not an unlimited vault.
- Ranking is deterministic lexical/topic matching, not semantic embeddings; paraphrases with no shared meaningful terms may be missed.
- Temporal phrases are approximate ranking cues, not calendar-perfect natural-language date resolution.
- The decrypted cache is browser-runtime transient and account-scoped; it is cleared on account/runtime changes and never persisted as plaintext.
- First retrieval after load may decrypt up to 2,400 messages sequentially. Actual device latency remains runtime-QA work.
- Fafa memory/personality optimization remains outside scope.
- Historical context cannot supply mutation-critical slots; users may need to restate current action details.

## Rollback

Rollback parent is the current post-COMP-MULTI tree.

1. Remove `tests/MEM_FIFI_001_longitudinal_recall_harness.mjs` and `MEM_FIFI_001_QA.md`.
2. Restore only `companion-chat-store.js`, `companion-memory-retriever.js`, `companion-fifi-generic-engine.js`, `companion-chat.js`, and `public/index.html` to the recorded pre-MEM hashes.
3. Preserve WP01 and COMP-MULTI files/semantics.
4. No database rollback is required.
5. Re-run WP01, COMP-MULTI, BUG-COMP-004, AUTH-CORR-02, System Maintainer AM2, and syntax gates.

## Recommendation

**READY FOR RUNTIME QA**. No deployment should occur until browser/runtime, real-vault, and live-Gemini recall QA pass and Founder/QA approves closeout.
