# ADDENDUM — Arbor Vitae Learning Homepage (approved 2026-10-20)

## Authority and scope
This addendum extends CODEX_MASTER_PROMPT.md. The attached design mockup is **visual reference only**, NOT a production asset or screenshot to install. Implement using the existing app components and styling architecture, maintaining functional navigation, authorization, and data flows. The user's actual screenshot is the before-state reference.

## Required changes
1. On Arbor Vitae Learning homepage, within the **Pelajaran** section, remove the shortcut tiles **Encephalon**, **Area 17**, **NeuroScribe**, and **Thalamus** ONLY from this duplicated section. Retain **NeuroMetric** as the sole shortcut in Pelajaran. Do NOT delete the four modules, routes, permissions, content, or their existing entries in the lower navigation/other menus. Verify every original route still works.
2. Refactor the Learning header for proportional responsive layout: avatar, app title, administrator badge, email, tagline, and search field should have intentional spacing and readable hierarchy on narrow Android screens and desktop. Prevent overlap, clipping, awkward line breaks, overflow and oversize whitespace. Administrator badge must reflect actual role; never grant privileges based on UI.
3. Keep Learning's own lightweight theme independent from Finance's heavier themes; do not load Finance theme assets on Learning routes. Reuse existing header background where suitable, optimize images and loading.
4. Preserve the active-block selector and search behavior; keep Pelajaran title and NeuroMetric access. Do not invent or replace existing lower modules merely because the mockup depicts example tiles (Calendar, Alarm, Notes, Focus Room).
5. Keep a clean, premium pastel aesthetic consistent with the existing Arbor Vitae Learning visual language, but translate the example into real responsive HTML/CSS/components, NOT a flattened image.

## Reference files
- references/learning_home/before_original_screenshot.jpg: user's actual UI before revision.
- references/learning_home/approved_visual_example_DO_NOT_INSTALL.png: approved design direction, illustrative only; no direct installation.

## Verification
- Mobile widths 320, 360, 390, 430px and tablet/desktop: header readable without horizontal scrolling, avatar/title/badge balanced, search field usable.
- Pelajaran shows exactly NeuroMetric; existing Encephalon, Area 17, NeuroScribe, Thalamus still accessible in their established locations.
- Search, active block selector, NeuroMetric, role gating, dark/light contrast where supported, accessibility, performance, and navigation all pass.
- Screenshot compare before/after, run unit/integration/e2e checks, deploy only if access and release checks permit; report outcome and rollback plan.

## Marathon execution
Read this addendum together with CODEX_MASTER_PROMPT.md and the existing acceptance checklist; reconcile conflicts by following this later, specific user instruction. Preserve all previous agreed features and security constraints. No extra confirmation needed for ordinary authorized development steps, but do not bypass deployment permissions or external platform approvals.
