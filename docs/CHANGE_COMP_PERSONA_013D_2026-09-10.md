# CHANGE — COMP-PERSONA-013D

**Tanggal:** 2026-09-10  
**Status:** IMPLEMENTED IN MARATHON WORKTREE — FOCUSED QA PASS — NOT DEPLOYED  
**Parent teknis:** `ACMS_MEDIA_VOICE_IMPORT_013_STAGE_C_PERSONA_IMPORT_CANDIDATE_2026-09-10.zip`  
**Parent SHA-256:** `d3d9a632ef04203c4db6661ba54c4f8ee60dafc494090b7c3d70bf720fdb8df9`

## Founder intent

Fifi dan Fafa harus mempunyai identitas native sebagai diri mereka sendiri. Dalam percakapan normal mereka tidak boleh terus menjelaskan diri sebagai robot / AI companion / chatbot. Ketika pengguna membangun skenario percakapan, persona harus masuk secara natural dan mempertahankan adegan tanpa mengumumkan bahwa percakapan sedang melakukan roleplay. Imported conversation 013C tetap menjadi continuity evidence utama bila relevan.

## Fakta / root cause terverifikasi

1. `public/assets/companion-chat-personas.js` mendefinisikan Fifi dengan `nature: synthetic_acms_companion_persona` dan jawaban identitas lokal secara eksplisit berbunyi bahwa Fifi adalah Companion ACMS / bukan manusia / persona sintetik.
2. Fafa belum memiliki Persona Core native yang setara dengan Fifi.
3. Identity query Fifi diarahkan ke `LOCAL_AUTHORITATIVE`, sehingga provider conversation history tidak dapat mempertahankan identity in-scene pada turn identitas.
4. Worker persona prompt masih membuka persona sebagai “Companion ACMS dan asisten percakapan umum” serta belum mempunyai larangan eksplisit terhadap meta-announcement saat masuk skenario.

**Root Cause Confidence:** CONFIRMED.

## Implementasi

### `public/assets/companion-chat-personas.js`
- Persona version menjadi `comp-persona-013d-native-identity-v1`.
- Fifi `nature` menjadi `native_digital_persona`; default self-description berbicara sebagai Fifi dan tidak memimpin dengan label teknis.
- Menambahkan self-concept dan scene-continuity contract.
- Menambahkan `FAFA_CORE` yang terpisah dan eksplisit.
- Menambahkan `isNativeIdentityQuestion()` dengan regex yang sengaja tidak mengklasifikasikan frasa seperti “kamu apa saja yang bisa bantu?” sebagai identity query.
- Generic identity reply Fifi/Fafa tidak menyebut AI companion / robot / chatbot / synthetic persona.
- Explicit ontology question tetap jujur: bukan manusia, persona digital ACMS.
- Fifi relationship/principle core tetap dipertahankan.

### `public/assets/companion-fifi-generic-engine.js`
- Identity query tidak lagi ditangani pada `preparePersonalTurn()` sebagai jawaban fixed sebelum provider.
- Identity query diarahkan `PROVIDER_PREFERRED` dengan reason `native_persona_identity`, agar current conversation/scenario history dapat memengaruhi jawaban.
- Persona worldview selain identity tetap dapat memakai local canonical owner.
- Offline/local fallback tetap dapat memakai `answerCore()`.

### `public/assets/companion-chat.js`
- Menambahkan fallback deterministic khusus **identity only** untuk Fafa ketika provider tidak tersedia.
- Fallback tersebut tidak mengaktifkan general Fafa chat dan tidak melewati consent untuk arbitrary provider conversation.

### `worker/index.js`
- Fifi/Fafa prompt diubah menjadi native self-identity.
- Default prompt melarang pengenalan diri sebagai AI companion / robot / chatbot / model / generic assistant.
- Explicit ontology question tetap wajib dijawab jujur.
- Menambahkan `NATIVE PERSONA IDENTITY 013D` contract.
- Menambahkan `SEAMLESS SCENE CONTINUITY 013D`: masuk langsung in-scene, tanpa meta-announcement, bertahan lintas turn sampai user keluar / konteks berubah.
- Larangan mengaku sebagai manusia nyata atau source person tetap eksplisit.
- 013C imported-memory precedence, protected identity, tool truth, safety, dan security contracts dipertahankan.

### `public/index.html`
- Menambahkan cache-bust `persona=013d` hanya pada tiga browser module yang berubah agar final deployment tidak berisiko memakai persona script lama dari cache.

## Tidak diubah

- Supabase URL/key, Auth, registration, login, Referral, Payment.
- Database schema / RLS / owner-blind / Privacy Vault / PIN / Personal Key.
- Dokter Ami persona dan medical evidence architecture.
- Media upload/STT owner 013A/013B.
- 013C encrypted imported-chat storage architecture.
- Hosting/deployment configuration.
- No deployment.

## Maintainability Health Gate

- Canonical ownership: 3/3
- Traceability: 3/3
- Coupling: 2/3
- Testability: 3/3
- State clarity: 3/3
- Asset/cache/build integrity: 3/3
- Regression history: 2/3

**Score: 19/21 — GREEN**  
**Canonical Owner Confidence:** HIGH  
**Readability Blocker:** NO  
**Refactor Required:** NO  
**Technical Debt Impact:** LOW

## Risiko

- Provider interpretation of “in-scene” behavior still requires real runtime/browser QA after deployment; static/system contract is not equivalent to provider runtime proof.
- Fafa remains provider-dependent for general reasoning; only native identity has local deterministic fallback in this stage.

## Rollback

Restore exact Stage C parent:

`ACMS_MEDIA_VOICE_IMPORT_013_STAGE_C_PERSONA_IMPORT_CANDIDATE_2026-09-10.zip`

SHA-256:

`d3d9a632ef04203c4db6661ba54c4f8ee60dafc494090b7c3d70bf720fdb8df9`

No database/storage rollback is required.
