"use strict";

import {canonicalOpenMedCalcUrl} from "./ami-medical-source.js";
import {fetchMedicalUpstream} from "./ami-medical-http.js";

const OPENMEDCALC_BASE_URL="https://api.openmedcalc.org";
const OPENMEDCALC_TIMEOUT_MS=7000;
const OPENMEDCALC_MAX_RESPONSE_BYTES=120000;
const EDUCATIONAL_WARNING="Educational use only; not for patient care. Hasil kalkulator tidak menggantikan penilaian klinis tenaga kesehatan.";

const CALCULATORS=Object.freeze({
  meld:Object.freeze({
    id:"meld",path:"/meld",label:"Original MELD Score",
    fields:Object.freeze({is_on_dialysis:Object.freeze({type:"boolean"}),creatinine:Object.freeze({type:"number",minExclusive:0,maxExclusive:10}),bilirubin:Object.freeze({type:"number",minExclusive:0,maxExclusive:10}),inr:Object.freeze({type:"number",minExclusive:0,maxExclusive:10})}),
    required:Object.freeze(["is_on_dialysis","creatinine","bilirubin","inr"])
  }),
  meld_na:Object.freeze({
    id:"meld_na",path:"/meld-na",label:"MELD-Na Score",
    fields:Object.freeze({is_on_dialysis:Object.freeze({type:"boolean"}),creatinine:Object.freeze({type:"number",minExclusive:0,maxExclusive:10}),bilirubin:Object.freeze({type:"number",minExclusive:0,maxExclusive:10}),inr:Object.freeze({type:"number",minExclusive:0,maxExclusive:10}),sodium:Object.freeze({type:"number",minExclusive:110,maxExclusive:160})}),
    required:Object.freeze(["is_on_dialysis","creatinine","bilirubin","inr","sodium"])
  }),
  wells_dvt:Object.freeze({
    id:"wells_dvt",path:"/wells-dvt",label:"Wells Criteria for DVT",
    fields:Object.freeze({active_cancer:Object.freeze({type:"boolean"}),bedridden_recently:Object.freeze({type:"boolean"}),calf_swelling:Object.freeze({type:"boolean"}),collateral_veins:Object.freeze({type:"boolean"}),entire_leg_swollen:Object.freeze({type:"boolean"}),localized_tenderness:Object.freeze({type:"boolean"}),pitting_edema:Object.freeze({type:"boolean"}),paralysis_paresis_or_plaster:Object.freeze({type:"boolean"}),previous_dvt:Object.freeze({type:"boolean"}),alternative_diagnosis_as_likely:Object.freeze({type:"boolean"})}),
    required:Object.freeze(["active_cancer","bedridden_recently","calf_swelling","collateral_veins","entire_leg_swollen","localized_tenderness","pitting_edema","paralysis_paresis_or_plaster","previous_dvt","alternative_diagnosis_as_likely"])
  })
});

const FORBIDDEN_KEYS=/^(?:name|nama|email|user|user_id|account|account_id|uuid|profile|health_profile|history|conversation|chat|message|treasury|transaction|pin|personal_key|cryptokey|token|secret)$/i;
function cleanText(value,max=500){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function failure(code,message,status=400,upstreamStatus=null,details={}){return Object.freeze({ok:false,error:Object.freeze({code,message,status,...(upstreamStatus?{upstream_status:upstreamStatus}:{}),...(details||{})})});}

function cleanBoolean(value){
  if(typeof value==="boolean")return value;
  const text=String(value??"").trim().toLowerCase();
  if(["true","ya","yes","1"].includes(text))return true;
  if(["false","tidak","no","0"].includes(text))return false;
  return null;
}

export function sanitizeOpenMedCalcRequest(calculatorId,inputParameters){
  const id=String(calculatorId||"").trim().toLowerCase(),calculator=CALCULATORS[id];
  if(!calculator)return Object.freeze({ok:false,code:"UNSUPPORTED_CALCULATOR",message:"Calculator ID tidak didukung oleh kontrak OpenMedCalc yang telah diverifikasi."});
  if(!inputParameters||typeof inputParameters!=="object"||Array.isArray(inputParameters))return Object.freeze({ok:false,code:"INPUT_PARAMETERS_REQUIRED",message:"Parameter kalkulator wajib diberikan secara eksplisit."});
  const inputKeys=Object.keys(inputParameters);
  for(const key of inputKeys){
    if(FORBIDDEN_KEYS.test(key))return Object.freeze({ok:false,code:"PRIVATE_FIELD_REJECTED",message:`Field ${key} tidak boleh dikirim ke OpenMedCalc.`});
    if(!Object.hasOwn(calculator.fields,key))return Object.freeze({ok:false,code:"UNEXPECTED_PARAMETER",message:`Parameter ${key} tidak termasuk kontrak ${id}.`});
  }
  const missing=calculator.required.filter((key)=>!Object.hasOwn(inputParameters,key));
  if(missing.length)return Object.freeze({ok:false,code:"MISSING_PARAMETERS",message:"Parameter kalkulator belum lengkap.",missing:Object.freeze(missing)});
  const params={};
  for(const [key,rule] of Object.entries(calculator.fields)){
    const raw=inputParameters[key];
    if(rule.type==="boolean"){
      const value=cleanBoolean(raw);if(value===null)return Object.freeze({ok:false,code:"INVALID_PARAMETER",message:`Parameter ${key} harus boolean.`});params[key]=value;continue;
    }
    const value=Number(raw);
    if(!Number.isFinite(value)||(rule.minExclusive!==undefined&&value<=rule.minExclusive)||(rule.maxExclusive!==undefined&&value>=rule.maxExclusive))return Object.freeze({ok:false,code:"INVALID_PARAMETER",message:`Parameter ${key} berada di luar kontrak yang diverifikasi.`});
    params[key]=value;
  }
  return Object.freeze({ok:true,calculator_id:id,endpoint:calculator.path,label:calculator.label,input_parameters:Object.freeze(params)});
}

function parseNamedValues(text){
  const values={};
  const re=/\b([a-z][a-z0-9_]*)\s*=\s*(true|false|ya|tidak|yes|no|[-+]?\d+(?:\.\d+)?)/gi;let match;
  while((match=re.exec(String(text||""))))values[String(match[1]).toLowerCase()]=match[2];
  return values;
}

function clauseBoolean(clause){
  const value=String(clause||"").toLowerCase();
  if(/\b(?:tidak|no|false|negatif|tanpa)\b/.test(value))return false;
  if(/\b(?:ya|yes|true|positif|ada)\b/.test(value))return true;
  return true;
}

function parseWellsDvtNaturalLanguage(text,named){
  const values={...named},lower=String(text||"").toLowerCase();
  const clauses=lower.split(/[,;\n]+|\.(?:\s|$)/).map((item)=>item.trim()).filter(Boolean);
  const patterns=[
    ["active_cancer",/\b(?:active cancer|kanker aktif|keganasan aktif)\b/],
    ["bedridden_recently",/\b(?:bedridden|tirah baring|bed rest|operasi besar|major surgery)\b/],
    ["calf_swelling",/\b(?:calf swelling|betis).*(?:3\s*cm|>\s*3\s*cm|lebih dari 3\s*cm)/],
    ["collateral_veins",/\b(?:collateral veins?|vena kolateral|vena superfisial kolateral)\b/],
    ["entire_leg_swollen",/\b(?:entire leg swollen|seluruh tungkai (?:bengkak|membengkak)|pembengkakan seluruh tungkai)\b/],
    ["localized_tenderness",/\b(?:localized tenderness|nyeri tekan|nyeri).*(?:vena dalam|deep venous|deep vein)/],
    ["pitting_edema",/\b(?:pitting edema|edema pitting)\b/],
    ["paralysis_paresis_or_plaster",/\b(?:paralisis|paresis|paralysis|imobilisasi plester|plaster immobil)/],
    ["previous_dvt",/\b(?:riwayat dvt|previous dvt|dvt sebelumnya)\b/],
    ["alternative_diagnosis_as_likely",/\b(?:diagnosis alternatif|alternative diagnosis)\b/]
  ];
  for(const clause of clauses){
    for(const [key,re] of patterns){
      if(Object.hasOwn(values,key)||!re.test(clause))continue;
      if(key==="alternative_diagnosis_as_likely"&&/\b(?:tidak|not)\b.*\b(?:lebih|sama|as|more|likely|mungkin)\b/.test(clause))values[key]=false;
      else values[key]=clauseBoolean(clause);
    }
  }
  if(/\b(?:lainnya|yang lain|sisanya)\s+(?:tidak|no|false|negatif)\b/.test(lower)){
    for(const key of CALCULATORS.wells_dvt.required)if(!Object.hasOwn(values,key))values[key]=false;
  }
  return values;
}

export function extractOpenMedCalcRequest(query=""){
  const text=cleanText(query,5000),lower=text.toLowerCase();
  let calculatorId="";
  if(/\bmeld[-\s]?na\b/.test(lower))calculatorId="meld_na";
  else if(/\bmeld\b/.test(lower))calculatorId="meld";
  else if(/\bwells(?:['’]s)?(?:\s+(?:score|skor|criteria|kriteria))?\s+(?:dvt|trombosis\s+vena\s+dalam)\b/.test(lower))calculatorId="wells_dvt";
  if(!calculatorId)return Object.freeze({ok:false,code:"UNSUPPORTED_CALCULATOR",message:"Kalkulator yang diminta belum termasuk kontrak V1."});
  let named=parseNamedValues(lower);
  const aliases={dialysis:"is_on_dialysis",dialisis:"is_on_dialysis",kreatinin:"creatinine",bilirubin_total:"bilirubin",natrium:"sodium",na:"sodium"};
  for(const [alias,canonical] of Object.entries(aliases)){if(Object.hasOwn(named,alias)&&!Object.hasOwn(named,canonical))named[canonical]=named[alias];delete named[alias];}
  if(calculatorId==="wells_dvt")named=parseWellsDvtNaturalLanguage(lower,named);
  const sanitized=sanitizeOpenMedCalcRequest(calculatorId,named);
  return sanitized.ok?sanitized:Object.freeze({...sanitized,calculator_id:calculatorId,input_parameters:Object.freeze(named)});
}

async function readJsonBounded(response){
  const declared=Number(response?.headers?.get?.("content-length")||0);if(Number.isFinite(declared)&&declared>OPENMEDCALC_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENMEDCALC_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){const text=await response.text();if(text.length>OPENMEDCALC_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENMEDCALC_RESPONSE_TOO_LARGE"});return JSON.parse(text);}
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value?.byteLength||0;if(size>OPENMEDCALC_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENMEDCALC_RESPONSE_TOO_LARGE"});text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}finally{try{reader.releaseLock();}catch{}}
}

export function normalizeOpenMedCalcResponse(payload,sanitizedRequest,{calculatedAt=new Date().toISOString()}={}){
  const verifiedRequest=sanitizeOpenMedCalcRequest(sanitizedRequest?.calculator_id,sanitizedRequest?.input_parameters);
  if(!verifiedRequest.ok||!payload||typeof payload!=="object"||Array.isArray(payload)||payload.success!==true||typeof payload.score!=="number"||!Number.isFinite(payload.score))return failure("OPENMEDCALC_MALFORMED_RESPONSE","Hasil OpenMedCalc tidak dapat dinormalisasi.",502);
  const sourceUrl=canonicalOpenMedCalcUrl(verifiedRequest.calculator_id);if(!sourceUrl)return failure("OPENMEDCALC_SOURCE_UNAVAILABLE","Sumber resmi kalkulator tidak dapat diverifikasi.",502);
  return Object.freeze({ok:true,schema_version:"hcms.ami-openmedcalc.v2",calculator_id:verifiedRequest.calculator_id,calculator_label:verifiedRequest.label,input_parameters:verifiedRequest.input_parameters,result:payload.score,interpretation:cleanText(payload.message,1200)||null,additional_info:cleanText(payload.additional_info,1800)||null,tool_attribution:"OpenMedCalc",source_provider:"openmedcalc",source_identifier:verifiedRequest.calculator_id,source_title:`OpenMedCalc — ${verifiedRequest.label}`,source_url:sourceUrl,educational_use_warning:EDUCATIONAL_WARNING,calculated_at:cleanText(calculatedAt,40),canonical_numeric_result:true,model_must_not_recalculate:true});
}

export async function calculateOpenMedCalc({calculatorId,inputParameters,fetchFn=fetch,timeoutMs=OPENMEDCALC_TIMEOUT_MS,retrySleepFn}={}){
  const sanitized=sanitizeOpenMedCalcRequest(calculatorId,inputParameters);if(!sanitized.ok)return failure(sanitized.code,sanitized.message,400);
  const transport=await fetchMedicalUpstream(`${OPENMEDCALC_BASE_URL}${sanitized.endpoint}`,{method:"POST",headers:{Accept:"application/json","Content-Type":"application/json"},body:JSON.stringify(sanitized.input_parameters),redirect:"error"},{fetchFn,timeoutMs,sleepFn:retrySleepFn});
  if(!transport.ok)return failure(transport.timed_out?"OPENMEDCALC_TIMEOUT":"OPENMEDCALC_UNREACHABLE","OpenMedCalc belum dapat dijangkau.",502,null,{attempt_count:transport.attempt_count,error_class:transport.error_class});
  const response=transport.response;
  if(!response?.ok){const status=Number(response?.status||0)||null;return failure(status===429?"OPENMEDCALC_RATE_LIMIT":status===422?"OPENMEDCALC_VALIDATION_ERROR":"OPENMEDCALC_UPSTREAM_ERROR",status===429?"OpenMedCalc sedang membatasi permintaan.":status===422?"Parameter ditolak oleh OpenMedCalc.":"OpenMedCalc mengembalikan respons yang tidak berhasil.",status===429?429:502,status,{attempt_count:transport.attempt_count});}
  let payload;try{payload=await readJsonBounded(response);}catch(error){return failure(error?.code||"OPENMEDCALC_MALFORMED_RESPONSE","Respons OpenMedCalc tidak dapat dibaca.",502);}
  return normalizeOpenMedCalcResponse(payload,sanitized,{calculatedAt:new Date().toISOString()});
}

export function renderOpenMedCalcCanonicalBlock(result){
  if(!result?.ok||!Number.isFinite(Number(result.result)))return "";
  const interpretation=cleanText(result.interpretation,800),info=cleanText(result.additional_info,800);
  return [`🧮 Hasil canonical ${cleanText(result.calculator_label||result.calculator_id,160)}: ${String(result.result)}`,interpretation?`Interpretasi tool: ${interpretation}`:"",info?`Catatan tool: ${info}`:"",`Tool: OpenMedCalc`,result.source_url?"Sumber resmi: OpenMedCalc":"",EDUCATIONAL_WARNING].filter(Boolean).join("\n");
}

export const AMI_OPENMEDCALC_CONFIG=Object.freeze({base_url:OPENMEDCALC_BASE_URL,timeout_ms:OPENMEDCALC_TIMEOUT_MS,supported_calculators:Object.freeze(Object.keys(CALCULATORS)),educational_use_warning:EDUCATIONAL_WARNING,automatic_health_profile_input:false,raw_chat_input:false});
