# Thalamus 041: curated medical knowledge gateway

Status: development candidate, not yet merged or deployed.

## Baseline and scope

- Starting `main`: `b4ee7b9a3550e3a4220ce42069a5a65a447d969a`.
- Branch: `feature/thalamus-medical-resources-041`.
- Previous production rollback SHA must be rechecked immediately before merge and deployment.
- No database schema, RLS, Auth, Cloudflare environment, PDF reader, or existing Learning block changes are required. Thalamus uses the existing private `ACMS_USER_ASSETS` R2 binding for the shared catalog and per-account favorites. R2 is object storage, not browser memory.
- Its section is independent of the FM/CnD/DST selector and retains existing Learning history, access, and navigation contracts.

## Published seed

The four initial resource IDs are stable and merge into an existing catalog without duplicating records. Subsequent admin edits and user favorites survive catalog updates. All URLs were checked against official organization pages on 2026-10-10:

| ID | Organization | URL | Access |
| --- | --- | --- | --- |
| `esc-chat` | European Society of Cardiology | https://www.escardio.org/guidelines/clinical-practice-guidelines/esc-chat/ | Login Required; free status not asserted |
| `asco-guidelines-assistant` | American Society of Clinical Oncology | https://www.asco.org/practice-patients/guidelines/assistant | Membership Required |
| `eano-guidelines` | European Association of Neuro-Oncology | https://www.eano.eu/publications/eano-guidelines/ | Access Varies |
| `ean-guidelines` | European Academy of Neurology | https://www.ean.org/research/ean-guidelines | Access Varies |

Official pages were accessible through web verification. Their own access terms still govern each destination. Organization-specific logos and favicon reuse rights were not established, so the first version uses local specialty icons as honest fallbacks and does not relax `img-src` CSP.

## Architecture

- `worker/thalamus.js` validates HTTPS public hostnames, resource metadata, category IDs, and stable resource IDs. It keeps the catalog and user favorites under private R2 keys. It records a private catalog mutation audit with a pseudonymous actor hash and no source URL.
- `worker/index.js` applies existing Supabase session verification and Arbor Vitae access gates. Catalog writes require server-side `learning.manage`. Favorite routes derive the account ID from the verified session and enforce same-origin mutations. Users see only published entries.
- `public/assets/thalamus.js` renders search, configurable categories, favorites-first sections, resource details, offline metadata, and an admin editor. Account-scoped browser cache preserves metadata and pending favorite changes while offline; it resynchronizes when connectivity returns.
- Smart Mode and External Browser use an HTTPS link in a new tab with `noopener noreferrer` and no referrer. If an existing Android `ArborAndroid.openCustomTab` bridge is available, Smart/Prefer In-App use it; otherwise they fall back to a new tab. No iframe domain is currently approved. The native APK bridge has not been verified on a device.
- The existing CSP remains unchanged. External websites never receive Arbor Vitae access tokens or a private source locator.

## Verification and limitations

Local checks executed so far:

- `node --check` on Worker and frontend changes: PASS.
- `node --test tests/THALAMUS_041_runtime.mjs`: 6 PASS.
- `node --test tests/THALAMUS_041_worker.mjs`: 4 PASS.
- `tests/THALAMUS_041_browser.cjs`: catalog, search, categories, favorites, restart/offline cache, detail, and 360/390/desktop layout PASS in Chromium fixture.
- Updated Learning Dashboard 016 full Chromium regression: 244 checks PASS across 360, 390, 430, 768, 1024, and 1440 px. The six-card navigation is balanced at each breakpoint.
- Local Wrangler production dry-run: PASS. Local visual fixture screenshots inspected at 390 and 1280 px; no horizontal overflow or unreadable cards observed.

The first PR CI run #449 and Document Reader benchmark #272 failed for two independently diagnosed reasons: the Learning browser harness still expected five module cards, and GitHub refused `actions/upload-artifact` with `Artifact storage quota has been hit` despite the preceding storage cleanup. The Learning assertion now expects the six actual modules and checks the Thalamus card. The three workflows now verify and publish a SHA-256 manifest of generated `qa-local` evidence in the job log and GitHub job summary. All test commands and assertions remain in place. Binary screenshot/artifact retention is unavailable until GitHub recalculates Actions storage usage; the manifest and workflow logs keep a reviewable record without creating new artifact objects.

Still required before merge: full CI on the exact PR head, visual/mobile review, and existing Learning/Finance/Companion regressions. Wrangler production dry-run has passed locally. After merge: exact `main` CI, deployment via existing pipeline, and authenticated production smoke. The first release does not embed third-party sites or bypass subscriptions. Local-first catalog requires one successful authenticated online load before offline availability on a new device. Concurrent favorite edits across multiple devices may resolve by last completed write; this can be improved separately if evidence shows conflict. The existing Learning shell uses a light content surface across app themes; Thalamus follows that shell rather than inventing a conflicting dark palette.

## Continuation

1. Confirm the updated full Learning browser regression completes at every width.
2. Push the follow-up commit to PR #93 and confirm the exact PR head passes all required CI jobs.
3. Merge only that SHA; verify exact `main` QA and Cloudflare deployment.
4. Perform focused authenticated production smoke without exposing credentials.
