# Student Tools 069

Base: deployed NeuroScribe 068, source 463bb1aac417f41a86233cbff865114e4f6c8ff4 and documentation d251d831eaa9273fa180d8a729fa227de65375f0. The notes repair remains intact.

## Behavior

- Account favorites use a separate, authenticated, owner-scoped R2 record and optimistic revision checks. Hearts are separate buttons at the upper right of each service card. The Favorites filter combines with search and category.
- Demo favorites use temporary session storage, never persistent R2 favorites. The demo dispatcher rejects persistent favorite writes. Expiry clears favorites and destroys the ambient session.
- Admin menu adds archive, restore archive and global ordering using keyboard/touch friendly up/down buttons. Archive retains service metadata and existing favorites. Delete and restoration of built-ins remain available. All mutations require existing server-side management permission.
- Existing catalogs receive the 15 newly approved defaults without restoring deleted original services. After the first catalog write, catalog_version 2 prevents deleted additions from reappearing.
- API configuration retains the encrypted DeepL/LanguageTool vault, fixed test endpoints, masked readback, save, disable, status, founder authorization and step-up checks. Closing the dialog while unlock is pending now prevents the subsequent save. No real provider keys were inserted or rotated.
- The butterfly remains visible but disabled for ordinary users in Encephalon and Lessons. Existing server permissions are unchanged.
- A Soft Murmur keeps a single iframe in a persistent document-level layer. Returning parks it without unloading it; a small dock reopens the same session or stops it. Account changes, expiry and explicit stop destroy it. Browser/tab closure and device background restrictions remain outside this persistence guarantee.
- Internal browser retains minimal navigation and an information dialog showing the real provider domain. No automatic external tab, security-header rewriting or content proxy was added. Downloads are permitted within the existing iframe sandbox; popups and top navigation remain prohibited.

## Approved catalog additions

PDF2Go (EPUB-to-PDF route), WeLib, QuillBot, HiPDF, Sci-Hub, CNVMP3, SnapInsta, FreeConvert, 123apps, PairDrop, Squoosh, SuperCook, MuscleWiki, Pixabay Music, A Soft Murmur. LK21 is excluded; Cobalt is deferred.

Official URLs are stored in public/assets/student-tools/catalog.json. Ten new icons are resized official favicons, not invented logos. Sites that declined icon retrieval retain a plainly visible name/initial fallback.

### Provider checks and limits, 2026-10-27

These are observations from this environment, not promises of end-to-end provider functionality. A 200 response does not prove embedding, login, conversion or download success.

| Site | Initial response / embedding headers |
| --- | --- |
| PDF2Go | 200, X-Frame-Options SAMEORIGIN; EPUB conversion exists on the official page |
| WeLib | 403 challenge, SAMEORIGIN |
| QuillBot | 403 challenge, SAMEORIGIN |
| HiPDF | 200, no initial frame restriction observed |
| Sci-Hub | 200 through direct HTTP client, upgrade-insecure-requests CSP; web retrieval tool could not open it |
| CNVMP3 | Web retrieval found the official service redirect; direct header probe unavailable |
| SnapInsta | Timeout/unreachable |
| FreeConvert | 200, DENY and frame-ancestors none |
| 123apps | 200, SAMEORIGIN and frame-ancestors self |
| PairDrop | 200, X-Frame-Options ALLOW (nonstandard), no CSP observed |
| Squoosh | 200, no initial frame restriction observed |
| SuperCook | 200, no initial frame restriction observed |
| MuscleWiki | 403, SAMEORIGIN and frame-ancestors self |
| Pixabay Music | 403 challenge, SAMEORIGIN |
| A Soft Murmur | 200, no initial frame restriction observed |

The catalog permits admin review/archive. The app does not claim blocked services are working. An iframe load event is not treated as proof of provider success. Full official-provider workflows, including EPUB-to-PDF and downloader results, were not validated. Universal internal browsing on the current web app cannot override provider embedding rules.

## Verification

Runtime suites: 65 cases passed across Student Tools 066/067/069, notes 001/068, Lessons 052/054, Encephalon presentation 053 and Admin Curation 063.

Student Tools browser checks passed with actual worker handlers and synthetic provider content: add/remove favorite, combined filter, reload persistence, account isolation, admin archive/restore with favorite retention, keyboard reorder/save/readback, 320/390/600/768/1024/1440/1920 widths, aligned columns/left edges, 44px heart targets, 200% text, internal information dialog, sandboxed download, same-frame audio context advancing across panel removal, explicit audio stop, loading failure/retry and demo expiry cleanup. No uncaught browser errors.

Existing 067 browser configuration checks passed, including key input clearing, focus, keyboard Escape, mobile dialog fit, close-during-unlock cancellation and non-admin controls. Real provider authentication still requires owner credentials and is not represented by synthetic test keys.

NeuroScribe browser regression passed: manual ranges, floating editing, delayed storage, offline save/reload, source grouping, templates, recall, exports, restore/trash, encrypted sync, account isolation and admin policy.

Pinned PDF.js runtime verification passed for all four files. Production dry-run passed: 6111 asset files; Worker 9249.72 KiB, gzip 3475.60 KiB. No binding/migration change.

Windows-only harness corrections: trim the CRLF terminator from test CSP headers, use the existing headless-shell executable and available Playwright package; align old cover-menu selectors with the existing library management menu. Assertions for ordinary users now require a visible disabled butterfly. These changes do not relax server authorization tests.

## Scoped design delivery gate

Design read: a student service catalog in the approved Arbor Finance green/paper palette, ENERGY 1 / RHYTHM 1 / MOTION 1. The symmetric grid is intentional for scanning equal-priority services; typography inherits the app. Whitespace separates filters from cards. Heart fill alone marks favorite state and also has aria-pressed and an action label. The dock shadow separates an active audio session from the current page. No new UI dependency, illustration, marketing claim or animation was introduced.

Hard gate PASS for this changed surface: real controls and data; loading/error/empty states; no invented claims or navigation; no overflow at tested widths; keyboard/focus and native dialog Escape checked. Provider limitations remain explicit.

Purpose/liveliness gate PASS: existing Arbor palette/type/motif preserved, card grid and favorite controls serve catalog retrieval, one accent marks favorites, no gratuitous decoration or motion. Fixed theme follows the owner's Arbor Finance direction.

Human/layout gate PASS for changed pairings, computed using WCAG luminance: ink #234b3b on paper #f5f4ec 8.89:1; muted #665e55 on white 6.37:1; selected heart #9a3e40 on white 6.69:1; focus #176c5a on white 6.31:1; control boundaries #8b8278 on white 3.78:1. Mobile and desktop screenshots were rendered and visually reviewed. Third-party pages are outside this scoped gate.

## Deployment

Pending publication: preview first, verify changed assets and demo behavior, then production with existing vars, all R2/DO bindings and cron schedules preserved. Completion evidence will be appended after publication. No production catalog, favorites or credentials were mutated for tests.
