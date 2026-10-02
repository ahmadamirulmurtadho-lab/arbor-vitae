# ARCH-LB06 — Encephalon 1 GiB R2 Multipart Upload

Date: 2026-10-02  
Parent production merge: `86f31024e31f068da4406b92cf40aa3b1a3d59e0` (ARCH-LB05)  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Goal

Enable an Administrator with the existing `learning.manage` permission to add a PDF directly from the Encephalon Add Book dialog, up to **1 GiB**, without loading the complete PDF into browser memory or Worker memory.

Google Drive remains supported. ARCH-LB06 adds a second canonical source provider: private R2 object storage.

## Architecture decision

ARCH-LB06 uses the existing private `ACMS_USER_ASSETS` R2 binding and Cloudflare's Workers multipart API.

Chosen flow:

```
Administrator browser
  -> authenticated same-origin upload start
  -> PDF sliced into 8 MiB Blob parts
  -> authenticated PUT per part
  -> Worker streams request.body directly to R2 uploadPart()
  -> multipart complete
  -> Worker validates exact object size + PDF magic
  -> private R2 source record
  -> existing Neon book create path
  -> existing protected Reader content endpoint
  -> R2 Range / HTTP 206
```

This deliberately does **not** introduce:

- public R2 buckets,
- R2 access keys in the browser,
- S3 presigned URLs,
- new CORS configuration,
- a second PDF Reader,
- a database migration,
- a framework/library migration,
- Arbor Ephemeral Book Buffer.

Reason: the existing bound R2 bucket already provides authenticated server-side access. The Workers multipart API accepts a `ReadableStream`, so each 8 MiB browser part can be streamed onward without assembling the complete file in Worker RAM.

## Size contract

- Book/source ceiling: **1 GiB**
- Multipart part size: **8 MiB**
- Exact 1 GiB upload: **128 parts**
- Browser full-file recovery ceiling remains: **100 MiB**
- Reader delivery remains HTTP Range based.

Cloudflare documents multipart upload as the large-object method, with individual multipart parts from 5 MiB to 5 GiB and R2 multipart objects up to 5 TiB. The 8 MiB Arbor Vitae part size is intentionally far below the normal Cloudflare request-body ceiling and above the R2 multipart minimum.

## Security boundaries

Every start/part/complete/abort endpoint:

- requires an authenticated Arbor Vitae Administrator,
- requires existing `learning.manage`,
- requires same-origin requests,
- uses the existing private R2 binding,
- returns no R2 object key, bucket URL, Drive locator, API key, or secret.

Upload sessions are tied to the Administrator user UUID.

The browser receives only:

- generated book ID,
- part size/count,
- per-part ETags needed for multipart completion,
- safe status/error metadata.

The R2 object key remains server-side.

## Validation before publication

Multipart completion is not enough to publish a book.

Before the existing book-create flow can claim the upload, the Worker verifies:

1. exact final R2 object size matches the browser-selected file size;
2. size is at or below 1 GiB;
3. the beginning of the completed object contains a PDF signature;
4. the completed upload belongs to the current Administrator;
5. the session is still in the `ready` state.

Only then is the private R2 object attached as the book source and the existing Neon metadata creation path used.

## Reader compatibility

Legacy Google Drive source records remain readable.

New source records use provider `r2_object`. The existing protected endpoint:

`/api/learning/library/books/{bookId}/content`

dispatches internally by source provider.

For R2 it performs private ranged reads and returns:

- `206 Partial Content`
- `Content-Range`
- `Content-Length`
- `Accept-Ranges: bytes`
- private/no-store cache policy
- no raw R2 locator

The canonical Arbor Document Reader remains unchanged.

## UI behavior

The Encephalon Add Book dialog now offers:

- Google Drive
- Upload langsung

For direct upload:

- PDF max 1 GiB
- browser slices via `File.slice()`
- current Stage 6 implementation uploads sequentially
- status/progress is shown by completed part count
- the dialog prevents Escape-close while the upload is actively running

## Failure and rollback

Before multipart completion:
- client failure triggers best-effort multipart abort.

After completion but before database publication:
- the upload remains private and cannot be read by normal users because no published catalog/source relationship exists.

If source/cover/database creation fails:
- provisional source metadata is removed;
- provisional R2 PDF object is removed;
- optional cover rollback remains active.

No Finance, Treasury, Auth, RLS, payment, owner-blind, or user transaction data is changed.

## Known limitations / Stage 7 boundary

ARCH-LB06 intentionally does not yet provide full resumability across browser reload or a persistent per-part resume UI.

A failed upload currently restarts from the beginning after abort.

Stage 7 should evaluate:

- persisted uploaded-part state,
- resume after reload/network interruption,
- bounded retry/backoff per failed part,
- explicit Cancel Upload control,
- stale upload-session cleanup,
- better transfer-rate / ETA presentation.

Cloudflare automatically aborts unfinished R2 multipart uploads after its platform retention period, but Arbor Vitae should still implement application-level stale-session cleanup rather than rely on that alone.

## QA gate

Required before merge:

- JavaScript syntax for new Worker module and modified runtime;
- existing Encephalon/Reader regressions;
- new ARCH-LB06 multipart unit/runtime test;
- exact 1 GiB part-count contract;
- >1 GiB rejection;
- streamed part path with no whole-file `arrayBuffer()`;
- completed-object PDF signature validation;
- protected private R2 Range/206 read;
- Drive legacy source compatibility;
- source/DB rollback compatibility;
- Wrangler production dry-run.

After merge:

- automatic production deployment;
- production HTML/App markers for direct upload;
- existing production smoke test PASS.

## Rollback

Revert the ARCH-LB06 code merge.

Existing Google Drive books continue to use legacy-compatible source records. No database rollback is required.

If an ARCH-LB06-created R2 book must be removed after rollback, preserve the catalog record decision separately and delete the corresponding private R2 object only after confirming the Founder wants that uploaded book removed.
