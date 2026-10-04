# Encephalon cover preview 038

Tanggal: 2026-10-04  
Baseline: `5954394f7d77b7af01002364142774df2861cb50`  
Status: kandidat, belum dideploy

## Temuan produksi yang disanitasi

- Katalog Neon memuat 22 buku published dan seluruhnya mempunyai record sumber privat yang cocok di Cloudflare R2.
- Seluruh 22 sumber menggunakan Google Drive. Pemeriksaan byte awal, byte akhir, ukuran, `HTTP 206`, `Content-Range`, tanda tangan PDF, dan trailer PDF lulus 22/22.
- Pemeriksaan ini membuktikan struktur dasar dan keterbacaan sumber, bukan integritas setiap halaman.
- Sebelas buku mempunyai cover tersimpan dan objeknya tersedia; sebelas lainnya memang belum mempunyai versi cover.
- Jalur PDF.js dapat membutuhkan banyak perjalanan Range untuk merender halaman pertama pada PDF yang tidak linear. Memperbesar chunk secara umum meningkatkan transfer dan tidak konsisten mempercepat hasil.
- Thumbnail halaman pertama Google Drive tersedia pada 12/22 sumber yang diaudit dalam sekitar 0,6–1,9 detik. Enam di antaranya merupakan buku yang belum mempunyai cover. Sepuluh sumber mengembalikan thumbnail tidak tersedia dan tetap memerlukan PDF.js.

## Perubahan

| ID | Area | Masalah | Perubahan | Risiko dan mitigasi |
|---|---|---|---|---|
| PERF-PDF-038 | Preview halaman 1 | PDF.js melakukan banyak Range request sebelum preview terlihat | Preview Drive halaman 1 mencoba thumbnail server-side terlebih dahulu, lalu mengubahnya menjadi WebP 600 px di browser | Thumbnail tidak selalu tersedia; fallback PDF.js tetap dipertahankan |
| SEC-PDF-038 | Privasi sumber | Browser tidak boleh menerima Drive ID | Worker membaca locator privat dan mengembalikan hanya byte gambar melalui tiket preview milik actor | Endpoint memerlukan sesi, capability tambah buku, origin yang sama, tiket actor, dan masa berlaku |
| REL-PDF-038 | Batas sumber daya | Respons gambar upstream dapat salah atau terlalu besar | MIME, signature, dan batas 2 MiB diperiksa sebelum diteruskan | Respons gagal diperlakukan sebagai fast-path tidak tersedia |

## Dampak

- Database/RLS: tidak ada perubahan.
- Cloudflare R2: format sumber dan cover tetap sama.
- Cover manual: tidak diubah atau ditimpa.
- Halaman selain halaman 1: tetap dirender oleh PDF.js.
- PDF Reader dan hak owner/admin: tidak berubah.

## Pengujian dan rollback

Uji kandidat mencakup transport thumbnail berbatas, 404/MIME/signature/ukuran salah, isolasi actor, strict Range fallback, konversi browser ke WebP, dan jalur PDF.js ketika thumbnail tidak tersedia. Rollback mengembalikan file frontend/Worker dan pengenal cache ke baseline; tidak ada rollback database atau penghapusan sumber/cover.
