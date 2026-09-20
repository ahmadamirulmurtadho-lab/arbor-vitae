import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {extractExplicitPmidIntent,extractNcbiLiteratureQuery} from "../worker/ami-ncbi.js";
import {extractOpenMedCalcRequest,normalizeOpenMedCalcResponse,renderOpenMedCalcCanonicalBlock} from "../worker/ami-openmedcalc.js";
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute,renderMedicalToolCanonicalBlock} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8");
let pass=0,fail=0;
async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}

await check("NCBI-003-001 presentation PMID is not exact lookup",()=>assert.deepEqual(extractExplicitPmidIntent("Jelaskan patofisiologi demam menurut PubMed. Cari sumber ilmiah yang relevan dan sertakan PMID serta link."),{matched:false,ok:true,pmid:null}));
await check("NCBI-003-002 table PMID header is not exact lookup",()=>assert.deepEqual(extractExplicitPmidIntent("Berikan 3 artikel PubMed tentang dengue dalam tabel: Judul | PMID | Tahun | Sumber."),{matched:false,ok:true,pmid:null}));
await check("NCBI-003-003 exact numeric PMID still works",()=>assert.deepEqual(extractExplicitPmidIntent("Cari identitas artikel PMID 35147913"),{matched:true,ok:true,pmid:"35147913"}));
await check("NCBI-003-004 direct malformed PMID still fails closed",()=>assert.equal(extractExplicitPmidIntent("PMID abc").code,"INVALID_PMID"));
await check("NCBI-003-005 fever literature prompt minimizes to topic",()=>assert.equal(extractNcbiLiteratureQuery("Jelaskan patofisiologi demam menurut PubMed. Cari sumber ilmiah yang relevan dan sertakan PMID serta link.").query,"patofisiologi demam"));
await check("NCBI-003-006 table prompt minimizes to dengue",()=>assert.equal(extractNcbiLiteratureQuery("Berikan 3 artikel PubMed tentang dengue dalam tabel: Judul | PMID | Tahun | Sumber.").query,"dengue"));

const wellsPrompt="Gunakan OpenMedCalc untuk menghitung Wells Score DVT. Pasien: nyeri sepanjang vena dalam ya, seluruh tungkai bengkak ya, perbedaan lingkar betis > 3 cm ya, pitting edema ya, lainnya tidak, diagnosis alternatif tidak lebih mungkin.";
await check("OMC-003-001 Wells Score DVT classifier is recognized",()=>{const r=classifyAmiMedicalToolIntent(wellsPrompt);assert.equal(r.intent,"clinical_calculation");assert.equal(r.tool,"openmedcalc");});
await check("OMC-003-002 natural Wells values are fully deterministic",()=>{const r=extractOpenMedCalcRequest(wellsPrompt);assert.equal(r.ok,true);assert.deepEqual(r.input_parameters,{active_cancer:false,bedridden_recently:false,calf_swelling:true,collateral_veins:false,entire_leg_swollen:true,localized_tenderness:true,pitting_edema:true,paralysis_paresis_or_plaster:false,previous_dvt:false,alternative_diagnosis_as_likely:false});});
await check("OMC-003-003 canonical upstream score remains authoritative",()=>{const req=extractOpenMedCalcRequest(wellsPrompt);const result=normalizeOpenMedCalcResponse({success:true,score:4,message:"DVT likely"},req,{calculatedAt:"2026-08-30T00:00:00Z"});assert.equal(result.ok,true);assert.equal(result.result,4);assert.match(renderOpenMedCalcCanonicalBlock(result),/canonical.*: 4/i);});

const fdaSafety="Kalau openFDA punya laporan adverse event untuk suatu obat, apakah itu membuktikan obat tersebut menyebabkan efek samping itu?";
await check("FDA-003-001 causality question routes to deterministic safety intent",()=>{const r=classifyAmiMedicalToolIntent(fdaSafety);assert.equal(r.intent,"fda_adverse_event_causality");assert.equal(r.tool,"openfda");});
await check("FDA-003-002 causality question performs no upstream fetch",async()=>{let calls=0;const state=await executeAmiMedicalToolRoute({query:fdaSafety,fetchFn:async()=>{calls++;throw new Error("must not call");}});assert.equal(calls,0);assert.equal(state.ok,true);assert.equal(state.called,false);assert.match(renderMedicalToolCanonicalBlock(state),/tidak membuktikan/i);assert.match(renderMedicalToolCanonicalBlock(state),/insidensi/i);});

await check("MEDLINE-003-001 explicit MedlinePlus deterministic path exists",()=>{assert.match(worker,/explicitMedlinePlus/);assert.match(worker,/service_mode:"medlineplus_deterministic"/);assert.match(worker,/ami_verified_source_links:collectAmiVerifiedSourceLinks\(medicalToolState,medlinePlusState\)/);});
await check("MEDLINE-003-002 explicit path requires verified MedlinePlus evidence",()=>{assert.match(worker,/medlinePlusState\?\.result\?\.ok&&Number\(medlinePlusState\?\.evidence_count\|\|0\)>0/);});

console.log(`AMI-MEDICAL-RUNTIME-003: ${pass}/${pass+fail} PASS`);
if(fail)process.exitCode=1;
