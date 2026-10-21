# Synthetic JPX scan

`jpx-scan-060.jp2` is generated test data, not a book or user document. It contains a 480 × 720 RGB pattern encoded losslessly as JPEG 2000 with Pillow/OpenJPEG. Pixel `(x, y)` is `((x//16*23)%256, (y//24*19)%256, ((x+y)//20*13)%256)`.

`PDF_CACHE_RECOVERY_056_browser.mjs` embeds it in a PDF image XObject with the `JPXDecode` filter. The test requires actual nonuniform canvas pixels, observes the matching WASM request and verifies the pinned JavaScript fallback during a WASM outage. Pillow is not needed to run the test.

The separately authorized 112,534,567-byte book used for performance measurement is excluded from Git. Supply its local path through `ARBOR_LARGE_PDF_PATH`; do not publish the PDF or its private source URL.
