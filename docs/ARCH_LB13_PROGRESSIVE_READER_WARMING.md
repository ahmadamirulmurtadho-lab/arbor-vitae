# ARCH-LB13 — Progressive Reader + Temporary Cloudflare Warming

Date: 2026-10-02

Workstream: Arbor Vitae Learning / Encephalon

## Goal

Make large Encephalon PDFs feel progressively smoother without replacing the existing ARCH-LB01 through ARCH-LB09 safety model.

The Reader still opens through the protected canonical Range endpoint first. Background acceleration is optional and must never become a dependency for successful reading.

## Strategy by source size

### Below 100 MiB

- Do not use the private Cloudflare ephemeral PDF cache.
- PDF.js keeps Range support but enables progressive auto-fetch.
- The browser may continue fetching the document after first render.
- If the Reader is closed, no Cloudflare cache lifecycle is needed.

### 100 MiB to below 500 MiB

- Keep protected Range reading.
- Keep reactive private Cloudflare cache for requested ranges.
- After a page is rendered, prefetch the next page operator list in the browser during a short delayed read-ahead step.
- Create a temporary Reader cache session so the user/book cache is removed after five minutes without activity.

### 500 MiB and above

- Keep the same foreground Range Reader.
- Add aggressive Cloudflare background warming.
- Warming is segmented in aligned 16 MiB ranges.
- Each browser warming wave asks the Worker to warm at most two segments.
- A random Range miss immediately schedules the aligned 16 MiB segment containing that requested region, so page/chapter jumps are prioritized ahead of the sequential fill.
- Sequential warming proceeds progressively while the Reader remains open and is deliberately paced behind foreground reading.
- A warmed 16 MiB segment can satisfy smaller PDF.js Range requests inside that segment, including the current 64 KiB Reader chunks.
- Browser next-page read-ahead remains enabled.

## Foreground priority

The visible Reader never waits for warming.

If warming is unavailable, Drive is slow, cache accounting fails, or the 5 GiB cache budget is full:

- background warming pauses;
- no Reader error is surfaced because of the warming failure;
- the existing canonical Google Drive / R2 Range path remains authoritative.

Direct R2 book sources already live on Cloudflare R2 and do not need Drive warming.

## Cache lifecycle

Temporary Cloudflare cache is user-scoped in this stage.

When a Reader cache session is active:

- the browser sends a heartbeat every two minutes;
- every heartbeat moves the idle deletion deadline forward by five minutes;
- closing/resetting the Reader sends a best-effort stop signal;
- if the browser disappears unexpectedly, the last heartbeat still provides an idle deadline.

The existing one-minute Worker cron checks session records. Once a user/book session has been inactive for at least five minutes, its private ephemeral cache prefix is deleted.

Physical cleanup therefore occurs on the next cron pass after the five-minute deadline.

## Cache budget

The ARCH-LB09 global hard ceiling remains exactly 5 GiB.

Warming performs budget admission before each new segment. If insufficient budget remains, warming stops and the Reader continues from the canonical source.

No LRU policy is introduced here. ARCH-LB10 remains reserved for the separate eviction policy workstream.

## Security

This stage does not expose:

- Google Drive locators;
- R2 object keys;
- cache object URLs;
- unauthenticated content endpoints.

Every warm/touch/stop request uses the same authenticated published-book visibility gate as the protected Reader.

Warm cache objects remain private and tied to:

- authenticated user;
- book;
- source revision;
- byte range.

## Reader behavior

The canonical Reader remains PDF.js based.

New performance behavior:

- <=100 MiB: progressive PDF.js auto-fetch;
- >100 MiB: one-page browser read-ahead;
- >=500 MiB: Cloudflare segmented warming in addition to read-ahead.

The existing 100 MiB bounded full-file recovery ceiling remains unchanged.

## QA contract

`tests/ENCEPHALON_LARGE_BOOK_ARCH_LB13_PROGRESSIVE_WARMING_runtime.mjs` proves:

- files below 100 MiB bypass the Cloudflare ephemeral cache;
- books below 500 MiB do not trigger aggressive server warming;
- a large-book warming wave stores an aligned 16 MiB segment;
- a random large-book jump warms the containing 16 MiB hot region;
- a later 64 KiB PDF.js request is served from that warmed segment without a new Drive request;
- the five-minute idle lifecycle deletes the temporary cache;
- browser progressive strategy, authenticated warm bridge, and scheduled cleanup are wired.

All LB02 through LB09 regressions remain required.

## Rollback

Revert the ARCH-LB13 commits.

No database migration, source migration, RLS change, or catalog rewrite is required. Existing canonical Google Drive and private R2 books remain valid.
