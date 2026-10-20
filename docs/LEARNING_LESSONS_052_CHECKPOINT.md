# Learning Pelajaran 052

Date: 2026-10-20. Build prepared: `ARBOR-LEARNING-LESSONS-052-RC1`.

Revision 054 extends the limits and capabilities recorded in this historical checkpoint: HTML 200 MiB, metadata/cover editing, loading, downloads and lesson offline PDF/stabilo. See `LEARNING_LESSONS_054_CHECKPOINT.md` for current behavior and evidence.

## Result and deployment boundary

Subject cards previously only displayed an unpublished-material toast. They now open a subject-scoped material catalog using the existing Learning section/history system. Blocks and subjects continue to come from the canonical Learning catalog; this revision neither seeds nor replaces the production Bismillah class.

Implemented:

- Subject heading and introduction, followed by adjacent cover icon, Informed Consent and add icon; management icons are available only to native administrators with `learning.manage`.
- Individual Google Drive PDFs, validated by the existing source adapter and read through its authenticated content proxy. The PDF engine, toolbar, navigation, extraction and worker recovery reuse ArborDocumentReader. Initial lesson PDFs are bounded at 100 MiB and load into memory. This phase does not add lesson OPFS/offline support or lesson annotations.
- HTML uploads up to 2 MiB into the existing `ACMS_USER_ASSETS` R2 bucket. The two supplied HTML documents are test inputs outside Git, never public assets or automatically published course materials.
- Interactive HTML in an opaque-origin sandbox (`allow-scripts allow-modals`, without `allow-same-origin`, forms, downloads, or popups). Its own HTTP CSP permits inline scripts/styles and embedded images, while blocking network fetches, external script loads, child frames, objects and base URL changes. Reference links that require new windows or external assets are outside this initial sandbox contract. The main application's script policy is unchanged.
- A single-use HTML bootstrap ticket expires after 60 seconds, requires a matching Secure/HttpOnly/SameSite=Strict browser cookie, and rechecks native access, active subject, material revision and current personal consent. A copied ticket URL alone grants no access. Authentication tokens and provider credentials are not written into HTML or ticket records. The grant is limited to the issued material, not a reusable account session. Expiry is enforced on reads; there is no new R2 lifecycle policy or automatic data deletion in this change.
- First-page PDF cover rendering reuses ArborLibraryAutoCover's range transport, worker cleanup and reader activity guard. The existing server decoder validates pixels, stores an immutable cover, reads the object back and conditionally updates metadata. The browser decodes the served replacement before reporting success. Existing covers require an explicit regeneration action; original PDFs and prior cover objects remain intact.
- A separate consent policy for each subject's internal materials. Every actual text change creates a dated version, actor and before/after history. Old personal acceptances are retained but cannot authorize new content reads. Everyone, including the editing administrator, must accept the latest version on reopening the subject or material. Unchanged saves do not create a version. Consent is not DRM and cannot prevent a user from copying already received content.

The material catalog follows the existing public Learning catalog's authenticated activation policy. It does not introduce the exclusive Ruang Sinaps subscription as a new requirement. Administrative writes additionally resolve native `learning.manage` on the server, independently of regular subscription status, without a System Maintainer unlock. Inactive blocks and subjects remain inaccessible. Client role labels and user-editable metadata never grant permission.

## Storage and concurrency

No SQL migration, new bucket, Worker binding, secret, package dependency, billing setting or cron is needed. No existing library book, subscription, Finance record, annotation or offline file is rewritten.

New records live under `__learning/lessons/<block>/<subject>/` in the existing bucket: catalog, immutable HTML/cover artifacts, consent history, per-user hashed consent records, audit records and short-lived view grants. PDF source records reuse the existing immutable library source-revision adapter, using independently generated material/revision UUIDs; they are not published into Encephalon's global book catalog.

The per-subject catalog uses actual R2 ETag conditional writes and readback. Concurrent appends cannot silently replace one another. A stable material UUID plus canonical payload digest supports replay; reusing it for a different payload conflicts. Drive identity deduplicates within the subject. After a lost response, retrying the same input/UUID reconciles a committed material before considering the caller's older catalog revision. Uncommitted artifacts are never exposed or deleted automatically. Audit intent and commit records distinguish attempted operations from verified publications.

## Verification

All verification below is local/cloud development, using controlled provider responses unless explicitly stated otherwise:

- 58 release-gate backend/integration tests passed, including eight new lesson tests and actual workerd/R2 conditional writes.
- Four new browser tests passed with Chromium 154 and the application's real parent CSP. They cover both original attachments, ordinary-user management denial, parent/session isolation, blocked fetches, renewed consent after a text change, real PDF.js page rendering, WebP decoding and storage readback, cancellation and worker initialization recovery.
- Existing reader browser suite: 71 checks passed, including real OPFS/offline and highlight persistence.
- Existing six cover and worker-recovery browser cases passed.
- PowerShell deployment suite: 38 fixture cases passed; this suite does not contact Cloudflare or a real provider.
- JavaScript syntax, Git whitespace checks, pinned browser PDF.js runtime integrity and production-config Wrangler dry-run passed. The final Worker gzip size is approximately 3.59 MiB; no dependencies were upgraded.
- New text/border/focus color checks passed: 12.92:1, 4.85:1 and 5.80:1 for their tested pairings. Desktop controls align at 44px with 8px gaps; mobile 390px has no horizontal page overflow. Responsive grid uses two, three and five columns as available space increases. Existing typography and green/neutral Learning identity remain in use; no new UI library or generated art is introduced.

The actual attachments tested:

| File | SHA256 |
| --- | --- |
| `latihan_soca_sindrom_nefrotik.html` | `af1dbdeb3de134f9d3bbf8f9cd72a5688f3fa52399bd3e64d670fcf443e7ff15` |
| `modul_soca_sindrom_nefrotik-1.html` | `990f4202e9dadcbad08c78bcdab0549a8cea4dec7d1181b1ea7bc566c3469577` |

The exercise's random-question button, close-answers button and checkboxes were exercised. The module's sections/internal navigation and original HTML remained present. This is technical interaction testing, not a clinical-content validation. The documents and screenshots are outside Git. To reproduce with the originals, set `ARBOR_LESSON_HTML_FIXTURES` to their actual absolute paths, joined with the platform path separator, then run `npm run test:lessons:browser`. Without the originals, the suite uses an explicitly synthetic interactive HTML fixture. Windows browser tests additionally require `CHROMIUM_PATH` pointing to installed Chrome, with session TEMP/TMP and browser cache on D:.

There is no dedicated lint/typecheck script in this repository; JavaScript syntax checks and the tests above are the implemented verification gates. The historical broad 60-case Connector suite's 18 previously recorded baseline failures are not claimed fixed by this phase.

## Production status and Windows deployment

No deployment performed for 052. The authenticated Connector runtime read on 2026-10-20 still returned `ARBOR-PDF-WORKER-RECOVERY-051-RC1`. Cloud PowerShell `Deploy-ArborFinal.ps1 -VerifyOnly` was rejected by Cloudflare with authentication error 10000; configured cloud credential readiness does not establish API authorization and does not provide a Windows credential.

Last independently supplied Windows verification:

- Worker: `mahasiswa`; URL: `https://mahasiswa.arborvitae.workers.dev`.
- Version: `18d55527-032b-455d-a0b1-0a5a77b6cf4a`.
- Deployment: `59dd495b-7093-47d6-8f7f-ee849ec1bd5b`.
- Source: `f87ed3e558df1431b75e838a63bf533e5da41efe`.

Use the existing `scripts/Deploy-ArborFinal.ps1` from Windows PowerShell 7 and the exact committed/pushed branch. Its version/source/settings/bindings/cron guards remain enforced. It now includes the lesson backend/workerd tests and verifies the two new public lesson assets by SHA256 and MIME after deployment. It still does not prove authenticated lesson acceptance from public asset uploads.

Windows sequence:

1. Start `D:\Programs\PowerShell\7\pwsh.exe`; use checkout `D:\arbor-vitae`. Set npm, TEMP/TMP, node-gyp and Playwright paths under `D:\ArborVitae-Development-Cache`.
2. Inspect clean branch/origin and fetch without resetting or discarding changes. Fast-forward only after confirming the reviewed remote commit. Use `npm.cmd ci` only if locked dependencies are missing or mismatched.
3. Run `tests/DEPLOY_ARBOR_FINAL_047.ps1`. Set the known account ID. Reuse a valid token already in that terminal or read it through `Read-Host -AsSecureString`; never print, commit or send it through chat.
4. Run `Deploy-ArborFinal.ps1 -VerifyOnly` with the verified version/source above. Stop if production differs and reconcile the new source/settings before proceeding.
5. Run the same canonical deployment script with the same expected version/source. Do not use GitHub Actions or bypass guards.
6. Record the returned version/deployment/source. Confirm new assets, then open the existing class as admin, accept consent, add the two originals via the plus icon, and test their interactions. Test an actually authorized Drive PDF in the lesson reader and its first-page cover. Repeat as an ordinary authorized user and confirm management controls and APIs are denied. Change one consent character as admin and confirm both accounts must reaccept before new content reads.

Rollback, if needed after a verified 052 deployment: first record/reconcile its active version, source, bindings and cron. From the same Windows PowerShell session use the installed Wrangler's `rollback 18d55527-032b-455d-a0b1-0a5a77b6cf4a --config wrangler.mahasiswa.jsonc --message "Rollback lesson 052 to verified 051"`, then reverify actual version, old source/assets/settings and reader behavior. This is a prepared procedure, not an executed action. Preserve new lesson objects and all other storage; there is no schema rollback or deletion.

## Accepted follow-ups retained

Update 2026-10-20: the Encephalon follow-ups below are implemented in revision 053; see `ENCEPHALON_ADMIN_053_CHECKPOINT.md` for current implementation and test evidence. The following paragraph records the original 052 boundary.

This phase implements subject materials. It does not claim completion of the separately discussed Encephalon redesign: the butterfly cover icon row, global inline-editable General Library heading/description and general consent, original-source display for admins, title-based file health/recovery, all-label horizontal scrolling, symmetric filter layout and multi-label toggle behavior. Those requirements remain accepted follow-ups. Neither this phase nor the local fixture PDF diagnoses the reported original anatomy/physiology book.

Shared Cloud 047 stays disabled; private Google/Microsoft OAuth, real SharePoint PDF rendering, original FDI/Nuclear backfill, and existing cover-queue acceptance retain their earlier checkpoint status. Cloudflare authorization is never treated as Microsoft/Google file authorization.
