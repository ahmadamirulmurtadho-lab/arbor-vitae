# Companion Home and transaction admin fees 019

Version: 1.6.0-alpha.6.19  
Date: 2026-09-25  
Base: c2f566b5db3c9c3f0dbc01c22f29b4f2e87b96fe  
Branch: feature/companion-home-admin-fees-019  
Status: local fixture QA passed; remote CI pending; not merged or deployed.

## Founder scope

Founder approved items 1 and 2 only: Learning Companion opens the existing Companion Home selection screen, and Finance offers editable transaction admin fees. Inventory is deferred. Deployment is not authorized by this implementation approval.

## Changes and file ownership

| ID | File / area | Problem and change | Impact and risk |
| --- | --- | --- | --- |
| UX-019 | public/assets/app.js, openLearningCompanion | Replace direct Fifi entry with summonDirect("home"). Keep Learning portal, access checks, and Back behavior. | Every entry opens Home, including after previous chat use. No Finance or Vault hydration. |
| FIN-019 | public/assets/transaction-admin-fees.js | Define validated fees, reversible encrypted-note envelopes, and linked expense rows. | A transfer of 100,000 with admin 2,500 debits sender 102,500 and credits recipient 100,000. |
| FIN-020 | public/assets/app.js, transaction save/update/delete/restore | Save parent plus fee using one multi-row upsert; delete the pair in one filtered DELETE. Canonical Companion edits and Undo use the same owner. | No orphan fee from sequential client writes. Real API transactional behavior still requires staging/production smoke validation. |
| UX-020 | public/index.html, public/assets/transaction-admin-fees.css | Add 0/2,500/6,500 presets, custom amount, visible total preview, and account settings. | Existing fonts/themes/forms retained. Preset changes never rewrite old transactions. |
| QA-019 | tests/ADMIN_FEES_019_harness.mjs, tests/ADMIN_FEES_019_browser.cjs | Cover fees, wire encryption, failure, reload, mutation, reporting and UI. | Uses synthetic accounts and intercepted API; no customer data or writes. |
| QA-020 | tests/COMPANION_AMI_DOCUMENT_018_harness.mjs, tests/ARBOR_VITAE_LEARNING_DASHBOARD_016_browser.cjs | Update superseded direct-Fifi assertions to Founder-approved Home. | Existing PDF, source integrity, auth and Learning contracts remain. |
| DOC-019 | CURRENT_RELEASE.md, DEPLOY_MANIFEST.json, this record | Register development candidate without replacing production evidence. | No claim of production completion. |
| QA-021 | .github/workflows/arbor-vitae-ci-cd.yml | Add fee syntax, unit and browser gates and preserve evidence. | PR runs QA only. Existing main-only deploy condition retained. |

## Persistence, accounting and privacy

- Admin fees are ordinary expense transactions, so existing balances, charts, budgets, CSV/Excel exports and reports include them through their established calculation paths.
- A fee is paid from the source Treasury; for incoming transactions it is paid from the receiving Treasury. The principal remains gross. Valuation uses its existing dedicated editor and does not accept fees here.
- Parent/fee links are carried in a versioned envelope inside `notes`, encrypted by the existing `notes_cipher` path before transmission. Read responses are decrypted first and then decoded. Ordinary and legacy notes remain unchanged.
- Presets are account settings carried with the existing report-note ciphertext. The displayed report note is decoded separately, including when the general settings form saves a new note. No plaintext fee preferences, fee IDs, or parent IDs are introduced into schema columns.
- Zero on a new transaction creates no fee row. Changing an existing fee to zero retains its linked row with encrypted amount 0 so both rows can be upserted in one request. This inactive row is hidden from transaction lists/reports and has no balance effect.
- Editing/deleting the fee row in the UI routes to its parent; direct canonical mutation of a fee row is rejected. Missing linked data blocks mutation and asks for reload.
- Fee UUIDs are deterministic UUIDv8 identifiers derived from the parent, preventing duplicate fee identities when an uncertain save is retried.
- Read-only review of the repository schema confirms owner-blind amount=0 masks and owner-scoped INSERT/UPDATE/DELETE policies. No production database inspection or migration was performed.
- No changes to owner-blind keys, RLS, auth, subscriptions, recurring scheduling, libraries, hosting, or OCR dependencies.

## Local validation

- Fee deterministic/mutation harness: 26 checks PASS.
- Fee browser integration: 76 checks PASS at widths 360, 390, 1024 and 1440. Uses the actual app client and actual Privacy Vault AES-GCM with a disposable fixture key; intercepts all API requests. Verifies masked plaintext fields and ciphertext round trips.
- Learning browser regression: 194 checks PASS at widths 360, 390, 430, 768, 1024 and 1440.
- Companion/PDF 018 contract: 17/17 PASS with the Home entry expectation updated.
- Existing locally available core suites passed: anti-slop governance, Finance Planning 001/002/003, account registration, hierarchical Back (8), Learning experience (24), equity snapshot, Treasury headings, Ami accuracy (15), evidence orchestration (23), and medical provenance (59).
- JavaScript syntax and diff whitespace checks PASS.
- Auth Access Launcher 014 and Wrangler dry-run require installed repository dependencies unavailable in this local partial snapshot; remote CI must complete these gates before promotion.
- Local snapshot lacks several unchanged media binaries. Learning fixtures recorded these missing files; screenshots do not prove complete production media availability. GitHub CI checks the complete repository.
- No live authenticated finance transaction, server-side RLS isolation, production smoke, or full unrelated-feature manual regression is claimed.

## Design and anti-slop delivery evidence

Reading this as existing Arbor Vitae Finance forms and Companion navigation, with inherited product typography/themes; ENERGY 1 / RHYTHM 1 / MOTION 1 for added controls. Preserve established brand appearance and animation outside this patch.

- Functional controls PASS: preset click/Enter, custom fee, save, edit, cancel, settings save, delete confirmation and canonical Undo exercised in browser.
- States PASS: blank form/default zero, invalid negative input, busy save and rejected network write exercised; existing error toast retained.
- Layout PASS for changed controls: four tested widths; buttons at least 44px; wrapped presets fit viewport. Mobile screenshot inspected. The financial total remains visible even when optional interface notes are hidden.
- Identity/purpose PASS: native forms, existing theme colors, existing typography; no new icons, illustrations, decorative cards, or marketing copy.
- Copy PASS: literal amounts are Founder-specified; controls name real actions; no fabricated claims or assets.
- Accessibility evidence: labels and live summary included, Enter activates presets, focus uses explicit currentColor outline, selected state uses border/weight as well as aria-pressed. Broader contrast/theme auditing of inherited application styles is outside this scoped patch.

## Release and rollback

1. Review diff and let GitHub QA finish, including full repository browser suites and Wrangler dry-run.
2. Merge/deploy only after separate Founder approval; merge to main uses the existing Cloudflare workflow.
3. After approved deployment, verify both Learning entry buttons, reopening after Fifi, Back, and a designated test-account transaction lifecycle (0, 2,500, 6,500, custom, edit, zero, delete, reload). Verify the live API's paired upsert/delete and user isolation.
4. Before any new fee data exists, revert the 019 commit to the base release normally.
5. After fee data exists, prefer a forward rollback that disables fee entry but retains the envelope decoder and paired mutation handlers. A full old-client rollback keeps physical expense amounts in balances, but exposes encoded notes and permits independent row edits; it is not a lossless editing rollback. Preserve/export affected pairs and restore plain notes in an explicitly approved data-conversion plan before returning to the old editor. Never delete fees or historical amounts as a rollback shortcut.

Changelog: direct Companion Home entry; transaction fee presets/custom amount; per-account preset settings; linked fee lifecycle; regression coverage. Known limitation: inactive zero-fee rows remain as bookkeeping links. Mixed older cached clients should be refreshed before editing transactions with fees.
