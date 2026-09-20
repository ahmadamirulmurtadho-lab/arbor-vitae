# TREASURY-CARD-EDIT-001 — QA 2026-08-21

## Finding
- ID: UX-TREASURY-001
- Area: Dashboard Treasury / Settings handoff
- Founder request: existing arrow on each Treasury card must be clickable and open the corresponding existing Treasury editor. Dashboard front appearance must not be redesigned.
- Parent: `ACMS_HCMS_REMOVE_RADIO_001_CANDIDATE_2026-08-21.zip`

## Implementation
1. Preserved the existing `.account-card::after` visible arrow exactly as the visual owner.
2. Added an invisible 28x28 hit target directly over that arrow, account-scoped with `data-dashboard-edit-account`.
3. Added delegated Dashboard click routing in `app.js`.
4. Click routes to the existing `settings` tab and opens only the matching `.treasury-settings-editor`.
5. The selected editor state is kept through the immediate Settings re-render caused by private logo refresh.
6. Leaving Settings clears the transient editor selection.
7. Cache-bust tokens for the changed frontend assets were updated.

## Files changed
- `public/index.html`
- `public/assets/app.js`
- `public/assets/dashboard-r7-hotfix4.js`
- `public/assets/styles.css`
- Added QA harness and documentation only.

## No-touch areas
- Invitation/auth flow: unchanged.
- Supabase/Neon schema: unchanged.
- RLS: unchanged.
- Radio removal state: preserved.
- Calendar, alarm, music, Ami, finance calculations: no functional changes.

## Deterministic/static QA
- TREASURY-CARD-EDIT-001 harness: **10/10 PASS**
- CAPABILITY-UNBLOCK-001 harness: **PASS**
- COMP-MUSIC-001 harness: **26/26 PASS**
- CORR-CAL-001-R1 harness: **21/21 PASS**
- AUTH-CORR-02 invitation finalization harness: **PASS**
- `node --check public/assets/app.js`: PASS
- `node --check public/assets/dashboard-r7-hotfix4.js`: PASS
- Invite SHA-256 remains `9cc7a480f4886d3c52334fd32705dfbe3b00a890790f1716227ba1ff96ca89e5`.

## Visual contract
No visible Dashboard control was added. The existing pseudo-element arrow remains the visible arrow. The new button is transparent/opacity 0 and occupies the same 28x28 position. Keyboard focus may intentionally show an accessibility outline.

## Runtime QA required
Status: **NOT RUN**.
Founder should verify after deploy:
1. Dashboard cards look unchanged.
2. Clicking the arrow on Treasury A opens Settings and expands Treasury A editor.
3. Clicking the arrow on Treasury B opens Treasury B editor, not A.
4. Existing `Kelola` button still opens/closes the same editor.
5. Saving Treasury name/kind/logo still works as before.
6. Returning to Dashboard preserves normal dashboard layout.

## Risk
Low-to-medium UI routing risk. Main risk is wrong-account targeting or editor state collapsing after Settings re-render; both are explicitly handled by account ID and persistent transient state.

## Rollback
Restore the four changed production files from the parent REMOVE_RADIO_001 candidate. No DB rollback required.
