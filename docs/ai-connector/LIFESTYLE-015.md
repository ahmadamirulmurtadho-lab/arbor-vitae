# Arbor Vitae lifestyle connector 0.5

Founder direction, 17 October 2026: the application serves student lifestyle use. This explicit direction supersedes earlier PIN/owner-blind/device-review product requirements for Finance. Login, verified account ownership, OAuth scopes, current curator permissions and connection revocation remain enforced. Deployment uses local PowerShell and Wrangler; GitHub CI is not the deployment gate.

## Resulting behavior

- Finance reads directly from the account server. A write is successful only after the server confirms its durable commit. New edits are not cached or queued offline.
- PIN setup, PIN unlock, recovery-entry dialogs, no-PIN opt-in controls and the Finance Server menu are removed from the active application flow. Historical encryption support is read-only; it never creates a replacement vault or deletes historical keys.
- Initial plugin authorization covers direct server Finance, chosen scopes, optional persistent access and applicable Learning terms. No device pairing or application review is required for Finance operations. Old device IDs are accepted as compatibility arguments and do not restore device review. Pairing is absent from tools/list; old pairing URLs enter the ordinary login flow.
- The exact login entry is **Akses Plugin GPT**, below registration, without an underline and with a 44px touch target.
- Main Budget Treasury is selected in the application's own Settings panel. The plugin can identify it but has no tool to set it. Only active Budget accounts are selectable. Daily expenses without a named account use it. Otherwise a missing account returns `needs_account` with actual Treasury choices, without writing anything. Explicit accounts take precedence.
- Treasury creation/editing, transaction editing, account changes and undo are server operations. A transaction result names the Treasury used. Request IDs deduplicate identical retries; explicitly stale revisions are rejected. No tool transfers bank money.
- Dashboard, remaining Budget, all Finance record types, debt/receivables, classifications, historical periods and closure logs are available through owner-scoped server tools. Paginated reads continue until `next_offset=null`. Aggregate calculations inspect the entire requested date range. Candidate duplicate summaries explicitly indicate further candidates.
- Report audit independently recomputes totals, compares supplied report totals, and reconciles observed balances at their observation dates. Instructions distinguish records, calculations and hypotheses; consider periods, classification, duplicate entries, opening balances and sync; recommend contacting the administrator with concrete discrepancies. Analysis does not edit the ledger.
- Activated student accounts can publish Drive PDF contributions through `arbor_add_book_from_drive` under the existing native ownership contract. Actual source access/PDF checks remain in place. Missing bibliographic metadata is explicitly provisional rather than invented.
- Authorized curators can save web links directly through `arbor_add_thalamus_link`. Catalog revision is read automatically; unrelated resources remain. Publication is independent of verification: a new link remains visibly pending and does not gain a fabricated verification date.
- Finance workspace header stays fixed during scroll on desktop and Android-sized layouts. A measured spacer prevents initial content overlap; print returns the header to normal flow. Existing blue identity is retained with darker tones for text contrast.

## Historical data

Opening Finance automatically initializes its server store when needed. Browser-held session/device keys decode historical ciphertext locally before a complete, verified import; plaintext sources can also initialize from the server without an open device. Source snapshots are re-read before commit; table inventories, relationships and duplicate/revision conflicts are checked. Original sources are not deleted. Legacy admin-fee envelopes are decoded so linked fees remain linked.

Already-existing historical outbox items are reconciled using their original request IDs. Only a confirmed item is retired, after retaining a recovery copy. Conflicts remain preserved and are reported. This compatibility handling creates no new offline editing mode or outbox.

If historical encryption keys are unavailable, old data cannot be decrypted automatically. The application explicitly explains that the original browser/key is needed, preserves the source, and does not enable an empty replacement ledger. Removing a PIN interface cannot reconstruct an unavailable encryption key. This boundary is intentional and is not reported as successful recovery.

## Verification

- Connector core: 54 tests, including real workerd SQLite durability, deduplication, account isolation, direct Budget routing, account changes/undo, pagination, source initialization and scope/role revocation.
- Browser: 6 tests with desktop Chrome and Pixel 7 Android emulation. Native login/return, initial consent, revoke, keyboard/mobile/themes, real native Finance entry, main Budget setting, fixed header/print, online writes, offline rejection, historical outbox retirement and historical-key decoding are covered.
- Learning native regression: 19 Node test entries, including contribution ownership matrices, source/database failure cleanup, Thalamus native routes and honest pending publication. Upstream Auth/Drive/Neon services in these tests are fixtures, not claimed production writes.
- Actual rendered login-link contrast exceeds 11:1 on both tested layouts. Consent, Budget fields and header colors pass a WCAG luminance calculation; header calculation includes a conservative white-pattern overlay.
- Production-config Wrangler dry-run succeeded. Production deployment and post-deployment evidence are recorded separately after publication.

Physical Android hardware and a real account's historical decryption were not available for this test run. No invented production book/link was created. ChatGPT's own permission policy is controlled by its host and cannot be disabled by this repository. Ordinary ledger writes are accurately marked non-destructive; deletion and administrator operations retain truthful metadata.

The Khairul Rp26,000 receivable payment to BNI dated 16 October 2026 remains unconfirmed. Development tests do not constitute recording that real transaction.

## Anti-slop delivery gate

Scope: the changed login entry, initial authorization, Budget selection, Finance header and related messages. Preserve existing Arbor identity and navigation; no redesign. ENERGY 1 / RHYTHM 1 / MOTION 1. Native panels and clear actions provide the focal points; only existing feedback/motion remains.

- R-02 PASS: new visible text has no decorative em dash; historical copy is preserved.
- R-03 PASS: browser checks cover 320/600/900/1440 widths, Android emulation and 200% consent text without overflow.
- R-17 PASS: no invented usage, uptime or performance statistics were added.
- R-18 PASS: no testimonials or fictional people were added.
- R-23 PASS: no new logo, illustration, avatar or stock asset was generated; existing identity is retained.
- R-24 PASS: login entry resolves to the existing same-origin authorization page; native navigation is exercised.
- R-25 PASS: rendered link samples exceed 11:1; formula checks cover changed text surfaces and contrast-adjusted header tones.
- R-26 PASS: Budget save, consent, decline/revoke and navigation controls execute actual handlers in browser tests.
- R-27 PASS: loading disables submission; empty selection, `needs_account`, offline failure and unavailable-key states are explicit.
- R-28 PASS: no generic FAQ was introduced.
- R-32 PASS: consent keyboard focus/Enter and visible focus outlines pass browser checks; link uses current-color focus outline.
- R-33 PASS: UI changes are source patches; no external source-replacement script was used. Line-ending normalization is formatting only.
- R-34 PASS: authorization layout, focus and session states are checked in light and dark themes.
- R-35 PASS: actual local Worker and Chromium tests ran; main Budget selection/save and fixed header were exercised, not just rendered.
- R-36 PASS: no claim of unavailable-key recovery, physical-device testing, verified website content or real payment receipt.
- R-37 PASS: final founder instructions established the direction before coding; existing product identity remains.
- R-38 PASS: provisional source metadata is explicitly labeled; fixture records are confined to tests.
- R-01 PASS: retained blue header gradient identifies Finance; darker tones serve measured contrast.
- R-04 PASS: existing navigation icons remain; no generic AI icon set added.
- R-06 PASS: existing typography remains; no new display font or tracked marketing label.
- R-07 PASS: no decorative grid, blueprint or dot background added.
- R-08 PASS: no decorative arrow collection added.
- R-09 PASS: no promotional capsules added; native status labels report actual state.
- R-10 PASS: no new glass panels added.
- R-12 PASS: native panel elevation remains; no blanket shadow style added.
- R-13 PASS: no glow treatment added.
- R-14 PASS: Budget setting is one native functional panel, not a feature-card grid.
- R-19 PASS: no new template animation added; fixed header responds to layout measurements.
- R-22 PASS: no generic illustration added.
- Liveliness PASS: declared low-motion direction matches the preserved product; logo, native Finance header and concrete Budget form remain focal points.
- C-1 PASS: link placement, server mode, initial consent and app-only main Budget follow explicit founder instructions.
- C-2 PASS: changed controls have tested handlers and server results.
- C-3 PASS: each new section serves account access, storage clarity or Budget routing.
- C-4 PASS: browser checks cover mobile, keyboard, consent expiry/failure, offline operation and unavailable keys.
- C-5 PASS: testing and deployment limits are explicitly recorded.
- R-05 PASS: no generic marketing-page template introduced.
- R-11 PASS: native panel/input/button shapes remain; no universal pill styling added.
- R-15 PASS: actions name their purpose: Izinkan koneksi, Cabut koneksi, Simpan kantong utama.
- R-16 PASS: no AI marketing buzzwords added.
- R-20 PASS: Arbor logo, existing native screens and Finance navigation remain recognizable.
- R-21 PASS: no forced theme change; both authorization themes pass.
- R-29 PASS: existing palette retained; the header uses related blue tones for readability.
- R-30 PASS: no third-party product layout or branding copied.
- R-31 PASS: each changed visual decision has a functional reason stated above.

Deployment gate requires successful tests, a production-config build, preserved bindings and post-deployment asset/auth checks. No production deployment success is inferred from GitHub CI.

## Finance loading follow-up

The user subsequently confirmed the reported loading screen eventually completed. The follow-up removes private logos from the critical data-loading path and bounds their network/body download, merges six initial read requests behind one existing session/access check, and retains complete pagination. No offline copy is introduced. Large-ledger classification queries are chunked and use one JSON-bound list per SQL filter; a concurrent taxonomy initializer must finish before readiness. Browser regression uses 1,205 transactions and their classifications, a deliberately blocked logo, and both desktop and Android emulation. The last row retains its classification; loading ends with real data ready. Cache versions for the three changed scripts are refreshed. Production and test evidence is recorded in the deployment report.
