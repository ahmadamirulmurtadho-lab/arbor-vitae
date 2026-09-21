# Learning Dashboard 016

Date: 2026-09-21. Build: ARBOR-VITAE-LEARNING-DASHBOARD-016-20260921.
Baseline: `44430e6cf1cbc10bb98a026d846033daa818afc5` (HOTFIX AUTH-POSTLOGIN-015).
Branch: `feature/learning-dashboard-016`.

## Source audit and decisions

Audited current main's AGENTS, release/state/manifest records, package and Wrangler config, CI workflow, index, app, launcher/Learning CSS, auth/access/registration/history/Learning/Finance harnesses, Worker access status and Learning activation handlers. PR #9's `AGENTS.md` and `docs/ARBOR_VITAE_LEARNING_UI_REFERENCE.md` were read and integrated from `22cd842637ad7f843f5ac608827cf5f53b45fdea` before implementation.

Actual main requires authentication and active ecosystem access for Learning. Older 009–011 documents and the 011 browser script describe public Learning and a blue hero; those are superseded, not reasons to weaken current gates. Founder requires five module identities, a compact workspace, one existing session, and a separately exclusive Ruang Sinaps. Area Bimbel and NeuroMetric remain guarded children of Sinaps. The new NeuroMetric dashboard entry is a shortcut through that same guard.

Reference inspected: <https://github.com/ruang-belajar/ruang-belajar.github.io>. Its actual index uses a compact icon/card grid with three mobile columns and five desktop columns. Its assets include Tailwind compiled CSS, Flowbite and Font Awesome. It is a community reference, not official Ruangguru code or a partnership.

## Implementation and ownership

| File | Ownership / change |
| --- | --- |
| `public/index.html` | Existing independent Learning surface, five semantic module buttons, H1/H2 hierarchy, prepared library/media workspaces, honest NeuroScribe and NeuroMetric availability states. |
| `public/assets/arbor-learning-dashboard.css` | One scoped Learning/activation stylesheet; native green tokens, icon-first cards, focus, touch targets and reduced motion. |
| `public/assets/arbor-vitae-launcher.css` | Removes only superseded Learning Experience 011 overrides; launcher styles remain intact. |
| `public/assets/app.js` | Existing panel map, section whitelist and history remain canonical; adds NeuroScribe and accessible focus, guarded NeuroMetric parent history, preserves Sinaps activation history. |
| `tests/ARBOR_VITAE_LEARNING_EXPERIENCE_011_harness.mjs` | Successor deterministic contracts, including new section and nested back behavior. |
| `tests/ARBOR_VITAE_LEARNING_DASHBOARD_016_browser.cjs` | Current browser regression successor to the obsolete public/blue 011 browser script. |
| `.github/workflows/arbor-vitae-ci-cd.yml` | Keeps existing gates; adds isolated Playwright browser QA and artifact capture; strengthens deployed Learning asset smoke. |
| `AGENTS.md`, reference guide, release/state/manifest files | Integrates PR #9 guidance and labels stale release snapshots as historical. |

No new framework, production dependency, service, backend library, provider, auth system, database, RLS, hosting or Finance UI change. All existing IDs listed in the Founder request and `data-learning-section` remain. NeuroScribe uses `learningMenuNeuroScribe`, `learningNeuroScribePanel`, and `neuroscribe`. Its panel explicitly says the editor is unavailable; it does not pretend to save notes. Library and visual content likewise do not invent books, media or progress.

### Navigation defect found during QA

Opening Sinaps activation previously replaced the Sinaps history entry. Returning to Learning could overwrite Home, causing Beranda to leave Learning. `recordServiceNavigation` now pushes only for Learning -> Learning activation. Browser regression covers invalid token, successful activation, return, Beranda and browser history. Direct NeuroMetric navigation inserts its existing Sinaps parent so Back stays hierarchical. Other service routing is unchanged.

## License

Native HTML/CSS/JavaScript rewrite using Arbor Vitae's existing SVG patterns and assets. No substantial reference source, compiled CSS, third-party font or package was copied. Reference MIT notice inspected: copyright 2018 Dinesh Pandiyan. Layout inspiration is acknowledged above; no copied source requires an added license notice. Existing repository licenses remain intact. No Ruangguru branding is used.

## QA evidence at authoring

- All 11 current core CI harnesses PASS locally: anti-slop governance, auth/access/launcher, Finance Planning 001/002/003, registration, hierarchical back, Learning, equity snapshot, Treasury header and Treasury heading.
- Learning deterministic successor: 19/19 PASS; auth/access/launcher: 17/17 PASS.
- All 12 existing CI JavaScript syntax checks PASS; Wrangler production dry-run PASS.
- Browser: 180 checks PASS across 360, 390, 430, 768, 1024 and 1440 px. Each width tests login failure/success/logout, subscriber/admin/inactive/restored access, expired and unavailable access fail-closed, launcher/Finance entry, all modules, locked/unlocked Sinaps and token activation, Bimbel, NeuroMetric, Home, hierarchical/browser back, refresh, keyboard, focus, unique IDs, independent DOM boundaries, overflow/touch targets and uncaught runtime errors.
- Column counts: 2 at 360; 3 at 390/430; 4 at 768; 5 at 1024/1440. Two at 360 is deliberate to preserve module-name readability.
- Visual inspection: compact module cards, readable labels, green identity and unobstructed actions. Muted text has 5.87:1 contrast against the Learning background; control border has 3.43:1 against white. Focus and reduced-motion styles are scoped.
- Browser auth/API/session/token responses are fixtures. Privacy Vault and Finance data loading are stubbed to test entry without reading or changing customer data. This does not establish live account authentication, live token consumption or real Finance transactions.
- Local checkout is partial: inherited anime/audio/rain media are absent locally, so their local 404s are recorded separately. Learning CSS, JavaScript, logo and inline module icons are available. CI runs against a full checkout and uploads screenshots, check records and missing-asset records.

### Anti-slop delivery gate

DURING mode; ENERGY 1 / RHYTHM 1 / MOTION 1. Founder explicitly requests an equal module card grid, so generic advice against repeated cards does not override it. Five cards represent five peer entry points, not decorative feature marketing. Copy is short and availability is honest. Layout has 44px-or-larger interactive targets, native buttons, aria-current, heading focus, visible keyboard outlines, opaque calm surfaces, no heavy gradients or new motion. Canonical owners are in the table above; no duplicate router or styling authority is introduced. Maintenance assessment: GREEN, confidence HIGH for the scoped change. Runtime release gates remain required.

## Release procedure and production limits

Founder explicitly authorized PR, merge after green CI, existing Cloudflare auto-deploy and production smoke. This committed document records pre-merge evidence; the exact PR head and merge commit's Actions run provide release status and immutable logs. Do not read a candidate document as proof of deployment.

Production smoke checks the endpoint, Arbor Vitae and NeuroScribe markup, release CSS reference, served CSS and JavaScript markers, and deployed JavaScript syntax. Public browser validation checks actual login rendering and runtime errors. No live user password or exclusive token is requested or consumed.

## Rollback

Revert the Learning PR's merge commit with `git revert -m 1 <learning-merge-sha>`, push the reviewed revert through the same green CI/deploy gate, and repeat production smoke. Its first parent must be `44430e6cf1cbc10bb98a026d846033daa818afc5` unless main advanced before merge. Do not reset main or restore an old ZIP; reverting preserves subsequent work. No database rollback is needed because no database changes are included.

## Changelog

- Replace the large Learning hero with a compact five-module dashboard.
- Add NeuroScribe navigation and honest content availability states.
- Prepare Encephalon and Area 17 workspace layouts without adding content providers.
- Preserve exclusive Sinaps, Bimbel and NeuroMetric gates and fix activation/back history.
- Add six-width browser regression and deployed Learning asset verification.
