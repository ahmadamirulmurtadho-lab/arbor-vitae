# Arbor Vitae Learning — Pastel UI 020

Date: 2026-10-03  
Status: CANDIDATE / NOT DEPLOYED  
Founder scope: approved visual refinement for Arbor Vitae Learning.

## Baseline
- Parent main commit: `1241d5944f4f805cde0016460788cf586ea7ddcf`
- Working branch: `feature/learning-pastel-character-ui-020`
- Draft PR: #76
- Rollback: parent main commit above; no database rollback is required.

## Approved behavior
- Preserve the approved Anime Senja desktop sidebar and its existing navigation.
- Replace the Learning header logo avatar with a clickable two-character selector.
- Character options: approved pastel male and approved pastel hijabi female.
- Runtime character assets use WebP.
- Character choice persists locally in the browser.
- Top Encephalon icon uses the same glyph as the Encephalon card.
- Desktop-sidebar Companion icon uses the same glyph as the Companion card with a lighter translucent treatment.
- Recommendation empty state always retains the approved pastel books/window thumbnail.
- Learning header uses a calmer pastel palette.

## Files changed
- `public/index.html`
- `public/assets/app.js`
- `public/assets/arbor-learning-dashboard.css`
- `public/assets/anime/learning/learning-character-male.webp`
- `public/assets/anime/learning/learning-character-female-hijab.webp`
- `public/assets/learning/learning-video-default-thumbnail.webp`
- `tests/ARBOR_VITAE_LEARNING_DASHBOARD_016_browser.cjs`

## Explicitly unchanged
No auth, RLS, database schema, PDF Reader, Encephalon data model, block-selector logic, Ruang Sinaps entitlement, Companion routing, Cloudflare configuration, or approved Anime Senja sidebar asset/owner was modified.

## Storage / privacy
The selector uses device-local `localStorage` key `arbor_vitae_learning_character_v1`. It stores only `male` or `female`; no account identity, financial data, or customer content is stored.

## QA contract
Required before promotion:
- JavaScript syntax PASS.
- Core regression PASS.
- Learning browser regression PASS.
- Approved WebP assets decode.
- Character selector changes avatar and persists locally.
- Encephalon icons match.
- Companion icons match.
- Permanent recommendation thumbnail renders.
- Existing Anime Senja sidebar remains present at desktop sizes.
- Existing responsive overflow/touch-target checks remain PASS.
- No missing local assets or duplicate DOM IDs.

## Current evidence
CI for the implementation candidate is running. Until the final head commit is green, status remains **NOT VALIDATED / NOT DEPLOYABLE**.

## Rollback
Revert the UI 020 commits/PR. Since there is no schema, RLS, auth, or user-data migration, rollback is code/assets only. The local character preference may safely remain unused after rollback.

## Deployment
No deployment or merge is authorized by this implementation ACC. Production requires separate Founder approval after QA evidence is reviewed.
