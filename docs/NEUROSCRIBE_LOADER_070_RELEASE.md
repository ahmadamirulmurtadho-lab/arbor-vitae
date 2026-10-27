# NeuroScribe mobile and Loader.io 070

This release includes all Student Tools 069 work described in STUDENT_TOOLS_069_RELEASE.md; no unfinished catalog work was skipped for this follow-up.

## Mobile notes

The previous capture host searched only for a native dialog or role=dialog. The actual PDF Reader is a section without role=dialog and requests native fullscreen on that section. Capture could therefore append outside the fullscreen element. Capture now uses the active native dialog, the containing fullscreen element, or the Reader itself before falling back to document.body. Reopening the same draft reparents it rather than returning early to a hidden host. Closing the Reader preserves the floating draft in the document body.

The visible minus, plus, maximize and resize icons are removed. The title drags the window; two-finger pinch changes its dimensions; frame edges/corner can be dragged. Keyboard users move with arrow keys on the title and resize with Alt+arrow. Single-finger input and scrolling are left alone. Only an actual two-finger pinch cancels native touch processing. Geometry is written at most once per animation frame and clamped to the visual viewport. Inputs are at least 16px to avoid mobile focus zoom. The small viewport retains a scrollable editor; the minimum height accounts for its header/footer.

The new browser regression uses a touch-enabled mobile context, real CDP touch events, native fullscreen and a native dialog. Passed: tap/type, pinch smaller/larger, unchanged page zoom, reduced viewport representing an open keyboard, continuing after Reader close, saving one consolidated source note, and writing inside a native modal. Earlier offline/save/sync/owner-isolation tests also passed. This does not claim a hardware-device or OS keyboard test; the exact hang on the user's device was not reproduced.

Five Encephalon browser regressions now pass. The butterfly uses the real local image src directly, so it does not depend on a missing lazy-loader in standalone contexts. It remains visible/disabled for non-admin users. The scoped Lessons browser test passes with the same visible/disabled expectation.

## Loader.io

PR #115: https://github.com/ahmadamirulmurtadho-lab/arbor-vitae/pull/115

Source head d5ed140e97cb8682bbd1e82ae7a962566d356773 adds exactly one file, with no newline. Merged into main as 45b5dfa95431d95342326565a14cc89b3fe9413e using the expected PR head and founder authorization.

File: public/loaderio-3be80543fb4b4402e50964f2d3e4d24c.txt

Exact 41-byte UTF-8 body: loaderio-3be80543fb4b4402e50964f2d3e4d24c

Actions run 40465969095, attempt 2: QA Gate job 122062110952 failed in three seconds with no recorded steps and runner_id 0; Deploy Production was skipped. The dedicated job-log endpoint returned 404 BlobNotFound. No code/test/billing explanation can be established from that evidence. The inherited main workflow points LIVE_URL at acms-companion-neon-preview.acmsreports.workers.dev and invokes default wrangler deploy. It is not proof of routing for mahasiswa.arborvitae.workers.dev.

The authorized alternative is the existing authenticated Wrangler CLI, with explicit wrangler.mahasiswa.jsonc (name mahasiswa, workers_dev true, the production R2/DO bindings and schedules) and --keep-vars. The deployed 068 asset markers and Cloudflare deployment history are checked before updating. Preview uses wrangler.explore-preview.jsonc. No login, API key insertion, schema migration or user data mutation is needed for the public verification file.

Publication remains pending until recorded below. Success requires direct unauthenticated GET of the production token URL returning HTTP 200, text/plain and exact body, without redirects to the application/login. A successful Loader.io ownership check is separate from this endpoint check; the founder can then press Memeriksa. No load/stress test is started by this work.
