# ARCH-LB02 — Encephalon Large-Book Reader Safety

Date: 2026-10-02  
Baseline: `7fe20a54eead6ec55744bc6156291d13069b40fb`  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Purpose

Harden the canonical Arbor Document Reader so a future Encephalon book larger than the full-buffer safety ceiling can never fall back to a complete in-memory browser download.

The Reader remains Range-first. Full-file recovery is now allowed only after a protected size probe confirms that the source is known and no larger than 100 MiB.

## Files changed

- `public/assets/app.js`
  - Adds a protected `bytes=0-0` size probe.
  - Exposes only `totalBytes` and `fullBufferAllowed` to the Reader; no Drive locator is exposed.
  - Replaces unbounded `response.arrayBuffer()` recovery with bounded streamed reading.
  - Rejects declared or streamed payloads that cross the 100 MiB full-buffer ceiling.
  - Keeps the general Google Drive Reader and local-file limits unchanged.
- `public/assets/arbor-document-reader.js`
  - Preserves protected PDF.js Range loading as the primary path.
  - Checks the protected recovery policy before attempting a full-file fallback.
  - Blocks full-file recovery for large or unknown-size books.
  - Adds a user-facing memory-safety recovery message.
- `tests/ENCEPHALON_READER_OPEN_runtime.mjs`
  - Covers successful Range load, small bounded fallback, module retry, large-book rejection, unknown-size rejection, and source failure.
- `tests/ENCEPHALON_READER_contract.mjs`
  - Locks the size-probe and no-`arrayBuffer()` large-book safety contract.
- `tests/ENCEPHALON_LARGE_BOOK_BUFFER_runtime.mjs`
  - Verifies both declared-length and streamed overflow rejection.
- `.github/workflows/arbor-vitae-ci-cd.yml`
  - Adds the large-book buffer runtime gate.

## Expected behavior

Existing Encephalon books should continue to open through the canonical Range path.

If Range loading fails:

- Known source <=100 MiB: bounded protected full-file recovery remains available.
- Source >100 MiB: full-file recovery is refused.
- Unknown source size: full-file recovery is refused.
- No large source is allowed to enter an unbounded browser `ArrayBuffer` path.

ARCH-LB02 does **not** yet raise the backend/source gate from 100 MiB to 1 GiB. That activation belongs to ARCH-LB03 after this Reader safety gate is production-verified.

## Security and privacy

No raw Drive URL or stored locator is returned to the user.  
Authorization remains required before the size probe and content fetch.  
No database migration.  
No RLS/auth/payment/hosting change.  
No new runtime dependency.

## Validation

Required gates:

- JavaScript syntax.
- Existing Encephalon Reader contracts.
- Updated protected Reader runtime.
- New bounded-buffer runtime.
- Existing broader Arbor Vitae regressions.
- Browser regression.
- Wrangler production dry-run.
- Production smoke test after merge.

## Rollback

Revert the ARCH-LB02 merge commit. No data migration or storage cleanup is required.

## Next work package

ARCH-LB03 may activate the Encephalon protected source validation/proxy ceiling from 100 MiB to the Founder-approved 1 GiB, while preserving the 100 MiB full-buffer memory safety ceiling.
