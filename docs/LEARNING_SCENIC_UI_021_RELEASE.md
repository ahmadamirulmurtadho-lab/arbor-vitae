# Learning scenic header UI-021

Date: 2026-10-03. Status: candidate, NOT DEPLOYED.
Baseline: actual main `d8d6c3b319a63dc4366b145046dee2d855d6feaf`.

Founder-approved artwork is converted directly from the supplied PNG into WebP;
no artwork is regenerated. Runtime asset: `public/assets/learning/learning-scenic-sakura-dawn.webp`,
1916 × 821 pixels, quality 80, method 6, 59,178 bytes. Existing Learning asset
conventions contain runtime WebP without original masters, so no PNG duplicate
is added. The supplied artwork remains the reference master outside the repository.

Design read: calm sakura dawn, mountains and soft pastel identity. ENERGY 2,
RHYTHM 1, MOTION 1; existing dashboard structure and interactions are retained.
The white pastel overlay protects dark profile text while keeping scenery visible.
Dark metadata, solid pale badges and a search focus outline protect readability.
Pixel-based contrast verification composites the decoded WebP against the
weakest overlay opacity (72%) across every pixel: metadata exceeds 4.5:1
even in this conservative bound; actual left-side profile overlay is stronger.
Cover-position 62% keeps mountains visible within the existing compact header.
No animation, library or icon dependency is added.

Changed owners: `public/index.html` (header Back removed and CSS cache token),
`public/assets/arbor-learning-dashboard.css` (scenic header, text/badge contrast,
search focus), the WebP asset, and `tests/LEARNING_SCENIC_UI_021_harness.mjs`.
The custom Back button has no replacement; natural history handlers remain
owned by the existing application. Character picker, permanent video thumbnail,
sidebar artwork/menu, modules and routing remain the existing implementation.
Database/RLS impact: none.

QA: run the focused static harness and canonical Learning browser regression.
Responsive targets: 1440×900, 1024×768, 390×844, 360×640. Verify scenery,
contrast, character selection, search, absence of Back, sidebar preservation,
thumbnail, zero overflow/clipping and browser/device history. Static contracts
alone do not establish interactive PASS. Browser evidence is recorded in the
combined candidate report after the parent integration.

Rollback: revert this scoped HTML/CSS/asset patch together with corresponding
null-safe Back bindings, restoring the prior CSS token. No database rollback
is required. Deployment requires separate Founder authorization.
