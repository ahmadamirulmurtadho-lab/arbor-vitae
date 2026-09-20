"use strict";

import {canonicalOpenFdaDatasetUrl,canonicalOpenFdaRecordUrl,cleanOpenFdaIdentifier} from "./ami-medical-source.js";
import {fetchMedicalUpstream} from "./ami-medical-http.js";

const OPENFDA_BASE_URL="https://api.fda.gov";
const OPENFDA_TIMEOUT_MS=7000;
const OPENFDA_MAX_RESULTS=3;
const OPENFDA_MAX_QUERY_CHARS=120;
const OPENFDA_MAX_RESPONSE_BYTES=650000;
const CAUSALITY_WARNING="Reported association does not prove a causal relationship. FAERS reports are not verified treatment guidance and cannot establish incidence.";

const DATASETS=Object.freeze({
  drug_label:Object.freeze({id:"drug_label",path:"/drug/label.json",field:"openfda.generic_name"}),
  drug_event:Object.freeze({id:"drug_event",path:"/drug/event.json",field:"patient.drug.medicinalproduct"}),
  device_510k:Object.freeze({id:"device_510k",path:"/device/510k.json",field:"device_name"})
});
const SENSITIVE_PATTERNS=Object.freeze([
  {code:"EMAIL_PRESENT",re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i},{code:"URL_PRESENT",re:/\b(?:https?:\/\/|www\.)\S+/i},
  {code:"UUID_PRESENT",re:/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i},
  {code:"PHONE_LIKE_PRESENT",re:/(?:^|\s)(?:\+?62|0)\d[\d\s.-]{7,}\d(?:\s|$)/i},{code:"AUTH_TOKEN_LIKE_PRESENT",re:/\b(?:bearer\s+|eyJ[A-Za-z0-9_-]{12,}\.)/i}
]);
function cleanText(value,max=1000){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function cleanList(value,maxItems=8,maxChars=300){const out=[];for(const item of Array.isArray(value)?value:[]){const text=cleanText(item,maxChars);if(text&&!out.includes(text))out.push(text);if(out.length>=maxItems)break;}return Object.freeze(out);}
function failure(code,message,status=400,upstreamStatus=null,details={}){return Object.freeze({ok:false,error:Object.freeze({code,message,status,...(upstreamStatus?{upstream_status:upstreamStatus}:{}),...(details||{})})});}

export function sanitizeOpenFdaQuery(value){
  const query=cleanText(value,OPENFDA_MAX_QUERY_CHARS+1);if(!query)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Query openFDA kosong."});
  if(query.length>OPENFDA_MAX_QUERY_CHARS)return Object.freeze({ok:false,code:"QUERY_TOO_LONG",message:"Query openFDA melewati batas aman."});
  if(query.split(/\s+/).filter(Boolean).length>8)return Object.freeze({ok:false,code:"QUERY_TOO_BROAD",message:"Gunakan satu nama obat atau perangkat yang ringkas."});
  for(const rule of SENSITIVE_PATTERNS){if(rule.re.test(query))return Object.freeze({ok:false,code:rule.code,message:"Query ditolak karena mengandung data yang tidak perlu dikirim ke openFDA."});}
  if(!/^[\p{L}\p{N}\s'’()\-+.,/]+$/u.test(query))return Object.freeze({ok:false,code:"UNSAFE_CHARACTERS",message:"Query openFDA mengandung karakter yang tidak didukung."});
  return Object.freeze({ok:true,query});
}

export function extractOpenFdaRequest(value){
  const raw=cleanText(value,5000);if(!raw)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Query openFDA kosong."});
  const lower=raw.toLowerCase();let dataset="";
  if(/\b(?:faers|adverse\s+event|kejadian\s+tidak\s+diinginkan|laporan\s+efek\s+samping|efek\s+samping)\b/.test(lower))dataset="drug_event";
  else if(/\b(?:device|perangkat|alat\s+kesehatan|510\s*\(?k\)?|510k)\b/.test(lower))dataset="device_510k";
  else dataset="drug_label";
  const scientificPart=raw.split(/(?:[.;]\s*|\s+)\b(?:tampilkan|cantumkan|sertakan|buat(?:kan)?\s+tabel|format(?:kan)?|urutkan)\b/i)[0]||raw;
  const stripped=scientificPart
    .replace(/\b(?:openfda|fda|faers|510\s*\(?k\)?|510k)\b/ig," ")
    .replace(/\b(?:tolong|apa|cari(?:kan)?|temukan|lihat|jelaskan|uraikan|tampilkan|data|informasi|publik|laporan|label|drug|obat|device|perangkat|alat\s+kesehatan|adverse\s+event|kejadian\s+tidak\s+diinginkan|efek\s+samping|untuk|tentang|mengenai|dari|menurut|menggunakan|gunakan|pakai|bernama|canonical|kanonik|sumber|resmi|link|tautan|hasil)\b/ig," ")
    .replace(/[?:]+/g," ").replace(/\s+/g," ").replace(/^[\s,.-]+|[\s,.-]+$/g,"");
  const sanitized=sanitizeOpenFdaQuery(stripped||raw);return sanitized.ok?Object.freeze({...sanitized,dataset}):sanitized;
}

function buildOpenFdaUrl(dataset,query,{limit=OPENFDA_MAX_RESULTS,apiKey=""}={}){
  const definition=DATASETS[dataset];if(!definition)return null;
  const url=new URL(`${OPENFDA_BASE_URL}${definition.path}`);if(String(apiKey||"").trim())url.searchParams.set("api_key",String(apiKey).trim());
  const escaped=String(query).replace(/([\\"])/g,"\\$1");url.searchParams.set("search",`${definition.field}:"${escaped}"`);url.searchParams.set("limit",String(Math.max(1,Math.min(OPENFDA_MAX_RESULTS,Number(limit)||OPENFDA_MAX_RESULTS))));return url;
}

async function readJsonBounded(response){
  const declared=Number(response?.headers?.get?.("content-length")||0);if(Number.isFinite(declared)&&declared>OPENFDA_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENFDA_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){const text=await response.text();if(text.length>OPENFDA_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENFDA_RESPONSE_TOO_LARGE"});return JSON.parse(text);}
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";try{while(true){const {done,value}=await reader.read();if(done)break;size+=value?.byteLength||0;if(size>OPENFDA_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"OPENFDA_RESPONSE_TOO_LARGE"});text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}finally{try{reader.releaseLock();}catch{}}
}

function normalizeDrugLabel(item){const openfda=item?.openfda&&typeof item.openfda==="object"?item.openfda:{},identifier=cleanOpenFdaIdentifier("drug_label",item?.id),title=cleanText(openfda.brand_name?.[0]||openfda.generic_name?.[0]||"FDA drug label",300);return Object.freeze({record_id:identifier||null,source_identifier:identifier||null,source_title:identifier?`openFDA drug label — ${title}`:null,source_url:identifier?canonicalOpenFdaRecordUrl("drug_label",identifier):null,effective_time:cleanText(item?.effective_time,40)||null,generic_names:cleanList(openfda.generic_name,6),brand_names:cleanList(openfda.brand_name,6),manufacturer_names:cleanList(openfda.manufacturer_name,6),product_ndc:cleanList(openfda.product_ndc,8,80),indications_and_usage:cleanList(item?.indications_and_usage,2,3500),warnings:cleanList(item?.warnings||item?.warnings_and_cautions,2,3500),adverse_reactions:cleanList(item?.adverse_reactions,2,3500)});}
function normalizeDrugEvent(item){const identifier=cleanOpenFdaIdentifier("drug_event",item?.safetyreportid),reactions=cleanList((Array.isArray(item?.patient?.reaction)?item.patient.reaction:[]).map((entry)=>entry?.reactionmeddrapt),12,180),drugs=cleanList((Array.isArray(item?.patient?.drug)?item.patient.drug:[]).map((entry)=>entry?.medicinalproduct),12,180);return Object.freeze({report_id:identifier||null,source_identifier:identifier||null,source_title:identifier?`openFDA FAERS report ${identifier}`:null,source_url:identifier?canonicalOpenFdaRecordUrl("drug_event",identifier):null,receive_date:cleanText(item?.receivedate,40)||null,serious:String(item?.serious||"")==="1",reactions,reported_drugs:drugs,causality_warning:CAUSALITY_WARNING});}
function normalizeDevice510k(item){const identifier=cleanOpenFdaIdentifier("device_510k",item?.k_number),title=cleanText(item?.device_name,300)||"FDA 510(k) device record";return Object.freeze({k_number:identifier||null,source_identifier:identifier||null,source_title:identifier?`openFDA 510(k) ${identifier} — ${title}`:null,source_url:identifier?canonicalOpenFdaRecordUrl("device_510k",identifier):null,device_name:cleanText(item?.device_name,300)||null,applicant:cleanText(item?.applicant,300)||null,decision_date:cleanText(item?.decision_date,40)||null,decision_code:cleanText(item?.decision_code,80)||null,product_code:cleanText(item?.product_code,80)||null,statement_or_summary:cleanText(item?.statement_or_summary,500)||null});}

export function normalizeOpenFdaResponse(dataset,query,payload,{retrievedAt=new Date().toISOString(),limit=OPENFDA_MAX_RESULTS}={}){
  if(!DATASETS[dataset])return failure("OPENFDA_UNSUPPORTED_DATASET","Dataset openFDA tidak didukung.",400);
  if(!payload||typeof payload!=="object"||Array.isArray(payload)||!Array.isArray(payload.results))return failure("OPENFDA_MALFORMED_RESPONSE","Respons openFDA tidak dapat dinormalisasi.",502);
  const safeLimit=Math.max(1,Math.min(OPENFDA_MAX_RESULTS,Number(limit)||OPENFDA_MAX_RESULTS));
  const normalize=dataset==="drug_label"?normalizeDrugLabel:dataset==="drug_event"?normalizeDrugEvent:normalizeDevice510k;
  const results=Object.freeze(payload.results.slice(0,safeLimit).map(normalize));
  if(results.some((item)=>!item.source_identifier||!item.source_url))return failure("OPENFDA_RECORD_IDENTIFIER_INVALID","Record openFDA tidak memiliki identifier canonical yang valid.",502);
  const rawTotal=Number(payload?.meta?.results?.total),totalCount=Number.isFinite(rawTotal)&&rawTotal>=0?rawTotal:results.length;if(totalCount<results.length)return failure("OPENFDA_METADATA_INCONSISTENT","Jumlah hasil openFDA tidak konsisten.",502);
  const datasetSourceUrl=canonicalOpenFdaDatasetUrl(dataset);if(!datasetSourceUrl)return failure("OPENFDA_SOURCE_UNAVAILABLE","Sumber dataset openFDA tidak dapat diverifikasi.",502);
  return Object.freeze({ok:true,schema_version:"hcms.ami-openfda.v2",dataset,source:"openfda",source_provider:"openfda",attribution:"openFDA — U.S. Food and Drug Administration",dataset_source_url:datasetSourceUrl,query:cleanText(query,OPENFDA_MAX_QUERY_CHARS),retrieved_at:cleanText(retrievedAt,40),total_count:totalCount,result_count:results.length,dataset_context:dataset==="drug_event"?"Public FAERS adverse-event reports; associations are reported, unverified, and non-causal.":dataset==="drug_label"?"Public FDA drug product labeling data; not individualized treatment guidance.":"Public FDA 510(k) device records; clearance records are not individualized treatment guidance.",causality_warning:dataset==="drug_event"?CAUSALITY_WARNING:null,results});
}

export async function queryOpenFda({dataset,query,limit=OPENFDA_MAX_RESULTS,apiKey="",fetchFn=fetch,timeoutMs=OPENFDA_TIMEOUT_MS,retrySleepFn}={}){
  const sanitized=sanitizeOpenFdaQuery(query);if(!sanitized.ok)return failure(sanitized.code,sanitized.message,400);
  const url=buildOpenFdaUrl(dataset,sanitized.query,{limit,apiKey});if(!url)return failure("OPENFDA_UNSUPPORTED_DATASET","Dataset openFDA tidak didukung.",400);
  const transport=await fetchMedicalUpstream(url.toString(),{method:"GET",headers:{Accept:"application/json"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn:retrySleepFn,allowedResponseHosts:["api.fda.gov"]});
  if(!transport.ok)return failure(transport.timed_out?"OPENFDA_TIMEOUT":"OPENFDA_UNREACHABLE","openFDA belum dapat dijangkau.",502,null,{attempt_count:transport.attempt_count,error_class:transport.error_class});
  const response=transport.response;
  if(Number(response?.status)===404)return normalizeOpenFdaResponse(dataset,sanitized.query,{meta:{results:{total:0}},results:[]},{retrievedAt:new Date().toISOString(),limit});
  if(!response?.ok){const status=Number(response?.status||0)||null;return failure(status===429?"OPENFDA_RATE_OR_DAILY_LIMIT":status===403?"OPENFDA_AUTH_OR_LIMIT":"OPENFDA_UPSTREAM_ERROR",status===429?"openFDA mencapai rate/daily limit.":status===403?"openFDA menolak autentikasi atau batas akses.":"openFDA mengembalikan respons yang tidak berhasil.",status===429?429:502,status,{attempt_count:transport.attempt_count});}
  let payload;try{payload=await readJsonBounded(response);}catch(error){return failure(error?.code||"OPENFDA_MALFORMED_RESPONSE","Respons openFDA tidak dapat dibaca.",502);}
  return normalizeOpenFdaResponse(dataset,sanitized.query,payload,{retrievedAt:new Date().toISOString(),limit});
}

export function renderOpenFdaCanonicalBlock(result){
  if(!result?.ok||!result.dataset)return "";
  if(result.safety_policy_only===true)return `⚠️ ${cleanText(result.causality_warning||CAUSALITY_WARNING,800)}`;
  const head=`🏛️ Dataset canonical openFDA: ${result.dataset} (${Number(result.result_count||0)} hasil terbatas)`;
  const records=(result.results||[]).map((item)=>`• ${cleanText(item.source_title,300)} — identifier: ${cleanText(item.source_identifier,120)}`);
  return [head,...records,result.dataset==="drug_event"?`⚠️ ${CAUSALITY_WARNING}`:cleanText(result.dataset_context,500),result.dataset_source_url?"Sumber resmi: openFDA":""].filter(Boolean).join("\n");
}

export const AMI_OPENFDA_CONFIG=Object.freeze({base_url:OPENFDA_BASE_URL,timeout_ms:OPENFDA_TIMEOUT_MS,max_results:OPENFDA_MAX_RESULTS,max_query_chars:OPENFDA_MAX_QUERY_CHARS,supported_datasets:Object.freeze(Object.keys(DATASETS)),optional_environment:Object.freeze(["OPENFDA_API_KEY"]),no_key_mode_supported:true,bulk_download_enabled:false,causality_warning:CAUSALITY_WARNING});
