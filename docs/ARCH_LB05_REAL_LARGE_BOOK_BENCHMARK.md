# ARCH-LB05 — Encephalon Real Large-Book Benchmark

## Reader 039 reconciliation, 2026-10-04

CI benchmark #11 stopped at its stale `028d` version assertion. The recorded production baseline `d701c4deded8ae08deb7f543d13b43d03d4cc9a6` already declares `arbor-document-reader-033`; the assertion now checks that exact current version. The oversized failure case also follows approved UX-PDF-055: it verifies the pending decision, truthful size/memory warning, absent full-recovery action and zero full fetch before Back, then retains the existing false-opening, zero-full-fetch and Authorization assertions. The older automatic failure-return/message expectation no longer describes the consent interface. No production behavior or security assertion was weakened for this reconciliation.

The updated local browser benchmark passed 100 MiB, 350 MiB, 700 MiB and 1 GiB sparse fixtures, each using two Range requests and 524288 transferred bytes. The forced 700 MiB failure displayed the protected decision and ended after Back with zero full-buffer calls. These are synthetic transport measurements, not evidence that Dorland or arbitrary large scans open. Exact-head CI remains required. Earlier benchmark history below is retained.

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

## Measured CI result

Final benchmark head: `21e1a92f226b32edaf744ae570f0bc4713c62320`  
GitHub Actions benchmark run: `36975957196`  
Browser: Google Chrome 154.0.8037.57  
Reader: `arbor-document-reader-028d`  
Result: **PASS**

| Logical PDF | TTFP | Page 3 jump | Range requests | Range bytes | JS heap delta to first page | JS heap delta page 1 → 3 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 100 MiB | 337 ms | 63 ms | 2 | 131,072 B | +1,555,856 B | +234,840 B |
| 350 MiB | 143 ms | 42 ms | 3 | 196,608 B | +136,124 B | +222,408 B |
| 700 MiB | 170 ms | 54 ms | 2 | 131,072 B | +122,964 B | +217,716 B |
| 1 GiB | 175 ms | 45 ms | 3 | 196,608 B | -438,248 B* | +289,068 B |

\* A negative JavaScript heap delta reflects garbage collection / heap timing and must not be interpreted as the Reader consuming negative memory. The heap values are diagnostic proxies, not total browser RSS.

Forced 700 MiB upstream-failure case:

- elapsed to safe failure: **560 ms**
- protected requests: **2**
- Range requests completed: **0**
- browser full-buffer calls: **0**
- final UX explicitly states that full-file download was not attempted in order to protect device memory.

### Evidence interpretation

The transport-size benchmark shows that a large logical `Content-Length` by itself does **not** force PDF.js to download the complete book. For the structurally compact sparse fixtures, first-page plus page-3 access required only 128–192 KiB of Range payload and the canonical Reader remained bounded through 1 GiB.

This is evidence **against introducing the Arbor Ephemeral Book Buffer solely because the book ceiling is 1 GiB**. It is not evidence that every real 1 GiB textbook will behave this efficiently. Scanned books, non-linearized PDFs, unusual object placement, Drive-origin latency, and real mobile devices remain separate variables.

Early benchmark iterations intentionally remain part of the engineering history: scattering PDF objects hundreds of MiB apart caused PDF.js recovery scanning, demonstrating that **PDF internal layout can dominate logical file size**. The fixture was then corrected so ARCH-LB05 could isolate transport-size behavior rather than benchmark an artificially pathological PDF.

## Decision gate after benchmark

ARCH-LB05 is intended to answer whether the next architecture step needs an **Arbor Ephemeral Book Buffer** immediately.

The decision must be based on measured Range traffic and latency, not on the logical PDF size alone.

Measured outcome for this phase:

- **Range-only remains sufficient for the logical-size / transport benchmark.**
- The 5 GiB Arbor Ephemeral Book Buffer remains a later, evidence-gated optimization rather than an immediate requirement.
- ARCH-LB06 may focus on the independent 1 GiB upload path without coupling upload support to a cache architecture.
- Before any buffer implementation, perform a field benchmark with sanitized representative large/scanned documents and real origin latency. If repeated Range traffic or latency is materially high there, the buffer can be justified with measured evidence.

## Rollback

Delete the ARCH-LB05 benchmark workflow, test, and documentation commit. No production application state, database row, R2 object, or user data is changed.
