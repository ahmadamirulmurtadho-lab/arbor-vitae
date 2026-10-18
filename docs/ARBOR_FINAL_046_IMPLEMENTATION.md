# Arbor Vitae final revision 046

Subsequent deployment update, 2026-10-18: the founder successfully deployed through Windows PowerShell/Wrangler and later verified version `b56280aa-d019-46ca-a1fe-41c46197340a`, deployment `adbe32db-229d-4a15-a4c4-66e353aa5485`, source metadata `f21da8748c78eba03c21317d5d29894045529c91`, public routes and four asset hashes. See [Windows production verification](SHARED_CLOUD_047_WINDOWS_PREFLIGHT.md). The blocked cloud-upload observations below are historical. Shared Cloud remains disabled and real SharePoint rendering remains unverified.

The supplied final ZIP, README, six original screenshots and four approved mockups define this revision. The existing application structure is retained. Production sources newer than GitHub were recovered first in checkpoint `82b9580`; see `ARBOR_FINAL_046_PRODUCTION_BASELINE.md`. Finance, privacy and authentication code from that production checkpoint is preserved.

## Implemented behavior

- Existing `arbor_add_book_from_drive` retains its name, arguments, contributor permissions and ownership path. It now accepts authorized individual Google Drive, OneDrive and SharePoint PDF sharing links. No folder scanner, bulk-import system, queue, scheduler or storage service was added. Curator import uses the same resolver.
- Microsoft sources use exact hostname checks, bounded validated redirects, PDF MIME/signature checks and safe byte-range handling. Sharing links remain private; temporary resolved download URLs are discarded and resolved again on each read. Login/preview HTML and unsupported redirects fail explicitly. Existing PDF.js, Google Drive streaming, cover generation and full-buffer recovery contracts remain in use.
- Duplicate title/edition checks run before contributor imports with verified titles; curator review also checks duplicates. Missing bibliographic data remains explicitly unverified. Imports never replace existing books automatically.
- Favorite hearts sit in white squares inside covers. Changes use the current account and existing R2 binding, preserve active search/category/sort, prioritize favorites, and never open the reader. Per-book storage avoids losing another favorite during concurrent writes.
- Encephalon has compact adjacent Informed Consent and green `+` controls with the original add permission gate. The public copyright-report link remains inside consent. Consent text, version, acceptance records and public report endpoint are unchanged; both legal surfaces remain white in dark browser themes.
- The reader keeps symmetric pagination, mobile offline actions in the three-dot menu, and a single desktop toolbar row with a white offline action at the right. Existing download progress, cancellation and offline-open controls remain functional.
- Yellow highlights (`#FFEB3B`, 35% opacity) are available through text selection only after a complete local offline file exists. IndexedDB records are isolated by account, book, PDF fingerprint, page and text hash, with normalized rectangles for zoom. Tap or select marked text to remove a mark. Removing an offline PDF does not delete its annotations. Browser/site-data deletion can remove local storage. Scanned pages without selectable text do not gain OCR highlights.
- Both mobile login characters use the same card-relative anchor and retain image proportions. The foreground does not intercept form input. Existing backgrounds, character assets and login fields remain in use.

## Validation

Detailed results: `evidence/ARBOR_FINAL_046_validation.json`.

- Six new source/security/ownership/compatibility tests pass.
- 71 browser checks pass using real PDF.js canvas/text rendering, both proxy providers, actual OPFS download, source-blocked offline reopen, IndexedDB persistence after reload, zoom/navigation, contextual highlight deletion, favorites and native login. Widths cover 320 through 1440 px; touch input is emulated in Chromium.
- Existing reader regression: 54 assertions pass. Catalog regression: 51 assertions pass. Consent behavior passes; contrast passes 18 width/theme combinations and 200% text scaling, minimum 6.36:1. Offline resume/local range transport passes six checks; its old fixture now includes the EOF marker required by the existing production validator. Immutable source/cover regression passes eight checks; Google Drive source regression passes ten.
- Production-config Wrangler build/dry-run and changed JavaScript syntax pass.
- The historical 60-test Connector suite returns 42 pass and 18 fail. The same 18 named failures reproduce on unmodified production checkpoint `82b9580`; this revision introduces no additional failures in that suite. These tests predate the recovered production OAuth/device/Finance/native-contract changes. Their broader repair is outside this revision; the suite is not reported as fully passing.

The user confirmed there is no authorized Microsoft PDF test link available. Microsoft upstream responses are controlled fixtures containing actual PDFs; real-account OneDrive/SharePoint integration and physical Android hardware remain unverified. Production verification must distinguish public asset/auth-denial smoke checks from authenticated user workflows.

## Deployment and storage

Implementation commit: `62ac8e4`. Deployment-script correction: `d096bb8`. Branch: `feat/arbor-final-implementation`. Both commits were pushed to the requested GitHub repository without force push. The script checks the actual remote branch head, including repositories whose fetch refspec tracks only `main`.

Deployment of this revision is **blocked**, not complete. PowerShell 7.6.7 invoked Wrangler 4.151.0 using the existing `wrangler.mahasiswa.jsonc` and `--keep-vars`. Build, read-only Cloudflare checks and asset preparation succeeded, but version upload returned HTTP 401: `Unauthorized: authentication failed for integration codex-secret-api.cloudflare.com`. A process-local multipart transport compatibility attempt retained the same proxy, TLS, authorization and account and did not resolve the failure. No REST deployment, alternate account, secret replacement, Worker creation or GitHub Actions deployment was used.

Final Cloudflare verification confirms that deployment `ee94a9cd-1cd1-44ba-95f7-90d0f105d143` / version `daa6946b-c42e-41ef-a93e-43fb9400fa26` remains at 100% traffic. All 30 binding records, including secret names, namespace IDs, bucket names and public variables, match the pre-deployment snapshot; all three cron expressions remain unchanged. `https://mahasiswa.arborvitae.workers.dev/` returns HTTP 200, but serves the previous production release. New-feature tests are local fixture tests, not proof that the revision is live. See `evidence/ARBOR_FINAL_046_deployment-status.json`.

Run `pwsh -NoProfile -File scripts/Deploy-ArborFinal.ps1` from the pushed repository on a Windows machine with working existing `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN`, or repair this cloud environment's credential integration. The script preserves variables, requires an existing Worker and clean pushed source, checks for concurrent production changes, and compares all bindings/secret names/namespaces/buckets and cron after deployment. Its expected-production-version guard intentionally stops if another deployment has occurred; reconcile that source before overriding it. Deployment is confirmed only after upload and production checks succeed.

This execution environment is Linux and cannot access the user's Windows D: drive. It reused the existing workspace and dependencies, added only missing locked packages, and used a checksum-verified portable PowerShell 7.6.7. The Windows script puts process-local npm cache and TEMP/TMP on D: when available and restores their original values afterward. It neither changes permanent Windows settings nor moves/deletes personal files.

## Design delivery gate

Design read: existing medical library and PDF reader for learners, following supplied Arbor Vitae references, ENERGY 1 / RHYTHM 1 / MOTION 1.

- R-03/R-32/R-34/R-35 PASS for changed UI: responsive browser checks, touch/keyboard menu operation, consent Escape/focus, no reader page errors, and white surfaces in both browser color schemes. Small favorite/toolbar visuals follow the supplied compact design; existing full-height touch controls are retained.
- R-17/R-18/R-23/R-24/R-36/R-38 PASS: no generated assets, invented books, metrics, testimonials or navigation. Synthetic test records remain confined to test fixtures.
- R-25 PASS: measured consent contrast is at least 6.36:1. Reader controls use existing dark-on-white colors; yellow annotations keep original text visible.
- R-26/R-27 PASS: favorite toggle and failure notice, native consent checks/save/retry, mobile menu, offline save/reopen, highlight add/delete and native login selectors are exercised. Loading, empty and error states remain in the existing components.
- Purpose and identity PASS: white legal/reading surfaces implement the explicit brief; green identifies the existing add action; the heart denotes account favorites; the original grid, covers, typography, legal copy and login imagery retain their roles. New shadows distinguish contextual actions only. No redesign, new menu hierarchy, UI dependency or generated illustration was introduced.
- Scope PASS: final revision changes no Finance behavior, authentication rules, permissions, database schema, consent version or Cloudflare configuration. Existing production changes are recorded separately in the recovery checkpoint.
