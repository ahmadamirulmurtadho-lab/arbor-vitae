# QA — AMI-ACCURACY-010

Date: 2026-08-31
Status: Focused deterministic QA PASS; live provider/browser not tested

## New harness

`tests/AMI_ACCURACY_010_harness.mjs`: **15/15 PASS**

Covers:
- extraction of BP clinical numeric values;
- wrong 160/100 answer rejected against synthetic MedlinePlus 140/90 evidence;
- supported 140/90 answer accepted;
- Grade-vs-Stage mismatch fails closed;
- non-hypertension HbA1c cutoff also evidence-bound;
- actual current-turn Search can satisfy the verification boundary;
- unsupported numeric source citation suppressed;
- supported numeric source citation retained;
- structured MedlinePlus link suppressed/retained by numeric support;
- longer MedlinePlus evidence exposure;
- system prompt numeric-grounding and guideline-disambiguation contract;
- final response wiring/provenance;
- build identity.

## Protected regression

- `AMI_MEDICAL_PROVENANCE_001_harness.mjs`: **59/59 PASS**.
- `AMI_MEDICAL_RUNTIME_003_harness.mjs`: **13/13 PASS**.
- `WELLNESS_NUTRITION_001_AMI_PUBMED_TYPO_001_harness.mjs`: **17/17 PASS**.
- `AMI_NEXT_001_harness.mjs`: **26/26 PASS**.
- `REFERRAL_PAYWALL_BYPASS_009_harness.mjs`: **31/31 PASS**.
- `CORRECTIVE_006_STAGE2_harness.mjs`: **12/12 PASS**.

## Static

- Active `public/` + `worker/` JS/MJS syntax: **128/128 PASS**.
- Relative production imports: **47/47 resolved**.

## Historical failures

- `AMI_MEDLINEPLUS_001B_harness.mjs`: 26/27; only its old Generic-citation wording assertion fails. Exact same failure reproduced on parent 009 → **PRE-EXISTING / NO DELTA**.
- `AMI_OWNER_LIBRARY_RUNTIME_001B_WORKER_harness.mjs`: historical citation-layout failures reproduced on parent 009 → **PRE-EXISTING / NO DELTA**.

## Not tested

- Live MedlinePlus retrieval for the reported hypertension query.
- Live Gemini/Mistral output.
- Browser/UI response rendering.
- npm clean install / Wrangler dry-run / Cloudflare deploy.
