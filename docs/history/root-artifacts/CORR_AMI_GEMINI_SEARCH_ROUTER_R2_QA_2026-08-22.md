# CORR-AMI-GEMINI-SEARCH-ROUTER-R2 — QA Report

Date: 2026-08-22
Status: **STATIC/TARGETED QA PASS — LOCAL WRANGLER DRY-RUN + RUNTIME QA PENDING**
Parent: `AMI-CLINIC-KB-002 — All Sources + Personal Health`
Parent ZIP SHA-256: `10977fc74d06bc8663bbd746d6bdf688b528ca500cc3224e1a8311538a414c95`

## Verified problem

`BUG-AMI-215` was confirmed in code: Dokter Ami was the only Companion that always attached `google_search` to every Gemini request. This meant even ordinary local-evidence questions and greetings could enter the Search-enabled provider path. Fifi/Fafa do not use the same request shape.

## Corrective implementation

1. **Search-on-demand router** in `worker/index.js`. Google Search is enabled only for explicit research/search requests, freshness-sensitive medical requests, or volatile clinical topics with no local evidence. Stable questions with local evidence do **not** force Search.
2. **Retry without Search**. If a Search-enabled Ami request fails with 400/403/429/5xx, Worker retries once without Search. The retry system instruction explicitly forbids claiming that current information was verified.
3. **Local greeting path** in `public/assets/companion-ami-chat.js`. A simple greeting is answered locally before provider invocation.
4. **Source integrity preserved**. `search_used=true` still requires an actual `google_search_call`; a failed Search attempt cannot create a false “penelusuran tambahan” citation.
5. **Sanitized diagnostics**. Ami provider failures record only provider/model/service mode/status/reason/quota signals/search state, with no user query, prompt, health data, token, or secret. Latest diagnostic is stored in the existing server-side R2 binding and readable only through the Maintainer-authorized endpoint `/api/maintainer-provider-diagnostic`.
6. Existing **local-KB fallback on 429/502** remains intact.

## Regression evidence

- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2_harness.mjs`: **22/22 PASS**
- `CLINIC_EDU_MAINTAINER_P1_harness.mjs`: **30/30 PASS**
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1_harness.mjs`: **16/16 PASS**
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION_harness.mjs`: **63/63 PASS**
- `AMI_CLINIC_KB_002_SOURCE_COVERAGE_harness.mjs`: **1172/1172 PASS**
- `AMI_CLINIC_KB_002_STAGE_A_PERSONAL_HEALTH_harness.mjs`: **14/14 PASS**
- `AMI_CLINIC_KB_002_STAGE_A_CONTRACT_harness.mjs`: **16/16 PASS**
- `UX_CLASSIC_PERSONA_001_harness.mjs`: **18/18 PASS**
- `AUTH_CORR_02_invite_finalization_harness.mjs`: PASS
- `CAPABILITY_UNBLOCK_001_harness.mjs`: PASS
- `REMOVE_RADIO_001_harness.mjs`: **17/17 PASS**
- JS syntax: `worker/index.js` PASS; `companion-ami-chat.js` PASS

## Source/health invariants

- Registered source runtime: **25** = 24 Founder-supplied + 1 WHO BMI reference.
- Runtime knowledge entries: **290**.
- Pending source install: **0**.
- Personal health read, IMT category, BMR/TDEE, AKG comparison: preserved.
- Original PDFs/books are not bundled into public runtime.

## Security / database

- Database aggregate before: `d44b1ebdee9642fa344ecac3b2bb4d5182ca4487b71757963c11d02eaf79d745`
- Database aggregate after: `d44b1ebdee9642fa344ecac3b2bb4d5182ca4487b71757963c11d02eaf79d745`
- DB/RLS migration: **none**.
- `invite-password.js` SHA-256: `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`
- Service-role key: not introduced.
- Diagnostic payload intentionally excludes user query, health profile, prompt, API key, and token.

## Known limitation / runtime gate

`npm ci` in the sandbox timed out, so Wrangler dry-run is **not claimed** here. Founder local `npm.cmd ci` + `npm.cmd run dry-run` remains mandatory before deployment.

## Runtime test after deployment

Test at minimum:
- `halo dokter ami` → local natural greeting, no provider dependency.
- `mi jelasin troponin sebagai biomarker jantung` → local evidence + Gemini ordinary route; Search should not be forced.
- `jelaskan mekanisme potensial aksi jantung` → source-first ordinary Gemini route.
- `cari guideline hipertensi terbaru` → Search-on-demand route. If Search is unavailable, retry without Search must not claim current verification.
- Force/observe provider 429 if possible → local evidence fallback remains usable.
- Fifi/Fafa and per-account Maintainer feature controls remain operational.

## Rollback

Rollback by restoring the parent `AMI_CLINIC_KB_002` candidate, or restore the three runtime files listed in the patch manifest. No database rollback is required.
