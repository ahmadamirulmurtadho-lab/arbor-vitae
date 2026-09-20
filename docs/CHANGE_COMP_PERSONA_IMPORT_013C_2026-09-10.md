# CHANGE — COMP-PERSONA-IMPORT-013C

**Tanggal:** 2026-09-10  
**Status:** IMPLEMENTED IN MARATHON WORKTREE — NOT DEPLOYED  
**Parent teknis:** `ACMS_MEDIA_VOICE_IMPORT_013_STAGE_B_VOICE_TRANSCRIPT_CANDIDATE_2026-09-09.zip`  
**Parent SHA-256:** `40bb110749ef237836e7ebfcffa18a9beb92b2e54fc2bdbddd2b783e9df0f102`

## Tujuan Founder

Import chat Fifi/Fafa harus dipahami sebagai **riwayat percakapan nyata sebelumnya**, bukan sekadar bahan canonical atau ringkasan persona. Riwayat itu harus memperhalus continuity percakapan, memprioritaskan bahasa yang benar-benar pernah dipakai, dan dapat mempertahankan respons exact/near-exact ketika konteks baru sangat mirip dan respons lama masih relevan.

## Masalah terverifikasi

1. Import user sebelumnya secara eksplisit diarahkan hanya ke Fifi.
2. Adapter tidak mengenali Fafa sebagai assistant target dan hard-code pair persona ke Fifi.
3. Retriever imported memory hanya berjalan untuk Fifi.
4. Pemilihan imported pair memakai random/fair-source behavior, sehingga contoh historis paling relevan tidak selalu menang.
5. Ketika imported context dipakai, canonical Fifi style masih ditambahkan sehingga dapat menimpa bahasa imported conversation.
6. Tidak ada kontrak provider eksplisit bahwa imported history adalah continuity precedent dan bahwa fakta temporal lama tidak boleh diputar ulang sebagai keadaan saat ini.

## Perubahan

### `public/assets/companion-canonical-memory-import-adapters.js`
- Menambahkan target persona Fifi/Fafa.
- Mengenali label `Fafa` sebagai assistant ketika target Fafa dipilih.
- Mempertahankan nama participant manusia sebagai sisi user pada transcript yang sesuai.
- Source/pair ID menjadi persona-aware.
- Menandai source sebagai `continuity_role: prior_real_conversation`.

### `public/assets/companion-memory-importer.js`
- Import kini dapat ditargetkan ke Fifi **atau** Fafa.
- Same file dapat disimpan terpisah untuk kedua persona.
- Re-import hanya mengganti source untuk persona yang sama.
- Raw source tetap mengikuti encrypted/account-scoped local canonical store; tidak dibuat endpoint upload server baru.

### `public/assets/companion-memory-retriever.js`
- Imported conversation retrieval berlaku untuk Fifi dan Fafa.
- Random fairness untuk imported conversation diganti deterministic relevance priority.
- Exact/near-exact prompt dapat memakai historical reply exact ketika aman dan masih cocok.
- Contextual match membawa contoh percakapan asli ke provider context tanpa memaksa exact reply.
- Bila tidak ada topic match kuat, imported style samples masih dapat memberi language/personality continuity sebelum canonical fallback.
- Runtime intents/hard safety tetap memiliki precedence.

### `public/assets/companion-chat.js`
- Ketika memory layer berasal dari `user_imported_conversation`, default canonical Fifi style tidak lagi ditambahkan sebagai rule yang berpotensi menimpa imported style.

### `worker/index.js`
- Provider contract memperlakukan imported samples sebagai prior real conversations untuk continuity.
- Imported vocabulary, slang, greetings, mixed language, rhythm, humor, emoji, response length, dan relationship pattern diprioritaskan terhadap canonical style.
- Exact/near-exact wording boleh dipertahankan jika prompt sangat mirip dan reply lama masih sesuai.
- Fakta lokasi/status/waktu lama tidak boleh direplay sebagai fakta saat ini.
- Hard safety, current user instruction, dan current runtime/tool truth tetap menang.

### `public/index.html`
- Menambahkan pilihan target import `Fifi` atau `Fafa`.
- Copy import diperjelas sebagai riwayat chat nyata dan canonical sebagai fallback.

## Tidak diubah

- Native Persona Identity / seamless roleplay (`013D`) belum diimplementasikan.
- Login / pembuatan akun / Auth / Referral / Payment tidak diubah.
- Performance 012 staging tidak diubah.
- Dokter Ami tidak menerima imported Fifi/Fafa persona.
- Tidak ada migrasi database/RLS.
- Tidak ada deployment.

## Risiko dan mitigasi

- **Risiko stale fact replay:** ditahan oleh provider contract yang melarang imported temporal/location/status fact menjadi current truth.
- **Risiko cross-persona leak:** source, pair, retrieval, dan replacement dibuat persona-targeted; deterministic tests memverifikasi isolasi dua arah.
- **Risiko canonical overwrite:** canonical style menjadi fallback ketika imported context tersedia.
- **Risiko unsafe instruction injection dari file:** imported chat diperlakukan sebagai DATA/context, bukan system instruction.

## Rollback

Pulihkan exact Stage B parent:

`ACMS_MEDIA_VOICE_IMPORT_013_STAGE_B_VOICE_TRANSCRIPT_CANDIDATE_2026-09-09.zip`

SHA-256:

`40bb110749ef237836e7ebfcffa18a9beb92b2e54fc2bdbddd2b783e9df0f102`

Tidak diperlukan rollback database/storage server.
