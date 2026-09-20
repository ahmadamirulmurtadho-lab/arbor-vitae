# WP-01 Hybrid Confidence Arbitration — Static/Deterministic QA

Date: 2026-08-20  
Work package: `WP01-HYBRID-ARB-R1`  
Status: **STATIC/DETERMINISTIC PASS — READY FOR RUNTIME QA**  
Deployment: **NOT RUN**

## 1. Exact technical parent and files changed

Working directory:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

Parent ZIP:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20.zip`

Parent ZIP SHA-256:

`457b4c6d0025989eb792f624f0e1981bfb0bea5df747ddd970b04d53e8550684`

Package identifier: `acms-migration-m4a-integrated-recovery-auth-bridge@1.6.0-alpha5-mig-m4a`.

Changed existing files:

1. `public/assets/companion-chat.js`
2. `public/assets/companion-fifi-generic-engine.js`
3. `public/index.html` — cache query tags only
4. `public/assets/ai-maintainer-companion-map.js` — descriptive Fifi routing metadata only

Created files:

5. `tests/WP_01_hybrid_confidence_arbitration_harness.mjs`
6. `WP_01_HYBRID_CONFIDENCE_ARBITRATION_QA.md`

No other source/runtime file differs from the accepted parent ZIP.

## 2. Before/after SHA-256

| File | Before | After |
|---|---|---|
| `public/assets/companion-chat.js` | `168909e7995a2791a7adbf1314534e80c93e75c861022c6077d5b18d18576913` | `f5399c01c38024e33f0d3af7d48e16a4d42851dad819899bda91aeb613624521` |
| `public/assets/companion-fifi-generic-engine.js` | `be744cf600aea8140a791ddd08aad0911922e10956c6e554584a8c47c65a3a24` | `044eda72e310d630d1dde48d7227c02950ea2fa231944eb37860e9ce71f3823e` |
| `public/index.html` | `bec5d32357c4d2d872eb027d001d09046a3ec760672593b2ba84336df8131172` | `3a9623285f8f178e46ad2aa7f7cca6d96b205987aa3de5717d26bfb9813fd25c` |
| `public/assets/ai-maintainer-companion-map.js` | `2edf76a51ce9ddd1d44287105c036f612dd8a94623b67f2efd48f57ca0f7f75f` | `a7915db3666ade0a99e000db3bc32eeab0f07984b7f3b7c2a5e31c5a2796f50e` |
| `tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | NEW | `92399b0648c1c63ce31e68615e7ad9d7069a6118f1a1ff262963395c25a3f494` |
| `WP_01_HYBRID_CONFIDENCE_ARBITRATION_QA.md` | NEW | Self-hash is reported in the external completion handoff because embedding it would change the file hash. |

## 3. Concise diff summary

### `public/assets/companion-fifi-generic-engine.js`

- Added the pure `assessArbitration()` owner with mutually exclusive `LOCAL_AUTHORITATIVE` and `PROVIDER_PREFERRED` decisions.
- Assessment uses read-only predicates only. It does not render, call Gemini, retrieve memory, execute tools/navigation, or mutate pending state.
- Added explicit guards for protected identity, safety, pending actions, narrow Persona Core, navigation/actions, canonical runtime reads, direct current finance facts, and exact general-memory matches.
- Added a finance-specific guard requiring both a finance object and explicit current-data cue. A broad Language Core `READ/FINANCE` label alone no longer forces casual conversation into local finance.
- Added `authoritativeAnswer()`, which executes only the authoritative subset of `localAnswer()`.
- In authoritative-only mode, adaptive support, contextual echo, reciprocal/general conversation, broad Persona advice, language scope responses, and teaching triage are not reached.
- Preserved the original complete `answer()` as the graceful local fallback and allowed it to reuse an already retrieved memory result.

### `public/assets/companion-chat.js`

- Kept Protected Identity and the existing canonical pending-action gate ahead of arbitration.
- Fifi now obtains one final primary lane before execution.
- `LOCAL_AUTHORITATIVE` returns without checking/calling Gemini.
- `PROVIDER_PREFERRED` calls Gemini only when consent is allowed and provider status is ready.
- Consent OFF, provider unavailable, or provider error uses the existing full local Fifi fallback.
- Exact-memory reclassification reuses one memory retrieval; contextual memory enriches provider context.
- Provider tool completion is terminal for that turn and is not followed by local execution.
- Fafa retains its provider path and never calls Fifi arbitration/fallback.
- Added lane/reason trace metadata for Fifi assistant messages only.

### `public/index.html`

- Exactly three lines differ, all Companion asset query/cache tags.
- The Maintainer-map URL retains the AM2-C1 cache contract and appends the WP-01 discriminator.

### `public/assets/ai-maintainer-companion-map.js`

- Exactly two descriptive Fifi metadata lines differ.
- Declares Hybrid Confidence Arbitration and the runtime owner `ACMSCompanionFifiGenericEngine.assessArbitration`.
- Fafa metadata and Maintainer authorization/mutation logic are unchanged.

### Test/report files

- Added a deterministic 32-point WP-01 harness exercising the real arbitration API, actual Language Core plans, casual Fifi multi-turn behavior, and actual chat orchestration with controlled dependencies.
- Added this QA record.

## 4. Arbitration decision table

| Input class | Final lane | Owner/behavior |
|---|---|---|
| Protected identity | `LOCAL_AUTHORITATIVE` | Existing protected layer; no provider |
| Safety/distress boundary | `LOCAL_AUTHORITATIVE` | Local safety router |
| Existing canonical pending action | `LOCAL_AUTHORITATIVE` | Existing action owner/gates |
| Explicit navigation or supported deterministic action | `LOCAL_AUTHORITATIVE` | Canonical local tool/action owner |
| Direct current finance fact with explicit finance-object + fact cue | `LOCAL_AUTHORITATIVE` | Canonical runtime finance owner |
| Direct calendar/reminder/Pomodoro/runtime read | `LOCAL_AUTHORITATIVE` | Canonical runtime owner |
| Strong exact general-memory match | `LOCAL_AUTHORITATIVE` | Fifi-scoped exact reply |
| Narrow identity/persona fact or basic greeting | `LOCAL_AUTHORITATIVE` | Local Persona Core/greeting |
| Contextual-only memory | `PROVIDER_PREFERRED` | Memory enriches provider context; it is not a local final answer |
| General knowledge, explanation, analysis, comparison, advice, broad conversation | `PROVIDER_PREFERRED` | Gemini when consent + readiness allow |
| Broad finance reasoning | `PROVIDER_PREFERRED` | Gemini explains; user facts/tools remain canonical |
| Provider off/unavailable/fails | Local fallback | Existing full Fifi local engine; no provider on OFF/unavailable |
| Fafa | Existing provider path | No Fifi arbitration or Fifi-local memory |

## 5. Maintainability health after change

| Dimension | Score (0–3) | Evidence |
|---|---:|---|
| Canonical ownership | 3 | One named assessment owner; canonical action/finance owners unchanged |
| Traceability | 3 | Lane/reason metadata, version identifiers, Maintainer map, dedicated QA |
| Coupling | 2 | Clean seam, but browser globals and chat/engine coordination remain coupled |
| Testability | 3 | Pure assessment plus deterministic chat-orchestration harness |
| State clarity | 2 | Lane is explicit; legacy provider and pending states remain module-global |
| Asset/cache/build integrity | 3 | Three cache-only index changes; exact ZIP and syntax verification |
| Regression history | 2 | Named current regressions pass; Companion retains a meaningful hotfix history |
| **Total** | **18/21 — GREEN** | Scoped implementation is maintainable enough for runtime QA |

## 6. Commands executed

Final gate commands:

```powershell
node tests/WP_01_hybrid_confidence_arbitration_harness.mjs
node tests/BUG_COMP_004_followup_harness.mjs
node tests/AM2_C1_reload_identity_language_harness.mjs
node tests/AM2_C1_worker_runtime_harness.mjs
node tests/AM2_C2_fast_execution_harness.mjs
node tests/AUTH_CORR_02_invite_finalization_harness.mjs
node tests/system_maintainer_am2_static_harness.mjs
node tests/system_maintainer_am2_worker_runtime_harness.mjs
node --check <each .js/.mjs under public, worker, and tests>
```

Read-only verification commands also executed:

- SHA-256 over the parent ZIP and all changed/no-touch files.
- In-memory comparison of all 300 ZIP entries against the working tree.
- Before/after aggregate manifest hash over 1,944 non-WP files.
- In-memory line comparison for `public/index.html` and `ai-maintainer-companion-map.js`.
- Actual Language Core plan probe for the casual `uang` edge case.

Implementation-iteration findings that were corrected before the final gate:

- An initial `node --check` found a missing brace in the new chat expression; corrected immediately.
- The first WP harness iteration reached 27 behavior passes before a static registry-regex assertion failed; the assertion was corrected to the registry's array schema.
- AM2-C1 initially rejected replacement of its Maintainer-map cache token; the old token was retained and the WP token appended, after which it passed.
- New actual-Language-Core coverage exposed casual `uang` text being broadly labeled `READ/FINANCE`; arbitration was narrowed to require an explicit finance object plus current-data cue. The final real-plan cases pass.

## 7. Final PASS / FAIL / NOT RUN

| Gate | Result |
|---|---|
| WP-01 deterministic harness | **32/32 PASS** |
| BUG-COMP-004 follow-up | **7/7 PASS** |
| AM2-C1 reload/identity/language | **PASS** |
| AM2-C1 Worker runtime | **PASS (3 tests)** |
| AM2-C2 fast execution | **PASS** |
| Risk-C `execute_if_complete` | **PASS** |
| Risk-D `strong_confirm` | **PASS** |
| AUTH-CORR-02 invitation finalization | **PASS** |
| System Maintainer AM2 static | **PASS** |
| System Maintainer AM2 Worker runtime | **PASS (6 tests)** |
| JavaScript syntax | **87/87 PASS** |
| Parent ZIP/no-touch diff | **PASS** |
| `public/index.html` cache-only diff | **PASS (3/3 lines)** |
| Browser/live Gemini runtime | **NOT RUN** — outside this static gate |
| Deployment | **NOT RUN** — forbidden in this phase |
| AUTH-CORR-01 historical harness | **NOT RUN — superseded by AUTH-CORR-02** |
| System Maintainer AM1 historical harness | **NOT RUN — superseded by AM2** |

No final gate remains failed.

## 8. No-touch verification

The accepted ZIP contains 300 files. In-memory SHA comparison found:

- changed existing files: **4**, all explicitly allowed;
- missing ZIP files: **0**;
- forbidden/unapproved differences: **0**.

The aggregate non-WP manifest remained identical before and after:

- file count: `1944`;
- SHA-256: `47d2640d8239513fb0e985307f92bdbc5afb2206580a532c6b6b4be727401dd8`.

Key frozen hashes:

| Frozen file | SHA-256 (unchanged) |
|---|---|
| `worker/index.js` | `b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b` |
| `public/assets/companion-chat-provider-gemini.js` | `777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb` |
| `public/assets/companion-capability-registry.js` | `66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5` |
| `public/assets/invite-password.js` | `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5` |
| `worker/recovery-auth.js` | `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713` |
| `public/assets/app.js` | `8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470` |
| `public/config.js` | `5444e67e0cd0aee77a4c641b4789c46e20ef3c18cdb4a4d72bcebf7b4848ced0` |
| `wrangler.jsonc` | `0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572` |
| `package.json` | `6510a75f7a610a855dcccd91c686492b3a30d3151896ebf79e788e951120f906` |

Invitation/Auth behavior is additionally covered by the passing AUTH-CORR-02 harness. Provider/Worker/capability-registry files are unchanged.

## 9. Known limitations

- This is static/deterministic QA only. No browser runtime, real consent UI session, live Gemini response, or live provider tool round-trip was claimed.
- The previously reported same-session Fifi-vs-Fafa runtime divergence remains unverified as to its historical exact cause. This WP is the separately approved product correction.
- Arbitration uses explicit deterministic boundaries and therefore may need corpus tuning after runtime QA finds ambiguous phrasing. Broad/uncertain prompts intentionally bias to provider-preferred.
- The full local engine remains broad/terminal only in the deliberate fallback path when Gemini is off, unavailable, or fails.
- `CURRENT_RELEASE.md`, `docs/ACMS_STATE.md`, and `DEPLOY_MANIFEST.json` were intentionally not reconciled in this coding gate and continue to carry known documentation drift until the runtime candidate is accepted.

## 10. Rollback

Rollback is file-scoped and deterministic:

1. From the exact accepted ZIP SHA-256 above, restore only the four changed existing files to their original paths.
2. Remove the two WP-created files (`tests/WP_01_hybrid_confidence_arbitration_harness.mjs` and this QA report).
3. Re-run JavaScript syntax plus BUG-COMP-004, AM2-C1/C2, AUTH-CORR-02, and System Maintainer AM2 harnesses.
4. Re-run the ZIP comparison and require zero differences.

Do not roll back or alter any invitation/Auth/provider/Worker/capability-registry file.

## 11. Recommendation

**READY FOR RUNTIME QA**

The implementation satisfies the approved static/deterministic gate. It must next be tested in the actual browser session with consent ON/OFF, provider ready/unavailable/error behavior, Fifi multi-turn conversation, canonical finance/action flows, and unchanged Fafa behavior. No deployment was performed.
