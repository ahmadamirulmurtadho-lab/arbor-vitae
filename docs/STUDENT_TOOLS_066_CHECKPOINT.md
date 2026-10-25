# Student Tools 066 interrupted-work checkpoint

Date: 25 October 2026 (Asia/Jakarta). Founder approved the official-integration plan with “acc.mulai”.

## Deployment status

NO 066 preview deployment was started. NO Student Tools production deployment is authorized by the supplied specification. The existing preview remains at the earlier 065 release. Do not present this branch as a deployable finished bundle.

The selected Windows environment disconnected during a follow-up functional browser test. Filesystem and execution access are currently unavailable. This GitHub checkpoint preserves the new API and integration modules from the applied edit contents. The frontend search expression was normalized from an equivalent template string to concatenation while preserving the checkpoint text; reconcile against the workspace and rerun tests before deployment.

## Source on the disconnected workstation

Workspace:
C:\Users\Infinix\Documents\Codex\2026-10-23\new-chat-2

Build source: arbor-build (complete archive-based checkout, no .git).
Do not deploy arbor-integrated (partial tree). Do not overwrite D:\arbor-vitae.

Applied files requiring full synchronization when the environment reconnects:

- worker/student-tools.js (checkpointed here)
- public/assets/student-tools/integration.js (checkpointed here)
- worker/index.js (new authenticated route, Learning access check)
- worker/explore.js (new expiring demo route and rate reservation)
- public/assets/app.js (new requestStudentTools bridge)
- public/index.html (integration loader and asset version bumps)
- public/assets/arbor-portal.js (preserve active tools view on show)
- public/_headers (two exact embed origins in frame-src)
- public/assets/student-tools/catalog.json
- public/assets/student-tools/student-tools.css
- nine official logo image files in public/assets/student-tools
- tests/STUDENT_TOOLS_066.mjs
- tests/STUDENT_TOOLS_066_browser.cjs
- scripts/configure-student-tools-preview.ps1
- docs/STUDENT_TOOLS_066_INTEGRATION.md

The logos and the supporting files are not yet in this checkpoint tree. Recover them from the existing Windows workspace, do not fabricate or replace official logos.

## Applied wiring

1. worker/index.js imports handleStudentTools and reserveStudentTools from ./student-tools.js. Immediately after the existing handleExplore interception:
   - call handleStudentTools;
   - authorize through authenticatedRequestUser;
   - resolveAuthenticatedAccess with repairNewAccount:false;
   - require access.services.learning.allowed === true;
   - reserve through reserveStudentTools(env, authenticated user ID);
   - return a non-null response.

2. worker/explore.js imports handleStudentTools. In ArborExploreSession.dispatch, before other route handling, /api/student-tools/* uses the existing already-authorized session user. The rate record student-tools-usage stores count and last timestamp in the expiring Durable Object, with count >= 20 and a five-second spacing rejection. It never stores text. Existing authorization runs again after dispatch; expiry still wins.

3. ACMS_APP_BRIDGE gets:
   requestStudentTools(path,options={}) with an exact allowlist:
   /api/student-tools/status, /api/student-tools/process.
   Use existing requestAIMaintainer(path,{...options,unlockToken:'',expectedUserId:state.user?.id||''}).

4. ArborPortal.show now preserves a currently active toolsView when history.state.arborStudentTools055 is set; it still calls renderMusic. Existing hide/reset contracts remain.

5. index.html loads /assets/student-tools/integration.js?v=066, student-tools.css?v=066, arbor-portal.js?v=066, and app.js?v=ARBOR-STUDENT-066-PREVIEW. Preserve all existing unrelated query parameters.

6. CSP only adds https://embed.diagrams.net and https://embed.molview.org to the existing frame-src allowlist. Do not relax script-src, frame-ancestors, auth, or provider headers.

7. Catalog integration modes:
   student-1 PDF24 Tools: pdf24-widget
   student-3 LanguageTool: languagetool
   student-4 DeepL: deepl
   student-6 diagrams.net: drawio
   student-9 MolView: molview
   Keep IDs/order/official URLs/logos and four other existing services. All functional compatibility remains PARTIAL until completion.

## Verified results before disconnection

- 52 tests passed in work/student066-tests.log (exit 0): new API cases plus connector security, native transport, workerd validators, admin curation and provider-choice regression.
- Follow-up tests/STUDENT_TOOLS_066.mjs: 10 tests passed, including actual ArborExploreSession dispatch, invalid token denial and expiry 410. These overlap the earlier run; do not sum 52 + 10.
- Wrangler preview dry-run exit 0. 6099 public files, worker gzip approximately 3761 KiB. This was before the final small Learning-access and demo-limit edits; rerun after reconciliation.
- Local browser test overlays local edited assets onto the existing preview in a fresh isolated demo; this was NOT a deployed preview test.
- Nine original logos, exact service order, 320/390/768/1440 widths, two/three columns, no document overflow, and deterministic ArborPortal.show preservation passed.
- LanguageTool and DeepL correctly showed “API ... belum dikonfigurasi oleh administrator” and disabled processing. These tests used an explicit missing-key status fixture. No real provider credential, translation or proofreading success is claimed.
- diagrams.net official editor initialized; fixture .drawio imported, its labelled diagram rendered, and downloaded XML preserved the fixture label.
- A later small change requests an explicit export/xml message for the header download so the latest editor state is captured. This final change still requires the follow-up browser verification.
- PDF24 official widget signalled ready. Two generated non-sensitive one-page PDFs were accepted into its upload inputs and filenames appeared. Final uploaded/merged/downloaded PDF correctness was not established.
- MolView iframe and canvases attached, but the inspected model was still loading and Model.data.mol was empty. Do not call molecular rendering verified.
- No external popup occurred in the completed local browser run.

Default headless User-Agent received empty 403 responses from the diagrams.net endpoint. The browser test using an explicit desktop Chrome profile initialized the official editor successfully. No application-side User-Agent spoofing, security-header stripping or website proxy was introduced.

## Last operation with unknown outcome

functions.wait cell 47 attempted:
- update browser test to await PDF24 upload completion and request merge;
- await MolView Model.data.mol length > 100 and Model.GLmol.ready;
- start another isolated browser run.

The call failed with exec-server transport disconnected and recovery timed out. Do not assume the edits or process completed. Inspect work/student066-browser-local4.log and its exit marker after reconnecting.

Prior logs:
work/student066-browser-local3.log (completed exit 0 with explicitly partial PDF/MolView coverage)
work/student066-browser-local2.log (headless handshake timeout)
work/embed066-probe.log (headless 403)
work/student066-tests2.log (10 test pass)
work/student066-dryrun.log (exit 0)
work/student066-pdf24.png and work/student066-final.png

## API configuration

No DeepL or LanguageTool API keys have been provisioned or verified.

Required Cloudflare secrets:
DEEPL_API_KEY
LANGUAGETOOL_USERNAME
LANGUAGETOOL_API_KEY

DeepL defaults to api-free.deepl.com; AV_DEEPL_PLAN=pro selects api.deepl.com. Only use LanguageTool commercial API credentials that permit the intended usage; the restricted public free endpoint is not used for automated application traffic.

The local PowerShell helper only targets mahasiswa-explore-preview and invokes Wrangler secret put interactively. Do not place values in source, logs, chat or CLI arguments. Do not rotate the existing provider vault master key.

## Next steps

1. Reconcile this checkpoint with the original workspace files, synchronize all remaining supporting code/tests/logos.
2. Finish actual PDF24 merge/download validation and MolView molecular model rendering; investigate actual provider failures without weakening their policies.
3. Rerun new API and affected regression tests, PDF.js pinned-runtime verification, and preview dry-run.
4. Deploy ONLY wrangler.explore-preview.jsonc with --keep-vars; record Worker version and post-deploy functional tests.
5. Provision API secrets through owner-controlled configuration when available; verify both live provider flows separately.
6. Keep Student Tools out of production until the separate required Founder authorization.
