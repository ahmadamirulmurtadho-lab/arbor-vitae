"use strict";

import {canonicalRxNavUrl,canonicalRxNormRecordUrl,cleanPositiveNumericIdentifier} from "./ami-medical-source.js";
import {fetchMedicalUpstream} from "./ami-medical-http.js";

const RXNORM_BASE_URL="https://rxnav.nlm.nih.gov/REST";
const RXNORM_TIMEOUT_MS=6500;
const RXNORM_MAX_QUERY_CHARS=120;
const RXNORM_MAX_RESPONSE_BYTES=250000;

const SENSITIVE_PATTERNS=Object.freeze([
  {code:"EMAIL_PRESENT",re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i},{code:"URL_PRESENT",re:/\b(?:https?:\/\/|www\.)\S+/i},
  {code:"UUID_PRESENT",re:/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i},
  {code:"PHONE_LIKE_PRESENT",re:/(?:^|\s)(?:\+?62|0)\d[\d\s.-]{7,}\d(?:\s|$)/i},{code:"AUTH_TOKEN_LIKE_PRESENT",re:/\b(?:bearer\s+|eyJ[A-Za-z0-9_-]{12,}\.)/i}
]);
function cleanText(value,max=500){return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim().slice(0,max);}
function failure(code,message,status=400,upstreamStatus=null,details={}){return Object.freeze({ok:false,error:Object.freeze({code,message,status,...(upstreamStatus?{upstream_status:upstreamStatus}:{}),...(details||{})})});}

export function sanitizeRxNormDrugQuery(value){
  const query=cleanText(value,RXNORM_MAX_QUERY_CHARS+1);
  if(!query)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Nama obat kosong."});
  if(query.length>RXNORM_MAX_QUERY_CHARS)return Object.freeze({ok:false,code:"QUERY_TOO_LONG",message:"Nama obat melewati batas aman."});
  if(query.split(/\s+/).filter(Boolean).length>8)return Object.freeze({ok:false,code:"QUERY_TOO_BROAD",message:"Gunakan satu nama obat atau produk yang ringkas."});
  for(const rule of SENSITIVE_PATTERNS){if(rule.re.test(query))return Object.freeze({ok:false,code:rule.code,message:"Nama obat ditolak karena mengandung data yang tidak perlu dikirim ke RxNorm."});}
  if(!/^[\p{L}\p{N}\s'’()\-+.,/]+$/u.test(query))return Object.freeze({ok:false,code:"UNSAFE_CHARACTERS",message:"Nama obat mengandung karakter yang tidak didukung."});
  return Object.freeze({ok:true,query});
}

export function extractRxNormDrugQuery(value){
  const raw=cleanText(value,5000);if(!raw)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Nama obat kosong."});
  if(/\b(?:interaksi|interaction|interaction\s+checker)\b/i.test(raw))return Object.freeze({ok:false,code:"INTERACTION_SCOPE_UNSUPPORTED",message:"RxNorm V1 tidak digunakan sebagai interaction checker universal."});
  const scientificPart=raw.split(/(?:[.;]\s*|\s+)\b(?:tampilkan|cantumkan|sertakan|buat(?:kan)?\s+tabel|format(?:kan)?|urutkan)\b/i)[0]||raw;
  const stripped=scientificPart
    .replace(/\b(?:rxnorm|rxnav|rxcui)\b/ig," ")
    .replace(/\b(?:tolong|apa|berapa|cari(?:kan)?|temukan|identifikasi|normalisasi|standardisasi|standarisasi|berikan|tampilkan|jelaskan|nama|obat|drug|generik|generiknya|merek|brand|dagang|kandungan|setara|untuk|dari|adalah|dengan|menurut|menggunakan|gunakan|pakai|bernama|canonical|kanonik|sumber|resmi|link|tautan)\b/ig," ")
    .replace(/[?:]+/g," ").replace(/\s+/g," ").replace(/^[\s,.-]+|[\s,.-]+$/g,"");
  return sanitizeRxNormDrugQuery(stripped||raw);
}

function cleanRxcui(value){return cleanPositiveNumericIdentifier(value);}
async function readJsonBounded(response){
  const declared=Number(response?.headers?.get?.("content-length")||0);if(Number.isFinite(declared)&&declared>RXNORM_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"RXNORM_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){const text=await response.text();if(text.length>RXNORM_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"RXNORM_RESPONSE_TOO_LARGE"});return JSON.parse(text);}
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";try{while(true){const {done,value}=await reader.read();if(done)break;size+=value?.byteLength||0;if(size>RXNORM_MAX_RESPONSE_BYTES)throw Object.assign(new Error("too_large"),{code:"RXNORM_RESPONSE_TOO_LARGE"});text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return JSON.parse(text);}finally{try{reader.releaseLock();}catch{}}
}
async function fetchRxNormJson(url,{fetchFn,timeoutMs,retrySleepFn}){
  const transport=await fetchMedicalUpstream(url.toString(),{method:"GET",headers:{Accept:"application/json"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn:retrySleepFn,allowedResponseHosts:["rxnav.nlm.nih.gov"]});
  if(!transport.ok)return failure(transport.timed_out?"RXNORM_TIMEOUT":"RXNORM_UNREACHABLE","RxNorm belum dapat dijangkau.",502,null,{attempt_count:transport.attempt_count,error_class:transport.error_class});
  const response=transport.response;
  if(!response?.ok){const status=Number(response?.status||0)||null;return failure(status===429?"RXNORM_RATE_LIMIT":"RXNORM_UPSTREAM_ERROR",status===429?"RxNorm sedang membatasi permintaan.":"RxNorm mengembalikan respons yang tidak berhasil.",status===429?429:502,status,{attempt_count:transport.attempt_count});}
  try{return Object.freeze({ok:true,payload:await readJsonBounded(response)});}catch(error){return failure(error?.code||"RXNORM_MALFORMED_RESPONSE","Respons RxNorm tidak dapat dibaca.",502);}
}

export function normalizeRxNormResult(query,rxcuiPayload,propertiesPayload,{retrievedAt=new Date().toISOString()}={}){
  const ids=rxcuiPayload?.idGroup?.rxnormId;if(ids!==undefined&&!Array.isArray(ids))return failure("RXNORM_MALFORMED_SEARCH_RESPONSE","Respons pencarian RxNorm tidak dapat dinormalisasi.",502);
  const uniqueIds=[...new Set((Array.isArray(ids)?ids:[]).map(cleanPositiveNumericIdentifier).filter(Boolean))];
  if(uniqueIds.length>1)return failure("RXNORM_AMBIGUOUS_IDENTIFIER","RxNorm mengembalikan lebih dari satu RxCUI; identifier canonical tidak dipilih secara arbitrer.",409);
  const rxcui=uniqueIds[0]||"";
  if(!rxcui)return Object.freeze({ok:true,schema_version:"hcms.ami-rxnorm.v2",query:cleanText(query,RXNORM_MAX_QUERY_CHARS),rxcui:null,canonical_name:null,synonym:null,term_type:null,source:"rxnorm",source_provider:"rxnorm",attribution:"RxNorm — U.S. National Library of Medicine",source_identifier:null,source_title:null,source_url:null,canonical_url:null,retrieved_at:cleanText(retrievedAt,40),result_count:0});
  const properties=propertiesPayload?.properties;
  if(!properties||typeof properties!=="object"||cleanRxcui(properties.rxcui)!==rxcui)return failure("RXNORM_MALFORMED_PROPERTIES_RESPONSE","Properti RxNorm tidak dapat dinormalisasi.",502);
  const canonicalName=cleanText(properties.name,300);if(!canonicalName)return failure("RXNORM_MALFORMED_PROPERTIES_RESPONSE","Nama canonical RxNorm tidak tersedia.",502);
  const sourceUrl=canonicalRxNormRecordUrl(rxcui),canonicalUrl=canonicalRxNavUrl(rxcui);if(!sourceUrl||!canonicalUrl)return failure("RXNORM_MALFORMED_PROPERTIES_RESPONSE","RxCUI tidak dapat membentuk sumber canonical.",502);
  return Object.freeze({ok:true,schema_version:"hcms.ami-rxnorm.v2",query:cleanText(query,RXNORM_MAX_QUERY_CHARS),rxcui,canonical_name:canonicalName,synonym:cleanText(properties.synonym,300)||null,term_type:cleanText(properties.tty,40)||null,source:"rxnorm",source_provider:"rxnorm",attribution:"RxNorm — U.S. National Library of Medicine",source_identifier:rxcui,source_title:`RxNorm — ${canonicalName}`,source_url:sourceUrl,canonical_url:canonicalUrl,retrieved_at:cleanText(retrievedAt,40),result_count:1});
}

export async function normalizeDrugWithRxNorm({query,fetchFn=fetch,timeoutMs=RXNORM_TIMEOUT_MS,retrySleepFn}={}){
  const sanitized=sanitizeRxNormDrugQuery(query);if(!sanitized.ok)return failure(sanitized.code,sanitized.message,400);
  const searchUrl=new URL(`${RXNORM_BASE_URL}/rxcui.json`);searchUrl.searchParams.set("name",sanitized.query);searchUrl.searchParams.set("search","2");
  const search=await fetchRxNormJson(searchUrl,{fetchFn,timeoutMs,retrySleepFn});if(!search.ok)return search;
  const ids=search.payload?.idGroup?.rxnormId;
  if(ids!==undefined&&!Array.isArray(ids))return failure("RXNORM_MALFORMED_SEARCH_RESPONSE","Respons pencarian RxNorm tidak dapat dinormalisasi.",502);
  const uniqueIds=[...new Set((Array.isArray(ids)?ids:[]).map(cleanRxcui).filter(Boolean))];if(uniqueIds.length>1)return failure("RXNORM_AMBIGUOUS_IDENTIFIER","RxNorm mengembalikan lebih dari satu RxCUI; identifier canonical tidak dipilih secara arbitrer.",409);
  const rxcui=uniqueIds[0]||"";
  if(!rxcui)return normalizeRxNormResult(sanitized.query,search.payload,null,{retrievedAt:new Date().toISOString()});
  const propertiesUrl=new URL(`${RXNORM_BASE_URL}/rxcui/${rxcui}/properties.json`);
  const properties=await fetchRxNormJson(propertiesUrl,{fetchFn,timeoutMs,retrySleepFn});if(!properties.ok)return properties;
  return normalizeRxNormResult(sanitized.query,search.payload,properties.payload,{retrievedAt:new Date().toISOString()});
}

export function renderRxNormCanonicalBlock(result){
  if(!result?.ok)return "";
  if(!result.rxcui||!result.canonical_name)return "RxNorm tidak menemukan identitas obat canonical untuk query ini. Tidak ada RxCUI atau tautan yang dibuat.";
  return [`💊 Identitas canonical RxNorm: ${cleanText(result.canonical_name,300)}`,`RxCUI: ${cleanRxcui(result.rxcui)}`,result.term_type?`Term type: ${cleanText(result.term_type,40)}`:"",result.synonym?`Sinonim: ${cleanText(result.synonym,300)}`:"",result.source_url?"Sumber resmi: NLM RxNorm/RxNav":""].filter(Boolean).join("\n");
}

export const AMI_RXNORM_CONFIG=Object.freeze({base_url:RXNORM_BASE_URL,timeout_ms:RXNORM_TIMEOUT_MS,max_query_chars:RXNORM_MAX_QUERY_CHARS,scope:"drug_identity_normalization_only",interaction_checker_enabled:false,api_key_required:false});
