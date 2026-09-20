# AMI_OWNER_LIBRARY_RUNTIME_001A — Release Candidate

Tanggal: 2026-08-23
Status: IMPLEMENTED / LOCAL TARGETED QA PASS / PACKAGED / NOT DEPLOYED / NOT BASELINE

## Parent baseline
- Baseline resmi: `AI_PROVIDER_OBSERVABILITY_001E_R1`
- Parent ZIP: `HCMS_AI_PROVIDER_OBSERVABILITY_001E_R1_CANDIDATE_2026-08-23.zip`
- Parent SHA-256: `7578a6106faf9e107cd2ead38f58a92e38981ebe827e4e1737d175c43ec7bc3a`
- Live rollback Version ID: `9eddfd05-28ab-4021-8162-bb223f0f6f62`

## Tujuan
Mewiring pustaka milik Founder `AMI_OWNER_LIBRARY_JSON_001` sampai `JSON_007` ke runtime Dokter Ami tanpa mengubah source-of-truth canonical, tanpa memasukkan PDF asli, dan tanpa memuat seluruh corpus ke browser pada setiap pembukaan aplikasi.

## Hasil migrasi
- 7 paket canonical owner library.
- 136 sumber unik; exact duplicate lintas JSON_001–007: 0.
- 17.561 page records dimigrasikan.
- 28.021.802 karakter text-layer substantif dipertahankan.
- 3.822 halaman berstatus visual-dependent / visual extraction pending tetap ditandai; isi visual yang tidak tersedia sebagai text layer tidak diklaim.
- Registry Dokter Ami setelah wiring: 25 sumber lama + 136 owner sources = 161 sumber.

## Arsitektur runtime ringan
Corpus tidak di-fetch sekaligus. Runtime memakai:
1. `manifest.json` (~214 KB uncompressed) untuk metadata sumber.
2. 64 lexical term buckets yang dimuat hanya sesuai token query.
3. 1.526 shard teks; maksimal kandidat relevan saja yang di-fetch per query.
4. Page-level evidence dikirim ke provider maksimal sesuai evidence limit existing.

Seluruh corpus derived asset berukuran ~46 MB uncompressed di deployment, tetapi browser tidak mengunduh keseluruhannya secara eager. Full page text tetap tersedia on-demand agar isi canonical tidak dipangkas dari runtime source layer.

## Citation / provenance
Owner-library evidence mempunyai:
- `source_id`
- jenis sumber
- judul sumber
- edisi bila ada
- tahun bila ada
- penerbit/institusi bila ada
- nomor halaman PDF
- `source_provider: owner_library`

Mode sitasi existing tetap dihormati:
- Transparent: identitas owner source yang dipakai dapat ditampilkan lengkap.
- Hybrid: hanya kategori buku/atlas yang diizinkan policy existing.
- Generic: identitas spesifik disembunyikan.
- Off: provenance publik tidak ditampilkan.

## Safety / freshness
- Sumber hukum/etik/forensik lama diberi scope `historical_legal_reference_current_verification_required`.
- Sumber klinis lama pada query terapi/guideline/obat/vaksin diberi `education_current_verification_required`.
- Worker search sensitivity diperluas untuk topik hukum/peraturan/medikolegal agar pertanyaan current-state tidak hanya mengandalkan sumber historis.
- Halaman tanpa usable text layer tidak menghasilkan claim tekstual.

## File production yang berubah
- `public/assets/companion-ami-knowledge.js`
- `public/index.html`
- `worker/index.js`
- `public/assets/ami-owner-library-v1/**` (derived runtime assets baru)

Tidak ada perubahan pada:
- schema Neon/Supabase
- RLS
- auth/session
- owner-blind finance
- API keys/secrets
- provider policy/routing order
- telemetry 001E
- database migration

## Rollback
Hapus candidate ini dan restore exact baseline `AI_PROVIDER_OBSERVABILITY_001E_R1`. Untuk live rollback, gunakan deployment Version ID baseline `9eddfd05-28ab-4021-8162-bb223f0f6f62` sesuai prosedur Cloudflare yang berlaku.

## Deployment gate
Belum diizinkan mengklaim LIVE PASS. Artifact environment tidak menyelesaikan `npm ci` (timeout), sehingga `npm.cmd ci` dan `npm.cmd run dry-run` harus dijalankan di folder candidate pada Windows sebelum deploy.
