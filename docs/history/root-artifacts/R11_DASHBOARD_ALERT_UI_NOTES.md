# R11 — Generic Dashboard Parity + Persistent Alerts + UI Defaults

Date: 2026-08-18
Parent: M4A Companion R10

## Founder-approved changes
1. Restore Generic dashboard chart parity for Arus Kas and Ekuitas: fixed/sticky Y-axis, Skala Asli/Fokus, adaptive width, exact-value tooltips and readability/zero-line behavior.
2. Restore Dashboard/Chart runtime context exports consumed by Companion page-context so Fifi/Fafa can read rendered dashboard/chart state without network refetch.
3. Calendar alarm/reminder and Pomodoro completion repeat until user acknowledges by touching/clicking the running ACMS screen.
4. Mode Demo status badge becomes only Aktif/Nonaktif; Aktif uses existing green good-status styling.
5. Header 2 (workspace period header) defaults OFF for accounts/devices with no saved preference; users can enable it and saved old preferences are preserved.

## Preserved
- No finance formulas or canonical source data changed.
- No Gemini/provider/persona/memory write contract changed.
- No Neon/Supabase/RLS/Recovery/Auth/R2/secret/hosting changes.
- R10 sidebar cleanup and silent Companion arrival inherited.

## Alert limitation
Browser/OS background suspension can throttle web audio. ACMS retains the active alert state and retries sound when the page becomes visible/focused until screen acknowledgement.

## Rollback
Redeploy exact R10 ZIP.
