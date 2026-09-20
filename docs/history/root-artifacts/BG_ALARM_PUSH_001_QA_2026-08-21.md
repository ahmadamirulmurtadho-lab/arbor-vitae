# BG-ALARM-PUSH-001 — Background Alarm/Reminder Web Push QA

Date: 2026-08-21
Parent: `ACMS_HCMS_COMP_MUSIC_001_CANDIDATE_2026-08-21`
Status: **STATIC / DETERMINISTIC PASS — READY FOR VAPID SETUP + FOUNDER RUNTIME QA**
Deployment: **NOT RUN**
Supabase/Neon DB/RLS: **NONE**
Cloudflare state impact when deployed: **NEW Durable Object class/binding only** (`ACMSBackgroundReminderScheduler`)

## Founder scope

Add background delivery for Calendar alarm/reminder on supported desktop/mobile browsers/PWAs while preserving:

- `ACMSFocusCalendar` as canonical local schedule owner.
- encrypted/private title and note on the device.
- existing local visual/audio alarm while ACMS is open.
- Invite/Auth/Recovery no-touch except one narrow logout hook that disables this device's background mirror before session destruction.

## Architecture implemented

`ACMSFocusCalendar (encrypted local owner)`
→ `ACMSReminder` reads only pending local triggers
→ client hashes local event ID to an opaque SHA-256 trigger key
→ authenticated `/api/background-reminder/*`
→ one Durable Object per authenticated user
→ per-device subscription + opaque `{trigger_key, due_at}` only
→ Durable Object Alarm wakes at nearest due timestamp
→ empty-payload Web Push (VAPID)
→ Service Worker receives `push`
→ generic notification opens ACMS
→ private event detail is read locally after ACMS opens.

The server **does not receive or persist** Calendar `title`, `note`, `message`, transaction data, Treasury data, or Companion memory.

## New server owner

`worker/background-reminder.js`

### Durable Object

`ACMSBackgroundReminderScheduler`

- one Durable Object namespace object per authenticated user via `idFromName(user.id)`;
- device-specific subscription state;
- up to 250 mirrored triggers per device;
- one DO alarm selects the earliest trigger across that user's subscribed devices;
- successful push deletes only the due trigger;
- 404/410 removes dead device subscription;
- transient push failure uses bounded retry (max 3, exponential delay);
- arbitrary push endpoints are rejected; common FCM/Mozilla/Apple/Windows endpoint families are allowed.

### VAPID

Dependency-free Web Crypto implementation. Push payload is empty, so private Calendar content does not require Web Push payload encryption and never leaves the device.

Production secrets required:

- `ACMS_VAPID_PUBLIC_KEY`
- `ACMS_VAPID_PRIVATE_KEY`
- `ACMS_VAPID_SUBJECT`

They are not present in the candidate ZIP.

`scripts/setup-bg-push-vapid.mjs --generate` creates a P-256 key pair locally and writes the three values directly to Cloudflare using `wrangler secret put`. The script does not print key values.

## Client behavior

`public/assets/acms-reminder.js`

- existing local scheduler/audio behavior remains the foreground owner;
- Web Push subscription is opt-in and requires existing trusted-device + browser notification permission contract;
- each account/device receives its own random `device_id` locally;
- background sync sends only `trigger_key` and `due_at`;
- calendar change/focus/session refresh reconciles background triggers;
- existing browser subscription is reused automatically after login;
- new/rotated VAPID subscription requires user gesture;
- explicit logout attempts to remove server-side device mirror before session destruction;
- trusted exit does not disable background reminders.

## Service Worker

`public/service-worker.js`

Adds a `push` handler that uses **no push payload** and displays only:

- title: `Alarm / Pengingat ACMS`
- generic body telling the user to open ACMS for private detail.

BG-ALARM-PUSH-001 intentionally keeps the background notification `silent:true`. Device/system sound policy is the next separate package: `SYS-TONE-001`.

## Cloudflare configuration

`wrangler.jsonc` adds:

- Durable Object binding `ACMS_BG_REMINDER`;
- class `ACMSBackgroundReminderScheduler`;
- SQLite-backed DO migration tag `bg-alarm-push-001-v1`.

No Supabase/Neon schema/RLS migration was created or changed.

## Changed files and SHA-256

| File | Parent | BG-ALARM-PUSH-001 |
|---|---|---|
| `public/assets/acms-reminder.js` | `36c1433794183f95c6d9d475501f27e735494ca3d84d0c40cea17ddda2582a7f` | `7086cee9f788f37bf014a7845e41c29b24200141b504a84634c8c72b71762aca` |
| `public/assets/app.js` | `7e60c59f363c496700d3dabb3533e6b80d138ebc5f6399179369af70474aa4dc` | `4ba05e8db75ac9ab7bda3e40c6ead88e415e375ec08de736b46edb7d6557fa99` |
| `public/assets/focus-companion-phone.js` | `bdceecd3878c1c534935aea4cee04e280aa7be0609a745cc9229182b608de4fe` | `411925445e2d7c471a5b9fb9027cebbb36f2fc47b375e7681bae6fb34d202246` |
| `public/index.html` | `2d629073afb6b224674ffb2dc9387597b00e3817e6e870c6a5c8a10578fe3bb0` | `ef13c4fc635ae62bafde224241ae6af3b36c1c79a4c6ea3d2e995e570f86c0f9` |
| `public/service-worker.js` | `24cdf61fde1543afd874c97e3e892fa4049b36a765383e145cba287b25d1a103` | `92c26ceb29ee202d800af1d84692279a2c4b5c503f4279a831461c842ea36891` |
| `worker/index.js` | `3e37c472cdecfd4de8560e299f060e44a4be15f45bd5af586d6769a5ac89e887` | `6bc11cd5e25ed3585e109170b0b339a98a550d39c8fc21d8af5173158dbd04bc` |
| `wrangler.jsonc` | `0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572` | `d302b09f53b695971b71c166aa245b77178c7568c9cf3ea9da4f461a37df3d56` |
| `worker/background-reminder.js` | ABSENT | `4ee028f11e0c08cb25c1968e78239754141d41d8d0091b8a55d2df7bf818bd52` |
| `scripts/setup-bg-push-vapid.mjs` | ABSENT | `e476fbdfb48c60f32e720b440f4e5ba0099f8b39a3049f050c7da34cfe6aa763` |
| `tests/BG_ALARM_PUSH_001_harness.mjs` | ABSENT | `1f9612246fb9fc70a3ee5ddc90652e9aacb9a0dd84247cc91cb4fc1a66181226` |

## No-touch evidence

Byte-identical to parent:

- `public/assets/invite-password.js`: `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`
- `worker/recovery-auth.js`: `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713`
- `public/assets/focus-calendar.js`: `f2b0f29f6edf03a0b11052fda7c56bec1006114f4ee08e2649b07afcc53372db`
- `public/assets/settings-music.js`: `297ec0a73fdd89225601a37065749680edb171cf77ab8a8880e7b3f4627c0942`
- `public/assets/companion-capability-registry.js`: `6cf19bbf43f2e49f16dbea89818306a242eaea369684a793f259600fcc89ab0a`
- `package.json`: unchanged
- `package-lock.json`: unchanged
- combined `database/*.sql` digest remains `b0dd8f96a875c2e9ea679673644cf01d1a7a969cfd17cc5fcb075dadcbe229ad`.

## Deterministic QA

- BG-ALARM-PUSH-001: **17/17 PASS**
- COMP-MUSIC-001: **26/26 PASS**
- CORR-CAL-001-R1: **21/21 PASS**
- CAL-001: **29/29 PASS**
- AUTH-OPT-003: **PASS**
- WP01: **32/32 PASS**
- COMP-MULTI-001: **53/53 PASS**
- CORR-MEM-FIFI: **20/20 PASS**
- BUG-COMP-004: **7/7 PASS**
- AUTH-CORR-02: **PASS**
- JS/MJS syntax: **107/107 PASS**

### Known predecessor harness limitations (not introduced by this package)

`CAL_ALARM_001_R1_harness.mjs` already returned **38/40** on the exact parent because two relative-time assertions are wall-clock/fixture sensitive. On this package the old harness returns 35/40 because three additional assertions explicitly require the old **local-only / no-background-network / old cache-token** contract; those expectations are intentionally superseded by BG-ALARM-PUSH-001. The new BG harness covers the replacement contract.

`MEM_FIFI_001_longitudinal_recall_harness.mjs` remains raw-clock fixture sensitive, as documented in prior QA.

`MEM_CANON_IMPORT_003_R1_harness.mjs` contains a stale no-touch hash from before later accepted packages (including COMP-MUSIC). The current file it flags is byte-identical to this package's parent.

`system_maintainer_am2_static_harness.mjs` / `ai_maintainer_am1_static_harness.mjs` still expect 69 capability records while the accepted COMP-MUSIC parent already contains 71; this predates BG-ALARM-PUSH-001.

## Runtime QA required

After VAPID setup and deployment:

1. Login on a trusted personal device.
2. Enable browser notifications.
3. Press `Aktifkan Background` until status says `Background aktif`.
4. Create a reminder/alarm for 2–3 minutes ahead.
5. Confirm the UI reports at least one synchronized trigger.
6. Close the ACMS tab/window (or exit trusted session without logging out).
7. Wait until due time.
8. Expected: generic `Alarm / Pengingat ACMS` system notification appears without private title/note.
9. Tap/click notification; ACMS opens and local encrypted Calendar supplies private detail/catch-up behavior.
10. Repeat on desktop and Android/PWA where available.
11. Explicit Logout should stop future mirrored background triggers for that device when network is available.

## Platform limits

- Web Push delivery depends on browser/OS support and notification permission.
- iOS/iPadOS Web Push generally requires an installed Home Screen web app/PWA.
- a powered-off/offline device cannot be woken by a web app; push delivery follows the browser push service's queue/TTL behavior.
- `requireInteraction` is not guaranteed on every mobile browser.
- BG-ALARM-PUSH-001 background notification is intentionally silent until `SYS-TONE-001`.
- rare/unknown push-service endpoint families outside the explicit server allowlist fall back to foreground/local alarm until reviewed.

## Rollback

1. Restore the seven changed existing files to the parent hashes above.
2. Remove:
   - `worker/background-reminder.js`
   - `scripts/setup-bg-push-vapid.mjs`
   - `tests/BG_ALARM_PUSH_001_harness.mjs`
   - this QA document / patch manifest.
3. Restore the parent `wrangler.jsonc`.
4. If the DO migration has already been deployed, leave the unused Durable Object storage/class migration in Cloudflare unless a separately reviewed Cloudflare migration cleanup is approved; application routing will no longer reference it after code rollback.
5. VAPID secrets may remain unused or be deleted separately through Cloudflare secret management. Never place them in source ZIPs.

## Recommendation

**READY FOR FOUNDER ENVIRONMENT SETUP + DRY-RUN + RUNTIME QA.**

Do not claim final runtime PASS until a closed-tab/background delivery test succeeds on real devices.
