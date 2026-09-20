# COMP-MULTI-001 — Static / Deterministic QA

Date: 2026-08-20  
Phase: Phase 1 — implementation + static/deterministic QA  
Verdict: **STATIC / DETERMINISTIC PASS (current canonical gates)**  
Browser runtime QA: **NOT RUN**  
Deployment: **NOT RUN**

## Technical parent

Working directory:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

This is the current post-WP01 tree. WP01 Hybrid Confidence Arbitration was preserved. The recorded deployed Worker remains `acms-companion-neon-preview`, Version ID `2bce727f-3203-4251-b228-f22313329be7`. No deployment was performed in this phase. The original pre-WP01 ZIP SHA-256 remains reference-only: `457b4c6d0025989eb792f624f0e1981bfb0bea5df747ddd970b04d53e8550684`.

## Locked Founder policies

- MULTI-POL-01: an existing Treasury is reused. A compound opening-balance phrase does not overwrite that Treasury. Only an explicit set/change request may use the canonical opening-balance action.
- MULTI-POL-02: if new Treasury creation succeeds but opening-balance application fails, the transaction is BLOCKED, overall status is PARTIAL, and the deterministic response reports the exact partial state.
- MULTI-POL-03: accidental semantic retry suppression lasts 120 seconds in the current account/runtime session. Stable successful mutation steps are reused; safe failed steps may retry; identical actions after the window may execute. Explicit repeat language bypasses suppression.
- Risk-C complete reversible mutation remains `execute_if_complete`.
- Risk-D destructive/finalize/reopen remains `strong_confirm`.
- Gemini may propose actions/slots but cannot mutate directly. Canonical values are revalidated against current runtime data.

## Files changed and SHA-256

| File | Before | After |
|---|---|---|
| `public/assets/companion-compound-planner.js` | ABSENT | `e71883301862d301d7e97a9055249a8f769e64c7798c3e4abd7d015fdf984fde` |
| `public/assets/companion-chat-actions.js` | `668b2d8be1eadab55a6d64db83ee48220d89a360478ff6608b588d95b60a90b4` | `88047d358bbd76ecfd1f27863e59cf1163ce591ca2dc946480afa79296165f1c` |
| `public/assets/companion-fifi-generic-engine.js` | `044eda72e310d630d1dde48d7227c02950ea2fa231944eb37860e9ce71f3823e` | `67390e6175a43c3fe18e4bf38dcf1040f38b30bb54c04602a415bbeed737c9f1` |
| `public/assets/companion-chat.js` | `f5399c01c38024e33f0d3af7d48e16a4d42851dad819899bda91aeb613624521` | `4f9e7a29dd01ed7dfd1886b1ab7ddd6a505cc5a39f8acb3f87299a63a5f3606b` |
| `public/index.html` | `3a9623285f8f178e46ad2aa7f7cca6d96b205987aa3de5717d26bfb9813fd25c` | `bf1128e2148c32bdbc5c48d36e34f83ccee5cc8e395a2e6e91868b9a2c1a0cf9` |
| `tests/COMP_MULTI_001_compound_planning_harness.mjs` | ABSENT | `f72eb1badc83e9036f103a26f8c88800e242dc40962b0f2b4bcc5333e7849f61` |
| `COMP_MULTI_001_QA.md` | ABSENT | Self-referential artifact; final computed hash is reported in the implementation handoff. |

The `public/index.html` pre-image was reconstructed in memory by removing only the new planner script line and the three COMP-MULTI cache suffixes. Its SHA-256 exactly matched `3a962328...`, proving the index change is limited to the four allowed edits.

## Architecture

```text
User message
  -> ACMSCompanionCompoundPlanner.plan() (pure)
  -> ActionPlan + confidence/clarification
  -> ACMSCompanionActions.executeActionPlan()
  -> ACMSCompanionActions.executeTool()
  -> CapabilityRegistry policy
  -> executeCanonical()
  -> ACMS_APP_BRIDGE
  -> existing persistence path
  -> per-step receipts + deterministic overall status
  -> one truthful final response
```

Fifi consumes a validated compound plan before its legacy single-transaction writer. `assessArbitration()` and WP01 lane semantics were not changed. Fafa/Gemini mutation batches are normalized into the same action-plan executor; compound turns remain open for provider continuation while single-action terminal behavior remains intact. Provider transport was not changed.

## ActionPlan contract

```js
{
  version,
  is_compound,
  plan_id,
  semantic_key,
  source_text,
  created_at,
  explicit_repeat,
  status,             // ready | needs_clarification
  clarification,
  reason,
  context,
  steps: [{
    step_id,
    action,
    slots,
    confidence,       // EXPLICIT | HIGH_CONFIDENCE | AMBIGUOUS evidence
    depends_on,
    condition,
    status,
    result_reference,
    error
  }]
}
```

Execution returns `plan_id`, `action_session_id`, `semantic_key`, `overall_status`, `clarification`, `context`, frozen per-step receipts, provider tool results, and retry reuse state. Overall status is `success`, `partial`, `failed`, or `blocked`.

## Inference policy

| Slot | Decision |
|---|---|
| Treasury name | Exact/unique active runtime resolution first. Ambiguous matches clarify. Missing referenced Treasury may be created only when creation is requested. |
| Treasury kind | Canonical values remain `cash` and `investment`. Narrow approved bank aliases such as BCA map to `cash` / Dana Likuid at HIGH_CONFIDENCE. Unknown names do not default to cash. |
| Direction | Explicit `pengeluaran` is expense; supported deterministic purchase language such as `beli siomay` is HIGH_CONFIDENCE expense. Existing supported direction vocabulary is retained. |
| Amount | Clause-local parsing binds `3 ribu`, `3rb`, and `3k` to 3,000 and `50k` to 50,000. Missing opening amount clarifies instead of silently using zero. |
| Purpose | Removes command/amount/Treasury scaffolding and preserves meaningful content such as `beli siomay`. |
| Category | Explicit active category; unique active alias; or at least two consistent exact-purpose current-runtime transactions resolving to one real active category. Otherwise null when optional. Explicit missing/ambiguous category clarifies. No category is invented. |
| Provider slots | Treasury enums, transaction types, active Treasury IDs, and active category IDs are revalidated before `executeTool()`. |

This uses only currently loaded snapshot/accounts/categories/transactions. Conversation Vault and longitudinal memory were not changed.

## Dependency and partial-failure behavior

| State | Result |
|---|---|
| Existing BCA | Resolve/reuse; no Treasury create; implicit opening phrase skipped; transaction may proceed. |
| BCA appears between planning and execution | Resolve/reuse without duplicate create or opening overwrite; dependent transaction receives the resolved ID. |
| New BCA create succeeds, opening succeeds | Transaction executes after both dependencies. |
| New BCA create succeeds, opening fails | Opening FAILED; transaction BLOCKED; overall PARTIAL. |
| Treasury create fails | Opening and transaction BLOCKED; overall FAILED. |
| Provisioning succeeds, transaction fails | Transaction FAILED; overall PARTIAL. |
| Mutation-critical ambiguity | No mutation; overall BLOCKED; one concise clarification. |

## Retry/idempotency contract

- Ledger: in-memory, bounded to 40 action sessions, scoped by current account/runtime and semantic plan key.
- Window: exactly 120,000 ms from logical plan creation.
- Identity: stable `action_session_id`; mutation ID is `action_session_id:step_id`.
- Retry inside window: successful mutation steps are reused and do not call `executeTool()` again. Failed/blocked/skipped safe steps are reset and may retry; successful prerequisites remain intact.
- Provider continuation: tool name + stable normalized slots + ordinal supplies step identity; corrected failed slots replace the failed logical step; completed steps do not re-fire; distinct same-tool mutations with different slots remain distinct.
- After 120 seconds: a new session/mutation identity is created and an otherwise identical legitimate transaction may execute.
- Explicit repeat: `lagi`, `sekali lagi`, `catat lagi`, `catat dua kali`, and supported equivalents use a fresh action execution.
- No database idempotency table or schema change was added. The protection intentionally does not survive page reload, process restart, device change, or another browser session.

## Commands and results

| Command | Result |
|---|---|
| `node tests/COMP_MULTI_001_compound_planning_harness.mjs` | PASS, 53/53 |
| `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | PASS, 32/32 |
| `node tests/BUG_COMP_004_followup_harness.mjs` | PASS, 7/7 |
| `node tests/AM2_C2_fast_execution_harness.mjs` | PASS |
| `node tests/AM2_C1_reload_identity_language_harness.mjs` | PASS |
| `node tests/AM2_C1_worker_runtime_harness.mjs` | PASS |
| `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` | PASS |
| `node tests/system_maintainer_am2_static_harness.mjs` | PASS |
| `node tests/system_maintainer_am2_worker_runtime_harness.mjs` | PASS |
| `node --check` over all `.js`/`.mjs` under `public`, `worker`, and `tests` | PASS, 89/89 |
| `node tests/ai_maintainer_am1_static_harness.mjs` | FAIL, historical/non-current harness expects v1 marker while this parent intentionally contains AM2/v2. Current AM2 static and worker gates PASS. No source was changed to satisfy the superseded assertion. |
| Browser/runtime interaction QA | NOT RUN |
| Live Gemini runtime QA | NOT RUN |
| Deployment | NOT RUN |

AUTH-CORR-01 was not run or used as a current verdict because Founder designated AUTH-CORR-02 as the canonical invitation/finalization regression gate.

## No-touch hash gate

| File | Before and after SHA-256 |
|---|---|
| `public/assets/companion-capability-registry.js` | `66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5` |
| `public/assets/companion-chat-provider-gemini.js` | `777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb` |
| `public/assets/app.js` | `8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470` |
| `worker/index.js` | `b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b` |
| `worker/recovery-auth.js` | `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713` |
| `public/assets/invite-password.js` | `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5` |
| `public/assets/auth-early-startup.js` | `db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd` |
| `wrangler.jsonc` | `0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572` |
| `package.json` | `6510a75f7a610a855dcccd91c686492b3a30d3151896ebf79e788e951120f906` |
| `package-lock.json` | `e5ea526f64b8ffc9892f609ad33b8606eff6c625543b456387204688e32714a1` |

Database files remained byte-identical:

- `database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql`: `0ec2d746a25f4df35862f524d8d452b136a0358ad094a4992fecfe05f784a741`
- `database/ACMS_M4A_RECOVERY_BRIDGE_POST_APPLY_VERIFY.sql`: `8278eb13a6d546459086fe3943ff88b24d97ef7b8b7eb9590a85160231942496`
- `database/ACMS_M4A_RECOVERY_BRIDGE_ROLLBACK_OPTIONAL.sql`: `532c9e51f3a49fd171ce5803420ccf0ce8f11a12c7596ffc7acc25009d1b4068`
- `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql`: `03c0c0a9e844cccf5c861d61d8cd89934864700aa17ff7b5fdca83cd47076327`

No schema, RLS, Supabase, Neon, provider, Recovery, R2, hosting, Print/PDF, invitation, auth-finalization, or memory/vault change was made.

## Maintainability score

| Dimension | Score | Evidence |
|---|---:|---|
| Canonical ownership | 3/3 | All writes retain `executeActionPlan -> executeTool -> policy -> executeCanonical -> ACMS_APP_BRIDGE`. |
| Traceability | 3/3 | Stable plan/session/step IDs, mutation IDs, per-step receipts, overall state, and QA hash record. |
| Coupling | 2/3 | Narrow new module and shared executor, but browser-global module wiring and runtime snapshots remain coupled to existing architecture. |
| Testability | 3/3 | Pure planner plus clock-controlled 53-case deterministic harness and current regression suites. |
| State clarity | 2/3 | Explicit dependency/receipt state; idempotency ledger is intentionally runtime-only and module-local. |
| Asset/cache/build integrity | 3/3 | Exact index pre-image proof, cache tags updated, syntax 89/89, no build/framework change. |
| Regression history | 2/3 | WP01/BUG-COMP/AM2/AUTH-CORR-02 gates pass; browser runtime evidence is still pending and historical AM1 harness is stale. |

Total: **18/21 — GREEN**.

## Known limitations

- Runtime/browser behavior, live Gemini behavior, and real persistence interaction remain unverified until runtime QA.
- Dedupe is intentionally session-memory only and cannot protect across reloads, devices, or processes.
- The local pure planner is deliberately narrow: it handles the approved Treasury resolution/provisioning + opening-balance + transaction shape, not a general workflow language.
- Bank aliases are an explicit finite allowlist. Unknown Treasury names require an explicit supported type.
- Category history inference uses only loaded current-runtime exact-purpose evidence and requires a consistent real active category; it is not longitudinal memory.
- Provider identity distinguishes different same-tool mutations by normalized slots. Truly identical same-tool mutations split across provider rounds remain intentionally deduped unless the user expresses repeat intent.
- MEM-FIFI-001 and performance optimization for Fafa remain outside this work package.

## Rollback

Rollback parent is the current post-WP01 tree, not the old pre-WP01 ZIP.

1. Remove only `public/assets/companion-compound-planner.js`, `tests/COMP_MULTI_001_compound_planning_harness.mjs`, and `COMP_MULTI_001_QA.md`.
2. Restore only the four existing COMP-MULTI files to their captured pre-change hashes: `companion-chat-actions.js`, `companion-fifi-generic-engine.js`, `companion-chat.js`, and `public/index.html`.
3. Preserve all WP01 files/semantics and all no-touch files.
4. No database rollback is required.
5. Re-run WP01, BUG-COMP-004, AM2-C1/C2, AUTH-CORR-02, System Maintainer AM2, and syntax gates.

## Recommendation

**READY FOR RUNTIME QA**. Do not deploy until Founder/QA completes browser runtime validation and approves closeout.
