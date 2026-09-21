# Arbor Vitae Learning UI Reference — AI Coding Guidance

Status: Founder-approved reference guidance  
Date: 2026-09-21  
Scope: Arbor Vitae Learning frontend/dashboard only

## Purpose

This document records an approved UI reference for future AI coding work on Arbor Vitae Learning.

Reference repository:
- https://github.com/ruang-belajar/ruang-belajar.github.io

Important: this repository is **not** the official Ruangguru product source. It is a separate open-source "Ruang Belajar" dashboard/repository project. Use it only as a layout and interaction reference.

## What may be adopted

AI coding agents may use the following ideas as inspiration for Arbor Vitae Learning:

- compact icon-first module dashboard
- square or near-square learning module cards
- responsive card grid
- approximately 3 columns on small mobile screens when space remains usable
- approximately 4–5 columns on wider desktop screens
- concise module names and subtitles
- light hover elevation and clear focus states
- simple dashboard-first navigation rather than a marketing-heavy landing page
- direct entry from a module card to the corresponding Learning section

The implementation must remain visibly Arbor Vitae and must not imitate third-party branding.

## Arbor Vitae Learning modules

Current and planned module identities to preserve:

- Encephalon — General Library
- Area 17 — Visual Learning
- NeuroScribe — Notes & Ideas
- Ruang Sinaps — exclusive tutoring / guided learning
- NeuroMetric — learning progress

Additional modules may be introduced only when approved by the Founder.

## Existing contracts that MUST be preserved

Do not casually rename or remove existing IDs, data attributes, event contracts, access checks, or history behavior.

Important current contracts include:

- `learningWorkspaceView`
- `learningMenuEncephalon`
- `learningMenuArea17`
- `learningMenuSinaps`
- `learningHomePanel`
- `learningEncephalonPanel`
- `learningArea17Panel`
- `learningSinapsPanel`
- `learningBimbelPanel`
- `learningNeurometricPanel`
- `data-learning-section`
- `setLearningSection()`
- Learning history/back navigation
- authenticated Learning access gate
- Ruang Sinaps exclusive activation flow

If NeuroScribe is implemented, integrate it incrementally into the existing section/navigation contract rather than replacing the Learning routing model.

## Implementation policy

Prefer native Arbor Vitae HTML/CSS/JavaScript.

Do NOT import the reference project wholesale.

Do NOT add Tailwind, Flowbite, Font Awesome, or a new external UI library merely to reproduce this layout unless the Founder explicitly approves it.

Prefer:
- existing Arbor Vitae CSS architecture
- existing inline/local SVG icons
- existing responsive breakpoints where practical
- small, scoped Learning-specific CSS
- incremental changes with regression tests

Reason: the reference project uses compiled Tailwind CSS, Flowbite, and Font Awesome, while Arbor Vitae should remain lightweight and dependency-minimal.

## Visual direction

The reference provides the information architecture, not the final visual identity.

Arbor Vitae adaptation should use:
- Arbor Vitae typography and branding
- clean green/neutral visual language where appropriate
- strong readability
- compact cards without excessive decoration
- mobile-first spacing
- keyboard-visible focus states
- accessible contrast
- responsive layout that remains comfortable on desktop

Avoid:
- copying third-party logos or brand marks
- copying Ruangguru branding
- excessive gradients, glass effects, oversized hero sections, or decorative clutter
- reducing usability merely to force more cards into one row

## Source and license note

The reference repository declares an MIT License. Its repository also includes third-party assets/libraries with their own licenses, including Font Awesome.

For Arbor Vitae:
- use the reference as design inspiration
- do not vendor its full CSS/library stack by default
- if any substantial source code is copied later, preserve required license notices and review third-party licensing first

## Required workflow for AI agents

Before implementing a Learning UI update:

1. Read root `AGENTS.md`.
2. Read the relevant anti-slop skills required there.
3. Read this document.
4. Inspect the current production Learning HTML/CSS/JS before editing.
5. Preserve existing access/auth/history behavior.
6. Make the smallest coherent frontend change.
7. Add/update regression coverage for changed contracts.
8. Do not deploy without Founder approval.

## Acceptance checklist

A Learning dashboard redesign based on this reference is not complete until verified for:

- active subscriber access
- administrator access
- inactive/payment-gated account behavior
- launcher -> Learning entry
- Encephalon navigation
- Area 17 navigation
- Ruang Sinaps lock/unlock behavior
- NeuroMetric navigation
- NeuroScribe navigation when implemented
- Back/history behavior
- keyboard navigation/focus
- mobile layout
- desktop layout
- no regression to Finance/ACMS
- no regression to auth/payment/session behavior

## Decision record

Decision ID: UI-LEARN-015  
Decision: Accepted with revision  
Priority: High  
Founder direction: install the reference in the Arbor Vitae repository as guidance for AI coding agents.

Approved interpretation:

**Borrow the compact learning-dashboard pattern; rebuild it natively in Arbor Vitae; preserve all working product contracts.**
