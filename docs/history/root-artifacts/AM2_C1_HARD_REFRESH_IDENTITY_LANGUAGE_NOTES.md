# ACMS R12 AM2-C1 — Hard Refresh, Identity Persistence & Indonesian Language Corrective

Date: 2026-08-20
Parent: `ACMS_R12_AM2_SYSTEM_MAINTAINER_ACTIVE_CONTROLLED_CANDIDATE_2026-08-20`
Status: **CANDIDATE — local executable QA PASS / Cloudflare dry-run & full browser runtime pending**

## Scope

Corrective update ini mempertahankan arsitektur dan capability System Maintainer AM2. Tidak ada migrasi database, perubahan schema, perubahan secret, atau perluasan hak destructive.

### 1. Tombol Muat ulang menjadi hard-refresh-like

`Muat ulang` sekarang:

1. meminta endpoint same-origin `/api/app-hard-refresh` dengan `cache: no-store`;
2. Worker mengirim `Clear-Site-Data: "cache"` saja;
3. Cache Storage ACMS yang tersedia di browser dibersihkan;
4. registrasi Service Worker diminta memperbarui diri;
5. halaman dimuat ulang menggunakan `window.location.reload()`.

Kontrak ini **tidak** menghapus cookie, `localStorage`, `sessionStorage`, session login, atau data aplikasi tersimpan. Tujuannya mendekati perilaku hard refresh/Ctrl+Shift+R tanpa menjadikan tombol reload sebagai reset data.

### 2. Corrective identitas/nama aplikasi

Modul personalisasi sekarang menyimpan *last-known identity snapshot* secara account-scoped di `sessionStorage` setelah branding berhasil dibaca/disimpan. Snapshot hanya berisi identitas tampilan non-secret (`app_name`, `app_short_name`, `app_subtitle`, `theme_key`).

Saat reload:

- snapshot akun aktif dipakai lebih dahulu sebagai fallback tampilan;
- server tetap menjadi sumber data utama;
- hasil fetch server yang sukses mengganti snapshot;
- kegagalan jaringan sementara tidak lagi langsung membuat tampilan jatuh ke nama default;
- tidak ada default identity yang ditulis balik ke server hanya karena fetch gagal.

### 3. Bahasa Indonesia dan kapitalisasi

Dilakukan corrective pass pada teks UI statis dan teks UI yang dihasilkan JavaScript, termasuk:

- `Podomoro` → `Pomodoro` pada teks pengguna;
- `Antar Periode` → `Antarperiode` pada label terkait;
- kapitalisasi judul/label menjadi *sentence case* sesuai konteks;
- `website` → `situs web`, `fullscreen` → `layar penuh`, `startup` → frasa Indonesia pada teks pengguna;
- `long break` → `rehat panjang`;
- `Default` → `Bawaan` pada opsi pengguna yang relevan;
- `tick` → `tanda skala` pada penjelasan grafik;
- berbagai label laporan, saldo utang/piutang, memori percakapan, notifikasi, dan personalisasi diselaraskan.

Nama produk/domain yang memang diperlakukan sebagai identitas fitur seperti `System Maintainer`, `Treasury`, `Companion`, `Focus First`, `Anime Experience`, dan `Rain Atmosphere` dipertahankan. Identifier kode, key storage, nama route, dan istilah parser yang diperlukan kompatibilitas tidak diubah hanya demi kosmetik bahasa.

### 4. Cache identity untuk asset yang berubah

Asset JavaScript yang berubah menggunakan query version `am2-c1-hard-refresh-identity-language` agar browser tidak mempertahankan script lama yang sebelumnya diberi cache `immutable`.

## System Maintainer security invariants

- UI tetap bernama **System Maintainer**.
- Akses non-Administrator tetap menampilkan **ONLY FOR ADMINISTRATOR.**
- Area visible System Maintainer tidak menampilkan UUID/Founder ID dan tidak menyebut AI/provider.
- Full browser verification tetap hanya untuk akun Administrator yang terverifikasi.
- Controlled maintenance tetap membutuhkan step-up authentication + `ACC MAINTENANCE`.
- One-time permit tetap sekali pakai.
- Risk-D/destructive maintenance tetap diblok pada AM2.

## Deployment interpretation

Candidate ini belum boleh disebut production/full-browser PASS sebelum:

1. `npm.cmd install`
2. harness lokal PASS
3. `npx.cmd wrangler deploy --dry-run` PASS
4. deploy live
5. verifikasi browser pada akun Administrator, terutama persistensi nama aplikasi setelah `Muat ulang` dan pemeriksaan fungsi System Maintainer.
