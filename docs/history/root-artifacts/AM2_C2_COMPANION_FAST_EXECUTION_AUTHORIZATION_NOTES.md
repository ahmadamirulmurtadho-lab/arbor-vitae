# AM2-C2 — Companion Fast Execution + Authorization Expansion

## Founder directive
- Bila informasi cukup: Fifi/Fafa langsung mengeksekusi capability non-destructive/reversible.
- Bila informasi kurang/ambigu: tanyakan hanya field yang kurang, lalu langsung eksekusi setelah lengkap.
- Setelah berhasil: konfirmasi singkat; bila Undo tersedia, tampilkan petunjuk `Ketik undo jika ingin membatalkan perubahan terakhir.`
- Risk-D/destructive (delete/finalize/reopen) tetap memakai strong confirmation.
- Kalender, reminder, laporan/ekspor, dan analisis grafik dibuka eksplisit pada intent-tool authorization.

## Latency optimizations
1. Removed preview-confirm roundtrip for Risk-C mutations through `execute_if_complete`.
2. Parallel execution for multi-call read-only tool batches.
3. Final all-mutation tool batches return deterministic receipt without extra provider continuation request.
4. Intent-specific toolsets added for calendar/reminder/pomodoro/report/chart.
5. Provider output budget reduced from 1200 to 900 tokens.

## Safety retained
- Risk-D strong confirmation unchanged.
- Canonical owners remain the only executors.
- No secret/service-role exposure.
- Ambiguous or incomplete targets still require clarification.
