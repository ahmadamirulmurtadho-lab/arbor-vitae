# ARCH-LB05 — Encephalon Real Large-Book Benchmark

Date: 2026-10-02  
Baseline: `209f4e200d11d684ad8560553c5b96fee3898041`  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Purpose

ARCH-LB05 is an evidence phase. It does not change the production Reader behavior.

The goal is to measure the canonical Arbor Document Reader against logically large PDF sources at representative classes:

- 100 MiB
- 350 MiB
- 700 MiB
- 1 GiB

The benchmark also exercises a forced large-book upstream failure to verify that the Reader fails closed without entering the browser full-file recovery path.

## Fixture design

The repository does not store copyrighted books or giant binary fixtures.

Instead, the benchmark generates a valid sparse PDF address space in memory and serves it through a real local HTTP endpoint with byte-range semantics. The logical file contains a compact valid three-page PDF payload near the beginning and its canonical xref/trailer at the logical end. The intervening address space is whitespace generated only when requested.

Only requested byte ranges are materialized. A 1 GiB logical PDF therefore does not require a 1 GiB fixture file or a 1 GiB process buffer.

This design measures actual PDF.js/browser handling of a large logical Content-Length and HTTP Range without conflating the result with the internal layout of a specific copyrighted textbook. It is intentionally a **logical-size / transport benchmark**, not a claim that it reproduces every pathological 1 GiB scanned textbook layout. A later field benchmark with sanitized real large documents remains necessary before claiming universal 1 GiB reading performance.

## Metrics

For each logical file class the benchmark records:

- Time To First Page (TTFP)
- page 3 jump latency
- protected content request count
- Range request count
- Range bytes transferred
- bytes emitted by any initial non-Range probe
- additional Range requests/bytes caused by the page jump
- Chromium JavaScript heap usage before open
- JavaScript heap delta after first page
- JavaScript heap delta after page 3

The JavaScript heap metric is a browser-memory proxy only. It does not represent total Chromium process memory, GPU memory, canvas backing-store memory, or operating-system RSS.

## Safety assertions

The benchmark fails if:

- the canonical Reader cannot open a representative large sparse PDF;
- HTTP Range is not used;
- protected content requests lose the Authorization header;
- the benchmark observes an unexpectedly huge single Range request;
- the Reader invokes full-file browser recovery;
- opening first page plus jumping to page 3 requires tens of MiB of Range transfer;
- the forced 700 MiB upstream failure enters full-file recovery;
- the forced failure does not end with an actionable safe Reader error.

Existing production contracts remain unchanged:

- Encephalon source ceiling: **1 GiB**
- browser full-buffer recovery ceiling: **100 MiB**
- canonical Reader: retained
- Range chunk target: **64 KiB**
- raw Drive locator: not exposed
- database/RLS/auth/payment/storage schema: unchanged

## Files

- `tests/ENCEPHALON_LARGE_BOOK_ARCH_LB05_browser_benchmark.cjs`
- `.github/workflows/encephalon-large-book-arch-lb05.yml`
- this document

## Initial status

Implementation prepared. Early benchmark iterations correctly exposed that a synthetic PDF with document objects scattered hundreds of MiB apart caused PDF.js recovery scanning and was therefore a poor fixture for isolating the transport-size question. The fixture was revised to remain structurally valid and compact while preserving the 100 MiB–1 GiB logical HTTP address space. Final measured values are recorded only after the revised CI browser benchmark passes.

## Decision gate after benchmark

ARCH-LB05 is intended to answer whether the next architecture step needs an **Arbor Ephemeral Book Buffer** immediately.

The decision must be based on measured Range traffic and latency, not on the logical PDF size alone.

Possible outcomes:

1. **Range-only remains sufficient** — defer buffer and keep architecture simpler.
2. **Origin latency dominates repeated page access** — proceed to bounded ephemeral chunk cache.
3. **Range request count is excessive** — benchmark adaptive chunk size before introducing storage complexity.
4. **Browser memory rises materially despite bounded Range** — investigate Reader rendering/navigation before adding cache.

## Rollback

Delete the ARCH-LB05 benchmark workflow, test, and documentation commit. No production application state, database row, R2 object, or user data is changed.
