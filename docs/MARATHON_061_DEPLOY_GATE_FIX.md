# Perbaikan pengujian deploy 061 setelah ECONNRESET

Tanggal: 22 Oktober 2026. Baseline kandidat: `7c4e149a0159288c4911a7e449b1fc465990865d`. Build aplikasi tetap `ARBOR-MARATHON-061-RC1`.

## Bukti

Screenshot Windows menunjukkan 84 tes lulus dan satu tes gagal. Tes `LEARNING_LESSONS_054_workerd.mjs` gagal pada permintaan publikasi HTML setelah pengiriman bagian unggahan, melalui `Miniflare.dispatchFetch`/Undici, dengan `read ECONNRESET`. `Deploy-ArborFinal.ps1` berhenti sebelum perintah Wrangler deploy. Tidak ada bukti penolakan otorisasi, validasi keamanan HTML, atau perubahan produksi pada pesan tersebut.

Versi tes sebelumnya lulus saat dijalankan sendiri pada lingkungan Linux sesi ini (13,46 detik). Itu tidak membuktikan penyebab reset pada mesin Windows. Hasil lokal sebelumnya juga tidak cukup untuk menyebut masalah Windows selesai.

## Perubahan terbatas

- Workflow resmi sekarang menjalankan suite sumber/kelas/recovery terlebih dahulu, kemudian tes HTML 200 MiB dalam proses Node tersendiri dengan concurrency 1. Tes besar tetap wajib; tidak ada flag skip, pass tersimpan, penurunan ukuran, atau retry otomatis yang menyembunyikan kegagalan.
- Tes mengakses server HTTP workerd lokal melalui koneksi baru `127.0.0.1` menggunakan klien HTTP Node. Ini menghindari adapter/pool `Miniflare.dispatchFetch` yang tampil pada stack kegagalan, sambil tetap menjalankan handler produksi dan penyimpanan R2 Miniflare yang sama.
- Penyimpanan emulator dan runtime ditempatkan dalam direktori temporer unik yang dimiliki tes. Tes memeriksa minimal 1 GiB ruang kosong pada drive temporer dan membersihkan hanya direktori miliknya setelah runtime dihentikan. Wrapper Windows tetap mengarahkan TEMP/TMP ke development cache drive D.
- Log menunjukkan platform/versi Node, drive temporer, ruang tersedia, tahap upload setiap lima bagian, publikasi, pembacaan kembali, dan verifikasi SHA256. Jika gagal, exception menyertakan tahap dan kode penyebab asli. Timeout lokal tetap terbatas.
- Fixture PowerShell mewajibkan tes besar berjalan terpisah sebelum unggahan. Kasus baru `large-html-fails` membuktikan kegagalan tes itu mencegah deployment.

Tidak ada perubahan pada frontend, backend unggahan, batas 200 MiB, autentikasi, consent, data pengguna, atau konfigurasi/binding produksi.

## Verifikasi

- Tes baru mengirim 25 bagian masing-masing 8 MiB, menerbitkan objek 209.715.200 byte, memeriksa ukuran HEAD dan sandbox CSP, serta membaca seluruh isi dengan SHA256 identik. Batas 200 MiB + 1 byte tetap ditolak.
- Run terisolasi pertama lulus dalam 12,46 detik pada Linux/Node 24.19.0.
- Suite sumber/kelas/recovery resmi setelah pemisahan: 84/84 lulus.
- Run tes 200 MiB berikutnya setelah suite tersebut juga lulus; log sesi: `/workspace/.cache/marathon061/html-http-after-suite.log`.
- Fixture deployment PowerShell: 67/67 lulus, termasuk `large-html-fails`.
- Sintaks JavaScript, AST PowerShell, dan `git diff --check` diperiksa sebelum commit.

Delivery Gate: PASS untuk perubahan script/tes ini. Tidak ada UI, aset, atau redaksi produk yang diubah; pemeriksaan utamanya adalah semua byte tetap diuji dan kegagalan tetap menghentikan deploy. Bukti tes tidak diklaim sebagai deployment atau verifikasi Windows.

## Menjalankan ulang

Ambil commit perbaikan terbaru pada branch `feat/arbor-final-implementation`, lalu jalankan helper `Deploy-ArborMarathon061.ps1` melalui PowerShell 7 dengan `ExpectedReleaseCommit` yang diberikan pada handoff. Guard produksi tetap version `c6717c52-8dc1-47da-900d-2c7a42e8f863` dan source `76674726903f81f1052e926a5918df11bbcc7d6f`; jika produksi berubah, skrip berhenti.

Penerimaan ulang pada Windows masih diperlukan. Jika koneksi emulator kembali putus, jangan melewati tes: gunakan tahap `HTML_200MIB_STAGE` terakhir dan exception lengkap untuk melanjutkan diagnosis. Deployment baru dinyatakan selesai setelah receipt dan verifikasi aset produksi lulus.
