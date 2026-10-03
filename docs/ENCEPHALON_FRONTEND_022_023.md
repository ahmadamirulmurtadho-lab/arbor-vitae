# Encephalon contribution and first-page covers

Date: 2026-10-03. Candidate / NOT DEPLOYED.

Canonical catalog: `arbor-library-catalog.js`; application integration: `app.js`;
independent rendering job: `arbor-library-auto-cover.js`. The existing Reader
bridge gains no catalog mutation function. The job receives the authenticated
internal content callback directly from the application and imports the same
local PDF.js 5.6.205 assets used by the canonical Reader.

Catalog displays server-derived `can_edit`, `can_delete`, `can_change_source`.
Contributors add Drive books through POST `/api/learning/library/books` and use
existing taxonomy labels only. Administrator retains direct multipart PDF upload
and free-text labels. Editing source accepts a new Drive URL supplied by the user;
the previous locator is never retrieved or prefilled. These UI permissions are
presentation only: Worker/SQL enforce every mutation separately.

The cover job checks `cover-job` eligibility, renders page 1 only at width 600,
preserves aspect ratio, and encodes WebP quality .78. It uploads a compare-and-swap
metadata envelope containing expected update/version and opaque source revision.
The job opens no Reader UI and uses no OCR. Range chunks are 64 KiB with streaming
and automatic fetching disabled; PDF.js may still need PDF structure ranges.
Concurrency is one. It runs on idle after a one-second delay and pauses while
the document is hidden. Each source/catalog revision has at most three attempts,
5/10/20-second exponential delays; resumable session storage contains actor,
book IDs, revision timestamps and counters only, no locators or PDF data.
Backfill resumes on subsequent catalog loads in the same browser session;
it is a browser job and does not continue after that browser is closed.
Administrator catalogs backfill legacy eligible books; owners only their own.
Successful current/manual covers are excluded server-side. Explicitly removing
a cover clears it, allowing a first-page cover later; source changes preserve
manual covers and make stale AUTO covers eligible.

Resources: page cleanup, document destruction, zeroed canvas after completion,
45-second render deadline and 6000-pixel height ceiling (at most 14.4 MB raw RGBA
canvas; PDF.js memory is additional and document-dependent). Render failures
are isolated from book creation and retried later; generic placeholder remains.
Source changes reset bounded attempts through changed update revision.

Measured synthetic local PDF: width 600 × height 900, WebP 1,552 bytes, 195–1,059 ms
first render across three local runs; 19 browser assertions PASS, including three
attempt retry cap, recovery after source revision change, and rejection
of an extreme page aspect before canvas allocation. This minimal colored/text PDF
does not establish typical size/time for scanned medical books or real Drive/R2.
Production source size and memory benchmarks remain unverified.

Rollback: revert candidate frontend and matching backend migration/function
changes together; source/cover records created by candidate should be retained.
No deployment is authorized by implementation acceptance.
