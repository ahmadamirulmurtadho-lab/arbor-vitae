# ARCH-LB09: Global Ephemeral Cache Budget

Date: 2026-10-02

Parent production commit: `39ed7374fe4094c4fabc6788bded0bba8bb4b038`

Workstream: Arbor Vitae Learning / Encephalon

## Goal

Enforce one global hard admission budget of 5 GiB for the private Encephalon ephemeral PDF buffer introduced in ARCH-LB08.

The budget covers the complete private prefix:

```text
__learning/library/ephemeral-buffer/v1/
```

It is global across users, books, source revisions, and byte ranges. The cache remains user-scoped at the key level until the later shared-cache stages.

## Budget contract

`LIBRARY_EPHEMERAL_BUFFER_BUDGET_BYTES` is exactly:

```text
5 * 1024 * 1024 * 1024 = 5,368,709,120 bytes
```

Before a chunk is written, the Worker:

1. lists the complete ephemeral-buffer namespace with R2 pagination;
2. sums object sizes across all users and books;
3. checks whether the target key already exists and subtracts its current size from the projected total;
4. admits the write only when the projected total is less than or equal to 5 GiB.

An exact fit is allowed. A write that would exceed the budget is skipped.

## Concurrency guard

LB09 performs a second global usage check after the R2 write.

If another write races with the current request and the resulting namespace exceeds 5 GiB, the current newly written chunk is removed and the cache operation returns failure.

This is deliberately a cache-admission failure only. The protected PDF response has already come from the canonical source, so Reader availability is unchanged.

If pre-write accounting fails, the cache write is not attempted. If post-write accounting fails, the just-written chunk is removed. The system therefore prefers losing a cache opportunity over writing with an unknown budget state.

## No eviction in LB09

LB09 does not implement LRU or any other replacement policy.

When the budget is full:

- existing chunks are left untouched;
- no oldest/least-recently-used chunk is selected;
- a new chunk is simply not cached;
- the Reader continues from the canonical source.

LRU selection and replacement remain exclusively in `ARCH-LB10`.

LB09 also does not add Reader session lifecycle, scheduled TTL sweeping, explicit source-replacement invalidation, or shared per-book caching. Those remain later roadmap stages.

## Read-path behavior

The LB08 read path is unchanged.

A valid existing chunk may still be served after the budget becomes full. Budget accounting occurs only on cache admission/write, so a cache hit does not perform a full namespace scan.

Authentication, subscription/access checks, published-book visibility, source lookup, Range/206 validation, and the one-hour logical chunk expiry remain unchanged.

## QA contract

`tests/ENCEPHALON_LARGE_BOOK_ARCH_LB09_BUDGET_runtime.mjs` proves:

- the budget constant is exactly 5 GiB;
- usage is global across different user prefixes;
- exact-fit writes are admitted;
- a write exceeding the limit is rejected without eviction;
- rewriting an existing cache key does not double-count its current size;
- R2 accounting failure rejects cache admission;
- post-write verification removes the current chunk after simulated concurrent overflow;
- paginated R2 listing is followed until the full namespace is counted.

All ARCH-LB08 tests remain required and continue to prove fail-open canonical-source behavior.

## Rollback

Revert the LB09 code and CI changes.

There is no database migration, no source-record migration, and no change to published book metadata. Existing ephemeral objects remain ordinary LB08 private cache objects and may continue under the previous behavior after rollback.
