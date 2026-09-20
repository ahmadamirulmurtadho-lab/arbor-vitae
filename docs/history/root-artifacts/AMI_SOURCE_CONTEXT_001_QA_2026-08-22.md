# AMI_SOURCE_CONTEXT_001 — QA Record

Date: 2026-08-22
Parent candidate: `ACMS_HCMS_LANG_TITLE_BAKU_R2_FIN_EQ_001_R2_CANDIDATE_2026-08-22.zip`
Parent SHA-256: `6a5b7264c0db115762ccdb1bf61616c7d53c90f9141f991f7d5a98d0fdd8aa41`
Status: CANDIDATE — STATIC/DETERMINISTIC QA PASS; BROWSER RUNTIME QA NOT YET RUN; DEPLOYMENT NOT PERFORMED.

## Founder contract implemented

1. Dokter Ami must retain both textbook/public references and Founder-supplied lecture/PPT-derived knowledge as active provenance sources.
2. Citation display follows the account setting:
   - `transparent`: full visible bibliography, including textbook/public references and lecture/PPT identities;
   - `hybrid`: visible books/atlases only; lecture/PPT and non-book reference identities hidden;
   - `generic`: source identity hidden behind generic Ami attribution;
   - `off`: no public provenance display.
3. When the user asks for the bibliography used by Dokter Ami, the response is deterministic from the current source registry rather than invented by the model.
4. When the user asks “dari buku mana/sumber mana?” as a follow-up, Ami reuses the exact evidence context from the immediately preceding answer instead of re-ranking and potentially naming a different source.
5. Source attribution is turn-scoped. A new medical topic must not inherit AKG/nutrition evidence merely because the sentence contains generic referential words such as “ini/itu”.
6. Personal wellness profile data is scoped out of unrelated educational turns so AKG/BMI/TDEE context does not leak into an unrelated topic such as fever.

## Runtime files changed

- `public/assets/companion-ami-chat.js`
- `public/assets/companion-ami-knowledge.js`
- `worker/index.js`
- `public/index.html` — citation-mode labels and cache-bust only.

No changes to:
- finance engine, Cash Flow, Equity, Treasury or transactions;
- Neon schema, SQL, RLS, Supabase Auth;
- Privacy Vault / Owner-Blind encryption;
- Fifi/Fafa memory;
- knowledge claim JSON or original lecture/PPT files;
- Cloudflare bindings, secrets or hosting configuration.

## Root causes corrected

### BUG-AMI-SRC-001 — weak follow-up binding
The previous client treated generic words including `ini`/`itu` as enough to concatenate the prior user query into the new retrieval query. This could convert a new fever question into a retrieval query still containing the previous AKG/nutrition topic.

Correction: only a low-information referential follow-up inherits the previous topic. A query containing its own substantive topic remains standalone. Explicit source follow-ups are handled separately.

### BUG-AMI-SRC-002 — personal wellness bundle always available to the model
The previous context builder could provide BMI/BMR/TDEE/AKG data on every Ami turn even when the user had moved to an unrelated medical-education topic.

Correction: unrelated educational turns use `local_wellness_profile: SCOPED_OUT`. Personal wellness/record context is supplied only when the current query requires it.

### BUG-AMI-SRC-003 — source-directory contract absent
The runtime had a source registry, but the model did not receive a deterministic capability for “list all references used by Ami”.

Correction: the client passes the already-sanitized source catalog to the Worker; the Worker renders bibliography lists according to citation mode. Lecture identities remain server-side and are expanded only in Transparent mode.

### BUG-AMI-SRC-004 — source follow-up could re-rank instead of reporting exact prior evidence
Correction: the session stores only the most recent knowledge evidence context and reuses it when the next user request is explicitly a source-detail follow-up. This cache is session-only and cleared on chat reset/session change.

## Deterministic QA

`tests/AMI_SOURCE_CONTEXT_001_harness.mjs`: **26/26 PASS**

Covered:
- new fever topic after AKG does not inherit prior AKG retrieval;
- actual local knowledge retrieval reproduces AKG first, then confirms a new fever query returns fever-relevant evidence with no AKG source;
- low-information true follow-up still preserves continuity;
- explicit source follow-up binds to prior topic;
- explicit source follow-up reuses exact previous evidence without re-ranking;
- education / wellness / record context scoping;
- source registry count 25; lecture/PPT source count 9;
- Transparent lists all 25 sources;
- Transparent exposes lecture/PPT + textbook identities;
- Hybrid exposes books/atlases (plus CDC Yellow Book as a book-like source) and hides lecturer/PPT plus all other non-book identities;
- Generic hides identities;
- Off hides identities;
- stale AKG source line is stripped before current-turn fever citation is attached;
- Transparent current-turn citation can show mixed PPT + textbook evidence;
- Hybrid shows only book/atlas evidence (plus CDC Yellow Book);
- cache-bust and settings text updated.

Existing source-coverage harness: **1172/1172 PASS**.
Existing Stage A personal-health harness: **14/14 PASS**.
Existing FIN-EQ-001 regression harness: **PASS**, including FIN-EQ-001-R2 24k stock correction.

Legacy Ami harnesses that pin the previous `ami-chat-006-search-on-demand` version string report expected version-string failures and are not evidence of a behavioral regression. Their preserved behavioral assertions for Search routing, local fallback, feature gates, finance isolation, and invitation hash continue to pass.

## Static QA

- JavaScript syntax: **88/88 PASS** (`public` + `worker`).
- Duplicate DOM IDs: **0**.
- Missing local assets referenced by `public/index.html`: **0**.
- No new dependency/library.
- No secret/key material added.

## Required runtime QA after deployment

1. Set citation mode **Transparent**. Ask: `List pustaka yang dipakai Dokter Ami.` Expected: all current registered sources are listed, including textbook/public references and all 9 lecture/PPT identities.
2. Ask a question whose answer uses a lecture and/or textbook, then ask: `Dari buku mana?` Expected: source details correspond to the immediately preceding answer, not a newly re-ranked unrelated source.
3. Set **Hybrid**. Ask bibliography. Expected: books/atlases (plus CDC Yellow Book) visible; lecturer/PPT, regulation, WHO, and other non-book identities absent.
4. Set **Off**. Ask bibliography/source details. Expected: identities not displayed.
5. Conversation isolation reproduction:
   - ask about personal AKG/nutrition;
   - then start a new topic such as `Kalau demam ini mekanismenya gimana?`;
   - expected: final answer/citation contains only fever-relevant current-turn evidence; AKG/Permenkes must not be appended merely from the previous topic.
6. Confirm ordinary true follow-up such as `Itu kenapa?` still retains the prior medical topic.
7. Confirm FIN-EQ-001-R2 remains unchanged in Dashboard runtime.

## Rollback

Rollback is file-scoped: restore the four runtime files from parent candidate SHA-256 above. No database rollback is required because this corrective performs no migration or persistent-data mutation.
