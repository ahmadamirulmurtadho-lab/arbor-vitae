# AMI_MEDLINEPLUS_001A-R1 — QA Record

**Date:** 2026-08-23  
**Parent:** `ACMS_HCMS_LANG_TITLE_BAKU_R2_FIN_EQ_001_R2_AMI_SOURCE_CONTEXT_001_AMI_MEDLINEPLUS_001A_CANDIDATE_2026-08-23.zip`  
**Parent SHA-256:** `5d9cffaed6952363d3cb55595550e89dd1c8a80c9b0ebf07d6184ebba601889f`  
**Parent deployed evidence:** `Current Version ID: 793660c8-e276-4eb4-9314-b385a740fd4e`  
**Status:** **CANDIDATE — CORRECTIVE STATIC/DETERMINISTIC PASS; R1 LIVE RE-PROBE PENDING; NOT DEPLOYED**

## Trigger / verified defect

Founder live probe against the deployed 001A endpoint returned HTTP 200 and proved live MedlinePlus connectivity, including deterministic `demam → fever`, `provider=medlineplus`, and 153 upstream matches. However, normalized evidence still contained MedlinePlus query-highlight/summary markup, e.g.:

- `title: <span class="qt0">Fever</span>`
- `mesh_terms: [<span class="qt0">Fever</span>]`
- `<p>`, `<ul>`, `<li>`, and `<span class="qt0">…</span>` in summary/snippet fields.

Root cause: MedlinePlus live search returns embedded display markup as XML-escaped HTML. The 001A sanitizer removed literal tags **before** decoding XML entities, so encoded tags survived the removal pass and became real HTML only after decoding.

## Corrective scope

### Changed runtime — `worker/ami-medlineplus.js`

- decode XML entities before markup removal;
- defensively decode one additional nested entity layer;
- remove all remaining HTML tags from normalized text;
- convert list-item boundaries to plain-text bullet markers before collapse;
- preserve the existing MedlinePlus URL allow-list, privacy sanitizer, timeout, rate-limit handling, attribution, result bounds, and 18-hour TTL;
- move Cache API namespace from `ami-medlineplus-v1` to `ami-medlineplus-v1r1` so previously cached dirty 001A evidence cannot be served after the corrective deployment;
- expose non-secret `sanitizer_revision=live-markup-r1` for runtime verification.

### Changed runtime — `worker/index.js`

- probe response integration label becomes `AMI_MEDLINEPLUS_001A_R1`;
- probe exposes the non-secret cache namespace and sanitizer revision to make runtime corrective verification deterministic.

### Changed test only — `tests/AMI_MEDLINEPLUS_001A_harness.mjs`

- fixture now reproduces the **live** NLM shape using XML-escaped HTML rather than literal inline HTML;
- verifies title, summary, snippet, MeSH, and all list fields contain no surviving markup;
- verifies double-encoded highlight markup is stripped;
- verifies fresh R1 cache namespace prevents stale 001A cache reuse;
- verifies R1 integration marker is present.

## Explicitly not changed

- `/api/companion-chat` / Dokter Ami answer path;
- PPT/book/local KB retrieval;
- `AMI_SOURCE_CONTEXT_001` source mode and turn isolation;
- Gemini transport / Google Search behavior;
- Fifi/Fafa;
- Finance / `FIN_EQ_001_R2`;
- frontend HTML/CSS/JS;
- Supabase Auth, Neon/PostgreSQL, RLS, Privacy Vault;
- System Maintainer mutation permissions;
- MedlinePlus search endpoint, privacy query sanitizer, attribution, or TTL policy.

## Deterministic QA results

- `AMI_MEDLINEPLUS_001A_harness.mjs`: **22 / 22 PASS**.
- `AMI_SOURCE_CONTEXT_001_harness.mjs`: **26 / 26 PASS**.
- `FIN_EQ_001_equity_actual_snapshot_harness.mjs`: **6 / 6 PASS**.
- Node syntax check across `public/`, `worker/`, and `tests/`: **135 / 135 PASS**.
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **14 / 16 PASS**, unchanged inherited result from the parent lineage; no new failures introduced by this corrective.

## Required live R1 verification after deploy

One `demam` probe is sufficient for the corrective gate if all of the following are observed:

1. HTTP `200`, `ok=true`;
2. `integration = AMI_MEDLINEPLUS_001A_R1`;
3. `config.sanitizer_revision = live-markup-r1`;
4. `result.query = fever`;
5. first result remains the expected MedlinePlus Fever topic or another valid MedlinePlus result;
6. `title`, `summary`, `snippet`, `alt_titles`, `mesh_terms`, and `groups` contain no `<...>` tags or `&lt;...&gt;` markup;
7. repeat identical query can use the new R1 cache without returning dirty 001A content.

Do not advance to `AMI_MEDLINEPLUS_001B` until this live R1 gate passes.

## Rollback

Restore the parent 001A versions of `worker/ami-medlineplus.js` and `worker/index.js`. No database, Auth, RLS, user data, finance, or frontend rollback is required.
