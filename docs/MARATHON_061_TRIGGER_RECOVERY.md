# Pemulihan deployment 061 setelah pembaruan cron terputus

Tanggal: 22 Oktober 2026. Commit yang diharapkan sudah terunggah: `f85327f3f63c3e08ae4124e89308da6c5a76cc3e`. Build: `ARBOR-MARATHON-061-RC1`.

**Pemulihan selesai berdasarkan output PowerShell pengguna, 22 Oktober 2026 pukul 09:00:49 WIB.** Version `645c512f-6655-467a-b990-9265bcfd9e13`, deployment `d2a281ab-62b4-4b83-b53f-94231ef7278a`, source sesuai, traffic 100%, ketiga cron dan aset terverifikasi. Secret pembungkus Notes tersedia. Tidak ada upload ulang selama recovery. Lihat [receipt](production/ARBOR_061_RECEIPT.json). Bagian berikut merekam investigasi dan prosedur historis; penerimaan fungsi aplikasi tetap terpisah.

## Status yang terbukti

- Log pengguna menunjukkan upload Worker selesai, route workers.dev berhasil dipasang, lalu kategori Cron schedules gagal dengan `fetch failed`. Wrangler menyatakan perubahan trigger yang berhasil tidak di-rollback.
- Pembacaan publik sesi ini mengembalikan HTTP 200 dan build `ARBOR-MARATHON-061-RC1`.
- Metadata pengelolaan Cloudflare dari lingkungan ini tetap ditolak HTTP 401/code 10000. Version ID, deployment ID, source annotation, jadwal aktual, dan seluruh hash aset belum dapat diverifikasi secara independen di produksi pada sesi ini.
- Penyebab jaringan atau izin di balik `fetch failed` belum terbukti. Pesan itu bukan bukti bahwa seluruh deployment dibatalkan.

Implementasi Wrangler yang terpasang melakukan PUT array cron pada endpoint `/workers/scripts/mahasiswa/schedules`. Kegagalan kategori trigger dilaporkan setelah hasil kategori lainnya dikumpulkan. Karena itu, menjalankan ulang deploy dengan guard versi lama dapat berhenti atau mengunggah ulang Worker yang sebenarnya sudah aktif.

## Alur pemulihan

`scripts/Recover-ArborMarathon061.ps1` tidak mengunggah kode Worker. Ia:

1. Memeriksa checkout bersih, commit yang diharapkan tersedia, serta tidak ada perbedaan aset publik/config/runtime verifier dari commit tersebut. Pin PDF.js harus lulus.
2. Membaca deployment tunggal dengan traffic 100% dan mencocokkan annotation source tepat dengan commit yang diharapkan. Source berbeda menghentikan proses sebelum penulisan.
3. Memeriksa keberadaan secret pembungkus Notes, Shared Cloud tetap nonaktif, serta snapshot binding untuk mendeteksi perubahan selama pemulihan.
4. Membaca cron. Jika ketiganya sudah benar, tidak melakukan PUT. Bila daftar kosong atau hanya berisi sebagian dari tiga cron resmi, memulihkan set resmi: `* * * * *`, `17 2 * * *`, `23 * * * *`. Cron asing atau respons tidak valid menyebabkan proses berhenti.
5. Menulis jadwal paling banyak satu kali, setelah pemeriksaan ulang deployment dan binding. Jika respons PUT hilang, keberhasilan hanya dapat diterima berdasarkan GET jadwal aktual; tidak ada blind retry penulisan.
6. Membatasi retry GET ke tiga percobaan untuk kegagalan sementara. HTTP 401/403 tidak diulang.
7. Memanggil verifier resmi `Deploy-ArborFinal.ps1 -VerifyAssets` dengan version/source yang baru dibaca. Ini menjalankan verifikasi cron, metadata, build, MIME/CSP dan SHA256 aset publik sesuai manifest.
8. Membuat receipt unik melalui `Read-ArborProduction.ps1`, memeriksa source/version/deployment/build/traffic/secret, lalu memeriksa deployment, binding dan cron sekali lagi.

Secret, variabel, binding, route, data, dan traffic Worker tidak ditulis oleh helper ini. Satu-satunya mutation yang diizinkan adalah pemulihan tiga cron resmi ketika set aktual merupakan subset yang dikenal. API jadwal tidak menyediakan transaksi lintas deployment; pemeriksaan sebelum/sesudah mendeteksi perubahan konkuren, dan hasil belum boleh dinyatakan final jika terdeteksi race.

Snapshot binding dibandingkan selama sesi pemulihan. Snapshot lengkap sebelum unggahan awal tidak tersedia di receipt pengguna; helper tidak mengklaim pembuktian retrospektif semua nilai binding sebelum dan sesudah unggahan awal.

## Pengujian

- `tests/RECOVER_ARBOR_061.ps1`: 24/24 fixture lulus. Mencakup cron benar/tidak perlu menulis, subset/daftar kosong, cron asing, respons rusak, commit berbeda, split traffic, race deployment/binding/cron, secret hilang, flag Shared Cloud, checkout/aset/pin berbeda, aset/receipt gagal, GET sementara, GET gagal terus, HTTP 401, serta respons PUT hilang atau PUT tidak tersimpan.
- `tests/DEPLOY_ARBOR_FINAL_047.ps1`: 68/68 fixture lulus. Kasus tambahan memastikan kegagalan Wrangler setelah upload mengarahkan operator ke recovery dan tidak otomatis mengunggah ulang.
- AST PowerShell dan `git diff --check` diperiksa. Tidak ada perubahan pada frontend/backend produk, sehingga regresi aplikasi yang sudah diuji pada kandidat tidak dibuka ulang oleh perubahan script ini.
- Fixture tidak mengakses atau mengubah Cloudflare nyata. Pemulihan produksi kemudian dijalankan pengguna dan menghasilkan receipt yang tercatat di atas. Lingkungan ini tidak memperoleh akses pengelolaan Cloudflare independen.

Delivery Gate: PASS untuk perubahan operasi ini. Tidak ada UI/aset/konten produk baru; seluruh penulisan dibatasi ke cron resmi, source dan race diperiksa, kegagalan tetap memblokir klaim berhasil, dan token tidak masuk log atau receipt.

## Handoff

Ambil script terbaru dari branch `feat/arbor-final-implementation`, lalu jalankan lewat PowerShell 7:

```powershell
& .\scripts\Recover-ArborMarathon061.ps1 -ExpectedDeployedCommit 'f85327f3f63c3e08ae4124e89308da6c5a76cc3e'
```

Commit parameter adalah source Worker yang sudah dicoba diunggah, bukan commit baru yang hanya menambahkan alat recovery. Pada Windows gunakan executable `D:\Programs\PowerShell\7\pwsh.exe` dengan operator `&`. Receipt disimpan di `D:\ArborVitae-Development-Cache`.

Jika source ternyata berbeda atau keadaan produksi berubah, jangan melewati guard. Penerimaan Finance, Companion, provider PDF dan browser pengguna tetap terpisah dari verifikasi deployment/aset.
