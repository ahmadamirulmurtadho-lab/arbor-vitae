> **HISTORICAL PARENT GUIDE — DO NOT USE AS THE PRIMARY M4A DEPLOY INSTRUCTION.**
> For the current Founder-approved M4A migration package, use `START_HERE_M4A_DEPLOY.md`.
> The current migration reuses the existing Supabase, Neon, Cloudflare/Wrangler, and R2 resources; do not create replacement projects just because older RC35NR-A1 text below describes greenfield setup.

# PANDUAN SETUP & DEPLOY — ACMS RC35NR-A1

**Candidate:** ACMS v1.6.0-alpha5 R7 FIX9 RC35NR-A1.8 — Private Asset Cache Isolation Corrective  
**Status:** NOT DEPLOYED. A1.8 adalah corrective scoped di atas exact A1.7 untuk menutup kebocoran private browser cache antar-akun pada perangkat yang sama tanpa mengubah server-side owner-path authorization.  
**Rollback resmi:** RC34-R1 / project Cloudflare lama tetap tidak disentuh.

## Arsitektur
- **Supabase:** Auth saja (login, invitation, password, session/JWT).
- **Neon:** database utama via Data API + RLS.
- **Cloudflare R2:** upload user privat.
- **Cloudflare Worker + Static Assets:** hosting/runtime API; dikelola oleh Wrangler.
- **IndexedDB:** cache dan Canonical Memory lokal.
- **Gemini:** Fifi/Fafa via Worker dan consent.
- **Tidak ada migrasi data lama.** Database baru dimulai kosong.

## 0. Jangan lakukan ini
Jangan menghapus project lama. Jangan menempel `service_role`, Neon database password, Gemini key, JWT secret, atau token user ke `public/config.js`. Jangan upload file Canonical Memory ke folder `public`.

## 1. Siapkan Supabase Auth
1. Buat project Supabase Auth baru atau pilih project Auth yang akan dipakai.
2. Catat **Project URL** dan **Publishable key**.
3. Pastikan JWT signing memakai **asymmetric key**.
4. Buka `https://PROJECT-ID.supabase.co/auth/v1/.well-known/jwks.json`. Array `keys` harus tidak kosong. Jika kosong, jangan lanjut ke Neon.

## 2. Siapkan Neon baru
1. Buat project Neon baru. **Jangan import database lama.**
2. Aktifkan **Data API** pada database/branch yang akan dipakai.
3. Pilih provider Auth eksternal/Other dan masukkan JWKS Supabase di atas.
4. Pastikan role `authenticated` mendapat akses schema `public` sesuai setup Data API.
5. Salin HTTPS **Data API endpoint**.
6. Di Neon SQL Editor, jalankan seluruh `database/ACMS_NEON_GREENFIELD_SCHEMA_RC35NR_A1.sql`.

## 3. Verifikasi config client-safe
`public/config.js` pada RC35NR-A1.8 tetap memakai konfigurasi produksi client-safe yang sudah diisi dengan konfigurasi produksi yang diverifikasi melalui project Supabase/Neon yang terhubung. Jangan menggantinya dengan service-role, database password, connection string credential, Gemini key, atau secret lain. Jika project Auth/Data API berubah di masa depan, lakukan corrective terkontrol dan bump cache identifier bootstrap.

## 4. Siapkan Wrangler
Pastikan Node.js terpasang. Buka terminal di folder paket ini lalu:
```bash
npm install
npx wrangler login
```
Browser Cloudflare akan terbuka untuk otorisasi Wrangler.

## 5. Buat R2 private bucket
```bash
npx wrangler r2 bucket create acms-user-assets-production --location apac --storage-class Standard
npx wrangler r2 bucket list
```
Bucket canonical untuk kandidat ini adalah `acms-user-assets-production`. **Jangan aktifkan public access / r2.dev.** Jika bucket sudah dibuat, cukup verifikasi dengan `wrangler r2 bucket list`; jangan membuat bucket duplikat.

## 6. Pasang Worker secrets
Ketik langsung di terminal; **jangan kirim nilainya ke chat**:
```bash
npx wrangler secret put GEMINI_API_KEY
npx wrangler secret put ACMS_SUPABASE_URL
npx wrangler secret put ACMS_SUPABASE_PUBLISHABLE_KEY
```
`ACMS_SUPABASE_PUBLISHABLE_KEY` harus publishable key, bukan service-role.

## 7. Dry-run wajib
```bash
npm run dry-run
```
Jika ada error, berhenti dan kirim screenshot/error text untuk audit.

## 8. Deploy preview — dilakukan Founder
Hanya bila dry-run bersih:
```bash
npm run deploy
```
Ini membuat/updates Worker preview sesuai `wrangler.jsonc`; **bukan** mengganti project static lama.

## 9. Urutan QA
1. `/api/companion-status`.
2. Desktop Sidebar → buka `Kontrol Aplikasi` → verifikasi empat aksi tetap di dalam sidebar → scroll hanya daftar aksi → Sinkronkan data → Muat ulang → Tutup ACMS → Keluar true logout → login kembali → re-test Keluar dari Companion/Fifi. Dashboard tidak boleh lagi memiliki kartu Kontrol Aplikasi.
3. Invitation → password setup → login → logout → login kembali.
4. Treasury CRUD.
5. Transaksi CRUD, transfer, recurring, saldo, periode.
6. Refresh browser: data Neon harus tetap sama.
7. Upload/read/delete logo Treasury, logo aplikasi, background, cap: harus masuk R2 privat.
8. Privacy Vault/owner-blind: ciphertext/masking tidak boleh melemah.
9. Fifi/Fafa setelah consent: tanya Treasury dan saldo; angka harus identik dengan runtime dashboard.
10. Regression: dashboard, Cash Flow, Equity, report, personalization, Papan Fokus, print/PDF, mobile, desktop.

## 10. Rollback
Jika gagal, jangan hapus Neon/R2 test sebelum bukti dicatat. Hentikan penggunaan URL preview dan kembali ke project Cloudflare lama / RC34-R1.

## Catatan penting
- Installer Neon diturunkan dari installer canonical owner-blind ACMS v1.5.10 dan menghapus dependency `auth.users` + Supabase Storage, lalu mengganti identity RLS menjadi `auth.user_id()::uuid`.
- Paket ini lolos QA statis lokal hanya jika laporan `RC35NR_A1_LOCAL_STATIC_QA.md` menyatakan PASS pada item tersebut. Itu **bukan** bukti Neon/Cloudflare/browser production PASS.
- Canonical Memory Fifi/Fafa tetap file terpisah dan tidak dimasukkan dalam ZIP deploy.

## RC35NR-A1.7 — Invitation Handoff + Error Classification Corrective (2026-08-16)

A1.7 is a scoped corrective on exact A1.6. It does not change Neon/RLS/R2/Gemini or financial data logic.

Before deployment:
1. keep A1.6 available as direct rollback;
2. deploy only after Founder ACC;
3. after deployment, generate a **fresh** Supabase invitation because the A1.6 QA invitation token was already consumed;
4. verify the new link opens **Buat Kata Sandi Anda**, creates a password, signs out the temporary invite session, and returns to normal Login;
5. verify ordinary Login no longer shows the false generic `Koneksi bermasalah` toast when the backend is healthy.

Rollback: redeploy A1.6. Official product baseline remains RC34-R1 until a separate Founder promotion decision.

## RC35NR-A1.8 — Private Asset Cache Isolation Corrective (2026-08-16)

A1.8 adalah corrective scoped di atas exact A1.7. Tidak mengubah Neon/RLS/Supabase Auth/R2 bucket/Gemini/financial logic.

Sebelum deployment:
1. simpan A1.7 sebagai direct rollback;
2. jalankan `npm run dry-run`;
3. deploy hanya setelah Founder ACC deployment;
4. lakukan regression dua-user pada browser yang sama: User B load private asset → true logout → User A request exact foreign path harus 403;
5. owner read User A/User B masing-masing tetap harus 200;
6. successful private-object response harus membawa `Cache-Control: private, no-store, max-age=0` dan `Vary: Authorization`.

Rollback: redeploy A1.7. Official product baseline remains RC34-R1 until a separate Founder promotion decision.
