# Arbor Vitae incident 065 — verified checkpoint
25 October 2026, Asia/Jakarta. **NOT COMPLETE.**

## A. Confirmed root cause
Existing ChatGPT connection reaches current production /mcp; early responses503 surfaced as generic -32603 internal errors. Current domain healthy; old acms-companion-neon-preview.acmsreports.workers.dev fails DNS, but log correlation proves this incident uses current domain.
Deployed safe diagnostic revealed:
request_id d0256213-5c48-41b8-874c-d47c69342aec
stage tool_execution, error_name EvalError
frames: at new Function; at Ajv2.compileSchema; at Ajv2.inlineOrCompile; at Ajv2.resolveRef.
registry.js lazily compiles Ajv schemas on tool invocation. Workerd rejects dynamic Function construction. Prior lazy compilation avoided startupCPU but does not solve this runtime constraint.

## B. Actual deployed changes
worker/connector/index.js adds random correlation, safe stage/function logging, and structured authenticated JSON-RPC error data instead of undifferentiated HTTP503. No credential logging, auth relaxation, schema bypass or automatic retry.
Production diagnostic deployment: 16c04ec3-e42c-456b-ad8d-b42b7f9b59cd.
URL https://mahasiswa.arborvitae.workers.dev
Build identifier remains ARBOR-EXPLORE-064-RC2; do not confuse build metadata with deployment ID.
24 security/workerd/delegation tests passed before this deployment.
Post-deploy MCP reports CONNECTOR_UNAVAILABLE with request ID, and logs confirm EvalError above. **This is diagnostic improvement, not recovery.**
Rollback reference: d98cbc0a-e37b-439a-9140-b6108595d230.
Source in this branch is reconstructed from the exact recorded diagnostic edits against3aa35b; compare to local before next deployment.

## C. Repair in local workspace — NOT deployed
arbor-build/scripts/build-connector-validators.mjs compiles150 unique input/output schemas with Ajv standalone.
arbor-build/worker/connector/compiled-validators.js and compiled-schema-index.json generated.
registry.js replaced runtime Ajv with static imports, lookup and fail-closed unknown schema behavior.
First ESM run exposed require(...) helpers in generated output; changed helpers to static imports for ajv runtime ucs2length/equal and updated generator.
Subsequent suite still failed; complete failing output not retrieved before environment disconnected. Do NOT deploy this candidate yet.
New tests/CONNECTOR_065_validation.mjs tests all registry validators inside workerd. Its Miniflare options need convertV4MiniflareOptions (installed v4-style converter). An attempted correction/read of full failure log was interrupted; verify whether saved.
Other failing tests include AI_CONNECTOR_005_learning.mjs reading undefined structuredContent; inspect full log before assuming only test harness issue.
Files remain on Windows workspace C:/Users/Infinix/Documents/Codex/2026-10-23/new-chat-2/arbor-build.
Logs work/repair065-tests.log, work/workerd065.log, work/incident-065-tail.log.
Raw tail may contain headers: do not publish it; use sanitized stage summaries only.
functions.wait cell31 was interrupted during log read/test harness edit; result unknown.
Execution environment became unavailable; no CLI deploy/testing can run while disconnected.

## D. Plugin audit
83 tools exposed in current connected tool catalog. Matrix in ARBOR_INCIDENT_065_TOOL_AUDIT.json.
4 tool names live reproduced failure (runtime/access/search/status); 79 others BLOCKED for functional live audit. No live PASS claimed.
Source registry additionally contains hidden, feature-gated, productivity and deprecated/device definitions; local inventory >100, exact total needs retained script output, not inferred from150 schema count.
Plugin source identity: plugin_asdk_app_6ad1fcda478481919c60a9f4b4e0a6eb; App asdk_app_6ad1fcda478481919c60a9f4b4e0a6eb. Current package App-backed only .app.json +manifest. No connection configuration edited. Update-plugin skill read; do not replace its app identity or permissions.
No safety-check bypass attempted. Reconnect alone is not a remedy for confirmed workerd validator defect.

## E. Encephalon — no writes attempted
Old operation status requests AV_ZABN_20261025_FOLDER8_BATCH1_001 and AV_ZABN_20261025_SESSION1_3FILES_002 failed at MCP. Status is UNKNOWN, not failed. Reconcile after connector recovery; do not create blind replacement writes.
All seven requested files remain NOT VERIFIED / NOT IMPORTED BY THIS TURN:
1. zα-Sartono Pride🔥🔥 —1y6IuoVm7FDvCNrpglfMnf4lhCJ14txYr
2. zα-JM_Edisi_08_Agustus_2018 —1veZsqohurtZkg4tZAM3KNo82IBvGtMO3
3. zα-Jurnal_DPD —1FXwwVcJnToJM59e6e-rpjv-tV__e4u5f
4. zα-kumpulan-soal-lomba-cerdas-cermat-lcc-4-pilar-mpr-ri_compress —1CtpU4m-PLMrSE0O2yTqKg_AwwUnQgAYK
5. zα-risalah_sidang_Perkara 2 dan 3.puu-2007, 18 April 2007 2007 —1kxDoOgNt74sGAU-bsr5rNZwLovSAsraV
6. zα-Buku-Murid-PPKn-Pendidikan-Pancasila-dan-Kewarganegaraan-Bab-3-Fase-D (1) —13FKY7obB8tPS6c5cGTnQFX8thLmp80NT
7. zα-RisalahSidangBPUPKI-PPKU-UUD1945 —1v2UbLs1COwjHc69BrGQ5Uv2jZQ17_sHt
Label Zα-Bela Negara. Existing catalog extension policy applies. No bibliographic recuration.
Exclude1tN6OfvdF4moPTfHR3203vJRhcGRn6UCd.
Storage/catalog/PDF-read/duplicate verification all UNKNOWN until reconciliation.

## F. Student Tools — investigation only
Nine official roots responded200. Embedding blocked by provider XFO/CSP for PDF24, LanguageTool, DeepL, diagrams.net and MolView. iLovePDF/MyBib/Excalidraw/Photopea lacked those blocking response headers in this probe: PARTIAL, not functional PASS.
No cards/logos/browser/admin UI implemented yet. No Android/WebView execution tested.
Keep exact requested order and official URLs from attachment. No tenth website.
Attachment explicitly requires separate production approval for Student Tools; implement/test preview first. Do not deploy it with the critical hotfix.

## Resume
1. Restore Windows execution and inspect complete failed suite.
2. Fix static validator generator/helpers and validate workerd test with converter.
3. Add real MCP valid/invalid tests under workerd; ensure all schemas invoke without new Function; run relevant security/import/delegation regressions.
4. Verify complete pinned PDF runtime; deploy critical repair only, correlate live runtime/access/search/status and import.
5. Reconcile old operation IDs; complete sessions3+3+1 using source-identity idempotence and catalog/PDF readback.
6. Complete83-exposed +additional registry audit, clearly distinguish unavailable roles/features.
7. Implement Student Tools in separate preview with official logos and honest embedding statuses; test primary actions, uploads/downloads, mobile2/desktop3 columns, back/close/site-info.
8. Record final production ID, commits, tests, real import outcomes; do not claim completion until verified.
