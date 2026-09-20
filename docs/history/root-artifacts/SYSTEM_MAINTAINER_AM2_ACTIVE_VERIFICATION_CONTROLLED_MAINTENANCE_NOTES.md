# System Maintainer AM2 — Active Verification + Controlled Maintenance

Date: 2026-08-20
Parent: `ACMS_R12_AM1_SYSTEM_MAINTAINER_ADMIN_GATE_2026-08-20`

## Founder requirement
System Maintainer tidak lagi dibatasi sebagai mapper read-only. AM2 harus:
1. melakukan pemeriksaan fungsi Companion secara aktif; dan
2. memiliki jalur mutation terkontrol untuk tindakan reversible.

## Implemented
- `Periksa Fungsi Aktif` menjalankan tool READ/ANALYZE Companion melalui `ACMSCompanionActions.executeTool()` pada runtime aktual.
- Hanya baris probe yang benar-benar PASS boleh diperlakukan sebagai runtime-verified untuk eksekusi tersebut.
- Probe provider untuk Fifi dan Fafa dilakukan tanpa mengeksekusi mutation.
- Controlled Maintenance hanya mengizinkan allowlist capability Risk-C dengan jalur Undo/restore yang sudah ada.
- Risk-D, delete, finalize, reopen, reset aplikasi, dan registered high-risk handoff tidak masuk allowlist AM2.
- Step-up authentication dilakukan dengan verifikasi ulang password ke Supabase Auth melalui login akun Administrator aktif. Password tidak dikirim ke Worker/System Maintainer/provider.
- Tindakan membutuhkan teks exact `ACC MAINTENANCE`.
- Worker menerbitkan permit sekali pakai (TTL 120 detik) di prefix internal R2 dan permit dihapus saat dikonsumsi.
- Permit terikat ke Administrator user ID + hash action sehingga perubahan tool/args setelah approval ditolak.
- Replay permit ditolak karena object permit dihapus setelah consume.

## Deliberate boundary
AM2 **belum** memiliki hak edit source code / deploy Worker. Runtime/data mutation terkontrol tersedia hanya untuk allowlist dengan jalur Undo/restore yang sudah ada. Source-code repair + deployment harus menjadi fase tersendiri karena membutuhkan deployment credential/capability yang jauh lebih sensitif.
