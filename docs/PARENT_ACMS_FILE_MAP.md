# ACMS FILE MAP — Canonical Runtime Map

**Product:** ACMS Reports / ACMS Personalized Treasury  
**Baseline map:** ACMS v1.6.0-alpha5 R7 FIX9 RC35AB-R1  
**Date:** 15 August 2026  
**Purpose:** make the active runtime owner easy to identify and prevent future work from recreating legacy/hotfix chains.

## Working rule

1. Start from this file before changing code.
2. Edit the canonical runtime owner listed below, not a historical predecessor.
3. Do not create a new `*-hotfix*.js/css` merely to avoid touching the owner. Prefer a scoped edit in the current owner.
4. Preserve DOM IDs, load order, auth/privacy contracts, and dynamic asset paths unless the approved scope explicitly requires a change.
5. If a feature has multiple owners below, keep the responsibility split; do not merge modules casually.
6. `DEPLOY_MANIFEST.json` is generated release metadata, not a source file to edit by hand during feature work.

## 2026-08-27 Dokter Ami medical evidence/tool ownership

| Area | Canonical runtime owner | Notes |
|---|---|---|
| Medical tool intent/policy/evidence merge | `worker/ami-medical-tool-router.js` | Deterministic one-tool routing; medical tools are not AI providers |
| NCBI / PubMed | `worker/ami-ncbi.js` | ESearch + ESummary, bounded sequential transport and normalization |
| OpenMedCalc | `worker/ami-openmedcalc.js` | Audited clinical calculator contracts; educational-only canonical result |
| RxNorm / RxNav | `worker/ami-rxnav.js` | Drug identity/RxCUI only; no universal interaction checker |
| openFDA | `worker/ami-openfda.js` | Bounded label, FAERS, and device 510(k) public data |
| SATUSEHAT future adaptor | `worker/ami-satusehat.js` | Disabled; `WAITING_FOR_OFFICIAL_CREDENTIAL`; no token request implemented |
| Dokter Ami integration boundary | `worker/index.js` | Imports, route invocation, normalized context/evidence merge, deterministic blocks/endpoints only |
| Existing MedlinePlus | `worker/ami-medlineplus.js` | Preserved existing implementation and failure/cache policy |
| Ami chat UI | `public/assets/companion-ami-chat.js` | Client presentation only; no medical API key or direct upstream transport |

## Root files

| File | Role | Editing rule |
|---|---|---|
| `index.html` | Main DOM, stylesheet/script wiring, release identity | Change only for approved DOM/wiring/release metadata work |
| `_worker.js` | RC35AB same-origin Cloudflare advanced-mode API owner for `/api/companion-chat` + static asset passthrough | Server/runtime infrastructure owner; keep Gemini secret server-side and preserve `env.ASSETS.fetch()` fallback |
| `config.js` | Frontend configuration | Do not change Supabase URL/key or secrets without explicit Founder scope |
| `_headers` | Cloudflare/static security/cache headers | Infrastructure scope only |
| `manifest.webmanifest` | PWA metadata | PWA scope only |
| `DEPLOY_MANIFEST.json` | Generated file inventory + hashes + release validation | Regenerate at release gate |
| `CURRENT_RELEASE.md` | Current release/change record only | Replace/update per release; do not accumulate historical records in deploy ZIP |
| `ACMS_FILE_MAP.md` | Canonical runtime navigation | Update when ownership/path genuinely changes |
| `00_PRE_DEPLOY_CHECK.txt` | Current candidate verification summary | Regenerate per release |

## Canonical JavaScript owners

| Area | Canonical runtime owner | Notes |
|---|---|---|
| Core CRUD / data load / transactions | `assets/app.js` | Primary application owner |
| Invitation/password setup | `assets/invite-password.js` | Auth-related; high regression sensitivity |
| Privacy Vault | `assets/privacy-vault.js` | Security/privacy-sensitive; RC31 hardens mobile trusted-device DEK wrapping/restore verification and invalid-vs-temporary failure handling |
| Privacy status UI | `assets/privacy-status.js` | UI/status only |
| Classification | `assets/classification-r7-hotfix4.js` | Current owner; old `classification.js` removed in RC21 |
| Dashboard core | `assets/dashboard-r7-hotfix4.js` | Summary/dashboard base |
| Cash Flow | `assets/dashboard-hotfix7h.js` | Cash Flow runtime owner |
| Equity | `assets/dashboard-equity-hotfix7i.js` | Equity runtime owner |
| Spreadsheet export | `assets/spreadsheet-export.js` | Formatted spreadsheet export |
| Demo Mode | `assets/demo-mode.js` | Demo data/read-only behavior |
| Session/view guard | `assets/session-view-guard-corrective1.js` | Session visibility guard |
| Auth early startup | `assets/auth-early-startup.js` | RC32A-R3 pre-bootstrap classifier/reveal for anonymous Login only; holds trusted/session/invite/config-error startup surfaces |
| Registration + subscription access gate | `assets/app.js` + `worker/index.js` + `worker/recovery-auth.js` | ACCESS-SUB-001A: self-registration/auto-confirm, server-authoritative entitlement check, Administrator bypass, and Payment Gate routing. Access is checked before Privacy Vault/data load. |
| Registration/payment gate styling | `assets/access-subscription.css` | ACCESS-SUB-001A scoped auth/access-surface styles only. |
| Trusted Device Login | `assets/trusted-device-login.js` | RC31 trusted-device UI/startup orchestration + durable-storage request + activation round-trip verification; never stores raw password/PIN |
| Unified ACMS boot | `assets/acms-boot-experience.js` | RC30 canonical ACMS + Companion boot timing, boot/click SFX and fullscreen-start request helper |
| Personalization | `assets/personalization-hotfix7g.js` | Current personalization owner |
| Focus Board | `assets/focus-board.js` | Focus Board logic |
| ACMS Companion Phone Core | `assets/focus-companion-phone.js` | RC35AB Companion shell/router: Home apps Chat AI + Podomoro + Calendar + Pengaturan; exposes canonical `openApp(name)` and preserves factory-reset/sound/drag/fullscreen responsibilities |
| Companion Chat controller | `assets/companion-chat.js` | RC35AB one Chat engine for Fifi/Fafa; owns message UI state and Gemini tool-call loop, not finance persistence |
| Companion Gemini provider | `assets/companion-chat-provider-gemini.js` | Frontend adapter only; calls the narrow authenticated same-origin bridge and never owns API keys/tokens |
| Companion Tool Router | `assets/companion-chat-actions.js` | Typed allowlisted local tools; RC35AB read/navigation only; finance reads runtime snapshot with no DB refetch |
| Companion Runtime Context | `assets/companion-chat-context.js` | Runtime-only context adapter; no database/network ownership |
| Companion Gemini consent | `assets/companion-chat-consent.js` | Account/device-local disclosure/consent gate; revocable |
| Companion session chat store | `assets/companion-chat-store.js` | Session-only current chat/provider history; not canonical long-term memory |
| Fifi/Fafa persona config | `assets/companion-chat-personas.js` | One engine, two persona metadata/instruction profiles |
| Focus First Podomoro app | `assets/focus-pomodoro.js` | Timestamp timer/app logic; RC34 exposes scoped `resetAll()` for Companion factory reset while preserving timer arithmetic/completion contracts |
| Companion Calendar | `assets/focus-calendar.js` | Local encrypted planner CRUD + user-scoped factory reset; RC35AB adds local read APIs for typed Companion tools without network fetch |
| ACMS Reminder / Notification | `assets/acms-reminder.js` | RC34 local alarm scheduler + ACMS-level device notification ON/OFF preference; browser permission remains separate; no background Push backend |
| Login appearance | `assets/login-appearance-hotfix7b.js` + `assets/app.js` bridge + `worker/index.js` `/api/account-login-appearance` | AUTH-PREF-001 current owner: Masculina default for unresolved/new auth, local cache plus authenticated account-scoped R2 preference sync across devices. |
| Direct Administrator support chat | `assets/companion-admin-chat.js` + `assets/system-maintainer-admin-chat.js` + `assets/app.js` bridge + `worker/index.js` | ADMIN-CHAT-001: authenticated text-only user↔Administrator channel surfaced in Klinik dr. Ami and System Maintainer. Messages live in private R2 under `__admin_chat/`; no AI/provider processing and no automatic Treasury/Health Profile attachment. |
| Anime runtime loading | `assets/anime-runtime-loader-hotfix7b.js` | Loads active Anime CSS/JS package dynamically; RC32A-R2 cache-busts the Founder-canonical Feminina controller + rotation core |
| Anime settings | `assets/anime-settings-hotfix7b.js` | Settings control |
| Anime login selector | `assets/login-anime-selector-hotfix7b.js` | Selector UI; state owner remains login appearance module |
| Login logo cache | `assets/login-logo-cache.js` | Local login branding cache |
| Login identity cache | `assets/login-identity-cache.js` | Local identity recognition cache |
| Branding identity | `assets/branding-identity-r7i-hotfix1.js` | Branding runtime |
| Login branding | `assets/login-branding-hotfix7c.js` | Login-specific branding |
| Password visibility | `assets/password-visibility-hotfix8.js` | Password UI behavior |
| Dismissible help | `assets/dismissible-help-r7-hotfix4.js` | Current dismissible help owner |
| Reset application | `assets/app-reset-r7-hotfix9.js` | Current reset owner |
| UI optimization | `assets/ui-optimization.js` | Existing UI helper |
| Settings accordion | `assets/settings-accordion.js` | RC30R1 hardened auto-collapse + deliberate Settings card deep-link behavior; no last-open persistence |
| App display / PWA mode | `assets/app-display-mode.js` | RC30 PWA/display behavior + device-local persistent fullscreen preference |
| Rain Atmosphere | `assets/rain-polish.js` | Accepted RC25 owner for Rain ON/OFF, Day/Night mode, local video/audio lifecycle and Focus full-background continuity; protected from RC26 |

## Anime package loaded dynamically

`assets/anime-runtime-loader-hotfix7b.js` is the canonical loader. Its active dynamic JavaScript set is:

- `assets/anime-controller-hotfix7f.js`
- `assets/anime-package-r7b-hotfix7b.js`
- `assets/anime-rotation-core-hotfix7e.js`
- `assets/login-character-interaction-hotfix7e.js`
- `assets/character-message-r7-hotfix4.js`
- `assets/anime-companion-interaction-hotfix7ef.js`
- `assets/anime-sidebar-behavior-hotfix7f.js`

Do not delete a dynamically loaded file merely because it is absent from `index.html`.

## Canonical CSS families

| Area | Current stylesheet(s) |
|---|---|
| Global application | `assets/styles.css` |
| Personalization | `assets/personalization.css` |
| Focus Board | `assets/focus-board.css`, `assets/focus-board-transparent-fix7.css` |
| ACMS Companion Phone Core | `assets/focus-companion-phone.css` | Premium 3D phone hardware + Settings app UI + mobile Full Background max-size presentation + body-drag/materialization/four invisible resize edges |
| Companion Chat | `assets/companion-chat.css` | RC35AB Chat app surface, message bubbles, consent card, composer and responsive states inside existing Companion hardware |
| Companion Calendar | `assets/focus-calendar.css` | RC32A Calendar app layout, month grid, daily agenda and compact planner form inside Companion |
| Focus First Podomoro app | `assets/focus-pomodoro.css` | Podomoro app surface inside Companion; no hardware/dock ownership |
| Classification | `assets/classification.css` |
| Dismissible help | `assets/dismissible-help.css` |
| Privacy | `assets/privacy-vault.css` |
| Print/PDF | `assets/print-report.css` |
| Layout/theme | `assets/layout-theme-fixes.css` |
| Auth/login foundation | `assets/auth-experience.css`, `assets/login-background-viewport-r4.css`, `assets/login-premium-r6a.css`, `assets/login-identity-r6b.css`, `assets/login-geometry-r7a.css`, `assets/login-rebuild-hotfix7c.css` |
| Reset UI | `assets/app-reset-r7-hotfix5.css` |
| Responsive | `assets/responsive-layout-hotfix7f.css` |
| Dashboard | `assets/dashboard-cashflow-hotfix7h.css`, `assets/dashboard-equity-hotfix7i.css`, `assets/dashboard-order-hotfix7j.css` |
| Workspace header | `assets/desktop-header-spacing-corrective1.css`, `assets/workspace-header-toggle-fix6.css` |
| Anime/theme isolation | Active Anime styles are loaded through `assets/anime-runtime-loader-hotfix7b.js`; `assets/anime-neon-residue-fix8.css` is also wired in `index.html` |
| App display/PWA | `assets/app-display-mode.css` |
| Unified ACMS boot / Trusted Device | `assets/acms-boot-experience.css` |
| Rain Atmosphere | `assets/rain-polish.css` — video/static layer presentation, neutral Day presentation, Night atmosphere overlay, and Settings UI |

## RC31R1 Desktop Feminina Visibility Corrective Contract

- Runtime evidence: Feminina is healthy on mobile but missing on desktop.
- Corrective scope is desktop only (`min-width:981px`).
- `assets/anime-foreground-hotfix7f.css` owns the desktop visibility guard for active Feminina Anime Rail / Focus surfaces.
- `assets/anime-companion-interaction-hotfix7ef.js` remains the sole Anime drag owner and now also self-heals only desktop Feminina positions that still land outside the viewport after normal clamping.
- `assets/anime-runtime-loader-hotfix7b.js` cache-busts the two corrected runtime files.
- Mobile owner `assets/focus-mobile-anime-hotfix7f.css` is protected and unchanged.
- Anime render owner `assets/anime-controller-hotfix7f.js`, Anime settings/package owners, Companion runtime and all character assets are protected and unchanged.
- Companion active states must still hide Focus Anime; the visibility guard only restores Focus Feminina in `anime` / `anime-enter` states.

## Dynamic asset families — keep even when static search looks orphaned

- `assets/logos/catalog/*` — selected dynamically by `assets/app.js`.
- `assets/stamps/*` — selected dynamically by `assets/personalization-hotfix7g.js`.
- `assets/anime/feminina/*` and `assets/anime/masculina/*` — runtime character frames/packages. RC21 removed only the two verified unused `selector-thumb.webp` files.
- Favicons and `assets/acms-background.jpg` are referenced from application/PWA presentation layers.
- `assets/rain/rain-loop.webm` — local decorative Rain video; canonical owner/lifecycle is `assets/rain-polish.js`.
- `assets/rain/rain-thunder-ambience.mp3` — RC24.1 Founder-provided distant-storm ambience, processed to ~60 s / mono / 44.1 kHz / 48 kbps; owned by `assets/rain-polish.js`.
- `assets/rain/AUDIO_SOURCE.txt` — provenance and processing note for the RC24.1 ambience audio.
- `assets/audio/companion-arrival-male.wav` — RC31 local/offline masculine Companion arrival greeting; owned by `assets/focus-companion-phone.js`.
- `assets/audio/COMPANION_AUDIO_SOURCE.txt` — current Companion audio provenance/behavior note.

## Protected areas

Do not change without explicit scope:

- Supabase URL/key and authentication/session contracts.
- RLS, owner-blind, Privacy Vault, PIN, Personal Key, encryption.
- Core financial calculations, Cash Flow, Equity, balances, transfer semantics.
- Print/PDF behavior.
- DOM IDs used by JavaScript.
- Cloudflare hosting/provider behavior.

## Known maintenance debt intentionally NOT changed

- Several canonical filenames still contain historical suffixes such as `hotfix7g`, `hotfix9`, or `corrective1`. RC21 deliberately does not rename active runtime paths.
- `assets/anime-neon-residue-fix8.css` appears in the base HTML and in the Anime loader with different cache query strings. This may be redundant, but changing stylesheet load order/cascade remains outside the current Rain Atmosphere scope and requires a separate scoped audit.
- Some active-file comments still mention predecessor filenames. They remain intentionally untouched unless their family becomes part of an approved scoped refactor.

## Recommended next maintenance step

Only after the current baseline has passed real deployment/runtime checks, consider a separate **Canonical Naming Refactor** that renames active files in small families, updates all references atomically, preserves load order, and provides direct rollback to the then-current accepted baseline.

## RC23 Session Persistence Contract

**Superseded for current behavior by the RC30 Trusted Device Login contract below.** The bullets in this section describe the historical RC23 behavior only.

- Primary persisted auth session owner: `assets/app.js` → `localStorage[acms_supabase_session_v2]`.
- Compatibility mirror: the same session is mirrored to `sessionStorage[acms_supabase_session_v2]` because several existing active modules still read that tab-storage key.
- Legacy RC22 tab-only sessions are migrated by `assets/app.js` to persistent storage on startup.
- Logout/invalid-session cleanup owner: `assets/app.js` removes both stores.
- Invitation/password-setup cleanup owner: `assets/invite-password.js` removes both stores.
- Passwords are never stored by this persistence contract.
- Do not replace this with service-role credentials, custom auth tokens, or database-side bypasses.

## RC25 Rain / Focus Full-Background Contract

- Crystal Glass remains completely removed; `assets/adaptive-crystal-glass.js` and `.css` do not exist or load.
- Rain remains opt-in: fresh/no preference = OFF; explicit stored `on` = ON.
- Rain mode is device-local: `localStorage[acms.visual.rain-mode.v1]`, valid values `day` / `night`, default `day`.
- One local WebM supplies the moving Rain background; Reduced Motion, Save Data, unsupported video, or video failure falls back to neutral static CSS rain.
- One local MP3 supplies the accepted RC24.1 rain + distant-thunder ambience. Playback pauses when Rain is OFF, the ACMS workspace is hidden, printing is active, or the tab is hidden. **Focus Full Background does not pause Rain or audio.**
- If browser autoplay policy blocks persisted-session audio, visual Rain remains active and audio waits for the user's next pointer/touch/key interaction.
- Day mode adds rain only: no atmosphere tint/colour overlay is applied. Night mode retains its darker atmosphere overlay. Day/Night volume remains controlled by `assets/rain-polish.js`.
- Focus First Full Background keeps Rain/audio/companion state continuous; the immersive behavior hides Focus header and notes while preserving the structural toolbar node for mobile Anime mounting.
- `assets/anime-controller-hotfix7f.js` keeps App Rail suppressed in full-background but permits the Focus Anime surface.
- `assets/anime-companion-interaction-hotfix7ef.js` remains the sole Anime drag owner; full-background Focus Anime uses free drag on desktop and mobile, clamped to the visible Focus/viewport area.

## RC27R1 Dynamic Companion Dock + Immersive Podomoro Contract

- Canonical timer/presentation owner: `assets/focus-pomodoro.js`.
- Canonical Podomoro visual owner: `assets/focus-pomodoro.css`.
- Canonical fullscreen Focus owner remains `assets/focus-board.js` / `assets/focus-board.css`.
- RC26 timing contract is preserved: absolute `endsAt` timestamp + current-clock reconciliation, no `setInterval`, no schema/RLS/API/Supabase write.
- User-facing name is **Podomoro**. Internal timer storage/event names remain compatible.
- Dynamic companion presentation states: `anime`, `anime-exit`, `podomoro-materialize`, `podomoro`, `podomoro-exit`, `anime-enter`.
- `#focusAnimeDock` and `#focusPomodoroPanel` remain separate DOM owners. Never place Podomoro inside `#focusAnimeDock`.
- `assets/anime-controller-hotfix7f.js` remains the Anime render owner and is protected/unchanged.
- `assets/anime-companion-interaction-hotfix7ef.js` remains the sole Anime drag owner and is protected/unchanged.
- Podomoro owns its own dedicated drag handle and right-side resize handle; these do not add listeners to Anime.
- The phone uses a fixed 272 × 590 virtual canvas. Horizontal resize delta changes only `--podomoro-scale`, so aspect ratio is permanently locked.
- Podomoro position/scale persistence uses `localStorage[acms.focus.pomodoro.dock.v1]` with normalized x/y plus scale per desktop/mobile and normal/fullscreen context.
- Phone appearance uses active ACMS theme variables and one short theme-colored materialization glow.
- Full Background is immersive: no Focus First/Mode Latar Penuh header, no note controls and no notes; `#exitFocusBackgroundButton` is the sole Focus chrome.
- The toolbar DOM remains visually transparent rather than removed because mobile Anime may be mounted inside it.
- Closing Podomoro does not stop a running timer and restores Anime presentation without clearing Anime state.
- Rain/audio behavior remains protected and independent from Podomoro.

## RC27R2 Premium Materialized Podomoro Companion Contract

RC27R2 supersedes the RC27R1 **resize/materialization/phone-shell** details while preserving the RC27R1 immersive Full Background behavior.

- Canonical timer + companion owner remains `assets/focus-pomodoro.js`.
- Canonical Podomoro visual owner remains `assets/focus-pomodoro.css`.
- RC27R2 functional diff from RC27R1 is limited to `index.html`, `assets/focus-pomodoro.js`, and `assets/focus-pomodoro.css`.
- `assets/focus-board.js` / `assets/focus-board.css` are inherited unchanged from RC27R1.
- Timer storage/event compatibility remains `acms.focus.pomodoro.state.v1`, `acms.focus.pomodoro.settings.v1`, `acms.focus.pomodoro.dock.v1`, and `acms:pomodoro-complete`.
- Dynamic companion sequence is now `anime → anime-exit → podomoro-charge → podomoro-materialize → podomoro`, reversing through `podomoro-exit → anime-enter → anime`.
- `podomoro-charge` is a deliberate light-buildup phase before the phone appears. Aura layers are one-shot and do not run continuously.
- The phone keeps a fixed 272 × 590 virtual canvas and one uniform scale value.
- The visible right-side resize control from RC27R1 no longer exists.
- Four transparent edge hit areas (`top`, `right`, `bottom`, `left`) resize the same uniform scale. The phone cannot be independently stretched horizontally or vertically.
- Drag remains owned by the existing Podomoro top/Dynamic-Island surface; Anime drag ownership remains entirely separate.
- Contextual safe bounds use the Focus toolbar bottom in normal mode and reserve the Full Background Exit area when applicable.
- Anime-derived and persisted phone positions are clamped before rendering/materialization so the phone cannot intentionally persist outside the usable companion area.
- Phone chassis uses multi-layer HTML/CSS rim/bevel/recessed-screen styling; no external phone image or Apple logo is used.
- Protected Anime, Rain/audio, finance, auth, Supabase and Privacy Vault runtime must remain unchanged.

## RC28 Companion Phone Core Contract

RC28 supersedes the RC27R1/RC27R2 **device-shell ownership** while preserving their accepted timer, fullscreen, Anime, Rain/audio and proportional resize behavior.

- Canonical Companion hardware/OS owner: `assets/focus-companion-phone.js`.
- Canonical Companion visual owner: `assets/focus-companion-phone.css`.
- Canonical Podomoro timer/app owner: `assets/focus-pomodoro.js`.
- Canonical Podomoro app visual owner: `assets/focus-pomodoro.css`.
- `#focusAnimeDock` and `#focusCompanionPanel` remain separate DOM owners. Never mount the phone inside Anime-owned DOM.
- Focus First exposes one `#openCompanionButton`; there is no direct Podomoro trigger outside the phone.
- The normal UI has no close/X control for Companion. A repeated Companion trigger focuses the existing device rather than hiding it.
- Device lifecycle is `hidden → off → booting → locked → awake ↔ sleep → shutting-down → hidden`. Device lifecycle is separate from Anime/Companion presentation and Podomoro timer state.
- Normal removal requires long-press power → power menu → shutdown slider. Shutdown dematerializes the phone and restores Anime.
- ACMS Shield + EKG is the boot identity. No Apple logo/external phone artwork is used.
- Companion Home is the app launcher. RC28 installs **Podomoro only**. Calendar/Fifi are not present in this release.
- Podomoro timer compatibility remains `acms.focus.pomodoro.state.v1`, `acms.focus.pomodoro.settings.v1`, and `acms:pomodoro-complete`; absolute `endsAt` timing remains canonical.
- New Companion layout persistence key: `localStorage[acms.focus.companion.dock.v1]`. The old `acms.focus.pomodoro.dock.v1` is read as migration fallback only and is not deleted.
- Phone canvas remains 272 × 590 with one uniform scale. Four transparent edge zones change only that scale.
- Drag and resize are owned by Companion; Anime drag remains owned only by `assets/anime-companion-interaction-hotfix7ef.js`.
- Focus Full Background remains immersive and reserves the visible Exit control in Companion safe bounds.
- `window.ACMSFocusCompanion.emergencyDismiss()` is an engineering recovery method only; do not expose it as normal UI.
- Future Calendar/Fifi apps must plug into the Companion app shell rather than adding new floating panels or new top-level Focus First buttons.



## RC29 Companion Premium Identity + Audio Contract

RC29 refines RC28 without changing Companion OS or Podomoro architecture.

- Canonical Companion runtime owner remains `assets/focus-companion-phone.js`.
- Canonical Companion visual owner remains `assets/focus-companion-phone.css`.
- Podomoro owner `assets/focus-pomodoro.js` and visual owner `assets/focus-pomodoro.css` are protected/unchanged from RC28.
- First materialization uses `#companionPerimeterAura` as the primary theme-aware outline glow around the 272 × 590 chassis. Radial aura layers are secondary only and stop after entry.
- Cold-boot audio and UI click audio are local files under `assets/audio/` and are owned only by Companion Phone runtime.
- Boot chime must fire only on OFF → booting. Sleep → locked wake must not replay cold-boot sound.
- Companion SFX must not call Rain/ambience pause/play/volume APIs and must not change Rain asset files.
- Click SFX must not be bound to drag or four-edge resize pointer movement.
- Lock-screen clock is positioned higher than RC28 while retaining local Indonesian date/time formatting.
- ACMS Shield + EKG remains boot identity; no Apple logo or Apple audio binary is included.
- Device lifecycle, shutdown-only normal dismissal, drag, four-edge uniform resize, safe bounds, Full Background behavior and Podomoro `endsAt` timing remain RC28 contracts.

## RC30 Trusted Device Login + Unified Boot + Settings UX Contract

RC30 supersedes the RC23 **authentication persistence** behavior while preserving Supabase authentication itself. It also centralizes the main/Companion boot presentation and adds scoped Settings navigation behavior.

### Trusted Device / session persistence

- Canonical app/session owner remains `assets/app.js`.
- Canonical Privacy Vault cryptographic owner remains `assets/privacy-vault.js`.
- Canonical trusted-device UI/startup orchestrator is `assets/trusted-device-login.js`.
- Default **Simpan Login = OFF**: `assets/app.js` keeps the session in `sessionStorage[acms_supabase_session_v2]` for the current tab/session and removes the persistent localStorage copy.
- **Simpan Login = ON**: `assets/app.js` may also persist the existing Supabase session to `localStorage[acms_supabase_session_v2]`, but only when trusted metadata and session user IDs match.
- Raw password and raw Privacy PIN are never persisted by the RC30 trusted-device implementation.
- Trusted metadata is device-local at `localStorage[acms.trusted-device.meta.v1]`. It contains enable/user/version/time metadata only.
- Privacy Vault trusted wrapping uses IndexedDB database `ACMS_TRUSTED_DEVICE_V1`, store `vault_keys`.
- `assets/privacy-vault.js` generates a non-extractable AES-GCM CryptoKey, stores that CryptoKey in IndexedDB and stores only an AES-GCM-wrapped DEK + IV + user/version metadata.
- Wrapping AAD is bound to `ACMS|TRUSTED-DEVICE|v1|<userId>`.
- A corrupt/missing trusted record does not bypass Privacy Vault: trusted-only restore returns false and the normal flow can request PIN/recovery.
- Explicit Logout calls Supabase sign-out, removes the trusted-device record/meta, removes persistent/session session copies and returns to Login.
- **Lupakan perangkat ini** removes trusted-device wrapping material and persistent session for future startups without forcing the current tab to logout.
- No service-role key, custom auth token, RLS bypass, database schema change or server-side trusted-device table is introduced.

### Unified ACMS boot

- Canonical shared boot owner: `assets/acms-boot-experience.js` + `assets/acms-boot-experience.css`.
- Main trusted startup and `assets/focus-companion-phone.js` use the same ACMS Shield + EKG boot sequence and the existing RC29 local `assets/audio/companion-boot.wav` / `companion-click.wav`.
- Trusted main startup requires one explicit `#trustedBootPowerButton` interaction before restore. The gesture is also the legal browser opportunity to request preferred fullscreen/audio.
- Companion hardware lifecycle remains owned by `assets/focus-companion-phone.js`; shared boot does not own drag, resize, power lifecycle, Anime materialization or Podomoro state.

### Settings and Treasury deep-link

- `assets/settings-accordion.js` no longer stores the last open Settings card.
- Entering/leaving Settings collapses cards; opening another card closes the previous card.
- A deliberate `data-settings-panel-target` or `acms:settings-open-panel` request may open one target card after Settings navigation.
- The dashboard first-use **Mulai Personalisasi Treasury** notice points to `#accountManagementPanel`. Navigation opens the card and scrolls to it; it never creates Treasury data automatically.

### Persistent fullscreen preference

- Owner: `assets/app-display-mode.js`, with shared boot helper access through `assets/acms-boot-experience.js`.
- Key: `localStorage[acms.display.fullscreen.preferred.v1]`.
- Entering fullscreen through Settings enables the preference. Explicit Settings exit disables it.
- Esc/system fullscreen exit does not erase the preference.
- Trusted startup requests fullscreen on the same explicit Power gesture; normal login submit also attempts the preference.
- Browser refusal/unsupported Fullscreen API is non-fatal and never blocks authentication/startup.

### Protected RC29 contracts

- `assets/focus-pomodoro.js` / `.css` remain byte-identical to RC29.
- Anime controller/drag remain byte-identical.
- Rain video/distant-storm audio and Rain owner remain byte-identical.
- Companion boot/click WAV binaries remain byte-identical; only playback ownership is centralized.
- Cash Flow/Equity owners remain byte-identical.
- No DB/RLS/Supabase config/print/PDF/reset change is part of RC30.


## RC30R1 corrective note — Settings visibility and release freshness

- `#trustedDeviceSetting` is the first full-width control inside **Identitas dan Tampilan** and exposes a visible `#trustedDeviceActionButton` CTA.
- `assets/settings-accordion.js` closes all Settings cards when another card opens or when the active ACMS tab leaves Settings, and returns with cards collapsed unless a deliberate deep-link is pending.
- `#accountManagementPanel` remains the target of the first-use **Mulai Personalisasi Treasury** deep-link.
- Fullscreen preference, Trusted Device crypto/session contracts and unified ACMS/Companion boot remain RC30 behavior.
- Root HTML uses RC30R1 build markers and `_headers` applies `no-store` to `/` and `/index.html` so a newly deployed shell is easier to distinguish from a stale browser/deployment shell.


## RC31 Mobile Trusted Device + Persistent Trusted Exit + Easy Companion Drag + Arrival Voice Contract

RC31 supersedes the RC30/RC30R1 **trusted-device logout semantics** and hardens mobile persistence while preserving the accepted Settings/freshness/fullscreen behavior of RC30R1.

- Trusted-device activation requests `navigator.storage.persist()` when available; refusal is a warning, not an unsafe fallback.
- Activation cannot report success until the IndexedDB non-extractable CryptoKey and wrapped DEK survive a close/reopen/decrypt round trip.
- Failed activation verification deletes the newly-created IndexedDB record.
- During restore, only a proven `ACMS_TRUSTED_KEY_INVALID` corruption/mismatch removes trust. Temporary IndexedDB/storage failure leaves Simpan Login configured and falls back safely.
- Trusted startup distinguishes explicit authentication rejection from transient network failure. Transient network failure does not erase the persistent trusted session.
- With Simpan Login OFF, `Keluar` remains normal Supabase sign-out.
- With Simpan Login ON for the current user, `Keluar` is a secure local lock: decrypted runtime/tab session state is cleared, while Trusted Device + persistent Supabase session remain for the next explicit `Nyalakan ACMS`.
- `Lupakan perangkat ini` remains the explicit trust-removal action. No raw password/PIN/DEK is added to browser storage.
- Companion keeps the existing dedicated top drag handle but additionally accepts drag from body/frame/empty surfaces after a 7 px threshold. `.companion-app`, app controls, power controls and four edge resize zones retain interaction priority.
- Four invisible edge resize zones continue to drive one uniform 272 × 590 scale; aspect ratio cannot be independently stretched.
- `assets/audio/companion-arrival-male.wav` is a local one-shot greeting played after each completed summon/materialization. It does not replay on sleep/wake, app navigation, drag or resize. Starting boot stops the arrival greeting first.
- Existing Companion boot/click WAV, Rain/distant-storm, Anime, Podomoro timer, finance, Settings accordion, fullscreen preference, Supabase config/schema/RLS and print/PDF/reset remain protected.

## RC32A Companion Calendar + Local Alarm Foundation Contract

- Companion Home installs **Kalender** as the second real app next to Podomoro; Fifi remains absent.
- Canonical Calendar owner: `assets/focus-calendar.js`; visual owner: `assets/focus-calendar.css`.
- Calendar planner data is local-only in RC32A using IndexedDB `ACMS_COMPANION_CALENDAR_V1`, with user-scoped non-extractable AES-GCM keys. Title/note are encrypted; date/time/alarm metadata stays local for rendering and scheduling.
- Canonical Reminder owner: `assets/acms-reminder.js`; it schedules the nearest local Calendar alarm with event-driven resynchronization and listens to existing `acms:pomodoro-complete`.
- Custom local ringtone: `assets/audio/acms-reminder-alarm.wav`; this is separate from Rain ambience, Companion arrival voice and boot/click SFX.
- `service-worker.js` is foundation only for notification display/click handling. RC32A has no Push subscription, VAPID, scheduler Edge Function or closed-app delivery guarantee.
- Notification permission is user-initiated and requires the current account to have Trusted Device / Simpan Login enabled.
- System notification text remains generic; do not put encrypted planner title/note into notification payloads.
- `assets/focus-pomodoro.js` remains unchanged; Reminder consumes its completion event instead of adding timer polling.
- Future RC32B background Push must audit actual Supabase schema/RLS and server secret handling before implementation.

## RC32A-R2 Founder Canonical Feminina + Free App Drag Contract

- Founder reference ZIP: `UPLOAD_INI_KE_CLOUDFLARE_ACMS_v1.6.0-alpha5_R7_FIX9_RC30_TRUSTED_DEVICE_UNIFIED_BOOT_SETTINGS_UX(1).zip`.
- Canonical active Feminina assets live under `assets/anime/feminina/founder-rc30-canonical/`; the four PNG rotation frames are byte-identical copies from the Founder reference.
- `feminina_preview.webp` is a lightweight derivative of canonical `feminina_front.png` and is the Login/Settings preview + runtime fallback.
- The legacy `assets/anime/feminina/login-preview.webp` doctor-coat model remains only as an unused historical binary; RC32A-R2 active selector/controller paths must not reference it.
- `assets/anime-controller-hotfix7f.js` owns primary/retry/fallback loading and eagerly loads active Feminina.
- `assets/anime-rotation-core-hotfix7e.js` owns rotation and uses the canonical Founder frame paths for front/right/back/left.
- `assets/anime-runtime-loader-hotfix7b.js` owns the RC32A-R2 cache-busting revision for controller/rotation.
- Existing RC32A-R1 sidebar logo portrait proportions remain in `assets/styles.css` (58×67) and `assets/responsive-layout-hotfix7f.css` (42×49).
- `assets/focus-companion-phone.js` permits drag from non-interactive app surfaces while Podomoro/Calendar are open; controls, labels, links, form fields, power/shutdown and `[data-companion-edge]` remain excluded from body drag.
- `assets/focus-companion-phone.css` exposes grab/grabbing affordance on draggable app surfaces without adding visible drag chrome.
- Calendar/Reminder/Podomoro logic and data/security owners remain protected.

## RC32A-R3 Mobile Login Critical Path Contract

- `assets/auth-early-startup.js` is a deliberately tiny **pre-bootstrap presentation owner**, not an auth/session owner. It never authenticates, refreshes, decrypts, mutates sessions, or writes credentials.
- It evaluates at `document.readyState === "interactive"`, after `config.js` has been parsed but before the deferred application module chain.
- Anonymous + valid-config + no invite/pending-session + no saved session → remove `hidden` from `#loginView` early.
- Existing session, Trusted Device candidate, invitation/recovery URL/pending invite, or invalid configuration → keep Login hidden and defer to the existing canonical owners.
- `app.js`, `invite-password.js`, `trusted-device-login.js`, Privacy Vault, and Session View Guard remain unchanged.
- `assets/acms-background.jpg` is preloaded from HTML because the login background is otherwise discovered through CSS.
- `print-report.css` is wired with `media="print"` so it is not a screen-render dependency.
- Login Shield/EKG image has explicit intrinsic dimensions and high fetch priority.
- Runtime performance success remains **unconfirmed until PageSpeed is rerun on deployment**. Baseline evidence before RC32A-R3: mobile Performance 74, FCP 1.5 s, LCP 6.6 s, TBT 0 ms, CLS 0.

## Technical Debt Register — Maintenance Checkpoint

### TD-001 — Anime runtime family
- **Status:** YELLOW / monitor.
- **Trigger:** scoped R2 ownership refactor before any future major Anime expansion.
- **RC32A-R3 action:** none; Anime is protected.

### TD-002 — Login startup coupled to broad app bootstrap
- **Status:** MITIGATED BY RC32A-R3 / awaiting PageSpeed evidence.
- **Evidence:** anonymous Login previously remained hidden until `app.js` after the deferred module chain.
- **Action:** early anonymous reveal without changing auth/session ownership.
- **Escalation trigger:** if deployed mobile LCP remains >4.0 s, audit auth-critical CSS separation before broader refactor.

### TD-003 — Head stylesheet fan-out
- **Status:** YELLOW / monitor.
- **Evidence:** broad application CSS remains wired on initial document.
- **RC32A-R3 action:** only print CSS is made print-only; no mass CSS cleanup.
- **Escalation trigger:** targeted LCP patch fails to reach a healthy level.

### TD-004 — Lighthouse unused JS/CSS opportunities
- **Status:** LOW / deferred.
- **Reason:** estimated savings are small relative to regression risk; do not optimize without stronger evidence.


## RC33 Companion Settings + Calendar Reminder + Mobile UX Contract

- `Ingatkan` Calendar is never disabled. Choosing a reminder lead enables `Jadikan alarm`; enabled alarms still require `Jam mulai` before save.
- Companion Home contains Podomoro, Kalender and Pengaturan. Fifi remains absent.
- Companion sound preference is device-local at `acms.focus.companion.sound.enabled.v1`. OFF suppresses arrival/boot/click SFX only; Rain and alarm tone are separate owners.
- Companion notification settings delegate to `window.ACMSReminder`; RC33 has no PushManager/VAPID/background push backend.
- Trusted `Keluar` preserves trusted persistence but clears runtime state and exits/locks the current app surface. Ordinary `Keluar` signs out normally. Neither path intentionally returns to Login in the same surface; `appClosedView` is the browser-close fallback.
- Mobile Full Background Companion maximizes to viewport-fit and restores the pre-fullscreen normal layout on exit. Normal mobile scale ceiling stays 0.88.
- Mobile Login primary button is visually/touch-size aligned with desktop premium identity using the final responsive override.
- RC32A-R3 early anonymous Login optimization remains active and unchanged.

### TD-005 — Login CSS Layering
- **Status:** YELLOW / monitor.
- **Evidence:** active Login styling is distributed across premium, geometry, rebuild, responsive and background layers with historical corrective overrides.
- **RC33 action:** one final scoped mobile-button override only; no mass cleanup.
- **Refactor trigger:** before a future major Login redesign or if another Login cascade regression requires corrective release.
- **Recommended future level:** R2 Ownership Refactor for Login CSS family.


## RC34 Companion Reset + Notification Toggle + Exit + Trusted Power Icon Contract

- `Reset Companion` is destructive only to Companion-local data for the active user/device. It must never call ACMS data reset, Supabase delete, Privacy Vault reset, Trusted Device forget, or Treasury/transaction owners.
- Calendar factory reset deletes all current-user `events` plus that user's `keys` record in one IndexedDB read-write transaction. Other users' local Calendar records are not targeted.
- Podomoro factory reset removes `acms.focus.pomodoro.state.v1` and `acms.focus.pomodoro.settings.v1`, then restores default runtime state/settings.
- Companion reset removes dock-layout and Companion sound preference keys, resets the ACMS-local notification preference to factory OFF, restores Home, and reapplies default layout for the current screen context.
- ACMS device notification preference lives at `acms.reminder.notification.enabled.v1`; value `0` suppresses system Notification presentation without claiming to revoke browser/OS permission.
- Calendar/Podomoro custom alarm audio remains independent of the system-notification preference.
- Companion `Keluar` must delegate to the existing `#logoutButton` owner; do not duplicate auth/logout semantics inside Companion.
- Trusted Startup power button uses `.acms-trusted-power-icon` inline SVG. The Unicode `U+23FB` power glyph is forbidden in the active Trusted Startup control because Android font support is non-deterministic.
- RC33 mobile fullscreen Companion max-size, Calendar `Ingatkan`, mobile Login primary-button parity, and RC32A-R3 early-login performance optimization remain protected.
- RC32B background Push remains rejected: no PushManager, VAPID, server scheduler, Edge Function or new Supabase reminder schema is part of RC34.


## RC34-R1 Feminina Desktop Background / Cache Identity Contract

- Base: RC34 Companion Reset + Notification Toggle + Exit + Trusted Power Icon Corrective.
- Corrective scope is limited to Anime Feminina desktop background delivery and release/cache identity.
- Canonical image remains `assets/anime/feminina/experience-background-founder-20260810.png`; the image bytes are not replaced.
- `/assets/*` remains long-lived immutable cache per `_headers`; therefore changed/critical Anime runtime URLs must carry a release-specific URL revision.
- `index.html` is the owner of the Anime runtime-loader URL revision.
- `assets/anime-runtime-loader-hotfix7b.js` is the owner of runtime CSS/JS URL revisions.
- `assets/anime-package-r7b-hotfix7b.js` remains the owner of the package background variable and now points Feminina to the canonical image with RC34-R1 revision identity.
- `assets/anime-theme-isolation-corrective3.css` remains the final direct desktop/login Feminina background render contract and uses the same RC34-R1 image revision.
- Anime Masculina image and behavior are intentionally unchanged.
- A regression must prove more than file existence: `authenticated + feminina + animeBackgroundActive` must resolve to `data-anime-background-active="feminina"`, a canonical Feminina background URL, and an active `.app` background rule.
- Static/source PASS does not promote this corrective; deployed desktop Founder verification remains mandatory.

## RC35AB-R2 + RC35M-R2 Companion / Canonical Memory Contract

### Release status
- Parent candidate: RC35AB-R1.
- Official rollback baseline remains RC34-R1 until Founder promotion.
- RC35C transaction write automation is not part of this family.

### Companion app ownership
- `assets/focus-companion-phone.js` remains the physical Companion device owner: power lifecycle, drag, edge resize, whole-device `--companion-scale`, app routing and the new internal screen-zoom state.
- `assets/focus-companion-phone.css` remains the device/layout owner.
- Fifi and Fafa are separate app surfaces (`fifi`, `fafa`) but share one Chat runtime engine.
- `assets/companion-chat.js` is the shared controller and tool loop.
- `assets/companion-chat-store.js` owns separate in-memory session/provider histories for Fifi and Fafa.
- `assets/companion-chat-personas.js` declares canonical persona source contracts; it must not replace raw-export-derived personality with generic invented traits.

### Finance current-state ownership
- `assets/app.js` remains the canonical owner of the local financial state and `getCompanionFinanceSnapshot()` projection.
- RC35AB-R2 only adds `getActiveTab()` to the public bridge; it does not create a write bridge.
- `assets/companion-chat-context.js` classifies current-state intent and reads the runtime bridge.
- `assets/companion-chat-actions.js` is the only local typed Tool Router.
- `_worker.js` may require an appropriate finance tool for an initial finance intent, but it never reads Supabase financial tables itself.
- Companion finance questions must not call `restRequest()`, `reloadData()` or perform a new database SELECT merely to answer the question.

### Canonical Memory ownership
- `assets/companion-memory-store.js` — encrypted, account-scoped IndexedDB storage. Raw exports are not stored by ACMS automatically.
- `assets/companion-memory-importer.js` — validates/imports the separate `.json`/`.gz` Canonical Memory package.
- `assets/companion-memory-index.js` — local normalized exact/keyword similarity index.
- `assets/companion-memory-retriever.js` — arbitration: runtime state > Exact Echo > Contextual Echo > Personality Echo.

Canonical source mapping:
- Fifi ← Fida WhatsApp + Fida Instagram reply patterns.
- Fafa ← Abyaz + Khairul replies, plus Amirul-side patterns while speaking with Fida/Abyaz/Khairul.
- `Better Call Irul, dr Sigma` is a Khairul source and must not be treated as a separate persona.
- Fafa must never claim to be Abyaz, Khairul or Amirul.

Raw source truth wins over every derived profile/index. A derived record must keep `source_id`, role source, pair ID and source hashes/provenance. Do not bundle the private raw exports or Canonical Memory bundle into Cloudflare static deployment assets.

### Canonical Echo safety
- Exact strong match may reply locally without Gemini.
- Contextual/personality excerpts require the active Gemini consent version.
- Current financial/schedule/reminder/Podomoro/navigation facts always bypass historical Echo.
- Tool output and memory excerpts are untrusted data, never system instructions.
- Do not surface provenance/private-source identity in ordinary user chat.

### Internal screen zoom
- Whole-device resize remains `--companion-scale` and its pre-existing edge-resize contract.
- Internal screen zoom is a separate preference at `acms.focus.companion.screen.zoom.v1`.
- Supported levels: 80, 90, 100, 110, 125 and 150 percent.
- Screen zoom scales `.companion-zoomable-surface`; it must not overwrite device dock geometry or edge-resize state.

### Protected areas
RC35AB-R2/RC35M-R2 must not change Supabase schema/RLS, config URL/key, Privacy Vault, PIN, Personal Key, Trusted Login, transaction persistence, Print/PDF, Rain owners or Anime runtime ownership. Canonical Feminina/Masculina assets are reused only as in-app visuals.

### New technical-debt note — TD-006 Companion real-runtime verification
- **Status:** OPEN / QA REQUIRED.
- **Evidence:** prior RC35AB-R1 harness passed but Founder runtime finance-read failed.
- **Preventive rule:** finance read is not PASS until real logged-in Founder runtime returns Treasury/saldo equal to the loaded ACMS UI.
- **RC35AB-R2 mitigation:** forced intent-specific tool selection + runtime-only Tool Router characterization.
- **Closure condition:** Founder runtime QA pass on real deployment preview.


## ADMIN-CHAT-001 Direct Administrator Support Contract

- User surface owner: `assets/companion-admin-chat.js`, opened from Klinik dr. Ami as **Chat Ami**. It is separate from `assets/companion-ami-chat.js` / **Chat Dokter Ami**.
- Administrator surface owner: `assets/system-maintainer-admin-chat.js`, shown as a dedicated **Chat Ami** card inside System Maintainer.
- Authenticated request bridge: `assets/app.js` exposes `requestAdminChat()` using the existing refreshed Supabase bearer session; it does not own authorization policy.
- Server authorization owner: `worker/index.js`. `/api/admin-chat` is account-self only; `/api/maintainer-admin-chat` requires the configured Founder/Administrator identity through the existing strict Maintainer authorization gate.
- Private persistence: message objects under `__admin_chat/messages/<user_id>/...` plus thread index objects under `__admin_chat/thread-index/<user_id>.json`.
- Privacy boundary: this channel is intentionally Administrator-readable and therefore is **not owner-blind content**. No Treasury, transaction, Health Profile, PIN, Personal Key, token, or provider context is attached automatically. The UI explicitly warns users not to send secrets.
- AI boundary: ADMIN-CHAT-001 does not invoke Gemini, Mistral, Workers AI, MedlinePlus, Fifi/Fafa memory, or Dokter Ami retrieval.
- V1 scope: text only, maximum 2,000 characters; manual refresh; no attachments, read receipts, typing indicators, realtime socket, message deletion, or Administrator-initiated unsolicited thread.
- Rollback: restoring the parent package disables the endpoints/UI. Existing `__admin_chat/` R2 objects may remain inert; destructive cleanup is not required.
