# Encephalon PDF Reader 018 — catatan rilis

Tanggal: 17 Oktober 2026 (Asia/Jakarta)
Produksi: https://mahasiswa.arborvitae.workers.dev
Worker: mahasiswa
Deployment ID: 6873a206-8e40-48dc-82a4-174b83bd05ba
Version ID: 28453bf0-49a6-4727-bc47-3350d4fd2329 (100%)
Commit kode saat deploy: d2e6b5f2d21d40f189624438a0ddaad60b89d55c
PR: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/100

## Penyebab dan perbaikan

Sebelum rilis, modul PDF.js dan worker pada URL produksi mengembalikan HTTP 404, tanpa body maupun MIME JavaScript. Kegagalan impor JavaScript menyebabkan TYPEERROR di PDFJS_MODULE sebelum pembacaan PDF dimulai. Direktori runtime PDF.js diabaikan Git dan deployment PowerShell sebelumnya tidak menjalankan skrip penyiap aset.

Wrangler sekarang menjalankan penyiapan dan verifikasi checksum keenam aset PDF.js sebelum deploy. Reader menggunakan runtime query library-004, melaporkan 404/MIME/versi/worker dengan diagnostics tanpa token atau URL sumber, dan mempertahankan retry terbatas. Unduhan offline baru harus memiliki ukuran, header, dan penanda akhir PDF yang valid sebelum completed; salinan offline valid tetap dipertahankan bila sumber berubah ukuran.

Google Drive tetap sumber asli Sobotta. Metadata Sobotta setelah deploy masih menunjukkan provider google_drive dan 139595209 byte. Tidak ada buku yang dihapus, diimpor ulang, atau dipindahkan ke R2.

## Validasi

Lokal lulus: PDF.js asli dengan worker dan decoder JPX di CSP ketat; desktop dan emulasi Pixel 7 membaca PDF sintetis 133 MiB melalui Range (dua request, total sekitar 525 KiB sebelum halaman pertama), navigasi, pencarian, zoom, putus jaringan browser setelah 16 MiB penyimpanan offline, resume hingga selesai, reload dan buka offline. Tes gateway 206/200/416, offline integrity, reader contract, 58 tes connector, syntax checks dan Wrangler dry-run juga lulus. Bukti lengkap: docs/qa/PDF_RUNTIME_018_final_local.json.

Produksi lulus: root, reader, offline script, manifest, modul PDF.js, worker, dan decoder merespons 200. Modul dan worker diuji pada URL versioned library-004 yang digunakan reader, dengan MIME text/javascript dan SHA-256 cocok dengan file pinned. CSP memuat script-src 'self' dan worker-src 'self' blob:, tanpa unsafe-eval. Endpoint PDF tanpa sesi dan /mcp tanpa sesi mengembalikan 401. Cloudflare deployments list menunjukkan versi baru aktif 100%. Plugin Arbor Vitae masih membaca runtime dan metadata sumber Sobotta setelah rilis. Selama pengamatan singkat tail berfilter error tidak ada event error yang muncul; ini bukan audit log jangka panjang. Bukti HTTP: docs/qa/PDF_RUNTIME_018_production.json.

## Batasan

GitHub Actions run 39006537257 dan rerun attempt 2 gagal sebelum langkah job apa pun muncul; GitHub tidak menyediakan steps/logs sehingga sebabnya belum dapat dipastikan. CI belum lulus dan PR tetap draft; jangan klaim sudah merged. Ini memerlukan pemeriksaan status Actions di akun/repo atau platform GitHub.

Browser produksi tidak dapat diotomasi karena saved user permission memblokir akses ke mahasiswa.arborvitae.workers.dev; jangan lewatkan kebijakan itu dengan browser lain atau CDP. Keberhasilan membuka Sobotta asli di browser produksi dan pengujian Android fisik belum dapat dikonfirmasi. Emulasi dan metadata Google Drive bukan pengganti verifikasi tersebut.

Rollback baseline sebelum rilis: deployment 3aa4c66c-ad62-432a-98d8-7fe12efe8d59, version 11948124-9039-4c7d-a2cd-66dea2d3c690. Baseline tersebut masih mengandung masalah aset PDF.js yang hilang; rollback hanya bila regresi produksi serius ditemukan.
