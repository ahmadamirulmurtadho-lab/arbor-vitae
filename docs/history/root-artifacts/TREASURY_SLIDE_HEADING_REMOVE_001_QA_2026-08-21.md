# TREASURY-SLIDE-HEADING-REMOVE-001 — QA
Tanggal: 2026-08-21

## Scope
Menghapus hanya heading visual di atas kartu Treasury pada slide Dashboard nomor 3:
- `Treasury dan instrumen keuangan`
- `Posisi setiap treasury/instrumen setelah seluruh grafik dan aktivitas operasional.`

## Tidak berubah
- Pager `3 / 5 · Treasury dan Instrumen Keuangan`
- Previous / Next
- urutan slide
- account cards
- quick actions panah Treasury
- CSS/layout Dashboard
- database/RLS/Auth/Invite

## Verifikasi
`TREASURY_SLIDE_HEADING_REMOVE_001_harness.mjs`: 9/9 PASS.
Node syntax check untuk `dashboard-r7-hotfix4.js` dan `app.js`: PASS.
Diff public terhadap parent `TREASURY_QUICK_ACTIONS_001`: hanya `public/index.html` berubah.

## Runtime
NOT RUN. Perlu hard refresh setelah deploy dan cek bahwa slide Treasury dimulai dari pager lalu kartu, tanpa dua baris heading lama.
