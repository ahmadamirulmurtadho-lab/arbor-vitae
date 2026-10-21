# Arbor Vitae Marathon 057

Tanggal laporan: 21 Oktober 2026 WIB (20 Oktober UTC). Build yang disiapkan: `ARBOR-MARATHON-057-RC1`. Baseline repository: `71d76de9e1641f619349c431736ca12f7cc54e9f`. Paket sumber: `Arbor_Vitae_Codex_Marathon_UPDATED_2026-10-20 (36).zip`, termasuk master prompt, Learning Home addendum, checklist, kebijakan kurasi, sepuluh aset yang disetujui, dan referensi visual. Screenshot referensi tidak dipasang sebagai UI.

**Status terbaru: rilis 057 berhasil di-deploy melalui PowerShell/Wrangler di Windows Founder.** Receipt 21 Oktober 2026 mencatat version `11fd4b3c-fe05-4698-8054-094862bfa740`, deployment `a8a2c5cf-bcb5-44ff-8eeb-14f37b4521cf`, source `6e192ec3dec76a7613ff3744620e300c7a0b6d27`, build 057 dan 65 aset terverifikasi. Pemeriksaan publik terpisah dari executor ini pada 07:26 WIB juga memperoleh build 057, empat route HTTP 200 dan 65 aset yang cocok: 20 identik byte, 45 file teks setara setelah normalisasi CRLF Windows. Pemeriksaan API pengelolaan Cloudflare dari executor ini masih ditolak dengan `10000 Authentication error`; receipt versi/deployment berasal dari Windows, bukan pembacaan API independen di sini. Acceptance fitur dengan akun/provider produksi tetap terbuka.

## Audit dan hasil implementasi

| Masalah | Bukti / akar masalah yang ditemukan | Perubahan canonical dan pengujian | Status |
|---|---|---|---|
| Komposisi portal tidak sesuai revisi ZIP | Portal lama mempunyai dua orb, teks pilihan layanan, logo/ikon lama, dan posisi drag yang kembali ke awal | `arbor-portal.js/css`: logo tepat di tengah horizontal; tiga orb berbeda membuka panel musik yang sama; delapan aset tersedia; satu tas yang disetujui; label visual dan tombol power disembunyikan; akses native tetap. Drag bebas, rotasi delapan arah dengan crop laki-laki spesifik, glow siluet pink, keyboard, pembatalan dan animasi sebelum navigasi diuji | Lulus browser lokal pada 320 sampai 1920 px |
| Duplikasi shortcut Pelajaran dan header sempit | Empat shortcut menduplikasi modul yang masih tersedia pada bagian Ruang belajarmu | `index.html`, dashboard CSS dan renderer native: hanya NeuroMetric di shortcut; ID empat modul dipertahankan pada navigasi asli; logo subject default; avatar, badge izin server, email panjang, pencarian dan pilihan blok responsif | Lulus pada 320/360/390/430/768/1024/1366 px |
| Tema Finance dan runtime anime bocor ke Learning/portal | Loader dan appearance memakai preferensi login/Finance tanpa membedakan surface; runtime yang selesai terlambat juga dapat menjadwalkan reload pada portal | `arbor-surface.js`, appearance, loader dan package: bedakan surface native; hentikan rendering dan nonaktifkan CSS anime pada Learning/portal; pulihkan di Finance/login sesuai preferensi. Hard unload tidak menjadwalkan reload di surface terisolasi | Lulus regresi login, Back/logout, drag mobile, navigasi dan pengujian tidak ada fetch paket Finance pada Home |
| Finance melakukan kerja Vault yang tidak perlu | `finance-sync.js` lama memanggil unlock sebelum mengetahui Finance server sudah diaktifkan | Baca status lebih dahulu; jalur migrasi yang memerlukan kunci tetap memakai unlock. Fixture baseline 89,30 ms, setelah 5,85 ms; read Vault turun 1 menjadi 0. Ini fixture terkontrol dengan latensi buatan, bukan Core Web Vitals produksi | Lulus fixture; profil produksi belum tersedia |
| Notes gagal memenuhi kontrak penyimpanan | Skema `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql` memerlukan `title=''`, `content='••••••'` dan kolom cipher. Compatibility Vault justru mengirim plaintext dan mengosongkan cipher; query Notes tidak memilih kolom cipher; UI tidak memverifikasi hasil tulis | Gunakan kembali DEK historis yang diverifikasi; AES-GCM dengan AAD native, tanpa kunci baru. Query memilih cipher. Create memiliki ID deterministik per akun/request, retry respons hilang membaca entri yang sama. Update/create/delete memerlukan readback; konflik payload dan perubahan akun ditolak; draft ambigu dipertahankan | Lulus kriptografi/readback/retry fixture. **Parsial:** akun/perangkat tanpa DEK historis belum dapat menyimpan Notes; tidak ada fallback plaintext |
| Kurasi dan unggah terlalu besar / kehilangan konteks | Kontrak impor plugin sebelumnya mengizinkan sepuluh berkas per batch, tanpa instruksi eksplisit kehilangan konteks | `config/curation_policy.json`, `connector/curation.js`, registry: kurasi maks. 10, unggah maks. 5 dengan impor individual/readback, catatan hanya dalam percakapan. Instruksi kehilangan konteks dan persetujuan rekurasi eksplisit; UNCERTAIN wajib rekonsiliasi. Native importer tetap memiliki atomisitas/dedup, tidak ada tabel manifest | Lulus simulasi 30 buku / 3 kurasi / 6 unggah. Bukan 30 impor provider nyata |
| Sampul hanya halaman pertama | Renderer PDFium dan preview browser mengunci halaman pertama | Pilih halaman pertama yang tidak kosong dari tujuh halaman awal; admin dapat memilih halaman manual. Halaman terpilih dicatat, penulisan tetap memakai CAS/readback dan validasi gambar; sampul valid tidak diganti otomatis. PDF asli dipertahankan | Lulus PDFium/workerd nyata dengan PDF sintetis enam halaman kosong + halaman 7; bukan uji buku The Obstacle Is the Way asli |
| Cover HTML dan menu card | Cover HTML ditolak oleh jalur metadata; card menampilkan aksi di luar menu | Izinkan cover HTML `manual_upload` saja, JPG/PNG/WebP maks. 2 MiB melalui validator native; palsu/blank/oversize/RBAC ditolak. Edit/offline di menu kanan atas, tutup setelah aksi/Escape; PDF picker tetap PDF saja | Lulus storage readback, dua HTML SOCA lampiran dan browser; batas HTML 200 MiB tetap |
| Deskripsi General Library | Clamp dan disclosure sudah ada; teks tombol masih berbeda gaya dari revisi | Pertahankan node teks asli dan clamp dua baris; disclosure kecil, nonbold, tanpa underline; keyboard, overflow, reduced motion, admin edit dan consent tidak diubah | Lima regresi browser presentasi lulus |
| Tools kalender/alarm/Notes/fokus | Modul native memakai IndexedDB terenkripsi / Vault / timer lokal; registry server tidak mempunyai akses sah ke kunci browser | 27 capability dari satu kontrak native + pairing, dua scope baru `productivity:read/write`, review tiap operasi pada perangkat, hasil tetap lokal kecuali pembagian terpisah maks. 2000 karakter/dua menit. Server memvalidasi akun, scope, revokasi, hash payload, nonce, snapshot dan receipt; lock terpisah dari Finance; pemilik lama tidak dapat melepas lock pengganti | Unit, coordinator dan browser lintas tab lulus; koneksi ChatGPT hosted belum diterima |
| Kalender/fokus belum memenuhi metadata baru | Kalender tidak mempunyai recurrence/timezone; timer memakai storage global tanpa pemilik | Perluas record native: recurrence harian/mingguan/bulanan, IANA timezone, lokasi terenkripsi, related note, occurrence snooze/history. Pembuatan key IndexedDB atomik agar first-use tidak saling menimpa; request berbeda payload konflik termasuk sesudah reload. Timer dan histori completion baru dipisah per akun; key global lama dipertahankan tanpa menebak pemilik | Browser native dan batas tanggal/DST/rentang lulus; push tetap best effort |
| Tautan GPT setelah login | Link login menunjuk URL ChatGPT plugin lama, di luar alur pengelolaan OAuth native | Link menuju `/ai-connector`, tetap memakai login dan consent OAuth native | Regresi OAuth/PKCE/revokasi dan login lokal lulus. Listing/plugin ChatGPT eksternal dan callback hosted belum diverifikasi |
| Copy pembayaran menjanjikan hasil yang belum dibuktikan | UI menyamakan akses sementara dengan verifikasi pembayaran | Copy membedakan diterima, akses sementara, dan verifikasi administrator; waktu WIB; tidak menjanjikan SLA AI satu menit tanpa bukti | Kebijakan, legal consent, durasi paket dan otorisasi pembayaran tidak diubah |

## Batas yang masih terbuka

- Akar masalah Notes di atas terbukti terhadap **source dan skema repository**, bukan inspeksi database/log Neon produksi. Akun baru tanpa DEK Vault historis membutuhkan rancangan/migrasi pemulihan kunci canonical yang aman sebelum Notes dapat dinyatakan pulih untuk semua akun. Recovery Key v2 tidak diperlakukan sebagai DEK atau dikirim ke GPT.
- Registry produktivitas mencakup operasi yang benar-benar ada atau diperluas pada modul native. Group/label Notes dan target belajar CRUD belum memiliki model canonical yang terverifikasi; tidak dibuat penyimpanan paralel atau tool palsu. Pencarian judul/isi dan pin Notes tersedia; pencarian kalender dapat memakai rentang dan hasil yang dibagikan. Konflik jadwal memerlukan read-before-write, bukan klaim penjadwalan otomatis bebas konflik.
- Alarm berulang disinkronkan dari browser berizin ke scheduler/push native untuk tujuh hari mendatang. Tidak menjanjikan alarm OS presisi atau renewal tanpa browser. Real push pada perangkat, izin sistem, Safari/iOS/Android fisik belum diuji.
- Rekonsiliasi operasi produktivitas UNCERTAIN membutuhkan receipt asli di tab asal dan pemeriksaan manusia terhadap data native. Receipt hilang tidak menyebabkan eksekusi ulang; perlu tindak lanjut resmi. Keadaan tidak dihapus paksa untuk membuka lock.
- Algoritme sampul memilih halaman nonkosong, bukan penilaian semantik/AI tentang sampul edisi resmi. PDF backend dibatasi 12 MiB; preview browser tetap jalur dokumen besar. Tidak ada pencarian atau penyalinan gambar internet tanpa izin/provenance.
- HTML interaktif diuji dengan dua file SOCA asli di sandbox CSP; jaringan dan akses session induk diblokir. Navigasi tautan relatif antardokumen dalam paket HTML bukan fitur yang ditambahkan. Dokumen HTML yang bergantung pada akses jaringan/parent origin memerlukan penyesuaian resmi.
- Shared Cloud 047 tetap **nonaktif**. Kredensial Cloudflare bukan kredensial Microsoft/Google. Tidak ada OAuth provider, folder privat, 30 impor nyata, pemulihan koleksi atau pengujian SharePoint baru yang diklaim.
- Tidak ada akses profiling produksi Finance, query-plan database, atau Core Web Vitals perangkat pengguna. Tidak ada perubahan index, skema SQL, billing, paket atau migrasi data produksi.

## Bukti pengujian

Lihat `ARBOR_MARATHON_057_EVIDENCE.json` untuk hasil, checksum aset, source baseline dan hash log. Pemeriksaan yang lulus:

- **85** unit/integrasi/workerd canonical: sources, default-off Shared Cloud, concurrency/idempotency, cover, native tools, consent, lessons, HTML tepat 200 MiB, dan Recovery Key.
- **34** keamanan/integrasi tambahan: marathon, OAuth001, delegation010, transport013. Pengujian lama OAuth refresh/delegation diperbarui setelah kegagalannya terlebih dahulu direproduksi pada baseline; kontrak persistent renewal/lazy provisioning native dipertahankan. Termasuk kegagalan render halaman manual yang mempertahankan sampul valid sebelumnya.
- **39 kasus browser unik**, termasuk subtest drag mobile: lessons 8, portal 1, marathon 4, login 2, Finance device 1, PDF cache 10, PDF worker 6, presentation 5, recovery onboarding 2. Kasus yang diulang tidak dihitung lagi.
- **58** fixture deployment PowerShell: guard versi/source/remote/dirty/settings/cron/race, dua gerbang test, build, MIME/hash aset termasuk logo, produktivitas, kalender dan Vault. Fixture tidak memakai Cloudflare atau deployment nyata.
- Node syntax, JSON parse, pinned PDF.js hashes, whitespace, dan Wrangler production dry-run. Tidak ada perintah lint/TypeScript typecheck terpisah dalam package proyek.

Dry-run baseline dengan dependency dan konfigurasi yang sama: 11.398,75 KiB / gzip 3.679,47 KiB; build 057: 11.414,09 KiB / gzip 3.684,29 KiB. Ini ukuran bundle Wrangler, bukan total gambar statis atau pengukuran waktu startup produksi.

PDF Logika berizin (1.018.044 bytes) diuji dengan bytes asli pada transport fixture: profil persisten biasa dengan Service Worker/cache lama, navigasi, dan pembacaan offline. Ini tidak membuktikan Google Drive atau sesi produksi berhasil. Dua file SOCA asli juga diuji pada viewer/CSP aplikasi, bukan HTML pengganti.

**Kegagalan yang tidak disembunyikan:** menjalankan 17 berkas backend bersamaan semula menutup socket workerd pada fixture 200 MiB; menjalankan suite yang sama berurutan lulus 85/85. Guard deployment kini mengatur `--test-concurrency=1` untuk suite berat. Delapan kegagalan pada tiga suite legacy tambahan (`AI_CONNECTOR_006_device`, `006_readiness`, `009_finance`) juga muncul identik pada baseline `71d76de`: kontrak pairing Finance sudah diganti direct-server, harness readiness kehilangan stub `reportError`, dan fixture default rekening mengasumsikan hasil `complete` tetapi mendapat `needs_account`. Kegagalan tersebut belum diperbaiki dan tidak dihitung sebagai lulus; kode transaksi Finance tidak dilonggarkan untuk menyesuaikan fixture. Regresi Finance yang relevan diperiksa lewat transport native, browser device, kompatibilitas index pairing lama, dan fixture aktivasi.

## Deployment, handoff dan rollback

Receipt produksi 057 yang diterima melalui PowerShell Windows:

- URL: `https://mahasiswa.arborvitae.workers.dev`
- Version ID: `11fd4b3c-fe05-4698-8054-094862bfa740`
- Deployment ID: `a8a2c5cf-bcb5-44ff-8eeb-14f37b4521cf`
- Source: `6e192ec3dec76a7613ff3744620e300c7a0b6d27`
- Build: `ARBOR-MARATHON-057-RC1`
- Empat route publik, 65 SHA256 aset, dan tiga jadwal cron dilaporkan terverifikasi oleh skrip canonical.

Baseline sebelum rilis ini adalah version `0e1a7f73-37d8-4231-a90a-d00f7a207795`, deployment `07e7ea18-ce13-474e-a8ee-a6167b33e917`, source `0be6efd0d79488f258c7dae223dd64bb13f88879`. Riwayat penolakan Cloudflare executor tetap disimpan sebagai bukti hambatan lokal, bukan status gagal deployment Windows. Tidak ada deployment staging yang dilakukan.

Default guard dalam source yang di-deploy masih menunjuk baseline 056 yang benar ketika rilis ini dimulai. **Jangan menjalankan ulang deployment atau melewati guard.** Pemeriksaan ulang saat ini harus memasukkan versi dan source 057 secara eksplisit. Sebelum rilis berikutnya, rekonsiliasi lagi source/versi/settings aktif dan uji perubahan guard; commit dokumentasi receipt ini bukan source Worker yang sudah di-deploy. Skrip tetap mewajibkan guard traffic 100%, bindings/secrets/variables, tiga cron, remote/clean commit, race, dry-run, build dan aset.

```powershell
& .\scripts\Deploy-ArborFinal.ps1 -VerifyAssets `
    -ExpectedProductionVersion '11fd4b3c-fe05-4698-8054-094862bfa740' `
    -ExpectedProductionSourceCommit '6e192ec3dec76a7613ff3744620e300c7a0b6d27'
```

PowerShell 7 portabel, TEMP/TMP/npm/node-gyp/Playwright/XDG/Wrangler log di D:, dependency lockfile, secure terminal input dan deployment langsung Wrangler tetap berlaku. Tidak ada GitHub Actions. Tidak ada deployment tambahan dari executor ini.

Bukti publik terbaru ada di `docs/evidence/marathon057/postdeploy-public-verification.json`. Gunakan akun pengujian untuk acceptance login/OAuth ChatGPT, Notes pada perangkat berkunci, kalender/push, portal/music, kedua HTML, cover, dan PDF normal/offline. Pemeriksaan asset/build tidak membuktikan alur tersebut. Seluruh batas pada bagian sebelumnya tetap berlaku.

Rollback hanya setelah membaca ulang versi/source/settings aktif. Versi baseline **056** di atas dapat dipulihkan melalui **PowerShell + Wrangler rollback**, dengan konfigurasi Worker yang sama; prosedur belum dijalankan. Pertahankan R2/Neon/Supabase, key/verifier recovery, semua ciphertext dan IndexedDB/OPFS pengguna, pairing dan audit, bindings/secrets/cron. Lebih baik forward fix untuk field kalender/fokus baru; kode lama mungkin tidak menampilkan recurrence/history baru walau datanya tetap tersimpan. Jangan purge cache privat atau melakukan reset database untuk rollback UI.

## Delivery Gate anti-slop

Direction: ilustrasi portal/aset yang dipilih Founder, Learning hijau netral dan struktur native. Dials: **ENERGY 2 / RHYTHM 2 / MOTION 2**. Glow pink hanya menandai double-tap karakter; orb musik dan tas memakai aset yang diminta, bukan ikon dekoratif baru. Ritme membedakan portal layar penuh, header akun ringkas, mata pelajaran, dan grid modul. Font UI sistem, teks hijau gelap pada permukaan terang, tanpa font/dependency baru.

- PASS Hard Gate: screenshot portal/Home pada rentang mobile-desktop diperiksa; browser menguji tidak ada overflow, hit area, label aksesibel, focus/keyboard/Escape, empty/loading/error, dan kontrol native. Tidak ada statistik/testimonial/tautan palsu; aset asli ZIP yang diminta. Copy yang diubah tidak memakai em dash; identitas brand/referensi lama tidak ditulis ulang.
- PASS Purpose Gate: pemisahan layer membuat drag dan navigasi berfungsi; glow memberi umpan balik tap; latar ilustrasi merupakan keputusan Founder; panel terang memberi kontras; tidak ada grids/shadows/animasi pemasaran baru.
- PASS Liveliness: dials dinyatakan, logo menjadi fokus portal, judul/subject menjadi fokus Home; spacing dan aksen hijau mengikuti UI proyek. Animasi terbatas pada drag/drop, glow dan disclosure; reduced motion dipertahankan.
- PASS Craftsmanship: bukti klik portal, setiap orb, tas, rotasi, cancellation, Back, login, pencarian, blok/subject, navigasi modul dan menu materi ada pada test browser. Screenshots evidence adalah DOM aplikasi dengan akun fixture berlabel, bukan mockup yang dipasang. Build dijalankan. Klaim produksi/performa/keamanan dibatasi oleh bukti yang tersedia.

Gate tersebut mencakup perubahan UI paket 057, bukan sertifikasi semua halaman lama atau penerimaan pada perangkat fisik/produksi.
