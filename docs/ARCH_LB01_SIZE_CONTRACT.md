# ARCH-LB01 — Encephalon Large Book Size Contract

Date: 2026-10-02  
Baseline: `dbf4d34a73927c0d25f142a4df269275477fe7ec`  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Purpose

Separate three different size concerns before enabling large-book reading:

- Founder-approved Encephalon book ceiling: **1 GiB**.
- Current protected source runtime gate: **100 MiB** until large-book Reader hardening is complete.
- Encephalon full-buffer fallback safety ceiling: **100 MiB**.

This work package deliberately does **not** activate 1 GiB source acceptance yet. It prevents a future global replacement of every 100 MB guard with 1 GiB.

## Files changed

- `worker/learning-library-source.js`
  - Adds explicit 1 GiB product ceiling.
  - Keeps the active source validation/proxy gate at 100 MiB for this stage.
  - Preserves the legacy export as an alias to the active runtime gate.
- `public/assets/app.js`
  - Replaces duplicated Encephalon full-buffer fallback literals with a named 100 MiB safety constant.
  - Does not change the general Google Drive Reader or local-file Reader limit.
- `tests/ENCEPHALON_LIBRARY_2B_harness.mjs`
  - Locks the distinction between 1 GiB product ceiling and 100 MiB active runtime gate.
- `tests/ENCEPHALON_READER_contract.mjs`
  - Locks the full-buffer fallback at 100 MiB and prevents accidental 1 GiB buffering.

## Expected behavior

No user-visible behavior change is intended in ARCH-LB01. Existing Encephalon books continue to use the existing protected Range path and the existing 100 MiB runtime gate.

## Database / auth / security

No database migration.  
No RLS change.  
No auth/payment/hosting change.  
No secret or service-role change.  
No new runtime dependency.

## Validation gates

- JavaScript syntax checks.
- `ENCEPHALON_LIBRARY_2B_harness.mjs`.
- `ENCEPHALON_READER_contract.mjs`.
- Existing Arbor Vitae CI/CD regression suite.
- Wrangler production dry-run.

## Rollback

Revert the ARCH-LB01 merge commit. Because this work package changes only constants, comments, and regression contracts, rollback requires no database or storage migration.

## Next work package

ARCH-LB02: harden the canonical Reader so a large Encephalon book can never fall back to an unbounded full-file browser buffer.
