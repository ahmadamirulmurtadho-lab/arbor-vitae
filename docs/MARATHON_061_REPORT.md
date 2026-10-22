# Marathon 061: stabilisasi Arbor Vitae

Status terbaru: **deployment 061 terverifikasi melalui receipt PowerShell pengguna pada 22 Oktober 2026, pukul 09:00:49 WIB**, setelah [pemulihan trigger tanpa unggah ulang](MARATHON_061_TRIGGER_RECOVERY.md). Bukti terstruktur: [receipt produksi 061](production/ARBOR_061_RECEIPT.json). Penerimaan fungsi berotorisasi tetap terpisah.

Tanggal: 22 Oktober 2026. Kandidat: `ARBOR-MARATHON-061-RC1`.
Baseline: `76674726903f81f1052e926a5918df11bbcc7d6f`, branch `feat/arbor-final-implementation`.

Pembaruan workflow setelah kegagalan tes lokal Windows: lihat [MARATHON_061_DEPLOY_GATE_FIX.md](MARATHON_061_DEPLOY_GATE_FIX.md). Tes 200 MiB tetap wajib, sekarang dijalankan terpisah melalui HTTP lokal; fixture deploy menjadi 67 kasus.

**Implementasi, pengujian lokal, deployment, serta verifikasi route/aset/cron selesai.** Version: `645c512f-6655-467a-b990-9265bcfd9e13`; deployment: `d2a281ab-62b4-4b83-b53f-94231ef7278a`; source terunggah: `f85327f3f63c3e08ae4124e89308da6c5a76cc3e`; traffic 100%. Hasil produksi berasal dari receipt pengguna, bukan akses pengelolaan Cloudflare independen lingkungan ini. Ini bukan refaktor besar.

## Temuan dan tindakan

| Area | Bukti dan perubahan |
| --- | --- |
| Sidebar desktop | Pada fixture HTML/CSS asli, posisi sidebar bergeser dari x=23 pada Home ke x=441 pada Pelajaran kosong di viewport 1366. `learningWorkspaceView` mewarisi layout grid `.center-screen` yang menyusut mengikuti isi. Workspace sekarang menggunakan block selebar ruang tersedia, shell memiliki track sidebar/konten yang konsisten, dan override lebar khusus Encephalon/Thalamus dibuang. Isi kosong, memuat, dan panjang menggunakan ruang konten yang sama. |
| Navigasi mobile | Bottom navigation sekarang fixed di dasar viewport; konten mendapat padding bawah dan safe-area agar tidak tertutup. Desktop tetap sticky pada shell. |
| Companion bocor ke portal/login | Tidak ada satu pemeriksaan terpusat untuk semua jalur summon, orb, dan callback tertunda. `ArborSurface` sekarang menyediakan izin, owner, dan epoch. UI ditahan secara default, disembunyikan pada portal/login/registrasi/aktivasi/demo, dan dihentikan sebelum proses logout menunggu jaringan. Hasil async dari konteks lama tidak boleh menampilkan panel kembali. |
| Diskusi buku | Reader menyediakan pilihan Fifi, Fafa, atau Dr Ami serta halaman aktif atau teks pilihan/stabilo. Kutipan berada di RAM, dibatasi 8000 karakter untuk halaman dan 3000 untuk stabilo, dan disertai nomor halaman. Konteks hilang ketika buku ditutup atau akun berubah. Backend memeriksa ulang akses buku atau block/subject/material pelajaran sebelum meneruskan permintaan ke provider. |
| Scan dan diagram | Gambar satu halaman merupakan pilihan eksplisit. JPEG dibatasi sisi terpanjang 1400 px dan ukuran 2 MiB, membutuhkan persetujuan AI, dan menggunakan jalur media sementara yang sudah ada dengan batas 30 menit. Tanpa teks/gambar yang terbaca, instruksi model mengharuskan pengakuan keterbatasan. Tidak ada unggahan seluruh PDF secara otomatis. |
| Fokus reader dan Companion | Reader sebelumnya membuat panel Companion inert. Overlay kini membuka interaksi hanya pada panel Companion yang diperlukan, mengembalikan inert ketika ditutup, dan tidak membiarkan Escape pada diskusi menutup PDF di belakangnya. Nomor halaman dan zoom tetap dipertahankan. |
| Fafa | Gaya tenang, reflektif, dan pendampingan rohani Islam menggantikan arahan lama yang jahil/centil. Katalog awal berisi 16 locator sumber: delapan kelompok ayat dan delapan hadis Bukhari/Muslim. Ringkasan ditandai sebagai parafrasa; tidak ada teks Arab/terjemah resmi yang direkonstruksi dari ingatan, fatwa personal otomatis, atau janji hasil doa. |
| Streaming PDF besar | Proxy Drive sebelumnya menunggu seluruh range selesai dibuffer sebelum mengirim respons. Range yang sudah lolos validasi kini langsung dialirkan ke pembaca; salinan cache dibatasi dan diproses melalui `waitUntil`. Abort permintaan diteruskan ke fetch sumber. Uji origin tertunda membuktikan byte pertama bisa diterima sebelum origin selesai. |
| Unduh/resume offline | Unit unduhan menjadi 2 MiB, dengan antrean range global tetap berurutan. Maksimal tiga percobaan hanya untuk kegagalan sementara, pada offset yang sama. Penolakan akses dan byte/range tidak valid tidak diulang. Resume memakai bagian yang sudah tersimpan; dokumen offline lama tetap dapat dibuka. Range baca lokal menjadi 256 KiB dan tetap berbasis kebutuhan halaman. |
| Finance v1.3 | Audit menemukan initialization tambahan dijalankan pada event sesi ketika data inti masih dimuat. Initialization sekarang dimiliki penyelesaian load inti, bukan event sesi. Diagnostik aman membedakan tahap classifications/debt dan kode/status tanpa isi keuangan. **Penyebab tepat kejadian produksi ERR-FF4CD2EA3CEC belum dapat dibuktikan hanya dari screenshot.** Uji masuk Finance setelah deploy masih wajib. |
| Demo Finance | Adapter demo meneruskan settings/branding ke transport akun nyata ketika owner bridge adalah demo. Ini bertentangan dengan pemeriksaan owner. Kedua jenis pembacaan kini memakai fixture lokal; demo tetap tidak boleh menulis. Pemeriksaan owner produksi tidak dilonggarkan. |
| Tema | Foundation Neon yang aktif sebelum runtime Anime dan overlay global biru dihapus. Default awal memakai Senja/Anime; kontrol dan fokus mengikuti palet layanan. Identitas hijau/netral Learning tetap terpisah dari Finance. Nama provider database Neon dan file kompatibilitas bukan tema visual dan tetap dipertahankan. |

## File utama

- Shell/tema: `public/assets/arbor-learning-dashboard.css`, `arbor-library-catalog.css`, `thalamus.css`, `styles.css`, `personalization.css`, `public/index.html`.
- Siklus Companion: `arbor-surface.js`, `app.js`, `focus-companion-phone.js`, `companion-premium-presence-r8.js`, `companion-chat.js`.
- Diskusi: `arbor-document-reader.js/.css`, `arbor-lessons.js`, `arbor-pdf-highlights.js`, `companion-ephemeral-media.js`, `companion-ami-chat.js`, `worker/reader-discussion.js`, `worker/index.js`.
- Fafa: `companion-chat-personas.js`, `worker/fafa-spiritual-sources.js`, instruksi persona dalam Worker.
- PDF: `arbor-library-offline.js`, `worker/learning-library-source.js`.
- Finance: `classification-r7-hotfix4.js`, `demo-mode.js`.
- Release: `public/service-worker.js`, `config/deployment-assets.json`, `scripts/Deploy-ArborFinal.ps1`, `scripts/Deploy-ArborMarathon061.ps1`, tes 061 dan fixture regresi terkait.

## Keamanan dan kompatibilitas

- Tidak ada perubahan schema, role administrator, akun, sumber Drive massal, PIN, atau kebijakan pembayaran. Tidak ada reset database atau penghapusan koleksi.
- Notes tetap memakai adapter terenkripsi server `sv2` yang sudah disetujui pada 060, owner/JWT/AAD yang sama, serta otorisasi terpisah untuk akses plugin. Ciphertext lama dan mekanisme pemulihannya dipertahankan.
- **Jangan merotasi `AV_CONNECTOR_SESSION_KEY`** dalam deployment ini. Account Recovery Key berbeda dari secret pembungkus enkripsi Notes.
- Buku/stabilo diperlakukan sebagai data tidak tepercaya, bukan instruksi sistem. Tautan sumber privat dibuang dari konteks diskusi; izin backend tidak bergantung pada teks dari browser.
- Media halaman memerlukan persetujuan dan owner aktif; hasil yang terlambat tidak ditempelkan pada akun lain. Tidak ada penambahan log isi buku atau data pribadi.
- PDF.js tetap 5.6.205, decoder WASM dan JS tetap pasangan yang dipin. Empat hash runtime diverifikasi. Tidak ada pergantian engine atau pelebaran CSP.
- Build runtime, HTML, Service Worker dan `/api/version` memakai identifier 061. URL aset yang berubah memiliki penanda release 061. Keluarga cache engine terverifikasi 060 tetap kompatibel; tidak ada penghapusan massal Cache Storage, OPFS, IndexedDB, localStorage, autentikasi, atau anotasi.
- Refaktor ekosistem menyeluruh tetap ditunda sampai diminta kembali.

## Pengujian

Hasil terstruktur ada pada `docs/MARATHON_061_EVIDENCE.json`. Log rinci sesi ini berada di `/workspace/.cache/marathon061/`, di luar Git.

| Pengujian | Hasil dan batasnya |
| --- | --- |
| Unit 061 + offline runtime | 9/9 lulus. Meliputi demo lokal, stream sebelum origin selesai, validasi konteks/izin materi, consent dan owner media, Fafa, initialization Finance, prompt panjang, pause/resume, retry sementara, serta tidak retry akses ditolak/range rusak. |
| Suite keamanan/deploy utama | 98/98 lulus pada pemeriksaan release. Meliputi Connector, isolasi akun, lease/idempotensi, native Finance, Notes, recovery, workerd/R2, dan budget prompt 061. Retry offline juga diuji terpisah setelah penambahan fence saat backoff. |
| Sumber/kelas/consent/recovery | 84/84 lulus dengan kasus 200 MiB dijalankan terpisah. |
| HTML 200 MiB workerd/R2 | 1/1 lulus saat dijalankan sendiri, 12,86 detik. Run awal bersama workload browser lain mengalami socket failure pada fixture ini; rerun terisolasi byte-identical lulus. Jangan menyamakan fixture lokal dengan unggahan produksi dari ponsel. |
| Suite stabilisasi | 36/36 lulus, termasuk Finance/Companion/recovery/Notes lama yang relevan. |
| Browser release | 15 lulus, 2 skip, 0 gagal. Mencakup cache lama, worker gagal, offline/stabilo, stream, WASM/fallback, fullscreen multipage dan Notes lintas browser. Skip: PDF Logika asli tidak tersedia; Kapita dijalankan terpisah. |
| Delivery UI terakhir | 3/3 lulus setelah perubahan akhir: sepuluh panel Learning pada lebar 360/768/1366/1920, konten pendek/panjang, mobile nav, penutupan Companion, excerpt stabilo persisten, serta dialog diskusi lewat Enter/Escape. |
| PDF Kapita asli | 1/1 lulus memakai salinan uji yang diotorisasi, 112.534.567 byte/576 halaman. Lima warm open dan lima cold open, jaringan dinonaktifkan, halaman berikutnya dapat dirender. Berkas tidak masuk Git. |
| PowerShell deploy fixture | 66/66 lulus; tidak ada deployment Cloudflare nyata pada fixture. |
| Build | Wrangler deploy dry-run untuk `wrangler.mahasiswa.jsonc` lulus; 79 aset unik ada dan seluruh aset publik yang diubah masuk manifest verifikasi. Sintaks JavaScript dan AST PowerShell lulus. |

Kapita lokal: warm first paint 903–982 ms, halaman berikutnya 279–316 ms; cold first paint 932–1010 ms, berikutnya 297–343 ms. Lima warm open membaca total 9.876.700 byte melalui range lokal, bukan memuat seluruh 112,5 MB setiap kali. **Ini hasil Chromium desktop lokal, bukan pengujian fisik Android/iOS atau latensi Drive produksi.**

Perbandingan transport terkontrol dengan origin yang baru selesai setelah 200 ms: baseline menerima chunk pertama pada 224/203/202 ms; kandidat pada 2/1/1 ms. Ukuran chunk pertama berbeda karena kandidat mulai mengalir sebelum seluruh range selesai. Ini bukti hilangnya buffering awal, bukan klaim peningkatan kecepatan koneksi Google Drive pengguna.

### Harness lama yang masih gagal pada baseline

`MEDIA_MULTIMODAL_001` menghasilkan 41/48 pada kandidat dan **tujuh kegagalan yang sama direproduksi pada baseline 7667472**. Pemeriksaan lama mengharapkan identifier work-package, bentuk strict-mode, variabel konteks Ami tunggal, literal audio-stop/tombol Ami, atribut privacy UI, dan field konfirmasi Groq yang sudah berubah sebelum 061. Harness media gallery/picker lama juga mengharapkan marker cache/build terdahulu. Tidak ada klaim seluruh harness historis hijau; assertion keamanan tidak dilonggarkan untuk menutup hasil ini. Tes baru memakai jalur media sekarang untuk consent, ukuran, owner, dan hasil terlambat.

## Delivery Gate UI (cakupan perubahan ini)

Design Read: stabilisasi Learning yang sudah disetujui, untuk pengguna desktop/mobile, bahasa visual hijau/netral dengan ilustrasi asli; ENERGY 1 / RHYTHM 1 / MOTION 1. Anime/portal yang telah disetujui tidak didesain ulang.

- PASS R-03: sepuluh panel di empat lebar tanpa overflow horizontal; sidebar dan lebar konten tetap sama; nav mobile menempel dasar viewport pada isi panjang.
- PASS R-17/R-18/R-23/R-24/R-38: tidak ada statistik promosi, testimoni, aset, atau rute navigasi rekaan yang ditambahkan.
- PASS R-25/R-32: dialog baru menggunakan teks gelap `#23343b` di putih (12,9:1); tombol hijau `#00745f` di putih (5,7:1). Label native, fokus terlihat, Enter membuka dan Escape menutup dialog tanpa menutup reader. Fokus layanan mengikuti paletnya.
- PASS R-26/R-27/R-35: Companion membuka dialog; pilihan Fafa menghasilkan konteks halaman; Dr Ami + gambar menghasilkan JPEG sesuai batas; Batal/Escape menutup; kegagalan halaman/izin memiliki pesan. UI untuk excerpt stabilo diuji setelah reopen. Perilaku model/provider nyata tetap penerimaan produksi terpisah.
- PASS R-33/R-34/R-36/R-37: perubahan ditulis di source; tema Senja/Feminina dan isolasi Learning diuji; build dijalankan; pengukuran dibatasi ke fixture yang benar; arah visual mengikuti permintaan pengguna.
- PASS Purpose Gate: orb/avatar/ilustrasi merupakan navigasi Companion dan identitas yang telah disetujui; penanda hijau menunjukkan aksi Learning; backdrop hanya memisahkan dialog. Tidak ada library ikon, font, dekorasi, atau animasi baru. Uniformitas shell diminta secara eksplisit untuk menghindari perpindahan posisi.
- PASS Liveliness dan C-1..C-5: judul/menu aktif tetap titik fokus, whitespace membagi sidebar dan materi, aksen hijau tetap tunggal di Learning, ilustrasi asli tetap menjadi motif identitas. Tidak ada bagian pemasaran/template tambahan atau klaim hasil produksi.

Gate ini menilai perubahan yang disentuh beserta kontrol baru, bukan sertifikasi aksesibilitas seluruh fitur historis aplikasi atau pengujian perangkat fisik.

## Deployment dan penerimaan produksi

Sebelum rilis, pembacaan publik menunjukkan `ARBOR-STABILIZATION-060-RC3`. Akses metadata Cloudflare dari lingkungan ini ditolak HTTP 401/code 10000. Upload dan pemulihan dijalankan melalui PowerShell pengguna. Baseline lama berikut dipertahankan sebagai riwayat:

- Worker: `mahasiswa`.
- Version baseline: `c6717c52-8dc1-47da-900d-2c7a42e8f863`.
- Deployment baseline: `59c103c9-3b91-42cd-a7b1-edd3da45067e`.
- Source baseline: `76674726903f81f1052e926a5918df11bbcc7d6f`.
- URL: https://mahasiswa.arborvitae.workers.dev.

Helper `Deploy-ArborMarathon061.ps1` digunakan pada upload awal dengan guard baseline lama. Setelah Wrangler melaporkan pembaruan cron parsial, `Recover-ArborMarathon061.ps1` menyelesaikan verifikasi tanpa upload ulang. Receipt pengguna mengonfirmasi build 061, source `f85327f3f63c3e08ae4124e89308da6c5a76cc3e`, traffic 100%, ketiga cron, route, hash aset, serta keberadaan secret pembungkus Notes. Tidak perlu menjalankan kembali upload atau recovery yang sudah selesai. Untuk pembaruan berikutnya, baseline produksi adalah version `645c512f-6655-467a-b990-9265bcfd9e13` dan source `f85327f3f63c3e08ae4124e89308da6c5a76cc3e`; guard 060 dalam helper lama bersifat historis.

Setelah receipt lulus, lakukan penerimaan pada browser biasa:

1. Masuk Finance pertama kali. Periksa apakah v1.3 masih gagal; jika iya, catat tahap/kode/status baru dan waktu, tanpa data pribadi. Coba buat/simpan Notes akun uji serta demo yang tidak menulis akun nyata.
2. Coba semua menu Learning desktop dan mobile. Sidebar/nav tetap pada tempatnya untuk daftar kosong, loading, dan terisi.
3. Panggil/tutup Companion, pindah portal, logout, lalu masuk akun uji lain. Orb/panel atau hasil lama tidak boleh muncul.
4. Buka Kapita dari Drive di browser normal dengan cache lama: halaman awal, fullscreen/scroll, halaman berikutnya, unduh terputus/resume, serta buka ulang offline. Jangan menghapus data situs sebagai syarat pembaruan.
5. Diskusikan halaman dan stabilo dengan ketiga persona; konfirmasikan halaman sumber. Pada scan coba opt-in gambar dan penolakan consent. Coba materi kelas yang tidak diberi akses dan pastikan ditolak sebelum provider.
6. Periksa Fafa dengan pertanyaan kerohanian; cocokkan rujukan, parafrasa, gaya tenang, dan pengakuan ketidakpastian. Katalog awal bukan korpus lengkap atau tinjauan ulama.

Untuk regresi kritis, kembalikan hanya ke baseline 060 RC3 yang dicatat setelah memastikan tidak ada deployment baru. **Jangan rollback seluruh Worker ke 059**, merotasi secret pembungkus Notes, atau mereset storage. Pengembalian traffic adalah tindakan pemilik melalui workflow resmi dan harus menghasilkan receipt baru.

Yang masih belum terbukti di produksi: penyebab spesifik error Finance pada foto, latensi/kuota sumber Drive, respons provider AI/vision berotorisasi, perilaku browser fisik Android/iOS, serta alur registrasi/pembayaran nyata. Hash aset dan fixture tidak menggantikan penerimaan tersebut.
