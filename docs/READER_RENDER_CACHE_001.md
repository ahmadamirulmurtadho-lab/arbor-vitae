# Reader Render Cache 001

Date: 2026-10-02

## Goal

Remove the visible blank/black pause between page turns after a book is already local/offline.

The bottleneck addressed here is PDF.js rasterization/canvas painting, not network transport or offline storage.

## Double buffering

The visible Reader canvas is never used as the render target for a new page.

Instead:

1. PDF.js renders the target page into a hidden staging canvas.
2. The old visible page remains untouched during that render.
3. When rendering finishes, the staged surface is copied to the visible canvas in the same JavaScript turn.
4. Only then does the page UI/state settle on the newly painted page.

This prevents clearing the current canvas before the new page is ready.

## Render cache

Rendered page surfaces are cached with a key derived from:

- page number;
- rendered CSS width/height;
- device-pixel ratio;
- fit mode;
- zoom.

The cache is cleared when scale-sensitive conditions change, including zoom, fit mode, Reader reset, and stage resize.

## Offline pre-render policy

For `library-offline` books, after page N is painted the Reader pre-renders:

- N + 1
- N - 1
- N + 2
- N - 2

Foreground navigation always cancels background pre-render first.

The current page plus its four nearest neighbors therefore fits the normal five-entry offline cache when the pixel budget allows.

## Online policy

Other Reader modes use the smaller adjacent set:

- N + 1
- N - 1

The existing protected large-book Range/read-ahead logic remains active for online Encephalon books.

## Memory boundaries

- Online render-cache entry ceiling: 3.
- Offline render-cache entry ceiling: 5.
- Aggregate cached raster ceiling: 20,000,000 pixels.
- Individual visible/staged render still obeys the existing 18,000,000-pixel canvas ceiling.

When the pixel budget is reached, the farthest/oldest cached surfaces are released first.

ImageBitmap is used when available; a hidden canvas is the fallback.

## Priority

Foreground page turns always win:

- pending pre-render timers are cancelled;
- an active background PDF.js render is cancelled;
- the requested page is rendered or fetched from cache;
- adjacent pre-render restarts only after the requested page is visible.

## Non-scope

This package does not change:

- OPFS download/storage format;
- 16 MiB offline download chunks;
- Cloudflare warming;
- 5 GiB temporary cache;
- Maintainer System;
- canonical source or authentication rules.

Real-world validation with the Founder's uploaded large/scanned book remains the final UX test.
