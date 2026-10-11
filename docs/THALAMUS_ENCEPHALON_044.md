# Thalamus fullscreen and Encephalon consent 044

Founder authorized implementation and direct PowerShell Cloudflare deployment on 11 October 2026. GitHub Actions billing is blocked; do not claim remote CI passed. Record implementation and evidence here and in the PR.

## Baseline

- Main/rollback: `af2243fe8a3445394274bcc5844e99337f7306d9`.
- Cloudflare rollback version: `f1f7deef-f579-493a-98c4-4211ee784e76`.
- Branch: `feature/thalamus-fullscreen-consent-044`.
- Production: https://acms-companion-neon-preview.acmsreports.workers.dev/

## Approved work

1. Full-viewport internal Thalamus viewer on mobile/desktop; normal browsing displays only Back. Retain safe external fallback on unsupported-site state and in resource details. Preserve return navigation and filters/favorites/scroll.
2. Publish the existing stable LibGen entry as a Founder-approved external-link listing with explicit shadow-library and unverified access/licensing disclosures. Do not claim medical or licensing verification, mirror content or automatically download. Medical Study Zone, bioRxiv, medRxiv and CORE remain excluded. Afratafreeh remains present.
3. Implement the applicable consent package with the subsequent Founder correction: ONE general, account-bound consent shared by Encephalon and Thalamus at first use; full canonical disclosure, four explicit affirmations, payment explanation and a real reporting channel. Do not add document-by-document consent or rights-verification gates.

The package's no-deploy limitation is superseded by the direct Founder deployment instruction. Do not change prices, providers, authentication, database schema/RLS, Cloudflare secrets/configuration, or unrelated modules. Missing rights evidence must never be migrated into a claim of verified permission. Previously downloaded external copies cannot be remotely recalled.

## Current milestone

Baseline checked against origin/main. All six ZIP documents extracted and inspected. The original final text is archived in `docs/consent-package-044/CONSENT_FINAL.md`; the small build script produces one shared public/Worker JSON source with the expressly approved Encephalon-and-Thalamus scope correction. No fake contact was introduced: a public report form submits to private R2 and an authorized curator inbox.

The direct Founder correction on PR #96 supersedes conflicting ZIP per-document requirements. Existing publication/removal/entitlement controls stay intact; no legacy book is marked verified, blocked because of missing rights verification, or migrated. Consent is an acknowledgment, never evidence of document rights.

## Implementation

- Native full-viewport Thalamus dialog, zero inset/padding around the website, safe-area Back overlay only. Unsupported destinations retain an explanation/external action; resource details retain explicit external opening. Root CSP and exact destination sandbox policy unchanged.
- Existing stable `libgen` ID is published by a narrowly scoped Founder-approved link exception for its exact configured URL. Its verification remains pending, access unverified, with mandatory shadow-library/distribution-rights disclosure. Other pending resources still require verification; administrator unpublish persists. 91 records / 86 published, no favorite replacement, no duplicate Afratafreeh. Previously excluded four resources remain excluded.
- General consent acceptance uses existing identity and private R2, server time and canonical content hash, conditional create for concurrent idempotence. The record covers both modules; public API never accepts an arbitrary subject ID. No client-only flag can authorize server catalog/content APIs. Client UI restores its own previously accepted offline state without claiming to be server authority.
- First-use navigation defers module loading until accepted. Decline/Escape leaves the safe current screen; a later explicit module entry can show the popup again. Same-account session refresh does not dismiss opening. Cross-account changes cancel stale work. Read-again actions never post acceptance or start a payment.
- Existing manual QR/bank proof activation has no checkout-session provider. Its pre-payment notice is added; price, transaction processing, proof submission and entitlement activation are unchanged. General consent is requested on first use of either module, not as a new condition for unrelated purchases.
- Public copyright reports: bounded request fields, same-origin check, honeypot, identical-report deduplication within the hour and a bounded hourly storage check. Private inbox requires `learning.manage`, uses pagination, and does not publish reporter data. Hourly cap is a best-effort storage bound under concurrent requests, not a guarantee of global distributed rate limiting. Existing unpublish/delete controls remain the operator's removal path.

## Local evidence

- Combined server tests: 23/23 PASS (Thalamus 15 + new consent/report/publication 8).
- Consent browser PASS: explicit C1–C4, no POST before click, failed save/retry, read-only terms, shared acceptance/restart, account isolation, decline/Escape, stale-version reset, same-user refresh, keyboard trap, 320/360/390/1440 and 200% text.
- Thalamus browser PASS: fullscreen geometry, only Back in normal mode, safe fallback, favorites/query preservation and existing responsive checks.
- Full application browser PASS at 390/768/1440: first-use consent before protected requests, synthetic PDF navigation/zoom/search/cache/back, ownership/admin operations, then real app Thalamus fullscreen and no second consent submission; no browser exceptions.
- Existing catalog, ownership matrix (26), ownership routes (11), desktop runtime, Reader contract and CI configuration harness (17/17) PASS. No assertion deleted. Synthetic ownership/catalog fixtures represent previously consenting accounts; new server tests cover actual consent denial and persistence.
- Worker production build and Wrangler dry-run PASS with PDF.js 5.6.205 unchanged.

## Limits / package acceptance reconciliation

The latest Founder instruction replaces per-document verification/re-consent requirements. ZIP D01–D08 is not claimed as a newly implemented rights or remote-revocation system. Existing unpublish/delete behavior is preserved; managed offline/external downloaded copies are not remotely revoked by this change. No real rights-holder report, payment, customer record, or PDF content was used in tests. No new retention schedule, database schema, RLS, Auth configuration or Cloudflare binding/secret change. Physical Android APK, screen-reader device testing and a full regression/benchmark campaign are not claimed. Founder owns final product QA.

Conditional storage follows the official [R2 Workers API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/). Server acceptance is independent of any per-document verification status.

## Tests and next action

Next: final syntax/file guards, commit/push candidate and reconcile PR; merge exact tested head, export exact main tree with LF assets, repeat release dry-run, deploy via PowerShell Wrangler with `--keep-vars --no-autoconfig`, verify active version/binding equality and public hashes/endpoints. Record actual merge/version and verification in PR #96 without creating a fictitious successful Actions run.

## Released 044 and focused readability follow-up

PR #96 merged as `993aaa27d359fa4f6d8c81c4e011214d147592e9` (same tree as tested candidate `3d914865c0b5e58f6ba1ea919833c866cff1e0b7`). PowerShell deployment activated version `fa99b234-df99-4bdc-83fc-8622f47e1833`, deployment `d2789ca4-6f5e-42e4-9f64-660cc3b9444f`. Thirteen public assets matched main exactly; root CSP, decoder, anonymous guards and viewer policy PASS. All 26 bindings equal the prior version. Actions #470/run 38123214956 never started QA because GitHub billing/spending was blocked; no remote CI PASS. Release evidence is also preserved in PR #96's production comment.

Founder then reported QA PASS and provided a screenshot showing unreadable consent text, authorizing only a small readability update. Baseline/rollback for this follow-up is the above 993aaa2 SHA / fa99b234 version. Branch `fix/learning-consent-readability-044`.

Confirmed cause: the dialog used an undefined `--surface` fallback of white while inheriting the theme's near-white `--text`. The new browser regression loads the actual initial application styles and reproduces 1.04:1 contrast before correction. The source CSS now pairs opaque, component-scoped background/text colors and button colors for light/dark system preference, independent of unrelated app theme variables. The stylesheet query is bumped to invalidate the old asset. No consent text, version, hash, acceptance, catalog, authentication or server behavior changes.

Evidence: [LEARNING_044_readability.json](evidence/LEARNING_044_readability.json). Eighteen combinations cover Neon/Senja/Feminina, light/dark and 320/390/1440 widths. All sampled body text, headings, labels, links and enabled buttons meet at least 6.36:1; body text is 12.87:1 light / 13.48:1 dark. 200% text has no horizontal overflow. Existing shared-consent browser lifecycle PASS. A synthetic screenshot was visually reviewed locally; no private PDF/user screenshot is committed. Contrast checker independently confirms the four opaque color pairs. New regression is included in the existing consent workflow step without removing assertions.

Design read: preserve the existing consent hierarchy, spacing and Arbor Vitae teal action; ENERGY 1 / RHYTHM 1 / MOTION 1 remain unchanged. Opaque color pairing serves legibility rather than decoration. Delivery gate for this narrowly scoped change: Hard Gate PASS (measured AA, keyboard/acceptance lifecycle, mobile/zoom); Purpose Gate PASS (readability only, no new effects/assets/copy/navigation); Liveliness PASS (existing title, section rhythm and teal action preserved); Craftsmanship PASS (theme matrix, bounded CSS scope, no fabricated runtime claims). Physical APK and assistive-device QA are not claimed.

Next exact action: commit/push the readability branch, open/merge its PR with expected head, export exact merge tree, prepare pinned PDF.js, run Wrangler dry-run and direct PowerShell deploy, compare live asset hashes and bindings; add actual deployment identifiers and result to the PR on GitHub. Founder performs final visual acceptance.
