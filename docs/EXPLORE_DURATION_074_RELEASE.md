# Global demo duration 074

## Owner controls

System Maintainer has a Mode Demo card for the Administrator Utama. It accepts a number and a Menit/Jam selector with one-minute precision, from 1 minute through 24 hours. The upper bound matches the secure demo cookie's existing 24-hour lifetime. No default duration was changed by this release: absent stored settings still means five minutes.

The value is global for newly created demo sessions on that origin. Existing active sessions retain their stored expiration and duration, including when resumed through the start endpoint. The card states this explicitly. The server reads the configuration, snapshots duration into the Durable Object session, uses it both before and after initial seeding, schedules the absolute-expiry alarm and records the same expiry in the R2 cleanup index. Client-supplied start payload durations are ignored.

The global settings object uses conditional R2 writes with an expected revision. The same atomic record retains the latest 100 administrative change entries, with actor, time and before/after minutes. Read/parse failures fail closed. The public config endpoint exposes duration only; native maintainer authorization, founder-only permission and session-bound unlock protect changes. The request body is bounded to 2,000 bytes and only recognized fields/integer minute durations are accepted. Preview and production settings use separate keys.

Login displays the current server duration; a failed config request displays the neutral Durasi demo rather than a stale five-minute claim. Countdown uses H:MM:SS for hour-long sessions. The ending page has no fixed-duration claim. Existing expiry guards, isolated local data, deletion, upload limits and rate controls remain in place.

## Verification

- EXPLORE_SETTINGS_074_workerd.mjs passes with real Miniflare Durable Objects/SQLite/R2: default, public read, founder/unlock/origin denial, ignored forged client TTL, global two-hour sessions, existing-session continuity, CAS races, invalid durations/oversize input, 24-hour cookie/alarm alignment, one-minute index/expiry cleanup, corrupted settings failing closed, and preview/production separation.
- Existing EXPLORE_064_workerd.mjs passes: Finance, PDF, notes, lessons, AI, cross-session isolation, admin denial, encrypted private API keys and expiry cleanup remain functional with the unchanged default.
- EXPLORE_SETTINGS_074_browser.cjs passes at 320/390/768/1440: minute/hour/fractional-hour save and reload, dynamic public labels, invalid input, conflict recovery, denied/stale account protection, 44px controls, 200% text containment and hours countdown. It calls the real settings handler with a fixture authentication adapter; this is not a live founder login/unlock claim.
- Explicit mahasiswa production dry-run passed. Mobile/desktop screenshots were inspected.
- Release 073 auto-scroll and note-gesture source is retained; it was previously deployed and verified.

## Scoped design gate

Existing System Maintainer typography, paper/Finance palette and button identity are retained. ENERGY 1 / RHYTHM 1 / MOTION 1. This is an administrative form, with no new visual asset or decorative motion.

Hard Gate PASS: four-profile rendered tests cover real handlers, actionable controls, status feedback, invalid/permission/conflict states, native input/select/button keyboard behavior, 44px targets, visible focus and 200% reflow. No fake counts/testimonials or nonfunctional actions.
Purpose-Gate PASS: a dedicated Mode Demo card gives this global setting one owner; two equal desktop fields become a single mobile column, while the help text explains existing-session behavior before saving.
Liveliness PASS: the duration form is the focal point, whitespace separates scope from input/actions, and existing primary-button styling identifies Save.
Craftsmanship PASS: account changes discard stale responses, saves require a loaded revision, server permission/unlock remains decisive, and CAS conflicts require reload. Scoped boundary/focus colors reuse the already verified Arbor note controls (#758a7b and #087965); inherited text/action colors and existing theme identity are preserved. No shared stylesheet was redesigned.

## Publication completed 2026-10-27

Source commit: `6d84ed1e7b28bf9cb21e33045419d04b9f3e984f`, PR #118, branch `feat/demo-duration-074`, based on completed 073. All eleven changed blobs matched the workspace before deployment.

Preview Worker: `d46be4a6-86b9-48de-ba4d-4f710cf0baf1` at https://mahasiswa-explore-preview.arborvitae.workers.dev.
Production Worker: `97a2a5f5-ef07-4631-a9d1-14e5eac2704c` at https://mahasiswa.arborvitae.workers.dev.

Production deploy exited 0 with its existing three schedules, R2 vaults, Durable Objects, variables and secrets preserved through --keep-vars. The first attempt failed during an OAuth refresh network outage; the IPv4-first retry succeeded. No credentials were replaced and no global duration override was performed. Large dependencies use drive D; no user checkout was overwritten.

All 30 release assets matched source bytes in preview and production. The canonical production root returned HTTP 200 and matched the release index. Public GET /api/explore/config returned HTTP 200 and the unchanged five-minute default; anonymous /api/maintainer-explore returned HTTP 401. Preview's maintainer route fails closed with SERVER_CONFIG_MISSING/503 because no founder ID is configured there; production founder credentials were not copied into preview. Administrative saves were tested through the native settings handler with fixture authentication, not a live founder login.

A real public demo session was created on each origin, matched the configured 300-second duration, returned status HTTP 200 and was explicitly ended in finally cleanup. No AI/provider call or load test was performed.

At `2026-10-27T12:36:31.545Z`, a fresh mobile-sized production browser loaded Reader 073, showed the dynamic 5 menit label, found the new maintainer card hidden outside administrator access, initialized its Save handler and reported no page errors. An earlier smoke assertion had an incorrectly escaped digit pattern; correcting the assertion passed without application code changes.

The Loader.io verification URL still returns HTTP 200, text/plain and the exact original 41-byte token without redirect. Auto-scroll and NeuroScribe gesture assets from 073 remain included and byte-verified.

Reload the app, unlock System Maintainer through its existing administrator flow, then open Mode Demo. Enter the number/unit and save. This applies globally to new sessions; existing sessions retain their prior expiry. Default stays five minutes until changed by the founder. Documentation-only completion commits do not require another deploy.
