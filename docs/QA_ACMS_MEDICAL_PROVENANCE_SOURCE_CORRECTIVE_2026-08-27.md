# QA — ACMS Medical Tool Provenance & Source Corrective

Date: 2026-08-27  
Lifecycle: **CANDIDATE — NOT DEPLOYED**

## Baseline verified

Exact Founder-approved parent:

`HCMS_REFERRAL_001A_R1_001B_ACMS_REWARD_CONFIRMED_PAYMENT_CANDIDATE_2026-08-27.zip`

SHA-256 calculated before extraction and coding:

`2e0aef5328aefa7d6ef7f39be271b24b6a849d41e0bff65120ae704ee6da0ede`

The hash matched the required value. A fresh unique working directory was extracted from that ZIP; no prior working folder was reused. A second fresh extraction of the same ZIP was retained for no-delta comparison.

## Root cause

The former medical path did not make the upstream record the sole owner of article identity. Free-form model synthesis and conversation history could coexist with loosely normalized external evidence, allowing an article title/content narrative to be associated with a different PMID. Metadata availability was also not a strong enough boundary for source-specific methods, results, mechanism, pathophysiology, conclusion, recommendation, or statistical claims. The renderer had no unified deterministic official-link contract across tools.

The incident identifier `35147913` therefore could be presented as an ADE/dengue review even though exact PubMed metadata identifies `Maribavir: First Approval.`. This is classified as **CRITICAL — FALSE MEDICAL PROVENANCE / SOURCE HALLUCINATION**.

## Architecture decision

An incremental normalized source contract was added around the existing medical modules. Tool adapters own canonical records, identifiers, metadata, finite numeric results, and source URLs. The medical router owns deterministic intent, current-request exact lookup, evidence priority, content availability, and model-output guards. The provider may synthesize only around the structured truth; it cannot become the canonical owner.

For PubMed, one record remains atomic across PMID, title, authors, journal, publication date/year, DOI, PMC ID, and canonical URL. Explicit PMID intent performs a direct exact ESummary lookup. EFetch abstract content is associated by that same PMID. Metadata-only state never authorizes a source-specific content claim.

## Official endpoints and link policy

### NCBI/PubMed

- Used: `https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi`, `esummary.fcgi`, and `efetch.fcgi`.
- Response/version: ESearch and ESummary JSON; ESummary requests `version=2.0`; EFetch PubMed XML.
- Authentication: API key optional; tool/email optional and used when configured.
- Rate assumption: 3 requests/second without an API key, 10 requests/second with one.
- Source link: exact `https://pubmed.ncbi.nlm.nih.gov/<positive-PMID>/` only.

### OpenMedCalc

- Used: unversioned HTTPS POST `/meld`, `/meld-na`, and `/wells-dvt` on `api.openmedcalc.org`.
- Authentication: none configured.
- Source link: audited generic official documentation `https://api.openmedcalc.org/docs`; no calculator-specific URL is invented.

### RxNorm/RxNav

- Used: unversioned HTTPS RxNorm REST search plus `/REST/rxcui/<RxCUI>/properties.json`.
- Authentication: none configured.
- Source link: exact same-RxCUI properties endpoint; malformed/ambiguous RxCUI has no trusted link.

### openFDA

- Used: unversioned HTTPS JSON `/drug/label.json`, `/drug/event.json`, and `/device/510k.json`.
- Authentication: optional API key.
- Rate assumption: without a key, 240 requests/minute/IP and 1,000 requests/day/IP; with a key, 240 requests/minute/key and 120,000 requests/day/key.
- Source link: exact dataset and exact verified record-identifier query. If the upstream record lacks a valid identifier, the request fails closed instead of inventing one.

### SATUSEHAT

- State: `WAITING_FOR_OFFICIAL_CREDENTIAL`.
- No endpoint/token request was issued. No activation or fake credential was added.

All clickable URLs must be HTTPS and match the tool-specific official host/path plus the same canonical identifier. Credentials, arbitrary ports, fragments, `javascript:`, `data:`, malicious lookalikes, source/identifier mismatches, and model substitutions are rejected. The client creates anchor elements through DOM APIs, keeps message content in `textContent`, and sets `target="_blank"` with `rel="noopener noreferrer"`.

## Files changed

Exactly these candidate files differ from the extracted parent:

1. `CURRENT_RELEASE.md`
2. `docs/ACMS_STATE.md`
3. `docs/QA_ACMS_MEDICAL_PROVENANCE_SOURCE_CORRECTIVE_2026-08-27.md` (new)
4. `public/assets/companion-ami-chat.js`
5. `public/assets/companion-chat-provider-gemini.js`
6. `public/index.html`
7. `tests/AMI_LIB_RUNTIME_001C_harness.mjs`
8. `tests/AMI_MEDICAL_PROVENANCE_001_harness.mjs` (new)
9. `tests/AMI_MEDLINEPLUS_001B_harness.mjs`
10. `tests/AMI_OPENFDA_001_harness.mjs`
11. `tests/PRIV_AI_001_harness.mjs`
12. `worker/ami-medical-source.js` (new)
13. `worker/ami-medical-tool-router.js`
14. `worker/ami-ncbi.js`
15. `worker/ami-openfda.js`
16. `worker/ami-openmedcalc.js`
17. `worker/ami-rxnav.js`
18. `worker/index.js`

The three existing harness changes only recognize the new required client cache marker; the openFDA fixture change uses valid upstream-shaped identifiers. Assertions were not relaxed to conceal failures.

## Deterministic corrective results

- Exact incident scientific-query extraction: **PASS** — `antibody-dependent enhancement dengue`.
- Exact PMID forms and direct lookup: **PASS**.
- Exact PMID `35147913` fixture identity: **PASS** — `Maribavir: First Approval`.
- PMID/title/year/URL atomic consistency and LLM substitution guard: **PASS**.
- Abstract-unavailable source-specific claim refusal: **PASS**.
- Abstract-available bounded source-specific synthesis: **PASS**.
- Timeout, 429, zero results, malformed/inconsistent metadata and provider failure: **PASS, fail closed**.
- Valid/malformed PubMed and RxCUI links: **PASS**.
- openFDA/OpenMedCalc identifier/result/reference consistency: **PASS**.
- HTTPS/official-domain enforcement, malicious URL rejection, clickable rendering, sanitizer continuity, and XSS regression: **PASS**.

## Test counts

### Medical, provider, observability, privacy, and storage gate

**19/19 harness processes PASS; 629/629 assertions PASS.**

- `AMI_NCBI_001`: 22/22.
- `AMI_OPENMEDCALC_001`: 26/26.
- `AMI_RXNAV_001`: 25/25.
- `AMI_OPENFDA_001`: 29/29.
- `AMI_SATUSEHAT_001`: 12/12 disabled-contract checks.
- `AMI_MEDLINEPLUS_001A`: 22/22.
- `AMI_MEDLINEPLUS_001B`: 27/27.
- `AMI_LIB_RUNTIME_001C`: 26/26.
- `AI_PROVIDER_ROUTER_001D`: 82/82.
- `AI_PROVIDER_OBSERVABILITY_001E`: 76/76.
- `AMI_OWNER_LIBRARY_RUNTIME_001B`: 51/51.
- `AMI_OWNER_LIBRARY_RUNTIME_001B_WORKER`: 8/8.
- `PRIV_AI_001`: 72/72.
- `COMP_GUARD_001`: 42/42.
- `OBS_UX_001_aggregate_logic`: 12/12.
- `OBS_UX_001`: 25/25.
- `STORAGE_003A_R1_bridge`: 6/6.
- `STORAGE_003A_R1_frontend_runtime`: 7/7.
- `AMI_MEDICAL_PROVENANCE_001`: 59/59.

### Hard-isolation gate

- `REFERRAL_001A`: 30/30 PASS.
- `REFERRAL_001B`: 40/40 PASS.
- `PAY_RETENTION_001D`: 47/47 PASS.
- `PAY_RETENTION_001D_logic`: 10/10 PASS.

### Static gate

- JavaScript/MJS syntax: 217/217 PASS.
- Static import scan: 217 files, 0 missing imports.
- HTML files: 1; DOM IDs: 823; duplicates: 0.
- Local HTML/static references: 175; missing: 0.
- Public medical secret-name findings: 0.
- Database files: 4 candidate / 4 parent, no changed path.
- Owner Library files: 5,333 candidate / 5,333 parent, no changed path.

## Live network tests

All probes used bounded synthetic/general input and no private user data.

- NCBI: **LIVE PASS** — direct exact ESummary for PMID `35147913` returned title `Maribavir: First Approval.`, publication year `2022`, and the exact canonical PubMed URL.
- OpenMedCalc: **LIVE PASS** — supported MELD call with synthetic inputs returned finite canonical result `6`; official docs URL verified.
- RxNorm: **LIVE PASS** — `metformin` normalized to canonical name `metformin`, RxCUI `6809`, with the exact properties source URL.
- openFDA: **LIVE PASS** — bounded metformin drug-label query returned record identifier `8c26dc1a-fba3-4266-bfaf-624b0941ef8b` with the same-identifier source URL.
- SATUSEHAT: **NOT TESTED** — deliberately disabled; zero token/resource requests.

## Security and privacy

No secret exposure was found and no secret-handling surface was added. External medical requests receive only minimum tool-specific scientific/calculator fields; account, identity, financial, referral, reward, payment, Health Profile, Personal Key, and PIN data are excluded. Redirect following was disabled for the corrected external calls. General telemetry remains metadata-oriented and does not add raw medical query bodies.

No database migration, RLS change, Auth change, payment/referral mutation, or deployment was necessary.

## Pre-existing / no delta

The following historical harnesses fail in both the candidate and a fresh extraction of the exact parent with the same assertions/environment condition. They are **PRE-EXISTING / NO DELTA** and were not edited to produce a pass:

- `PAY_PROOF_001B`: 26/28.
- `SUBSCRIPTION_001C`: 47/48.
- `SUBSCRIPTION_001C_runtime`: unavailable dependency `@neondatabase/serverless` in this environment.
- `ACCESS_SUB_001A`: stale static assertion.
- `AUTH_CORR_01`: stale static assertion.
- `AUTH_PREF_001_ACCESS_AUTO_001`: 21/22, stale build-marker assertion.
- `COMP_UX_006_AUTH_CLEANUP_002`: stale referral-aware successor assertion.

## Rollback

Discard this candidate and restore the exact parent ZIP with SHA-256:

`2e0aef5328aefa7d6ef7f39be271b24b6a849d41e0bff65120ae704ee6da0ede`

No migration rollback, RLS rollback, or data repair is required.

## Limitations

- Live tests cover one bounded representative request per enabled tool, not production concurrency, quota exhaustion, or every calculator/dataset.
- Live browser end-to-end provider synthesis and production observability were not exercised.
- NCBI abstract/full-text availability remains upstream-dependent; source-specific synthesis is intentionally withheld when exact content is unavailable.
- SATUSEHAT remains waiting/disabled until separate Founder authorization and official credentials/scope exist.

## Deployment status

**NOT DEPLOYED**
