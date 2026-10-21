# Arbor Vitae 059: Finance, login, musik

Tanggal: 21 Oktober 2026 WIB. Baseline branch `feat/arbor-final-implementation`: `07bded0c21528dc4aa1403e1935606381482e2b9`. Kandidat build `ARBOR-MARATHON-059-RC1`. Status: implementasi dan pengujian lokal selesai; **belum di-deploy**. Deployment dilakukan Founder melalui PowerShell 7 dan Wrangler pada `D:\arbor-vitae`.

## Temuan dan patch terfokus

### Finance dan Focus Notes

Screenshot menunjukkan error klasifikasi di Finance maupun portal, overlay pengambilan data, dan `LEGACY_KEY_UNAVAILABLE` pada catatan. Referensi `ERR-...` dibuat acak pada browser; screenshot tidak menetapkan penyebab request produksi yang gagal.

Source `classification-r7-hotfix4.js` mendengarkan event sesi/periode global dan memanggil refresh tanpa pemeriksaan surface. `initialize` juga mengantre pemanggilan baru setelah inisialisasi yang masih berlangsung. Patch membatasi inisialisasi/refresh pada Finance, membagikan satu refresh akun/periode, serta memagari hasil, error, dan rendering terhadap perubahan akun/surface/periode. Status serta kode error aman tetap dicatat tanpa isi data/token.

`loadAllData` mempunyai overlay global berbasis hitungan. Setiap pemuatan kini mempunyai pelepas overlay sendiri: pindah dari Finance melepaskan hanya bagiannya, hasil terlambat tidak mengubah workspace tersembunyi, dan `finally` tidak mengurangi hitungan dua kali. Data yang sudah tersimpan tidak dihapus.

`finance-sync.js` memberi pembacaan status/query maksimal dua percobaan pada timeout/network/HTTP sementara, masing-masing 15 detik dan jeda 350 ms. Write/migration tetap tidak diulang otomatis dan tetap memakai batas 60 detik. Perubahan akun menghentikan pengiriman berikutnya. Ini bukan bukti bahwa penyebab kegagalan upstream akun produksi telah ditemukan.

Untuk catatan, kunci yang tidak ada tidak dapat direkonstruksi. Patch mempertahankan lookup session/trusted-device lama, menggabungkan lookup bersamaan, dan memagari pembukaan kunci terhadap logout/pergantian identitas. Tombol **Buka dengan Recovery Key lama** membuka dialog atas tindakan pengguna. Recovery Key Privacy Vault lama membuka DEK dan memvalidasi proof AES-GCM dengan AAD akun yang sudah dipakai backend. Semua operasi kunci berlangsung di browser; hanya record verifier/wrapped key akun sendiri yang dibaca melalui API native yang telah diautentikasi. Key tidak dikirim, disimpan ke storage, dicatat, atau dimasukkan ke URL. Kunci hanya hidup dalam memori sesi; tidak ada regenerasi, penggantian ciphertext, atau bypass akun. Recovery Key pendaftaran baru tidak menggantikan Recovery Key Vault lama. Bila kunci lama hilang, patch tidak menjanjikan pemulihan data.

### Login Anime Experience sejak awal

Anime sudah menjadi default JavaScript, tetapi stylesheet login Anime sebelumnya baru dimuat oleh loader dinamis setelah early startup dapat memperlihatkan form. HTML sekarang mendeklarasikan default Masculina dan stylesheet login kritis langsung. Background memakai WebP existing (mobile 900 / desktop 1448) dan preload sesuai viewport, bukan PNG 2,8 MiB. Script runtime mulai di-preload bersama tanpa mengubah urutan eksekusinya. Loader mengenali stylesheet yang sama sehingga tidak menambah salinan.

Palet Neon pada mode login OFF diganti palet Senja. Pilihan OFF dan preferensi akun tetap dihormati; karakter tidak dipaksakan kepada akun yang sengaja menonaktifkannya. Finance mempertahankan tema sendiri. Posisi dan drag karakter login native tetap lulus uji. Tidak ada aset visual baru.

### Musik dan panel HP

Sebelumnya engine mengunduh seluruh blob sebelum memainkan shared track; panel menonaktifkan seluruh transport selama promise itu berlangsung. Patch membiarkan kontrol jeda/next/pilihan tetap bekerja, membatalkan fetch atau stream yang digantikan, dan mengabaikan hasil pilihan lama. Handler interaksi pertama tidak lagi berlomba dengan tombol Putar di panel. Event sesi berulang untuk akun yang sama tidak memulai ulang lagu.

MP3 berizin memakai fetch native dengan bearer, lalu MediaSource `audio/mpeg` bila Audio native/browser mendukungnya. Chunk pertama dimasukkan ke buffer untuk memulai audio sebelum unduhan lengkap; idle stream dibatasi 20 detik dan pembukaan/append media dibatasi lima detik. Jeda membatalkan stream yang belum lengkap; resume mengambil sumber lagi secara aman. Browser/format yang tidak mendukung MediaSource memakai blob dengan deadline 20 detik. Tidak ada endpoint publik/ticket baru, token dalam URL, atau pelebaran permission.

Cache RAM dibatasi dua file yang masing-masing maksimal 5 MiB, dipisahkan akun, dan dibersihkan pada pergantian akun/revisi katalog. File lebih besar tetap dapat diputar tetapi tidak ditahan di cache ini. Stream terputus memberi error aman dan retry eksplisit, bukan reload tanpa batas.

Panel HP dibatasi 330 px, padding 12 px, cover 44 px, tombol putar 56 px, serta target sentuh minimal 44 px. Daftar lagu mempunyai scroll sendiri. Menu pengaturan memakai tiga titik vertikal. Kontrol volume, lanjut otomatis, acak, fokus keyboard, Escape dan teks 200% tetap bekerja. Arah visual mengikuti mockup Founder, ENERGY 1 / RHYTHM 1 / MOTION 1; warna/hirarki existing dipertahankan. Tidak ada animasi baru atau aset generatif. Pemeriksaan visual screenshot lokal: `/workspace/.cache/focused059-screenshots/music-390.png`.

## Pengujian dan batas bukti

- Gerbang canonical dari script deployment: **40 + 85 = 125/125** tes lulus, termasuk keamanan/delegasi, readback, consent, recovery, SQLite Durable Object, serta HTML tepat 200 MiB pada workerd/R2 lokal.
- `FOCUSED_059.mjs`: **3/3**, termasuk dalam 125 di atas. Kunci salah/akun lain/logout ditolak; catatan tetap terenkripsi; key tidak dipersist atau dipost; retry read dibatasi; write tidak diulang; overlay lain dipertahankan.
- Browser rilis akhir: **10/10** (enam kasus 059, tiga 058, satu portal). Audio native berkas MP3 existing benar-benar memajukan `currentTime` sebelum respons tertunda selesai, membatalkan dan melanjutkan stream, memakai cache setelah penerimaan lengkap, serta tidak restart akibat event sesi. Fallback blob juga diuji dengan WAV dan audio fixture lama.
- Browser regresi tambahan: **15 lulus, satu semula skip** dari 16 kasus. Tes Logika asli yang semula skip kemudian dijalankan terpisah dengan path berkas sah dan **lulus**, termasuk profil normal/cache lama, halaman berikutnya dan offline.
- Login/Back/OAuth consent browser native: **2/2** menurut hitungan Node (parent dan subtest), termasuk posisi/drag kedua karakter pada emulasi mobile. Tidak diklaim sebagai dua alur login independen.
- Fixture deployment: **60/60**, termasuk aset klasifikasi lama ditolak, race, source/version, cron, bindings, mime, runtime, serta entry HTML.
- Syntax JavaScript, JSON, whitespace, hash runtime PDF.js dan production build dry-run lulus. Tidak ada script lint/typecheck terpisah dalam package.
- Tes tambahan `AI_CONNECTOR_009_finance.mjs` tetap gagal pada ekspektasi `complete` versus `needs_account` (baris 38). Kegagalan identik direproduksi pada baseline bersih `6cece0d`; file tes dan domain Finance server baseline itu identik dengan baseline rilis 058 untuk jalur tersebut. Tidak diubah atau dihitung lulus. Log eksplorasi 125 kasus lama berisi 124 lulus + kegagalan tambahan ini; log gerbang canonical final terpisah berisi seluruh 125 lulus.

Kelompok browser sebagian diulang dan tidak dijumlahkan sebagai semua kasus unik. Tidak ada pengujian perangkat fisik Android/iOS/Instagram, akun Finance produksi, kunci asli pengguna, atau provider OAuth nyata. Kegagalan upstream asli Finance dan ketersediaan kunci pengguna belum dapat diverifikasi dari screenshot. Tidak ada perubahan schema, dependency, subscription/RBAC, secrets, bindings, cron, Finance records, PDF, anotasi atau cache offline privat.

## Handoff produksi dan rollback

Produksi terakhir dari receipt Windows terverifikasi:

- URL `https://mahasiswa.arborvitae.workers.dev`, Worker `mahasiswa`.
- Version ID `6b2d1731-8883-4176-9eff-6014c55ef251`.
- Deployment ID `f9415c88-1fa4-4b71-b1ba-cd617686dc06`.
- Source commit `4ee6120cce36cab9dcc0faf7410f79ba22487fdf`, build `ARBOR-MARATHON-058-RC1`.

Pembacaan publik sesi ini masih mengonfirmasi build 058. `-VerifyOnly` dari executor ditolak Cloudflare `10000 Authentication error`; receipt versi/source tetap berasal dari Windows. Script dan wrapper sudah diperbarui agar memeriksa versi/source 058 itu sebelum deploy 059. Guard tidak dilewati. Shared Cloud parsial tetap harus nonaktif. Setelah deploy, script memverifikasi 67 aset (menambahkan `classification-r7-hotfix4.js`), entry HTML, MIME/hash, build 059, satu versi aktif, source, bindings, secret names dan cron.

Founder melakukan fast-forward commit kandidat setelah branch/origin/remote/worktree diperiksa, lalu menjalankan `scripts/Deploy-ArborMarathon055.ps1 -TargetCommit <full-commit>`. Nama wrapper dipertahankan. Gunakan `D:\Programs\PowerShell\7\pwsh.exe`; TEMP/TMP/npm/Playwright/node-gyp/XDG/log di D:. Bila token diperlukan, hanya `Read-Host -AsSecureString` di terminal. Tidak ada GitHub Actions atau deploy dari executor.

Acceptance sesudah receipt: buka Finance dari portal, ganti periode/keluar selama loading, pastikan tidak ada toast Finance di Learning/portal, lalu periksa data aktual. Jika kunci catatan tidak tersedia, buka dialog Recovery Key lama pada perangkat sendiri tanpa mengirim nilainya ke chat. Periksa login melalui browser biasa serta Instagram; uji mulai/jeda/next/resume, format fallback dan panel musik di HP. Uji provider dan dokumen tetap terpisah.

Rollback bila ada regresi kritis: rekonsiliasi deployment aktif, rollback Worker melalui PowerShell/Wrangler ke versi 058 di atas, dan verifikasi source/settings/cron/aset 058. Jangan menghapus storage, mengubah DEK, mereset database atau mengembalikan data pengguna. Patch tidak memigrasi data sehingga rollback kode tidak memerlukan rollback database. Rollback belum dijalankan.
