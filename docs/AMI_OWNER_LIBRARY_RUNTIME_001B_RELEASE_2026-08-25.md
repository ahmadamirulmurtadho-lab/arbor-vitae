# AMI_OWNER_LIBRARY_RUNTIME_001B — JSON_008–010 Expansion + Transparent Locator Citation

Date: 2026-08-25

## Status
CANDIDATE — local static/targeted runtime QA PASS; live browser/Worker deployment QA not run.

## Parent Baseline
- `COMP-UX-004 — Companion Readability, Theme Modes & Full Chat Simplification`
- SHA-256: `15dbbf450366801e4d60d6c7d9860d027e0a3d41b704cc459f18c073258b6aeb`
- Founder ACC: COMP-UX-004 accepted as baseline; Founder explicitly requested JSON_008, JSON_009_ADAM1, and JSON_010_ADAM2 be wired into Dokter Ami.

## Objective
Expand the existing Founder Owner Library runtime from JSON_001–007 to JSON_001–010 while preserving prior corpus shards and enforcing transparent, non-fabricated source locators.

## New Canonical Inputs
- JSON_008 ZIP SHA-256 `b626b1ac9a94b59356a75fc2d0028fc578a072f295f9a75a81f0e2992761732c`
- JSON_009_ADAM1 ZIP SHA-256 `d004107a99648d2e134fc15ef3543cfcf3e161fc4691dcaff0131090bcb05b43`
- JSON_010_ADAM2 ZIP SHA-256 `9b533feb17b0a5641fca6e31e97a8e465e4dcb24bb7c972adb0a868053dc55d7`
All three hashes were independently recomputed and matched their supplied `.sha256` files.

## Runtime Result
- Owner Library sources: **373**
- Runtime units: **60,785**
- Text characters: **109,059,482**
- Visual/blank-text units guarded from textual claims: **6,411**
- Text shards: **5,247**
- Term buckets: **64**
- Added sources after cross-library exact-byte dedup: **237**
- Cross-library exact-byte duplicates skipped: **6**

Breakdown of newly added runtime sources:
- JSON_008: 4 sources / 5,280 units
- JSON_009_ADAM1: 110 sources / 21,575 units
- JSON_010_ADAM2: 123 sources / 16,369 units

## Citation / Locator Contract
1. If an original/printed page has been verified in the canonical JSON, public citation shows it first, e.g. `hlm. 5 (PDF p.18)`.
2. If printed pagination is not verified, Dokter Ami must state the technical locator explicitly, e.g. `PDF p.25 (nomor halaman cetak tidak terverifikasi)`.
3. PPT/PPTX use `slide N`.
4. DOC/DOCX use paragraph/table locators.
5. XLSX uses worksheet locators.
6. No PDF index is silently promoted to an original book page.
7. Visual-only/blank-text units cannot generate textual claims.
8. Date-sensitive and historical legal material remains marked for current verification.

## Preservation
- Existing JSON_001–007 runtime shard files: **1,526/1,526 byte-identical PASS**.
- Existing raw Owner Library corpus was not rewritten.
- Only derived retrieval indexes (`terms/*.json`, manifest, integrity) were recalculated to include the expanded corpus.
- No database, Auth, RLS, payment/subscription, Treasury, Companion appearance, or provider-policy mutation.

## Runtime Changes
- `companion-ami-knowledge.js` supports non-PDF locators and printed-page-first transparent citation.
- `worker/index.js` preserves `locator_type`, `locator_key`, and `locator_label`; bibliography/source decoration no longer labels slides/paragraphs as PDF pages.
- Worker source registry cap increased from 220 to 450 so the expanded 398-source combined catalog (25 curated + 373 Owner Library) remains representable.
- Owner Library cache marker advanced to runtime 001B.

## Rollback
Restore exact COMP-UX-004 baseline SHA above. This update performs no database migration and no destructive storage mutation.
