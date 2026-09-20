# CAPABILITY-UNBLOCK-001 — Runtime Capability Probe + Focus Canonical Bridge
Date: 2026-08-21
Parent: ACMS_HCMS_AMI_CHAT_UI_INTERACTION_R1_CANDIDATE_2026-08-21

## Founder intent
ACMS capabilities must not be treated as unavailable merely because System Maintainer's non-mutating verification reports a false FAIL. Security confirmation gates must remain intact.

## Root cause
1. System Maintainer treated every active mutation as if it must return CONFIRMATION_REQUIRED/STRONG_CONFIRMATION_REQUIRED.
2. Most Risk-C mutations are deliberately `execute_if_complete`, therefore empty-argument probes did not return a confirmation gate and were incorrectly labelled `mutation gate tidak terdeteksi`.
3. Focus capability registry declared `ACMSFocusBoard.listNotes/createNoteCanonical/updateNoteCanonical/deleteNoteCanonical`, but `focus-board.js` did not export the canonical API.

## Changes
### public/assets/ai-maintainer-companion-map.js
- Add `READY` classification.
- `execute_if_complete`/`explicit_command` mutations are verified by tool registration + canonical owner presence without executing writes.
- `strong_confirm` continues to be actively verified as `GATE`.
- Header now distinguishes PASS / READY / GATE / FAIL-PARTIAL / SKIP.
- Explicitly states READY is not proof that a data write succeeded and does not remove security gates.

### public/assets/focus-board.js
- Export `window.ACMSFocusBoard` canonical API:
  - `listNotes`
  - `createNoteCanonical`
  - `updateNoteCanonical`
  - `deleteNoteCanonical`
  - `restoreNoteCanonical`
- Account-scoped REST queries preserved.
- Existing user_id scoping/RLS path preserved.
- Same-session mutation-id replay protection added.
- Validation aligned to current focus-note schema bounds.
- Update/delete return before-state for existing Undo Journal integration.

## Security invariants
- Risk-D delete/finalize/reopen remains `strong_confirm`.
- System Maintainer mutation execution still requires step-up authentication + explicit Administrator ACC.
- No service-role key added.
- No RLS weakening.
- No DB schema migration.
- Invitation file untouched.

## QA
PASS — CAPABILITY_UNBLOCK_001_harness.mjs
- Focus canonical bridge export
- Account scoping
- same-session mutation-id dedupe
- update/delete/restore path
- execute_if_complete => READY probe
- strong confirmation preserved

Regression PASS:
- AM2_C2_fast_execution_harness
- COMP_MULTI_001 53/53
- CORR_CAL_001_R1 21/21
- AUTH_OPT_003
- CORR_RADIO_001_R3 7/7
- AMI_CHAT_002_R2 26/26
- WP_01 32/32
- COMP_MUSIC_001 26/26
- BG_ALARM_PUSH_001 17/17
- CAL_001 29/29
- CORR_MEM_FIFI_001_R1 20/20
- BUG_COMP_004 7/7
- JS/MJS syntax: 86/86 PASS

Known stale tests (not caused by this patch):
- `system_maintainer_am2_static_harness.mjs` expects historic capability count 69; current registry has 76.
- `AMI_LOCAL_001_R1_harness.mjs` contains an old hash expectation for `companion-fifi-generic-engine.js`; functional Ami checks are otherwise 38/39 and AMI_CHAT_002_R2 is 26/26 PASS.

Invitation SHA-256:
9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5

## Runtime expectation after deploy
The previous Risk-C rows such as transaction.create, treasury.create, balance.set_opening, balance.set_actual, calendar.create_event, reminder.create, category.create, recurring.create, investment.valuation.create, transaction.update, treasury.update, category.update, recurring.update, calendar.update, focus.note.create/update, and undo.last should appear as READY when their canonical owners are present.
Risk-D rows remain GATE.
`focus.note.list` should become PASS when the account's focus-note backend/table is reachable.

## Rollback
Restore only these two files from the parent candidate:
- public/assets/ai-maintainer-companion-map.js
- public/assets/focus-board.js
No DB rollback is required.
