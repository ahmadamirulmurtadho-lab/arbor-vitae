# Finance Style 021 release record

Version: 1.6.0-alpha.6.21  
Date: 2026-09-25  
Feature branch: `feature/finance-style-learning-021`  
PR: #20  
Feature head: `98ff83bf0b9ff8df3d668f0621cac3eef1388a32`  
Production merge: `28390fd9d3a33fd20aa08cbead0c21e48443e0cd`  
Status: **merged, production deployed, automated QA and smoke PASS**.

## Founder-approved scope

Finance receives a selectable Style layer in addition to its pre-existing Theme system. The release must not delete or rewrite Neon, Senja, or Feminina. The Arbor Learning Style follows the visual direction of Arbor Vitae Learning, including a blue/white presentation language and differentiated responsive navigation. Companion must occupy the corresponding prominent position and open Companion Home.

## Implemented contract

- `Classic ACMS` remains the default Style and leaves the existing visual system intact.
- `Arbor Learning` is an independent Finance Style.
- Mobile Arbor Learning navigation is Beranda / Transaksi / Companion / Laporan / Lainnya.
- Desktop Arbor Learning navigation is a dedicated left rail with Companion in the third/prominent slot.
- Lainnya preserves access to Focus First, Saldo Bulanan, and Pengaturan.
- Finance Companion opens Companion Home via the established Companion runtime.
- Conventional Theme preference remains stored and is not replaced by Style.
- While Arbor Learning Style is active, Anime Theme/Background does not own Finance colors/background. Anime character rendering remains available.
- Style preference is user-scoped in browser storage in 021.
- Print hides Style navigation and continues through the existing report/print pipeline.

## Files

- `public/index.html`
- `public/assets/finance-style-learning.css`
- `public/assets/finance-style-controller.js`
- `public/assets/anime-package-r7b-hotfix7b.js`
- `public/assets/anime-settings-hotfix7b.js`
- `tests/FINANCE_STYLE_021_harness.mjs`
- `tests/ARBOR_VITAE_LEARNING_DASHBOARD_016_browser.cjs`
- `.github/workflows/arbor-vitae-ci-cd.yml`

## Security, database and compatibility

No database migration, RLS change, Auth contract change, payment contract change, hosting change, service-role key, or new runtime dependency was introduced. Existing Finance transaction storage, Privacy Vault, owner-blind handling, 019 fee format, reports, and print pipeline remain separate from the Style layer.

## QA and production evidence

- Feature-branch CI/CD run #70 / ID `36096500818`: PASS.
- Document Reader 018 benchmark run #17 / ID `36096500837`: PASS.
- Main CI/CD run #71 / ID `36096804088`: PASS.
- Main QA Gate PASS: dependency install, secret-file guard, oversized-file guard, JavaScript syntax, core regression gate, Learning browser regression, browser evidence preservation, admin-fee browser regression, and Wrangler production dry-run.
- Deploy Production: PASS.
- Production smoke: PASS.
- Cloudflare Worker: `acms-companion-neon-preview.acmsreports.workers.dev`.
- Cloudflare Version ID: `68d62e86-c596-4b4b-b8f5-8ec3b20d9cca`.

The production smoke confirmed the established live HTML/Learning/Companion/PDF markers and JavaScript syntax after deployment. It does not by itself prove manual authenticated interaction with every newly added Finance Style control. Browser interaction evidence for 021 was executed with CI fixtures.

## Rollback

Revert the 021 Style/controller/CSS integration while retaining unrelated 019 admin-fee and existing Finance functionality. No database rollback is required because 021 adds no schema or financial data-format migration. Conventional Theme preferences are preserved independently, so returning to Classic does not require Theme data repair.

## Changelog

Added selectable Finance Style, Arbor Learning blue/white Finance presentation, mobile bottom navigation, desktop left rail, Companion Home placement aligned with Learning, character-only Anime compatibility under Arbor Learning Style, CI contract coverage, responsive browser evidence, and production deployment record.
