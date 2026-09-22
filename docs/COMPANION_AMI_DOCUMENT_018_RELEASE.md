# COMPANION / AMI / DOCUMENT 018 — Release Candidate

Date: 2026-09-23  
Branch: `feature/companion-ami-document-018`  
Parent: `2eeff6188ffec2a073221bfb6e33df8371113168`  
Status: **IMPLEMENTED ON FEATURE BRANCH — PR CI / RUNTIME QA / FINAL OCR BENCHMARK PENDING — NOT MERGED — NOT DEPLOYED.**

## Scope

- **Direct Learning Companion.** Learning -> Companion now uses a dedicated portal and opens Fifi directly. It does not call the Finance workspace, unlock Privacy Vault, or hydrate Finance data first.
- **Embedded PDF Reader.** Encephalon can open a reader for local PDFs or HTTPS/Google Drive sources. PDF.js 5.6.205 is pinned and lazy-loaded only when direct rendering is needed. Native text extraction is attempted from the PDF text layer.
- **Local OCR path.** Tesseract.js 6.0.1 is pinned and lazy-loaded only when OCR is requested. OCR runs on the rendered page canvas; the PDF itself is not uploaded to an Arbor Vitae OCR backend.
- **Dokter Ami provenance hardening.** Verified source links receive a second client-side tool-specific canonical check. An invalid link is discarded individually rather than replacing the answer or other valid links.
- **Permanent evaluation.** AMI Accuracy 010, Evidence Orchestration 011, Medical Provenance 001, and the new 018 contract run in CI.

## Explicit non-scope

Docling, Qwen3-Embedding, pgvector, and WebLLM are **not** added to production in 018. There is no database migration, RLS change, auth change, payment/referral change, service-role key, or Google Drive metadata backend.

## Known limitations before production promotion

- Google Drive preview is cross-origin. Browser-local extraction/OCR is available only when a PDF can be rendered directly by PDF.js.
- PDF.js/Tesseract are remote lazy runtimes in this candidate. Production promotion requires CI, browser regression, runtime network verification, and dependency/license review.
- OCR quality still requires a benchmark using representative scanned medical-book pages. Static/synthetic checks do not prove final OCR quality.
- Direct Learning Companion intentionally avoids Finance hydration. Finance-specific Companion actions should be entered from Arbor Vitae Finance, not assumed available from the Learning portal.

## Required QA gate

1. JavaScript syntax for all changed runtime files.
2. 018 deterministic contract.
3. Existing Ami accuracy, orchestration, and medical provenance suites.
4. Six-width Learning browser regression including direct Companion and reader shell.
5. Wrangler production dry-run.
6. Runtime check of one local text PDF, one scanned PDF OCR page, and one Google Drive preview.
7. No merge/deploy until the Founder explicitly approves promotion.

## Rollback

Revert the 018 commits or reset the feature branch to parent `2eeff6188ffec2a073221bfb6e33df8371113168`. No database rollback is required.
