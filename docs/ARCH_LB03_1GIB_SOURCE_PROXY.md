# ARCH-LB03 — Encephalon 1 GiB Source Validation and Protected Proxy

Date: 2026-10-02  
Baseline: `dcf30d1c6f2cb627b03332dd12f1ec6ba244a258`  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Purpose

Activate the Founder-approved Encephalon source ceiling of **1 GiB** after ARCH-LB02 established a separate 100 MiB browser full-buffer safety ceiling.

This stage changes only the Encephalon protected source-validation and proxy limit. It does not change the local PDF Reader limit or the legacy general Google Drive document path.

## Files changed

- `worker/learning-library-source.js`
  - Activates the Encephalon source ceiling at 1 GiB.
  - Uses the same 1 GiB ceiling for source validation and the protected Range proxy.
  - Keeps private Drive locator handling and same-origin protected delivery unchanged.
- `worker/index.js`
  - Updates Encephalon-specific size-limit messages from 100 MB to 1 GiB.
  - Leaves the legacy general Drive document 100 MB message unchanged.
- `public/assets/app.js`
  - Updates only the Encephalon Add Book size-limit message to 1 GiB.
  - Leaves the legacy general Drive Reader 100 MB guard unchanged.
- `tests/ENCEPHALON_LIBRARY_2B_harness.mjs`
  - Locks the active Encephalon source ceiling to 1 GiB.
- `tests/ENCEPHALON_LARGE_BOOK_SOURCE_LIMIT_runtime.mjs`
  - Verifies exact 1 GiB source validation succeeds.
  - Verifies source size greater than 1 GiB is rejected.
  - Verifies protected Range/206 still works at the 1 GiB ceiling.
  - Verifies the protected proxy rejects a source larger than 1 GiB.
  - Verifies browser full-file recovery remains capped at 100 MiB.
- `.github/workflows/arbor-vitae-ci-cd.yml`
  - Adds the ARCH-LB03 runtime regression gate.

## Expected behavior

- Encephalon Google Drive PDF source up to and including **1 GiB** can be registered.
- Protected Range requests can proxy books up to and including **1 GiB**.
- A source larger than **1 GiB** returns `LIBRARY_SOURCE_TOO_LARGE`.
- Browser full-file fallback remains limited to **100 MiB**.
- Local Reader and legacy general Drive Reader limits remain unchanged.

## Security / privacy

Authorization and book visibility checks remain in front of the protected content endpoint.  
The private Drive locator is not exposed to the browser.  
No database migration.  
No RLS/auth/payment/hosting change.  
No secret or service-role change.  
No new dependency.

## Validation

Required gates:

- JavaScript syntax checks.
- Existing Encephalon library and Reader regressions.
- ARCH-LB02 bounded-buffer runtime.
- New ARCH-LB03 1 GiB source-limit runtime.
- Existing Learning browser regressions.
- Document Reader benchmark.
- Wrangler production dry-run.
- Production smoke test after merge.

## Rollback

Revert the ARCH-LB03 merge commit. No database migration or storage cleanup is required. Existing source metadata remains compatible.

## Next work package

ARCH-LB04: improve recovery and error handling for large-book Range failures without re-introducing unsafe full-file buffering.
