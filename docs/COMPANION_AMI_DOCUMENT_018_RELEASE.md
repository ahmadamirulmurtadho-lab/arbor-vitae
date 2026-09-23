# COMPANION / AMI / DOCUMENT 018 — Release Candidate

Date: 2026-09-23  
Branch: `feature/companion-ami-document-018`  
Parent: `2eeff6188ffec2a073221bfb6e33df8371113168`  
Status: **MERGED TO MAIN — PRODUCTION DEPLOYED — PRODUCTION SMOKE PASS. Representative medical-book OCR and real Google Drive content validation remain follow-up quality checks, not blockers for the shipped 018 reader shell.**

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
- PDF.js/Tesseract are version-pinned remote lazy runtimes in this candidate. Synthetic browser runtime is verified; production promotion still requires dependency/network/license review and representative real-document validation.
- Synthetic scan OCR passed, but OCR quality still requires a Founder-approved representative scanned medical-book page. Synthetic fixtures do not prove textbook OCR quality.
- Direct Learning Companion intentionally avoids Finance hydration. Finance-specific Companion actions should be entered from Arbor Vitae Finance, not assumed available from the Learning portal.
- Arbitrary HTTPS pages are not allowed to become iframe fallbacks; embedded preview is sandboxed. Local PDF download preserves a sanitized filename.

## QA evidence

Final code head before this documentation-only update: `68f2d5da423614eb7b60e4dbb9f9f4e44515c15b`.

GitHub Actions **Arbor Vitae CI/CD run 35850219270**:
- JavaScript syntax checks: PASS
- Secret-file guard: PASS
- Oversized tracked-file guard: PASS
- Core regression gate: PASS
- COMPANION_AMI_DOCUMENT_018: **17/17 PASS**
- AMI Accuracy 010: **15 PASS / 0 FAIL**
- AMI Evidence Orchestration 011: **23/23 PASS**
- AMI Medical Provenance 001: **59/59 PASS**
- Learning browser regression: **194 checks PASS** across the existing six-width suite
- Wrangler 4.126.0 production dry-run: PASS; upload estimate 1085.35 KiB / gzip 233.34 KiB

GitHub Actions **Document Reader 018 Benchmark run 35850219283**:
- synthetic text PDF open: **253 ms**
- native text extraction: **75 ms**
- synthetic scan PDF open: **167 ms**
- OCR: **1212 ms**
- OCR recovered NEPHROTIC SYNDROME / PROTEINURIA / EDEMA / HYPOALBUMINEMIA
- external lazy-runtime requests observed: 7
- result: PASS

The synthetic benchmark is a pipeline/runtime check, **not** evidence that OCR quality is sufficient for representative medical textbooks.

## Remaining promotion gate

1. Test one Founder-approved representative scanned medical-book page and record OCR quality/failure modes.
2. Verify a real Founder-approved Google Drive PDF preview/download source.
3. Review the production dependency/network policy for the pinned lazy PDF.js/Tesseract runtimes.
4. Keep Docling, Qwen3-Embedding, pgvector and WebLLM deferred unless a later benchmark demonstrates a concrete need.
5. No merge/deploy until explicit Founder approval.

## Rollback

Revert the 018 commits or reset the feature branch to parent `2eeff6188ffec2a073221bfb6e33df8371113168`. No database rollback is required.

## Dependency decision

See [`COMPANION_AMI_DOCUMENT_018_DEPENDENCY_DECISION.md`](COMPANION_AMI_DOCUMENT_018_DEPENDENCY_DECISION.md).


## Production promotion evidence

- PR #13 merged to `main`: merge commit `67ad807cefaf8b0dc730fa0fb8465b2cf584fd2c`.
- Initial production deploy in CI/CD run `35853959643`: Worker deploy succeeded and produced Cloudflare Version ID `bae4a69a-47d7-4628-8563-c79ea866d585`; the post-deploy smoke step failed because the workflow still asserted the obsolete Learning 017 stylesheet marker.
- HOTFIX 018A / PR #14 changed only the smoke-test assertions. No application runtime, database, RLS, auth, payment/referral or user-data behavior changed.
- PR #14 merged to `main`: merge commit `54f3a178fcaf77f8f6fec2a7b2cdc1d975844f8b`.
- Final production CI/CD run `35855046963`: QA Gate PASS, Worker deployment PASS, Production smoke test PASS.
- Cloudflare runtime version created by the final verified deployment: `84a0c9b0-6098-4dfb-af4e-d4de7b21ea13`.
- Production smoke verified current Learning 018 HTML markers, current Learning stylesheet, direct Companion marker, PDF Reader stylesheet/JavaScript, PDF.js version marker, and JavaScript syntax.

The earlier run-50 failure was a **stale smoke-test expectation**, not a failed Worker deployment. The workflow was corrected before declaring production promotion complete.
