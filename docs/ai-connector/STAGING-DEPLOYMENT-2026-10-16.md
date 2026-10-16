# Deployment staging, 16 Oktober 2026

Latest 0.3 staging deployment: `26ed3841-617d-4174-8c71-09f55f3790de`, version `3d751282-98d0-4f75-8c73-4748d130aaf4`, enabled. Learning/device code matches the new production feature set; existing isolated resources/secrets retained. Read-only preflight and corrected staging Neon CSP passed. Real staging accounts/native registration admin binding remain unavailable; no account or schema was copied from production. See STAGING-VALIDATION-0.3-2026-10-16.json.

Pembaruan: atas instruksi pemilik untuk menguji sendiri, konektor staging diaktifkan langsung dari workspace dengan Wrangler (`--keep-vars`), tanpa GitHub Actions. Deployment `a097d21d-a659-4260-a2e9-2e10259b0678` memberi 100% traffic pada versi `b74a7541-91fc-4745-9b1e-41272a75682b`. API Cloudflare mengonfirmasi `AV_CONNECTOR_ENABLED=true`, origin staging benar, dan kelima secret staging tetap terpasang. HTTPS metadata authorization server dan protected resource masing-masing HTTP 200; `/mcp` tanpa token HTTP 401. Ini pemeriksaan endpoint, bukan uji OAuth multi-akun. GitHub Actions run `38856637965` gagal sebelum ada langkah yang berjalan karena pesan billing/spending-limit akun. Produksi `mahasiswa` belum diubah: binding `AV_CONNECTOR_STORE`, `AV_CONNECTOR_SESSION_KEY`, dan origin konektor belum tersedia pada Worker aktif. Jalur upload aset konfigurasi produksi masih memerlukan rekonsiliasi sebelum perubahan aplikasi aktif dapat dijaga. Tes akun staging oleh pemilik belum dilaporkan.

Status sebelum aktivasi di atas: Worker staging ter-deploy dengan konektor nonaktif. HTTPS, isolasi binding, konfigurasi Auth, halaman publik dan browser hosted sudah diperiksa dari chat ini. OAuth multi-akun masih menunggu akun staging nyata serta akses administrasi Auth. Produksi belum diubah dan belum ada koneksi ChatGPT, submission, atau publikasi. Bukti pra-aktivasi: [HOSTED-VALIDATION-2026-10-16.json](HOSTED-VALIDATION-2026-10-16.json).

## Kelanjutan dari environment chat ini

Checkout tetap pada `feat/arbor-ai-connector`, HEAD `e9a5577`; remote juga masih menunjuk commit tersebut saat pemeriksaan. Sebelas perubahan lokal awal tetap tersedia, tetapi pekerjaan staging dari chat lain belum ada. Riwayat chat "Lanjutkan deployment Arbor Vitae AI" dipakai untuk memulihkan 60 perubahan berkas ke 31 berkas proyek. Backup berkas lokal sebelum pemulihan diverifikasi di `qa-local/preserved-before-recovery-20261016T051957Z.tar.gz`. Tidak ada reset, instalasi ulang schema, atau penggantian secret.

Cloudflare mengembalikan source dan source map versi staging aktif. Semua 51 modul Worker lokal setelah pemulihan cocok persis dengan source map tersebut. SHA-256 modul deployment `staging-entry.js`: `348052fd50d9df84901ef9e748e42a75a0c1cddb86ef24a232904d0f6d183a63`. Berkas bundle, build, pengujian, halaman informasi/legal, metadata publisher dan catatan deployment kini tersedia di checkout ini. Riwayat di bawah dipertahankan sebagai bukti sesi sebelumnya, bukan klaim bahwa seluruh pemeriksaannya diulang.

Environment yang terikat pada chat ini melaporkan `observations_current=true`, jaringan `unrestricted/enforced`, serta kedua binding Cloudflare `ready`. Request biasa memakai proxy dan trust CA bawaan. Pemeriksaan `python3 scripts/check-ai-connector-staging.py --output qa-local/hosted-staging-validation-2026-10-16.json` lulus:

- API deployment staging tetap mengonfirmasi versi `f57badcb-4c9f-4d6c-aae7-89b6f705b495`, traffic 100%, dengan flag `false` dan origin staging yang tepat.
- Tiga bucket R2 dan namespace Durable Object staging tidak beririsan dengan binding produksi. Ini pemeriksaan identitas resource, bukan pengujian isolasi data pengguna.
- Sembilan pemeriksaan halaman/aset HTTP lulus; delapan respons selain root cocok dengan berkas lokal. `/config.js` HTTP 200 menunjuk tepat ke Supabase `kppqamvpaceqggamvfbt` dan Data API Neon staging. Nilai publishable key tidak dicatat.
- Supabase settings dan JWKS HTTP 200. Pendaftaran email diaktifkan, tetapi `mailer_autoconfirm=false`. Endpoint Auth Admin dengan publishable key saja HTTP 401; tidak ada kredensial administrator Supabase atau koneksi manajemen Supabase yang tersedia pada tool sesi ini.
- Request Neon Data API tanpa token ditolak HTTP 400 dengan pesan bahwa Bearer JWT diperlukan. Ini bukan uji RLS dengan pengguna nyata. Tidak ada perintah SQL dijalankan.
- `/mcp` dan kedua metadata OAuth staging HTTP 503 `connector_not_enabled`. Metadata OAuth yang aktif dan penerbitan grant hosted belum diuji.
- Produksi `mahasiswa` tetap memakai versi `aaafb292-77f6-4339-a39d-9a9d3f809dde`, deployment `9e643111-7825-4068-9e14-4828569976c8`; `/mcp` produksi tetap HTTP 404. Referensi versi/binding ada di laporan JSON terbaru. Ini referensi rollback kode, bukan backup data atau bukti rollback yang dijalankan.

Setelah pemulihan, 37 tes core, dua tes browser fixture dan dry-run bundle lulus lagi. Tes browser HTTPS awal gagal karena Chromium host tidak dapat memakai database trust read-only. Runner lokal `bash scripts/run-ai-connector-hosted-browser.sh` menyelesaikannya dengan kontainer disposable, CA resmi environment, proxy Docker bawaan dan database NSS yang dapat ditulis di dalam kontainer. Tidak ada bypass proxy, `ignoreHTTPSErrors`, atau penonaktifan verifikasi sertifikat. Tes hosted publik lulus: 24 tampilan dokumen, light/dark, lebar 320/900/1440, navigasi keyboard ke dukungan, tautan antarhalaman legal, dan halaman consent. Email dukungan hanya diperiksa sebagai tautan, tidak dikirim pesan. Login, persetujuan OAuth, revokasi dan hak admin hosted belum dijalankan.

Pembuatan akun memerlukan koneksi manajemen Supabase yang diotorisasi, atau akun yang dibuat/dikonfirmasi melalui dashboard resmi proyek staging. Jangan mengarang alamat reviewer, menyalin akun produksi, mematikan konfirmasi email global, atau memakai JWT fixture sebagai pengguna hosted. Setelah dua akun terpisah dan identitas founder tersedia, jalankan matriks pada SECURITY-REVIEW.md dan aktifkan staging secara terkendali untuk pengujian tersebut. Installer schema penuh yang pernah ditolak automatic approval review tetap tidak dijalankan maupun dipecah.

Kebijakan publik diperiksa kembali di `https://developers.openai.com/plugins/plugin-guidelines`: akses akun berbayar yang sudah ada diizinkan, sedangkan upsell, penjualan layanan digital dan alur transaksi baru melalui integrasi dilarang. Belum ada kontrak distribusi publik yang disetujui untuk tool instruksi pembayaran dan perubahan langganan. Kemampuan native/private yang ada dipertahankan; tidak ada transaksi baru ditambahkan.

Schema resmi `agent-plugins.org` 1.0.0 berhasil diambil melalui HTTPS. Draft plugin lulus schema portabel; draft MCP dengan `extensions.com.openai.auth` yang didokumentasikan OpenAI ditolak schema dasar MCP karena properti tambahan. Rincian ada di [SCHEMA-VALIDATION-2026-10-16.json](SCHEMA-VALIDATION-2026-10-16.json). Konfigurasi OAuth tidak dihapus untuk memaksakan kelulusan. Validasi format/package OpenAI dan portal yang mendukung extension tersebut masih diperlukan sebelum submission.

## Kelanjutan pemeriksaan pada 04.57 UTC

Pemeriksaan environment aktif menunjukkan revisi 15 sudah diterapkan (`observations_current=true`, network policy `enforced`), tetapi ketiga hostname staging tetap tidak ada di effective allowlist. Request HTTPS normal melalui proxy ke Worker, Supabase JWKS, dan Neon Data API tetap ditolak `CONNECT 403`. Ini adalah penolakan jaringan environment, bukan hasil autentikasi atau bukti kegagalan aplikasi. Endpoint MCP produksi masih HTTP 404. Konfigurasi yang diedit perlu diterapkan ke environment yang terikat pada chat ini; menambah izin filesystem tidak mengubah allowlist jaringan.

Audit kode menemukan validasi scope menerima properti turunan objek JavaScript seperti `constructor`, `toString`, dan `__proto__`. Penerimaan ini direproduksi pada parser OAuth dan pembangun registry. Parser sekarang memeriksa properti milik daftar scope sendiri; registry juga mensyaratkan tipe string. Tidak ada bukti input tersebut memberi hak administrator pada tool yang sudah terdaftar. Uji baru memastikan scope ditolak sebelum consent dibuat, termasuk scope campuran, dan registry menolak nama turunan serta array.

Seluruh 37 test core dan dua test browser consent/admin lulus; dry-run bundle juga lulus. Test browser memakai akun fixture lokal, bukan akun staging nyata. Perbaikan kemudian di-deploy hanya ke staging dengan konektor tetap nonaktif, tanpa file secrets baru. API Cloudflare pada `2026-10-16T04:57:46.757732Z` mengonfirmasi:

- Deployment baru: `0b949935-4d9c-4afc-ade0-4c7a6e98d542`, dibuat `2026-10-16T04:57:10.586537Z`.
- Versi aktif: `f57badcb-4c9f-4d6c-aae7-89b6f705b495`, traffic 100%.
- `AV_CONNECTOR_ENABLED=false`; lima binding secret staging dan tiga bucket staging tetap tersedia. Nilai secret tidak dibaca atau dicetak.
- Produksi tetap pada deployment `9e643111-7825-4068-9e14-4828569976c8`, versi `aaafb292-77f6-4339-a39d-9a9d3f809dde`.

Deployment awal dan hasil sebelumnya di bawah dipertahankan sebagai riwayat. Pembaruan ini bukan bukti HTTPS/OAuth hosted atau integrasi ChatGPT.

## Otorisasi dan resource

Pemilik mengonfirmasi melalui screenshot bahwa Workers Free aktif dan R2 Paid sudah aktif. Screenshot R2 menunjukkan penggunaan yang dikenakan biaya saat itu $0,00, penyimpanan 543,36 MB, operasi Kelas A 5,28 ribu, dan Kelas B 1,35 ribu untuk periode yang ditampilkan. Informasi pembayaran pribadi pada screenshot tidak disalin ke repository.

Instruksi terbaru pemilik mengizinkan peluncuran segera tanpa menjadikan potensi biaya masa depan sebagai penghambat. Kelanjutan ini memakai layanan akun yang sudah aktif, tanpa upgrade paket atau perubahan metode pembayaran. Pemilik juga memilih organisasi Supabase `ahmadamirulmurtadho-lab's Org` untuk Auth staging baru. Metadata organisasi Supabase menunjukkan paket free. Neon produksi yang ditemukan berada pada organisasi dengan subscription `free_v3`; produksi tidak diubah.

Resource baru yang dibuat:

| Resource | Identitas |
| --- | --- |
| Worker staging | `arbor-vitae-ai-connector-staging` |
| Bucket assets staging | `arbor-connector-staging-assets` |
| Bucket chat staging | `arbor-connector-staging-chat` |
| Bucket system staging | `arbor-connector-staging-system` |
| Supabase Auth staging | `kppqamvpaceqggamvfbt`, Arbor Vitae Connector Staging, Singapore; `ACTIVE_HEALTHY` |
| Neon staging | `ancient-forest-72623192`, arbor-vitae-connector-staging, PostgreSQL 18, Singapore |
| Branch / database staging | `br-odd-scene-azlf50rf` / `neondb` |
| Neon Data API staging | `https://ep-late-silence-azd8vt48.apirest.c-3.ap-southeast-1.aws.neon.tech/neondb/rest/v1` |

Neon staging adalah project kosong baru, tanpa clone atau salinan data produksi. Auth Data API memakai external JWKS `https://kppqamvpaceqggamvfbt.supabase.co/auth/v1/.well-known/jwks.json`, audience `authenticated`, dan `add_default_grants=false`. Percobaan pertama pembuatan project dengan pengaturan suspend ditolak HTTP 412; daftar project memastikan belum ada project tersebut sebelum pembuatan ulang tanpa pengaturan suspend. Tidak ada project duplikat yang dibuat.

Kunci `AV_CONNECTOR_SESSION_KEY` staging dibangkitkan secara kriptografis, independen, dan dipasang sebagai Worker secret. Binding Auth/publishable key dan Neon staging dipasang menggunakan `--secrets-file`; nilai kunci tidak dicetak atau dimasukkan ke source. Tidak ada `AV_CONNECTOR_DEV` pada deployment hosted. Founder staging dan akun pengujian nyata belum dipasang. Jangan menyalin secret atau akun produksi sebagai pengganti.

## Upload dan deployment yang terkonfirmasi

Upload awal dengan `wrangler.connector.jsonc` berhenti pada upload static assets. Log menunjukkan integrasi kredensial environment menolak autentikasi token upload sementara dengan pesan `Unauthorized: authentication failed for integration codex-secret-api.cloudflare.com`. Operasi akun/bucket dengan token deployment tetap berhasil. Token tidak diminta melalui chat atau diekstrak untuk melewati integrasi.

Alternatif `wrangler.connector.bundle.jsonc` memakai upload kode Worker biasa yang didukung. Build menyertakan 11 file konektor dari source sebagai aset embedded. Aset aplikasi umum yang sudah publik dibaca dari deployment `mahasiswa`; ini bukan proxy API atau akses data produksi. Router hanya meneruskan GET/HEAD untuk path aset yang dibatasi, menghapus query dan kredensial pengguna, menolak redirect ke host luar/API, dan menghapus Set-Cookie. `/config.js`, `/api/*`, dan OAuth tetap diproses aplikasi dengan binding staging. Jalur ini hanya mengubah entry staging; konfigurasi produksi asli tidak diganti.

Perintah deployment:

```sh
XDG_CONFIG_HOME=/workspace/.cache/arbor-wrangler CLOUDFLARE_SEND_METRICS=false \
  node_modules/.bin/wrangler deploy --config wrangler.connector.bundle.jsonc \
  --secrets-file /path/to/private-staging-worker-secrets.json
```

File secrets adalah input privat sementara, bukan bagian repository atau release kit. Jangan memasukkan nilainya ke perintah literal, chat, atau arsip. Pengulangan deployment harus mempertahankan kunci staging yang sudah ada; jangan membangkitkan kunci baru sebagai bagian rutin deploy.

Wrangler mencatat upload dan deploy triggers berhasil, tetapi proses shell akhirnya mengembalikan exit 1 tanpa error akhir setelah pesan sukses. Karena itu tidak dilakukan retry deployment berdasarkan exit code saja. API berikutnya mengonfirmasi keadaan yang benar-benar aktif:

- Deployment: `da1025fd-d45a-40bc-8d39-db88cdcdb217`, dibuat `2026-10-16T04:30:03.147631Z` (11.30 WIB).
- Versi: `bbb7fd18-496d-45cc-92dc-83c0a4354887`, traffic 100%.
- URL dari deployment: `https://arbor-vitae-ai-connector-staging.arborvitae.workers.dev`.
- Subdomain Worker aktif. Preview URLs juga aktif secara default pada deployment ini.
- API settings mengonfirmasi binding R2, dua Durable Objects, origin staging, Auth/Neon staging, dan secret enkripsi.
- `AV_CONNECTOR_ENABLED=false` dan `AV_CONNECTOR_SERVE_CONFIG=true`.

Bundle: 1831,32 KiB, gzip 408,78 KiB; startup yang dilaporkan Wrangler 137 ms. Ini hasil deployment, bukan benchmark kapasitas.

## Database dan keamanan

Database Neon staging terkonfirmasi kosong sebelum setup. Fungsi `auth.user_id()` dan `auth.jwt()` tersedia dari konfigurasi Data API. Automatic approval review menolak percobaan installer schema aplikasi penuh karena luasnya DDL, perubahan policy/constraint, update, revoke, dan definisi yang dapat menghapus data. Installer tersebut tidak dijalankan dan tidak dipecah untuk melewati penolakan.

Alternatif yang lebih sempit diterapkan: `database/ACMS_AI_CONNECTOR_STAGING_READONLY_001.sql`, hanya untuk tiga tabel katalog baru. Ini bukan instalasi schema aplikasi penuh atau bukti kesiapan semua fitur native.

Query metadata database setelah setup mengonfirmasi untuk `av_library_books`, `av_library_labels`, dan `av_library_book_labels`:

- RLS aktif pada ketiganya.
- `authenticated` mendapat SELECT.
- `authenticated` tidak mendapat INSERT, UPDATE, atau DELETE.
- `anonymous` tidak mendapat SELECT.
- Policy hanya mengizinkan buku published, label aktif, dan mapping yang merujuk ke keduanya.

Tidak ada data pengguna atau buku produksi yang dimasukkan. Bridge database native untuk operasi Library administratif belum dikonfigurasi. Akun reviewer serta pengujian login/OAuth nyata tetap diperlukan; seed row atau JWT fixture lokal bukan penggantinya.

## Pengujian dan hambatan tersisa

`npm run test:connector` lulus 36 test core. Tiga test baru memeriksa aset embedded, HEAD/metode, penolakan path privat, penghapusan query/kredensial, pembatasan redirect, dan error aman ketika sumber aset gagal. Dry-run konfigurasi bundle lulus sebelum deployment. Suite browser dua test dan regresi Learning/Thalamus 27 test dari kelanjutan sebelumnya tetap tercatat sebagai hasil fixture lokal, tanpa klaim sebagai uji akun hosted.

Status readiness environment kini `ready` untuk kedua variabel Cloudflare, dan network policy `enforced`. Akses API Cloudflare, Supabase MCP, dan Neon MCP berhasil. Akan tetapi, HTTP dari executor ke ketiga host resource baru ditolak oleh proxy dengan `CONNECT 403`:

```text
arbor-vitae-ai-connector-staging.arborvitae.workers.dev
kppqamvpaceqggamvfbt.supabase.co
ep-late-silence-azd8vt48.apirest.c-3.ap-southeast-1.aws.neon.tech
```

Pemilik telah diminta menambahkan ketiganya ke Allowed hosts environment melalui mekanisme pengaturan yang didukung. Tidak ada bypass proxy. URL staging terkonfirmasi sebagai hasil deploy/API, tetapi respons HTTPS, rendering aset publik, Auth, dan OAuth belum terverifikasi dari executor. Dengan flag nonaktif, respons MCP yang diharapkan adalah 503; itu belum diklaim sebagai observasi HTTP staging.

Sesudah akses tersedia: verifikasi halaman/config/metadata, siapkan akun staging khusus melalui Auth Admin API atau dashboard resmi, jalankan login dan matrix multi-akun termasuk revokasi/admin, lalu enable hanya setelah binding serta keamanan teruji. Produksi memerlukan hasil tersebut dan snapshot rollback baru. Pembatasan kebijakan pembayaran digital untuk submission publik tetap terpisah dari uji koneksi privat.

Tidak ada deployment ulang produksi `mahasiswa`, push Git, hosted CI, plugin privat, atau submission ChatGPT dalam kelanjutan ini.

Delivery gate: PASS untuk secret handling (nilai di luar source/arsip), isolasi resource (project/bucket baru), registry regression (36 core), bundling (dry-run dan versi API terkonfirmasi), serta klaim faktual. Gate HTTPS/OAuth hosted dan produksi masih tertahan akses; tidak ada klaim bahwa konektor sudah dapat dipakai.
