# Thalamus fullscreen and Encephalon consent 044

Founder authorized implementation and direct PowerShell Cloudflare deployment on 11 October 2026. GitHub Actions billing is blocked; do not claim remote CI passed. Record implementation and evidence here and in the PR.

## Baseline

- Main/rollback: `af2243fe8a3445394274bcc5844e99337f7306d9`.
- Cloudflare rollback version: `f1f7deef-f579-493a-98c4-4211ee784e76`.
- Branch: `feature/thalamus-fullscreen-consent-044`.
- Production: https://acms-companion-neon-preview.acmsreports.workers.dev/

## Approved work

1. Full-viewport internal Thalamus viewer on mobile/desktop; normal browsing displays only Back. Retain safe external fallback on unsupported-site state and in resource details. Preserve return navigation and filters/favorites/scroll.
2. Publish the existing stable LibGen entry as a Founder-approved external-link listing with explicit shadow-library and unverified access/licensing disclosures. Do not claim medical or licensing verification, mirror content or automatically download. Medical Study Zone, bioRxiv, medRxiv and CORE remain excluded. Afratafreeh remains present.
3. Implement the supplied six-document Encephalon consent package: full canonical text, four explicit affirmations, version/account-bound server acceptance, payment explanation, server document-distribution controls, and a real reporting channel.

The package's no-deploy limitation is superseded by the direct Founder deployment instruction. Do not change prices, providers, authentication, database schema/RLS, Cloudflare secrets/configuration, or unrelated modules. Missing rights evidence must never be migrated into a claim of verified permission. Previously downloaded external copies cannot be remotely recalled.

## Current milestone

Baseline checked against origin/main; tracked tree clean. All six ZIP documents extracted and inspected. Existing architecture uses authenticated Worker APIs and private R2 records; no existing copyright reporting contact was found in public UI. Inspect document/cache/payment flows before implementing guards.

## Tests and next action

No implementation tests run yet. Next: reuse private R2 storage and existing authorization, implement focused security/interaction tests, verify production bundle/dry-run, merge exact tested candidate, deploy via PowerShell Wrangler, verify live version and public assets. Founder performs final product QA; report any unverified acceptance scenarios explicitly.
