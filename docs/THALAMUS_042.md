# Thalamus mobile and desktop refinement

Baseline / rollback: `1c4908edd20dfa4e0f8a435f49624506d4552fac`.
Branch: `feature/thalamus-mobile-catalog-042`.
Founder approved implementation through merge/deploy; acceptance QA follows deployment.

## Implementation plan

- Reuse `worker/thalamus.js` and existing authenticated R2 catalog/favorites APIs. Extend metadata and seed all 61 supplied candidates without overwriting administrator edits or changing favorite IDs. Preserve pending records with explicit reasons.
- Refine `public/assets/thalamus.js`, `thalamus.css`, and the existing panel in `public/index.html`. Use supplied SVG in both Learning entries and header. Keep native section/history and shared desktop sidebar.
- Match Encephalon desktop content grid/header geometry; use compact mobile controls, progressive filtering, and no empty favorites section.
- Verify public URLs and review organization identity. Keep uncertain candidates unpublished. Logos use monogram fallback unless provenance and usage permit an official asset. Never treat HTTP 200 alone as editorial verification.
- Run catalog migration/authorization tests, mobile 320/360/390 and tablet/desktop browser tests, font scaling, existing Learning integration, full CI and deployment smoke.

Design read: medical resource discovery for students, Arbor Vitae academic/Anime Senja identity, ENERGY 1 / RHYTHM 1 / MOTION 1.
Compact cards support comparison; access badges convey actual access status; the supplied anatomical mark identifies Thalamus; sans-serif controls inherit Learning typography; green is the established action color; shared sidebar preserves navigation familiarity.

Original APK screenshots remain local because they contain account information. The approved catalog is preserved in `docs/evidence/THALAMUS_042_candidates.json`. Supplied SVG brand assets are original Founder-provided artwork; they are not anatomical teaching diagrams. Third-party logos are not fabricated.

Current milestone: baseline inspected; branch created; full public URL checks and implementation in progress.

## Milestone: integrated catalog and responsive discovery

PR: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/94

- All 61 supplied candidates are represented by stable IDs. 56 published; 5 pending (ASCO homepage, Yale MedCell, Layered Body Atlas, AnatomyTOOL, MedMosa). Counts by group and explicit reasons are in [catalog evidence](evidence/THALAMUS_042_catalog_summary.json). HTTP availability and editorial review are separate; access Unknown does not imply free. PERKI uses verified official inaheart.org.
- EANO/EAN move to organization homepages while retaining existing favorite IDs. Existing edited descriptions, publication choices, verification history, and canonical-URL identity are preserved. New publication requires a verification date and status. Previously stored published records remain accessible even if verification is pending; they keep honest metadata.
- Header/navigation use the supplied local anatomical SVG. Compact settings, search clear action, group/jurisdiction filters, multi-select subject chips, favorites-first ranking, and per-account return state reuse existing storage/API. Admin metadata editing retains new provenance fields. No third-party logo downloaded or rendered.
- Desktop shares Encephalon content columns and existing sidebar; mobile wraps controls and text. Icons scale with text. Focus and 44 px actions remain available.
- Local server tests: 12/12 PASS (migration, idempotency, pending publication, auth/admin gates, account isolation, audit privacy). Browser Thalamus PASS at 320/360/390/768/1280 and 200% text scaling, safe external tabs, bridge fallback/stub, favorites persistence, offline metadata, filters, detail and admin edit. Full Learning integration and CI remain in progress.
- No DB/RLS/Auth/CSP/secret change. No new dependency. Android native bridge is exercised by a browser stub; no physical APK/device claim.

Next action: finish full Learning geometry/regression tests, inspect mobile/desktop output, then run combined candidate CI. Merge and production verification remain pending.

## CI correction checkpoint

Candidate ee2fc6c49c50357aecaf80429064f59d11a0cb96: CI #454 / run 38059343547 failed in the new migration test because checkout fetch-depth 1 does not contain the historical baseline Git object. Its assertion was retained; the exact baseline catalog is now a committed fixture generated from baseline code, so the test needs no Git history. Document Reader benchmark #275 / run 38059343548 PASS.

Full application checks also exposed inherited serif controls and a 43 px All chip; scoped sans-serif typography and a 44 px minimum were applied. The layout assertion now recognizes clipped children of the bounded native horizontal chip scroller while still enforcing page bounds, text bounds, and target size. Local 14 server tests PASS; local full Learning original matrix 250 checks PASS; new geometry/typography checks and full CI rerun remain pending.

## Desktop shell evidence and delivery gate

The inherited centered grid sized the shell from content, so an empty Encephalon fixture shrank while the full Thalamus catalog expanded it. The desktop root now stretches the shared shell for Thalamus and Encephalon only, preserving existing sidebar assets and mobile behavior. At 1440 px both measured content x=262/width=1178 and sidebar x=0/width=236. Both use the same 1440 px shell; title sizing and viewport-height treatment match. Controls use explicit inherited Learning sans-serif typography and normal input weight to resist legacy Anime theme overrides.

Anti-slop delivery review: supplied mark and established green action color give the existing Learning identity; consistent cards support comparison, monograms disclose the absence of licensed logos, stars act only as favorite toggles, and the search field remains the discovery focal point. No decorative statistics, fabricated medical claims, dead controls, dependency, remote scripts, or new theme were introduced. Keyboard/focus, responsive states, empty/error/offline states and 200% scaling were exercised. Muted text #65737b on white and action #087965 on white meet normal-text AA contrast. Physical Android Custom Tabs and third-party authentication are not claimed as tested.

CI #455 / run 38059501612 passed core and SQL but failed the new desktop geometry assertion before the shared-shell correction. Assertions remain in place. Candidate must be repushed and all combined CI gates rerun.

## Release candidate checklist

Final migration review also normalizes www hostname aliases, trailing slashes and query ordering for canonical URL matching. It preserves existing custom IDs/favorites instead of adding duplicate seed cards, while keeping separate tool paths (ESC Chat/ASCO Assistant) distinct. The category ceiling is bounded at 80 to accommodate the new subjects alongside up to 40 pre-existing custom categories; the resource ceiling remains 120.

Rollback remains baseline `1c4908edd20dfa4e0f8a435f49624506d4552fac` (previous deployment version `a5abd5bd-e041-4de2-80a0-d9115bc3004a`). Deploy only through the existing main pipeline after exact candidate CI PASS. Verify main tree equals approved candidate, capture workflow/version, hash live assets against Git blobs, check strict CSP and the production login/runtime. Founder performs final acceptance QA after deployment, including physical APK/browser navigation. Do not claim that acceptance QA as complete.

Stable checkpoint: local 14 server tests PASS; focused Thalamus responsive/browser PASS; desktop 1440 geometry and full Learning focused run PASS (45 checks). Complete updated 1024/1440 run and exact combined CI remain in progress. Current SHA is the head of PR #94; latest completion/failure evidence will also be recorded on that GitHub PR.

The 1024 px desktop check exposed Encephalon's second shell breakpoint: 40 px outer allowance below 1200 px, then 1440 px maximum from 1200 px. Thalamus now follows both rules. The focused updated 1024 px full Learning test PASS; final full CI must verify the complete matrix. No geometry assertion was removed.

Final local review: updated full Learning focus at 1024/1440 PASS (85 checks). The canonical URL index replaces repeated URL parsing during seeding: measured local mean over 100 catalog builds fell from 15.0 ms to the result captured in the final PR evidence. This is local CPU timing, not a Cloudflare production performance claim. Existing migration/deduplication assertions remain in force. Final combined CI must run on this optimization's exact SHA.

## Cross-platform geometry repetition

CI #459 passed 360/390/430/768/1024 but one immediate 1440 px geometry assertion failed; its old message did not retain numeric dimensions. CI #460, with diagnostic dimensions added and identical runtime code, passed the complete Learning matrix. Do not label the earlier assertion flaky or invent a cause: the transient measurement cause remains INCONCLUSIVE. The current runtime mismatch was NOT REPRODUCED in 20 immediate Windows section switches, preserved in [geometry evidence](evidence/THALAMUS_042_desktop_geometry.json). The same 20-switch assertion is now part of the full Linux CI matrix and must pass on the exact final candidate. No tolerance or functional assertion was removed.

Accessibility correction: the inherited Anime search placeholder #7d878d had 3.67:1 contrast on white. Thalamus now uses existing muted #65737b at 4.89:1; its actual computed placeholder contrast is asserted in every full Learning viewport. Action #087965 on white measures 5.34:1. This scoped correction does not alter other module themes.

## Shared shell correction after CI #462

CI #462 / run 38061743076 failed with exact dimensions at 1440 px: Encephalon shell 1320, content x=322/width=1058/sidebar x=60; Thalamus shell 1440, content x=262/width=1178/sidebar x=0. Both document client/root widths were 1440, ruling out the proposed scrollbar explanation for this observation. Document Reader benchmark #283 / run 38061743080 PASS.

Source inspection identified different width contracts: Encephalon's 1440 px shell depended on `:has()` matching a visible child, while Thalamus used the active section attribute. The shared desktop rule now determines both widths using the existing active section attribute, at the original Encephalon 1100 px breakpoint. This removes that dependency without changing the intended Encephalon geometry. The precise intermittent Linux selector/timing trigger remains INCONCLUSIVE; a Windows child-visibility test and 20 section switches passed before this correction and do not prove that trigger.

The full geometry assertions, 20-switch regression, and new child-visibility stability check remain enabled. Updated local focus 1024/1100/1440 and full exact-SHA Linux CI are pending at this checkpoint. Next exact action: confirm those tests, then mark PR #94 ready and merge only after every candidate gate is green. Main/deployment remain unchanged at the baseline until then.
