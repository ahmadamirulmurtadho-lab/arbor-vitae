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
