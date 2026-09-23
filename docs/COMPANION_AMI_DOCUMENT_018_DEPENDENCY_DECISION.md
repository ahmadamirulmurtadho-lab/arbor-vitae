# COMPANION / AMI / DOCUMENT 018 — Dependency Decision

Date: 2026-09-23  
Decision scope: PDF/document intelligence and retrieval dependencies  
Evidence baseline: code head `68f2d5da423614eb7b60e4dbb9f9f4e44515c15b`, CI run `35850219270`, synthetic runtime benchmark `35850219283`.

## Decision

### PDF.js 5.6.205 — ACCEPTED WITH CONSTRAINTS
Use as the browser PDF renderer/text-layer extractor for 018. It is pinned and lazy-loaded only when the reader needs direct PDF rendering. It is not installed as an eager application package dependency.

Evidence: synthetic text PDF opened in 253 ms and native extraction completed in 75 ms in the isolated browser benchmark.

Constraint: network/runtime dependency review remains required before production promotion.

### Tesseract.js 6.0.1 — ACCEPTED WITH CONSTRAINTS
Use as optional browser-local OCR for rendered pages. It is pinned and lazy-loaded only when OCR is explicitly requested.

Evidence: image-only synthetic PDF produced an empty native text layer as expected, then OCR recovered the fixture terms in 1212 ms.

Constraint: this is not a representative medical-book accuracy benchmark. Real textbook scans remain a promotion gate.

### Docling — DEFERRED
Do not add to production 018. The current reader requirement is already satisfied by browser rendering, native extraction and local OCR. 018 has no benchmark evidence showing that a heavier document-processing stack would improve the user-facing requirement enough to justify operational cost and complexity.

Reconsider only for a defined failure class such as complex layout/table extraction that materially fails the current pipeline.

### Qwen3-Embedding — DEFERRED
Do not add to production 018. Embeddings are a retrieval concern, not required for reading, native PDF extraction or OCR. Ami already has permanent evidence/provenance regression gates.

Reconsider only in a dedicated retrieval benchmark with a measurable corpus, relevance metric and latency/storage budget.

### pgvector — DEFERRED
Do not add to production 018. There is no current vector-store requirement in the reader flow and no migration should be introduced without evidence that semantic retrieval is needed.

Reconsider together with an embedding benchmark, not independently.

### WebLLM — DEFERRED
Do not add to production 018. The document reader does not require an in-browser generative model, and adding model downloads/memory pressure would be disproportionate to the verified requirement.

Reconsider only for a separately approved offline/local-model feature with device compatibility and memory benchmarks.

## Security / privacy notes

- Local PDFs are processed in the browser; 018 does not introduce a PDF upload backend.
- Google Drive remains an origin/preview path, not the application metadata/state backend.
- Arbitrary HTTPS pages do not receive iframe fallback when they cannot be verified as likely PDF sources.
- The preview iframe is sandboxed.
- No service-role key, database migration, RLS weakening, auth change or payment/referral change is part of 018.

## Rollback

Revert 018 code to parent `2eeff6188ffec2a073221bfb6e33df8371113168`. No database rollback is required.
