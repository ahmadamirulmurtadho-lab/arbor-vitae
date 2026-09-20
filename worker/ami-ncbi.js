"use strict";

import {canonicalPubMedUrl,cleanPositiveNumericIdentifier} from "./ami-medical-source.js";
import {fetchMedicalUpstream} from "./ami-medical-http.js";

const NCBI_EUTILS_BASE_URL="https://eutils.ncbi.nlm.nih.gov/entrez/eutils";
const NCBI_MAX_RESULTS=5;
const NCBI_TIMEOUT_MS=7000;
const NCBI_MAX_QUERY_CHARS=240;
const NCBI_MAX_QUERY_WORDS=32;
const NCBI_MAX_RESPONSE_BYTES=900000;
const NCBI_MAX_ABSTRACT_BYTES=1200000;
const NCBI_CACHE_TTL_SECONDS=6*60*60;
const NCBI_SCHEMA_VERSION="hcms.ami-ncbi-pubmed.v3";
const NCBI_CACHE_NAMESPACE="ami-ncbi-pubmed-v3";

const SENSITIVE_PATTERNS=Object.freeze([
  {code:"EMAIL_PRESENT",re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i},
  {code:"URL_PRESENT",re:/\b(?:https?:\/\/|www\.)\S+/i},
  {code:"UUID_PRESENT",re:/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i},
  {code:"PHONE_LIKE_PRESENT",re:/(?:^|\s)(?:\+?62|0)\d[\d\s.-]{7,}\d(?:\s|$)/i},
  {code:"AUTH_TOKEN_LIKE_PRESENT",re:/\b(?:bearer\s+|eyJ[A-Za-z0-9_-]{12,}\.)/i}
]);

function collapseWhitespace(value){
  return String(value??"").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim();
}

function errorResult(code,message,status=400,upstreamStatus=null,details={}){
  return Object.freeze({ok:false,error:Object.freeze({code,message,status,...(upstreamStatus?{upstream_status:upstreamStatus}:{}),...(details||{})})});
}

export function sanitizeNcbiQuery(value){
  const query=collapseWhitespace(value);
  if(!query)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Query PubMed kosong."});
  if(query.length>NCBI_MAX_QUERY_CHARS)return Object.freeze({ok:false,code:"QUERY_TOO_LONG",message:"Query PubMed melewati batas aman."});
  const wordCount=query.split(/\s+/).filter(Boolean).length;
  if(wordCount>NCBI_MAX_QUERY_WORDS)return Object.freeze({ok:false,code:"QUERY_TOO_BROAD",message:"Query PubMed terlalu panjang; gunakan topik ilmiah yang lebih ringkas."});
  for(const rule of SENSITIVE_PATTERNS){
    if(rule.re.test(query))return Object.freeze({ok:false,code:rule.code,message:"Query ditolak karena mengandung data yang tidak perlu dikirim ke NCBI."});
  }
  if(!/^[\p{L}\p{N}\s'’()\-+.,:/\[\]"]+$/u.test(query))return Object.freeze({ok:false,code:"UNSAFE_CHARACTERS",message:"Query PubMed mengandung karakter yang tidak didukung."});
  return Object.freeze({ok:true,query,input_length:query.length,word_count:wordCount});
}

export function extractNcbiLiteratureQuery(value){
  const raw=collapseWhitespace(value);
  if(!raw)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Query PubMed kosong."});
  const scientificPart=raw.split(/(?:[.;]\s*|\s+)\b(?:tampilkan|cantumkan|sertakan|buat(?:kan)?\s+tabel|dalam\s+tabel|format(?:kan)?|urutkan|cari\s+(?:sumber|referensi)\s+(?:ilmiah\s+)?(?:yang\s+)?(?:relevan)?)\b/i)[0]||raw;
  const stripped=scientificPart
    .replace(/^\s*(?:tolong\s+)?(?:cari(?:kan)?|telusur(?:i)?|search|jelaskan|uraikan|ringkas(?:kan)?|terangkan|berikan)\s+/i,"")
    .replace(/^\s*[1-5]\s+(?:artikel|jurnal|paper|hasil)\s+/i,"")
    .replace(/\b(?:di\s+)?pubmed\b/ig," ")
    .replace(/\b(?:artikel|jurnal|paper|penelitian|evidence|literatur\s+ilmiah|sumber\s+ilmiah|referensi)(?:\s+(?:terbaru|terkini))?\b/ig," ")
    .replace(/\b(?:tentang|mengenai|soal)\b/ig," ")
    .replace(/\b(?:paling\s+relevan|relevan|identitas)\b/ig," ")
    .replace(/\b(?:menurut|berdasarkan)\b/ig," ")
    .replace(/\bpada\b(?=\s+\S+\s*$)/ig," ")
    .replace(/\s+/g," ").replace(/^[\s:,.\-]+|[\s:,.\-]+$/g,"");
  return sanitizeNcbiQuery(stripped||raw);
}

export function extractExplicitPmidIntent(value){
  const raw=collapseWhitespace(value);if(!raw)return Object.freeze({matched:false,ok:true,pmid:null});
  // "PMID" is also a presentation field (for example "sertakan PMID" or
  // a table header). Only treat it as an exact lookup when a numeric identifier
  // actually follows the marker. This prevents format instructions from being
  // misclassified as malformed PMID lookups.
  const numericMarker=/\bPMID\s*:?\s*([0-9]{1,12})\b/gi,numericMatches=[];let match;
  while((match=numericMarker.exec(raw)))numericMatches.push(String(match[1]||""));
  if(numericMatches.length){
    const valid=[...new Set(numericMatches.map(cleanPositiveNumericIdentifier).filter(Boolean))];
    if(valid.length!==1||numericMatches.some((item)=>!cleanPositiveNumericIdentifier(item)))return Object.freeze({matched:true,ok:false,code:"INVALID_PMID",message:"PMID harus berupa satu identifier numerik positif yang valid."});
    return Object.freeze({matched:true,ok:true,pmid:valid[0]});
  }
  // Preserve fail-closed handling for a direct malformed exact-PMID request,
  // while leaving ordinary output-format mentions such as "PMID | Tahun" alone.
  const directMalformed=raw.match(/^\s*PMID\s*:?\s*([^\s,.;!?|]+)\s*$/i);
  const articleMalformed=raw.match(/\b(?:artikel|paper|jurnal)\s+PMID\s*:?\s*([^\s,.;!?|]+)\b/i);
  const malformedToken=String(directMalformed?.[1]||articleMalformed?.[1]||"");
  if(malformedToken&&!cleanPositiveNumericIdentifier(malformedToken))return Object.freeze({matched:true,ok:false,code:"INVALID_PMID",message:"PMID harus berupa satu identifier numerik positif yang valid."});
  return Object.freeze({matched:false,ok:true,pmid:null});
}
export function extractRequestedPubMedLimit(value,defaultLimit=3){const match=collapseWhitespace(value).match(/\b([1-5])\s+(?:artikel|jurnal|paper|hasil)\b/i);return match?Number(match[1]):Math.max(1,Math.min(NCBI_MAX_RESULTS,Number(defaultLimit)||3));}
export function isNcbiArticleContentRequested(value){return /\b(?:jelaskan|uraikan|ringkas(?:kan)?|apa\s+isi|patof(?:isiologi)?|mekanisme|metode|methods?|hasil|results?|kesimpulan|conclusions?|temuan|findings?|rekomendasi)\b/i.test(collapseWhitespace(value));}

function decodeNcbiXmlText(value){
  return String(value||"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]+>/g," ").replace(/&lt;/g,"<").replace(/&gt;/g,">").replace(/&quot;/g,'"').replace(/&apos;/g,"'").replace(/&amp;/g,"&").replace(/\s+/g," ").trim();
}
export function normalizeNcbiSpellingXml(xml,originalQuery=""){
  const source=String(xml||"");
  if(!source.trim())return Object.freeze({ok:false,error:Object.freeze({code:"NCBI_MALFORMED_SPELLING_RESPONSE",message:"Respons koreksi ejaan NCBI kosong.",status:502})});
  const match=source.match(/<CorrectedQuery>([\s\S]*?)<\/CorrectedQuery>/i);
  if(!match)return Object.freeze({ok:true,corrected_query:null,changed:false});
  const correctedRaw=decodeNcbiXmlText(match[1]);
  if(!correctedRaw)return Object.freeze({ok:true,corrected_query:null,changed:false});
  const safe=sanitizeNcbiQuery(correctedRaw);
  if(!safe.ok)return Object.freeze({ok:false,error:Object.freeze({code:"NCBI_UNSAFE_SPELLING_SUGGESTION",message:"Saran koreksi ejaan NCBI tidak lolos validasi query.",status:502})});
  const original=collapseWhitespace(originalQuery);
  const changed=safe.query.localeCompare(original,undefined,{sensitivity:"accent"})!==0;
  return Object.freeze({ok:true,corrected_query:changed?safe.query:null,changed});
}

function buildEutilsUrl(endpoint,params,{apiKey="",toolName="",toolEmail=""}={}){
  const url=new URL(`${NCBI_EUTILS_BASE_URL}/${endpoint}.fcgi`);
  for(const [key,value] of Object.entries(params||{})){if(value!==null&&value!==undefined&&String(value)!=="")url.searchParams.set(key,String(value));}
  if(String(apiKey||"").trim())url.searchParams.set("api_key",String(apiKey).trim());
  if(String(toolName||"").trim())url.searchParams.set("tool",String(toolName).trim().slice(0,80));
  if(String(toolEmail||"").trim())url.searchParams.set("email",String(toolEmail).trim().slice(0,160));
  return url;
}

async function readJsonBounded(response,maxBytes=NCBI_MAX_RESPONSE_BYTES){
  const declared=Number(response?.headers?.get?.("content-length")||0);
  if(Number.isFinite(declared)&&declared>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){
    const text=await response.text();
    if(text.length>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});
    return JSON.parse(text);
  }
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";
  try{
    while(true){
      const {done,value}=await reader.read();if(done)break;
      size+=value?.byteLength||0;if(size>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});
      text+=decoder.decode(value,{stream:true});
    }
    text+=decoder.decode();return JSON.parse(text);
  }finally{try{reader.releaseLock();}catch{}}
}

async function readTextBounded(response,maxBytes=NCBI_MAX_ABSTRACT_BYTES){
  const declared=Number(response?.headers?.get?.("content-length")||0);
  if(Number.isFinite(declared)&&declared>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){const text=await response.text();if(new TextEncoder().encode(text).byteLength>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});return text;}
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value?.byteLength||0;if(size>maxBytes)throw Object.assign(new Error("response_too_large"),{code:"NCBI_RESPONSE_TOO_LARGE"});text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return text;}finally{try{reader.releaseLock();}catch{}}
}

function cleanText(value,max=500){return collapseWhitespace(value).slice(0,max);}
function cleanPmid(value){return cleanPositiveNumericIdentifier(value);}
function uniquePmids(values=[],limit=NCBI_MAX_RESULTS){const output=[];for(const value of Array.isArray(values)?values:[]){const pmid=cleanPmid(value);if(pmid&&!output.includes(pmid))output.push(pmid);if(output.length>=limit)break;}return output;}
function publicationYear(value){const match=String(value||"").match(/\b(?:1[5-9]\d{2}|20\d{2})\b/);return match?match[0]:null;}
function normalizedArticleId(articleIds,types){for(const entry of Array.isArray(articleIds)?articleIds:[]){if(types.includes(String(entry?.idtype||"").toLowerCase())){const value=cleanText(entry?.value,180);if(value)return value;}}return null;}
function emptyNcbiResult(query,retrievedAt,totalCount=0){return Object.freeze({ok:true,schema_version:NCBI_SCHEMA_VERSION,provider:"ncbi_pubmed",source_provider:"ncbi_pubmed",attribution:"PubMed — U.S. National Library of Medicine (NCBI)",query:cleanText(query,NCBI_MAX_QUERY_CHARS),retrieved_at:cleanText(retrievedAt,40),metadata_available:false,content_requested:false,content_available:false,content_error_code:null,total_count:Math.max(0,Number(totalCount)||0),result_count:0,results:Object.freeze([])});}

export function normalizeNcbiSummary(esearchPayload,summaryPayload,{query="",limit=NCBI_MAX_RESULTS,retrievedAt=new Date().toISOString()}={}){
  const searchResult=esearchPayload?.esearchresult;if(!searchResult||!Array.isArray(searchResult.idlist))return errorResult("NCBI_MALFORMED_SEARCH_RESPONSE","Respons pencarian PubMed tidak dapat dinormalisasi.",502);
  const pmids=uniquePmids(searchResult.idlist,Math.max(1,Math.min(NCBI_MAX_RESULTS,Number(limit)||NCBI_MAX_RESULTS)));if(!pmids.length)return emptyNcbiResult(query,retrievedAt,searchResult.count);
  const rawResult=summaryPayload?.result;if(!rawResult||typeof rawResult!=="object"||Array.isArray(rawResult)||!Array.isArray(rawResult.uids))return errorResult("NCBI_MALFORMED_SUMMARY_RESPONSE","Metadata PubMed tidak dapat dinormalisasi.",502);
  const summaryUids=uniquePmids(rawResult.uids,NCBI_MAX_RESULTS);if(summaryUids.length!==pmids.length||pmids.some((pmid)=>!summaryUids.includes(pmid)))return errorResult("NCBI_METADATA_INCONSISTENT","UID hasil pencarian dan metadata PubMed tidak konsisten.",502);
  const results=[];
  for(const pmid of pmids){
    const item=rawResult[pmid];if(!item||typeof item!=="object"||cleanPmid(item.uid)!==pmid)return errorResult("NCBI_METADATA_INCONSISTENT","PMID record dan UID metadata PubMed tidak konsisten.",502);
    const title=cleanText(item.title,600);if(!title)return errorResult("NCBI_METADATA_INCONSISTENT","Judul record PubMed tidak tersedia.",502);
    const authors=(Array.isArray(item.authors)?item.authors:[]).map((author)=>cleanText(author?.name||author,120)).filter(Boolean).slice(0,50),articleIds=Array.isArray(item.articleids)?item.articleids:[];
    const articlePmid=normalizedArticleId(articleIds,["pubmed","pmid"]);if(articlePmid&&cleanPmid(articlePmid)!==pmid)return errorResult("NCBI_METADATA_INCONSISTENT","PMID pada articleids tidak cocok dengan record PubMed.",502);
    const rawDoi=normalizedArticleId(articleIds,["doi"]),rawPmcId=normalizedArticleId(articleIds,["pmc","pmcid"]);
    if(rawDoi&&!/^10\.\d{4,9}\/[A-Z0-9._;()/:+-]+$/i.test(rawDoi))return errorResult("NCBI_METADATA_INCONSISTENT","DOI record PubMed tidak valid.",502);
    if(rawPmcId&&!/^PMC[1-9]\d*$/i.test(rawPmcId))return errorResult("NCBI_METADATA_INCONSISTENT","PMC ID record PubMed tidak valid.",502);
    const doi=rawDoi||null,pmcId=rawPmcId?rawPmcId.toUpperCase():null,date=cleanText(item.pubdate||item.epubdate||item.sortpubdate,80)||null,canonicalUrl=canonicalPubMedUrl(pmid);
    if(!canonicalUrl)return errorResult("NCBI_METADATA_INCONSISTENT","PMID tidak dapat membentuk URL PubMed canonical.",502);
    results.push(Object.freeze({source_id:`PUBMED:${pmid}`,source_type:"external_scientific_literature",source_provider:"ncbi_pubmed",pmid,source_identifier:pmid,source_title:title,source_url:canonicalUrl,title,authors:Object.freeze(authors),authors_text:authors.length?`${authors.join(", ")}${(item.authors||[]).length>authors.length?", et al.":""}`:null,journal:cleanText(item.fulljournalname||item.source,240)||null,publication_date:date,publication_year:publicationYear(date),doi,pmc_id:pmcId,canonical_url:canonicalUrl,metadata_available:true,content_available:false,retrieved_content:null,abstract:null,content_error_code:null,retrieved_at:cleanText(retrievedAt,40)}));
  }
  return Object.freeze({ok:true,schema_version:NCBI_SCHEMA_VERSION,provider:"ncbi_pubmed",source_provider:"ncbi_pubmed",attribution:"PubMed — U.S. National Library of Medicine (NCBI)",query:cleanText(query,NCBI_MAX_QUERY_CHARS),retrieved_at:cleanText(retrievedAt,40),metadata_available:true,content_requested:false,content_available:false,content_error_code:null,total_count:Math.max(0,Number(searchResult.count)||0),result_count:results.length,results:Object.freeze(results)});
}

function decodeXmlText(value){const decoded=String(value??"").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g,"$1").replace(/<[^>]*>/g," ").replace(/&#(x[0-9a-f]+|\d+);/gi,(_,code)=>{const numeric=code[0].toLowerCase()==="x"?Number.parseInt(code.slice(1),16):Number.parseInt(code,10);return Number.isFinite(numeric)&&numeric>0&&numeric<=0x10ffff?String.fromCodePoint(numeric):" ";}).replace(/&quot;/gi,'"').replace(/&apos;/gi,"'").replace(/&lt;/gi,"<").replace(/&gt;/gi,">").replace(/&amp;/gi,"&");return cleanText(decoded,12000);}
export function normalizeNcbiAbstractXml(xml){
  const text=String(xml??"");if(!text||!/<PubmedArticleSet\b/i.test(text))return errorResult("NCBI_MALFORMED_ABSTRACT_RESPONSE","Respons isi artikel PubMed tidak dapat dinormalisasi.",502);
  const records=[],seen=new Set();
  for(const articleMatch of text.matchAll(/<PubmedArticle\b[\s\S]*?<\/PubmedArticle>/gi)){
    const article=articleMatch[0],pmidMatch=article.match(/<PMID\b[^>]*>\s*([^<]+?)\s*<\/PMID>/i),pmid=cleanPmid(decodeXmlText(pmidMatch?.[1]||""));
    if(!pmid||seen.has(pmid))return errorResult("NCBI_ABSTRACT_INCONSISTENT","PMID pada respons isi artikel PubMed tidak konsisten.",502);seen.add(pmid);
    const sections=[];for(const sectionMatch of article.matchAll(/<AbstractText\b([^>]*)>([\s\S]*?)<\/AbstractText>/gi)){const attrs=sectionMatch[1]||"",body=decodeXmlText(sectionMatch[2]);if(!body)continue;const labelMatch=attrs.match(/\bLabel\s*=\s*(["'])(.*?)\1/i),label=decodeXmlText(labelMatch?.[2]||"");sections.push(label?`${label}: ${body}`:body);}
    records.push(Object.freeze({pmid,abstract:cleanText(sections.join(" "),40000)||null}));
  }
  return Object.freeze({ok:true,records:Object.freeze(records)});
}
function markNcbiContentUnavailable(normalized,code){const contentCode=cleanText(code||"NCBI_CONTENT_UNAVAILABLE",80)||"NCBI_CONTENT_UNAVAILABLE",results=(normalized.results||[]).map((item)=>Object.freeze({...item,content_available:false,retrieved_content:null,abstract:null,content_error_code:contentCode}));return Object.freeze({...normalized,content_requested:true,content_available:false,content_error_code:contentCode,results:Object.freeze(results)});}
export function attachNcbiAbstractContent(normalized,abstractPayload){
  if(!normalized?.ok)return normalized;if(!abstractPayload?.ok)return markNcbiContentUnavailable(normalized,abstractPayload?.error?.code||"NCBI_CONTENT_UNAVAILABLE");
  const byPmid=new Map((abstractPayload.records||[]).map((record)=>[record.pmid,record.abstract]));let available=0;
  const results=(normalized.results||[]).map((item)=>{const abstract=cleanText(byPmid.get(item.pmid),40000)||null;if(abstract)available+=1;return Object.freeze({...item,content_available:Boolean(abstract),retrieved_content:abstract,abstract,content_error_code:abstract?null:"NCBI_CONTENT_UNAVAILABLE"});});
  return Object.freeze({...normalized,content_requested:true,content_available:available>0,content_error_code:available===results.length?null:"NCBI_CONTENT_UNAVAILABLE",results:Object.freeze(results)});
}

function cacheKeyRequest(origin,{mode="search",query,limit,includeAbstract=false}){try{const base=new URL(origin),url=new URL(`/__hcms_cache/${NCBI_CACHE_NAMESPACE}`,base.origin);url.searchParams.set("mode",mode);url.searchParams.set("q",query.toLocaleLowerCase("en-US"));url.searchParams.set("limit",String(limit));url.searchParams.set("content",includeAbstract?"1":"0");return new Request(url.toString(),{method:"GET"});}catch{return null;}}
async function readCached(cacheApi,key){if(!cacheApi||!key)return null;try{const hit=await cacheApi.match(key);if(!hit)return null;const value=await hit.json();return value?.ok&&value?.schema_version===NCBI_SCHEMA_VERSION?value:null;}catch{return null;}}
async function writeCached(cacheApi,key,value){if(!cacheApi||!key||!value?.ok)return;try{await cacheApi.put(key,new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":`public, max-age=${NCBI_CACHE_TTL_SECONDS}`}}));}catch{}}

async function fetchNcbiJson(url,{fetchFn,timeoutMs,sleepFn,retryDelayMs=340}){
  const transport=await fetchMedicalUpstream(url.toString(),{method:"GET",headers:{Accept:"application/json"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn,retryDelayMs,allowedResponseHosts:["eutils.ncbi.nlm.nih.gov"]});
  if(!transport.ok)return errorResult(transport.timed_out?"NCBI_TIMEOUT":"NCBI_UNREACHABLE","NCBI PubMed belum dapat dijangkau.",502,null,{attempt_count:transport.attempt_count,error_class:transport.error_class});
  const response=transport.response;
  if(!response?.ok){const status=Number(response?.status||0)||null;return errorResult(status===429?"NCBI_RATE_LIMIT":"NCBI_UPSTREAM_ERROR",status===429?"NCBI sedang membatasi permintaan.":"NCBI mengembalikan respons yang tidak berhasil.",status===429?429:502,status,{attempt_count:transport.attempt_count});}
  try{return Object.freeze({ok:true,payload:await readJsonBounded(response)});}catch(error){return errorResult(error?.code||"NCBI_MALFORMED_RESPONSE","Respons NCBI tidak dapat dibaca.",502);}
}
async function fetchNcbiText(url,{fetchFn,timeoutMs,sleepFn,retryDelayMs=340}){
  const transport=await fetchMedicalUpstream(url.toString(),{method:"GET",headers:{Accept:"application/xml, text/xml;q=0.9"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn,retryDelayMs,allowedResponseHosts:["eutils.ncbi.nlm.nih.gov"]});
  if(!transport.ok)return errorResult(transport.timed_out?"NCBI_TIMEOUT":"NCBI_UNREACHABLE","Isi artikel NCBI PubMed belum dapat dijangkau.",502,null,{attempt_count:transport.attempt_count,error_class:transport.error_class});
  const response=transport.response;
  if(!response?.ok){const status=Number(response?.status||0)||null;return errorResult(status===429?"NCBI_RATE_LIMIT":"NCBI_UPSTREAM_ERROR",status===429?"NCBI sedang membatasi permintaan.":"NCBI mengembalikan respons isi artikel yang tidak berhasil.",status===429?429:502,status,{attempt_count:transport.attempt_count});}
  try{return Object.freeze({ok:true,payload:await readTextBounded(response)});}catch(error){return errorResult(error?.code||"NCBI_MALFORMED_ABSTRACT_RESPONSE","Respons isi artikel NCBI tidak dapat dibaca.",502);}
}
async function fetchNcbiSpellingSuggestion(query,{options,fetchFn,timeoutMs,sleepFn}){
  await waitForNcbiRateLimit(options.apiKey,sleepFn);
  const url=buildEutilsUrl("espell",{db:"pubmed",term:query},options);
  const transport=await fetchMedicalUpstream(url.toString(),{method:"GET",headers:{Accept:"application/xml, text/xml;q=0.9"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn,retryDelayMs:ncbiRequestDelayMs(options.apiKey),allowedResponseHosts:["eutils.ncbi.nlm.nih.gov"]});
  if(!transport.ok)return Object.freeze({ok:false,error:Object.freeze({code:transport.timed_out?"NCBI_SPELLING_TIMEOUT":"NCBI_SPELLING_UNREACHABLE",message:"Koreksi ejaan PubMed belum dapat dijangkau.",status:502,attempt_count:transport.attempt_count,error_class:transport.error_class})});
  const response=transport.response;
  if(!response?.ok){const status=Number(response?.status||0)||null;return Object.freeze({ok:false,error:Object.freeze({code:status===429?"NCBI_SPELLING_RATE_LIMIT":"NCBI_SPELLING_UPSTREAM_ERROR",message:"Koreksi ejaan PubMed tidak tersedia.",status:status===429?429:502,upstream_status:status})});}
  try{return normalizeNcbiSpellingXml(await readTextBounded(response,200000),query);}catch(error){return Object.freeze({ok:false,error:Object.freeze({code:error?.code||"NCBI_MALFORMED_SPELLING_RESPONSE",message:"Respons koreksi ejaan PubMed tidak dapat dibaca.",status:502})});}
}
function requestDiscipline(apiKey,requestCount){return Object.freeze({request_count:requestCount,max_requests_per_second:String(apiKey||"").trim()?10:3,api_key_configured:Boolean(String(apiKey||"").trim())});}
function ncbiRequestDelayMs(apiKey){return String(apiKey||"").trim()?110:340;}
async function waitForNcbiRateLimit(apiKey,sleepFn){await sleepFn(ncbiRequestDelayMs(apiKey));}
async function retrieveNcbiAbstracts(pmids,{options,fetchFn,timeoutMs,sleepFn}){if(!pmids.length)return Object.freeze({ok:true,records:Object.freeze([])});await waitForNcbiRateLimit(options.apiKey,sleepFn);const url=buildEutilsUrl("efetch",{db:"pubmed",retmode:"xml",rettype:"abstract",id:pmids.join(",")},options),response=await fetchNcbiText(url,{fetchFn,timeoutMs,sleepFn,retryDelayMs:ncbiRequestDelayMs(options.apiKey)});if(!response.ok)return response;const parsed=normalizeNcbiAbstractXml(response.payload);if(!parsed.ok)return parsed;if((parsed.records||[]).some((record)=>!pmids.includes(record.pmid)))return errorResult("NCBI_ABSTRACT_INCONSISTENT","Respons isi artikel memuat PMID yang tidak diminta.",502);return parsed;}

export async function searchNcbiPubMed({query,limit=NCBI_MAX_RESULTS,includeAbstract=false,apiKey="",toolName="",toolEmail="",origin="https://hcms.invalid",fetchFn=fetch,cacheApi=globalThis.caches?.default,timeoutMs=NCBI_TIMEOUT_MS,sleepFn=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms))}={}){
  const sanitized=sanitizeNcbiQuery(query);if(!sanitized.ok)return errorResult(sanitized.code,sanitized.message,400);const safeLimit=Math.max(1,Math.min(NCBI_MAX_RESULTS,Number(limit)||NCBI_MAX_RESULTS));
  const cacheKey=cacheKeyRequest(origin,{mode:"search",query:sanitized.query,limit:safeLimit,includeAbstract}),cached=await readCached(cacheApi,cacheKey);if(cached)return Object.freeze({...cached,cache:Object.freeze({status:"HIT",ttl_seconds:NCBI_CACHE_TTL_SECONDS}),request_discipline:requestDiscipline(apiKey,0)});
  const options={apiKey,toolName,toolEmail};let activeQuery=sanitized.query,requestCount=0,spellingStatus="NOT_NEEDED",correctedQuery=null;
  const runSearch=async(term)=>{const searchUrl=buildEutilsUrl("esearch",{db:"pubmed",retmode:"json",retmax:safeLimit,sort:"relevance",term},options),search=await fetchNcbiJson(searchUrl,{fetchFn,timeoutMs,sleepFn,retryDelayMs:ncbiRequestDelayMs(apiKey)});requestCount+=1;return search;};
  let search=await runSearch(activeQuery);if(!search.ok)return search;
  let pmids=uniquePmids(search.payload?.esearchresult?.idlist,safeLimit);if(!Array.isArray(search.payload?.esearchresult?.idlist))return errorResult("NCBI_MALFORMED_SEARCH_RESPONSE","Respons pencarian PubMed tidak dapat dinormalisasi.",502);
  if(!pmids.length){
    const spelling=await fetchNcbiSpellingSuggestion(activeQuery,{options,fetchFn,timeoutMs,sleepFn});requestCount+=1;
    if(spelling.ok&&spelling.changed&&spelling.corrected_query){
      correctedQuery=spelling.corrected_query;spellingStatus="AUTO_CORRECTED";activeQuery=correctedQuery;
      await waitForNcbiRateLimit(apiKey,sleepFn);search=await runSearch(activeQuery);if(!search.ok)return search;
      pmids=uniquePmids(search.payload?.esearchresult?.idlist,safeLimit);if(!Array.isArray(search.payload?.esearchresult?.idlist))return errorResult("NCBI_MALFORMED_SEARCH_RESPONSE","Respons pencarian PubMed setelah koreksi ejaan tidak dapat dinormalisasi.",502);
    }else spellingStatus=spelling.ok?"NO_SUGGESTION":String(spelling.error?.code||"SPELLING_UNAVAILABLE");
  }
  let summaryPayload={result:{uids:[]}};if(pmids.length){await waitForNcbiRateLimit(apiKey,sleepFn);const summaryUrl=buildEutilsUrl("esummary",{db:"pubmed",retmode:"json",version:"2.0",id:pmids.join(",")},options),summary=await fetchNcbiJson(summaryUrl,{fetchFn,timeoutMs,sleepFn,retryDelayMs:ncbiRequestDelayMs(apiKey)});requestCount+=1;if(!summary.ok)return summary;summaryPayload=summary.payload;}
  let normalized=normalizeNcbiSummary(search.payload,summaryPayload,{query:activeQuery,limit:safeLimit,retrievedAt:new Date().toISOString()});if(!normalized.ok)return normalized;
  normalized=Object.freeze({...normalized,original_query:sanitized.query,corrected_query:correctedQuery,auto_corrected:Boolean(correctedQuery),spelling_status:spellingStatus});
  if(includeAbstract&&pmids.length){const content=await retrieveNcbiAbstracts(pmids,{options,fetchFn,timeoutMs,sleepFn});requestCount+=1;normalized=content.ok?Object.freeze({...attachNcbiAbstractContent(normalized,content),original_query:sanitized.query,corrected_query:correctedQuery,auto_corrected:Boolean(correctedQuery),spelling_status:spellingStatus}):Object.freeze({...markNcbiContentUnavailable(normalized,content.error?.code),original_query:sanitized.query,corrected_query:correctedQuery,auto_corrected:Boolean(correctedQuery),spelling_status:spellingStatus});}else if(includeAbstract)normalized=Object.freeze({...normalized,content_requested:true,content_error_code:"NCBI_CONTENT_UNAVAILABLE"});
  if(!normalized.content_error_code)await writeCached(cacheApi,cacheKey,normalized);return Object.freeze({...normalized,cache:Object.freeze({status:"MISS",ttl_seconds:NCBI_CACHE_TTL_SECONDS}),request_discipline:requestDiscipline(apiKey,requestCount)});
}

export async function lookupNcbiPubMedByPmid({pmid,includeAbstract=false,apiKey="",toolName="",toolEmail="",origin="https://hcms.invalid",fetchFn=fetch,cacheApi=globalThis.caches?.default,timeoutMs=NCBI_TIMEOUT_MS,sleepFn=(ms)=>new Promise((resolve)=>setTimeout(resolve,ms))}={}){
  const canonicalPmid=cleanPmid(pmid);if(!canonicalPmid)return errorResult("INVALID_PMID","PMID harus berupa identifier numerik positif yang valid.",400);
  const cacheKey=cacheKeyRequest(origin,{mode:"exact",query:canonicalPmid,limit:1,includeAbstract}),cached=await readCached(cacheApi,cacheKey);if(cached)return Object.freeze({...cached,cache:Object.freeze({status:"HIT",ttl_seconds:NCBI_CACHE_TTL_SECONDS}),request_discipline:requestDiscipline(apiKey,0),intent:"exact_pmid"});
  const options={apiKey,toolName,toolEmail},summaryUrl=buildEutilsUrl("esummary",{db:"pubmed",retmode:"json",version:"2.0",id:canonicalPmid},options),summary=await fetchNcbiJson(summaryUrl,{fetchFn,timeoutMs,sleepFn,retryDelayMs:ncbiRequestDelayMs(apiKey)});if(!summary.ok)return summary;
  const uids=uniquePmids(summary.payload?.result?.uids,NCBI_MAX_RESULTS);if(!uids.length)return errorResult("PMID_NOT_FOUND","PMID tidak ditemukan di PubMed.",404);if(uids.length!==1||uids[0]!==canonicalPmid)return errorResult("NCBI_METADATA_INCONSISTENT","PMID hasil exact lookup tidak cocok dengan permintaan.",502);
  const syntheticSearch={esearchresult:{count:"1",idlist:[canonicalPmid]}};let normalized=normalizeNcbiSummary(syntheticSearch,summary.payload,{query:`PMID ${canonicalPmid}`,limit:1,retrievedAt:new Date().toISOString()});if(!normalized.ok)return normalized;let requestCount=1;
  if(includeAbstract){const content=await retrieveNcbiAbstracts([canonicalPmid],{options,fetchFn,timeoutMs,sleepFn});requestCount+=1;normalized=content.ok?attachNcbiAbstractContent(normalized,content):markNcbiContentUnavailable(normalized,content.error?.code);}
  if(!normalized.content_error_code)await writeCached(cacheApi,cacheKey,normalized);return Object.freeze({...normalized,intent:"exact_pmid",cache:Object.freeze({status:"MISS",ttl_seconds:NCBI_CACHE_TTL_SECONDS}),request_discipline:requestDiscipline(apiKey,requestCount)});
}

export function renderNcbiCanonicalBlock(result){
  if(!result?.ok)return `PubMed tidak dapat memberikan data terverifikasi (${cleanText(result?.error?.code||"NCBI_UNAVAILABLE",80)}). Saya tidak akan membuat metadata atau temuan artikel.`;
  if(!Array.isArray(result.results)||!result.results.length)return "PubMed tidak menemukan record untuk permintaan ini. Tidak ada PMID, metadata, tautan, atau temuan artikel yang dibuat.";
  return result.results.map((item)=>{const authors=item.authors_text?`\nPenulis: ${item.authors_text}`:"",content=item.content_available?"\nIsi artikel: abstract terverifikasi tersedia.":result.content_requested?"\nIsi artikel: metadata tersedia, tetapi abstract/full text belum berhasil diambil.":"";return `📚 ${item.title}\nPMID: ${item.pmid}\nTahun: ${item.publication_year||"tidak tersedia"}\nJurnal: ${item.journal||"tidak tersedia"}${authors}\nSumber: PubMed${content}`;}).join("\n\n");
}

export const AMI_NCBI_CONFIG=Object.freeze({base_url:NCBI_EUTILS_BASE_URL,max_results:NCBI_MAX_RESULTS,timeout_ms:NCBI_TIMEOUT_MS,max_query_chars:NCBI_MAX_QUERY_CHARS,cache_ttl_seconds:NCBI_CACHE_TTL_SECONDS,cache_namespace:NCBI_CACHE_NAMESPACE,no_key_max_requests_per_second:3,api_key_max_requests_per_second:10,optional_environment:Object.freeze(["NCBI_API_KEY","NCBI_TOOL_NAME","NCBI_TOOL_EMAIL"]),exact_pmid_lookup_enabled:true,abstract_fetch_enabled:true,spell_correction_on_zero_results:true,spell_correction_provider:"NCBI_ESpell"});
