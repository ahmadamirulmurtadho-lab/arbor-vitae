# Release 064 execution handoff

Production has NOT been deployed. The selected execution environment disconnected immediately before the production command could be run.

Latest code commit: 16bfdd9f49fbd24b6039dae5fc8ac839b90d8b0c on feat/companion-ui-explore-064. PR: #110. Subsequent documentation-only commits do not change the deployable code.

Latest deployed preview: https://mahasiswa-explore-preview.arborvitae.workers.dev
Preview version: 01d4bee6-7dba-47d8-805b-1aa05074aee8.
Prior production version: c7df5840-8e9f-4091-a5f7-d81e927e9f0a (release 063).

Saved Windows build checkout: C:/Users/Infinix/Documents/Codex/2026-10-23/new-chat-2/arbor-build. It contains the real package/config and release code, with node_modules pointing to D:/arbor-vitae/node_modules. Do not upload the fake verification package.json from arbor-integrated.

Completed evidence: 50 runtime cases passed before the final portal/orphan fixes; the updated demo workerd integration and native UI browser test passed after those fixes. Real five-minute lifecycle passed with server interval exactly 300000 ms, multi-tab, refresh, device-clock tamper check, registration-only end screen, browser cleanup, customer sentinel preserved and fresh repeat. BYOK regression passed. Native browser PDF upload and notes refresh passed. Remote preview generated real Workers AI text and Finance data. Direct remote Learning consent GET/POST/catalog passed in 269 ms, explicit session end returned 410 afterward.

Do not overclaim remote browser coverage: the combined remote browser test passed portal/menu/notes but timed out waiting for Learning consent completion. An isolated remote Learning smoke was started; its result was not retrieved before environment disconnect. Read work/preview-learning-smoke.log on reconnect. Final regression tool call also lost its result on disconnect; do not invent its outcome.

Next: finish/recover the isolated Learning smoke, then run node node_modules/wrangler/bin/wrangler.js deploy --config wrangler.mahasiswa.jsonc --keep-vars from arbor-build. Existing Windows Wrangler encrypted OAuth was valid; do not read/export credentials and do not rotate ACMS_PROVIDER_VAULT_KEY. User has explicitly authorized deployment repeatedly; no further permission request is needed.

After deploy verify https://mahasiswa.arborvitae.workers.dev/api/version shows ARBOR-EXPLORE-064-RC1, root and local icons load, unauthenticated private/admin APIs remain denied, demo start and Finance/consent/PDF work, one real configured AI request works, end rejects later access, and current cron triggers remain intact. Record the actual production version and update release report/PR.

The old repository CI/CD workflow targets a different legacy hostname and generic wrangler config; it was deliberately not used as a fallback. No production CI workflow or customer data was modified.
