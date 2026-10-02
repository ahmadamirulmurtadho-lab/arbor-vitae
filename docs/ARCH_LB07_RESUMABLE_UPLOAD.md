# ARCH-LB07: Resumable Encephalon Upload

Date: 2026-10-02  
Parent production commit: `04937cfa38b4578850f29c9c367762fd28140bce`  
Workstream: Arbor Vitae Learning / Encephalon

## Goal

Make direct private R2 uploads recoverable after a temporary network failure or page reload. The Administrator selects the same local PDF again, the browser verifies a sampled fingerprint, and the Worker reports which parts are already stored.

LB07 keeps the existing 1 GiB source ceiling, 8 MiB multipart size, private R2 binding, protected Reader endpoint, and Google Drive path.

## Upload flow

```text
select PDF
  -> hash first, middle, and last 64 KiB samples with file size
  -> find safe local resume metadata
  -> GET authenticated upload status when a match exists
  -> upload only missing parts with concurrency 3
  -> retry transient failures after 750 ms, 1.5 s, and 3 s
  -> persist a private server receipt after each accepted part
  -> complete from the private server manifest
  -> publish the existing book metadata
```

The sampled fingerprint reads at most 192 KiB of file content plus a short size marker. It does not read the complete PDF into browser memory.

## Browser resume metadata

The browser stores only:

- current Administrator user ID;
- generated book ID;
- total byte size;
- sampled SHA-256 fingerprint;
- part size and count;
- session expiry.

The browser does not store PDF bytes, access tokens, refresh tokens, credentials, R2 object keys, or multipart ETags.

## Private server manifest

Each accepted multipart part creates a private receipt under the upload session prefix. A receipt contains:

```json
{
  "part_number": 1,
  "etag": "private R2 receipt",
  "bytes": 8388608,
  "uploaded_at": "ISO timestamp"
}
```

The authenticated status response returns only:

- status;
- total bytes;
- part size and count;
- uploaded part numbers;
- uploaded bytes;
- expiry.

Completion reads the private receipts and sends their ETags to R2. The browser is not the source of truth for multipart completion.

## Progress and retry

Progress uses the exact byte length of parts recorded by the Worker. The UI reports percentage and uploaded MiB against total MiB.

Three missing parts may upload concurrently. Each part has a 120 second request timeout. Retry applies only to network failures, timeouts, HTTP 429, HTTP 5xx, and temporary part or manifest failures. Authentication, permission, fingerprint, size, and other deterministic errors are not retried.

A failed network request does not abort the multipart upload. The safe resume record remains available until the six hour session expiry.

## Cancel behavior

The `Batalkan Upload` button and Escape during an active upload use the same cancellation path:

1. mark the browser runtime as cancelled;
2. abort every active part request through `AbortController`;
3. call the authenticated multipart abort endpoint;
4. remove the browser resume record;
5. remove private server session and part receipts;
6. return the dialog to an idle state.

## Stale cleanup

An hourly Worker cron checks upload sessions.

- Expired `uploading` sessions are aborted and their private receipts are removed.
- Expired `ready` sessions are checked against the private Encephalon source record before object deletion.
- If the ready object is already attached as the R2 source, cleanup preserves the PDF and removes only stale upload-session state.
- If no matching source record exists, cleanup removes the orphan ready object.
- If the attachment check fails, cleanup skips that ready session instead of risking deletion.

The source-record check is deliberately conservative. It protects production book objects when catalog verification is unavailable to the scheduled task.

## Security boundaries

All start, status, part, complete, and abort routes require:

- an authenticated Arbor Vitae Administrator;
- the existing `learning.manage` permission;
- a same-origin request.

No route returns the private R2 object key, bucket URL, multipart upload ID, or part ETag. The existing protected book content endpoint remains the only Reader delivery path.

## QA contract

The focused LB07 runtime test covers:

- exact byte resume status;
- no ETag or object key in public status;
- sampled fingerprint mismatch rejection;
- completion from the private server manifest;
- stale uploading abort;
- attached ready object preservation;
- orphan ready object deletion;
- bounded retry constants;
- three-part concurrency;
- `AbortController` cancellation;
- safe local resume fields;
- explicit cancel control and status route.

The LB06 multipart and Reader regressions remain required.

## Rollback

Revert the LB07 code change. There is no database migration.

Before rollback, allow active uploads to finish or cancel them. Existing published R2 books remain valid because their source records and protected Reader contract are unchanged. Private LB07 session and receipt objects can expire through the application cleanup or R2 multipart retention policy.
