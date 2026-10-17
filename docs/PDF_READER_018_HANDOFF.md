# Serah terima Encephalon PDF Reader — 17 Oktober 2026

## Prompt untuk GPT penerus

Lanjutkan implementasi yang sudah ada, jangan mulai ulang. Bertindak sebagai engineer Arbor Vitae dan selesaikan perbaikan PDF Reader sampai deployment produksi dan verifikasi nyata, sejauh akses dan kebijakan platform memungkinkan. Jika sesi GPT tidak memiliki terminal atau akses GitHub/Cloudflare, nyatakan keterbatasan itu; jangan mengaku telah menjalankan tes atau deploy.

Repository: ahmadamirulmurtadho-lab/arbor-vitae
Branch pekerjaan: fix/encephalon-pdf-reader-018
Base: fix/finance-pairing-014, commit 9a4529bcf665a6ecb70697665543cfa79621d6db
Produksi: https://mahasiswa.arborvitae.workers.dev
Worker produksi: mahasiswa
Konfigurasi resmi untuk target ini: wrangler.mahasiswa.jsonc

Pengguna sudah memberikan izin investigasi, perubahan, tes, commit, PR, merge dan deployment terkait PDF Reader, tanpa konfirmasi berulang. Tetap patuhi branch protection dan kebijakan platform. Fokus hanya Encephalon/PDF; jangan mengubah Finance, Thalamus atau Connect.

## Status yang harus dipahami

**Perubahan ini sudah dideploy ke Worker mahasiswa. Status terkini dan batas verifikasi ada di docs/PDF_READER_018_RELEASE.md. Bagian lain dokumen ini merekam konteks serah terima sebelum rilis.**
Jangan menyimpulkan deployment berhasil dari hasil dry-run. Tidak ada CI terbaru yang telah dipastikan lulus.

Seluruh 20 file perubahan disimpan pada commit 08107c9975adcce089f5961b5e09d1197c261542 dan draft PR https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/100. Catatan ini kemudian diperbarui dalam commit dokumentasi lanjutan.

Setelah PR dibuat, workflow Encephalon PDF Reader benar-benar terpicu dan berakhir failure: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/actions/runs/39006537257 (job pdf-reader 117320048841). Respons GitHub tidak menyediakan steps/logs pada job tersebut. Penyebab platform atau kode belum dapat dipastikan; jangan menyebut CI lulus atau mengasumsikan alasan billing. Workflow benchmark dan connector lain pada commit yang sama juga failure.

Rerun workflow (attempt 2) juga failure tanpa steps/logs: job 117335737812. Pemeriksaan lokal pada 17 Oktober 2026 pukul sekitar 14.00 WIB berhasil menjalankan tes akhir PDF_RUNTIME_018_browser.cjs sampai PASS; bukti ada pada docs/qa/PDF_RUNTIME_018_final_local.json. Tes ini menggunakan pemutusan jaringan Chromium sungguhan, kemudian melanjutkan unduhan offline dan membuka kembali salinannya di desktop serta emulasi Pixel 7. Keterbatasan CI masih perlu ditindaklanjuti.

### Akar masalah terbukti

Sebelum perbaikan, request produksi ke kedua URL berikut mengembalikan HTTP 404, body 0 byte, tanpa MIME JavaScript:

- /assets/vendor/pdfjs/pdf.min.mjs?v=5.6.205&runtime=library-003
- /assets/vendor/pdfjs/pdf.worker.min.mjs?v=5.6.205&runtime=library-003

Reader sendiri tersedia (arbor-document-reader-033). Dynamic import gagal dengan TypeError sebelum PDF diambil, cocok dengan stage=PDFJS_MODULE, TYPEERROR, UNCLASSIFIED_ERROR, bytes=0. Reproduksi lokal dengan browser nyata dan reader baseline juga menghasilkan native error "Failed to fetch dynamically imported module".

Direktori public/assets/vendor/pdfjs diabaikan Git. CI lama menyiapkannya, sedangkan deployment PowerShell sebelumnya melewatkan scripts/prepare-pdfjs-runtime.mjs. Ini kegagalan pengemasan aset; belum ada bukti bahwa Google Drive/R2 merupakan penyebab utama.

Jangan mengubah versi browser PDF.js secara spekulatif. Browser runtime dipatok 5.6.205; dependency npm pdfjs-dist 6.4.299 memiliki penggunaan server yang terpisah.

### Implementasi sudah disimpan pada branch ini

- wrangler.mahasiswa.jsonc: custom build wajib menjalankan prepare dan check runtime, termasuk saat deploy langsung lewat PowerShell.
- scripts/pdfjs-runtime-config.mjs: versi, daftar enam aset dan SHA-256 yang dipatok; verifikasi file, manifest dan versi reader.
- scripts/prepare-pdfjs-runtime.mjs: menggunakan cache hanya jika valid, fetch terbatas dengan timeout, verifikasi checksum, staging sementara, manifest ditulis terakhir.
- scripts/check-pdfjs-runtime.mjs: release guard gagal bila aset hilang/rusak/tidak cocok.
- public/assets/arbor-document-reader.js: build arbor-document-reader-034, runtime library-004 untuk menghindari cache ESM build lama; klasifikasi 404/MIME/versi/worker; tetap satu retry modul dan dua percobaan streaming; diagnostics tambahan versi, worker, status HTTP, provider, progress byte, offline, pesan dan stack yang disanitasi.
- public/assets/arbor-library-offline.js: unduhan baru membutuhkan ukuran tepat, header PDF dan EOF sebelum completed; salinan offline lama tetap kompatibel; sumber yang berubah ukuran tidak menghapus salinan completed yang masih valid; completed mendapat state ready.
- worker/learning-library-source.js dan public/assets/app.js: HEAD menyampaikan enum provider aman ke diagnostics; tidak menampilkan source URL/token.
- public/index.html: cache-busting khusus reader/offline reliability=018.
- Tests dan workflow .github/workflows/encephalon-pdf-reader.yml: runtime guard, proxy Range dan browser PDF.js asli; tes lama diperbarui untuk Chrome terpasang melalui CHROMIUM_PATH.

Tidak ada perubahan database, metadata buku, autentikasi atau impor ulang koleksi.

## Hasil pengujian yang benar-benar dijalankan

Lulus:

1. Build guard menolak aset hilang, terpotong, worker yang dimodifikasi dan manifest versi salah.
2. Gateway Google Drive dengan mock upstream: HEAD/provider, 206/Content-Range tepat, penolakan 200 yang mengabaikan Range, 416, Content-Range keliru, HTML login, dan network error.
3. Tes existing reader contract/open, batas sumber 1 GiB, bounded full-buffer, ownership, dan abort.
4. PDF_JPX_DECODER_039_browser.cjs: PDF.js asli, worker dan decoder JS; CSP ketat tanpa unsafe-eval; warna benar-benar tergambar, blank page valid, decoder hilang menjadi error, optional image tersembunyi.
5. PDF_READER_RELIABILITY_039A_browser.cjs: render/error/cancel/privasi diagnostics dan render valid 31,5 detik.
6. PDF_OFFLINE_BEFORE_PAINT_040_browser.cjs: OPFS asli, pause/resume, cancel/cleanup, antrean, quota error, ukuran >100 MiB, tanpa whole-file buffer.
7. ENCEPHALON_OFFLINE_BOOKS_001_runtime.mjs: resume 16 MiB, reopen local range, perubahan sumber mempertahankan copy valid, missing EOF tidak menjadi completed.
8. npm run test:connector: 58 lulus, 0 gagal.
9. Wrangler dry-run target mahasiswa lulus, custom build guard berjalan, binding yang relevan tetap ada.
10. Versi awal PDF_RUNTIME_018_browser.cjs lulus desktop dan Pixel 7 emulation: PDF kecil, pencarian, zoom, navigasi, PDF sintetis 133 MiB (139461573 byte), dua Range request ~525253 byte untuk pembukaan awal, offline dari 16 MiB sampai selesai dan reopen setelah reload tanpa jaringan. Pada versi tes ini gangguan jaringan diinjeksi sebagai TypeError. Bukti disimpan sebagai docs/qa/PDF_RUNTIME_018_pre_network_change.json, **bukan hasil final setelah perubahan tes berikutnya**.

Belum lulus ulang / harus dilanjutkan:

- Tes browser kemudian diperkuat menggunakan context.setOffline(true) untuk putus jaringan nyata dan menambahkan cache import build sebelumnya.
- Versi akhir PDF_RUNTIME_018_browser.cjs kini lulus pada desktop dan emulasi Pixel 7. Ruang kosong pulih menjadi sekitar 365 MB setelah proses browser lama selesai; tidak ada data pengguna yang dihapus.
- Semua lima tes Node yang relevan lulus ulang; node --check reader, offline, app, dan worker juga lulus.
- Tidak tersedia script lint/typecheck terpisah dalam package.json; proyek ini JS. Jalankan node --check untuk berkas yang berubah dan build Wrangler.

## Sobotta dan batas pengujian

Plugin Arbor Vitae pada akun Amirul mengonfirmasi:

- Sobotta Anatomi: fd5ef7a9-c58d-42cc-883b-eab5642bb645
- Source provider: google_drive, configured=true
- total_bytes: 139595209
- source updated_at: 2026-10-03T15:04:10.105Z

Itu hanya konfirmasi metadata/sumber; **bukan bukti Sobotta berhasil dirender**. Pembukaan Sobotta asli di browser akun pengguna belum dilakukan.

Android yang diuji adalah emulasi Pixel 7 di Chromium desktop, bukan perangkat Android fisik.

Browser produksi diblokir oleh saved user permission:
"Browser use cannot access https://mahasiswa.arborvitae.workers.dev because the user has a saved preference that blocks it."
Jangan bypass lewat raw CDP, browser alternatif, proxy halaman, atau cara lain. Verifikasi HTTP aset/API melalui CLI adalah alternatif yang lebih terbatas; itu tidak membuktikan pembukaan buku di browser. Jika perlu browser produksi, pengguna harus mengubah preferensi blokir sendiri.

Tidak ada tool plugin yang tersedia untuk mengembalikan PDF bytes/halaman buku asli. Jangan mengekstrak JWT/cookie dari profil browser atau mencoba memalsukan autentikasi.

## Langkah selanjutnya

1. Baca AGENTS.md dan skill antislop yang diwajibkan repo. Preserve identity, tanpa redesign.
2. Periksa branch ini dan catatan uji; cek status Git/deploy terbaru agar tidak menimpa pekerjaan setelah serah terima.
3. Atasi keterbatasan ruang fixture dengan aman, review kode, jalankan tes akhir.
4. Jalankan CI PDF Reader; laporkan bila GitHub Actions ditolak platform. Jangan melewati branch protection.
5. Publikasikan commit/PR lanjutan, merge sesuai kebijakan. Branch ini bertumpu pada source produksi PR #99, bukan otomatis main. Jangan merge pekerjaan lain tanpa kebutuhan.
6. Deploy dari checkout commit tervalidasi:
   npm run deploy:production
   atau npx wrangler deploy --config wrangler.mahasiswa.jsonc --keep-vars
   Custom build harus tampak berjalan dan keenam runtime assets harus masuk upload.
7. Verifikasi produksi: website 200, reader034/library004 aktif, module dan worker 200 MIME JavaScript, hash runtime cocok; decoder/manifest tersedia, CSP terjaga; cek deployment/version aktif dan log Cloudflare tanpa mencetak credentials.
8. Uji PDF sumber sah dan Sobotta bila akses didapat; ulangi offline/Range desktop dan Android. Jangan klaim kasus yang tidak dapat dijalankan.
9. Jika regresi serius, rollback sesuai prosedur Cloudflare dan verifikasi layanan. Baseline sebelum task:
   version 11948124-9039-4c7d-a2cd-66dea2d3c690,
   deployment 3aa4c66c-ad62-432a-98d8-7fe12efe8d59.
   Baseline sendiri mengalami missing PDF.js assets, jadi rollback ke sana tidak menyelesaikan P0; pertimbangkan kebutuhan memperbaiki aset pada release pemulihan.

Contoh tes lokal PowerShell:

    $env:CHROMIUM_PATH='C:\Program Files\Google\Chrome\Application\chrome.exe'
    node scripts/prepare-pdfjs-runtime.mjs
    node scripts/check-pdfjs-runtime.mjs
    node --test tests/PDF_RUNTIME_018_build.mjs tests/PDF_RUNTIME_018_range.mjs tests/ENCEPHALON_OFFLINE_BOOKS_001_runtime.mjs tests/ENCEPHALON_READER_contract.mjs tests/ENCEPHALON_READER_OPEN_runtime.mjs
    node tests/PDF_RUNTIME_018_browser.cjs
    node tests/PDF_JPX_DECODER_039_browser.cjs
    node tests/PDF_READER_RELIABILITY_039A_browser.cjs
    node tests/PDF_OFFLINE_BEFORE_PAINT_040_browser.cjs
    npm run test:connector
    npx wrangler deploy --config wrangler.mahasiswa.jsonc --dry-run --outdir qa-local/worker-build

Tes baseline menggunakan git show commit 9a4529...; clone/fetch harus memuat commit tersebut. CI baru menggunakan fetch-depth: 0.

PERINGATAN TARGET: scripts/verify-reader-public-release.mjs dan workflow CI/CD lama mengandung URL legacy acms-companion-neon-preview.acmsreports.workers.dev. Jangan gunakan sebagai bukti deploy mahasiswa tanpa memperbaiki/parameterisasi target.

## Lingkungan lokal lama (opsional)

Worktree pekerjaan:
C:\Users\Infinix\Documents\Codex\2026-10-16\referenced-chatgpt-conversation-this-is-an\work\arbor-vitae-pdf-reader

node_modules adalah junction ke worktree lama, bukan file yang harus diunggah GitHub. Gunakan npm ci pada clone baru. Runtime PDF.js tetap generated/ignored, sengaja disiapkan build; jangan memaksa commit seluruh node_modules/vendor.

Remote origin lokal menunjuk repo lokal lain. Push harus menyebut URL GitHub yang benar atau memakai connector GitHub; jangan mendorong origin tersebut.

## Laporan akhir yang diharapkan

Ringkas dalam bahasa Indonesia: root cause+bukti, files changed, fix, hasil tes (termasuk batas Android emulasi/Sobotta/CI), branch+commit+PR, deployment target+URL+version, verifikasi pascadeploy dan risiko tersisa. Nyatakan belum selesai jika kriteria penting belum terverifikasi.
