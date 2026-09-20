# CORR-AMI-GEMINI-SEARCH-ROUTER-R2 — Release Notes

**Version target:** ACMS/HCMS v1.6.0-alpha5 corrective candidate
**Date:** 2026-08-22
**Purpose:** stabilize Dokter Ami Gemini usage after all-source KB-002 installation, without changing Fifi/Fafa behavior or database schema.

## Change summary

- Google Search is no longer attached to every Dokter Ami Gemini request.
- Local evidence questions use ordinary Gemini elaboration by default.
- Search is activated only when the router identifies a research/current/volatile need.
- Search-enabled provider errors can retry once without Search.
- Retry path cannot falsely claim current web verification.
- Casual greetings are answered locally before any provider request.
- Sanitized latest Ami provider diagnostic is retained server-side for Maintainer inspection.
- Existing source attribution, 429 local fallback, personal health read, IMT/TDEE/AKG, and all 25 registered sources remain intact.

## Files changed

- `worker/index.js`
- `public/assets/companion-ami-chat.js`
- `public/index.html` (cache-bust only)

## Database impact

None. Existing R2 binding is reused only for a sanitized diagnostic object. No user health content is placed in that diagnostic.

## Risk

The principal residual risk is that an explicit current-guideline query may still hit an upstream Search limit. In that case the Worker retries without Search and the model is instructed to say that current verification was not available. Local KB fallback remains the final graceful-degradation path.

## Deployment

Not deployed by this package. Founder local dry-run and explicit deployment remain required.
