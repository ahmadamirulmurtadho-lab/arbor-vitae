# REMOVE-RADIO-001 — Radio Feature Retirement QA

Date: 2026-08-21
Decision source: Founder ACC — "hapus saja fitur radio"
Parent candidate: `ACMS_HCMS_CAPABILITY_UNBLOCK_001_READY_PROBE_FOCUS_BRIDGE_CANDIDATE_2026-08-21.zip`
Parent SHA-256: `e12a7be65e3163c4c0e94f9584bdc16f15748d61a1ec4073d1950065d19001f2`

## Scope
Radio Companion is removed from the active ACMS product surface and runtime contract. This is a feature retirement, not a redesign.

### Removed production surface
- Home icon / entry for Radio Islam.
- Radio app screen and player controls.
- `public/assets/companion-radio.js`.
- `public/assets/companion-radio.css`.
- `worker/radio-directory.js` and its Worker request route.
- Browser capability registry entries: `radio.get_state`, `radio.list_stations`, `radio.play`, `radio.stop`, `radio.next`.
- Gemini/Worker provider aliases: `radio_get_state`, `radio_list_stations`, `radio_play`, `radio_stop`, `radio_next`.
- Fifi deterministic radio parser/executor and Radio navigation target.
- Language engine Radio domain/legacy intent.
- Obsolete Radio-specific runtime harnesses that require the retired feature.

## Explicitly preserved
- COMP-MUSIC-001 and `ACMS_MUSIC`.
- Kalender / reminder / alarm / background push.
- Klinik dr. Ami including gated Chat Dokter Ami and draggable/glowing Fafa stage.
- CAPABILITY-UNBLOCK-001 Focus canonical bridge and System Maintainer READY semantics.
- Authentication, invitation, recovery, Supabase/Neon bindings, RLS and database schema.
- Strong confirmation / step-up gates.

## Evidence
- `REMOVE_RADIO_001_harness.mjs`: **17/17 PASS**.
- JavaScript/MJS syntax scan: **108/108 PASS** before adding this document (production files included).
- CAPABILITY-UNBLOCK-001 harness: **PASS**.
- COMP-MUSIC-001: **26/26 PASS**.
- CAL-001: **29/29 PASS**.
- CORR-CAL-001-R1: **21/21 PASS**.
- AMI_CHAT_002_R2: **26/26 PASS**.
- AUTH-OPT-003: **PASS**.
- AUTH-CORR-02: **PASS**.
- BG-ALARM-PUSH-001: **17/17 PASS**.
- WP-01: **32/32 PASS**.
- COMP-MULTI-001: **53/53 PASS**.
- CORR-MEM-FIFI-001-R1: **20/20 PASS**.
- BUG-COMP-004: **7/7 PASS**.

## Integrity checks
- `public/assets/invite-password.js` remains byte-identical; SHA-256 `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.
- All 4 files under `database/` are byte-identical to parent.
- `worker/recovery-auth.js` byte-identical to parent.
- `worker/background-reminder.js` byte-identical to parent.

## Known stale historical tests
Old System Maintainer/AM1 static harnesses still hard-code a historical registry size of 69 capabilities. The parent already exceeded this count. They are not changed merely to create a green result. Current registry count after retiring five Radio capabilities is 71. This is a test-fixture staleness issue, not a production runtime failure.

## Runtime status
Static / deterministic QA: PASS.
Founder browser runtime after deployment: NOT YET RUN.

## Rollback
Redeploy the exact parent candidate listed above if Radio needs to be restored. No database rollback is required because REMOVE-RADIO-001 has no database migration.
