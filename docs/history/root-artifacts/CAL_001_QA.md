# CAL-001 — Static / Deterministic QA

Date: 2026-08-21 (Asia/Jakarta)

Technical parent:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

Package: `acms-migration-m4a-integrated-recovery-auth-bridge@1.6.0-alpha5-mig-m4a`

Worker: `acms-companion-neon-preview` (not deployed)

## Result

STATIC / DETERMINISTIC PASS. Browser runtime QA and deployment were not run.

The canonical chain remains:

`natural language → ACMSCompanionCalendarWrite → ACMSCompanionActions.executeTool() → CapabilityRegistry policy → ACMSFocusCalendar → encrypted account-scoped IndexedDB`

Gemini/Fafa action batches remain normalized by `ACMSCompanionCompoundPlanner.providerPlan()` and use the same canonical executor. Gemini never writes calendar state directly.

## Functional contract

- Schedule types: `event`, `reminder`, `alarm`.
- Create, date/range/upcoming read, edit/reschedule, strong-confirmed delete, restore/Undo, and status listing are exposed by one `ACMSFocusCalendar` owner.
- Relative `N menit/jam/hari lagi` is resolved against an injected/browser-local clock and records the resolved browser timezone.
- Ambiguous 1–12 hour input without a daypart asks for clarification.
- `Risk-C` create/update remains `execute_if_complete`; `Risk-D` delete remains `strong_confirm`.
- Title/note remain AES-GCM encrypted with account and event identity in AAD.
- Canonical reads, updates, deletes, and restores verify the current account.
- A bounded runtime mutation receipt ledger plus persisted create mutation identity prevents accidental immediate duplicate writes.
- Browser notifications are requested only from the existing explicit notification button; schedule creation does not request permission.

## Files and SHA-256

| File | Before | After |
|---|---|---|
| `public/assets/focus-calendar.js` | `448e38577f02df44d04da56ea77e25d56006b7f3c5e373bec7d424bff31704bf` | `780391d5c1fc5e28c85720e26a79bf787faa5813aad5a81b02ddce37bfbb0f61` |
| `public/assets/companion-calendar-write.js` | `3037c91f31233a000b68b7f2f63164e680abc4e82f82c019cb54e59288165163` | `0adb78184a17b1c96c780233f509d9048d906c2ea00f457b7265874082021434` |
| `public/assets/companion-chat-actions.js` | `88047d358bbd76ecfd1f27863e59cf1163ce591ca2dc946480afa79296165f1c` | `eb5b2b08d09aaa3d4fb51384e9bf02baa305ca161e324af79f5f81c784bf6c01` |
| `public/assets/companion-high-risk-actions.js` | `d1fa5e89b46fd8c06f21c3e64f79d685e9c74fb5278ee7d8c824a701d996c5d8` | `02ce7829312d36367858469c2a06d847143adcb6c46cf52775c74a121d3e8e8d` |
| `public/assets/companion-fifi-generic-engine.js` | `c3058f42aba48acac75b66e1b2fd940032a7aa8809a92d89cf7545608e73ac91` | `bb199a7f2433339fbd7d2d8f6a0baee1c842c52c0b7582712c0a3125cf877b7d` |
| `public/assets/companion-compound-planner.js` | `e71883301862d301d7e97a9055249a8f769e64c7798c3e4abd7d015fdf984fde` | `0503d865fb428ab184f22590c4a630039a1af4a26a26b783495fb7a352f15466` |
| `public/index.html` | `346dac117e4fd3245d1017ec3189dd753638f53c44e4839b971526ba00072385` | `17fdc63269c38bc2d1a96dd4e1ac5b56115f835afe36d76c2c3927b9e39083df` |
| `tests/CAL_001_harness.mjs` | absent | `3316abc4495a79051fbff38a240125d729447450f6c847b6323a4eb6974f78fd` |

The Worker was inspected under current Cloudflare guidance, then intentionally left byte-identical (`b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b`). Fafa alarm semantics are inferred from the original user text in the browser-side provider action plan; no provider transport or invitation route changed.

## Tests

- `node tests/CAL_001_harness.mjs` → 29/29 PASS.
- `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` → 32/32 PASS.
- `node tests/COMP_MULTI_001_compound_planning_harness.mjs` → 53/53 PASS.
- MEM-FIFI with its fixture clock fixed to `2026-08-20T12:00:00Z` → 26/26 PASS. The unwrapped harness is date-sensitive after midnight; no runtime fault was found.
- `node tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` → 20/20 PASS.
- `node tests/MEM_CANON_IMPORT_003_R1_harness.mjs` → 63/63 PASS.
- `node tests/BUG_COMP_004_followup_harness.mjs` → 7/7 PASS.
- `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` → PASS.
- AM2-C1 reload and Worker harnesses → PASS.
- AM2-C2 fast execution → PASS.
- System Maintainer static and Worker runtime harnesses → PASS.
- Changed JavaScript syntax → PASS.

## Limitations

- Alarms are in-app timers. Browser Notification is best-effort and requires explicit permission.
- A suspended/closed browser cannot guarantee wake timing; no native/background-alarm claim is made.
- Calendar data remains local to the current browser/device and is not cross-device synchronized.
- Browser runtime behavior, real notification permission, and service-worker delivery are NOT RUN.

## Rollback

Restore the seven existing files to the `Before` hashes above and remove `tests/CAL_001_harness.mjs` plus this QA file. Re-run CAL, WP01, COMP-MULTI, MEM-FIFI/CORR-MEM, MEM-CANON, BUG-COMP-004, AUTH-CORR-02, AM2-C1/C2, System Maintainer, and JavaScript syntax. No DB/RLS rollback is required.

Deployment: NOT RUN.

