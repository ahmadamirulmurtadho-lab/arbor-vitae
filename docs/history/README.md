# Historical Package Evidence

`ARCH-CLEANUP-001` relocated historical root-level QA/release/patch artifacts here instead of deleting audit evidence. These files are not runtime dependencies and are outside Cloudflare static assets (`public/`).

- `root-artifacts/`: historical QA, notes, manifests, release records and handoff documents.
- `radio/`: historical Radio work-package/removal evidence. No Radio production runtime was restored or retained by this cleanup.

Do not treat historical records as current release metadata. Current package state is defined by root `CURRENT_RELEASE.md` and `DEPLOY_MANIFEST.json`.
