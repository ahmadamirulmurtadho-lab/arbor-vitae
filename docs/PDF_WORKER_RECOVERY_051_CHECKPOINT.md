# PDF worker recovery 051

Candidate build: `ARBOR-PDF-WORKER-RECOVERY-051-RC1`. Reader identifier: `arbor-document-reader-051`; paired browser runtime: `library-005`, PDF.js **5.6.205**.

Status: implemented and tested; **051 has not been deployed or accepted in the founder's Chrome session**. Deploy only through Windows PowerShell 7 and Wrangler from `D:\arbor-vitae`, preserving D: caches and temporary directories.

## Incident and evidence

The founder reports every Encephalon document failing in desktop Google Chrome after running the missing-cover repair queue. The shared diagnostic is `PDFJS_WORKER_FAILED`, `PDF_WORKER_INITIALIZATION_FAILED`, `worker=FAILED`, `received=0`, at `DOCUMENT_PARSE`. The reported HTTP 200 can come from source information; it does not prove PDF content was received, parsed or rendered. The precise Chrome version and original worker initialization exception are not available.

A fresh Chromium 154 session on the actual production origin successfully imports the deployed 5.6.205 engine and worker and reads a generated one-page diagnostic PDF. This is a public runtime test with a controlled PDF, not authenticated acceptance of the founder's actual library. Direct Python requests from this executor receive Cloudflare 1010, while the ordinary Chromium request succeeds. The executor's Cloudflare API request returns 401; Windows credentials remain separate.

Three browser regression cases fail on the previous code:

1. A failed worker import remains cached. Reopening a document and the streaming retry reuse that failed PDF.js namespace, so a transient failure can affect later books in the same tab.
2. A worker failure reaches the full-file PDF recovery flow even though fetching the entire PDF cannot initialize the failed worker.
3. Cover previews resolve before `PDFDocumentProxy.destroy()` finishes. A controlled delay on real PDF.js destruction reproduces overlapping pending cleanup across ten sequential previews, including pending cleanup at the end of the batch.

These are reproduced code defects. Browser memory exhaustion or the exact initial failure in the founder's session has **not** been proven; the queue timing alone does not establish an out-of-memory diagnosis.

## Changes

- Cover rendering awaits one shared destruction promise on completion, cancellation and source failure. Its completion stays observable until cleanup finishes. The reader cancels cover work through the existing activity event and waits for cleanup before obtaining the PDF runtime. A preview canceled during cleanup does not return an image for a late upload.
- Failed initialization invalidates the cached runtime. A fresh same-origin engine/worker pair uses a matching retry suffix. One document open gets one bounded worker recovery attempt; a later explicit open can recover in the same tab after connectivity returns. A permanent failure stops and retains a retry action. PDF bytes are not downloaded as a workaround for a runtime failure.
- Reader and automatic-cover script URLs change so updated source is revalidated. PDF.js remains pinned to 5.6.205; there is no dependency upgrade or external CDN worker at runtime.
- Preparation now verifies pinned SHA256 for both the engine and worker, alongside the existing JPEG2000 fallback pin. The hashes of engine and worker were independently compared with the versioned jsDelivr artifacts and matched. A local integrity gate runs before the deployment tests/dry-run/upload. Missing workers trigger the existing preparation script.
- Production acceptance checks SHA256 and executable MIME for all ten client assets, including `pdf.worker.min.mjs` and `wasm/openjpeg_nowasm_fallback.js`. Deployment fixtures reject a stale worker, wrong worker MIME and a failed local runtime-integrity gate.

Bindings, secrets, cron expressions, storage schemas, PDF sources, catalog metadata, annotations, offline stores, administrator permissions and subscriptions are not changed by this patch. No SQL migration, bucket, package dependency, billing change or feature-flag activation is required. Shared Cloud/private SharePoint authorization remains separate and incomplete.

## Validation

- Four new browser cases pass: transient worker import recovery, permanent failure with bounded retry and same-tab recovery, ten sequential cover previews, and opening the native reader while cover destruction is pending.
- Two existing cover browser cases pass, including an actual PDF larger than 12 MiB through PDF.js ranges and canonical image decode/storage/readback.
- The 50-test release gate passes.
- All 71 existing reader/browser checks pass, including selectable text, offline OPFS, annotations across reload, Google/Microsoft proxy fixtures, mobile/desktop layout and login regression.
- All 38 PowerShell deployment fixture cases pass. These do not deploy to Cloudflare.
- The three pinned local runtime files verify successfully; JS syntax and `git diff --check` pass. Production-config Wrangler dry-run succeeds at approximately 11.1 MiB uncompressed / 3.58 MiB gzip.

Fixtures are controlled tests, not verification of the founder's authenticated production reader. No verified staging environment is available. The older broad connector suite's known baseline failures documented in 050 are not claimed resolved by these focused checks.

Anti-slop delivery gate: PASS, no layout/color/control redesign; PASS, bounded loading/error/retry behavior exercised in browser tests; PASS, existing keyboard/mobile/offline/annotation behavior covered by the 71-check regression; PASS, incident observations are distinguished from hypotheses and production acceptance remains explicitly pending.

## Guarded Windows continuation

The last verified production source is `bdbb1c5c21835fab297b56f232b465d00ea6a757`, Version ID `00b15c82-7f8f-4663-b2e1-92c5ecfc699c`, Deployment ID `fee3720c-fda7-4501-b7e8-9e50dca63b2d`, at https://mahasiswa.arborvitae.workers.dev. Deployment-script defaults remain pinned to that pair; they do not point to candidate 051.

Pause the cover queue in the native UI while investigating. A hard reload preserves offline files and annotations. Fetch and fast-forward only from a clean checkout to the reviewed release commit; preserve any local changes and stop on divergence. Set npm/TEMP/TMP/node-gyp/Playwright/Wrangler/XDG directories under `D:\ArborVitae-Development-Cache`. Use locked `npm.cmd ci` if dependency inspection fails. Enter any missing Windows Cloudflare token through `Read-Host -AsSecureString`, never through chat or Git.

Run deployment fixtures and VerifyOnly against the existing 00b15/bdbb pair, then the existing guarded deployment script. Do not use VerifyAssets to compare changed candidate assets with older production before uploading. Stop on any unexpected version, source, settings or remote-head change. Record the actual new version/deployment IDs and verify ten asset hashes and MIME types after deployment.

After deployment, hard-reload Chrome, verify reader identifier 051/runtime library-005, open an actual book before cover work, process a bounded cover batch, then open the book again while cover work yields. Check first-page canvas, navigation and retained annotations/offline data. The authenticated reader acceptance cannot be inferred from asset upload or the public diagnostic PDF. Reconcile pending writes before any rollback; preserve existing covers, PDF sources and all queue records. Rolling back to 050 can reintroduce this cleanup/recovery defect, so prefer a compatible forward fix.
