# AMI_MEDLINEPLUS_001B — QA Record

**Date:** 2026-08-23  
**Status:** CANDIDATE — STATIC/DETERMINISTIC PASS, LIVE CHAT RUNTIME PENDING  
**Parent:** `ACMS_HCMS_LANG_TITLE_BAKU_R2_FIN_EQ_001_R2_AMI_SOURCE_CONTEXT_001_AMI_MEDLINEPLUS_001A_R1_CANDIDATE_2026-08-23.zip`  
**Parent SHA-256:** `bf428389a003e14dfaf0446faac73663498ec3e13f5b9455c4466366794726e2`

## Objective

Integrate MedlinePlus into the **current-turn evidence pipeline** of Klinik Dokter Ami without replacing the existing local knowledge base (PPT/bahan kuliah, textbooks, atlas, official references), without changing Finance/Auth/RLS, and without sending the raw user conversation to MedlinePlus.

The parent adapter `AMI_MEDLINEPLUS_001A-R1` already had live Founder evidence showing HTTP 200, `demam -> fever`, MedlinePlus provider output, and clean plain-text normalization. `001B` uses that verified adapter as its parent.

## Runtime changes

1. `worker/ami-medlineplus.js`
   - adds conservative medical-concept extraction from full user text;
   - sends only a short mapped medical concept to MedlinePlus;
   - adds aliases for fever/dengue/typhoid, hypertension, heart failure, asthma, UTI, diabetes, HbA1c, metformin, pneumonia, TB, sepsis, meningitis, etc.;
   - keeps 18-hour cache and R1 markup sanitizer;
   - normalizes whitespace before punctuation.

2. `worker/index.js`
   - adds deterministic `amiMedlinePlusPolicy()`;
   - skips MedlinePlus for source-followup, bibliography request, personal AKG/BMI/TDEE calculations, casual chat, freshness-sensitive treatment/guideline queries, or unmapped concepts;
   - calls MedlinePlus with a 2.5-second chat timeout and graceful fail-open-to-local behavior;
   - preserves all local evidence first, then appends at most one MedlinePlus evidence item when local evidence exists, or two when local evidence is absent;
   - expands the canonical evidence envelope to preserve provider, URL, organization, and retrieval time;
   - makes transparent mode show MedlinePlus when actually used and includes MedlinePlus in the full transparent bibliography;
   - keeps Hybrid book-only, Generic identity-hidden, Off fully hidden;
   - returns the merged current-turn evidence to the client for exact source follow-up;
   - records non-sensitive MedlinePlus provenance counters/status.

3. `public/assets/companion-chat-provider-gemini.js`
   - preserves `ami_knowledge_context` and `ami_provenance` returned by the Worker.

4. `public/assets/companion-ami-chat.js`
   - stores Worker-merged current-turn evidence as `lastKnowledgeContext`, so “jawaban tadi dari sumber mana?” reuses the same evidence without re-querying or importing stale prior-topic evidence.

5. `public/index.html`
   - cache-bust only for the two modified client scripts.

## Privacy contract

- **Raw conversation to MedlinePlus:** NO.
- **User ID/email/phone/profile/transactions to MedlinePlus:** NO.
- The adapter extracts a bounded medical concept such as `fever`, `dengue`, `hypertension`, or `hemoglobin a1c`.
- If no safe concept can be extracted, MedlinePlus is skipped.
- No new API key or secret is required.

## Source-mode contract

| Mode | Behavior |
|---|---|
| Transparent | Shows all actually used evidence identities, including MedlinePlus. Full bibliography lists 25 local registered sources plus MedlinePlus as external enrichment. |
| Hybrid | Shows only book/atlas sources. MedlinePlus, PPT/lecture, regulation, WHO/non-book sources remain hidden. |
| Generic | Uses generic source attribution only; specific source identities remain hidden. |
| Off | No public source identity/attribution. |

## Router contract

MedlinePlus is an **authoritative patient/health education enrichment layer**, not a replacement for the local KB and not a clinical decision-support authority.

For freshness-sensitive treatment/guideline/dose questions, MedlinePlus is intentionally skipped and the existing current-search router remains responsible for current verification.

## Deterministic QA

- `AMI_MEDLINEPLUS_001A_R1`: **22/22 PASS**
- `AMI_MEDLINEPLUS_001B`: **27/27 PASS**
- `AMI_SOURCE_CONTEXT_001`: **26/26 PASS**
- `CORR_AMI_GEMINI_SEARCH_ROUTER_R2`: **22/22 PASS**
- `CORR_AMI_QUOTA_LOCAL_FALLBACK_R1`: **16/16 PASS**
- `FIN_EQ_001_R2`: **6/6 PASS**
- `AMI_CLINIC_KB_002_SOURCE_COVERAGE`: **1172/1172 PASS**
- `AMI_CLINIC_KB_002_FINAL_CONSOLIDATION`: **63/63 PASS**
- JavaScript syntax: **89/89 PASS**
- Duplicate DOM IDs: **0**
- Missing local assets referenced by `public/index.html`: **0**

### Important proof cases

- Full sentence “Jelaskan mekanisme demam” extracts only `fever` for MedlinePlus.
- “demam berdarah dengue” resolves to `dengue`, not generic `fever`.
- `AKG saya berapa?` skips MedlinePlus.
- `Jawaban tadi dari sumber mana?` skips a new MedlinePlus query and reuses the exact prior merged evidence.
- Transparent mode shows local book + MedlinePlus when both were actually used.
- Hybrid hides MedlinePlus.
- Off hides MedlinePlus.
- Local evidence is kept before external evidence.
- The dynamic client harness proves the Worker-returned MedlinePlus evidence survives into the next source-followup context without reranking.

## Tests not run in artifact environment

`npm ci` timed out in the artifact/container environment, so Cloudflare `wrangler deploy --dry-run` was **not run here**. Founder should use the established Windows PowerShell flow:

`npm.cmd ci` → `npm.cmd run dry-run` → only if PASS `npm.cmd run deploy`.

## Live runtime QA required after deployment

1. Set Klinik Dokter Ami citation mode to **Transparent**.
2. Ask: `Jelaskan mekanisme demam.`
   - Expected: normal Ami answer;
   - local evidence remains present;
   - MedlinePlus citation appears if MedlinePlus returned a usable result;
   - no raw HTML markup appears.
3. Immediately ask: `Jawaban tadi dari sumber mana?`
   - Expected: exact previous-turn local + MedlinePlus sources;
   - no AKG/old-topic source leakage;
   - no new unrelated source reranking.
4. Switch to **Hybrid** and repeat a stable health-topic question.
   - Expected: book/atlas sources only; MedlinePlus identity hidden.
5. Switch to **Off**.
   - Expected: no public source attribution.
6. Ask `AKG saya berapa?` then a new fever question.
   - Expected: AKG evidence does not appear in the fever turn.
7. Ask a freshness-sensitive query such as `guideline terapi hipertensi terbaru 2026`.
   - Expected: MedlinePlus router skips; existing current-search path handles freshness.

## Limitations

- `001B` uses a conservative alias/concept map. Unrecognized medical concepts intentionally skip MedlinePlus instead of sending broad raw text.
- When Gemini itself fails after MedlinePlus enrichment, the existing browser local-fallback path still uses local KB evidence only. Multi-provider resilience/fallback is a separate approved work package (`AI_PROVIDER_RESILIENCE_001`).
- This package does not yet expose provider selection in System Maintainer.

## Rollback

Restore these five runtime files from the exact parent `AMI_MEDLINEPLUS_001A_R1` ZIP:

- `worker/ami-medlineplus.js`
- `worker/index.js`
- `public/assets/companion-chat-provider-gemini.js`
- `public/assets/companion-ami-chat.js`
- `public/index.html`

No database, RLS, Supabase, Neon, Finance, or migration rollback is required.
