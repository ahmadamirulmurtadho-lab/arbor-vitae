# CAL-ALARM-001/R1 QA

- Technical parent: `D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`
- Result: STATIC / DETERMINISTIC PASS
- Browser runtime: NOT RUN
- Deployment: NOT RUN
- DB/RLS impact: NONE

## Ownership

- Date/parser: `public/assets/companion-calendar-write.js`
- Canonical encrypted account-scoped schedule persistence: `public/assets/focus-calendar.js` (existing IndexedDB owner)
- Scheduler, resume/catch-up, single ringing queue, Web Audio, STOP, account-scoped tone preference: `public/assets/acms-reminder.js`
- UI: `public/index.html` + scoped `public/assets/companion-reminder-alarm.css`
- Canonical mutation remains `ACMSCompanionActions.executeTool() -> reminder.create -> ACMSFocusCalendar.createEventCanonical()`.

## Files and SHA-256

- `public/assets/acms-reminder.js`: `36c1433794183f95c6d9d475501f27e735494ca3d84d0c40cea17ddda2582a7f` (before `e0045bd2e8f5f2f231a53a0187e2c09755ddbc9e723faa1c752e2b1e15951d63`)
- `public/assets/focus-calendar.js`: `f2b0f29f6edf03a0b11052fda7c56bec1006114f4ee08e2649b07afcc53372db` (before `780391d5c1fc5e28c85720e26a79bf787faa5813aad5a81b02ddce37bfbb0f61`)
- `public/assets/companion-calendar-write.js`: `7dc2d79f2bf57ae4fd4cc057719c905feba5c2d3cebc6dab3f98b8b090bf2ce8` (before `30e6bd935184dc2aa55e6b52411f085af011c555fee2ad6c5a025d889da5b34e`)
- `public/assets/companion-reminder-alarm.css`: `2f769df1851f3188480c5e09f20fc091c049c94316c5f5b87511f638c1f14585`
- `public/index.html`: `9a028c67c0c48598c467fc9f33282556be4e05cdcb32d6885af82164fc285f54` (before `699898bc93cd247f140451faa77db6e5e8857385aafafced392333494a64964b`)
- `tests/CAL_ALARM_001_R1_harness.mjs`: `68775cf697f5a2b064cce1c34afbe901d8e72aa179c3775a7a741209fdf30b3a`

## Runtime contract

Tone 1 Standar uses gain 0.22, two short pulses, 1.8 s repeat cycle. Tone 2 Keras / Panjang uses gain 0.42, five longer/denser pulses, 3.4 s cycle. Both remain below clipping gain. Ringing has no auto-stop. Only the overlay STOP control clears repeat timers and active audio nodes, persists `stopped_at`, hides the overlay, and advances the deterministic due queue. Simultaneous due alarms are ordered by due time then ID and never overlap.

Startup, visibility return, focus, calendar changes, and an exact bounded timeout trigger schedule checks. Overdue items ring when the app resumes. Browser-closed/OS-suspended/native background reliability and autoplay are not guaranteed; visual fallback remains visible when audio is blocked.

## Tests

- CAL-ALARM: 40/40 PASS
- CAL: 29/29 PASS
- CORR-CAL: 21/21 PASS
- COMP-MULTI: 53/53 PASS
- MEM-CANON-IMPORT: 63/63 PASS
- MEM-FIFI fixed-clock: 26/26 PASS
- CORR-MEM-FIFI: 20/20 PASS
- AMI-LOCAL: PASS
- AMI-CHAT: 26/26 PASS
- WP01: 32/32 PASS
- AUTH-CORR-02: PASS
- System Maintainer AM2 static/runtime: PASS
- JavaScript/MJS syntax: 100/100 PASS

## Rollback

Remove the new CSS/harness/this QA file; restore only the four existing CAL-ALARM integration files to their recorded pre-package hashes. Preserve AMI, memory, WP01, COMP-MULTI, AUTH-CORR-02, and System Maintainer AM2. No database rollback is required.
