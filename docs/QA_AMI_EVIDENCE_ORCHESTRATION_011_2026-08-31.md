# QA — AMI-EVIDENCE-ORCHESTRATION-011

Date: 2026-08-31
Candidate status: focused deterministic QA PASS / not deployed

## New orchestration harness

`tests/AMI_EVIDENCE_ORCHESTRATION_011_harness.mjs`: **23/23 PASS**

Validated:
- stable canonical evidence -> no external API selection;
- no local evidence -> MedlinePlus gap fill;
- numeric/classification gap -> external verification path;
- canonical mechanism answer -> PubMed offered, not called;
- explicit research -> PubMed;
- supported calculator opportunity -> OpenMedCalc offered;
- explicit calculation -> OpenMedCalc required;
- drug identity wording -> RxNorm adaptive route;
- openFDA remains explicit/high-threshold;
- current guideline gap -> current Search;
- local guideline evidence without freshness request -> no unnecessary current Search;
- casual chat -> no enrichment;
- accepted PubMed offer -> prior topic routes to PubMed;
- medical router accepts only safe orchestrator tool overrides;
- MedlinePlus is orchestration-gated;
- optional offers are suppressed if an external enrichment already ran;
- orchestration provenance is present;
- current work-package/build identity is present.

## Protected regression

- AMI Medical API Resilience: **17/17 PASS**
- AMI Medical Runtime 003: **13/13 PASS**
- AMI NCBI: **22/22 PASS**
- AMI OpenMedCalc: **26/26 PASS**
- AMI RxNav: **25/25 PASS**
- AMI openFDA: **29/29 PASS**
- AMI SATUSEHAT disabled skeleton: **12/12 PASS**
- AMI Medical Provenance: **59/59 PASS**
- Referral Paywall 009: **31/31 PASS**
- Corrective 006: **12/12 PASS**

## Historical contract classification

`AMI_ACCURACY_010_harness.mjs`: 14 behavioral checks PASS; exact build-ID assertion for Corrective 010 is superseded by build 011.

`AMI_MEDLINEPLUS_001B_harness.mjs`:
- Parent 010: **26/27**, Generic citation-copy assertion fails.
- Candidate 011: **24/27**.
- `CITE-003` is **PRE-EXISTING / NO DELTA**.
- `ROUTE-001` old reason `authoritative_external_enrichment` is **SUPERSEDED** by the canonical-gap orchestration policy.
- `WIRE-001` exact old function-call signature is **SUPERSEDED** by the new orchestration-plan parameter.

No stale test was edited to manufacture PASS.

## Static integrity

- Production JS/MJS syntax: **129/129 PASS**
- Static ESM relative imports: **48/48 resolved**
- DOM IDs: **898 / 0 duplicate**
- Local HTML refs: **176/176 valid**

## Not tested

- Live external API calls under the new policy.
- Real browser/tool-offer acceptance.
- Real Gemini/Mistral response after orchestration changes.
- npm clean install / Wrangler dry-run / deployment.
