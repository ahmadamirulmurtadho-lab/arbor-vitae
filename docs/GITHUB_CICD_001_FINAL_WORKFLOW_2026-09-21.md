# GITHUB-CICD-001 — Final Fast Workflow

Date: 2026-09-21  
Branch: `ops/github-cicd-final-001`  
Parent main: `169322b179beccdef5dede142691bbe8726760de`

## Founder direction

Optimize for fast work while preserving a deterministic QA gate.

## Final flow

```
feature/*
  -> Pull Request to main
  -> GitHub QA Gate
  -> Founder ACC / merge
  -> push on main
  -> same QA Gate again
  -> automatic Cloudflare production deploy
  -> production smoke test
```

A manual `workflow_dispatch` path is also retained for controlled redeploys of `main`.

## QA Gate

The workflow runs:
- `npm ci`
- tracked secret/key filename guard
- >95 MB file guard
- JavaScript syntax checks for core Finance/privacy/demo/Worker files
- Finance Planning 001 regression
- Arbor Vitae account registration regression
- hierarchical Back regression
- Learning Experience 011 regression
- FIN_EQ_001
- Treasury slide regressions
- `wrangler deploy --dry-run`

Production deployment cannot start unless the QA job succeeds.

## Production deployment

Cloudflare's official `cloudflare/wrangler-action@v4` is used.

Required GitHub repository secrets:
- `CLOUDFLARE_API_TOKEN`
- `CLOUDFLARE_ACCOUNT_ID`

Never put either value in source code, chat, documentation, or repository files.

Production URL currently smoke-tested:
`https://acms-companion-neon-preview.acmsreports.workers.dev/`

## Failure behavior

- PR failure: no merge automation and no deployment.
- main QA failure: deployment job is skipped.
- missing Cloudflare secret: deployment fails before Wrangler.
- Wrangler deploy failure: smoke test does not run.
- smoke test failure: workflow is marked failed even if deployment command returned success.

## Rollback

The workflow itself can be reverted as one Git commit/PR.
Application rollback remains version-specific and must not automatically roll back database schema or delete user data.
