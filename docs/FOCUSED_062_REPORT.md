# Fokus 062: Companion langsung dan sesi offline

23 Oktober 2026 (WIB). Kandidat `ARBOR-FOCUSED-062-RC1`, branch `feat/arbor-final-implementation`, baseline checkout `b2871eddb0ee53a4eeab8f9ac8b8c24be9639b5b`.

**Implementasi dan pengujian lokal selesai; deployment 062 menunggu PowerShell pengguna.** Tidak ada version/deployment ID produksi 062 yang diklaim. Baseline produksi tetap receipt [061](production/ARBOR_061_RECEIPT.json): versi `645c512f-6655-467a-b990-9265bcfd9e13`, deployment `d2a281ab-62b4-4b83-b53f-94231ef7278a`, source `f85327f3f63c3e08ae4124e89308da6c5a76cc3e`.

## Perubahan yang disetujui

- Tombol Companion membuka mockup HP asli yang dapat dipakai langsung di atas PDF. Dialog pembuka diskusi serta pilihan halaman/stabilo dihapus. Buku tetap dapat dioperasikan di belakang panel.
- Sesuai koreksi terakhir pengguna, tidak ada tiga tombol tambahan di atas mockup. Geser bagian atas untuk memindahkan, tarik tepi atau cubit dua jari untuk mengubah ukuran, dan ketuk dua kali bagian atas untuk memperkecil menjadi bubble. Keyboard tetap tersedia: fokus pada pegangan atas, panah untuk memindahkan, `+`/`-` untuk ukuran, `Escape` untuk memperkecil. Bubble membuka kembali aplikasi sebelumnya.
- Pomodoro asli tetap dapat diatur, dijalankan, dijeda, dan dipakai tanpa jaringan. Timer terus berjalan saat mockup diperkecil; membuka kembali tidak me-reset aplikasi Pomodoro.
- Saat pesan dikirim, konteks berasal dari teks yang terlihat dalam viewport PDF, termasuk kata yang bersinggungan dengan stabilo yang terlihat. Tidak memakai seluruh isi halaman atau pilihan stabilo tersendiri. Maksimal tiga potongan halaman, budget gabungan 8000 karakter teks dan 3000 karakter stabilo; backend tetap memeriksa izin buku atau identitas block/subject/material.
- Scan/diagram menggunakan tindakan eksplisit **Sertakan tampilan buku** di menu `+` chat asli. Gambar dipotong mengikuti viewport, area tertutup mockup ditutup putih, sisi terpanjang maksimal 1400 px, maksimal 2 MiB. Membuka panel tidak mengunggah gambar. Jalur persetujuan AI yang sudah ada dan hard expiry media 30 menit tetap dipakai; tidak ada persetujuan baru untuk memakai mockup/timer lokal. Snapshot yang terlambat atau sudah berbeda viewport tidak dipakai pada pesan baru.
- Portal dan bubble menjadi turunan reader saat diperlukan sehingga tetap bisa dioperasikan di fullscreen browser. Tombol Companion dan Keluar fullscreen sekarang tidak bertumpuk. Konteks dilepas ketika buku ditutup, akun berubah, atau pengguna meninggalkan layanan yang diizinkan.
- Pelajaran hanya menampilkan menu file yang berfungsi. Menu reader umum yang kosong disembunyikan pada Pelajaran; menu Simpan offline/Edit asli dipertahankan, dan Edit tetap mengikuti pemberian aksi admin yang sudah ada.
- Pada aplikasi yang **sudah terbuka dan terverifikasi**, putus jaringan tidak memanggil Auth atau mengalihkan pembaca ke login/pembayaran hanya untuk operasi lokal. Refresh sesi tetap single-flight; kegagalan sementara diberi jeda 30 detik, koneksi kembali membuka kesempatan refresh. Katalog dalam RAM hanya dipakai kembali untuk pemiliknya; callback lama dibatasi owner dan generasi sesi.

Pratinjau fixture lokal: [desktop](evidence/062/companion-desktop.png), [mobile](evidence/062/companion-mobile.png). Ini bukan screenshot produksi.

## File dan keamanan

Reader dan viewport: `public/assets/arbor-document-reader.js/.css`, `worker/reader-discussion.js`. Mockup: `focus-companion-phone.js`, `companion-premium-presence-r8.js`, `companion-ephemeral-media.js`, `arbor-learning-dashboard.css`. Sesi/katalog/bridge: `app.js`. Identitas build: `public/index.html`, `public/service-worker.js`, `worker/index.js`. Tes fokus: `tests/FOCUSED_062.mjs`, browser reader, fixture PowerShell. Handoff: `scripts/Deploy-ArborFocused062.ps1`, workflow deploy/recovery lama yang menerima expected build secara eksplisit.

- Tidak ada perubahan schema, pembayaran, izin admin, PIN, engine PDF.js, atau secret enkripsi Notes. Jangan merotasi `AV_CONNECTOR_SESSION_KEY`.
- JWT tidak diperpanjang secara lokal; penolakan sesi eksplisit tetap berlaku. Cache lokal tidak memberikan izin endpoint server. Logout/pergantian akun tetap membatalkan konteks dan hasil tertunda.
- Tidak ada reset database atau penghapusan dokumen offline, anotasi, Notes, autentikasi, atau Cache Storage secara massal. PDF.js tetap 5.6.205 dengan empat hash runtime yang dipin. Keluarga cache runtime 060 tetap kompatibel, identitas HTML/Worker/SW/reader menjadi 062; URL aset memakai release 062.
- Isi PDF/stabilo merupakan data tidak tepercaya. Konteks memuat nomor halaman, menyembunyikan URL sumber privat, dan tidak memberi instruksi kepada model untuk mengaku membaca halaman di luar layar. Scan tanpa bukti vision harus dinyatakan belum terbaca.
- Scope offline adalah aplikasi yang sudah dimasuki dan dokumen yang sudah disimpan. Cold boot/reload seluruh aplikasi tanpa jaringan bukan fitur baru pada rilis ini. Layanan AI online tetap membutuhkan koneksi.
- Tidak dilakukan refaktor ekosistem atau perubahan akses plugin pengguna lain.

## Bukti pengujian

Rincian terstruktur dan hash log ada pada [FOCUSED_062_EVIDENCE.json](FOCUSED_062_EVIDENCE.json). Log berada di `/workspace/.cache/062/`, di luar Git.

| Pemeriksaan | Hasil |
| --- | --- |
| Fokus 062 | 6/6: Auth offline/backoff/reconnect, sesi dicabut, callback lintas akun, fallback workspace, budget viewport, media terlambat dan katalog owner. |
| Unit fokus + regresi 061/060 | 26/26. |
| Gate keamanan/stabilisasi resmi | 104/104, termasuk isolasi Notes/Finance, Connector, Auth, recovery, lease/idempotensi dan workerd/R2. |
| Sumber/kelas/consent/recovery resmi | 84/84. |
| Unggah HTML workerd/R2 terpisah | 1/1; tepat 200 MiB diunggah lewat chunk, dipublikasikan sebagai stream, SHA256 byte-identical. 11,40 detik lokal; bukan bukti unggahan produksi dari ponsel. |
| Suite browser | 28 lulus, 2 skip, 0 gagal. HTML sandbox/interaksi, isolasi kelas, upload 90/200 MiB, shell Learning, cache runtime lama, PDF offline/stabilo, decoder, Notes dan Companion. Skip suite ini: PDF Logika asli dan Kapita opsional. Kapita dijalankan terpisah dengan berkas yang tersedia. |
| Pemeriksaan UI terakhir setelah perubahan akhir | 4/4: stabilo offline yang terlihat; pembukaan langsung; mockup native tanpa tombol luar, drag/resize/pinch, Pomodoro berjalan saat diperkecil/offline, Companion di fullscreen, logout; satu menu Pelajaran dengan aksi Simpan/Edit pada 390/1366 px. |
| Kapita asli, run terpisah | 2/2: 112.534.567 byte, 576 halaman; anchor halaman 432 dipertahankan saat fullscreen/resize/exit pada 1366/768/390 px (390 offline), lima warm dan lima cold open offline serta halaman berikutnya. |
| Fixture PowerShell | Deploy 68/68, recovery 25/25 (termasuk build 062), wrapper fokus 2/2. Tidak menghubungi Cloudflare atau mengunggah Worker. |
| Build | Wrangler dry-run lulus. Sintaks JS dan AST PowerShell lulus; 79 aset unik, seluruh 9 file publik yang diubah masuk manifest verifikasi. |

Run awal menemukan masalah fixture: style authenticated belum dimuat, pengaturan Pomodoro masih tertutup, serta tes viewport mengharapkan teks di luar layar ketika seluruh halaman memang muat. Fixture disesuaikan untuk memakai UI/style dan zoom/scroll nyata. Tes fullscreen tambahan menemukan tumpang tindih tombol Companion/Keluar; CSS produk diperbaiki. Tes berikutnya mengatur ulang scroll setelah restorasi anchor fullscreen sebelum membandingkan isi viewport. Hasil akhir di atas berasal dari run yang lulus.

Kapita lokal: first paint warm 909–1027 ms, cold 949–1040 ms; halaman berikutnya warm 283–332 ms, cold 310–346 ms. Lima warm open membaca 9.876.700 byte melalui range lokal, bukan seluruh PDF setiap kali. Hasil ini tidak mengukur koneksi Drive atau perangkat pengguna.

Tidak ada klaim uji perangkat fisik Android/iOS, provider AI produksi, login pengguna produksi, atau PDF Google Drive berotorisasi di produksi. Semua tetap memerlukan penerimaan browser setelah deployment.

## Deployment oleh pengguna

Jalankan PowerShell 7 di `D:\arbor-vitae`, fetch dan fast-forward branch `feat/arbor-final-implementation`, lalu panggil:

```powershell
& .\scripts\Deploy-ArborFocused062.ps1 -ExpectedReleaseCommit '<SHA-40-karakter-yang-diberikan-di-chat>'
```

Wrapper memakai baseline produksi 061 di atas, menolak checkout kotor/commit yang berbeda, memakai cache di D:, menjalankan gate, dry-run dan deploy resmi, memeriksa route/aset/build/cron/bindings dan menulis receipt. Token hanya dimasukkan ke prompt lokal jika belum tersedia. Jangan kirim token atau Recovery Key ke chat.

Jika Wrangler melaporkan trigger hanya terpasang sebagian, **jangan mengunggah ulang**. Rekonsiliasi menggunakan workflow yang sama dengan expected build 062:

```powershell
& .\scripts\Recover-ArborMarathon061.ps1 -ExpectedDeployedCommit '<SHA-40-karakter-yang-terunggah>' -ExpectedRuntimeBuild 'ARBOR-FOCUSED-062-RC1'
```

Nama helper recovery dipertahankan untuk memakai pengaman yang sudah diuji. Ia memeriksa source/traffic/bindings/aset dan hanya memperbaiki tiga cron yang disetujui bila diperlukan, tanpa upload Worker. Bila terjadi regresi kritis, hentikan penerimaan dan rekonsiliasi versi aktual sebelum menentukan pemulihan; jangan rollback seluruh sistem ke 059 atau mengubah secret Notes.

Penerimaan setelah receipt: browser normal dengan cache lama; buka PDF tersimpan lalu putus jaringan; buka/pindahkan/cubit/perkecil Companion dan jalankan Pomodoro; kirim diskusi bagian layar yang berubah ke Fifi/Fafa/Dr Ami saat online; periksa satu menu Pelajaran, admin vs pengguna biasa, dan pastikan logout menutup mockup/bubble.

## Delivery Gate antislop

Scope gate: perubahan 062, dengan desain mockup native yang diminta Founder. Design Read: mempertahankan chassis/layar native, meniadakan chrome tambahan, menempatkan buku sebagai area utama dan Companion sebagai panel yang dapat dipindahkan. ENERGY 1 / RHYTHM 1 / MOTION 1; tidak menambah animasi dekoratif. Setiap item di bawah PASS berdasarkan source review dan pengujian yang disebutkan, bukan audit ulang seluruh UI lama.

- R-02 PASS: teks baru tidak menambah em dash.
- R-03 PASS: browser 390/1366 memeriksa batas mockup dan overflow horizontal; ukuran dibatasi viewport.
- R-17 PASS: tidak menambah angka produk atau statistik pemasaran.
- R-18 PASS: tidak menambah testimoni atau identitas fiktif.
- R-23 PASS: memakai aset/mockup native; screenshot hanya evidence fixture.
- R-24 PASS: tidak menambah tautan navigasi yang tidak ada.
- R-25 PASS: item media memakai warna teks/latar dan fokus dari menu native; tidak ada teks ditaruh di gambar PDF. Teks #23343b terhadap putih memiliki kontras >12:1.
- R-26 PASS: aksi baru terikat handler; menu ⋮ tunggal Simpan/Edit diklik dalam tes.
- R-27 PASS: gagal sesi/media memberi status yang spesifik; loading/error reader native dipertahankan.
- R-28 PASS: tidak menambah FAQ.
- R-32 PASS: handler keyboard pegangan/pembaca, Enter/Escape, serta fokus native dipertahankan; gesture bukan satu-satunya akses keyboard.
- R-33 PASS: fitur berada dalam source native, bukan runtime injeksi eksternal atau dependensi UI baru.
- R-34 PASS: tidak menambah mode tema; gaya native dipertahankan dan overlay transparan diuji.
- R-35 PASS: aplikasi dijalankan pada fixture browser nyata, tindakan UI fokus diklik, build dry-run lulus.
- R-36 PASS: bukti lokal dibedakan dari produksi; tidak mengklaim keamanan/performa/perangkat yang tidak diuji.
- R-37 PASS: arahan Founder dan dials tercatat di atas.
- R-38 PASS: tidak menambah konten produk fiktif.
- R-01 PASS: tidak menambah gradient/glow; materi chassis native dipertahankan sesuai permintaan.
- R-04 PASS: tiga ikon luar dibuang; item teks baru berada pada menu media yang relevan.
- R-06 PASS: tidak menambah font atau uppercase dekoratif.
- R-07 PASS: tidak menambah grid/pola dekoratif.
- R-08 PASS: tidak menambah panah dekoratif.
- R-09 PASS: tidak menambah badge promosi.
- R-10 PASS: tidak menambah glassmorphism.
- R-12 PASS: tidak menambah shadow; elevasi mockup native membedakannya dari buku di belakang.
- R-13 PASS: tidak menambah glow.
- R-14 PASS: tidak menambah kartu fitur seragam.
- R-19 PASS: pinch/drag langsung mengikuti tangan; animasi native mengikuti reduced motion yang sudah ada.
- R-22 PASS: tidak menambah ilustrasi generik.
- Liveliness/dials PASS: 1/1/1, buku menjadi focal point, ruang terbuka tersisa untuk membaca.
- Liveliness/accent PASS: warna dan motif HP native dipertahankan; tidak menambah identitas visual baru.
- Liveliness/structure PASS: panel mengambang dan tidak mengambil track layout buku; screenshot desktop/mobile tersedia.
- C-1 PASS: keputusan visual mengikuti permintaan langsung, termasuk penghapusan tombol luar.
- C-2 PASS: pengoperasian native dan menu file diuji; tidak ada kontrol kosong baru.
- C-3 PASS: tidak menambah bagian halaman untuk mengisi template.
- C-4 PASS: offline, resize, fullscreen dan logout diuji; keterbatasan perangkat fisik dicatat.
- C-5 PASS: semua klaim pengujian merujuk log lokal/receipt yang nyata.
- R-05 PASS: tidak mengubah halaman menjadi template pemasaran.
- R-11 PASS: tidak mengubah radius komponen native secara massal.
- R-15 PASS: label tindakan spesifik: Sertakan tampilan buku.
- R-16 PASS: tidak menambah buzzword pemasaran.
- R-20 PASS: mockup Companion dan reader native dipertahankan.
- R-21 PASS: tidak memaksakan mode gelap baru.
- R-29 PASS: tidak menambah palet warna baru.
- R-30 PASS: tidak meniru produk lain; memakai komponen Arbor yang sudah disetujui.
- R-31 PASS: setiap perubahan visual memiliki alasan fungsi yang dijelaskan pada perubahan di atas.
