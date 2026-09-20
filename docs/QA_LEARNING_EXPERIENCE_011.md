# Arbor Vitae Learning — Candidate 011

## Status

PARTIAL PASS. Implementasi selesai dalam scope frontend; belum dinyatakan siap produksi.
Tidak ada deployment atau promosi baseline.

## Source Audit

- Parent: Arbor_Vitae_Beta_1_1_ACCOUNT_REGISTRATION_010_CANDIDATE_2026-09-17.zip.
- Verified SHA-256: 18dab1d4b1b42877ff87027de2f3a749a03cf56b3d8ce1cb51e6366be1b05264.
- Layout owner: public/index.html.
- Navigation owner: public/assets/app.js.
- CSS owner: public/assets/arbor-vitae-launcher.css.
- Architecture: existing vanilla JS section switching and History API.
- Database, auth provider, RLS, token backend, infrastructure: NONE changed.
- Brief: Teks yang ditempel (1)(10).txt plus Founder correction permitting Ruangguru references and full blue Learning.

## Implementation

- Standalone opaque fullscreen blue Learning; no ACMS wallpaper.
- Blue also covers the existing Ruang Sinaps token form.
- Compact logo/header, welcome, three module cards, public/exclusive labels.
- Existing Masculina/Feminina character follows selected appearance; companion engine unchanged.
- Home, library, video, locked/granted Sinaps, Area Bimbel and NeuroMetric states.
- No invented courses, PDFs, videos, grades, progress, students or statistics.
- Public entry from Login remains accessible without authentication.
- Existing token form/endpoint and entitlement reused unchanged.
- Learning section history stored per entry; browser Back targets its actual parent.
- Sibling navigation replaces the section entry; parent navigation unwinds the stack.
- aria-current, heading focus, visible keyboard focus, reduced-motion, 44px main controls.
- Desktop grid; compact mobile single-column cards; no new library or font download.

Reference: https://www.ruangguru.com/ruangbelajar
Uses existing project typography, Arbor Vitae logo/characters, and locally authored SVG icons.
No Ruangguru proprietary source code, illustrations or font files were obtained/copied.
Not claimed as a pixel-identical reproduction.

## Files Changed

Production: public/index.html; public/assets/app.js; public/assets/arbor-vitae-launcher.css.

Documentation: CURRENT_RELEASE.md; BETA_RELEASE.md; this report; QA_LEARNING_011_EVIDENCE.json.

Tests added: ARBOR_VITAE_LEARNING_EXPERIENCE_011_harness.mjs;
ARBOR_VITAE_LEARNING_EXPERIENCE_011_browser.cjs; verify_learning011.py.
Successor assertions updated in the 006, 007, 008 and 009 harnesses.

Old harnesses initially rejected the new build/cache names, 1160px width, and
history-entry-based section restoration. Those assertions were updated; functional
assertions retained. A new harness executes actual navigation functions in simulated DOM/history.

## Verified Unchanged

Byte comparisons confirm all worker/ and database/ files remain identical to parent.
public/config.js, manifest, service worker, Wrangler config, package.json, lockfile,
media picker, companion, privacy modules and original image assets are unchanged.
All original HTML IDs retained; no parent files deleted.

Exact source preserved: activateLearningAccess, normalizeLearningToken, openAcmsWorkspace,
completeArborRegistrationToLogin, showLearningActivation, performTrueLogout.
This is source evidence, not successful live-auth evidence.

## Access Matrix

| Surface | Access |
|---|---|
| Learning Home | Public |
| Encephalon — General Library | Public |
| Area 17 — Visual Learning | Public |
| Ruang Sinaps | Existing login and token entitlement |
| Area Bimbel | Inside granted Ruang Sinaps |
| NeuroMetric — Perkembangan Belajar | Inside granted Ruang Sinaps, not a fourth primary card |

## QC

| Suite | Result | Type |
|---|---|---|
| Learning Experience 011 | 15/15 PASS | Static + source functions with simulated DOM/history |
| Account Registration 010 | 6/6 PASS | Static |
| Media Picker 014B | 16/16 PASS | Static |
| Hierarchical Back 008 successor | 8/8 PASS | Static |
| Learning Scaffold 009 successor | 9/9 PASS | Static |
| Brand Lifecycle 007 successor | 7/7 PASS | Static |
| Visual Continuity 006 successor | 4/4 PASS | Static |
| Auth Identity 003 | 6/6 PASS | Static |
| JS syntax | PASS | node --check |
| Duplicate/removed IDs | PASS — none | HTML parsing |
| Missing local HTML/scoped CSS assets | PASS — none | Filesystem checks |
| Production scope | PASS — three frontend files | Parent ZIP byte comparison |

Total: 71/71 suite checks. Not browser QA.

## Desktop / Mobile / Live Status

- 1440×900, 1024×768, 390×844, 360×640: NOT TESTED.
- Chromium unavailable; download timed out. No screenshots produced.
- Real login, registration, logout, ACMS entry, token redemption: NOT TESTED.
- Live entitlement enforcement: NOT TESTED; backend neither audited nor altered.
- Wrangler dry-run: NOT TESTED. Production deployment: NOT RUN.
- Included Playwright harness is prepared but not executed; authenticated screens use local fixtures.
- It intercepts non-local network requests; no live credentials were used.

## Limitations

- Visual balance, overflow, touch behavior and interactions still require browser/device QA.
- Existing backend behavior inherited as-is; older backend defects are outside this frontend scope.
- Drive/PDF integration, YouTube, NeuroScribe, Unity and Student Tools excluded.
- Intentional placeholders remain. This is a review candidate, not a fully verified release.

## Reproduce

From extracted project:

    node tests/ARBOR_VITAE_LEARNING_EXPERIENCE_011_harness.mjs
    python3 tests/verify_learning011.py "/path/to/exact-parent.zip"

Optional browser QA needs externally available Playwright/Chromium and a local static server on port 8765:

    node tests/ARBOR_VITAE_LEARNING_EXPERIENCE_011_browser.cjs

No test dependency added to production package.json.

## Rollback

Return to the exact parent ZIP/SHA above. No database rollback or migration needed.
Retain current deployed version until Founder review.
