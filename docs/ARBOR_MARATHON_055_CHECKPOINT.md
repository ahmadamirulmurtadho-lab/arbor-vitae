# Arbor Vitae Marathon 055

Prepared build: `ARBOR-PORTAL-RECOVERY-055-RC1`. Work package: `ARBOR-MARATHON-055`. Date: 2026-10-20 WIB. Baseline: `db110f15f473366b2b1c0dca156cbe2a1faad138`, including the verified 054 deployment receipt. This integrates the three approved prompts; it does not replace the catalog, PDF engine, class namespaces, Finance services, native RBAC, or Supabase Auth.

## Implemented

Deployment handoff update: this release and its limited UI addition were integrated into `ARBOR-PDF-CACHE-RECOVERY-056-RC1`, successfully deployed through the Founder's Windows PowerShell/Wrangler workflow at source `0be6efd0d79488f258c7dae223dd64bb13f88879`. Version `0e1a7f73-37d8-4231-a90a-d00f7a207795`, deployment `07e7ea18-ce13-474e-a8ee-a6167b33e917`, build 056 and all 42 assets are verified. See the newer [reader/cache recovery checkpoint](PDF_CACHE_RECOVERY_056_CHECKPOINT.md) for the receipt and remaining authenticated production acceptance. The 055 results below remain historical implementation evidence; the cloud environment itself did not perform a deployment.

### Materials and Home

- HTML opens in a dialog covering the entire viewport, with the cat loader, file title, close control, and a top-right `⋮` menu. Native browser fullscreen is requested when the browser permits it; the full-viewport layout remains available when native fullscreen is denied. Closing releases only fullscreen acquired by this flow.
- `Edit` and `Simpan offline` are in the file menu for lessons. Edit is rendered only when the canonical class catalog grants management; the existing authenticated admin endpoints still enforce permission. HTML download uses the same destination picker/streaming helper from cards and file menus, with visible progress and a byte-identical browser fallback; PDF offline storage and stabilo continue through the canonical reader/OPFS/IndexedDB engine. Card downloads before opening remain available.
- The Learning account/avatar/subject-search hero is visible only in Home. It is hidden in lessons and every other Learning section. Existing block/subject separation, consent, history, and module IDs remain intact.

### Limited UI addition before deployment

- General Library uses CSS `line-clamp: 2` with the WebKit fallback. A text button below the description switches between `Baca selengkapnya` and `Tampilkan lebih sedikit`; short descriptions that already fit do not gain an inactive control. Expansion reveals the same original text node, without rewriting, shortening, saving, or requesting different content.
- The 220 ms height animation is limited to this description. Reduced motion disables it. Repeated toggles, resize/font changes, delayed presentation loading, unbroken words and admin inline editing are covered. Focusing the existing admin description editor expands it so the full draft remains accessible. Native save/cancel permissions and behavior remain intact.
- The login mobile anchor retains `top:48px`, `right:0`, its 134×200 box and native drag transforms. Only the image accepts pointer events again, with the existing native touch/drag controller; the surrounding overlay remains transparent to interaction. The portal, Learning and Finance characters are unchanged.
- No backend, original description/policy text, consent version, catalog data, PDF engine or administrator authorization is changed by this addition. Cache keys for the changed CSS, presentation module and anime loader are refreshed. Deployment additionally verifies the mobile anchor and runtime loader hashes/MIME; the existing asset checks still cover the catalog CSS and description module.

### Service selection ZIP

- Verified the supplied archive checksums before use. Production uses the supplied optimized desktop/mobile backgrounds and two icon assets, separate portal hitboxes and DOM labels, and restored transparent 4×2 character turn sheets. The baked checkerboard and flattened reference layouts are not served. See `PORTAL_055_ASSET_PROVENANCE.json` for actual hashes, dimensions, and restoration provenance.
- Teal opens the existing Learning route; pink opens the existing Finance route. Both still execute the native access checks. Short horizontal drags rotate eight 45-degree frames; a 300 ms hold enters movement mode. Invalid drops return the character. Valid drops navigate once after the character reaches zero opacity. Reduced motion and keyboard service buttons are supported.
- Student Tools is a separate briefcase entry, containing its icon, title, “Dalam Pengembangan”, and Back. It adds no third service portal or fabricated tools.
- Musik Universal uses the existing `settings-music.js` Audio instance, native `/api/shared-music` catalog and file authorization. The panel exposes authorized titles, selection, play/pause, volume, next/previous, auto-next, repeat-all, repeat-one, and shuffle. It retains playback across SPA navigation. Latest selection wins asynchronous stream races. Preferences contain IDs/settings, not private stream URLs. Browser autoplay and native feature pauses remain enforced.
- Retired Neon/Museum selections resolve to Senja/theme on read; remaining themes and custom backgrounds remain available. Removed the exclusive `public/assets/acms-background.jpg` and its active references. Historical Git baseline preserves the original. Shared Anime contrast styles and the unrelated Neon database are retained. No remote R2 object was deleted; remote exclusivity/deletion is unverified. See `PORTAL_055_RETIREMENT.json`.

### Recovery Key: root cause and correction

The old registration continuation explicitly signed out the newly created session and returned to Login. It never issued or displayed a Recovery Key. `privacy-vault.js` is now a read-only compatibility layer for historical ciphertext and does not create new Vault keys. The existing recovery bridge could verify historical AES-GCM Vault proofs but had no issuance path for newly registered accounts. This is source evidence; no production user's key was read or changed.

The native self-registration endpoint now sets a server-controlled `app_metadata.recovery_key_onboarding = "055"` marker on newly created accounts. After verified account creation, the same authenticated session enters a dedicated recovery screen before payment. Restored sessions and future login use the same check. Old accounts retain their existing recovery behavior and are not silently migrated or given a second Vault.

Read-only inspection of the existing Neon Vault schema confirmed that its v1 wrapping/verification fields are required; no user Vault rows or plaintext keys were read or modified.

The existing recovery bridge supports a v2 account-recovery format in the existing R2 binding at `__auth/recovery-key/<verified-user-id>.json`. It generates 32 random bytes using `crypto.getRandomValues` and stores only a salted, user-bound, domain-separated SHA-256 verifier, revision, timestamps, and lifecycle state. It does not create a fake legacy DEK or write plaintext into the Vault database. Historical encrypted Vault proof remains supported when no v2 record exists. An existing v2 record prevents fallback to an older key.

`GET /api/auth/recovery-key` returns status only. Authenticated POST actions issue once, acknowledge the exact revision, or regenerate after fresh password reauthentication for the same verified identity. Conditional R2 writes prevent concurrent issuance, stale ACKs, double claims, and stale-owner writes. Regeneration invalidates the previous verifier. A definitive Auth rejection releases only the matching recovery fence; an ambiguous password update remains fenced for official support reconciliation rather than risking another password write. A successful v2 proof consumes the key. The owner must reauthenticate and create a replacement after recovery.

The screen supports local clipboard copy and local TXT download (`Arbor-Vitae-Recovery-Key.txt`), with no password/session token in the file. It keeps plaintext in memory only. Refresh cannot retrieve the old plaintext. Page-hide wipes the display and in-memory key; restoring a back/forward-cached page rechecks status instead of resurrecting the secret. A lost issuance response is reconciled through status and offers explicit password-authenticated replacement. Payment continuation requires the saved-key checkbox and server ACK. The payment-proof endpoint independently checks ACK for eligible new accounts. Key issuance never activates a subscription or modifies an access entitlement.

Session-only status/issuance/ACK/regeneration uses the existing publishable-key identity verification contract; legacy login does not gain a dependency on an administrator credential. Self-registration and actual password reset still require the existing server admin credential.

Same-origin checks, bounded streaming JSON, verified Supabase identity, native suspension policy, Supabase bans, persistent account/IP rate counters, and no-store responses apply. Neither an ordinary profile response nor the AI Connector tool registry returns the key. The frontend never sends it to AI. No new bucket, binding, secret, SQL migration, dependency upgrade, cron, billing or plan change is required.

## Verification

All provider/Auth behavior below is fixture behavior unless explicitly described as a public production read.

- Canonical backend gate: **85 tests passed**, including actual local workerd/R2, the exact **200 MiB** lesson upload/readback and oversize rejection, native RBAC, consent, cover/import reliability, and the new recovery tests. The updated recovery workerd test additionally checks persistent rate enforcement across Worker isolate restart.
- New recovery unit coverage: 256-bit issuance, verifier-only storage, once-only delivery, revision ACK, competing issuance/claims, safe regeneration, cross-account rejection, consumed-key reuse rejection, stale-owner rejection, and real legacy Vault cryptographic proof compatibility.
- New recovery browser cases: **2 passed**, using the actual application registration form and native recovery handlers against a fixture Auth provider. Both normal and lost-response paths exercise copy, TXT download, saved-key confirmation, payment ordering, refresh, password-authenticated replacement, account uniqueness, no plaintext browser persistence, and mobile layout.
- Lesson browser cases: **8 passed**, including both original supplied SOCA HTML files, interactive behavior under the actual CSP, full-viewport bounds and file menu, PDF download before opening, offline highlights, covers, and class/account isolation. The upload/browser roundtrip remains byte-identical.
- Native login/connector/browser cases: **2 passed** including the new native touch-drag subtest. The full application covers portal geometry, theme isolation, retired selectors, Home-only hero, lesson/Area 17 navigation, native Back/logout and separate connector OAuth consent. Mobile login checks both characters at widths 320, 390 and 768, the unchanged anchor, drag bounds and clickable email form.
- Portal/music browser case: **1 passed** at 360×800, 390×844, 768×1024, 1366×768 and 1920×1080, including drag cancellation, eight rotation frames, disappearance-before-navigation, Student Tools Back and one shared audio instance/selection races. Media events/catalog are fixtures; this is not proof of live production playlist playback.
- Encephalon/cover/worker recovery browser cases: **11 passed** across this work package, including two added description cases. The latest UI pass reran all **5** presentation browser cases, both native login cases, portal/music, both recovery cases and all eight lesson cases (**18 browser cases**, fixture providers). Description coverage includes widths 320, 390, 768, 1024 and 1440 with both motion preferences, keyboard expansion, rapid toggles, resize, exact-text readback, admin editing/cancel, unchanged user permissions and no writes from toggling. The six unchanged cover/worker browser cases passed earlier in this work package. Existing reader: **71 checks passed** earlier; pinned PDF.js SHA integrity is unchanged and reverified.
- PowerShell deployment fixtures: **52 passed**, including runtime build mismatch and stale portal/recovery/music rejection plus stale description CSS/JS, mobile anchor and loader rejection. These do not contact Cloudflare.
- JavaScript syntax, Git whitespace, and production Wrangler dry-run passed. No separate repository lint or TypeScript typecheck command exists; Node syntax and the actual Wrangler/esbuild bundle validate this JavaScript project. Final dry-run sizes are recorded in the release evidence JSON.

Android/iOS hardware and Safari have not been exercised. Automated Auth and Drive responses are fixtures. No production account was created, no production recovery key was rotated, and no authenticated live provider PDF or private Finance playlist acceptance is claimed. Supabase global sign-out revokes refresh sessions; already issued JWTs retain the Auth provider's normal expiry semantics. Ambiguous password writes require official reconciliation; the implementation does not automatically clear their fence.

## Production and Windows handoff

Last authenticated production receipt (provided by the Founder):

- URL: `https://mahasiswa.arborvitae.workers.dev`
- Version: `16132002-6960-4001-a048-c9de2b6973c9`
- Deployment: `b2aa1c24-63ac-4f3d-946f-8c10102c2773`
- Source: `006bb577a1aa39bf48af9ee39416b3debfc74ab7`
- Public `/api/version` was read during this task with HTTP 200 and still reported `ARBOR-LESSON-OFFLINE-054-RC1`.

The managed cloud credential was marked configured, but actual PowerShell Cloudflare settings preflight returned error **10000 Authentication error**. No production deployment was attempted past that failed guard. The fresh active version/deployment/source cannot be reauthenticated here. Deployment 055 is therefore **prepared, not deployed**.

`Deploy-ArborFinal.ps1` defaults are reconciled to the verified 054 receipt above. They still fail if production changed. Existing version/source, 100% traffic, clean branch/remote source, bindings/secret names/variables, cron, race, dry-run and post-deploy guards remain. It now checks the release build ID and **42** asset SHA/MIME values. An asset upload alone cannot satisfy it.

Use `scripts/Deploy-ArborMarathon055.ps1 -TargetCommit <full pushed release commit>` in portable PowerShell 7 from the Windows D: checkout. Bootstrap must fetch/review the exact target before running that new file. The wrapper preserves dirty work, permits only a fast-forward of the exact remote target, checks locked dependencies (`npm.cmd ci` if needed), runs deployment fixtures, prompts for missing credentials only through `Read-Host -AsSecureString`, reads production with the explicit 054 guard, then calls canonical PowerShell/Wrangler deployment. All session temp/npm/node-gyp/Playwright/XDG/Wrangler log paths are on D:. It uses no GitHub Actions or force push.

After successful deployment, record its actual Version ID, Deployment ID, source commit, build and asset verification output. In the production browser, use a designated test account to verify registration → Recovery Key → copy/download → ACK → pending payment, then portal navigation, live authorized music, lesson HTML/menu and PDF offline rendering. Never paste the key, downloaded TXT, password, or token into chat. Public asset verification does not prove these authenticated flows.

## Rollback

No production data is deleted. Baseline code/artwork is recoverable from `db110f15f473366b2b1c0dca156cbe2a1faad138`; the deployed 054 artifact is the verified version above. Before any rollback, re-read and reconcile the actual active version/settings/source. Installed Wrangler supports `node node_modules/wrangler/bin/wrangler.js rollback <version-id> --config wrangler.mahasiswa.jsonc --message <reason>` through PowerShell. This procedure has not been executed.

Prefer a forward correction or a UI-only rollback that retains the 055 recovery bridge once v2 keys have been issued. A full 054 rollback preserves the R2 records and accounts but its older recovery handler cannot verify v2 account keys; restoring that bridge is then required. Preserve all class catalogs, key records, Vault ciphertext, upload staging, offline caches, user annotations, bindings, secrets and cron. Do not purge historical assets or reset databases to roll back presentation.
