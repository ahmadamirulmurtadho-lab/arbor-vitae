(() => {
  "use strict";

  const VERSION="ami-chat-016-persistent-clinical-vault-001";
  const AMI_REQUEST_HISTORY_CHAR_BUDGET=60000;
  const AMI_REQUEST_HISTORY_STEP_LIMIT=48;
  const messages=[];
  let history=[],busy=false,initialized=false,sessionEpoch=0,lastKnowledgeContext=null,vaultLoadedOwner="",vaultPersistenceAvailable=true,vaultLoadPromise=null;
  const el=(id)=>document.getElementById(id);
  const provider=()=>window.ACMSCompanionGeminiProvider;
  const consent=()=>window.ACMSCompanionConsent;
  const profileOwner=()=>window.ACMSCompanionAmiProfile;
  const engine=()=>window.ACMSCompanionAmiWellnessEngine;
  const knowledge=()=>window.ACMSCompanionAmiKnowledge;
  const ownerId=()=>String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||"").trim();
  const AMI_COMMANDS=Object.freeze({
    fm:Object.freeze({id:"fm",prefix:"/FM",label:"Foundation Medicine"}),
    cnd:Object.freeze({id:"cnd",prefix:"/CnD",label:"Complaint and Disease"}),
    gizi:Object.freeze({id:"gizi",prefix:"/Gizi",label:"Gizi"}),
    diet:Object.freeze({id:"diet",prefix:"/Diet",label:"Diet"})
  });
  function parseLearningCommand(value=""){
    const raw=String(value||"").trim();
    const match=raw.match(/^\/(FM|CnD|Gizi|Diet)\s*:\s*([\s\S]*)$/i);
    if(!match)return null;
    const id=String(match[1]||"").toLocaleLowerCase("id-ID");
    const command=AMI_COMMANDS[id];if(!command)return null;
    return Object.freeze({...command,content:String(match[2]||"").trim()});
  }
  function commandPrefix(commandId=""){return AMI_COMMANDS[String(commandId||"").toLocaleLowerCase("id-ID")]?.prefix||"";}

  function setStatus(text,kind=""){
    const node=el("amiChatStatus");if(!node)return;node.textContent=String(text||"");
    if(kind)node.dataset.kind=kind;else delete node.dataset.kind;
  }
  function verifiedSourceUrl(item){
    const tool=String(item?.tool||"").trim().toLowerCase(),identifier=String(item?.source_identifier||"").trim();let url;try{url=new URL(String(item?.source_url||""));}catch{return null;}
    if(url.protocol!=="https:"||url.username||url.password||url.port||url.hash)return null;
    if(tool==="ncbi_pubmed")return /^[1-9]\d{0,11}$/.test(identifier)&&url.toString()==="https://pubmed.ncbi.nlm.nih.gov/"+identifier+"/"?url.toString():null;
    if(tool==="rxnorm")return /^[1-9]\d{0,11}$/.test(identifier)&&url.toString()==="https://rxnav.nlm.nih.gov/REST/rxcui/"+identifier+"/properties.json"?url.toString():null;
    if(tool==="openmedcalc")return ["meld","meld_na","wells_dvt"].includes(identifier.toLowerCase())&&url.toString()==="https://api.openmedcalc.org/docs"?url.toString():null;
    if(tool==="openfda")return url.hostname==="api.fda.gov"&&url.searchParams.has("search")&&url.searchParams.get("search").includes(identifier)?url.toString():null;
    if(tool==="medlineplus")return url.hostname==="medlineplus.gov"&&!url.search?url.toString():null;
    if(tool==="satusehat")return ["api-satusehat.kemkes.go.id","api-satusehat-stg.dto.kemkes.go.id","satusehat.kemkes.go.id"].includes(url.hostname)&&!["client_id","client_secret","token"].some((key)=>url.searchParams.has(key))?url.toString():null;
    return null;
  }
  function normalizeVerifiedSources(value){
    const output=[];for(const item of Array.isArray(value)?value:[]){if(item?.verified!==true)continue;const safeUrl=verifiedSourceUrl(item);if(!safeUrl)continue;const title=String(item.source_title||"").trim().slice(0,500),identifier=String(item.source_identifier||"").trim().slice(0,160),tool=String(item.tool||"").trim().slice(0,40);if(!title||!identifier||!tool||output.some((entry)=>entry.source_url===safeUrl))continue;output.push(Object.freeze({tool,source_identifier:identifier,source_title:title,source_url:safeUrl,verified:true}));}return Object.freeze(output);
  }
  function append(role,text,sources=[],createdAt=null){const created_at=Number.isFinite(Date.parse(String(createdAt||"")))?new Date(Date.parse(createdAt)).toISOString():new Date().toISOString();messages.push(Object.freeze({role,text:String(text||""),sources:normalizeVerifiedSources(sources),created_at}));render();}
  function render(){
    const root=el("amiChatMessages");if(!root)return;root.replaceChildren();
    for(const message of messages){
      const item=document.createElement("article");item.className=`companion-chat-message is-${message.role}`;
      const label=document.createElement("small");label.className="companion-chat-message-role";label.textContent=message.role==="user"?"Kamu":"Dokter Ami";
      const body=document.createElement("div");body.className="companion-chat-message-body";body.textContent=message.text;
      item.append(label,body);
      if(message.role==="assistant"&&message.sources.length){
        const sourceList=document.createElement("nav");sourceList.className="companion-chat-verified-sources";sourceList.setAttribute("aria-label","Sumber medis resmi terverifikasi");
        for(const source of message.sources){const link=document.createElement("a");link.className="companion-chat-verified-source-link";link.href=source.source_url;link.target="_blank";link.rel="noopener noreferrer";link.textContent=`Sumber resmi: ${source.source_title}`;sourceList.append(link);}
        item.append(sourceList);
      }
      root.append(item);
    }
    root.scrollTop=root.scrollHeight;
  }
  function setBusy(active){
    busy=Boolean(active);const allowed=Boolean(consent()?.getState?.()?.allowed);
    if(el("amiChatInput"))el("amiChatInput").disabled=busy||!allowed;
    if(el("amiChatSendButton"))el("amiChatSendButton").disabled=busy||!allowed;
  }
  function syncConsent(){
    const allowed=Boolean(consent()?.getState?.()?.allowed),card=el("amiChatConsentCard");if(card)card.hidden=allowed;
    setBusy(busy);if(!allowed)setStatus("Persetujuan layanan AI eksternal diperlukan sebelum data wellness dikirim.","warning");
  }
  function recordValues(records={}){
    const safe={};for(const key of ["systolic_bp","diastolic_bp","total_cholesterol","ldl","hdl","triglycerides","examination_date"]){if(records[key]!==null&&records[key]!==undefined&&records[key]!=="")safe[key]=records[key];}return Object.freeze(safe);
  }
  const SOURCE_FOLLOWUP_RE=/\b(dari\s+buku\s+mana|buku\s+apa|sumber\s+mana|rujukan\s+mana|referensi\s+mana|pustaka\s+mana|dasarnya\s+dari\s+mana|jawaban\s+tadi\s+dari\s+mana)\b/i;
  const SOURCE_CATALOG_RE=/\b(?:daftar|list|semua|apa\s+saja)\s+(?:daftar\s+)?(?:pustaka|referensi|rujukan|sumber)|\b(?:pustaka|referensi|rujukan|sumber)\s+(?:apa\s+saja|yang\s+dipakai|yang\s+digunakan|dokter\s+ami\s+pakai|ami\s+pakai|ami\s+gunakan)\b/i;
  const AMI_TRANSPARENT_SOURCE_LABELS=Object.freeze({
    AMI_REF_LECTURE_001:"Bahan ajar Prof. DR. Dr. Hj. Yanwirasti, PA — Bagian Anatomi, Fakultas Kedokteran Universitas Andalas Padang — Terminologi Anatomi",
    AMI_REF_LECTURE_002:"Bahan ajar dr. Diana Agustini P., M.Biomed — Departemen Anatomi FK UPN Veteran Jakarta — Anatomi Kardiovaskular",
    AMI_REF_LECTURE_003:"Bahan ajar Dr. Tuty Rizkianti, Sp.PK — Laboratorium Patologi Klinik FK UPN — Cardiac Marker",
    AMI_REF_LECTURE_004:"Bahan ajar Mayor Kes Dr. Wardaya, M.Biomed — LAKESPRA dr. Saryanto — Jantung sebagai Pompa dan Sirkulasi Fetal",
    AMI_REF_LECTURE_005:"Bahan ajar Mayor Kes Dr. Wardaya, M.Biomed — LAKESPRA dr. Saryanto — Faal Vaskular, Arteri, dan Aliran Darah",
    AMI_REF_LECTURE_006:"Bahan ajar Afifa Radhina, S.Si., M.Biomed — Departemen Fisiologi FK UPN Veteran Jakarta — Vena, Kapiler, dan Sistem Limfatik",
    AMI_REF_LECTURE_007:"Bahan ajar Dr. dr. Edwina R. Monayo, M.Biomed — Pengantar Obat Kardiovaskular",
    AMI_REF_LECTURE_008:"Bahan ajar Sakta Suryaguna, MD, CCK, FACC, FIHA — Basic Electrocardiography",
    AMI_REF_LECTURE_009:"Bahan ajar dr. I Made Sakta Suryaguna, Sp.JP, AIFO-K, FIHA — Elektrofisiologi Jantung"
  });
  const AMI_MEDLINEPLUS_PUBLIC_LABEL="MedlinePlus.gov — U.S. National Library of Medicine";
  const AMI_NCBI_PUBLIC_LABEL="PubMed — U.S. National Library of Medicine (NCBI)";
  const STRONG_FOLLOWUP_RE=/\b(yang\s+tadi|tadi|tersebut|hal\s+itu|yang\s+itu|dia|itu)\b/i;
  const MEDICAL_KNOWLEDGE_RE=/\b(kesehatan|medis|kedokteran|pubmed|pmid|jurnal|artikel|literatur|ncbi|rxnorm|rxnav|rxcui|openfda|faers|openmedcalc|dengue|antibody-dependent\s+enhancement|anatomi|fisiologi|patofisiologi|farmakologi|farmakokinetik|farmakodinamik|penyakit|sakit|gejala|tanda\s+klinis|diagnosis|diagnostik|diagnosis\s+banding|pemeriksaan|laboratorium|radiologi|imaging|terapi|tatalaksana|penatalaksanaan|pengobatan|obat|dosis|vaksin|imunisasi|infeksi|bakteri|virus|jamur|parasit|inflamasi|imunitas|imunologi|jantung|kardi|aritmia|ekg|ecg|tekanan\s+darah|hipertensi|hipotensi|paru|respirasi|napas|sesak|ginjal|renal|hati|hepar|gastro|lambung|usus|darah|hemat|anemia|leukosit|trombosit|demam|nyeri|batuk|mual|muntah|diare|konstipasi|pusing|kejang|pingsan|stroke|diabetes|glukosa|kolesterol|ldl|hdl|trigliserida|gizi|nutrisi|diet|kalori|protein|karbohidrat|lemak|serat|bmi|imt|bmr|tdee|etiologi|epidemiologi|prognosis|patogenesis|mekanisme|sindrom|syndrome|kanker|tumor|neoplas|forensik|medikolegal|etik\s+kedokteran|hukum\s+kesehatan)\b|\b\w+(?:itis|osis|emia|oma|pathy|patia)\b/i;
  const FOLLOWUP_STOPWORDS=new Set(["yang","dan","di","ke","dari","untuk","pada","apa","itu","ini","saya","aku","kamu","ami","dokter","bagaimana","gimana","kenapa","mengapa","apakah","berapa","dengan","atau","jadi","bisa","boleh","tentang","tolong","jelaskan","jelasin","dong","ya","kalau","kalo","terus","lalu","tadi","tersebut","dia","hal","yang","mana","buku","sumber","rujukan","referensi","pustaka"]);
  function followUpContentTokens(value=""){
    return String(value||"").toLocaleLowerCase("id-ID").normalize("NFKD").replace(/[\u0300-\u036f]/g,"").replace(/[^a-z0-9\s-]/g," ").split(/\s+/).filter((token)=>token.length>=3&&!FOLLOWUP_STOPWORDS.has(token));
  }
  function priorUserMessage(){return messages.slice(0,-1).reverse().find((item)=>item?.role==="user"&&String(item?.text||"").trim())||null;}
  function knowledgeIntentForQuery(query=""){
    const clean=String(query||"").trim();
    if(!clean)return "medical";
    if(parseLearningCommand(clean))return "medical";
    if(SOURCE_CATALOG_RE.test(clean))return "source_catalog";
    if(SOURCE_FOLLOWUP_RE.test(clean))return "source_followup";
    if(PERSONAL_WELLNESS_RE.test(clean)||PERSONAL_RECORD_RE.test(clean)||MEDICAL_KNOWLEDGE_RE.test(clean))return "medical";
    if(lastKnowledgeContext&&String(lastKnowledgeContext?.query_kind||"")==="medical_or_wellness"&&STRONG_FOLLOWUP_RE.test(clean)&&followUpContentTokens(clean).length<2)return "medical_followup";
    return "casual";
  }
  function emptyKnowledgeContext(kind="casual"){
    return Object.freeze({version:"clinic-kb-runtime-006-citation-intent-clean-ux-r2",source_bound:true,query_kind:kind==="casual"?"casual":"medical_or_wellness",retrieval_status:"not_required",local_result_relevant:false,source_constraint:Object.freeze({mode:"none",source_ids:Object.freeze([]),guard_version:"ami-citation-intent-001a-r2"}),evidence:Object.freeze([])});
  }
  function retrievalQueryForFollowUp(query=""){
    const clean=String(query||"").trim();
    if(!clean)return clean;
    const command=parseLearningCommand(clean);if(command)return command.content||clean;
    const prior=priorUserMessage();if(!prior)return clean;
    if(SOURCE_FOLLOWUP_RE.test(clean))return `${String(prior.text).trim()}\nPertanyaan sumber lanjutan: ${clean}`;
    if(!STRONG_FOLLOWUP_RE.test(clean)||clean.split(/\s+/).length>18)return clean;
    // Jangan membawa topik lama hanya karena kata umum seperti "itu" muncul pada pertanyaan baru yang sudah punya topik sendiri.
    if(followUpContentTokens(clean).length>=2)return clean;
    return `${String(prior.text).trim()}\nPertanyaan lanjutan: ${clean}`;
  }
  const PERSONAL_WELLNESS_RE=/\b(bmi|imt|bmr|tdee|berat\s+badan|tinggi\s+badan|gizi|nutrisi|diet|kalori|kebutuhan\s+(?:energi|kalori|protein|gizi|air)|protein|lemak|karbo(?:hidrat)?|serat|air|gula\s+bebas|akg|menu|aktivitas\s+fisik)\b/i;
  const PERSONAL_RECORD_RE=/\b(tekanan\s+darah|tensi|kolesterol|ldl|hdl|trigliserida|lipid)\b/i;
  const PERSONAL_SIGNAL_RE=/\b(saya|aku|ku|punya\s+saya|milik\s+saya|data\s+kesehatan\s+saya|hasil\s+(?:ami|wellness)\s+saya|kebutuhan\s+saya)\b/i;
  function contextScopeForQuery(query=""){
    const q=String(query||"");
    const command=parseLearningCommand(q);
    if(command?.id==="gizi"||command?.id==="diet")return "wellness";
    if(command?.id==="fm"||command?.id==="cnd")return "education";
    const wellness=PERSONAL_WELLNESS_RE.test(q),records=PERSONAL_RECORD_RE.test(q);
    const impliedPersonal=/\b(berapa|hitung(?:kan)?|cek)\b/i.test(q)&&(wellness||records);
    const personal=PERSONAL_SIGNAL_RE.test(q)||impliedPersonal;
    if(records&&personal)return "records";
    if(wellness&&personal)return "wellness";
    return "education";
  }
  async function buildContextSnapshot(query=""){
    const expectedOwner=ownerId(),command=parseLearningCommand(query),scope=window.ArborDocumentReader?.getDiscussionContext?.()?"education":contextScopeForQuery(query),retrievalQuery=retrievalQueryForFollowUp(query),knowledgeIntent=knowledgeIntentForQuery(query);
    let profile=null;
    const sourceCatalog=Object.freeze([]);
    const needsProfile=knowledgeIntent!=="casual"&&scope!=="education";
    if(expectedOwner&&needsProfile){try{profile=await profileOwner()?.load?.();}catch(_){profile=null;}}
    if(expectedOwner&&ownerId()!==expectedOwner)throw Object.assign(new Error("Akun berubah saat konteks wellness disiapkan."),{code:"ACCOUNT_CHANGED"});
    // AMI-LIB-RUNTIME-001C: full source registry stays local. Medical turns send only scoped evidence/constraint metadata.
    // Source-catalog requests are answered deterministically in-browser and never need the 398-entry registry in /api/companion-chat.
    let knowledgeContext=null;
    const sourceFollowup=knowledgeIntent==="source_followup";
    const sourceCatalogRequest=knowledgeIntent==="source_catalog";
    const profileForSearch=scope==="education"?null:profile;
    if(knowledgeIntent==="casual")knowledgeContext=emptyKnowledgeContext("casual");
    else if(sourceCatalogRequest)knowledgeContext=emptyKnowledgeContext("medical");
    else if(sourceFollowup&&lastKnowledgeContext)knowledgeContext=lastKnowledgeContext;
    else{
      try{knowledgeContext=await knowledge()?.search?.(retrievalQuery,{profile:profileForSearch,maxEvidence:command?8:6,commandMode:command?.id||null});}catch(_){knowledgeContext=Object.freeze({version:"clinic-kb-runtime-006-citation-intent-clean-ux-r2",source_bound:true,query_kind:"medical_or_wellness",retrieval_status:"no_match",local_result_relevant:false,source_constraint:Object.freeze({mode:"none",source_ids:Object.freeze([]),guard_version:"ami-citation-intent-001a-r2"}),evidence:Object.freeze([])});}
      lastKnowledgeContext=knowledgeContext;
    }
    if(!profile)return Object.freeze({mode:"ami_wellness",read_only:true,local_wellness_profile:"NOT_AVAILABLE",context_scope:scope,source_catalog:sourceCatalog,knowledge_context:knowledgeContext});
    if(scope==="education")return Object.freeze({mode:"ami_wellness",read_only:true,local_wellness_profile:"SCOPED_OUT",context_scope:scope,source_catalog:sourceCatalog,knowledge_context:knowledgeContext});
    const result=engine().calculate(profile),unavailable="UNAVAILABLE_VERIFIED_RULESET";
    return Object.freeze({
      mode:"ami_wellness",read_only:true,local_wellness_profile:"AVAILABLE",context_scope:scope,source_catalog:sourceCatalog,
      profile:Object.freeze({age:profile.age,sex:profile.sex,weight_kg:profile.weight_kg,height_cm:profile.height_cm,activity_level:profile.activity_level}),
      canonical:Object.freeze({bmi:result.bmi,bmi_category:result.bmi_category,bmi_category_label:result.bmi_category_label,bmi_classification_status:result.bmi_classification?.status||"",bmi_reference:Object.freeze({source_id:engine().bmiReference?.source_id||"KEMENKES_IMT_ASIA_PASIFIK",reference_id:result.bmi_classification?.reference_id||"ASIA_PACIFIC_ADULT_BMI_CLASSIFICATION"}),bmr_kcal:result.bmr_kcal,tdee_kcal:result.tdee_kcal,carbohydrate_g_min:result.carbohydrate_g_min,carbohydrate_g_max:result.carbohydrate_g_max,carbohydrate_percent_min:result.carbohydrate_percent_min,carbohydrate_percent_max:result.carbohydrate_percent_max,protein_g_min:result.protein_g_min,protein_g_max:result.protein_g_max,protein_percent_min:result.protein_percent_min,protein_percent_max:result.protein_percent_max,fat_g_min:result.fat_g_min,fat_g_max:result.fat_g_max,fat_percent_min:result.fat_percent_min,fat_percent_max:result.fat_percent_max,macro_reference:result.macro_reference?Object.freeze({source_id:result.macro_reference.source_id,reference_id:result.macro_reference.id}):null,free_sugar_max_g:result.free_sugar_max_g,fibre_g:result.fibre_g??unavailable,water_ml:result.water_ml??unavailable,akg_reference:result.nutrition_reference||null}),
      optional_records:scope==="records"?recordValues(profile.records):Object.freeze({}),
      knowledge_context:knowledgeContext
    });
  }
  function historyFromMessages(items=messages){
    return (Array.isArray(items)?items:[]).filter((item)=>item?.role==="user"||item?.role==="assistant").map((item)=>item.role==="user"?Object.freeze({type:"user_input",content:Object.freeze([Object.freeze({type:"text",text:String(item.text||"")})])}):Object.freeze({type:"model_output",content:Object.freeze([Object.freeze({type:"text",text:String(item.text||"")})])}));
  }
  async function vaultRequest(method="GET",body=null){
    const response=await window.ACMS_APP_BRIDGE?.requestAmiChatVault?.("/api/ami-chat-vault",{method,body});
    if(!response)throw Object.assign(new Error("Bridge riwayat Klinik belum tersedia."),{code:"AMI_CHAT_VAULT_BRIDGE_MISSING"});
    const data=await response.json().catch(()=>null);if(!response.ok||!data?.ok){const error=new Error(data?.error?.message||`Riwayat Klinik HTTP ${response.status}`);error.code=String(data?.error?.code||"");error.status=response.status;throw error;}return data;
  }
  async function persistMessage(role,text,sources=[],created_at=null){
    if(!vaultPersistenceAvailable)return null;
    try{return await vaultRequest("POST",{role,text:String(text||""),sources:normalizeVerifiedSources(sources),created_at});}
    catch(error){if(["AMI_CHAT_VAULT_KEY_MISSING","AMI_CHAT_VAULT_BRIDGE_MISSING"].includes(String(error?.code||"")))vaultPersistenceAvailable=false;console.warn("[AMI_CHAT_VAULT] persistence unavailable",String(error?.code||error?.message||error));return null;}
  }
  function resetLocal(statusText="Riwayat Klinik dibersihkan."){history=[];lastKnowledgeContext=null;messages.length=0;append("assistant","Halo, aku Dokter Ami. Kamu bisa tanya soal kesehatan, fisiologi, patofisiologi, penyakit, atau materi kedokteran yang ingin kamu pahami.");setStatus(statusText,"ready");}
  async function loadVault(){
    const currentOwner=ownerId();if(!currentOwner)return false;if(vaultLoadedOwner===currentOwner)return true;if(vaultLoadPromise)return vaultLoadPromise;
    vaultLoadPromise=(async()=>{try{const data=await vaultRequest("GET");messages.length=0;for(const item of Array.isArray(data?.messages)?data.messages:[]){if(item?.role!=="user"&&item?.role!=="assistant")continue;messages.push(Object.freeze({role:item.role,text:String(item.text||""),sources:normalizeVerifiedSources(item.sources),created_at:item.created_at||null}));}const restoredCount=messages.length;if(!restoredCount)messages.push(Object.freeze({role:"assistant",text:"Halo, aku Dokter Ami. Kamu bisa tanya soal kesehatan, fisiologi, patofisiologi, penyakit, atau materi kedokteran yang ingin kamu pahami.",sources:Object.freeze([]),created_at:new Date().toISOString()}));render();history=restoredCount?historyFromMessages(messages):[];vaultLoadedOwner=currentOwner;vaultPersistenceAvailable=true;if(data?.truncated)setStatus(`Riwayat Klinik dimuat sebagian (${Number(data.messages?.length||0)} pesan terbaru).`,"warning");else setStatus("Riwayat Klinik dimuat.","ready");return true;}catch(error){vaultPersistenceAvailable=!["AMI_CHAT_VAULT_KEY_MISSING","AMI_CHAT_VAULT_BRIDGE_MISSING"].includes(String(error?.code||""));if(!messages.length)resetLocal("Dokter Ami siap • riwayat persisten belum tersedia.");else setStatus("Dokter Ami siap • riwayat persisten belum tersedia.","warning");return false;}finally{vaultLoadPromise=null;}})();return vaultLoadPromise;
  }
  async function clearVault(){
    if(busy)return false;if(!window.confirm("Hapus seluruh riwayat Klinik Dokter Ami pada akun ini? Tindakan ini hanya menghapus riwayat Klinik dan tidak menghapus data ACMS lain."))return false;setBusy(true);setStatus("Membersihkan riwayat Klinik…");try{const data=await vaultRequest("DELETE");resetLocal("Riwayat Klinik berhasil dibersihkan.");vaultLoadedOwner=ownerId();vaultPersistenceAvailable=true;return Boolean(data?.ok);}catch(error){setStatus(error?.message||"Riwayat Klinik belum dapat dibersihkan.","error");return false;}finally{setBusy(false);}
  }
  function selectToolPrompt(value=""){const input=el("amiChatInput"),prompt=String(value||"");if(!input||!prompt)return false;input.value=prompt;const drawer=el("amiCommandDrawer");if(drawer)drawer.open=false;input.focus?.();try{input.setSelectionRange?.(input.value.length,input.value.length);}catch(_){}return true;}
  function isFinanceQuestion(text){return /\b(saldo|treasury|cash\s*flow|transaksi|pengeluaran|pemasukan|utang|piutang|rekening\s+(?:bca|bank)|transfer\s+uang)\b/i.test(String(text||""));}
  function citationMode(){return String(window.ACMSAccountFeaturePolicy?.getState?.()?.policy?.clinic_citation_mode||"generic");}
  function amiHybridSourceVisible(item){const type=String(item?.source_type||"");const sourceId=String(item?.source_id||"");return type==="textbook"||type==="atlas"||sourceId==="CDC_YELLOW_BOOK_2018";}
  function stripCatalogLocator(label){return String(label||"").replace(/(?:,?\s*(?:hlm\.?|halaman|page|pdf\s*p\.?|pdf\s*hlm\.?)\s*[:#]?\s*\d+(?:\s*[-–]\s*\d+)?)+\s*$/i,"").trim();}
  function amiCatalogLabel(item,mode,{includeLocators=false}={}){
    const style=String(item?.public_citation_style||""),sourceId=String(item?.source_id||"");let label="";
    if(style==="generic_ami_reference"||String(item?.source_type||"")==="lecture"){if(mode!=="transparent")return "";label=AMI_TRANSPARENT_SOURCE_LABELS[sourceId]||String(item?.public_citation||item?.title||sourceId).trim()||`Rujukan Ami (${sourceId})`;}else label=String(item?.public_citation||item?.title||sourceId).trim();
    return includeLocators?label:stripCatalogLocator(label);
  }
  async function buildLocalSourceCatalogResponse(query=""){
    let catalog=Object.freeze([]);try{catalog=await knowledge()?.listSources?.()||Object.freeze([]);}catch(_){catalog=Object.freeze([]);}
    const mode=["generic","transparent","hybrid","off"].includes(citationMode())?citationMode():"generic";
    if(mode==="off")return "Mode sitasi Dokter Ami sedang Nonaktif, jadi daftar pustaka tidak ditampilkan. Ubah ke Hybrid atau Transparan di Pengaturan bila ingin melihat sumber.";
    if(mode==="generic")return `Mode sitasi Generic sedang aktif. Dokter Ami memiliki ${catalog.length} rujukan lokal terdaftar dan dapat memakai sumber enrichment eksternal yang diizinkan, tetapi identitas pustaka disembunyikan pada mode ini. Gunakan Hybrid untuk melihat buku atau Transparan untuk melihat seluruh buku, bahan kuliah/PPT, dan sumber eksternal yang tersedia.`;
    const visible=mode==="transparent"?catalog:catalog.filter((item)=>amiHybridSourceVisible(item));
    const includeLocators=/\b(?:halaman|hlm\.?|page|pdf\s*p\.?)\b/i.test(String(query||""));
    const labels=[];for(const item of visible){const label=amiCatalogLabel(item,mode,{includeLocators});if(label&&!labels.includes(label))labels.push(label);}
    if(mode==="transparent"&&!labels.includes(AMI_MEDLINEPLUS_PUBLIC_LABEL))labels.push(`${AMI_MEDLINEPLUS_PUBLIC_LABEL} — sumber enrichment eksternal otoritatif`);
    if(mode==="transparent"&&!labels.includes(AMI_NCBI_PUBLIC_LABEL))labels.push(`${AMI_NCBI_PUBLIC_LABEL} — pencarian literatur ilmiah sesuai permintaan`);
    if(!labels.length)return mode==="hybrid"?"Mode Hybrid aktif, tetapi belum ada buku yang dapat ditampilkan dari registry Dokter Ami saat ini.":"Belum ada pustaka yang dapat ditampilkan dari registry Dokter Ami saat ini.";
    const heading=mode==="transparent"?"Pustaka dan sumber Dokter Ami yang tersedia saat ini — mode Transparan:":"Buku Dokter Ami yang terdaftar saat ini — mode Hybrid:";
    return `${heading}\n${labels.map((label,index)=>`${index+1}. ${label}`).join("\n")}`;
  }
  function scopedHistoryForRequest(items=[]){
    const input=Array.isArray(items)?items:[],kept=[];let chars=0;
    for(let i=input.length-1;i>=0&&kept.length<AMI_REQUEST_HISTORY_STEP_LIMIT;i-=1){
      const item=input[i];let serialized="";try{serialized=JSON.stringify(item)||"";}catch(_){continue;}
      const size=serialized.length;if(size>AMI_REQUEST_HISTORY_CHAR_BUDGET)continue;
      if(chars+size>AMI_REQUEST_HISTORY_CHAR_BUDGET)break;chars+=size;kept.push(item);
    }
    return kept.reverse();
  }
  function isProviderAvailabilityError(error){return ["PROVIDER_RATE_LIMIT","PROVIDER_ERROR","PROVIDER_UNAVAILABLE","PROVIDER_TIMEOUT","PROVIDER_NETWORK","LOCAL_FALLBACK_REQUIRED"].includes(String(error?.code||""))||Number(error?.status)===429||Number(error?.status)===502||Number(error?.status)===503;}
  function isCasualGreeting(text){return /^\s*(?:halo|hai|hi|hello|pagi|siang|sore|malam|ass?alamu['’]?alaikum|dok(?:ter)?\s+ami|ami)\b[\s!.?]*$/i.test(String(text||""));}
  function lowerFirst(text){const value=String(text||"").trim();return value?value.charAt(0).toLocaleLowerCase("id-ID")+value.slice(1):"";}
  function naturalizeEvidenceClaim(value){
    return String(value||"").trim()
      .replace(/^Bahan ajar\s+(?:menekankan bahwa|menjelaskan bahwa|menyebutkan bahwa|mencantumkan bahwa)\s+/i,"")
      .replace(/^Bahan ajar\s+mencantumkan\s+/i,"Di antara yang dibahas, ")
      .replace(/^Menurut bahan ajar,?\s*/i,"")
      .replace(/\s+/g," ")
      .trim();
  }
  function uniqueEvidenceClaims(evidence=[]){
    const seen=new Set(),claims=[];
    for(const item of evidence){
      const claim=naturalizeEvidenceClaim(item?.claim);if(!claim)continue;
      const key=claim.toLocaleLowerCase("id-ID");if(seen.has(key))continue;
      seen.add(key);claims.push(claim);if(claims.length>=3)break;
    }
    return claims;
  }
  function localCitationLead(evidence=[]){
    const mode=citationMode();if(mode==="off")return "";
    const hasLecture=evidence.some((item)=>item?.public_citation_style==="generic_ami_reference");
    const hybridVisible=(item)=>["textbook","atlas"].includes(String(item?.source_type||""))||String(item?.source_id||"")==="CDC_YELLOW_BOOK_2018";
    const explicit=[...new Set(evidence.filter((item)=>item?.public_citation_style==="explicit"&&(mode!=="hybrid"||hybridVisible(item))).map((item)=>String(item?.public_citation||"").trim()).filter(Boolean))];
    if(mode==="transparent"&&explicit.length&&hasLecture)return `Berdasarkan ${explicit.slice(0,2).join(" dan ")} serta bahan kuliah/PPT Ami`;
    if(mode==="transparent"&&explicit.length)return `Berdasarkan ${explicit.slice(0,2).join(" dan ")}`;
    if(mode==="transparent"&&hasLecture)return "Berdasarkan bahan kuliah/PPT Ami";
    if(mode==="hybrid"&&explicit.length)return `Berdasarkan ${explicit.slice(0,2).join(" dan ")}`;
    if(mode==="generic"&&evidence.length)return "Berdasarkan Rujukan Ami";
    return "";
  }
  function buildLocalKnowledgeFallback(query,memoryContext,error){
    const knowledgeContext=memoryContext?.knowledge_context||null;
    const evidence=Array.isArray(knowledgeContext?.evidence)?knowledgeContext.evidence:[];
    if(isCasualGreeting(query))return Object.freeze({text:"Halo! Aku di sini 😊 Mau bahas kesehatan atau materi kedokteran apa?",kind:"casual"});
    if(!evidence.length)return null;
    const claims=uniqueEvidenceClaims(evidence);if(!claims.length)return null;
    let body=claims.join(" ");
    const lead=localCitationLead(evidence);if(lead)body=`${lead}, ${lowerFirst(body)}`;
    const limited=String(error?.code||"")==="PROVIDER_RATE_LIMIT";
    return Object.freeze({text:body,kind:"knowledge",status:limited?"Gemini sedang dibatasi · Ami memakai Rujukan Ami lokal.":"Gemini sementara tidak tersedia · Ami memakai Rujukan Ami lokal."});
  }
  async function sendMessage(text){
    const clean=String(text||"").trim(),attachment=window.ACMSCompanionEphemeralMedia?.getAttachmentTurn?.("ami")||null;if((!clean&&!attachment)||busy)return false;
    const visibleText=clean||(attachment?.label||"📄 Lampiran"),modelText=clean||"Baca dan pahami lampiran yang baru saya kirim. Jika belum ada pertanyaan spesifik, konfirmasi secara natural bahwa dokumen/foto sudah terbaca dan tawarkan untuk membahas isinya.";
    const learningCommand=clean?parseLearningCommand(clean):null;
    if(learningCommand&&!learningCommand.content){setStatus(`Tambahkan topik atau kasus setelah ${learningCommand.prefix}:`,`warning`);const input=el("amiChatInput");if(input){input.value=`${learningCommand.prefix}: `;input.focus?.();}return false;}
    if(window.ACMSAccountFeaturePolicy?.allows?.("dokter_ami")===false){setStatus(window.ACMSAccountFeaturePolicy?.notifyBlocked?.("dokter_ami")||"Dokter Ami sedang tidak tersedia.","warning");return false;}
    if(window.ACMSAccountFeaturePolicy?.allows?.("clinic")===false){setStatus(window.ACMSAccountFeaturePolicy?.notifyBlocked?.("clinic")||"Chat Klinik sedang tidak tersedia.","warning");return false;}
    if(!consent()?.getState?.()?.allowed){syncConsent();return false;}
    const epoch=sessionEpoch,expectedOwner=ownerId();append("user",visibleText);void persistMessage("user",visibleText,[],messages.at(-1)?.created_at);setBusy(true);setStatus("Dokter Ami sedang memahami…");
    try{
      const appearanceResult=clean?window.ACMSCompanionAppearance?.handleChatCommand?.(clean,{persona:"ami"}):null;
      if(appearanceResult?.handled){append("assistant",appearanceResult.reply);await persistMessage("assistant",appearanceResult.reply,[],messages.at(-1)?.created_at);history=historyFromMessages(messages);setStatus("Dokter Ami siap • Tampilan Companion","ready");return true;}
      if(clean&&isFinanceQuestion(clean)){const reply="Untuk data keuangan, gunakan Fifi/Fafa.";append("assistant",reply);await persistMessage("assistant",reply,[],messages.at(-1)?.created_at);history=historyFromMessages(messages);setStatus("Dokter Ami siap.","ready");return true;}
      if(clean&&isCasualGreeting(clean)){const reply="Halo! Aku di sini 😊 Mau bahas kesehatan atau materi kedokteran apa?";append("assistant",reply);await persistMessage("assistant",reply,[],messages.at(-1)?.created_at);history=historyFromMessages(messages);setStatus("Dokter Ami siap.","ready");return true;}
      if(clean&&knowledgeIntentForQuery(clean)==="source_catalog"){const bibliography=await buildLocalSourceCatalogResponse(clean);append("assistant",bibliography);await persistMessage("assistant",bibliography,[],messages.at(-1)?.created_at);history=historyFromMessages(messages);setStatus("Dokter Ami siap • Registry pustaka lokal.","ready");return true;}
      let memoryContext=await buildContextSnapshot(modelText);
      const pendingMedia=window.ACMSCompanionEphemeralMedia?.peekAmiContext?.()||null;
      if(pendingMedia)memoryContext=Object.freeze({...memoryContext,ephemeral_media_context:pendingMedia});
      if(epoch!==sessionEpoch||ownerId()!==expectedOwner)throw Object.assign(new Error("Sesi akun berubah."),{code:"ACCOUNT_CHANGED"});
      const requestHistory=scopedHistoryForRequest(history);
      const response=await provider()?.sendTurn?.({persona_id:"ami",message:modelText,history:requestHistory,intent_hint:"general",memory_context:memoryContext});
      if(epoch!==sessionEpoch||ownerId()!==expectedOwner)return false;
      if(!response||response.function_calls?.length)throw Object.assign(new Error("Dokter Ami menerima respons yang tidak sesuai mode tanpa-tool."),{code:"INVALID_PROVIDER_RESPONSE"});
      history=Array.isArray(response.history)?response.history:history;
      if(response.ami_knowledge_context&&typeof response.ami_knowledge_context==="object")lastKnowledgeContext=response.ami_knowledge_context;
      const runtime=response.provider_runtime||null,labels={gemini:"Gemini",mistral:"Mistral",cloudflare_workers_ai:"Workers AI"};
      const providerLabel=labels[String(runtime?.final_provider||"")]||"Provider";
      const reply=String(response.output_text||"").trim()||"Dokter Ami belum menerima jawaban dari provider.",verifiedSources=normalizeVerifiedSources(response.ami_verified_source_links);append("assistant",reply,verifiedSources);await persistMessage("assistant",reply,verifiedSources,messages.at(-1)?.created_at);history=historyFromMessages(messages);setStatus(`Dokter Ami siap • ${providerLabel}${runtime?.fallback_used?" (fallback)":""}.`,"ready");return true;
    }catch(error){
      if(epoch===sessionEpoch){
        const code=String(error?.code||"");
        const message=code==="ACCOUNT_CHANGED"?"Sesi akun berubah. Pesan tidak dilanjutkan.":code==="REQUEST_TOO_LARGE"?"Konteks percakapan terlalu besar sebelum mencapai provider. Dokter Ami belum mengirim permintaan ini ke provider.":isProviderAvailabilityError(error)?"Dokter Ami sedang tidak tersedia karena seluruh provider yang diizinkan belum dapat menyelesaikan permintaan.":"Dokter Ami belum dapat memproses permintaan ini.";
        append("assistant",message);setStatus(error?.message||"Permintaan Dokter Ami belum dapat diproses.","error");
      }
      return false;
    }finally{if(epoch===sessionEpoch)setBusy(false);}
  }
  function selectLearningCommand(commandId=""){
    const prefix=commandPrefix(commandId);if(!prefix)return false;
    const input=el("amiChatInput");if(!input)return false;
    input.value=`${prefix}: `;
    const drawer=el("amiCommandDrawer");if(drawer)drawer.open=false;
    setStatus(`${prefix} siap. Lengkapi topik atau kasus, lalu kirim.`,"ready");
    input.focus?.();
    try{input.setSelectionRange?.(input.value.length,input.value.length);}catch(_){}
    return true;
  }
  function reset(){return clearVault();}
  function amiSurface(){return el("companionAppAmi");}
  function resetSurfaceScroll(){
    const surface=amiSurface();if(!surface)return;
    try{surface.scrollTo?.({top:0,left:0,behavior:"auto"});}catch(_){surface.scrollTop=0;surface.scrollLeft=0;}
  }
  function isCoarsePointer(){try{return Boolean(window.matchMedia?.("(pointer: coarse)")?.matches);}catch(_){return false;}}
  function focusChatInput(){
    if(isCoarsePointer()||window.innerWidth<=760)return;
    const input=el("amiChatInput");
    input?.focus?.();
    input?.scrollIntoView?.({block:"nearest"});
  }
  function open(){
    init();
    if(window.ACMSAccountFeaturePolicy?.allows?.("clinic")===false){setStatus(window.ACMSAccountFeaturePolicy?.notifyBlocked?.("clinic")||"Chat Klinik sedang tidak tersedia.","warning");return;}
    el("amiLocalShell")?.setAttribute("hidden","");
    el("amiAdminChatShell")?.setAttribute("hidden","");
    el("amiChatShell")?.removeAttribute("hidden");
    resetSurfaceScroll();
    if(!messages.length)resetLocal("Dokter Ami siap.");
    void loadVault();
    syncConsent();
    focusChatInput();
  }
  function close(){
    el("amiChatShell")?.setAttribute("hidden","");
    el("amiLocalShell")?.removeAttribute("hidden");
    resetSurfaceScroll();
    window.ACMSCompanionAmiUI?.onOpen?.();
    window.requestAnimationFrame?.(()=>{resetSurfaceScroll();el("amiChatDoctorButton")?.focus?.({preventScroll:true});});
  }
  function init(){
    if(initialized||!el("amiChatShell"))return;initialized=true;
    el("amiChatForm")?.addEventListener("submit",(event)=>{event.preventDefault();const input=el("amiChatInput"),value=input?.value||"";if(input)input.value="";void sendMessage(value);});
    el("amiChatInput")?.addEventListener("keydown",(event)=>{if(event.key!=="Enter"||event.shiftKey||event.isComposing)return;event.preventDefault();el("amiChatForm")?.requestSubmit?.();});
    const backButton=el("amiChatBackButton");
    if(backButton){
      backButton.dataset.companionNoDrag="true";
      backButton.addEventListener("pointerdown",(event)=>event.stopPropagation());
      backButton.addEventListener("click",(event)=>{event.preventDefault();event.stopPropagation();close();});
      backButton.addEventListener("touchend",(event)=>{event.preventDefault();event.stopPropagation();close();},{passive:false});
    }
    el("amiChatClearButton")?.addEventListener("click",reset);
    document.querySelectorAll?.("[data-ami-command]")?.forEach?.((button)=>{button.addEventListener("click",(event)=>{event.preventDefault();selectLearningCommand(button.getAttribute("data-ami-command")||"");});});
    document.querySelectorAll?.("[data-ami-tool-prompt]")?.forEach?.((button)=>{button.addEventListener("click",(event)=>{event.preventDefault();selectToolPrompt(button.getAttribute("data-ami-tool-prompt")||"");});});
    el("amiChatConsentAllow")?.addEventListener("click",()=>{try{consent()?.grant?.();syncConsent();setStatus("Persetujuan layanan AI eksternal aktif untuk percakapan Dokter Ami.","ready");}catch(_){setStatus("Persetujuan layanan AI eksternal gagal disimpan.","error");}});
    el("amiChatConsentDecline")?.addEventListener("click",()=>{consent()?.revoke?.();syncConsent();});
    window.addEventListener("acms:companion-consent-change",syncConsent);
    window.addEventListener("acms:request-companion-consent",(event)=>{if(String(event?.detail?.persona||"")!=="ami")return;syncConsent();const card=el("amiChatConsentCard");card?.removeAttribute?.("hidden");card?.scrollIntoView?.({block:"nearest",behavior:"smooth"});});
    window.addEventListener("acms:session-change",()=>{sessionEpoch+=1;history=[];lastKnowledgeContext=null;messages.length=0;vaultLoadedOwner="";vaultLoadPromise=null;vaultPersistenceAvailable=true;setBusy(false);close();});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.ACMSCompanionAmiChat=Object.freeze({readMessages:async()=>{if(!await loadVault())throw Error("Riwayat konsultasi belum tersedia.");return structuredClone(messages);},version:VERSION,open,close,reset,sendMessage,buildContextSnapshot,parseLearningCommand,selectLearningCommand,getState:()=>Object.freeze({busy,message_count:messages.length,history_count:history.length,session_scoped:false,persistent_vault:true,vault_persistence_available:vaultPersistenceAvailable,learning_commands:Object.freeze(Object.keys(AMI_COMMANDS)),request_history_char_budget:AMI_REQUEST_HISTORY_CHAR_BUDGET,request_history_step_limit:AMI_REQUEST_HISTORY_STEP_LIMIT,source_catalog_transport:"local_only"}),normalizeVerifiedSources});
})();
