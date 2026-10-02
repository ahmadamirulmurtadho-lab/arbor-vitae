# ARCH-LB04 — Encephalon Large-Book Streaming Recovery

Date: 2026-10-02  
Baseline: `ae049be5573743139d7db191852abd20314b559d`  
Workstream: Encephalon / Arbor Vitae Learning — Large Book 1 GiB

## Purpose

Improve recovery when protected PDF.js Range loading is slow or fails, without ever re-introducing an unsafe large full-file browser download.

ARCH-LB03 already permits Encephalon sources up to 1 GiB. ARCH-LB04 adds bounded retry and clearer failure handling around the canonical Reader.

## Files changed

- `public/assets/arbor-document-reader.js`
  - Retries the PDF.js module load once through the existing same-origin retry path.
  - Retries protected Range loading once after a short bounded delay.
  - Classifies non-retryable authorization/source/validation failures so they are not retried unnecessarily.
  - Uses the existing protected size probe only after streaming retry is exhausted.
  - Preserves full-file recovery only for known sources within the existing 100 MiB memory-safety ceiling.
  - Produces explicit final messages for module retry exhaustion, Range timeout, and large-book streaming recovery exhaustion.
  - Keeps `rangeChunkSize:65536`.
  - Bumps Reader runtime revision from `028c` to `028d`.
- `public/index.html`
  - Updates only the Reader cache-busting query to `document-reader-028d`; PDF.js runtime revision remains `library=003`.
- `tests/ENCEPHALON_READER_OPEN_runtime.mjs`
  - Verifies first-attempt Range success.
  - Verifies one transient Range failure recovers on the second attempt.
  - Verifies two Range failures on a small book still use bounded full-file recovery.
  - Verifies large and unknown-size books never enter full-file recovery.
  - Verifies a first PDF.js module timeout recovers through the retry module.
  - Verifies repeated module failure does not trigger a pointless full-file fetch.
  - Verifies 403/non-retryable failures are not retried.
- `tests/ENCEPHALON_READER_contract.mjs`
  - Locks the two-attempt policy, module retry, safe large-book recovery code, and Reader cache revision.

## Recovery contract

1. Load PDF.js from the canonical same-origin runtime.
2. If the first PDF.js load times out, retry the runtime once.
3. Attempt protected PDF.js Range loading.
4. On a transient Range failure, destroy the failed task, wait briefly, and retry Range once.
5. If both Range attempts fail:
   - Known source <=100 MiB: bounded protected full-file recovery may run.
   - Source >100 MiB or unknown size: full-file recovery is refused.
6. Authorization, invalid-content, missing-source, source-too-large, and similar deterministic failures are not repeatedly retried.

## Safety

- 1 GiB remains the Encephalon source/catalog/proxy ceiling.
- 100 MiB remains the browser full-buffer recovery ceiling.
- No large source is converted into a 1 GiB `ArrayBuffer`.
- No raw Drive locator is exposed.
- No database migration.
- No RLS/auth/payment/hosting/secret/service-role change.
- No new runtime dependency.

## Validation

Required gates:

- JavaScript syntax checks.
- Updated Encephalon Reader contract.
- Updated Encephalon Reader runtime scenarios.
- ARCH-LB02 bounded-buffer regression.
- ARCH-LB03 1 GiB source/proxy regression.
- Existing Learning browser regression.
- Document Reader benchmark.
- Wrangler production dry-run.
- Production deploy and smoke test after merge.

## Deployment smoke correction

The first post-merge deployment successfully uploaded Reader 028d, but the production smoke script still asserted the historical Reader 028c JavaScript cache token. That caused the smoke job to fail after deployment even though the Worker deployment itself succeeded. The smoke assertions were updated to 028d; the Reader CSS token remains 028c because its stylesheet did not change.

## Rollback

Revert the ARCH-LB04 merge commit and the associated smoke-check alignment commit. No database migration, R2 migration, or stored metadata rewrite is required.

## Next work package

ARCH-LB05: benchmark representative real large documents (target classes: ~100 MiB, 300–500 MiB, ~700 MiB, and near 1 GiB where suitable fixtures are available) and collect time-to-first-page, Range request behavior, browser memory, page-jump latency, and failure evidence before introducing the ephemeral buffer.
