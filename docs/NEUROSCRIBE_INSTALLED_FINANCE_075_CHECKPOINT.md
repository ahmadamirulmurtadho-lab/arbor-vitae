# Active 075 checkpoint: NeuroScribe window/recall, installed login and two-device Finance

Status: **INCOMPLETE / UNTESTED / NOT DEPLOYED**. The selected Windows execution environment disconnected during implementation on 2026-10-27. Node/terminal transport closed and environment tools were removed. GitHub remains available, so this checkpoint preserves work and evidence. No permission is missing: the founder has authorized implementation through preview and production.

Last verified production remains 074:
https://mahasiswa.arborvitae.workers.dev
Worker 97a2a5f5-ef07-4631-a9d1-14e5eac2704c.
Source 6d84ed1e7b28bf9cb21e33045419d04b9f3e984f; completion/base commit 17c7ada402d376a7c109a6a8f013aea96246d994; PR #118.
073 auto-scroll and gestures and all earlier work must remain included.

## Accepted scope

1. NeuroScribe floats ahead of the PDF. It can move to center/sides and resize horizontally/vertically from every edge and corner, like Companion. Click, wheel, touch and keyboard input within it must not trigger PDF navigation.
2. Recall belongs to each study session, directly below its note. Repeated Add question actions create independent expandable question/answer pairs. Context identifies that session title and manually entered page range. Existing notes, sources, Q&A, schedules, encryption, exports and source groups must survive.
3. Installed web/Chrome app restores an existing valid login directly to the service launcher, including token refresh. No bypass of rejected/revoked auth, payment/access checks, administrator unlock or Privacy Vault.
4. New user report: using the same account on two devices leaves Finance unavailable on one. The actual affected-device error is not yet supplied or reproduced. Do not treat a hypothesis as the root cause.
5. Continue through testing and deployment. Use drive D if C fills, without overwriting the user's D:\\arbor-vitae checkout.

## Included source work

The checkpoint includes the successful local window/CSS changes reconstructed against the same immutable base after transport loss. Exact local-byte readback is unavailable. It adds:
- all eight resize directions;
- opposite-edge clamping for west/north resizing at minimum dimensions;
- event propagation boundaries that retain native form defaults;
- Escape routed to the note Close action;
- a manual popover/top-layer enhancement with z-index fallback;
- shaped corner hit regions that avoid covering the Close button/form fields.

These changes are not fully integrated. In particular, wire closeCapture/reset to ArborNeuroScribeWindow.close(), preserve/reopen the popover correctly after fullscreen/reparenting, and add the Reader keyboard exclusion for #nsOverlay. The existing test's center click inside a 44px southeast box must be updated to the actual clipped corner target (e.g. right-6,bottom-6). Test actual pointer hit detection, not synthetic target dispatch. No cache version bump was made yet.

A subsequent patch that would add neuroscribe-questions.js and a three-way core Q&A merge failed when exec-server closed. Do not assume those files/functions exist locally. They are not included here.

## Recall implementation still needed

- Reuse one lazy Q&A component for selected-note editor, the expanded per-session content, and the floating draft beneath the body. Preserve legacy nsQuestion/nsAnswer/nsAddQuestion contracts for existing tests/callers where feasible; avoid duplicate IDs across surfaces.
- Read/write by explicit note ID and current owner, not whichever note happens to be selected. New floating captures use a local draft array until Save. Existing captures clone existing cards.
- Each pair edits only the changed field against current model state, so another view cannot overwrite a recently edited answer with an old value.
- Recall context derives from current session title and pageLabel of stored/manual source ranges. Include that context in practice, not just in the collection list.
- Preserve open state and lazy form creation. The current renderList runs after 200ms edits and on flush: it must not replace focused inline question controls, lose caret or discard typing. A focused session subtree can defer list rebuild; explicit choosing/search/account change must still work.
- Floating dirty checks and delayed-save equality checks must include Q&A. New pairs typed during a pending save must keep the draft open and reuse the same note ID.
- Merge concurrent Q&A against base/local/latest by card ID. Preserve simultaneous additions and divergent edits; do not silently overwrite or resurrect intentionally deleted unchanged pairs. Keep review scheduling and validated core limits.
- Do not merge different study-session bodies into one. Retain historical combined-source notes.
- Existing page-range capture currently appends changed page refs. If replacing the current session range, identify and update that exact primary ref while retaining unrelated/historical references.

## Installed login implementation still needed

Source inspection: app.js saveSession/loadSavedSession currently persist across windows only for trustedMeta matching the owner; otherwise credentials are sessionStorage-only. Startup already calls restoreSession -> getUser/refresh -> enterAuthenticatedLauncher. Reuse that verified route.

Proposed thin installed-session module:
- Detect display-mode standalone/minimal-ui or navigator.standalone, not a spoofable URL flag.
- Use a separate persistent key for installed auth so a normal browser tab's loadSavedSession cannot delete PWA credentials.
- Save only actual non-demo sessions. On Chrome appinstalled, capture an already verified current session for first app launch when available. A browser partition that does not share storage may require its first login; never fake authentication.
- Load into the existing restoreSession path and require server verification before showing account surfaces.
- clearSession/true logout must clear the installed key. Closing the app may preserve it.
- Preserve explicit forget-device behavior: a forgotten session must not silently reappear on the next background refresh; distinguish a fresh interactive login from refresh if an opt-out marker is needed.
- Keep auth persistence separate from trusted vault keys. Do not persist passwords, unlock secrets, private decrypted data or demo credentials.
- Existing transient-network recovery should retain saved credentials and retry verification; explicit auth rejection should clear them.
- Update policy copy in settings accurately. Current trusted-device warning contradicts true logout semantics; examine before changing. Preserve ordinary browser tab behavior.

Read Supabase skill c1/supabase and consulted official session docs/changelog. Markdown fetch was unsupported, HTML succeeded:
https://supabase.com/docs/guides/auth/sessions
https://supabase.com/changelog
No SDK/auth-server/RLS change has been implemented. Single-session enforcement is configurable in auth products; the project's actual setting has not been read. Do not assert that it is enabled or disabled.

## Finance evidence and pending investigation

Inspected public/assets/finance-sync.js, worker/connector/finance.js and finance-store.js:
- selectAllMany reads paginated batches and immediately throws REVISION_CONFLICT if another write changes revision between them. There is no bounded retry of the entire read snapshot. Reproduce with two isolated clients and prove a retry never mixes revisions or retries writes.
- initialize() checks status only at the start. Another device may finish initial migration while this one is preparing legacy data; a stale migration conflict could block opening an already enabled native store. Investigate safe re-checking of canonical status before/after competing activation. Preserve legacy data and server conflict detection.
- Important non-bug: frontend activate-empty is intentionally mapped by worker/connector/finance.js to FinanceStore enable-empty and sets legacy_checked_empty:true. Do NOT add a bogus missing-flag fix.
- Preserve owner identity checks, compare-and-swap writes, migration inventory verification, encrypted legacy recovery and ambiguous-write handling.
- Need the actual device error/status to distinguish auth rejection, missing legacy key, snapshot conflict, access gate or another failure. No live account financial contents were read.

## Required checks and publication

Read root AGENTS.md and apply existing anti-slop DURING direction. Keep Arbor identity, existing IDs/access contracts and ENERGY 1 / RHYTHM 1 / MOTION 1. Scoped design gate must pass. Existing skills/reference were loaded in the conversation.

Tests must include:
- native fullscreen and normal/modal readers; window moved center/left/right; all edges/corners including top; touch pinch and trackpad; textarea editing at sizes; no PDF page/zoom/scroll/close changes from note input; PDF outside remains usable;
- per-session inline/overlay Q&A add/edit/delete/collapse/reload, no autosave caret loss, title/page context, owner isolation, delayed save, concurrent tabs, backup/encryption/export;
- installed relaunch after closing a tab, expired-access-token refresh, revoked auth refusal, ordinary-tab separation, logout/forget, demo exclusion and service-launcher routing;
- two simultaneous account clients with consistent Finance snapshots, concurrent activation, account switching, writes not retried blindly;
- relevant existing notes/reader/auth/Finance/demo regressions and explicit production dry-run.

Workspace: C:\\Users\\Infinix\\Documents\\Codex\\2026-10-23\\new-chat-2\\arbor-build (complete source, no .git). Large node_modules is a junction to D:\\arbor-vitae\\node_modules. Do not overwrite that checkout. Old working Playwright is in sibling arbor-vitae/node_modules; headless shell chromium_headless_shell-1234 is available when host returns. New D Playwright expects a different Chromium unless executablePath is set.

After checks pass, snapshot exact source in GitHub, deploy explicit wrangler.explore-preview.jsonc then wrangler.mahasiswa.jsonc with --keep-vars --minify --no-upload-source-maps. Preserve all bindings/secrets/cron. Verify canonical root, release asset hashes, auth boundaries, demo config and exact Loader.io token before reporting success. GitHub's latest visible Actions run remains the older failed PR #115 run; no working replacement execution/deploy route has been established during this outage.
