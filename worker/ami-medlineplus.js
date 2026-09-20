import {fetchMedicalUpstream} from "./ami-medical-http.js";

const MEDLINEPLUS_BASE_URL = "https://wsearch.nlm.nih.gov/ws/query";
const MEDLINEPLUS_TOOL = "HCMSDokterAmi";
const MEDLINEPLUS_CACHE_TTL_SECONDS = 18 * 60 * 60;
const MEDLINEPLUS_MAX_RESULTS = 6;
const MEDLINEPLUS_TIMEOUT_MS = 6500;
const MEDLINEPLUS_MAX_RESPONSE_BYTES = 750000;
const MEDLINEPLUS_CACHE_NAMESPACE = "ami-medlineplus-v1r1";
const MEDLINEPLUS_SANITIZER_REVISION = "live-markup-r1";

const INDONESIAN_CONCEPT_MAP = Object.freeze({
  "demam berdarah dengue": "dengue",
  "demam berdarah": "dengue",
  "dbd": "dengue",
  "demam tifoid": "typhoid fever",
  "tifoid": "typhoid fever",
  "demam": "fever",
  "hipertensi": "hypertension",
  "tekanan darah tinggi": "high blood pressure",
  "gagal jantung": "heart failure",
  "asma": "asthma",
  "infeksi saluran kemih": "urinary tract infections",
  "isk": "urinary tract infections",
  "diabetes melitus": "diabetes mellitus",
  "kencing manis": "diabetes",
  "nyeri dada": "chest pain",
  "sesak napas": "breathing problems",
  "diare": "diarrhea",
  "batuk": "cough",
  "anemia": "anemia",
  "malaria": "malaria",
  "stroke": "stroke",
  "pneumonia": "pneumonia",
  "tuberkulosis": "tuberculosis",
  "tbc": "tuberculosis",
  "sepsis": "sepsis",
  "meningitis": "meningitis",
  "hba1c": "hemoglobin a1c",
  "hemoglobin a1c": "hemoglobin a1c",
  "metformin": "metformin",
  "artritis reumatoid": "rheumatoid arthritis",
  "rheumatoid arthritis": "rheumatoid arthritis"
});

const ENGLISH_CONCEPT_ALIASES = Object.freeze({
  "fever":"fever",
  "hypertension":"hypertension",
  "high blood pressure":"high blood pressure",
  "heart failure":"heart failure",
  "asthma":"asthma",
  "urinary tract infection":"urinary tract infections",
  "urinary tract infections":"urinary tract infections",
  "diabetes":"diabetes",
  "diabetes mellitus":"diabetes mellitus",
  "chest pain":"chest pain",
  "breathing problems":"breathing problems",
  "diarrhea":"diarrhea",
  "cough":"cough",
  "anemia":"anemia",
  "malaria":"malaria",
  "stroke":"stroke",
  "dengue":"dengue",
  "typhoid fever":"typhoid fever",
  "pneumonia":"pneumonia",
  "tuberculosis":"tuberculosis",
  "sepsis":"sepsis",
  "meningitis":"meningitis",
  "hba1c":"hemoglobin a1c",
  "hemoglobin a1c":"hemoglobin a1c",
  "metformin":"metformin",
  "rheumatoid arthritis":"rheumatoid arthritis"
});

const SENSITIVE_PATTERNS = Object.freeze([
  { code:"EMAIL_PRESENT", re:/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i },
  { code:"URL_PRESENT", re:/\b(?:https?:\/\/|www\.)\S+/i },
  { code:"UUID_PRESENT", re:/\b[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}\b/i },
  { code:"PHONE_LIKE_PRESENT", re:/(?:^|\s)(?:\+?62|0)\d[\d\s.-]{7,}\d(?:\s|$)/i },
  { code:"AUTH_TOKEN_LIKE_PRESENT", re:/\b(?:bearer\s+|eyJ[A-Za-z0-9_-]{12,}\.)/i }
]);

function collapseWhitespace(value){
  return String(value ?? "").normalize("NFKC").replace(/[\u0000-\u001F\u007F]+/g," ").replace(/\s+/g," ").trim();
}

function decodeXmlEntities(value){
  return String(value ?? "")
    .replace(/&nbsp;/gi," ")
    .replace(/&amp;/gi,"&")
    .replace(/&lt;/gi,"<")
    .replace(/&gt;/gi,">")
    .replace(/&quot;/gi,'"')
    .replace(/&#39;|&apos;/gi,"'")
    .replace(/&#(\d+);/g,(_,n)=>{const code=Number(n);return Number.isFinite(code)?String.fromCodePoint(code):"";})
    .replace(/&#x([0-9a-f]+);/gi,(_,n)=>{const code=parseInt(n,16);return Number.isFinite(code)?String.fromCodePoint(code):"";});
}

function stripMarkup(value){
  // MedlinePlus embeds search highlighting / summary markup as XML-escaped HTML
  // (for example &lt;span class="qt0"&gt;fever&lt;/span&gt;). Decode first,
  // then remove markup. The previous order decoded escaped tags only after the
  // tag-removal pass, allowing live highlight tags to survive normalization.
  let decoded=decodeXmlEntities(String(value ?? ""));
  // One defensive second decode handles nested entity encoding without looping.
  if(/&(?:lt|gt|amp|quot|apos|#\d+|#x[0-9a-f]+);/i.test(decoded))decoded=decodeXmlEntities(decoded);
  const text=decoded
    .replace(/<\s*br\s*\/?>/gi," ")
    .replace(/<\s*\/p\s*>/gi," ")
    .replace(/<\s*li\b[^>]*>/gi," • ")
    .replace(/<\s*\/li\s*>/gi," ")
    .replace(/<[^>]*>/g," ");
  return collapseWhitespace(text)
    .replace(/\s+([,.;:!?])/g,"$1")
    .replace(/([([])\s+/g,"$1")
    .replace(/\s+([)\]])/g,"$1");
}

function normalizeConceptKey(value){
  return collapseWhitespace(value).toLocaleLowerCase("id-ID").replace(/[?.!,;:]+$/g,"").trim();
}

function phrasePresent(haystack, phrase){
  const h=` ${normalizeConceptKey(haystack).replace(/[^\p{L}\p{N}]+/gu," ")} `;
  const p=` ${normalizeConceptKey(phrase).replace(/[^\p{L}\p{N}]+/gu," ")} `;
  return p.trim() && h.includes(p);
}

export function extractMedlinePlusConcept(value,{language="en"}={}){
  const raw=collapseWhitespace(value);
  if(!raw)return Object.freeze({ok:false,code:"NO_MEDICAL_CONCEPT",message:"Tidak ada konsep medis yang dapat dipetakan."});
  const candidates=[
    ...Object.entries(INDONESIAN_CONCEPT_MAP),
    ...Object.entries(ENGLISH_CONCEPT_ALIASES)
  ].sort((a,b)=>b[0].length-a[0].length);
  for(const [alias,canonical] of candidates){
    if(!phrasePresent(raw,alias))continue;
    const safe=sanitizeMedlinePlusConcept(canonical,{language});
    if(safe.ok)return Object.freeze({...safe,extracted_from_text:true,matched_alias:alias});
  }
  const direct=normalizeConceptKey(raw);
  if(direct.split(/\s+/).filter(Boolean).length<=5&&!/\b(?:saya|aku|my|me|please|tolong|jelaskan|jelasin|kenapa|mengapa|bagaimana|gimana|apa\s+itu|what\s+is|how|why)\b/i.test(direct)){
    const safe=sanitizeMedlinePlusConcept(raw,{language});
    if(safe.ok)return Object.freeze({...safe,extracted_from_text:false,matched_alias:null});
  }
  return Object.freeze({ok:false,code:"NO_MEDICAL_CONCEPT",message:"Tidak ada konsep medis singkat yang aman untuk MedlinePlus."});
}

export function sanitizeMedlinePlusConcept(value,{language="en"}={}){
  const input=collapseWhitespace(value);
  if(!input)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Konsep medis kosong."});
  if(input.length>120)return Object.freeze({ok:false,code:"QUERY_TOO_LONG",message:"MedlinePlus hanya menerima konsep medis singkat, bukan percakapan lengkap."});
  const wordCount=input.split(/\s+/).filter(Boolean).length;
  if(wordCount>14)return Object.freeze({ok:false,code:"QUERY_TOO_BROAD",message:"Konsep medis terlalu panjang untuk dikirim sebagai pencarian eksternal."});
  for(const rule of SENSITIVE_PATTERNS){
    if(rule.re.test(input))return Object.freeze({ok:false,code:rule.code,message:"Konsep ditolak karena mengandung data yang tidak perlu dikirim ke layanan eksternal."});
  }
  if(!/^[\p{L}\p{N}\s'’()\-+.,/]+$/u.test(input))return Object.freeze({ok:false,code:"UNSAFE_CHARACTERS",message:"Konsep mengandung karakter yang tidak didukung."});
  const normalizedLanguage=String(language||"en").toLowerCase()==="es"?"es":"en";
  const key=normalizeConceptKey(input);
  const mapped=normalizedLanguage==="en"&&INDONESIAN_CONCEPT_MAP[key]?INDONESIAN_CONCEPT_MAP[key]:input;
  const query=collapseWhitespace(mapped).replace(/[?]+$/g,"").trim();
  if(!query)return Object.freeze({ok:false,code:"EMPTY_QUERY",message:"Konsep medis kosong setelah normalisasi."});
  return Object.freeze({ok:true,query,language:normalizedLanguage,mapped:query!==input,input_length:input.length,word_count:wordCount});
}

function extractTagText(xml,tagName){
  const match=String(xml||"").match(new RegExp(`<${tagName}(?:\\s[^>]*)?>([\\s\\S]*?)<\\/${tagName}>`,"i"));
  return match?stripMarkup(match[1]):"";
}

function contentValues(block,name){
  const values=[];
  const re=/<content\s+name=["']([^"']+)["'][^>]*>([\s\S]*?)<\/content>/gi;
  let match;
  while((match=re.exec(String(block||"")))){
    if(String(match[1]||"").toLowerCase()===String(name||"").toLowerCase()){
      const cleaned=stripMarkup(match[2]);
      if(cleaned)values.push(cleaned);
    }
  }
  return values;
}

function safeMedlinePlusUrl(value){
  try{
    const url=new URL(decodeXmlEntities(value));
    if(url.protocol!=="https:"||url.hostname!=="medlineplus.gov"||url.username||url.password||url.port||url.hash)return "";
    // MedlinePlus health-topic pages are canonical root-level .html pages.
    // Some legacy/search records may still surface a root-level .htm alias that now 404s.
    if(/^\/[A-Za-z0-9-]+\.htm$/i.test(url.pathname))url.pathname=`${url.pathname}l`;
    return url.toString();
  }catch{return "";}
}

export function normalizeMedlinePlusXml(xml,{query="",language="en",limit=5,retrievedAt=new Date().toISOString()}={}){
  const raw=String(xml||"");
  if(!raw.trim())return Object.freeze({ok:false,code:"EMPTY_UPSTREAM_RESPONSE",message:"MedlinePlus mengembalikan respons kosong."});
  const count=Math.max(0,Number(extractTagText(raw,"count")||0)||0);
  const spellingCorrection=extractTagText(raw,"spellingCorrection")||null;
  const results=[];
  const docRe=/<document\b([^>]*)>([\s\S]*?)<\/document>/gi;
  let match;
  while((match=docRe.exec(raw))&&results.length<Math.max(1,Math.min(MEDLINEPLUS_MAX_RESULTS,Number(limit)||5))){
    const attrs=String(match[1]||"");
    const block=String(match[2]||"");
    const urlMatch=attrs.match(/\burl=["']([^"']+)["']/i);
    const rankMatch=attrs.match(/\brank=["']([^"']+)["']/i);
    const url=safeMedlinePlusUrl(urlMatch?.[1]||"");
    const title=contentValues(block,"title")[0]||"";
    if(!title||!url)continue;
    const organization=contentValues(block,"organizationName")[0]||"National Library of Medicine";
    const altTitles=[...new Set(contentValues(block,"altTitle"))].slice(0,12);
    const meshTerms=[...new Set(contentValues(block,"mesh"))].slice(0,20);
    const groups=[...new Set(contentValues(block,"groupName"))].slice(0,12);
    const summary=contentValues(block,"fullSummary")[0]||"";
    const snippet=contentValues(block,"snippet")[0]||"";
    results.push(Object.freeze({
      source_id:`MEDLINEPLUS:${url}`,
      source_type:"external_authoritative_health",
      source_provider:"medlineplus",
      title,
      organization,
      url,
      rank:Number.isFinite(Number(rankMatch?.[1]))?Number(rankMatch[1]):results.length,
      summary:summary.slice(0,5000),
      snippet:snippet.slice(0,1800),
      alt_titles:Object.freeze(altTitles),
      mesh_terms:Object.freeze(meshTerms),
      groups:Object.freeze(groups)
    }));
  }
  return Object.freeze({
    ok:true,
    schema_version:"hcms.ami-medlineplus.v1",
    provider:"medlineplus",
    source_type:"external_authoritative_health",
    attribution:"MedlinePlus.gov — U.S. National Library of Medicine",
    query:String(query||"").slice(0,120),
    language:String(language||"en") === "es" ? "es" : "en",
    retrieved_at:String(retrievedAt||new Date().toISOString()).slice(0,40),
    total_count:count,
    spelling_correction:spellingCorrection,
    result_count:results.length,
    results:Object.freeze(results)
  });
}

function buildSearchUrl({query,language="en",limit=5}){
  const url=new URL(MEDLINEPLUS_BASE_URL);
  url.searchParams.set("db",language==="es"?"healthTopicsSpanish":"healthTopics");
  url.searchParams.set("term",query);
  url.searchParams.set("rettype","brief");
  url.searchParams.set("retmax",String(Math.max(1,Math.min(MEDLINEPLUS_MAX_RESULTS,Number(limit)||5))));
  url.searchParams.set("tool",MEDLINEPLUS_TOOL);
  return url;
}

function cacheKeyRequest(origin,{query,language,limit}){
  try{
    const base=new URL(origin);
    const url=new URL(`/__hcms_cache/${MEDLINEPLUS_CACHE_NAMESPACE}`,base.origin);
    url.searchParams.set("q",query.toLocaleLowerCase("en-US"));
    url.searchParams.set("lang",language);
    url.searchParams.set("limit",String(limit));
    return new Request(url.toString(),{method:"GET"});
  }catch{return null;}
}

async function readCached(cacheApi,key){
  if(!cacheApi||!key)return null;
  try{
    const hit=await cacheApi.match(key);
    if(!hit)return null;
    const parsed=await hit.json();
    if(!parsed?.ok||parsed?.schema_version!=="hcms.ami-medlineplus.v1")return null;
    return parsed;
  }catch{return null;}
}

async function writeCached(cacheApi,key,value){
  if(!cacheApi||!key||!value?.ok)return;
  try{
    await cacheApi.put(key,new Response(JSON.stringify(value),{headers:{"Content-Type":"application/json; charset=utf-8","Cache-Control":`public, max-age=${MEDLINEPLUS_CACHE_TTL_SECONDS}`}}));
  }catch{}
}

async function readTextBounded(response,maxBytes=MEDLINEPLUS_MAX_RESPONSE_BYTES){
  const declared=Number(response?.headers?.get?.("content-length")||0);
  if(Number.isFinite(declared)&&declared>maxBytes)throw Object.assign(new Error("too_large"),{code:"MEDLINEPLUS_RESPONSE_TOO_LARGE"});
  if(!response?.body||typeof response.body.getReader!=="function"){
    const text=await response.text();
    if(new TextEncoder().encode(text).byteLength>maxBytes)throw Object.assign(new Error("too_large"),{code:"MEDLINEPLUS_RESPONSE_TOO_LARGE"});
    return text;
  }
  const reader=response.body.getReader(),decoder=new TextDecoder();let size=0,text="";
  try{while(true){const {done,value}=await reader.read();if(done)break;size+=value?.byteLength||0;if(size>maxBytes)throw Object.assign(new Error("too_large"),{code:"MEDLINEPLUS_RESPONSE_TOO_LARGE"});text+=decoder.decode(value,{stream:true});}text+=decoder.decode();return text;}finally{try{reader.releaseLock();}catch{}}
}

export async function searchMedlinePlus({query,language="en",limit=5,origin="https://hcms.invalid",fetchFn=fetch,cacheApi=globalThis.caches?.default,timeoutMs=MEDLINEPLUS_TIMEOUT_MS,retrySleepFn}={}){
  const sanitized=sanitizeMedlinePlusConcept(query,{language});
  if(!sanitized.ok)return Object.freeze({ok:false,error:Object.freeze({code:sanitized.code,message:sanitized.message,status:400})});
  const safeLimit=Math.max(1,Math.min(MEDLINEPLUS_MAX_RESULTS,Number(limit)||5));
  const cacheKey=cacheKeyRequest(origin,{query:sanitized.query,language:sanitized.language,limit:safeLimit});
  const cached=await readCached(cacheApi,cacheKey);
  if(cached)return Object.freeze({...cached,cache:Object.freeze({status:"HIT",ttl_seconds:MEDLINEPLUS_CACHE_TTL_SECONDS})});

  const transport=await fetchMedicalUpstream(buildSearchUrl({query:sanitized.query,language:sanitized.language,limit:safeLimit}).toString(),{method:"GET",headers:{"Accept":"application/xml,text/xml;q=0.9,*/*;q=0.1"},redirect:"follow"},{fetchFn,timeoutMs,sleepFn:retrySleepFn,allowedResponseHosts:["wsearch.nlm.nih.gov"]});
  if(!transport.ok)return Object.freeze({ok:false,error:Object.freeze({code:transport.timed_out?"MEDLINEPLUS_TIMEOUT":"MEDLINEPLUS_UNREACHABLE",message:"MedlinePlus belum dapat dijangkau.",status:502,attempt_count:transport.attempt_count,error_class:transport.error_class})});
  const response=transport.response;
  if(!response?.ok){
    return Object.freeze({ok:false,error:Object.freeze({code:response?.status===429?"MEDLINEPLUS_RATE_LIMIT":"MEDLINEPLUS_UPSTREAM_ERROR",message:response?.status===429?"MedlinePlus sedang membatasi permintaan.":"MedlinePlus mengembalikan respons yang tidak berhasil.",status:response?.status===429?429:502,upstream_status:Number(response?.status||0)||null,attempt_count:transport.attempt_count})});
  }
  let xml="";
  try{xml=await readTextBounded(response);}catch(error){return Object.freeze({ok:false,error:Object.freeze({code:error?.code||"MEDLINEPLUS_RESPONSE_READ_FAILED",message:error?.code==="MEDLINEPLUS_RESPONSE_TOO_LARGE"?"Respons MedlinePlus melewati batas aman.":"Respons MedlinePlus tidak dapat dibaca.",status:502})});}
  const normalized=normalizeMedlinePlusXml(xml,{query:sanitized.query,language:sanitized.language,limit:safeLimit,retrievedAt:new Date().toISOString()});
  if(!normalized.ok)return Object.freeze({ok:false,error:Object.freeze({code:normalized.code||"MEDLINEPLUS_PARSE_ERROR",message:normalized.message||"Respons MedlinePlus tidak dapat dinormalisasi.",status:502})});
  await writeCached(cacheApi,cacheKey,normalized);
  return Object.freeze({...normalized,query_mapping:Object.freeze({mapped:Boolean(sanitized.mapped)}),cache:Object.freeze({status:"MISS",ttl_seconds:MEDLINEPLUS_CACHE_TTL_SECONDS})});
}

export const AMI_MEDLINEPLUS_CONFIG = Object.freeze({
  base_url:MEDLINEPLUS_BASE_URL,
  tool:MEDLINEPLUS_TOOL,
  cache_ttl_seconds:MEDLINEPLUS_CACHE_TTL_SECONDS,
  max_results:MEDLINEPLUS_MAX_RESULTS,
  timeout_ms:MEDLINEPLUS_TIMEOUT_MS,
  integration_scope:"ami_chat_evidence_enrichment_enabled",
  cache_namespace:MEDLINEPLUS_CACHE_NAMESPACE,
  sanitizer_revision:MEDLINEPLUS_SANITIZER_REVISION
});
