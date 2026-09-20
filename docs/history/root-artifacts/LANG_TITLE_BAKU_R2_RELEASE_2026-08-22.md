# LANG_TITLE_BAKU_R2 — Release Notes

**Date:** 2026-08-22  
**Purpose:** UI title capitalization + Indonesian orthography normalization.  
**Parent:** `UI_CONSISTENCY_DEFAULTS_R1` (`71d9beb1fa6d52c462b316d152d0133a2f867345fed03bb0470dda699ca109a4`)  
**Technical version:** `1.6.0-alpha5+lang-title-baku-r2`

## Changes

- Restored title/subtitle capitalization to a clean Indonesian title style rather than sentence-style headings.
- Normalized major navigation titles: `Transaksi Harian`, `Saldo Bulanan`, `Laporan Bulanan`, `Kontrol Aplikasi`.
- Normalized dashboard/settings/modal/report titles, including `Ringkasan Eksekutif` and `Evaluasi Penggunaan Dana`.
- Enforced `tepercaya`; no `terpercaya` remains in current public HTML/JS.
- Enforced `antarperiode`; no `antar periode` or `antar-periode` remains in current public HTML/JS.
- Normalized core balance/report labels from `antar-rekening` to `antarrekening`.
- Added `langbaku=r2` cache-bust query markers to the 6 changed JavaScript assets.

## Files affected

- `public/index.html`
- `public/assets/app.js`
- `public/assets/classification-r7-hotfix4.js`
- `public/assets/companion-page-context.js`
- `public/assets/dashboard-r7-hotfix4.js`
- `public/assets/demo-mode.js`
- `public/assets/personalization-hotfix7g.js`

## Database / security impact

- Database schema: none.
- RLS: none.
- Authentication: none.
- Invitation flow: none.
- Owner-Blind privacy: none.
- Gemini/Dokter Ami provider routing: none.
- System Maintainer: none.

## QA

Targeted static QA: **20/20 PASS**.  
Changed JavaScript syntax: **6/6 PASS**.  
HTML IDs: **671 preserved**.  
Database and Invitation bridge preserved byte-for-byte.

## Limitations

- No browser runtime test was executed in the sandbox.
- No Wrangler dry-run was claimed in the sandbox.
- User-customized branding/report titles are intentionally preserved as user data and are not force-capitalized.
- Historical QA/documentation files are not rewritten merely to change old wording; this update targets active UI/runtime strings.

## Rollback

Rollback by restoring the exact parent candidate:

`ACMS_HCMS_UI_CONSISTENCY_DEFAULTS_R1_CANDIDATE_2026-08-22.zip`

SHA-256:
`71d9beb1fa6d52c462b316d152d0133a2f867345fed03bb0470dda699ca109a4`

No database rollback is required because this patch makes no database change.

## Deployment guide

```powershell
cd "<extracted-candidate-folder>"
npm.cmd ci
npm.cmd run dry-run
```

Only if dry-run ends with `--dry-run: exiting now.`:

```powershell
npm.cmd run deploy
```

Then hard-refresh and verify title capitalization on Dashboard, Laporan, Pengaturan, modal titles, plus `tepercaya` and `antarperiode` wording.

## Changelog

`LANG_TITLE_BAKU_R2` — Founder-approved small language/UI consistency corrective over `UI_CONSISTENCY_DEFAULTS_R1`.
