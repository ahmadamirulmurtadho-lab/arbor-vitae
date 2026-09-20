import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import {fileURLToPath} from "node:url";
import {sanitizeOpenMedCalcRequest,extractOpenMedCalcRequest,normalizeOpenMedCalcResponse,calculateOpenMedCalc,renderOpenMedCalcCanonicalBlock,AMI_OPENMEDCALC_CONFIG} from "../worker/ami-openmedcalc.js";
import {classifyAmiMedicalToolIntent,executeAmiMedicalToolRoute,openMedCalcToolEvidence} from "../worker/ami-medical-tool-router.js";

const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
const worker=fs.readFileSync(path.join(root,"worker/index.js"),"utf8"),client=fs.readFileSync(path.join(root,"public/assets/companion-ami-chat.js"),"utf8"),publicConfig=fs.readFileSync(path.join(root,"public/config.js"),"utf8");
let pass=0,fail=0;async function check(name,fn){try{await fn();pass++;console.log(`PASS ${name}`);}catch(error){fail++;console.error(`FAIL ${name}: ${error.message}`);}}
const meld={is_on_dialysis:false,creatinine:1.4,bilirubin:2.1,inr:1.3};
const wells={active_cancer:false,bedridden_recently:false,calf_swelling:true,collateral_veins:false,entire_leg_swollen:false,localized_tenderness:true,pitting_edema:true,paralysis_paresis_or_plaster:false,previous_dvt:false,alternative_diagnosis_as_likely:false};
const response=(value,status=200)=>new Response(JSON.stringify(value),{status,headers:{"content-type":"application/json"}});

await check("CONTRACT-001 only audited V1 calculators enabled",()=>assert.deepEqual([...AMI_OPENMEDCALC_CONFIG.supported_calculators],["meld","meld_na","wells_dvt"]));
await check("CONTRACT-002 unsupported calculator rejected",()=>assert.equal(sanitizeOpenMedCalcRequest("wells_pe",{}).code,"UNSUPPORTED_CALCULATOR"));
await check("INPUT-001 explicit MELD fields accepted",()=>assert.deepEqual(sanitizeOpenMedCalcRequest("meld",meld).input_parameters,meld));
await check("INPUT-002 missing fields rejected instead of upstream defaults",()=>{const result=sanitizeOpenMedCalcRequest("meld",{creatinine:1});assert.equal(result.code,"MISSING_PARAMETERS");assert.ok(result.missing.includes("inr"));});
await check("INPUT-003 unexpected profile field rejected",()=>assert.equal(sanitizeOpenMedCalcRequest("meld",{...meld,health_profile:{}}).code,"PRIVATE_FIELD_REJECTED"));
await check("INPUT-004 unexpected unrelated history rejected",()=>assert.equal(sanitizeOpenMedCalcRequest("wells_dvt",{...wells,history:"raw conversation"}).code,"PRIVATE_FIELD_REJECTED"));
await check("INPUT-005 invalid numeric range rejected",()=>assert.equal(sanitizeOpenMedCalcRequest("meld",{...meld,creatinine:10}).code,"INVALID_PARAMETER"));
await check("INPUT-006 complete Wells boolean contract accepted",()=>assert.equal(sanitizeOpenMedCalcRequest("wells_dvt",wells).ok,true));
await check("PARSE-001 MELD explicit named values parsed",()=>{const parsed=extractOpenMedCalcRequest("Hitung skor MELD creatinine=1.4 bilirubin=2.1 inr=1.3 dialysis=false");assert.equal(parsed.ok,true);assert.deepEqual(parsed.input_parameters,meld);});
await check("PARSE-002 incomplete request reports missing parameters without call",()=>assert.equal(extractOpenMedCalcRequest("Hitung skor MELD creatinine=1.4").code,"MISSING_PARAMETERS"));
await check("ROUTE-001 supported calculation intent selected",()=>assert.equal(classifyAmiMedicalToolIntent("Hitung skor MELD creatinine=1 bilirubin=1 inr=1 dialysis=false").tool,"openmedcalc"));
await check("ROUTE-002 casual and unsupported calculation do not call tool",()=>{assert.equal(classifyAmiMedicalToolIntent("Halo").tool,null);assert.equal(classifyAmiMedicalToolIntent("Hitung CHA2DS2-VASc").tool,null);});

await check("HTTP-001 sends minimum exact MELD body",async()=>{let captured=null;const result=await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async(url,options)=>{captured={url,options};return response({success:true,score:12,message:"Canonical upstream interpretation",additional_info:"Upstream note"});}});assert.equal(result.ok,true);assert.equal(captured.url,"https://api.openmedcalc.org/meld");assert.deepEqual(JSON.parse(captured.options.body),meld);assert.deepEqual(Object.keys(JSON.parse(captured.options.body)).sort(),Object.keys(meld).sort());});
await check("HTTP-002 429 normalized",async()=>assert.equal((await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async()=>response({},429)})).error.code,"OPENMEDCALC_RATE_LIMIT"));
await check("HTTP-003 422 normalized",async()=>assert.equal((await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async()=>response({},422)})).error.code,"OPENMEDCALC_VALIDATION_ERROR"));
await check("HTTP-004 timeout normalized",async()=>{const result=await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async()=>{const error=new Error("timeout");error.name="AbortError";throw error;}});assert.equal(result.error.code,"OPENMEDCALC_TIMEOUT");});
await check("HTTP-005 malformed JSON normalized",async()=>assert.equal((await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async()=>new Response("bad",{status:200})})).error.code,"OPENMEDCALC_MALFORMED_RESPONSE"));
await check("HTTP-006 malformed score response rejected",()=>assert.equal(normalizeOpenMedCalcResponse({success:true,score:"not-number"},sanitizeOpenMedCalcRequest("meld",meld)).error.code,"OPENMEDCALC_MALFORMED_RESPONSE"));

await check("RESULT-001 upstream number remains canonical",async()=>{const result=await calculateOpenMedCalc({calculatorId:"meld",inputParameters:meld,fetchFn:async()=>response({success:true,score:12,message:"Tool says twelve",additional_info:"Tool note"})});assert.equal(result.result,12);assert.equal(result.canonical_numeric_result,true);assert.equal(result.model_must_not_recalculate,true);assert.equal(result.interpretation,"Tool says twelve");});
await check("RESULT-002 deterministic block cannot be replaced by model number",()=>{const normalized=normalizeOpenMedCalcResponse({success:true,score:12,message:"Tool interpretation",additional_info:null},sanitizeOpenMedCalcRequest("meld",meld),{calculatedAt:"2026-08-27T00:00:00.000Z"});const modelOutput="Model guessed 99";const final=`${modelOutput}\n\n${renderOpenMedCalcCanonicalBlock(normalized)}`;assert.match(final,/Hasil canonical Original MELD Score: 12/);assert.match(worker,/renderOpenMedCalcCanonicalBlock\(medicalToolState\?\.result\)/);assert.ok(final.indexOf("canonical Original MELD Score: 12")>final.indexOf("Model guessed 99"));});
await check("RESULT-003 educational warning always present",()=>{const normalized=normalizeOpenMedCalcResponse({success:true,score:2,message:null,additional_info:null},sanitizeOpenMedCalcRequest("meld",meld));assert.match(normalized.educational_use_warning,/Educational use only; not for patient care/);assert.match(renderOpenMedCalcCanonicalBlock(normalized),/not for patient care/);});
await check("RESULT-004 tool evidence preserves exact numeric result",()=>{const normalized=normalizeOpenMedCalcResponse({success:true,score:3,message:"Low",additional_info:null},sanitizeOpenMedCalcRequest("wells_dvt",wells));const evidence=openMedCalcToolEvidence(normalized)[0];assert.equal(evidence.result,3);assert.equal(evidence.canonical_tool_result,true);assert.equal(evidence.source_provider,"openmedcalc");});
await check("FAIL-001 unavailable calculator remains nonfatal router result",async()=>{const state=await executeAmiMedicalToolRoute({query:"Hitung skor MELD creatinine=1.4 bilirubin=2.1 inr=1.3 dialysis=false",fetchFn:async()=>{throw new Error("offline");}});assert.equal(state.called,true);assert.equal(state.ok,false);assert.equal(state.error.code,"OPENMEDCALC_UNREACHABLE");assert.deepEqual(state.evidence,[]);});
await check("FAIL-002 incomplete calculator never calls upstream",async()=>{let calls=0;const state=await executeAmiMedicalToolRoute({query:"Hitung skor MELD creatinine=1.4",fetchFn:async()=>{calls++;return response({});}});assert.equal(state.called,false);assert.equal(calls,0);assert.equal(state.error.code,"MISSING_PARAMETERS");});
await check("PRIV-001 module forbids automatic profile/raw chat",()=>{assert.equal(AMI_OPENMEDCALC_CONFIG.automatic_health_profile_input,false);assert.equal(AMI_OPENMEDCALC_CONFIG.raw_chat_input,false);assert.doesNotMatch(client,/OPENMEDCALC|api\.openmedcalc/);assert.doesNotMatch(publicConfig,/OPENMEDCALC|api\.openmedcalc/);});
await check("WIRE-001 OpenMedCalc is outside AI provider registry",()=>{assert.match(worker,/from "\.\/ami-openmedcalc\.js"/);assert.doesNotMatch(worker,/AI_PROVIDER_IDS[^;]*openmedcalc/);assert.match(worker,/OPENMEDCALC CANONICAL/);});

console.log(`AMI-OPENMEDCALC-001: ${pass}/${pass+fail} PASS`);if(fail)process.exitCode=1;
