# AMI-CLINIC-KB-002 — All Sources + Personal Health/Nutrition

**Tanggal:** 22 Agustus 2026  
**Status:** Candidate for Founder dry-run; NOT DEPLOYED

## Tujuan

1. Menyelesaikan pemasangan representasi runtime seluruh sumber Dokter Ami yang sudah disetujui sebelum deployment berikutnya.
2. Membuat Ami generic dapat membaca profil kesehatan terenkripsi milik user aktif secara read-only.
3. Menghasilkan interpretasi personal untuk IMT/kategori IMT, kebutuhan energi estimatif, dan perbandingan dengan AKG.
4. Menjaga source integrity, citation policy, quota local fallback, System Maintainer per-account controls, invitation, privacy, dan database/RLS.

## Perubahan utama

- Knowledge runtime diperluas menjadi **290 static entries** lintas fisiologi, anatomi/neuroanatomi, patofisiologi, penyakit dalam, infeksi/travel, hematologi, gizi, dan bahan kuliah.
- **24/24 sumber Founder** sudah direpresentasikan aktif; WHO ditambahkan sebagai referensi eksternal khusus klasifikasi IMT sehingga total registry **25**.
- AKG 2019 tetap menggunakan dataset terstruktur 21 kelompok umur/jenis kelamin.
- Ami generic membaca health profile account-scoped yang dienkripsi AES-GCM di IndexedDB.
- Personal context mencakup age, sex, weight, height, activity, serta bila tersedia tekanan darah dan profil lipid.
- BMI/IMT dihitung personal; adult category mengikuti referensi WHO. Pengguna <18 tahun tidak dipaksa ke cutoff dewasa.
- TDEE/BMR diperlakukan sebagai estimasi individual, sedangkan AKG diperlakukan sebagai acuan kelompok umur/jenis kelamin; keduanya tidak disamakan.
- Local knowledge fallback tetap berjalan saat Gemini 429/unavailable.

## File runtime terdampak

- `public/assets/companion-ami-knowledge.js`
- `public/assets/companion-ami-wellness-engine.js`
- `public/assets/companion-ami-ui.js`
- `public/assets/companion-ami-chat.js`
- `public/index.html`
- `worker/index.js`
- `public/assets/ami-clinic-kb/sources.json`
- `public/assets/ami-clinic-kb/install-progress.json`
- `public/assets/ami-clinic-kb/knowledge-physiology-core-002.json`
- `public/assets/ami-clinic-kb/knowledge-anatomy-neuro-nutrition-003.json`
- `public/assets/ami-clinic-kb/knowledge-pathophys-clinical-004.json`

## Database / RLS

Tidak berubah. Health profile tetap local/account-scoped; tidak ditambahkan ke database server.

## Rollback

Rollback ke full candidate `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1` sebelumnya. Tidak diperlukan rollback database karena tidak ada perubahan database/RLS.

## Deployment

Belum dilakukan. Jalankan `npm.cmd ci` lalu `npm.cmd run dry-run`; deploy hanya jika dry-run bersih dan Founder menyetujui.
