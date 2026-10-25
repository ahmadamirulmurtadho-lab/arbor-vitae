# Incident065: recovery deployed, seven imports published, preview partial
25 October2026 (Asia/Jakarta). Supersedes incomplete state in ARBOR_INCIDENT_065_CHECKPOINT.md. Entire attached specification is NOT yet complete.

## Root cause and actual repair
Runtime Ajv compilation invoked new Function and failed in workerd with EvalError. 150 unique schemas now compile at build time into checked-in static validators; helper imports normalize CommonJS/ESM exports. Unknown schema fails closed. No schema/auth/role checks removed.
Second defect: missing operation returned transport HTTP404, which terminated MCP session. It now returns structured tool error OPERATION_NOT_FOUND/outcomeUNKNOWN. Live existing-operation status returnsCOMPLETE.
Request correlation and safe stage logging remain; no tokens/private payloads logged in report.

## Production
URL https://mahasiswa.arborvitae.workers.dev
Latest confirmed Worker version29face2e-acbb-44fc-a7cc-0e9471bf0b84.
Earlier first repair b5b7bb20-c1a7-4e68-90b6-64fd4afe7100.
Source branch fix/connector-runtime-validation-065, PR111.
Static repair commit b335536731f516b4cb384c508a789a6e304bf613.
Operation fix/source checkpoint d4455a20531b3e786bb80e307cb82ad60c8991ee.
Deployment25October2026; exact wall-clock deployment time not extracted, retained in local Wrangler log.
Rollback reference16c04ec3-e42c-456b-ad8d-b42b7f9b59cd (diagnostic only; still had runtime validator defect). Preincident UI release d98cbc0a-e37b-439a-9140-b6108595d230 also had defect; do not call either a connector recovery.
All three existing cron schedules retained.
42 regressions passed, including actual workerd all-registry validator execution, OAuth/security, role/scope, import semantics and account isolation. Further22 security tests passed including explicit404-operation-then-next-tool success (overlaps earlier tests; do not sum as64 unique).
17 additional read-only functions live tested successfully; runtime/access/search/status/import reported incident tools now work.83 exposed tools catalogued, matrix states individual live coverage honestly.

## Encephalon
Seven requested PDFs published with exact requested zα- titles (native catalog omits.pdf), label Zα-Bela Negara, native source identity deduplication and per-item readback. Excluded UUD book04c08d60-27bb-58f0-8aae-f1ecee74ac9b unchanged at2026-10-25T11:49:34.269028+00:00.
Old request IDs both OPERATION_NOT_FOUND, outcomeUNKNOWN. Catalog initially contained only excluded book in label. New bounded source-identity imports3+3+1 proceeded.
Session1 request AV_ZABN_20261025_RECOVER_SESSION1_003: first2COMPLETE; Jurnal_DPD UNCERTAIN dueLIBRARY_DATA_API_UNAVAILABLE. Explicit native book readback returnednull; same-source reconcile AV_ZABN_20261025_SESSION1_RECONCILE_004 then COMPLETE, no duplicate.
Session2 AV_ZABN_20261025_RECOVER_SESSION2_005: first2COMPLETE, thirdQUEUED due time budget. Continuation AV_ZABN_20261025_SESSION2_CONTINUE_006 published PPKn.
Session3 AV_ZABN_20261025_RECOVER_SESSION3_007 COMPLETE, and operation-status readbackCOMPLETE.
Final label catalog8entries: sevennew +oneexcluded. See import JSON for IDs/titles.
Native browser first-page render verified for first6: page counts2,112,271,131,88,22. Combined test stalled awaiting BPUPKI (12197735bytes); isolated fresh-session retry was attempted at disconnect, result unknown. Do not claim all7reader tests passed.
MCP Sartono parse succeeded with OCR_REQUIRED; BPUPKI page1 MCP attempt returned generic internal error. This specialized PDF extraction remains unresolved despite core connector recovery. Do not reimport the book to fix parser behavior.

## Student Tools
Known deployed preview https://mahasiswa-explore-preview.arborvitae.workers.dev
Known version645012ee-7a88-4e21-aab6-ffdc03b940a0.
Exactly9official sites/order, official favicons/Photopea official icon, searchable/filterable grid mobile2/desktop3, internal header back/name/refresh/info/close with no address bar, domain available in information dialog. No silent external popup.
5providers BLOCKED embedding by their CSP/XFO: PDF24, LanguageTool, DeepL, diagrams.net, MolView.
4PARTIAL: iLovePDF,MyBib,Excalidraw,Photopea. No blocking response header observed; primary functions/upload/download NOT verified and not claimedPASS.
Browser test passed all9logos, order,320/390/768/1440layout without overflow, shell open/info/close for9 and zero popups.
Later probe encountered a portal refresh race removing Tools view. Local candidate changes ArborPortal.show to preserve active Student Tools history state. Subsequent preview deploy was attempted in functions exec cell52 at environment disconnect; neither execution completion nor deployment ID verified.
Android native WebView runtime absent in this repository/session: compatibility NOT_TESTED, not simulated as native support.
Admin website management not implemented; current source lacks generic service-catalog management.
Student Tools has NOT been deployed to production, per explicit attached instruction.
Temporary brand-new mahasiswa-student-tools-preview upload was stopped before completion; existing preview reused.

## Safety and scope
Automatic review rejected restoring old-looking frontend baselines; byte-for-byte comparison against LIVE /index.html and LIVE /assets/arbor-portal.js proved removing only own new preview insertion preserved current production exactly. Then safe separation was accepted. No customer files or data deleted.
Low disk was addressed by deleting only verified non-junction generated arbor-build/.wrangler/tmp and .wrangler/out-064-r2, after absolute workspace-bound checks.
App-backed plugin identity/configuration preserved. No safety bypass. No unrelated Finance mutations.

## Disconnection / resume
Windows execution unavailable again. Latest cell52 interrupted; do not invent results.
Workspace C:/Users/Infinix/Documents/Codex/2026-10-23/new-chat-2/arbor-build includes preview source and tests.
IMPORTANT local public/index.html,public/assets/arbor-portal.js,public/_headers and public/assets/student-tools are PREVIEW changes. Do not deploy local tree to production until preview changes safely separated and reviewed.
Production baseline frontend was verified via actual live response, not guessed old commit. Preview source still needs Git checkpoint (binary logos remain local).
Files: worker/connector/registry.js, compiled-validators.js, compiled-schema-index.json; scripts/build-connector-validators.mjs; tests/CONNECTOR_065_validation.mjs; tests/AI_CONNECTOR_001_security.mjs; tests/RECOVERY_065_browser.cjs.
Logs: work/pdf065-browser.log (sixverified), work/pdf065-last.log (may/notexist), work/student065-browser.log (shellPASS), work/student065-probe.log (later race), work/deploy065-preview-final.log (attempt unknown), work/deploy065-operation.log (production success).
Next: verify interrupted call state; finish BPUPKI reader/parser investigation; rerun deterministic portal-show-preserves-grid test; verify preview fix and primary4site functions where providers permit; checkpointpreview source in separate branch; complete role/mutation audit in isolated fixtures; refresh final reports. Student Tools production needs separate authorization perattachment.
