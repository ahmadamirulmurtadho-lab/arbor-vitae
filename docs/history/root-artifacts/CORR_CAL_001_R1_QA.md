# CORR-CAL-001-R1 — Static / Deterministic QA

Date: 2026-08-21 (Asia/Jakarta)

Technical parent:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

Package: `acms-migration-m4a-integrated-recovery-auth-bridge@1.6.0-alpha5-mig-m4a`

Parent state: current post-CAL-001 tree (`CAL-001` predecessor gate: 29/29 PASS).

## Verdict

**STATIC / DETERMINISTIC PASS — READY FOR RUNTIME QA.**

- Browser runtime QA after this corrective: **NOT RUN**.
- Deployment: **NOT RUN**.
- Database/schema/RLS work: **NONE**.
- Existing functional runtime files changed: **2** (`companion-calendar-write.js` and `companion-fifi-generic-engine.js`), plus cache tokens only in `public/index.html`.

## Runtime evidence and exact failure boundary

### Complete relative command

For `ingatkan aku 10 menit lagi untuk minum`, the current post-CAL-001 source already parsed the relative duration into a complete date/time and title. The exact generic text observed at runtime can only be produced on the current canonical route when `ACMSCompanionActions` receives `UNAVAILABLE`; for `reminder.create`, that boundary is the missing/unavailable `ACMSFocusCalendar.createEventCanonical` export.

Current source exports that owner synchronously and has a correct script order, so the runtime observation cannot be reproduced from the current source set when all matching assets are loaded. The confirmed failure boundary is owner availability; the probable runtime cause is mixed/stale immutable asset registration. `public/_headers` caches assets immutably for one year, while the prior index did not version the entire affected CAL chain coherently.

This corrective cache-busts `focus-calendar.js`, `companion-calendar-write.js`, `companion-chat-actions.js`, and `companion-fifi-generic-engine.js` together. It does not add a second writer or change hosting configuration.

### Pending command

For `ingatkan aku untuk minum` followed by `jam 1`, the pre-corrective bug is confirmed:

1. The pending draft needed both `date` and `time`.
2. `isPendingFollowUp()` tested only the first missing slot (`date`).
3. `jam 1` was a valid time answer but not a date, so the predicate returned false.
4. Fifi cleared the CAL pending draft before the canonical action router could run.
5. The turn then escaped to a non-CAL route; in a runtime with the owner unavailable, a later CAL action ended at the generic `UNAVAILABLE` mapping.

A second confirmed defect was receipt rendering: `executeTool()` returns mutation data as `{result, receipt}`, while Fifi previously read scheduling fields from the outer envelope. A persisted timed reminder could therefore be described incorrectly as all-day.

## Corrected architecture

`user text → Language/Fifi arbitration → ACMSCompanionCalendarWrite → ACMSCompanionActions.executeTool() → CapabilityRegistry policy → ACMSFocusCalendar.createEventCanonical() → truthful receipt`

No persistence call was added to the parser or Fifi engine. `ACMSFocusCalendar` remains the sole scheduling persistence owner. Risk-C remains `execute_if_complete`; no Risk-D policy changed.

## Relative-time behavior

- `N menit/jam/hari lagi` resolves against the current browser/runtime clock.
- The bridge's valid network date remains authoritative for date-only parsing; the fallback now uses the browser-local calendar date rather than UTC slicing at local midnight.
- The resolved browser timezone comes from the existing `Intl.DateTimeFormat().resolvedOptions().timeZone` contract; no timezone is fabricated.
- A titleless relative reminder receives the neutral label `Pengingat`, so `ingatkan aku 30 menit lagi` is complete.
- `besok jam 7` deterministically binds `07:00`, matching the Founder runtime contract.
- Daypart parsing now binds before bare `HH.mm`: `jam 7.30 malam` becomes `19:30`, and `setengah 1 malam` becomes `00:30`.

## Pending-slot behavior

- Pending state retains operation/type, title, resolved date/time, missing slots, account id, bounded source text, action-session id, and original CAL context.
- Any recognized missing scheduling slot may continue the draft; slot order no longer matters.
- `jam 1` remains CAL-owned, binds `01:00`, and uses the next local occurrence when the original turn omitted a date.
- A bare day value such as `25` remains CAL-owned and resolves through the pending date context.
- A bare value `1`–`23` while both date and time are missing is not guessed; one concise `tanggal atau jam` clarification is returned.
- A structured finance/transaction/high-risk/new-CAL turn cannot be consumed as a missing calendar title. The CAL draft is cleared and the actual structured owner remains reachable.
- Pending state is account-bound and is cleared on the existing `acms:session-change` event. A draft from account A cannot mutate account B.
- A completed pending turn is cleared before rendering, preventing a second identical follow-up from firing the same mutation again.

## Success and failure receipts

- Fifi unwraps the actual mutation result before reporting title, date, time, schedule type, or duplicate status.
- Relative success states both the requested offset and resolved date/time.
- `WRITE_FAILED` and `UNAVAILABLE` return scheduling-specific, truthful failures and never claim persistence succeeded.
- The literal generic `Fitur yang diminta belum tersedia` is no longer surfaced by Fifi for a supported CAL request; a genuinely missing canonical owner is named as the failure boundary.

## Files and SHA-256

| File | Before SHA-256 | After SHA-256 |
|---|---|---|
| `public/assets/companion-calendar-write.js` | `0adb78184a17b1c96c780233f509d9048d906c2ea00f457b7265874082021434` | `30e6bd935184dc2aa55e6b52411f085af011c555fee2ad6c5a025d889da5b34e` |
| `public/assets/companion-fifi-generic-engine.js` | `bb199a7f2433339fbd7d2d8f6a0baee1c842c52c0b7582712c0a3125cf877b7d` | `ab31fdba23598eb3e0eb2032bed19e1905642bd096177022f7525dbff1adb727` |
| `public/index.html` | `17fdc63269c38bc2d1a96dd4e1ac5b56115f835afe36d76c2c3927b9e39083df` | `5105d099c6bb7adc831aa67e8656e102f1abec30c20e897d7727c694022e5914` |
| `tests/CORR_CAL_001_R1_runtime_harness.mjs` | absent | `7f412d63f221f8aedce1c38191af9260b256e290276d336474703bad09963915` |
| `CORR_CAL_001_R1_QA.md` | absent | recorded in final handoff |

The `public/index.html` diff is limited to four Companion CAL cache-version strings. Auth/Invite markup and script references were not changed.

## Deterministic tests

| Gate | Result |
|---|---|
| `node tests/CORR_CAL_001_R1_runtime_harness.mjs` | PASS `21/21` |
| Full Fifi → actual CapabilityRegistry → actual Actions → canonical Calendar owner integration | PASS |
| `node tests/CAL_001_harness.mjs` | PASS `29/29` |
| `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | PASS `32/32` |
| `node tests/COMP_MULTI_001_compound_planning_harness.mjs` | PASS `53/53` |
| MEM-FIFI with fixture clock fixed to `2026-08-20T12:00:00Z` | PASS `26/26` |
| `node tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` | PASS `20/20` |
| `node tests/MEM_CANON_IMPORT_003_R1_harness.mjs` | PASS `63/63` |
| `node tests/BUG_COMP_004_followup_harness.mjs` | PASS `7/7` |
| `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` | PASS |
| `node tests/AM2_C1_reload_identity_language_harness.mjs` | PASS |
| `node tests/AM2_C1_worker_runtime_harness.mjs` | PASS `3/3` |
| `node tests/AM2_C2_fast_execution_harness.mjs` | PASS |
| `node tests/system_maintainer_am2_static_harness.mjs` | PASS (`69` registry records / `62` active) |
| `node tests/system_maintainer_am2_worker_runtime_harness.mjs` | PASS `6/6` |
| `node --check` over `public`, `worker`, and `tests` | PASS `95/95` |

The unwrapped MEM-FIFI harness is fixture-date-sensitive and produced 22/26 when executed one calendar day after its hard-coded `2026-08-20` clock. Its established deterministic fixed-clock command passed 26/26; no MEM runtime regression was found.

The historical `ai_maintainer_am1_static_harness.mjs` was also inspected and still expects the superseded AM1/v1 `mutation_execution_forbidden` marker. It is not a current gate; the current AM2 static and Worker runtime gates both pass.

## No-touch hash evidence

| File | Unchanged SHA-256 |
|---|---|
| `public/assets/companion-chat-actions.js` | `eb5b2b08d09aaa3d4fb51384e9bf02baa305ca161e324af79f5f81c784bf6c01` |
| `public/assets/focus-calendar.js` | `780391d5c1fc5e28c85720e26a79bf787faa5813aad5a81b02ddce37bfbb0f61` |
| `public/assets/companion-high-risk-actions.js` | `02ce7829312d36367858469c2a06d847143adcb6c46cf52775c74a121d3e8e8d` |
| `public/assets/companion-compound-planner.js` | `0503d865fb428ab184f22590c4a630039a1af4a26a26b783495fb7a352f15466` |
| `public/assets/companion-capability-registry.js` | `66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5` |
| `public/assets/companion-chat-provider-gemini.js` | `777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb` |
| `public/assets/app.js` | `8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470` |
| `worker/index.js` | `b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b` |
| `worker/recovery-auth.js` | `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713` |
| `public/assets/invite-password.js` | `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5` |
| `public/assets/auth-early-startup.js` | `db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd` |
| `public/_headers` | `aa7cb8c63b2bde4ce05ca94c11a44d8a3d711131ff92db956a254339f4ccc3f7` |
| `public/config.js` | `5444e67e0cd0aee77a4c641b4789c46e20ef3c18cdb4a4d72bcebf7b4848ced0` |
| `wrangler.jsonc` | `0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql` | `0ec2d746a25f4df35862f524d8d452b136a0358ad094a4992fecfe05f784a741` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_POST_APPLY_VERIFY.sql` | `8278eb13a6d546459086fe3943ff88b24d97ef7b8b7eb9590a85160231942496` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_ROLLBACK_OPTIONAL.sql` | `532c9e51f3a49fd171ce5803420ccf0ce8f11a12c7596ffc7acc25009d1b4068` |
| `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql` | `03c0c0a9e844cccf5c861d61d8cd89934864700aa17ff7b5fdca83cd47076327` |

## Scope and limitations

- No Voice, new UI, provider transport, Fafa optimization, database, RLS, schema, Worker, Auth/Invite, System Maintainer authorization, WP01 arbitration semantics, COMP-MULTI executor, or memory architecture was changed.
- The immutable-cache diagnosis for the first runtime observation is probable, not browser-confirmed. Runtime QA must inspect the actually loaded versioned asset URLs and the presence of `ACMSFocusCalendar.createEventCanonical` before testing both Founder sequences.
- Real browser persistence, notification permission, service-worker state, and scheduling delivery remain **NOT RUN** after the corrective.

## Rollback

Rollback parent is the current post-CAL-001 tree, not any pre-CAL or older candidate.

1. Restore `public/assets/companion-calendar-write.js` to SHA-256 `0adb78184a17b1c96c780233f509d9048d906c2ea00f457b7265874082021434`.
2. Restore `public/assets/companion-fifi-generic-engine.js` to SHA-256 `bb199a7f2433339fbd7d2d8f6a0baee1c842c52c0b7582712c0a3125cf877b7d`.
3. Restore `public/index.html` to SHA-256 `17fdc63269c38bc2d1a96dd4e1ac5b56115f835afe36d76c2c3927b9e39083df`.
4. Remove `tests/CORR_CAL_001_R1_runtime_harness.mjs` and `CORR_CAL_001_R1_QA.md`.
5. Re-run the corrective/predecessor matrix, Auth-CORR-02, AM2/System Maintainer, and syntax gates.

No DB/RLS rollback is required.

Deployment: **NOT RUN**.
