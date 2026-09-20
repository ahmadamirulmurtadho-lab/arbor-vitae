# AMI_OWNER_LIBRARY_RUNTIME_001A_R2 — Citation Intent & Clean Response UX QA

Date: 2026-08-24
Status: IMPLEMENTED / LOCAL TARGETED QA PASS / PACKAGED PENDING / NOT DEPLOYED / NOT BASELINE
Parent: AMI_OWNER_LIBRARY_RUNTIME_001A_R1 — Citation Relevance Guard
Live rollback version before R2 deployment: `22c1a2ab-c2a7-4d25-a9b9-cd9c0860aad1`

## Founder-approved scope

1. Casual/personal conversation must not automatically retrieve or display medical references.
2. Medical/source-grounded answers may display provenance, but public provenance must be rendered once by the system.
3. The same source must not be repeated per page; pages are grouped under one source entry.
4. Raw Markdown markers `#` and `*` must not appear in Dokter Ami output. Use plain text, `•`, and natural emoji for emphasis.
5. Preserve JSON_001–JSON_007, provider routing, privacy, auth, RLS, database, owner-blind behavior, and existing medical evidence integrity.

## Findings addressed

- BUG-AMI-CIT-002 — Casual Conversation Citation Spillover — FIXED LOCALLY.
- UX-AMI-CIT-003 — Duplicate Source Rendering — FIXED LOCALLY.
- UX-AMI-CIT-004 — Repeated Same-Source Page Citations — FIXED LOCALLY.
- UX-AMI-TEXT-005 — Raw Markdown Hash/Asterisk Markers — FIXED LOCALLY.

## Production files changed

### `public/assets/companion-ami-chat.js`
Problem: `buildContextSnapshot()` previously performed knowledge retrieval for nearly every non-greeting message, allowing casual/personal conversation to acquire unrelated evidence.

Change:
- Adds deterministic `knowledgeIntentForQuery()` gate.
- Casual conversation receives `query_kind="casual"`, empty evidence, and does not call owner-library search or load source catalog.
- Medical/wellness questions continue normal retrieval.
- Source-list requests load registry without random page retrieval.
- Source follow-up continues to reuse the exact previous knowledge context.
- Runtime version advanced to `ami-chat-010-citation-intent-clean-ux-r2`.

Impact: prevents irrelevant medical citations in ordinary conversation and reduces unnecessary library work.
Risk: an unusual medical query not recognized by the deterministic medical-intent vocabulary could be treated as casual. Mitigation: broad medical vocabulary/morphology matching plus existing source/follow-up gates; live QA required with representative queries.
Rollback: restore parent R1 asset or Worker version `22c1a2ab-c2a7-4d25-a9b9-cd9c0860aad1`.

### `worker/index.js`
Problem: client evidence could still reach citation rendering on casual turns; model-generated bibliography could appear alongside deterministic `Rujukan`; same source was repeated for each page; raw Markdown appeared because UI safely uses `textContent`.

Change:
- Adds server-side `applyAmiCitationIntentGuard()` defense-in-depth.
- Casual turns clear evidence and source catalog before MedlinePlus/search/provider attribution logic.
- Strengthens `stripAmiModelCitation()` to remove provider-generated bibliography lines/blocks when they overlap known evidence.
- Adds `normalizeAmiPlainText()` to convert Markdown headings to emoji/plain text, Markdown bullets to `•`, and remove raw `*` emphasis markers.
- Citation renderer now owns a single public `📚 Sumber:` block.
- Citations are grouped by `source_id`; multiple pages render as one source, e.g. `PDF hlm. 23, 295`.
- Explicit-source R1 filtering is preserved.
- System prompt now explicitly forbids casual citation, duplicate bibliography, and raw Markdown markers.

Impact: cleaner Dokter Ami UX without HTML/Markdown rendering; retains `textContent` XSS posture.
Risk: aggressive cleanup could remove a citation-like line if the user explicitly wants a bibliographic sentence inside the answer body. Source-detail requests still receive deterministic provenance; full live UX regression is required.
Rollback: restore parent R1 Worker or live rollback version above.

### `public/index.html`
Change: cache-bust updated for R2 Ami chat/knowledge assets only.
Impact: ensures browsers load corrected runtime.
Rollback: restore parent R1 cache tokens.

## Canonical corpus integrity

`public/assets/ami-owner-library-v1` parent vs R2:
- files: 1,592 vs 1,592
- bytes: 46,195,728 vs 46,195,728
- tree SHA-256 both: `6ea80209a64589acae334148afd727390ee325596df87e6345c32b5decc338a6`
- result: IDENTICAL

No JSON_001–JSON_007 content, source metadata, text shards, page citations, or visual-pending records were modified.

## QA evidence

New R2 harness:
- `AMI_OWNER_LIBRARY_RUNTIME_001A_R2_CITATION_INTENT_CLEAN_UX_harness.mjs`: 22/22 PASS.
- Proves casual query skips KB search and source registry load.
- Proves medical query still performs KB retrieval.
- Proves server clears casual evidence.
- Proves no source block on casual output.
- Proves duplicate provider bibliography is removed.
- Proves one deterministic source block only.
- Proves same-source pages are grouped.
- Proves raw `#` and `*` are absent in final Ami output.
- Proves Generic mode still hides source identity.

Regression harnesses after updating only superseded wording/cache expectations:
- R1 Citation Relevance: 17/17 PASS.
- Owner Library Runtime 001A: 43/43 PASS.
- Source Context: 26/26 PASS.
- MedlinePlus 001B: 27/27 PASS.
- Final Consolidation: 63/63 PASS.
- Provider Router 001D: 82/82 PASS.
- PRIV-AI-001: 72/72 PASS.
- Source Coverage: 1172/1172 PASS.

Full historical suite:
- 58 harnesses total (57 parent harnesses + 1 new R2 harness).
- PASS: 35.
- FAIL: 23 historical/stale harnesses.
- Parent R1 had 57 total / 34 PASS / 23 FAIL.
- New failing harnesses introduced by R2: 0.
- The same 23 historical/stale harness names remain failing as parent R1.

JS syntax:
- 96/96 production `.js/.mjs` files under `public/` and `worker/` PASS `node --check`.

Artifact environment:
- `npm ci`: TIMEOUT at 45 seconds in artifact environment.
- Wrangler dry-run: NOT RUN because `npm ci` did not complete.
- Required Windows gate before deployment: `npm.cmd ci` → `npm.cmd run dry-run` → deploy only if both PASS.

## Live QA required before baseline ACC

1. Casual: `kamu lupain seseorang itu kah` → no `📚 Sumber`, no book title, natural companion response.
2. Casual: `makasih ya ami` → no medical retrieval/citation.
3. Medical general: `jelaskan mekanisme demam` → medical answer; provenance follows configured citation mode.
4. Explicit source: Lilly conduction query → only Lilly source; no De Jong/PPK spillover.
5. Same source multi-page → one `📚 Sumber:` entry with grouped pages.
6. Provider returns `###`, `**bold**`, `* bullet` → user-visible response contains no raw `#` or `*`.
7. Source follow-up: `jawaban tadi dari sumber mana?` → exact prior-turn evidence, no reranking.
8. Generic/Hybrid/Transparent/Off citation modes remain correct.
9. Urgent safety response remains intact.
10. Provider router/observability still reports correct provider and no chat contents in telemetry.

