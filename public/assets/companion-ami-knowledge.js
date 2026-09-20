(() => {
  "use strict";

  const VERSION = "clinic-kb-runtime-008-owner-library-008-010";
  const CITATION_GUARD_VERSION = "ami-citation-relevance-001a-r1";
  const BASE = "./assets/ami-clinic-kb";
  const OWNER_BASE = "./assets/ami-owner-library-v1";
  const STOPWORDS = new Set(["yang","dan","di","ke","dari","untuk","pada","apa","itu","ini","saya","aku","kamu","ami","dokter","bagaimana","kenapa","mengapa","apakah","berapa","dengan","atau","jadi","bisa","boleh","tentang","tolong","jelaskan","jelasin","dong","ya"]);
  const DIET_RE = /\b(gizi|nutrisi|diet|makan|makanan|kalori|energi|protein|lemak|karbo(?:hidrat)?|serat|air|akg|kebutuhan\s+(?:gizi|kalori|energi|protein|air)|menu)\b/i;
  const LOCAL_RE = /\b(bmi|imt|bmr|tdee|hasil\s+wellness|hasil\s+ami|berat\s+badan|tinggi\s+badan|makro|gula\s+bebas)\b/i;
  const CASUAL_RE = /^\s*(halo|hai|hi|hello|pagi|siang|sore|malam|makasih|terima\s*kasih|thanks|oke|ok|sip|mantap|hehe|wkwk)[!.?\s]*$/i;
  const CURRENT_SENSITIVE_RE = /\b(guideline|pedoman|rekomendasi|tatalaksana|penatalaksanaan|terapi|pengobatan|dosis|regimen|vaksin|vaksinasi|profilaksis|antibiotik|obat\s+lini|resistensi|undang[- ]?undang|peraturan|hukum\s+(?:berlaku|terbaru|saat\s+ini)|kode\s+etik\s+terbaru)\b/i;
  const SOURCE_REFERENCE_CUE_RE = /\b(berdasarkan|menurut|mengacu|rujuk(?:an)?|referensi|pustaka|sumber|buku|atlas|karya|edisi|edition|guideline|pedoman)\b/i;
  const SOURCE_IDENTITY_STOPWORDS = new Set(["buku","ajar","ilmu","clinical","medicine","medical","disease","guide","guideline","panduan","pedoman","praktik","klinis","kesehatan","kedokteran","system","sistem","edition","edisi","revisi","volume","vol","the","of","and","for","in","to","a","an"]);

  const TOKEN_ALIASES = Object.freeze({
    jantung:["heart","cardiac","cardiovascular"], ginjal:["kidney","renal"], paru:["lung","pulmonary","respiratory"],
    pernapasan:["respiratory","respiration","breathing"], darah:["blood","hematology","haematology"], hati:["liver","hepatic"],
    empedu:["biliary","gallbladder"], pankreas:["pancreas","pancreatic"], usus:["intestine","intestinal","bowel"], lambung:["stomach","gastric"],
    kerongkongan:["esophagus","oesophagus","esophageal","oesophageal"], kanker:["cancer","malignancy","tumor","neoplasm"], tumor:["cancer","neoplasm"],
    demam:["fever","pyrexia"], nyeri:["pain"], sesak:["dyspnea","dyspnoea","breathlessness"], batuk:["cough"], diare:["diarrhea","diarrhoea"],
    muntah:["vomiting","emesis"], kejang:["seizure","convulsion"], hipertensi:["hypertension"], gagal:["failure"], infeksi:["infection","infectious"],
    radang:["inflammation","inflammatory"], imun:["immune","immunity","immunology"], bakteri:["bacteria","bacterial"], virus:["viral"],
    jamur:["fungal","fungi"], parasit:["parasite","parasitic","parasitology"], anak:["child","children","pediatric","paediatric"],
    neonatus:["neonatal","newborn"], tuberkulosis:["tuberculosis"], gizi:["nutrition","nutritional"], obesitas:["obesity"],
    kolesterol:["cholesterol","lipid"], trigliserida:["triglyceride","triglycerides"], saraf:["nerve","neural","neurology","neurologic"],
    otak:["brain","cerebral"], tulang:["bone","skeletal"], otot:["muscle","muscular"], kulit:["skin","dermatology","dermatologic"],
    mata:["eye","ocular","ophthalmology"], telinga:["ear","auditory","otology"], etika:["ethics","ethical","bioethics"],
    hukum:["law","legal","medicolegal"], forensik:["forensic"], pemeriksaan:["examination","assessment"], diagnosis:["diagnosis","diagnostic"],
    terapi:["therapy","treatment"], pengobatan:["treatment","therapy"], obat:["drug","pharmacology","medication"], operasi:["surgery","surgical"],
    bedah:["surgery","surgical"], konduksi:["conduction","conducting"], listrik:["electrical","electrophysiology"],
    kehamilan:["pregnancy","pregnant","obstetric"], persalinan:["labor","labour","delivery"], bayi:["infant","neonate","newborn"]
  });
  const PHRASE_ALIASES = Object.freeze([
    [/\bgagal\s+jantung\b/i,["heart","failure","cardiac"]], [/\bgagal\s+ginjal\b/i,["renal","kidney","failure"]],
    [/\bserangan\s+jantung\b/i,["myocardial","infarction","coronary"]], [/\bsesak\s+napas\b/i,["dyspnea","dyspnoea","breathlessness","respiratory"]],
    [/\btekanan\s+darah\b/i,["blood","pressure","hypertension"]], [/\bpotensial\s+aksi\b/i,["action","potential","electrophysiology"]], [/\basam[- ]?basa\b/i,["acid","base"]],
    [/\binfeksi\s+saluran\s+kemih\b/i,["urinary","tract","infection","uti"]], [/\bpenyakit\s+jantung\s+koroner\b/i,["coronary","heart","disease","ischemic"]],
    [/\bdiabetes\s+melitus\b/i,["diabetes","mellitus"]], [/\bdemam\s+berdarah\b/i,["dengue","hemorrhagic","haemorrhagic","fever"]],
    [/\btumbuh\s+kembang\b/i,["growth","development","pediatric"]], [/\bresusitasi\s+neonatus\b/i,["neonatal","resuscitation"]],
    [/\bsistem\s+konduksi(?:\s+listrik)?(?:\s+jantung)?\b/i,["cardiac","conduction","sinoatrial","atrioventricular","his","purkinje"]],
    [/\bsa\s+node\b/i,["sinoatrial","node"]], [/\bav\s+node\b/i,["atrioventricular","node"]], [/\bserabut\s+purkinje\b/i,["purkinje","fibers"]]
  ]);

  let state = null;
  let loading = null;
  let ownerManifest = null;
  let ownerLoading = null;
  const ownerBucketCache = new Map();
  const ownerShardCache = new Map();

  const normalize = (value) => String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9+\-\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  function tokens(value) {
    return normalize(value).split(" ").filter((token) => token.length >= 2 && !STOPWORDS.has(token));
  }

  function stemVariants(token){
    const out=[token];
    if(token.length>=6){
      for(const prefix of ["meng","meny","men","mem","ber","ter","per"]){if(token.startsWith(prefix)&&token.length-prefix.length>=4){out.push(token.slice(prefix.length));break;}}
      for(const suffix of ["kan","nya","an"]){if(token.endsWith(suffix)&&token.length-suffix.length>=4){out.push(token.slice(0,-suffix.length));break;}}
      if(token.endsWith("s")&&token.length>=5)out.push(token.slice(0,-1));
    }
    return out;
  }

  function expandedTokenWeights(value){
    const q=String(value||"");
    const weights=new Map();
    const put=(token,weight)=>{const t=String(token||"").trim();if(t.length<2)return;weights.set(t,Math.max(Number(weights.get(t)||0),Number(weight||0)));};
    for(const token of tokens(q)){
      put(token,2.4);
      const variants=stemVariants(token);for(const variant of variants.slice(1))put(variant,1.35);
      for(const alias of TOKEN_ALIASES[token]||[])put(alias,0.7);
    }
    for(const [re,aliases] of PHRASE_ALIASES){if(re.test(q))for(const alias of aliases)put(alias,2.8);}
    return new Map([...weights.entries()].sort((a,b)=>b[1]-a[1]).slice(0,28));
  }

  function sourceIdentityTokens(value){
    return normalize(value).split(" ").filter((token)=>token.length>=3&&!SOURCE_IDENTITY_STOPWORDS.has(token)&&!/^20?\d{2}$/.test(token));
  }

  function sourceIdentityScore(query,source){
    const q=String(query||""),qNorm=normalize(q),qSet=new Set(normalize(q).split(" ").filter(Boolean));
    const title=String(source?.title||""),titleNorm=normalize(title);
    const titleCore=normalize(title.split(/[:—–]/)[0]);
    const citationNorm=normalize(source?.public_citation||source?.public_citation_base||"");
    const sourceIdNorm=normalize(String(source?.source_id||"").replace(/_/g," "));
    let score=0;
    const coreParts=titleCore.split(" ").filter(Boolean);
    if(titleCore.length>=12&&coreParts.length>=3&&qNorm.includes(titleCore))score+=140;
    if(titleNorm.length>=18&&qNorm.includes(titleNorm))score+=180;
    const sidTokens=sourceIdentityTokens(sourceIdNorm);
    const titleTokens=sourceIdentityTokens(titleNorm);
    const citationTokens=sourceIdentityTokens(citationNorm);
    const sidOverlap=sidTokens.filter((token)=>qSet.has(token));
    const titleOverlap=titleTokens.filter((token)=>qSet.has(token));
    const citationOverlap=citationTokens.filter((token)=>qSet.has(token));
    score+=sidOverlap.length*18+titleOverlap.length*9+Math.min(3,citationOverlap.length)*3;
    const year=String(source?.year||"").trim();if(year&&qSet.has(year))score+=8;
    const authorLike=sidOverlap.some((token)=>!titleTokens.includes(token)||token===sidTokens[0]);
    if(authorLike)score+=22;
    return score;
  }

  function explicitSourceIdsForQuery(query,sourceList=[]){
    const q=String(query||"").trim();if(!q)return [];
    const cue=SOURCE_REFERENCE_CUE_RE.test(q);
    const scored=[];
    for(const source of sourceList){
      const score=sourceIdentityScore(q,source);if(score<=0)continue;
      const sidTokens=sourceIdentityTokens(String(source?.source_id||"").replace(/_/g," "));
      const qNorm=normalize(q),qSet=new Set(qNorm.split(" ").filter(Boolean));
      const namedToken=sidTokens.slice(0,1).some((token)=>qSet.has(token)&&token.length>=3&&!SOURCE_IDENTITY_STOPWORDS.has(token));
      const titleCore=normalize(String(source?.title||"").split(/[:—–]/)[0]);
      const exactTitle=titleCore.length>=12&&titleCore.split(" ").filter(Boolean).length>=3&&qNorm.includes(titleCore);
      if(!cue&&!namedToken&&!exactTitle)continue;
      if(score>=42)scored.push({source_id:String(source?.source_id||""),score});
    }
    if(!scored.length)return [];
    scored.sort((a,b)=>b.score-a.score);
    const best=scored[0].score;
    return [...new Set(scored.filter((item)=>item.score>=Math.max(42,best-24)).map((item)=>item.source_id).filter(Boolean))].slice(0,4);
  }

  async function loadJson(name) {
    const response = await fetch(`${BASE}/${name}?v=clinic-kb-005-owner-library-001a`, { cache:"no-store", credentials:"same-origin" });
    if (!response.ok) throw new Error(`AMI_KB_LOAD_FAILED:${name}:${response.status}`);
    return response.json();
  }

  async function loadOwnerJson(path,{cache="force-cache"}={}){
    const response=await fetch(`${OWNER_BASE}/${path}?v=owner-library-001b`,{cache,credentials:"same-origin"});
    if(!response.ok)throw new Error(`AMI_OWNER_KB_LOAD_FAILED:${path}:${response.status}`);
    return response.json();
  }

  async function ensureOwnerLoaded(){
    if(ownerManifest)return ownerManifest;
    if(ownerLoading)return ownerLoading;
    ownerLoading=loadOwnerJson("manifest.json",{cache:"no-store"}).then((manifest)=>{
      if(!manifest||manifest.version!=="ami-owner-library-runtime-001b-transparent-locator"||!Array.isArray(manifest.sources))throw new Error("AMI_OWNER_LIBRARY_MANIFEST_INVALID");
      ownerManifest=Object.freeze(manifest);
      return ownerManifest;
    }).finally(()=>{ownerLoading=null;});
    return ownerLoading;
  }

  async function ensureLoaded() {
    if (state) return state;
    if (loading) return loading;
    loading = Promise.all([
      loadJson("sources.json"),
      loadJson("knowledge-cardiovascular-001.json"),
      loadJson("knowledge-physiology-core-002.json"),
      loadJson("knowledge-anatomy-neuro-nutrition-003.json"),
      loadJson("knowledge-pathophys-clinical-004.json"),
      loadJson("akg-2019.json"),
      loadJson("install-progress.json"),
      ensureOwnerLoaded().catch(()=>null)
    ]).then(([sources, cardiovascular, physiology, anatomy, clinical, akg, progress, owner]) => {
      const entries = [...(Array.isArray(cardiovascular?.entries) ? cardiovascular.entries : []),...(Array.isArray(physiology?.entries) ? physiology.entries : []),...(Array.isArray(anatomy?.entries) ? anatomy.entries : []),...(Array.isArray(clinical?.entries) ? clinical.entries : [])];
      state = Object.freeze({ sources, entries:Object.freeze(entries), akg, progress, owner });
      return state;
    }).finally(() => { loading = null; });
    return loading;
  }

  function scoreEntry(entry, queryNormalized, queryTokens) {
    let score = 0;
    const keywords = Array.isArray(entry?.keywords) ? entry.keywords : [];
    for (const keyword of keywords) {
      const k = normalize(keyword);
      if (!k) continue;
      if (queryNormalized.includes(k)) score += k.includes(" ") ? 8 : 6;
      const kt = tokens(k);
      const overlap = kt.filter((token) => queryTokens.includes(token)).length;
      if (overlap) score += overlap * 2;
    }
    const titleTokens = tokens(entry?.title);
    score += titleTokens.filter((token) => queryTokens.includes(token)).length * 1.5;
    const tagTokens = tokens((entry?.tags || []).join(" "));
    score += tagTokens.filter((token) => queryTokens.includes(token)).length;
    return score;
  }

  function fnvBucket(token,count=64){
    let hash=2166136261;
    const bytes=new TextEncoder().encode(String(token||""));
    for(const byte of bytes){hash^=byte;hash=Math.imul(hash,16777619)>>>0;}
    return hash%count;
  }

  async function ownerTermBucket(bucket){
    const key=Number(bucket);
    if(ownerBucketCache.has(key))return ownerBucketCache.get(key);
    const promise=loadOwnerJson(`terms/b${String(key).padStart(2,"0")}.json`).catch(()=>Object.freeze({}));
    ownerBucketCache.set(key,promise);
    return promise;
  }

  function putShardCache(path,value){
    if(ownerShardCache.size>=28){const first=ownerShardCache.keys().next().value;ownerShardCache.delete(first);}
    ownerShardCache.set(path,value);return value;
  }
  async function ownerShard(path){
    if(ownerShardCache.has(path))return ownerShardCache.get(path);
    const promise=loadOwnerJson(path).catch(()=>null);
    return putShardCache(path,promise);
  }

  function sourcePriority(source,query,commandMode=""){
    const type=String(source?.source_type||"");const title=normalize(source?.title||"");const mode=String(commandMode||"").toLowerCase();let score=0;
    if(type==="guideline")score+=3.0;
    else if(type==="textbook")score+=2.0;
    else if(type==="atlas")score+=1.5;
    else if(type==="article")score+=1.2;
    else if(type==="lecture")score+=0.8;
    if(mode==="fm"){
      if(type==="lecture")score+=5.4;
      else if(type==="textbook")score+=3.0;
      else if(type==="atlas")score+=2.8;
      if(/foundation|fisiolog|physiolog|anatomi|anatomy|histolog|biokim|biochem|biolog/.test(title))score+=2.2;
    }else if(mode==="cnd"){
      if(type==="lecture")score+=4.6;
      else if(type==="textbook")score+=3.5;
      else if(type==="guideline")score+=CURRENT_SENSITIVE_RE.test(String(query||""))?3.5:1.2;
      if(/pathophys|patofisiolog|clinical|complaint|disease|examination|diagnos/.test(title))score+=2.4;
    }else if(mode==="gizi"||mode==="diet"){
      if(type==="guideline")score+=3.0;
      else if(type==="lecture")score+=2.6;
      else if(type==="textbook")score+=2.0;
      if(/gizi|nutrition|diet|obes|metabol|akg/.test(title))score+=3.0;
    }
    const year=Number(source?.year||0);
    if(year>=2024)score+=1.0;else if(year>=2020)score+=0.5;
    if(CURRENT_SENSITIVE_RE.test(String(query||""))&&year&&year<2020)score-=1.5;
    return score;
  }

  function ownerSafetyScope(source,query,page){
    if(source?.legal_status)return "historical_legal_reference_current_verification_required";
    if(source?.date_sensitive===true)return "education_current_verification_required";
    if(CURRENT_SENSITIVE_RE.test(String(query||""))&&Number(source?.year||0)<2021)return "education_current_verification_required";
    if(page?.needs_visual_extraction)return "education_text_only_visual_context_may_be_incomplete";
    return "education_clinical";
  }

  function ownerLocator(page){
    const type=String(page?.locator_type||"pdf_page");
    if(type==="pdf_page"){
      const p=Number(page?.pdf_page);
      const printed=page?.printed_page==null?"":String(page.printed_page).trim();
      if(printed&&Number.isFinite(p))return {type,label:`hlm. ${printed} (PDF p.${p})`};
      if(printed)return {type,label:`hlm. ${printed}`};
      if(Number.isFinite(p))return {type,label:`PDF p.${p} (nomor halaman cetak tidak terverifikasi)`};
      return {type,label:"locator PDF tidak tersedia"};
    }
    if(type==="slide")return {type,label:`slide ${page?.slide??"?"}`};
    if(["docx_paragraph","doc_paragraph","legacy_doc_paragraph"].includes(type))return {type,label:`paragraf ${page?.paragraph??"?"}`};
    if(type==="docx_table")return {type,label:`tabel ${page?.table??"?"}`};
    if(type==="xlsx_sheet")return {type,label:`worksheet ${String(page?.sheet??"?")}`};
    if(type==="image_file")return {type,label:"sumber visual (tanpa nomor halaman)"};
    if(type==="text_file")return {type,label:"file teks (tanpa nomor halaman)"};
    return {type,label:String(page?.locator_key||"locator sumber")};
  }

  function ownerCitation(source,page){
    const base=String(source?.public_citation_base||source?.title||source?.source_id||"").trim();
    const locator=ownerLocator(page);
    return `${base}${locator?.label?`, ${locator.label}`:""}`.slice(0,500);
  }

  function snippetFromText(text,queryTokens,maxChars=650){
    const value=String(text||"").trim();if(!value)return "";
    const lower=value.toLocaleLowerCase("en-US");
    let hit=-1;
    for(const token of queryTokens){const idx=lower.indexOf(String(token||"").toLocaleLowerCase("en-US"));if(idx>=0&&(hit<0||idx<hit))hit=idx;}
    if(hit<0)hit=0;
    let start=Math.max(0,hit-180);
    const left=value.lastIndexOf(". ",hit);if(left>=Math.max(0,hit-220))start=left+2;
    let end=Math.min(value.length,start+maxChars);
    const right=value.indexOf(". ",Math.max(hit,start)+80);if(right>0&&right+1<=start+maxChars)end=right+1;
    let snippet=value.slice(start,end).trim();
    if(start>0)snippet=snippet.replace(/^[^A-Za-z0-9À-ÿ]+/,"");
    return snippet.slice(0,maxChars).trim();
  }

  async function searchOwnerLibrary(query,{maxEvidence=6,sourceIds=null,commandMode=null,allowSourceFallback=true,stripSourceIdentityTokens=true}={}){
    const manifest=await ensureOwnerLoaded().catch(()=>null);
    if(!manifest)return [];
    const sourceFilter=Array.isArray(sourceIds)&&sourceIds.length?new Set(sourceIds.map((value)=>String(value||"")).filter(Boolean)):null;
    let qTokenWeights=expandedTokenWeights(query);
    if(sourceFilter&&stripSourceIdentityTokens){
      const identityTokens=new Set();
      for(const source of manifest.sources){
        if(!sourceFilter.has(String(source?.source_id||"")))continue;
        for(const token of sourceIdentityTokens(`${source?.source_id||""} ${source?.title||""} ${source?.public_citation_base||""}`))identityTokens.add(token);
      }
      const reduced=new Map([...qTokenWeights.entries()].filter(([token])=>!identityTokens.has(token)));
      if(reduced.size)qTokenWeights=reduced;
    }
    const qTokens=[...qTokenWeights.keys()];if(!qTokens.length)return [];
    const bucketGroups=new Map();
    for(const token of qTokens){const b=fnvBucket(token,Number(manifest.term_bucket_count||64));if(!bucketGroups.has(b))bucketGroups.set(b,[]);bucketGroups.get(b).push(token);}
    const bucketData=new Map(await Promise.all([...bucketGroups.keys()].map(async (b)=>[b,await ownerTermBucket(b)])));
    const shardScores=new Map();
    const tokenWeights=new Map();
    for(const [b,qs] of bucketGroups){
      const data=bucketData.get(b)||{};
      for(const token of qs){
        const entry=data[token];if(!entry||!Array.isArray(entry.p))continue;
        const idf=Number(entry.i||1),queryWeight=Number(qTokenWeights.get(token)||1);tokenWeights.set(token,idf*queryWeight);
        for(const post of entry.p){
          const si=Number(post?.[0]),sh=Number(post?.[1]),tf=Math.max(1,Number(post?.[2]||1));
          if(!Number.isInteger(si)||!Number.isInteger(sh))continue;
          const source=manifest.sources[si];if(sourceFilter&&!sourceFilter.has(String(source?.source_id||"")))continue;
          const key=`${si}:${sh}`;
          shardScores.set(key,(shardScores.get(key)||0)+idf*queryWeight*(1+Math.log1p(tf)));
        }
      }
    }
    // Direct source-title matching is a discovery fallback. When a source is explicitly pinned, topical term postings should choose the page/shard; first shards are used only if no topical posting was found.
    const normalizedQuery=normalize(query);
    for(const source of manifest.sources){
      if(sourceFilter&&!sourceFilter.has(String(source?.source_id||"")))continue;
      if(sourceFilter){
        const hasPosting=[...shardScores.keys()].some((key)=>key.startsWith(`${source.i}:`));
        if(hasPosting)continue;
        if(!allowSourceFallback)continue;
        for(const shard of (source.shards||[]).slice(0,2)){const key=`${source.i}:${shard.id}`;shardScores.set(key,(shardScores.get(key)||0)+8+sourcePriority(source,query,commandMode));}
        continue;
      }
      const overlap=(source.title_tokens||[]).filter((token)=>qTokens.includes(token)).length;
      const titleNormalized=normalize(source.title||"");
      const phraseBoost=normalizedQuery.length>=5&&titleNormalized.includes(normalizedQuery)?110:(normalizedQuery.split(" ").filter(Boolean).length>=2&&normalizedQuery.split(" ").filter(Boolean).every((part)=>titleNormalized.includes(part))?45:0);
      if(!overlap&&!phraseBoost)continue;
      for(const shard of (source.shards||[]).slice(0,2)){
        const key=`${source.i}:${shard.id}`;shardScores.set(key,(shardScores.get(key)||0)+overlap*7+phraseBoost+sourcePriority(source,query,commandMode));
      }
    }
    const candidates=[...shardScores.entries()].map(([key,score])=>{
      const [si,sh]=key.split(":").map(Number);const source=manifest.sources[si];const shard=source?.shards?.find((item)=>Number(item.id)===sh);
      return source&&shard?{source,shard,score:score+sourcePriority(source,query,commandMode)}:null;
    }).filter(Boolean).sort((a,b)=>b.score-a.score).slice(0,14);
    const loaded=await Promise.all(candidates.map(async (item)=>({...item,data:await ownerShard(item.shard.path)})));
    const pageCandidates=[];
    for(const item of loaded){
      for(const page of item.data?.pages||[]){
        const text=String(page?.text||"");if(!text.trim())continue;
        const n=normalize(text);let pageScore=item.score;
        let matched=0;
        for(const token of qTokens){
          if(!n.includes(token))continue;matched+=1;
          const count=Math.min(6,n.split(token).length-1);pageScore+=(tokenWeights.get(token)||1)*(1+count*0.55);
        }
        if(!matched&&item.score<8)continue;
        pageCandidates.push({source:item.source,page,score:pageScore,matched});
      }
    }
    pageCandidates.sort((a,b)=>b.score-a.score);
    const evidence=[];const perSource=new Map();const seenPage=new Set();
    for(const item of pageCandidates){
      const sourceId=String(item.source.source_id);const locator=ownerLocator(item.page);const locatorKey=String(item.page?.locator_key||`${item.page?.locator_type||"pdf_page"}:${item.page?.pdf_page??item.page?.slide??item.page?.paragraph??item.page?.table??item.page?.sheet??""}`);const key=`${sourceId}:${locatorKey}`;
      if(seenPage.has(key))continue;
      const count=perSource.get(sourceId)||0;if(count>=2)continue;
      const claim=snippetFromText(item.page.text,qTokens,650);if(!claim)continue;
      seenPage.add(key);perSource.set(sourceId,count+1);
      evidence.push(Object.freeze({
        id:`owner-${sourceId}-${locatorKey}`.replace(/[^a-z0-9:_-]+/gi,"-").slice(0,100),source_id:sourceId.slice(0,100),source_type:String(item.source.source_type||"reference").slice(0,40),source_provider:"owner_library",
        page:Number.isFinite(Number(item.page.pdf_page))?Number(item.page.pdf_page):null,locator_type:String(locator?.type||item.page?.locator_type||"").slice(0,40),locator_key:locatorKey.slice(0,120),locator_label:String(locator?.label||"").slice(0,180),title:String(item.source.title||sourceId).slice(0,180),claim,
        public_citation:ownerCitation(item.source,item.page),public_citation_style:"explicit",safety_scope:ownerSafetyScope(item.source,query,item.page),score:Number(item.score.toFixed(2))
      }));
      if(evidence.length>=Math.max(1,Math.min(8,maxEvidence)))break;
    }
    return evidence;
  }

  function ownerCommandTiers(manifest,commandMode=""){
    const sources=Array.isArray(manifest?.sources)?manifest.sources:[];const mode=String(commandMode||"").toLowerCase();
    const ids=(predicate)=>sources.filter(predicate).map((source)=>String(source?.source_id||"")).filter(Boolean);
    if(mode==="fm")return [
      ids((source)=>String(source?.source_type||"")==="lecture"),
      ids((source)=>["textbook","atlas"].includes(String(source?.source_type||""))),
      ids((source)=>!["lecture","textbook","atlas"].includes(String(source?.source_type||"")))
    ];
    if(mode==="cnd")return [
      ids((source)=>String(source?.source_type||"")==="lecture"),
      ids((source)=>String(source?.source_type||"")==="textbook"),
      ids((source)=>["guideline","reference","article","atlas"].includes(String(source?.source_type||"")))
    ];
    if(mode==="gizi"||mode==="diet"){
      const nutrition=(source)=>/gizi|nutrition|diet|obes|metabol|akg/i.test(String(source?.title||""));
      return [ids(nutrition),ids((source)=>!nutrition(source)&&["guideline","reference"].includes(String(source?.source_type||""))),ids((source)=>!nutrition(source)&&["lecture","textbook","atlas","article"].includes(String(source?.source_type||"")))];
    }
    return [];
  }

  async function searchOwnerLibraryByCommand(query,{manifest,commandMode,maxEvidence=8}={}){
    const tiers=ownerCommandTiers(manifest,commandMode);if(!tiers.length)return searchOwnerLibrary(query,{maxEvidence,commandMode});
    const out=[];const seen=new Set();const mode=String(commandMode||"").toLowerCase();
    const tierCaps=mode==="cnd"?[3,3,3]:[4,3,2];
    const tierMinimums=mode==="fm"?[100,30,25]:mode==="cnd"?[100,30,30]:mode==="gizi"||mode==="diet"?[25,25,25]:[0,0,0];
    for(let index=0;index<tiers.length;index+=1){
      const sourceIds=tiers[index];if(!sourceIds.length)continue;
      const rows=await searchOwnerLibrary(query,{maxEvidence:Math.max(1,Math.min(8,tierCaps[index]||3)),sourceIds,commandMode,allowSourceFallback:false,stripSourceIdentityTokens:false}).catch(()=>[]);
      const relevant=rows.filter((item)=>Number(item?.score||0)>=Number(tierMinimums[index]||0));
      for(const item of relevant){const key=`${item.source_id}:${item.locator_key||(item.page??"")}`;if(seen.has(key))continue;seen.add(key);out.push(item);if(out.length>=maxEvidence)return out;}
    }
    return out;
  }

  function selectAkgRow(akg, profile) {
    if (!akg || !profile) return null;
    const age = Number(profile.age);
    if (!Number.isFinite(age) || age < 1) return null;
    const sex = profile.sex === "male" ? "male" : profile.sex === "female" ? "female" : "";
    const rows = Array.isArray(akg.rows) ? akg.rows : [];
    return rows.find((row) => {
      if (row.age_min_years == null || row.age_max_years == null) return false;
      if (age < Number(row.age_min_years) || age > Number(row.age_max_years)) return false;
      return row.sex === "all" || (sex && row.sex === sex);
    }) || null;
  }

  function akgEvidence(akg, profile) {
    const row = selectAkgRow(akg, profile);
    if (!row) return null;
    const sexLabel = row.sex === "male" ? "laki-laki" : row.sex === "female" ? "perempuan" : "anak";
    const claim = `Menurut AKG 2019 untuk kelompok ${sexLabel} usia ${row.group}, acuan per orang per hari adalah energi ${row.energy_kcal} kkal, protein ${row.protein_g} g, lemak total ${row.fat_total_g} g, karbohidrat ${row.carbohydrate_g} g, serat ${row.fibre_g} g, dan air ${row.water_ml} ml. Angka ini merupakan acuan kelompok dan bukan resep diet individual.`;
    return Object.freeze({
      id:`akg-profile-${row.sex}-${row.group}`.replace(/\s+/g,"-"), source_id:akg.source_id, source_type:"official_regulation", page:row.age_min_years >= 30 ? 8 : 7,
      title:"AKG berdasarkan kelompok umur dan jenis kelamin", claim, public_citation:akg.public_citation, public_citation_style:"explicit", safety_scope:"nutrition_reference", score:100
    });
  }

  function publicEvidence(entry, score = null) {
    return Object.freeze({
      id:String(entry.id || "").slice(0,100), source_id:String(entry.source_id || "").slice(0,100), source_type:String(entry.source_type || "").slice(0,40),
      source_provider:String(entry.source_provider||"").slice(0,40), page:Number.isFinite(Number(entry.page)) ? Number(entry.page) : null,
      locator_type:String(entry.locator_type||"").slice(0,40), locator_key:String(entry.locator_key||"").slice(0,120), locator_label:String(entry.locator_label||"").slice(0,180),
      title:String(entry.title || "").slice(0,180), claim:String(entry.claim || "").slice(0,650), public_citation:String(entry.public_citation || "").slice(0,500),
      public_citation_style:["explicit","generic_ami_reference"].includes(entry.public_citation_style) ? entry.public_citation_style : "explicit",
      safety_scope:String(entry.safety_scope || "education_only").slice(0,60), ...(score === null ? {} : { score:Number(Number(score).toFixed(2)) })
    });
  }

  async function search(query, { profile = null, maxEvidence = 6, commandMode = null } = {}) {
    const db = await ensureLoaded();
    const q = String(query || "").trim();
    if (!q) return Object.freeze({ version:VERSION, source_bound:true, query_kind:"empty", retrieval_status:"no_match", local_result_relevant:false, evidence:Object.freeze([]) });
    const queryNormalized = normalize(q);
    if (CASUAL_RE.test(q)) return Object.freeze({ version:VERSION, source_bound:true, query_kind:"casual", retrieval_status:"not_required", local_result_relevant:false, evidence:Object.freeze([]) });
    const queryTokens = tokens(q);
    const sourceUniverse=[...(Array.isArray(db?.sources?.sources)?db.sources.sources:[]),...(Array.isArray(db?.owner?.sources)?db.owner.sources:[])];
    const explicitSourceIds=explicitSourceIdsForQuery(q,sourceUniverse);
    const explicitSourceSet=explicitSourceIds.length?new Set(explicitSourceIds):null;
    const sourceMap=new Map((Array.isArray(db?.sources?.sources)?db.sources.sources:[]).map((source)=>[String(source?.source_id||""),source]));
    const activeCommandMode=["fm","cnd","gizi","diet"].includes(String(commandMode||"").toLowerCase())?String(commandMode||"").toLowerCase():"";
    const curated = db.entries
      .map((entry) => ({ entry, score:scoreEntry(entry, queryNormalized, queryTokens)+(activeCommandMode?sourcePriority(sourceMap.get(String(entry?.source_id||""))||{},q,activeCommandMode):0) }))
      .filter((item) => item.score >= 4&&(!explicitSourceSet||explicitSourceSet.has(String(item.entry?.source_id||""))))
      .sort((a,b) => b.score - a.score)
      .slice(0, Math.max(2, Math.min(6, maxEvidence)))
      .map((item) => publicEvidence(item.entry, item.score));

    const ownerLimit=Math.max(4,Math.min(8,maxEvidence+2));
    const owner = explicitSourceIds.length
      ? await searchOwnerLibrary(q,{maxEvidence:ownerLimit,sourceIds:explicitSourceIds,commandMode,allowSourceFallback:true}).catch(()=>[])
      : (["fm","cnd","gizi","diet"].includes(String(commandMode||"").toLowerCase())
        ? await searchOwnerLibraryByCommand(q,{manifest:db.owner,commandMode,maxEvidence:ownerLimit}).catch(()=>[])
        : await searchOwnerLibrary(q,{maxEvidence:ownerLimit,commandMode}).catch(()=>[]));
    const mode=String(commandMode||"").toLowerCase();
    let ranked;
    if(explicitSourceIds.length||!["fm","cnd","gizi","diet"].includes(mode))ranked=[...curated,...owner].sort((a,b)=>Number(b.score||0)-Number(a.score||0));
    else if(mode==="fm"||mode==="cnd"){
      const strongLectures=owner.filter((item)=>String(item?.source_type||"")==="lecture"&&Number(item?.score||0)>=100);
      const lectureKeys=new Set(strongLectures.map((item)=>`${item.source_id}:${item.locator_key||(item.page??"")}`));
      const ownerTextbooks=owner.filter((item)=>String(item?.source_type||"")==="textbook"&&!lectureKeys.has(`${item.source_id}:${item.locator_key||(item.page??"")}`));
      const ownerGuidelines=owner.filter((item)=>["guideline","reference","article"].includes(String(item?.source_type||"")));
      const selectedKeys=new Set([...strongLectures,...ownerTextbooks,...ownerGuidelines].map((item)=>`${item.source_id}:${item.locator_key||(item.page??"")}`));
      const remainingOwner=owner.filter((item)=>!selectedKeys.has(`${item.source_id}:${item.locator_key||(item.page??"")}`));
      if(mode==="fm")ranked=[...strongLectures.slice(0,3),...curated.slice(0,5),...ownerTextbooks.slice(0,2),...remainingOwner];
      else ranked=[...strongLectures.slice(0,2),...curated.slice(0,3),...ownerTextbooks.slice(0,2),...ownerGuidelines.slice(0,2),...remainingOwner];
    }else ranked=[...curated.slice(0,5),...owner];

    if (DIET_RE.test(q)) {
      const derived = akgEvidence(db.akg, profile);
      if (derived) ranked.unshift(derived);
    }

    const deduped = [];
    const seen = new Set();
    for (const evidence of ranked) {
      const key=`${evidence.source_id}:${evidence.locator_key||(evidence.page??"")}:${normalize(evidence.claim).slice(0,80)}`;
      if (seen.has(key)) continue;
      seen.add(key); deduped.push(evidence);
      if (deduped.length >= Math.max(1, Math.min(8, maxEvidence))) break;
    }

    return Object.freeze({
      version:VERSION, source_bound:true, query_kind:"medical_or_wellness", retrieval_status:deduped.length ? "matched" : "no_match",
      local_result_relevant:LOCAL_RE.test(q),
      source_constraint:Object.freeze({mode:explicitSourceIds.length?"explicit":"none",source_ids:Object.freeze([...explicitSourceIds]),guard_version:CITATION_GUARD_VERSION}),
      evidence:Object.freeze(deduped)
    });
  }

  function publicSource(source) {
    return Object.freeze({
      source_id:String(source?.source_id || "").slice(0,100), source_type:String(source?.source_type || "").slice(0,40), title:String(source?.title || "").slice(0,220),
      year:source?.year == null ? null : (Number.isFinite(Number(source.year)) ? Number(source.year) : null), edition:source?.edition == null ? null : String(source.edition).slice(0,80),
      public_citation:String(source?.public_citation || source?.public_citation_base || "").slice(0,500), public_citation_style:["explicit","generic_ami_reference"].includes(source?.public_citation_style) ? source.public_citation_style : "explicit"
    });
  }

  async function listSources() {
    const db = await ensureLoaded();
    const existing = Array.isArray(db?.sources?.sources) ? db.sources.sources.map(publicSource) : [];
    const owner = Array.isArray(db?.owner?.sources) ? db.owner.sources.map((source)=>publicSource(source)) : [];
    const merged=[];const seen=new Set();
    for(const source of [...existing,...owner]){if(!source.source_id||seen.has(source.source_id))continue;seen.add(source.source_id);merged.push(source);}
    return Object.freeze(merged);
  }

  function getState() {
    return Object.freeze({
      version:VERSION, loaded:Boolean(state), entry_count:state?.entries?.length || 0,
      source_count:(state?.sources?.sources?.length || 0)+(state?.owner?.sources?.length || 0),
      owner_library_source_count:state?.owner?.sources?.length||0, owner_library_page_records:Number(state?.owner?.page_records||0),
      owner_library_visual_pending_pages:Number(state?.owner?.visual_pending_pages||0), citation_guard_version:CITATION_GUARD_VERSION, install_progress:state?.progress||null, source_bound:true
    });
  }

  window.ACMSCompanionAmiKnowledge = Object.freeze({ version:VERSION, ensureLoaded, ensureOwnerLoaded, search, searchOwnerLibrary, listSources, getState });
})();
