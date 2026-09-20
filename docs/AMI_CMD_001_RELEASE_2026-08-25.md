# AMI-CMD-001 Release Record — 2026-08-25

## Change ID
`AMI-CMD-001 — Structured Medical Learning Commands`

## Parent Baseline
`HCMS_PAY_RETENTION_001D_EPHEMERAL_PAYMENT_EVIDENCE_ADMIN_CLEANUP_CANDIDATE_2026-08-25.zip`

Baseline SHA-256:
`22b03283e9aefab5c99f8d6c9cfbf97677f036111f282d358dddd7e08dbde572`

## Founder Decision
PAY-RETENTION-001D was accepted as the baseline for the next update. Founder requested a small return to Klinik Dokter Ami optimization: a visible `COMMAND` control above the Companion chat, with short descriptions and command codes designed to train Dokter Ami to answer/teach more precisely. Founder explicitly corrected `/CnD` to mean **Complaint and Disease**.

## Problem / Goal
Dokter Ami already had source-bound retrieval, Owner Library, MedlinePlus/search routing, wellness context, and citation controls, but no explicit per-turn study-mode contract. The goal is to let a medical student deliberately select a structured learning mode without changing the ordinary/default Ami conversation path.

## Implementation
### UI
Added an on-demand `COMMAND` drawer above Dokter Ami chat containing:
- `/FM` — Foundation Medicine;
- `/CnD` — Complaint and Disease;
- `/Gizi` — nutrition assessment;
- `/Diet` — diet planning.

Selecting an option fills the chat input with the prefix plus colon and **does not auto-send**. The command drawer closes after selection. The command applies only to the message carrying that prefix.

### `/FM:` contract
- Identify new terminology.
- Extract tutorial problems/questions from the case.
- Answer each problem systematically.
- Explain mechanisms from normal concepts to case manifestations.
- Cover anatomy, physiology, biochemistry, biology/molecular biology, and histology only when relevant.
- Integrate the basic sciences back to the case.
- Source preference: relevant lecture/PPT material in Owner Library → basic textbook/atlas → controlled model elaboration; external enrichment only for a real gap or current verification need.

### `/CnD:` contract — Complaint and Disease
- Extract only facts actually present in the case: chief complaint, history of present illness, past history, social/behavioral history, family history, and objective findings supplied.
- Build a concise problem representation.
- Make **pathophysiology the core**, connecting cause/trigger → cell/molecular changes → tissue/organ changes → dysfunction → symptoms/signs → investigation findings.
- Physical examination is split into **already present findings** versus **findings that should be sought/expected**. It may organize relevant head/neck, cardiovascular/respiratory, vital signs/temperature, tenderness/CVA percussion, bowel sounds/percussion, palpation, and other examinations.
- Investigations include why they are requested and what result would support the hypothesis; expected results are not presented as patient facts.
- Give a primary diagnosis with evidence and structured differential diagnoses explaining both supporting and opposing findings.
- Identify discriminative diagnostic keys. `Gold standard` / `reference standard` is stated only when turn evidence or current verification supports it; otherwise Ami must say it is not established from the available evidence.
- Source preference: relevant lecture/PPT → pathophysiology/clinical textbook → guideline/PPK for current diagnostic/management criteria. Current verification is enabled when a reference-standard/gold-standard claim requires it.

### `/Gizi:` contract
- Use canonical Health Profile/wellness values when available.
- Explain BMI/IMT and category.
- Distinguish AKG as a population reference from BMR/TDEE as individualized estimates.
- Do not recalculate/replace canonical values supplied by the deterministic engine.
- Ask only for genuinely missing data.

### `/Diet:` contract
- Use real available user data; do not invent body metrics, disease, allergy, activity, or preference.
- Translate assessment into goals, nutritional targets, practical strategy, example application, and monitoring.
- Distinguish general healthy-eating advice from disease-specific therapeutic diet guidance.
- Prefer Health Profile/canonical engine → official nutrition/AKG guidance → disease-specific guidance when relevant.

### Source routing
`companion-ami-knowledge.js` receives an optional `commandMode` and applies command-specific ranking only when one of `fm/cnd/gizi/diet` is active. When no command is active, the default retrieval path retains baseline scoring/ranking behavior.

### Provider routing
Worker detects the command from the last user message and injects a per-turn command instruction into the provider-neutral canonical request. Gemini receives the same command contract directly; Mistral/Workers AI receive it through the canonical provider request. Command ID is included only as non-sensitive runtime provenance metadata.

## Default Ami Preservation
The command feature is intentionally additive:
- no recognized command → no command instruction;
- default system instruction fixture was compared against the PAY-RETENTION-001D baseline and is byte-identical;
- default knowledge retrieval results were compared against baseline for 20 representative medical queries and matched exactly (excluding the intentional runtime version marker).

## Production Files Modified
- `public/index.html`
- `public/assets/companion-ami.css`
- `public/assets/companion-ami-chat.js`
- `public/assets/companion-ami-knowledge.js`
- `worker/index.js`

## Database / RLS / Storage Impact
None. No Neon/Supabase schema or RLS change. No R2 namespace or payment/subscription change. Owner Library raw/canonical corpus is unchanged.

## Security / Privacy Impact
No new secret, token, account mutation, financial tool, or cross-user access. Existing provider-neutral consent, account entitlement, source isolation, and citation guards remain in force. `/Gizi` and `/Diet` may use the user's already-authorized local wellness context; `/FM` and `/CnD` scope out personal wellness context unless separately required by the query path.

## QA Summary
- AMI-CMD-001 targeted: **48/48 PASS**.
- Real retrieval smoke: **4/4 PASS**.
- Default system instruction parity: **BYTE-IDENTICAL PASS**.
- Default KB retrieval parity: **20/20 PASS**.
- PAY-RETENTION-001D: **47/47 PASS**.
- UX-MAINT-002: **93/93 PASS**.
- UX-COMP-003: **17/17 PASS**.
- AI Provider Router 001D: **82/82 PASS**.
- JS/MJS syntax: **172/172 PASS**.
- Duplicate DOM IDs: **0 / 766**.
- Missing local HTML assets: **0 / 137 unique references**.

Historical harnesses that assert the old Ami runtime/cache version report stale marker failures. Their non-version behavioral checks remain passing; details are in `AMI_CMD_001_QA_2026-08-25.md`.

## Not Tested / Not Claimed
- Browser visual/runtime operation of the drawer on deployed desktop/mobile.
- Actual Gemini/Mistral/Workers AI answers for all four commands.
- Real external-search/reference-standard behavior through deployed Worker.
- Wrangler dry-run; dependency installation timed out.
- Deployment.

## Rollback
Restore the exact PAY-RETENTION-001D baseline package/hash above. This work has no database/storage migration to undo.

## Status
**LOCAL STATIC/TARGETED QA PASS / NOT DEPLOYED / LIVE AMI COMMAND + PROVIDER QA REQUIRED**
