# Learning Offline Books 001 — Internal Encephalon Download

Date: 2026-10-02

## Goal

Allow an Encephalon book to be saved inside Arbor Vitae and reopened in the canonical PDF Reader without sending the user to the system Downloads folder.

## Storage model

- Storage: Origin Private File System (OPFS).
- Scope: current authenticated Arbor Vitae user + book ID.
- Maximum book size follows the Encephalon 1 GiB source contract.
- Download chunk: 16 MiB.
- Each completed chunk is committed independently so page reload/browser close does not force a restart from byte zero.
- Small metadata is stored in localStorage; PDF bytes are not stored there.

## Source priority

When an Encephalon book opens:

1. completed local OPFS copy;
2. protected network Reader / temporary Cloudflare acceleration;
3. canonical source fallback.

A completed local copy is opened before any source-size probe or Drive request.

## Local reading

The Reader does not call `arrayBuffer()` for the entire stored PDF.

It creates a PDF.js `PDFDataRangeTransport` over the OPFS file and serves requested ranges from `File.slice()`. This keeps memory bounded while preserving random-page access.

## Download lifecycle

The Reader button changes by state:

- **Simpan Offline** — no local copy.
- **Jeda** — download is active.
- **Lanjutkan** — a partial copy exists.
- **Hapus Offline** — completed local copy exists.
- **Batalkan** — removes partial data.

Closing the Reader does not cancel an active download while the Arbor Vitae tab remains alive.

Closing/reloading the browser may stop the current network request, but already committed chunks remain resumable.

## Persistence

Arbor Vitae requests persistent browser storage through the Storage API when available.

If the browser does not grant persistence, the book is still stored in OPFS, but the browser may reclaim origin storage under device pressure. The UI reports this distinction.

## Authentication and privacy

- Every network chunk still uses the existing authenticated `/api/learning/library/books/:id/content` route.
- The underlying Google Drive locator is never exposed.
- Offline paths are user-scoped.
- No public R2 object, presigned URL, or new backend storage endpoint is introduced.
- No database or RLS migration.

## Failure behavior

- Network failure preserves already committed chunks.
- Range timeout preserves already committed chunks.
- Insufficient local quota blocks additional download without affecting online Reader use.
- Corrupt/incomplete local files do not replace the canonical source.
- User cancellation/delete removes the OPFS copy and local manifest.

## Non-scope

This package does not implement:

- background Service Worker download after the Arbor Vitae tab is fully closed;
- cross-device offline sync;
- shared offline files between users on the same browser profile;
- Maintainer cache monitoring;
- real-world large-PDF UX validation.

Real large-book validation is intentionally deferred until the Founder uploads test books.
