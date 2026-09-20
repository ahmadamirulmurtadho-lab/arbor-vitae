# AMI_MEDLINEPLUS_001A — QA Record

**Date:** 2026-08-23  
**Parent:** `ACMS_HCMS_LANG_TITLE_BAKU_R2_FIN_EQ_001_R2_AMI_SOURCE_CONTEXT_001_CANDIDATE_2026-08-22.zip`  
**Parent SHA-256:** `88f1d096c2b108ec898ce10a4d12af83a1f283986e773016937ae71859c3b423`  
**Status:** **CANDIDATE — STATIC/DETERMINISTIC PASS; LIVE MEDLINEPLUS/WORKER RUNTIME NOT RUN; NOT DEPLOYED**

## Scope

AMI_MEDLINEPLUS_001A is deliberately adapter-only. It creates a privacy-preserving MedlinePlus health-topic search adapter for later use by Dokter Ami, but does **not** yet merge MedlinePlus evidence into Dokter Ami answers. This preserves the currently approved Ami source/context behavior while making the external authoritative layer testable in isolation.

## Runtime changes

### Added — `worker/ami-medlineplus.js`

Responsibilities:

- accepts only a compact medical concept, not a full user conversation;
- deterministic Indonesian-to-English mapping for a small safe starter vocabulary (for example `demam → fever`);
- rejects likely email, URL, UUID, phone-like identifier, auth-token-like content, unsafe characters, and overlong prompts before any external request;
- calls only the official `https://wsearch.nlm.nih.gov/ws/query` endpoint;
- requests `db=healthTopics`, `rettype=brief`, bounded `retmax`, and `tool=HCMSDokterAmi`;
- normalizes XML into HCMS evidence objects with `source_type=external_authoritative_health`;
- strips query-highlight/HTML markup;
- only accepts returned topic URLs on `https://medlineplus.gov`;
- adds the required MedlinePlus attribution string;
- caches normalized public-topic results for 18 hours;
- converts timeout, upstream error, rate limit, empty response, and parser failures into deterministic non-crashing result codes.

### Changed — `worker/index.js`

Adds one **read-only administrator probe endpoint**:

`POST /api/maintainer-medlineplus-search`

The route uses the existing `authorizedMaintainerUser()` gate. It does not require step-up authentication because it performs no mutation. It does not expose secrets because MedlinePlus requires no API key. It does not change `/api/companion-chat` and therefore cannot alter current Dokter Ami responses in 001A.

## Explicitly preserved / not changed

- Dokter Ami chat answer path.
- Current PPT/book/local KB retrieval.
- `AMI_SOURCE_CONTEXT_001` source modes and turn isolation.
- Gemini transport and Google Search behavior.
- Finance and `FIN_EQ_001_R2`.
- Fifi/Fafa.
- Supabase Auth.
- Neon/PostgreSQL.
- RLS.
- Privacy Vault.
- frontend HTML/CSS/JS.
- System Maintainer mutation gates.

## Deterministic test results

`tests/AMI_MEDLINEPLUS_001A_harness.mjs`

**19 / 19 PASS**

Coverage includes:

- Indonesian concept mapping;
- compact medical concepts such as HbA1c and COVID-19;
- PII/identifier rejection;
- long-conversation rejection;
- XML normalization;
- markup stripping;
- hostile/non-MedlinePlus URL rejection;
- cache TTL in official NLM 12–24 hour recommendation range;
- official NLM request parameter construction;
- cache hit avoids second upstream request;
- deterministic 429 handling;
- empty upstream response fails closed;
- Worker import/route presence;
- maintainer-only probe gate;
- proof that 001A does **not** wire MedlinePlus into Companion chat.

Additional relevant regression:

- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26 / 26 PASS**.
- `FIN_EQ_001_equity_actual_snapshot_harness.mjs`: **PASS** including FIN-EQ-001-R2 current-stock case.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **14 / 16 PASS**, exactly matching the parent package (**inherited/pre-existing**, not introduced by this patch).
- Node syntax check across public/worker/test JavaScript: **135 / 135 PASS**.

## Runtime limitations

The execution container cannot access the external MedlinePlus endpoint, so a live upstream call was **NOT RUN** here. Official NLM documentation was verified separately for endpoint, parameters, acceptable-use limits, attribution, and caching recommendation. Cloudflare `npm ci`/Wrangler dry-run also could not be completed in this container because dependency installation timed out; this is **NOT** recorded as PASS.

Therefore this candidate still requires, before any baseline promotion:

1. normal ACMS local `npm.cmd ci`;
2. `npm.cmd run dry-run`;
3. deployment only after dry-run PASS if Founder chooses;
4. an authenticated System Maintainer probe against several concepts (`demam`, `hypertension`, `HbA1c`, `asthma`, `heart failure`);
5. verify no raw conversation/PII leaves through the probe;
6. verify a repeated identical query reports cache HIT / avoids unnecessary upstream fetch;
7. only after this, proceed to `AMI_MEDLINEPLUS_001B` evidence merge/citation integration.

## Rollback

Restore the parent version of `worker/index.js` and delete `worker/ami-medlineplus.js`. No database, account, RLS, Auth, or user-data rollback is necessary.
