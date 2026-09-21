# ANTI-SLOP-ADOPTION-001

Date: 2026-09-21  
Status: Founder-requested repository governance addition  
Upstream: `miqdadbadjuber/anti-slop@v3.2.11`

## Purpose

Use anti-slop as a mandatory pre-update filter so UI, copy, responsiveness, accessibility-facing behavior, and code comments do not drift toward generic AI-generated patterns.

## Scope

Installed:
- core antislop skill;
- UI skill;
- copywriting skill;
- human/accessibility skill and its helper scripts;
- mobile/responsive skill;
- code-comment skill;
- upstream MIT license;
- provenance record;
- root `AGENTS.md` pointer and ACMS precedence contract;
- CI governance harness.

Not installed or executed:
- upstream CLI installer;
- upstream GitHub Actions;
- upstream marketplace metadata;
- Claude/Cursor plugin manifests;
- any external runtime dependency.

No production application code, database schema, RLS policy, auth flow, transaction logic, or user data is changed by this adoption.

## ACMS precedence

Anti-slop is advisory/filtering governance beneath Founder decisions and ACMS evidence. It cannot authorize redesign, feature deletion, security weakening, privacy changes, framework migration, or deployment outside the existing approval/QA process.

## Usage

Default mode: **DURING** for new update work, based on the Founder request that it be read before updates. For audit-only tasks, the Founder can explicitly request **AFTER**.

Before a frontend update, the minimum reading set is:
- core;
- UI;
- human;
- layoutmobile.

Add copywriting whenever visible text changes. Add code skill whenever comments are written or edited.

## Rollback

Revert the adoption PR. Because these files are repository governance/reference files only, rollback does not require database or user-data changes.
