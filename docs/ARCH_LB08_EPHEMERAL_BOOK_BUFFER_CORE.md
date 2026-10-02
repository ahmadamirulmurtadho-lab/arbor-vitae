# ARCH-LB08: Arbor Ephemeral Book Buffer Core

Date: 2026-10-02

Parent production commit: `80c6342faa3e348fc7ef837a7c4bb15ee6c468e9`

Workstream: Arbor Vitae Learning / Encephalon

## Goal

Add the first working private chunk cache for protected Encephalon PDF reads. The cache reduces repeated Google Drive Range requests without changing the published book source contract.

The source record remains either `google_drive` or `r2_object`. An ephemeral buffer object cannot be registered as a source provider, cannot be addressed by a public URL, and cannot bypass the existing Auth, subscription, catalog visibility, or RLS checks.

## Request flow

```text
authenticated Reader Range request
  -> verify Arbor Vitae access
  -> verify published book visibility
  -> load the canonical private source record
  -> derive a private user + book + source-revision + byte-range cache key
  -> valid cache hit: return the protected 206 response
  -> cache miss or cache error: fetch the canonical source
  -> return the canonical response
  -> store an eligible chunk in the private R2 buffer namespace
```

Every content request still requires a valid canonical source record. Deleting or corrupting the buffer does not make a book unavailable because the Worker falls back to the canonical source.

## Private namespace

LB08 reuses the existing private `ACMS_USER_ASSETS` R2 binding under this logical namespace:

```text
__learning/library/ephemeral-buffer/v1/
  users/{authenticated-user-id}/
  books/{book-id}/
  sources/{sha256-source-revision}/
  ranges/{start}-{end}.bin
```

The source revision is a SHA-256 digest. A Google Drive locator is never placed in an R2 key or returned to the browser.

Each chunk has private metadata for the owning user, book, source revision, exact range, byte length, total PDF size, creation time, and expiry time. The R2 object has no public delivery route.

## Core cache policy

LB08 caches only requests that satisfy all of these conditions:

- the canonical source is Google Drive;
- the request is an explicit closed byte range;
- the range is at most 8 MiB;
- the source record has a valid book identity;
- the caller has a valid authenticated user identity;
- the upstream response is a valid matching `206` PDF range.

Full-file responses, suffix or open-ended ranges, invalid ranges, and ranges larger than 8 MiB continue to stream from the canonical source. Direct R2 book sources also bypass this buffer because duplicating an R2 source inside the same bucket provides no core benefit.

The Worker reads at most one eligible 8 MiB range into memory before scheduling its R2 write. It never reads a full large PDF into a Worker buffer.

## Ephemeral boundary

Chunks carry a one-hour logical hard expiry. An expired, malformed, mismatched, or truncated chunk is rejected and removed when encountered. LB08 does not claim the global lifecycle work planned for later stages:

- `ARCH-LB09`: 5 GB global budget;
- `ARCH-LB10`: LRU eviction;
- `ARCH-LB11`: Reader session lifecycle;
- `ARCH-LB12`: scheduled idle and hard-TTL sweeping;
- `ARCH-LB14`: explicit invalidation on book replacement or deletion;
- `ARCH-LB15` and `ARCH-LB16`: shared per-book caching with its final authorization boundary.

Until those stages pass, LB08 keeps cache keys user-scoped. A different authorized user receives a separate chunk object.

## Failure behavior

Cache reads and writes are fail-open toward the canonical source:

- missing cache binding or object: fetch source;
- invalid or expired cache metadata: delete the cache candidate, then fetch source;
- R2 read failure: fetch source;
- R2 write failure: preserve the already obtained source response;
- source failure after a cache miss: return the existing source error contract.

A cache hit is accepted only after the request has passed authentication, access, published-book visibility, and canonical source lookup.

## QA contract

`tests/ENCEPHALON_LARGE_BOOK_ARCH_LB08_BUFFER_runtime.mjs` proves:

- first eligible range request is a source miss and writes one private chunk;
- a repeated request by the same user is served from R2 without another origin fetch;
- another user does not reuse that chunk in LB08;
- keys contain a source hash, not a Drive locator;
- full-file and oversized requests bypass Worker buffering;
- expired entries are rejected and removed on access;
- R2 cache-write failure preserves the canonical response;
- direct R2 sources do not create duplicate buffer objects;
- an ephemeral object cannot be read as a source provider;
- Worker authorization context and CI coverage remain explicit.

All LB02 through LB07 Reader, source, upload, and resumable-upload regressions remain required.

## Rollback

Revert the LB08 code change. There is no database migration and no source-record migration.

Existing buffer objects are not source objects and are safe to delete by their dedicated prefix. Published Google Drive and R2 source records remain unchanged.
