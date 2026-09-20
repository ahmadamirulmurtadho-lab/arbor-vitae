# QA — WELLNESS-NUTRITION-001 + AMI-PUBMED-TYPO-001

Date: 2026-08-30  
Lifecycle: **FINAL CANDIDATE — NOT DEPLOYED**

## Direct parent

- Candidate: `acms_special_ed_ami_next_001_persistent_clinical_vault_candidate_2026-08-30.zip`
- SHA-256: `ef0de303ef53f61f9a3ef32748e5efdc3b029ae08ab42a0b44b3c6731c245df5`

## Founder-approved changes

### WELLNESS-NUTRITION-001

- Adult IMT classification changed from the prior generic WHO adult thresholds to **Asia-Pacific** thresholds for age >=18:
  - `<18.5` underweight
  - `18.5–22.9` normal
  - `23.0–24.9` overweight / kelebihan berat badan
  - `25.0–29.9` obesity I
  - `>=30.0` obesity II
- BMI 24.6 therefore resolves to **Kelebihan berat badan**.
- Under-18 behavior is unchanged: adult classification is not forced; BMI-for-age remains required.
- User-facing carbohydrate, protein, and fat targets are no longer a single gram value.
- TDEE-based macro ranges use the Founder-approved Kemenkes percentage contract:
  - carbohydrate `45–65%` energy, 4 kcal/g
  - protein `10–20%` energy, 4 kcal/g
  - fat `20–25%` energy, 9 kcal/g
- UI shows `min–max g/day (min–max% energy)` so the derivation is visible.
- Legacy midpoint scalar fields remain only for backward compatibility with older internal snapshots; new Dokter Ami context and current UI use explicit ranges.
- AKG 2019 group reference, fibre, water, BMR, TDEE, and free-sugar behavior remain preserved.
- Founder-provided WHO Healthy Diet text is treated only as supporting context for the principle of balanced macro distribution; WHO numeric bands are **not merged** with Kemenkes numeric ranges.
- Numeric macro-range verification source: Kementerian Kesehatan RI / Ayo Sehat, **“Pentingnya Nutrisi pada Jamaah Haji”**, which states generally carbohydrate `45–65%`, protein `10–20%`, and fat `20–25%` of total energy. The same page also mentions a protein g/kg option, but that option is intentionally **not used** because Founder explicitly cancelled body-weight-based protein calculation.
- Asia-Pacific BMI verification source: Kementerian Kesehatan RI educational module listing `<18.5`, `18.5–22.9`, `23–24.9`, and `>=25` obesity threshold; ACMS retains the more detailed Asia-Pacific obesity I `25–29.9` and obesity II `>=30` split already approved by Founder.

### AMI-PUBMED-TYPO-001

- PubMed typo tolerance uses the **official NCBI ESpell E-utility**.
- ESpell is invoked only when the initial PubMed ESearch returns zero records.
- One sanitized correction may be retried automatically; this does not create fuzzy local guesses.
- Corrected query must pass the existing NCBI query sanitizer before it is sent.
- If ESpell fails or has no suggestion, Dokter Ami keeps the normal zero-result/fail-closed behavior and does not fabricate sources.
- Exact PMID lookup is unchanged and never spelling-corrected.
- NCBI rate discipline remains 3 requests/s without key and 10 requests/s with key; the additional ESpell/second ESearch calls are rate-spaced.
- Result metadata records `original_query`, `corrected_query`, `auto_corrected`, and `spelling_status`; medical telemetry does not log query/body content.

## Primary QA

- New combined harness: **17/17 PASS**.
- NCBI canonical harness: **22/22 PASS**.
- Medical Runtime-003: **13/13 PASS**.
- Medical API resilience: **17/17 PASS**.
- Medical provenance: **59/59 PASS**.
- Personal-health contract: **16/16 PASS**.
- Personal-health runtime: **15/15 PASS**.
- AMI-NEXT persistent vault: **26/26 PASS**.
- Referral protected regression: **30/30 + 41/41 PASS**.
- AI Provider Router: **82/82 PASS**.
- Provider Observability: **76/76 PASS**.
- PRIV-AI: **72/72 PASS**.
- System Maintainer Reward/Chat static integrity: **39/39 PASS**.
- Selected modern regression total: **525/525 checks PASS**.

## Static QA

- JS/MJS syntax: **234/234 PASS**.
- Relative static imports: **85/85 valid**.
- DOM IDs: **858 total, 0 duplicates**.
- Local script/link references: **144/144 valid**.
- Database files changed: **0**.
- `wrangler.jsonc` changed: **0**.
- Referral/reward/payment logic changed: **0**.

## Legacy harness note

Several older superseded harnesses already fail on the exact parent and therefore are recorded as **PRE-EXISTING / NO DELTA**, not new failures:

- `ADMIN_CHAT_002_runtime_logic_harness.mjs`: obsolete source-segment assumption.
- `AMI_CHAT_002_R2_harness.mjs`: **17/26** on both parent and work tree; it assumes session-only Ami history and older architecture superseded by AMI-NEXT persistent vault.
- `AMI_CMD_001_harness.mjs`: **44/48** on parent and work tree; failures are stale cache-bust/wiring text assumptions.

These harnesses were not edited merely to manufacture PASS.

## Environment limitations

- `npm ci --ignore-scripts --no-audit --no-fund`: **TIMED OUT** in this environment.
- `npm run dry-run`: **NOT RUN** because install did not complete.
- Live PubMed typo probe against NCBI: **NOT TESTED** from this environment; deterministic ESpell flow is covered by mocked transport tests.
- Browser visual validation of the new macro range text: **NOT TESTED on Founder device**.

## Rollback

Rollback is the exact direct parent ZIP/SHA listed above. No migration, database mutation, R2 mutation, Auth/RLS change, or deployment is required to roll back this candidate.
