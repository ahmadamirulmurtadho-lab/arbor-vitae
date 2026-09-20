# AMI-LOCAL-001/R1 — Static / Deterministic QA

Date: 2026-08-21 (Asia/Jakarta)

Technical parent:

`D:\Users\Infinix\Downloads\ACMS_R12_AM2_C2_AUTH_CORR_02_INVITE_FINALIZATION_CANDIDATE_2026-08-20\acms_r12_maintainer_v1`

Package: `acms-migration-m4a-integrated-recovery-auth-bridge@1.6.0-alpha5-mig-m4a`

## Verdict

**STATIC / DETERMINISTIC PASS — READY FOR RUNTIME QA.**

- Browser runtime QA: **NOT RUN**.
- Deployment: **NOT RUN**.
- Database/schema/RLS impact: **NONE**.
- Release/state manifests: **NOT UPDATED**.
- Rejected UX-FINAL/Voice packages remain absent.

## Ownership

Formula owner: `window.ACMSCompanionAmiWellnessEngine` in `public/assets/companion-ami-wellness-engine.js`.

Profile owner: `window.ACMSCompanionAmiProfile` in `public/assets/companion-ami-profile.js`.

UI owner: `window.ACMSCompanionAmiUI` in `public/assets/companion-ami-ui.js`.

The existing encrypted Companion Memory, Conversation Vault, and Calendar owners were inspected. They establish the approved local pattern but expose domain-specific APIs, so health data was not mixed into memory/chat/calendar state. The dedicated Ami profile owner follows the same account-scoped AES-GCM + non-extractable CryptoKey + IndexedDB contract without modifying those frozen owners.

## Private persistence

- IndexedDB database: `ACMS_AMI_PRIVATE_HEALTH_PROFILE_V1`.
- Stores: `keys` and `profiles`.
- One non-extractable AES-GCM key is generated per authenticated account.
- Ciphertext AAD binds schema, owner id, record id, and schema version.
- Only ciphertext, IV, owner/record identifiers, schema version, and update time exist outside the encrypted payload.
- Every save/load rechecks the current account around asynchronous crypto/storage operations.
- Account A cannot load or mutate account B's profile through the Ami API.
- Mode Demo is not persisted.
- No plaintext `localStorage`, `sessionStorage`, server copy, network request, service-role, Supabase, Neon, System Maintainer, messaging, or AI path exists in the profile owner.

Supported required fields:

- age;
- sex (`male` / `female` controlled values);
- weight in kg;
- height in cm;
- controlled activity level.

Optional encrypted records:

- systolic and diastolic BP;
- total cholesterol;
- LDL;
- HDL;
- triglycerides;
- examination date.

Optional records are validated and persisted, but the pure engine never reads them.

## Formula contract

BMI:

`weight_kg / ((height_cm / 100) ^ 2)`

Male Revised Harris-Benedict BMR:

`88.362 + 13.397 × weight_kg + 4.799 × height_cm - 5.677 × age`

Female Revised Harris-Benedict BMR:

`447.593 + 9.247 × weight_kg + 3.098 × height_cm - 4.330 × age`

TDEE:

`BMR × activity_factor`

Controlled factors:

| Level | Factor |
|---|---:|
| Sedentary / very light | 1.20 |
| Light | 1.375 |
| Moderate | 1.55 |
| High | 1.725 |
| Very high | 1.90 |

Macronutrients:

- carbohydrate: `(TDEE × 0.60) / 4` grams;
- protein: `(TDEE × 0.15) / 4` grams;
- fat: `(TDEE × 0.25) / 9` grams;
- free sugar maximum: `(TDEE × 0.05) / 4` grams.

All formula functions are local, pure, and timestamp-free. Gemini/provider/action/persistence APIs are absent from the engine.

## AKG ruleset status

No complete verified AKG 2019 fibre/water table exists in the technical parent.

The engine therefore exposes versioned partial ruleset `akg-id-2019-founder-verified-subset-v1` with only the two Founder-provided verified rows:

| Sex / age | Fibre | Water |
|---|---:|---:|
| Male 19–29 | 37 g/day | 2500 mL/day |
| Female 19–29 | 32 g/day | 2350 mL/day |

Every unsupported age/sex group returns `status: needs-ruleset`, `fibre_g: null`, and `water_ml: null`. No interpolation, universal water formula, or fabricated AKG row was added.

## UI

- A small `Klinik dr. Ami` entry was added to the existing Companion app grid.
- The scoped screen contains Health Profile, optional record fields, supporting BMI/BMR, and exactly seven compact primary result rows.
- The wellness note states that the feature is not a replacement for diagnosis or medical consultation.
- `Chat Dokter Ami` only reports: `Chat Dokter Ami akan tersedia pada tahap berikutnya.` No chat/provider/inbox/call/WhatsApp behavior exists.
- CSS is entirely Ami-scoped and adds no global breakpoint or global layout rule.
- Existing Dashboard, Papan Fokus, anime, Treasury, Settings, Fifi/Fafa, and Companion global layout were not redesigned.

## Files and SHA-256

| File | Before SHA-256 | After SHA-256 |
|---|---|---|
| `public/assets/companion-ami-wellness-engine.js` | absent | `d4cef3546f4f58e71b2444ece10344d3d7638cd43991f72618a09b1d1ef04943` |
| `public/assets/companion-ami-profile.js` | absent | `ede34d4297c12d2fc4d8e807dc442a86bdb16d03629c9b9505da4465bd935429` |
| `public/assets/companion-ami-ui.js` | absent | `614833caa61c6ce2557a41d28fb39bf4b6c16eebd737adee5a8ac3b0270ac8ea` |
| `public/assets/companion-ami.css` | absent | `38acdf951d9187104d4a6a8046c62f19c8b4d58602a986ebd0916be467277293` |
| `public/assets/focus-companion-phone.js` | `9a687ab434495bc6a4c3d58c7e824e301192eb21b31695839de1f984191bc54d` | `bdceecd3878c1c534935aea4cee04e280aa7be0609a745cc9229182b608de4fe` |
| `public/index.html` | `5105d099c6bb7adc831aa67e8656e102f1abec30c20e897d7727c694022e5914` | `27ff80ba0fba5dafe11cb97f7e762368eedddc6da0ef96c252a7ad9f42fe8a1f` |
| `tests/AMI_LOCAL_001_R1_harness.mjs` | absent | `a7836e80866595b1e6ae9ec36280f55f3931793e4840ebec87453ff451ebea3b` |
| `AMI_LOCAL_001_R1_QA.md` | absent | recorded in final handoff |

Exactly two existing functional runtime files changed: `focus-companion-phone.js` and `index.html`. Three runtime JavaScript modules and one scoped stylesheet are new.

## Tests

| Gate | Result |
|---|---|
| `node tests/AMI_LOCAL_001_R1_harness.mjs` | PASS `39/39` |
| Formula, units, five factors, determinism, validation | PASS |
| Optional BP/lipid/date non-interference | PASS |
| Encrypted account A/B persistence isolation | PASS |
| AKG verified rows / unsupported null behavior | PASS |
| UI seven-output/future-chat/scoped-CSS contract | PASS |
| `node tests/WP_01_hybrid_confidence_arbitration_harness.mjs` | PASS `32/32` |
| `node tests/COMP_MULTI_001_compound_planning_harness.mjs` | PASS `53/53` |
| MEM-FIFI with established fixture clock | PASS `26/26` |
| `node tests/CORR_MEM_FIFI_001_R1_routing_harness.mjs` | PASS `20/20` |
| `node tests/MEM_CANON_IMPORT_003_R1_harness.mjs` | PASS `63/63` |
| `node tests/AUTH_CORR_02_invite_finalization_harness.mjs` | PASS |
| System Maintainer AM2 static / Worker runtime | PASS |
| AM2-C1 reload / Worker runtime | PASS |
| AM2-C2 fast execution | PASS |
| CAL-001 / CORR-CAL-001-R1 | PASS `29/29` / `21/21` |
| BUG-COMP-004 | PASS `7/7` |
| JavaScript/MJS syntax under `public`, `worker`, and `tests` | PASS `99/99` |

The raw MEM-FIFI harness remains fixture-date-sensitive after its hard-coded 2026-08-20 clock. Its established fixed-clock deterministic execution passed 26/26; no memory regression was found.

## No-touch evidence

| File | Unchanged SHA-256 |
|---|---|
| `public/assets/companion-fifi-generic-engine.js` | `ab31fdba23598eb3e0eb2032bed19e1905642bd096177022f7525dbff1adb727` |
| `public/assets/companion-chat-actions.js` | `eb5b2b08d09aaa3d4fb51384e9bf02baa305ca161e324af79f5f81c784bf6c01` |
| `public/assets/companion-capability-registry.js` | `66f1c54758136363a526ec9443cd29c86f3350afd8db0d439bf0f53468d3c9a5` |
| `public/assets/companion-chat-provider-gemini.js` | `777740ad4405b443ed7170744234ca5608182468d596e1307e055a1af0851fdb` |
| `public/assets/app.js` | `8a8748ef31361ca27777a5481c7adb1c4ae6b3bce1bc313a37df862fe4e87470` |
| `public/assets/companion-memory-store.js` | `167ebd304d832dbd211b880aa8915fc7b77368b64f59f12fe54a3de6d47a1f3a` |
| `public/assets/companion-chat-store.js` | `e7e6ff44905fbba062d6b1938f0fac73a4134e59ccaf31a19c335cec073575d6` |
| `public/assets/privacy-vault.js` | `0ab1cc5ddebe2664b5c559f0b36f38f82c803bd8d05d93e03e92949587a368b6` |
| `worker/index.js` | `b1f156a17965e8c63e77e1f589ac7dd8a9101ca1184bf7ad558a6769bdc5088b` |
| `worker/recovery-auth.js` | `3b94b9398c2f028b014f233aa8d3efe601f1dae38e5f796df19a0c30a298b713` |
| `public/assets/invite-password.js` | `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5` |
| `public/assets/auth-early-startup.js` | `db466f43a007dbddf4e8fe63e03184d985b68d8b107f1743e3936cad66b190bd` |
| `public/config.js` | `5444e67e0cd0aee77a4c641b4789c46e20ef3c18cdb4a4d72bcebf7b4848ced0` |
| `wrangler.jsonc` | `0bd31c9e015392d1301597595b8901d1dcf1e470f2741827544e0ad0873d8572` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_LEAST_PRIVILEGE_SETUP_APPROVED.sql` | `0ec2d746a25f4df35862f524d8d452b136a0358ad094a4992fecfe05f784a741` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_POST_APPLY_VERIFY.sql` | `8278eb13a6d546459086fe3943ff88b24d97ef7b8b7eb9590a85160231942496` |
| `database/ACMS_M4A_RECOVERY_BRIDGE_ROLLBACK_OPTIONAL.sql` | `532c9e51f3a49fd171ce5803420ccf0ce8f11a12c7596ffc7acc25009d1b4068` |
| `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql` | `03c0c0a9e844cccf5c861d61d8cd89934864700aa17ff7b5fdca83cd47076327` |

## Manual runtime QA plan — NOT RUN

1. Open Klinik dr. Ami on desktop.
2. Open it on mobile.
3. Enter a valid required profile.
4. Save, reload, and confirm encrypted private restoration for the same account.
5. Repeat identical inputs and compare identical outputs.
6. Verify the seven primary result rows.
7. Change activity and verify only TDEE/derived macros change as expected.
8. Enter BP/lipid/date records and verify BMI/BMR/TDEE/macros/fibre/water do not change.
9. Verify missing, invalid, NaN-like, and out-of-range values are rejected.
10. Verify Chat Dokter Ami only reports future availability.
11. Verify existing Companion, Fifi/Fafa, Calendar, Treasury, and transaction flows remain operational.

## Limitations

- Fibre and water are available only for the two verified 19–29 AKG rows. All other groups truthfully show unavailable pending a verified full ruleset.
- Health Profile is local to the current browser/device and is not cross-device synchronized.
- This is a wellness calculation surface, not diagnosis, treatment, prescription, emergency service, or clinical outcome guarantee.
- Browser rendering, mobile layout, real IndexedDB persistence after reload, and account switching in a real session are **NOT RUN**.
- Chat Dokter Ami, human inbox, telephone, WhatsApp, voice, and diagnosis remain deferred.

## Rollback

Rollback parent is the current verified tree immediately before AMI-LOCAL-001/R1.

1. Restore `public/assets/focus-companion-phone.js` to SHA-256 `9a687ab434495bc6a4c3d58c7e824e301192eb21b31695839de1f984191bc54d`.
2. Restore `public/index.html` to SHA-256 `5105d099c6bb7adc831aa67e8656e102f1abec30c20e897d7727c694022e5914`.
3. Remove the three Ami JavaScript modules and `public/assets/companion-ami.css`.
4. Remove `tests/AMI_LOCAL_001_R1_harness.mjs` and `AMI_LOCAL_001_R1_QA.md`.
5. Re-run AMI/no-touch, WP01, COMP-MULTI, MEM-FIFI/corrective/import, AUTH-CORR-02, System Maintainer, CAL, and syntax gates.

No DB/RLS rollback is required.

Deployment: **NOT RUN**.
