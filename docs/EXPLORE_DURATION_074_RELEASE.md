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

## Publication

Preview/production Worker UUIDs and direct asset/public-config/auth checks will be appended after publication. Deploy with the explicit configurations and --keep-vars --minify --no-upload-source-maps. Preserve bindings, secrets and cron schedules. No load test or live duration override is requested as part of deployment.
