# Arbor Vitae Marathon 058

Tanggal: 21 Oktober 2026 WIB. Kandidat build: `ARBOR-MARATHON-058-RC1`. Baseline bersih: `6cece0d90594199990bd981d398a1386413ab6e3`, branch `feat/arbor-final-implementation`. Implementasi 057 dilanjutkan tanpa membangun ulang modul.

Status: **058 sudah di-deploy melalui Windows PowerShell 7 + Wrangler dan verifikasi publik selesai**. Source produksi `4ee6120cce36cab9dcc0faf7410f79ba22487fdf`, Version ID `6b2d1731-8883-4176-9eff-6014c55ef251`, Deployment ID `f9415c88-1fa4-4b71-b1ba-cd617686dc06`. Receipt berasal dari output canonical Founder di `D:\arbor-vitae`; pemeriksaan publik independen mengonfirmasi build 058, empat route dan 66 aset. Acceptance authenticated tetap terpisah. Tidak ada GitHub Actions atau deployment dari executor ini.

## Akar masalah dan perubahan

| Permintaan | Bukti dan perubahan |
| --- | --- |
| HTML 90 MiB diterima tetapi gagal terbit | Browser mengirim potongan 8 MiB dengan timeout 90 detik, tetapi finalisasi seluruh objek memakai `accessControlRequest` umum yang berhenti setelah 18 detik. Adapter lesson sekarang membatasi finalisasi pada enam menit, request JSON lesson lain pada 90 detik, dan mempertahankan timeout akses umum 18 detik. Tes browser memakai fungsi request aplikasi asli, bukan pengganti yang menghilangkan timeout. |
| Retry dan resume upload | Checksum seluruh potongan menjadi fingerprint. Metadata sesi `{id,expires}` disimpan dengan key akun, blok, kelas, fingerprint, dan judul; isi HTML/token tidak masuk localStorage. Fallback memori menjaga retry dalam modal ketika localStorage diblokir. Retry sementara dibatasi tiga percobaan, konfirmasi bagian dibaca ulang, dan publikasi dibaca kembali dari katalog. Kehilangan respons setelah commit direkonsiliasi sebelum mengulang. Mengganti akun, meninggalkan kelas, atau menutup modal membatalkan kelanjutan. Backend tetap membatasi 200 MiB, memeriksa checksum/readback, dan mengisolasi kelas serta admin. |
| Persetujuan pada aktivasi | Paragraf persetujuan panjang dimulai dengan `hidden`; dokumen lengkap hanya dibuka melalui tombol pembaca consent yang sudah ada. Teks kebijakan, versi, afirmasi, dan persetujuan server tidak diubah. |
| Tulisan portal merah muda kembali muncul | `setButtonBusy` menimpa children tombol dengan `textContent`, lalu mengembalikan gabungan teks tanpa struktur. Setelah sekali membuka layanan, selector `.arbor-service-copy` tidak dapat menyembunyikan text node itu. Jalur portal kini mempertahankan children/ID, memakai `aria-busy`, dan menghormati status disabled akses. Tes menjalankan fungsi native tersebut dan memeriksa DOM sebelum/sesudah. |
| Logo dan tas desktop | Kedua PNG produksi tersedia HTTP 200 dan identik dengan source. Gambar portal kini dimuat dari path absolut dengan versi query serta satu retry terbatas, lalu fallback teks bila tetap gagal. Tes memaksa satu kegagalan gambar dan memeriksa decode/naturalWidth. Logo desktop diperbesar responsif sampai 260 px, dengan tinggi maksimal 32dvh; mobile mempertahankan ukurannya. |
| Petunjuk drag | Blok putih dihapus. Teks utama dan penjelasan arah tetap ada, dengan warna hijau gelap dan halo terang untuk keterbacaan di atas gambar. Drag, rotasi, keyboard dan reduced motion native dipertahankan. |
| Tema Finance bocor | Selector `body[data-acms-theme]` pada `personalization.css` menargetkan seluruh input, dropdown, panel dan modal. Penanda surface 057 belum menonaktifkan atribut tema konvensional tersebut. Pemilik surface kini menangguhkan atribut tema global di Learning/portal, menjaga preferensinya dalam memori, mengamati penulisan terlambat, dan memulihkannya ketika kembali ke Finance/login. Learning mempunyai warna kontrol dan focus sendiri, termasuk dialog yang dipasang di body. Tes memuat seluruh stylesheet produksi, termasuk gaya Finance yang ditunda. |
| Musik Universal sederhana | Panel mengikuti mockup Founder: judul lagu membuka daftar, ikon pengaturan membuka lanjut otomatis/acak, dan kontrol utama hanya sebelumnya, putar/jeda, berikutnya, serta volume. Satu `ACMS_MUSIC`/Audio dipakai bersama. Pause sementara tidak mengubah preferensi enabled; membuka panel tidak melanjutkan lagu yang dijeda. Preferensi repeat-one lama dinormalisasi menjadi normal saat dimuat; volume dan lanjut otomatis dipertahankan. Pilihan default global, shared dan lokal tetap tersedia. Panel berada di bawah orb agar ikon musik tetap bisa menutupnya. |
| Bukti pembayaran | Judul baru, paragraf validasi Administrator, Instagram `@ahmadamirulmurtadho`, dan LINE `170845dr` dipasang. Pesan status tetap mengikuti kebijakan dan hasil server. Source belum mempunyai AI verification; auto-aktivasi `AUTO_ACTIVE_UNVERIFIED` tidak disebut verifikasi AI. Tidak ada janji maksimal satu menit atau perubahan kebijakan pembayaran. |

Tidak ada migration, perubahan database, auth/RBAC, paket dependency, binding, secret, cron, bucket, billing, PDF asli, anotasi, atau penghapusan cache privat. Shared Cloud 047 tetap nonaktif. CSP sandbox HTML tetap membatasi jaringan dan akses parent; batas upload bukan izin untuk melepaskan sandbox.

## Pengujian dan bukti

Log lokal berada di `/workspace/.cache`; SHA-256, ukuran, ringkasan dan batasnya dicatat dalam `ARBOR_MARATHON_058_EVIDENCE.json`. Tidak semua kelompok di bawah merupakan kasus unik; beberapa regresi diulang setelah koreksi.

- Gerbang backend/keamanan/integrasi/workerd: **122/122** lulus. Meliputi sumber, idempotency, founder/delegated access, cover, Thalamus, lesson, consent, R2 tepat 200 MiB, serta Recovery Key.
- `npm run test:marathon:058:browser`: **15/15** lulus. Sebelas lesson, tiga UI 058, dan portal native.
- UI 057 + 058 + portal: **8/8** lulus, termasuk koordinator produktivitas lintas tab. Satu percobaan awal koordinator sempat timeout saat kelompok berat berjalan; kasus terisolasi dan suite final lulus tanpa mengubah kode koordinator.
- Upload browser 90 dan tepat 200 MiB memakai adapter JSON/chunk native. Finalisasi pertama ditunda **19 detik**. Satu chunk diberi HTTP 503. Publikasi kedua berhasil di server tetapi responsnya diganti 503. Kedua objek mempunyai ukuran dan SHA-256 sama dengan input, hanya dua publikasi diperlukan, dan tidak ada duplikasi katalog. Ini fixture HTTP + storage lokal, bukan upload produksi.
- Resume setelah refresh melewati potongan pertama yang sudah terkonfirmasi. Penutupan modal ketika chunk masih berlangsung menghentikan publikasi. Pergantian akun saat session refresh tidak mengirim mutasi sebagai akun pengganti.
- Dua HTML SOCA asli lampiran diuji pada viewer/CSP aplikasi: disclosure, navigasi internal, checklist, random-question, decode gambar dan pengunduhan byte asli tetap bekerja. File tidak dipasang menjadi aset publik.
- Regresi browser native tambahan: **25 lulus**, satu tes Finance lama gagal, dan satu tes PDF asli semula dilewati karena environment path belum diisi. Tes PDF asli tersebut kemudian dijalankan terpisah dan **lulus** dengan berkas Logika 1.018.044 bytes, profil persisten/cache lama, profil baru, halaman berikutnya dan offline.
- Recovery Key native sebelum pembayaran, salin/download lokal, ACK, refresh, kehilangan respons, regenerasi, serta login/Back/logout lulus dalam fixture. Tidak ada akun atau Recovery Key produksi yang diubah.
- **59/59** fixture PowerShell deployment lulus. Tambahan: HTML entry yang stale ditolak. Tidak ada Cloudflare atau deployment nyata dalam fixture.
- Syntax Node untuk source yang berubah, JSON parse, hash PDF.js/worker/decoder, whitespace dan Wrangler production dry-run lulus. Bundle: **11.414,69 KiB**, gzip **3.684,48 KiB**. Tidak ada script lint/TypeScript typecheck terpisah dalam proyek.

### Tiga pemeriksaan legacy yang tetap gagal

Semua kegagalan berikut direproduksi pada source baseline `6cece0d` dalam direktori terpisah dengan dependency yang sama. Tidak dihitung lulus dan tidak diperbaiki dengan mengubah modul di luar lingkup.

1. `AI_CONNECTOR_012_sync_browser.mjs`, kasus outbox lama: `ACMS_FINANCE_SYNC.settings is not a function`. Satu kasus persistent consent pada file yang sama lulus. API Finance current sudah berbeda dari harness tersebut; ini tidak membuktikan outbox lama bekerja.
2. `AUTH_OPT_003_login_resilience_harness.mjs`: masih mengharuskan string query `authcleanup=002` yang tidak ada pada baseline. Regresi login browser native current lulus.
3. `COMP_MUSIC_001_harness.mjs`: mengharuskan `public/assets/invite-password.js` yang tidak ada pada baseline. Mesin musik current diperiksa melalui tes browser panel serta portal native.

## Delivery Gate anti-slop

Arah visual berasal dari mockup musik dan screenshot portal Founder. Panel musik: ENERGY 1 / RHYTHM 1 / MOTION 1. Latar portal dan animasi navigasi yang sudah disetujui tetap dipakai. Tidak ada aset generatif atau dependensi UI baru. Ilustrasi orb existing berfungsi sebagai ikon musik netral; judul, artis, mood dan sampul lagu tidak dikarang.

Fokus panel adalah baris lagu dan tombol putar/jeda. Serif mengacu pada mockup; hijau gelap/kertas mengikuti identitas Arbor Vitae. Shadow hanya memisahkan panel dari latar portal. Panah pada baris lagu menunjukkan daftar yang dapat dibuka. Radius besar mengacu pada panel mockup, sementara kontrol pengaturan/list tetap lebih kecil.

Click-through browser mencakup tiga orb buka/tutup, klik luar/Escape, daftar lagu, pilihan/default global, pengaturan, lanjut otomatis, acak, putar/jeda, sebelumnya/berikutnya, volume, tutup, dan Student Tools. Breakpoint 320/390/768/1280/1366/1920, teks 200%, gambar retry/decode, serta input/dropdown/dialog seluruh section Learning diuji. Foto layar perangkat fisik Android/iOS tidak diklaim. Screenshot lokal: `/workspace/.cache/marathon058-screenshots`.

Kontras panel dihitung: teks `#182f26` pada `#fffdf8` **14,02:1**; kontrol hijau **8,86:1**; pesan **7,90:1**; batas panel **3,45:1** untuk komponen nonteks. Uji tema memeriksa input putih dan kontras teks minimal 4,5:1 di setiap section.

## Deployment Windows dan rollback

Receipt **057 historis**, yang menjadi guard awal deployment 058:

- Worker `mahasiswa`, URL `https://mahasiswa.arborvitae.workers.dev`.
- Version `11fd4b3c-fe05-4698-8054-094862bfa740`.
- Deployment `a8a2c5cf-bcb5-44ff-8eeb-14f37b4521cf`.
- Source `6e192ec3dec76a7613ff3744620e300c7a0b6d27`.

Pembacaan publik sebelum deployment menampilkan build 057 dan HTML yang cocok dengan source receipt setelah normalisasi CRLF. Pembacaan API pengelolaan Cloudflare executor ditolak `10000 Authentication error`; Version ID/deployment berasal dari receipt Windows, bukan verifikasi API independen baru. **Windows wajib membaca ulang versi, source, settings, traffic dan cron sebelum deploy berikutnya.** Bila berubah, guard harus berhenti untuk rekonsiliasi.

`Deploy-ArborFinal.ps1` dan wrapper canonical `Deploy-ArborMarathon055.ps1` kini menggunakan guard 057. Nama wrapper dipertahankan untuk kompatibilitas; ia menerapkan source target commit dan gerbang 058. Sebelum menjalankannya, bootstrap Windows harus memeriksa branch, origin, status bersih, remote hash yang persis sama dan melakukan fast-forward saja.

PowerShell `D:\Programs\PowerShell\7\pwsh.exe`, workspace `D:\arbor-vitae`, npm/TEMP/TMP/Playwright/node-gyp/XDG/log Wrangler di D:, dependency lockfile, serta `Read-Host -AsSecureString` tetap diwajibkan. Token tidak dimasukkan ke chat atau Git. Tidak ada GitHub Actions. Skrip tidak menyalin kredensial cloud executor ke laptop.

Pemeriksaan sesudah deploy mencakup source metadata, satu versi 100%, semua binding/variable/secret-name, tiga cron, build 058, empat route dan **66 SHA-256/MIME**, termasuk byte HTML entry pada `/`. Verifikasi HTML baru mencegah klaim rilis hanya berdasarkan JS/CSS yang terunggah.

### Receipt dan verifikasi sesudah deployment 058

Output Windows yang diterima pada 21 Oktober 2026 mencatat source `4ee6120cce36cab9dcc0faf7410f79ba22487fdf`, Version ID `6b2d1731-8883-4176-9eff-6014c55ef251`, Deployment ID `f9415c88-1fa4-4b71-b1ba-cd617686dc06`, tiga cron yang sama, empat route HTTP 200, 66 SHA-256 aset termasuk entry HTML, serta build `ARBOR-MARATHON-058-RC1`. Script mencapai pesan final verified deployment; worktree Windows bersih.

Percobaan pertama berhenti dengan 84 tes lulus dan satu `ECONNRESET` pada request HEAD setelah publikasi fixture HTML 200 MiB. Penyebab transport belum terbukti. Tes terpisah di Windows Node v24.19.0 kemudian lulus (1/1, byte-identical readback), dan workflow canonical diulang hingga deployment serta verifikasi akhir selesai. Tidak ada penghapusan tes, bypass guard, atau perubahan source untuk menyamarkan kegagalan pertama.

Pemeriksaan publik independen sesudah receipt mengonfirmasi build 058, empat route dan 66 aset: 20 cocok byte langsung, 46 cocok setelah normalisasi line ending CRLF Windows terhadap checkout LF executor. Detail status, MIME dan SHA-256 ada di `docs/evidence/marathon058/postdeploy-public-verification.json`. Pembacaan publik tidak membuktikan Version ID atau traffic Cloudflare; kedua identifier tetap bersumber dari receipt Windows.

Guard default script masih menyimpan baseline 057 untuk deployment yang telah selesai ini. Deployment berikutnya harus direkonsiliasi terhadap versi/source 058 di atas; jangan menggunakan default lama atau melewati penolakan guard. Commit dokumentasi receipt tidak mengubah source yang sedang ter-deploy dan tidak memerlukan deployment ulang.

Acceptance authenticated tetap diperlukan: portal desktop/mobile, tema seluruh Learning, upload HTML 90 MiB dan mendekati 200 MiB pada kelas yang sah, readback/iframe interaktif, PDF/offline/stabilo, login dan pembayaran. Source provider Microsoft/Google nyata tidak dianggap berizin berdasarkan token Cloudflare. Deployment dan aset sudah terverifikasi; perilaku authenticated produksi tersebut belum diklaim lulus.

Rollback kode jika regresi kritis: baca ulang deployment aktif dan pastikan milik rilis ini, kemudian gunakan Wrangler rollback melalui PowerShell pada version 057 di atas dengan konfigurasi `wrangler.mahasiswa.jsonc`; jangan reset database, membalik migration, menghapus R2, kunci, consent, catatan atau dokumen offline. Verifikasi kembali versi/source/settings/cron dan aset source 057. Rollback belum dijalankan. Sesi upload lama tetap mempunyai format kompatibel; kode 057 akan membawa kembali keterbatasan timeout lamanya.
