# LANG_CAPITALIZATION_001 — QA & Change Record

**Tanggal:** 22 Agustus 2026  
**Parent:** `ACMS_HCMS_UX_INLINE_EDIT_001_CANDIDATE_2026-08-22.zip`  
**Parent SHA-256:** `a073028be7fff4fab659937c3ffc13250b7e8bf39d1e76ea5af3d736824f81ce`

## Tujuan
Menormalkan kapitalisasi copy UI bahasa Indonesia secara kontekstual tanpa redesign, tanpa perubahan alur, dan tanpa perubahan database/RLS/auth/invitation.

## Kaidah yang dipakai
- **Sentence case** untuk tombol, label form, status, opsi jenis transaksi, dan kalimat biasa.
- **Nama khusus/brand/fitur** tetap dipertahankan: ACMS, Focus First, Fifi, Fafa, Dokter Ami, Gemini, Recovery Key, Personal Key, Owner-Blind, System Maintainer, dan nama produk/brand lain.
- Teks yang diketik pengguna tidak diubah otomatis.
- Tidak dilakukan lowercasing massal; perubahan dibuat berdasarkan konteks UI.

## Contoh koreksi
- `Konfirmasi Sandi baru` → `Konfirmasi sandi baru`
- `Belum Ada Catatan` → `Belum ada catatan`
- `Kas Bersih` → `Kas bersih` pada label metrik
- `Saldo Awal, Pemasukan, Pengeluaran, Kas Bersih` → `Saldo awal, pemasukan, pengeluaran, kas bersih` di dalam kalimat
- `Transfer Masuk` → `Transfer masuk`
- `Perubahan Nilai Investasi` → `Perubahan nilai investasi`
- `Sandi Administrator` → `Sandi administrator`
- `Simpan Login` → `Simpan login`
- `Izin Ditolak — Atur di Browser` → `Izin ditolak — atur di browser`
- `Aktifkan Chat Dokter Ami` → `Aktifkan chat Dokter Ami`

## Dampak teknis
- 21 file runtime publik dimodifikasi hanya pada copy/string dan cache-bust pada `index.html`.
- 1 harness baru ditambahkan: `tests/LANG_CAPITALIZATION_001_harness.mjs`.
- **Tidak ada CSS yang diubah.** Layout, geometri, Times New Roman, responsive behavior, dan print CSS tidak disentuh.
- **Database tree byte-identical** terhadap parent.
- **Worker tree byte-identical** terhadap parent.
- `public/assets/invite-password.js` tetap SHA-256 `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.

## QA
### Targeted capitalization harness
`LANG_CAPITALIZATION_001`: **21/21 PASS**

### Syntax
Seluruh JavaScript yang diubah: **NODE --check PASS**.

### Regression harness yang dijalankan
- `INLINE_PERSONALIZATION_EDIT_001`: **21/21 PASS**
- `UX_CLASSIC_PERSONA_001`: **18/18 PASS**
- `TREASURY_SLIDE_HEADER_CLEANUP_001`: **13/13 PASS**
- `CAPABILITY_UNBLOCK_001`: **PASS**
- `CORR_CAL_001_R1`: **21/21 PASS**
- `COMP_MUSIC_001`: **26/26 PASS**
- `AUTH_CORR_02`: **PASS**
- `WP_01`: **32/32 PASS**
- `COMP_MULTI_001`: **53/53 PASS**

### Known stale harness
`AMI_LOCAL_001_R1` melaporkan **38/39** karena assertion hash historis `companion-fifi-generic-engine.js`. Assertion yang sama sudah **FAIL pada parent sebelum patch ini** karena file tersebut telah berubah pada update persona sebelumnya. Seluruh 38 pemeriksaan Ami lainnya PASS. Status: **STALE ASSERTION / bukan regresi LANG_CAPITALIZATION_001**.

## Dry-run Cloudflare
`npm ci` pada sandbox ini tidak selesai sebelum timeout, sehingga `npm run dry-run` **belum dijalankan di sandbox**. Tidak ada klaim dry-run/deployment PASS. Dry-run tetap harus dilakukan di mesin Founder sebelum deploy.

## Risiko
- Risiko fungsional rendah karena perubahan hanya pada copy/string.
- Risiko utama adalah test lama yang membandingkan teks/hashes literal. Cache-bust `langcaps=001` ditambahkan pada semua runtime asset yang diubah agar browser mengambil versi baru.
- Tidak ada perubahan ke parser pola perintah; regex intent tetap tidak diubah.

## Cara uji runtime
1. Login dan buka seluruh tab utama.
2. Periksa kapitalisasi menu, tombol, form, status, jenis transaksi, Dashboard, Companion, dan System Maintainer.
3. Pastikan nama khusus tetap benar: Focus First, Dokter Ami, Fifi/Fafa, Gemini, Recovery Key, System Maintainer.
4. Uji inline-edit dari parent masih berfungsi.
5. Uji satu pencatatan transaksi dan satu query Fifi agar label jenis transaksi tetap tampil normal.
6. Uji desktop dan mobile untuk memastikan copy yang berubah tidak menyebabkan clipping.

## Rollback
Deploy kembali exact parent `ACMS_HCMS_UX_INLINE_EDIT_001_CANDIDATE_2026-08-22.zip` SHA-256 `a073028be7fff4fab659937c3ffc13250b7e8bf39d1e76ea5af3d736824f81ce`.
