# UI_CONSISTENCY_DEFAULTS_R1 — Release Notes

**Version:** 1.6.0-alpha5+ui-consistency-r1  
**Date:** 2026-08-22  
**Purpose:** Small UI consistency corrective on top of the exact Gemini Search Router R2 candidate.

## Changes

- Indonesian sentence-case normalization for the affected Dashboard/report titles.
- Mobile status pills now fit the actual label text.
- Explanatory interface notes are hidden by default on desktop and mobile; user preference remains reversible.
- Dashboard guidance and selected Settings sub-surfaces inherit the active theme and no longer use fixed legacy Senja/Neon surfaces.
- Removed only the `Ringkasan posisi periode` heading and explanatory sentence; numeric summary cards remain unchanged.

## Files affected

- `public/index.html`
- `public/assets/dashboard-r7-hotfix4.js`
- `public/assets/classification-r7-hotfix4.js`
- `public/assets/dismissible-help-r7-hotfix4.js`
- `public/assets/ui-consistency-corrective-r1.css` (new)

## Database / RLS / provider impact

None. No database schema, RLS, authentication, invitation, Gemini routing, Ami knowledge, or System Maintainer policy logic was changed.

## Risk

Low. Main runtime risk is visual specificity conflict with older CSS on unusual viewport/theme combinations; the corrective stylesheet is intentionally loaded last.

## Rollback

Restore the exact parent candidate with SHA-256 `8370df967386269f184085d9b02f99ae0a11c3fecd5d9eac974fca4137221083`. No database rollback is required.

## Deployment guide

Run local `npm.cmd ci`, then `npm.cmd run dry-run`. Deploy only if Wrangler finishes with `--dry-run: exiting now.` and no error.
