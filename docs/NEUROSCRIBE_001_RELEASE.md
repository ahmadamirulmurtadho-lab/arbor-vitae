# NeuroScribe 001

Founder scope: implement the 15 October NeuroScribe blueprint, with local notes available to signed-in users and optional server sync open only to administrators by default. System Maintainer can grant, revoke, or reset individual access and open general non-admin access.

Integration baseline: `feat/arbor-final-implementation` commit `6cbb467a038859068b89324be61cad7609e88bb0`. Preserves current 062 reader gestures, floating Companion, lessons, connector routes, and verified offline sessions. Ported from the initial NeuroScribe commit `5c542322f637446adf5dc62b4a03b5771059cc56`; do not deploy that earlier standalone branch over this baseline.

Production target: use `npm run deploy:production -- --dry-run`, then `npm run deploy:production`. This retains `wrangler.mahasiswa.jsonc`, the `mahasiswa` Worker, existing bindings, and `--keep-vars`.

## Implementation

- Existing Learning section and history preserved; no replacement of Finance, authentication, or payment flows.
- Account-scoped IndexedDB notes with local autosave, collections, tags, search, clinical/preclinical/lecture templates, source references, backlinks, manual recall scheduling, soft deletion, Markdown export, and checksummed JSON backup/restore.
- Reader and Thalamus capture panel preserves the source, document identity, and PDF page. Repeated capture of the same source consolidates into its existing note.
- Optional manual synchronization uses AES-GCM with PBKDF2-SHA256 (310,000 iterations), a random salt and IV, and account-bound additional authenticated data. Only ciphertext envelopes reach the server. The passphrase is not sent to the server or persisted by the feature.
- R2 uses the existing private binding, owner-scoped keys, conditional ETag writes, and conflict-preserving merge. No database migration or new production dependency.
- Default non-admin sync is denied server-side. The existing authenticated administrator and session-bound System Maintainer unlock are required for policy writes. Policy updates are conditional and audited without note contents.

## Validation

Local runtime tests cover encryption and wrong-user/wrong-passphrase rejection, backup integrity, conflict preservation, deletion/edit concurrency, default deny, admin access, personal grants, cross-origin rejection, maintainer unlock, CAS, plaintext rejection, and request size limits.

Browser tests cover local persistence after reload, offline edits, templates, sources, recall, backup/restore, trash recovery, PDF-source capture, encrypted synchronization, account switching, maintainer controls, and responsive widths 360/390/768/1440. On the integrated baseline, run `node --test tests/FOCUSED_062.mjs tests/NEUROSCRIBE_001_runtime.mjs` to verify current session/reader regression coverage together with NeuroScribe. The older 008/011 history suites assert historical build/auth contracts and are not the release gate for baseline 062.

## Limits and recovery

- Sync is explicit/manual and supports up to 3 MiB per encrypted request; local exports are available when the vault exceeds that limit.
- An already-loaded editor works offline. This change does not add an offline application-shell installer, so opening the main app from a cold offline browser still depends on the existing app shell.
- Local browser data is not encrypted by this feature; use a trusted device and export backup before clearing browser data.
- Exported JSON/Markdown is plaintext. Server passphrase loss cannot be repaired by an administrator; recover from an accessible local copy or backup.
- Source extraction is manual/capture-based; external pages are not mirrored. AI, OCR, a graph canvas, and full learning analytics remain subsequent roadmap phases.
- Deployment must be confirmed from CI/CD and production evidence. A commit or local test pass is not deployment.

## Design and delivery evidence

Direction: existing Arbor Vitae green/neutral palette; warm paper writing surface; serif title to identify the notebook; existing app typography for controls and text. ENERGY 2 / RHYTHM 2 / MOTION 1. No new illustration, icon family, or navigation module.

New controls have real handlers; empty/loading/error and local save failures are visible. Keyboard-visible focus and native dialog Escape behavior are retained. Browser tests check responsive overflow. Color pairs use dark ink on paper and white on dark green; no fabricated marketing or security certification claims.

## Rollback

Revert this feature commit to remove the UI and routes. Preserve IndexedDB and private R2 NeuroScribe records; do not delete user data during rollback. Sync policy is separate from existing account feature policy.
