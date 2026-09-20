# DASHBOARD-SLIDE-ORDER-001 — QA

Tanggal: 2026-08-21
Target: memindahkan **Treasury dan instrumen keuangan** menjadi slide Dashboard nomor 3 tanpa redesign atau perubahan UX pager.
Parent: TREASURY-CARD-EDIT-001.

## Keputusan Founder
ACC: hanya ubah urutan kartu/slide Dashboard. Tampilan, kartu Treasury, tombol Previous/Next, layout, animasi, dan UX visual tidak boleh diubah.

## Perubahan produksi
- `public/assets/dashboard-r7-hotfix4.js`
  - urutan runtime menjadi:
    1. Komposisi Dana
    2. Pengeluaran Menurut Kategori
    3. Treasury dan Instrumen Keuangan
    4. Arus Kas
    5. Ekuitas
  - memakai ulang node existing `#dashboardTreasurySummarySection`; kartu Treasury tidak dibuat ulang.
  - `renderAccountCards()` tetap menggunakan renderer existing dan sekarang tersedia sebagai slide analisis #3 pada mode ringkas maupun lengkap.
  - Previous/Next memakai pager existing yang sama.
  - `getCompanionDashboardView()` mengikuti urutan baru.
- `public/index.html`
  - hanya cache token `dashboard-r7-hotfix4.js` yang dinaikkan.
  - markup tampilan Dashboard/Treasury tidak diubah.

## Bukti preservasi UX
Perbandingan produksi terhadap parent menunjukkan hanya 2 file berubah:
- `public/assets/dashboard-r7-hotfix4.js`
- `public/index.html`

Tidak ada CSS Dashboard yang diubah. Heading `Treasury dan instrumen keuangan`, `#accountCards`, class `account-card`, dan hit-area edit Treasury existing tetap dipertahankan.

## QA
- DASHBOARD-SLIDE-ORDER-001: **14/14 PASS**
- TREASURY-CARD-EDIT-001: **10/10 PASS**
- CAPABILITY-UNBLOCK-001: **PASS**
- REMOVE-RADIO-001: **17/17 PASS**
- AUTH-CORR-02 invitation finalization harness: **PASS**
- `dashboard-r7-hotfix4.js` syntax: **PASS**

Invite SHA-256 tetap:
`9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`

## Database / RLS
NONE. Tidak ada perubahan database, schema, SQL, RLS, Supabase key, Neon, auth policy, atau storage.

## Runtime yang wajib diuji Founder
1. Buka Dashboard.
2. Previous/Next tetap memiliki tampilan dan perilaku yang sama.
3. Urutan harus 1/5 Komposisi Dana → 2/5 Pengeluaran → **3/5 Treasury dan instrumen keuangan** → 4/5 Arus Kas → 5/5 Ekuitas.
4. Slide Treasury harus mempertahankan kartu yang sama seperti sebelum dipindah.
5. Panah pada kartu Treasury tetap membuka editor Treasury existing.
6. Tampilkan Ringkas/Lengkap tidak merusak urutan pager.

Status: STATIC/DETERMINISTIC PASS; RUNTIME VISUAL NOT RUN.

## Rollback
Kembalikan dua file produksi dari parent TREASURY-CARD-EDIT-001:
- `public/assets/dashboard-r7-hotfix4.js`
- `public/index.html`
