# TREASURY-QUICK-ACTIONS-001 QA — 2026-08-21

## Founder intent
Kembalikan dua versi ke depan sampai Dashboard Treasury menjadi slide nomor 3, tetapi revisi panah kartu Treasury: jangan membuka Pengaturan. Panah membuka tiga fungsi: **Edit saldo**, **Arsipkan**, **Hapus Treasury**. Tampilan depan Dashboard dan UX Next/Previous tidak boleh berubah.

## Implementasi
- Parent exact: `ACMS_HCMS_DASHBOARD_SLIDE_ORDER_001_TREASURY_THIRD_CANDIDATE_2026-08-21.zip`.
- `dashboard-r7-hotfix4.js` **byte-identik** dengan parent; mekanisme carousel, urutan slide, kartu, panah visual, Next/Previous tidak diubah.
- Panah existing `data-dashboard-edit-account` sekarang membuka modal quick actions.
- **Edit saldo** berpindah ke tab `Saldo bulanan`, scroll ke row Treasury yang dipilih, lalu fokus ke field saldo aktual (fallback saldo awal).
- **Arsipkan** memakai update existing `acms_accounts.active=false`, dengan konfirmasi dan riwayat tetap dipertahankan.
- **Hapus Treasury** memakai `deleteAccountPermanently()` existing. Jika Treasury punya transaksi/saldo bulanan/transfer rutin, penghapusan ditolak dan pengguna diarahkan mengarsipkan.
- Tidak ada perubahan DB/RLS/Auth/Invitation.

## QA deterministik
- Custom quick actions checks: **9/9 PASS**.
- `DASHBOARD_SLIDE_ORDER_001_harness`: **14/14 PASS**.
- `CAPABILITY_UNBLOCK_001_harness`: **PASS**.
- `AUTH_CORR_02_invite_finalization_harness`: **PASS**.
- `COMP_MUSIC_001_harness`: **26/26 PASS**.
- `CORR_CAL_001_R1_runtime_harness`: **21/21 PASS**.
- JS syntax `app.js`: **PASS**.
- Invite byte-identical: **TRUE** (`9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`).

## Runtime gate
NOT RUN. Setelah deploy, Founder perlu menguji: panah → modal 3 aksi; Edit saldo fokus ke Treasury yang benar; Arsipkan menghilangkan Treasury aktif tanpa menghapus riwayat; Hapus hanya berhasil pada Treasury tanpa referensi; Next/Previous tetap sama.

## Rollback
Redeploy exact parent `DASHBOARD_SLIDE_ORDER_001` bila ditemukan regresi.
