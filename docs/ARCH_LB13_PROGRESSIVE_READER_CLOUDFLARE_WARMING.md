# ARCH-LB13 — Progressive Reader + Temporary Cloudflare Warming

Date: 2026-10-02  
Workstream: Arbor Vitae Learning / Encephalon

## Product goal

Large Encephalon books should open immediately through the canonical Range Reader and become progressively smoother while the user keeps reading.

Cloudflare/R2 warming is an optional acceleration layer. It must never become a requirement for Reader availability.

## Size tiers

- **Below 100 MiB**: no ephemeral Cloudflare book cache. The canonical Reader may use PDF.js progressive auto-fetch/read-ahead.
- **100 MiB to below 500 MiB**: protected Range Reader plus reactive ephemeral cache and browser read-ahead.
- **500 MiB to 1 GiB**: protected Range Reader plus reactive cache, browser read-ahead, hot-region Cloudflare warming, and paced sequential warming.

The 1 GiB Encephalon source ceiling and the 100 MiB bounded full-buffer recovery ceiling remain separate contracts.

## Warming segment

The temporary Cloudflare warming segment is exactly **16 MiB**.

A warmed 16 MiB object may satisfy smaller PDF.js Range requests that fall completely inside that segment. The browser therefore does not need to request a whole 16 MiB object merely to render a small page dependency.

## Hot-region first

For a large Google Drive book, a canonical Range miss triggers background warming of the aligned 16 MiB segment containing the requested byte range.

This means a random page/chapter jump does not wait for sequential warming to reach that location.

Foreground content delivery completes from the canonical source independently of the background warm operation.

## Paced sequential warming

After a >=500 MiB book opens successfully, the Reader starts a low-priority sequential warming loop.

- each server wave is bounded to at most two 16 MiB segments;
- the browser waits between waves;
- hot-region warming can occur independently when the Reader jumps elsewhere;
- budget/source/cache failures stop warming without failing the Reader.

Foreground reading always remains the product priority.

## 5 GiB hard ceiling

The existing global ephemeral namespace remains limited to exactly **5 GiB**.

If capacity is unavailable:

- warming stops/skips;
- existing cache objects remain valid;
- no Reader error is generated;
- the canonical Google Drive source remains available.

This update does not require LRU eviction to keep the Reader functional.

## Session lifecycle

Each active large-book session maintains a private session heartbeat.

When the Reader closes, or heartbeats stop:

- the session becomes idle;
- after **5 minutes** of no activity, the user-scoped temporary cache for that book becomes eligible for deletion;
- the existing one-minute scheduled cleanup means physical deletion normally occurs shortly after the five-minute threshold.

Opening the book again before cleanup refreshes the session and preserves the cache.

## Security boundaries

- cache remains user-scoped;
- Google Drive locator remains private;
- every Reader and warming endpoint requires the normal authenticated catalog-visibility path;
- direct private R2 source books do not receive duplicate warming;
- ephemeral objects cannot become canonical book sources;
- no database migration or RLS change.

## Explicit non-scope

This package does not implement:

- persistent offline download;
- shared cross-user book cache;
- Maintainer cache dashboard;
- native Android storage;
- LRU replacement;
- source-replacement invalidation.

## QA contract

Focused tests lock:

- 16 MiB segment size;
- <100 MiB Cloudflare bypass;
- >=500 MiB hot-region warming;
- small PDF.js sub-range reads from warmed 16 MiB segments;
- 5 GiB full-budget fail-open behavior;
- five-minute idle cleanup;
- canonical Reader safety/retry regressions.

## Rollback

Revert the ARCH-LB13 code, CI, and Reader revision changes.

No database migration or source-record migration is required. Ephemeral objects remain safe to delete by their dedicated private prefix.
