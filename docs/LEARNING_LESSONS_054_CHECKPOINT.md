# Lesson loading, metadata, offline and large HTML 054

Prepared build: `ARBOR-LESSON-OFFLINE-054-RC1`, 2026-10-20. Extends 052/053 without replacing the catalog, reader, consent, native administrator resolution or storage bindings.

## Behavior

- Lesson PDFs show the existing reader's animated cat while loading. HTML dialogs clone the same cat animation while obtaining the view grant and waiting for the frame. Closing cancels the view; slow/error messages remain actionable. The existing reduced-motion styling is retained.
- Native `learning.manage` administrators can edit title, subtitle, author, edition, description and labels in each material's Edit info form. For PDFs, the editor offers the original source readonly, manual PNG/JPEG/WebP cover selection, cover removal, and the canonical Encephalon PDF cover picker with page selection/preview. Validated images and metadata publish together through the class catalog's ETag condition; previous cover objects are retained. The browser reads and decodes the saved replacement before reporting success. Existing bulk first-page cover management remains available.
- Cards have actions before the reader is opened: PDF **Simpan offline** and HTML **Unduh HTML**. PDF saving reuses ArborLibraryOffline's OPFS ranges, pause/resume, quota checks and PDF/EOF verification. The downloader accepts a lesson source adapter; existing Encephalon callers keep their original default bridge.
- Lesson PDF offline identities derive from block, subject, material UUID and source revision. They reuse the existing account-scoped OPFS store and IndexedDB highlight database, with the same selection/Stabilo behavior. Metadata or cover edits retain the file identity and marks. The reader checks its local copy first and retains bounded worker recovery, cancellation and navigation.
- The lesson catalog and personal accepted consent hash are cached per account/block/subject, without source URLs or administrative capability. Online operations always recheck native access and current consent. Known authentication/access/not-found errors invalidate that cached access; offline operation uses the last accepted policy and cannot learn about a later server revocation while disconnected. Offline consent does not grant management permission.
- Saving a lesson PDF also prepares its three pinned public PDF.js runtime assets. The existing service worker now caches only those exact same-origin paths, after MIME and SHA256 validation. Its fetch handler ignores API responses, PDFs, lesson HTML and foreign origins; existing push/reminder handlers remain. This allows the first reader opening in the current app to work offline after downloading, rather than requiring an earlier online reader opening. The application shell itself is not newly made into an offline PWA: an already loaded or browser-restorable app/session is still required. No auth response is cached by this service-worker addition.

## HTML limit and upload protocol

The native UI now accepts HTML up to **200 MiB = 209715200 bytes**. It calculates a whole-file identity from sequential 8 MiB chunk hashes, then uploads each raw chunk with its SHA256. It does not serialize a 200 MiB string/base64 body. A failed attempt can retry the same form/material UUID, reuse verified receipts and resume missing chunks. A conflicting chunk or file identity is rejected. The old JSON route remains compatible for existing small HTML fixtures up to 2 MiB; large files must use the new chunk path.

Server checks authentication, current class membership in the canonical catalog, native administrator permission, same origin and class consent on every upload action. Each receipt is conditional and binds an immutable chunk digest. Sessions are actor/class/material scoped and expire after six hours. The final object is assembled through an R2 stream with known total length, not an isolate-sized string, then checked by size and manifest metadata before publication. A lost publication response can replay its existing material. Staging chunks and prior objects are preserved; automatic staging/orphan deletion is not introduced. Until a separate cleanup policy exists, staging can occupy roughly an additional file-size of storage.

HTML HEAD/range reads also use R2 metadata/body streams, keeping full-size responses out of Worker memory. Viewing still uses the existing expiring cookie-bound grant and opaque-origin sandbox with network/session restrictions. HTML downloads preserve the original bytes. Chrome's save picker writes sequential chunks to the chosen file; browsers without that API use a size-bounded Blob download. Select a folder on D: in the picker. HTML is not given PDF stabilo or an offline embedded-view grant by this increment; the downloaded original remains a standalone interactive document.

PDF source limit remains 100 MiB for this lesson phase. OPFS/IndexedDB storage belongs to the browser profile and follows the browser/OS location and quota; a website cannot force that internal storage onto D:. Development npm/TEMP/TMP/Playwright/node-gyp paths remain on D: in the Windows instructions. No existing offline files or annotations are migrated or deleted.

## Verification

Development checks passed:

- **77 canonical deployment backend tests**, including native permission/concurrency regressions and new lesson upload/metadata/security tests.
- A real workerd/R2 test uploaded **exactly 200 MiB** in 25 chunks, published it as HTML, issued HEAD and streamed the whole response back. The independently accumulated input/output SHA256 matched. A 200 MiB + 1-byte declaration was rejected. This proves the local runtime/storage path; it is not a production 200 MiB upload.
- **8 lesson browser cases**, with both actual original SOCA HTML attachments and the application's parent CSP. New cases cover download before reader opening, fully offline PDF rendering, IndexedDB stabilo persistence on reopening, a second account, the same material UUID in another class, visible cat loading, native metadata/PDF-page/manual cover handling, and a 10 MiB HTML upload/download with exact original byte comparison. The browser's fallback HTML download was exercised; the native Windows save picker still needs the user's desktop acceptance check.
- **3 Encephalon browser cases** and **71 existing reader checks** passed. Existing six cover/worker recovery browser cases passed, alongside the original cover picker's 21 DOM checks and 19 preview-bridge checks.
- **43 PowerShell deployment fixtures** passed, including stale offline adapter, cover picker and service-worker rejection. They do not contact Cloudflare or perform a provider upload.
- JavaScript syntax, Git whitespace, pinned PDF.js integrity and production-config Wrangler dry-run passed. Dry-run: 6038 public files, Worker 11382.82 KiB / 3676.32 KiB gzip. No dependency upgrade, SQL migration, bucket, binding, secret, cron or billing change is required.

Provider HTTP responses in automated PDF tests are fixtures. No authenticated production lesson, actual Drive file, SharePoint OAuth, production PDF repair or production 200 MiB HTML upload is claimed tested here. The two supplied HTML originals remain outside Git and are not automatically published to a production class. Historical Connector baseline limitations and Shared Cloud's disabled state remain unchanged.

## Predeployment reconciliation (historical)

The user reported successful 053 upload. Independent public and authenticated Connector runtime reads returned `ARBOR-ENCEPHALON-ADMIN-053-RC1`; 15 public assets matched `c7d85ab71a02834a61681a1e8ac56d2b9759386c` (first-party text matched Windows CRLF checkout bytes). The new 053 Version ID/Deployment ID has not been supplied. The older 051 pair is historical and must not be passed as the expected active version for deploying 054.

Deploy only through Windows PowerShell 7 and the existing Wrangler script. First inspect/fetch the clean requested branch and fast-forward to the exact pushed 054 commit. Keep session cache and TEMP/TMP on D:. Reuse the terminal Cloudflare credential or request it with `Read-Host -AsSecureString`.

Reconcile read-only through the Cloudflare deployments API: require one version receiving 100% traffic; read that version and require the exact annotation `Arbor final implementation c7d85ab71a02834a61681a1e8ac56d2b9759386c`. A different source requires investigation; never simply accept an unknown version. Use that reconciled version plus the fixed known 053 source as the existing script's ExpectedProductionVersion/ExpectedProductionSourceCommit. The existing settings, binding, secret-name, cron and race guards remain enforced. No GitHub Actions or force push is used.

The deployment script now runs the new tests and verifies 18 assets/routes, including the root service worker, by SHA256/MIME after upload. Record the actual new version and deployment before claiming production completion. Then accept the feature in an authorized real class: upload HTML, edit metadata and both cover modes, download PDF before opening, go offline in the same app, create/reopen a stabilo, and verify another class/account remains separate. Also test the selected D: save destination for HTML on the user's Chrome.

Rollback requires reconciling and recording the actual 054 and previous 053 version IDs, then using the installed Wrangler rollback command to the verified 053 version. Preserve all R2 objects, upload staging, browser offline files and marks. The 053 UI cannot use the new lesson offline/metadata capabilities but can read compatible class catalogs. Do not delete the 054 runtime cache automatically or remove existing reminder registration; the cached assets are the same pinned PDF runtime. This is a prepared procedure, not an executed rollback or deployment.

## Verified production 054

On 2026-10-20 the user supplied the completed Windows PowerShell/Wrangler deployment output:

- Worker: `mahasiswa`; URL: `https://mahasiswa.arborvitae.workers.dev`.
- Deployed source: `006bb577a1aa39bf48af9ee39416b3debfc74ab7`.
- Active Version ID: `16132002-6960-4001-a048-c9de2b6973c9`.
- Deployment ID: `b2aa1c24-63ac-4f3d-946f-8c10102c2773`.
- The canonical script confirmed source/version/deployment, public routes, SHA256/MIME for all 18 assets including the service worker, and its preserved settings/binding/cron guards. The three schedules remained `* * * * *`, `23 * * * *`, and `17 2 * * *`. Windows Git status was clean.
- An independent public `/api/version` read returned `ARBOR-LESSON-OFFLINE-054-RC1`, work package `ARBOR-LESSON-OFFLINE-054`.

These are deployment and asset verification results. Authenticated production class separation, actual Drive reader/cover operations, stabilo while offline, the native Windows HTML save picker, and a real production 200 MiB HTML upload have not yet been supplied as acceptance evidence. SharePoint/provider authorization remains unverified by the deployment script.

For a subsequent deployment, reconcile against this 054 version and the deployed source above. The script's older default expected version/source is historical; do not use it or bypass the guard. The documentation-only follow-up recording this result does not change the deployed source commit and needs no deployment. No rollback was performed.

## Catatan penyempurnaan tampilan berikutnya

Permintaan pengguna: catat dahulu untuk dikerjakan pukul 1. Ini merupakan catatan pekerjaan tertunda, bukan implementasi, deployment, atau jadwal eksekusi otomatis.

- Saat HTML dibuka, tampilan materi wajib langsung memenuhi layar (fullscreen).
- Pada header file/materi, tempatkan tindakan Edit dan Simpan offline dalam menu titik tiga di ujung kanan atas. Hak edit tetap mengikuti izin administrator yang sudah berlaku.
- Header dashboard Arbor Vitae yang berisi keterangan akun dan pencarian mata pelajaran hanya ditampilkan di Home. Sembunyikan header tersebut pada menu Pelajaran maupun seluruh menu lainnya. Judul dan kontrol khusus tiap modul/file tetap mengikuti kebutuhan modulnya.

Produksi tetap pada versi 054 yang terverifikasi di atas. Pengerjaan kode menunggu instruksi melanjutkan; tidak ada pengingat atau eksekusi otomatis yang dibuat dari catatan waktu ini.
