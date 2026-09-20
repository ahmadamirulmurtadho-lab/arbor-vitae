(() => {
  "use strict";

  const VERSION = "comp-persona-import-013c";
  const EXACTISH_THRESHOLD = 0.90;
  const CONTEXTUAL_THRESHOLD = 0.67;
  const TAUGHT_EXACTISH_THRESHOLD = 0.88;
  const TAUGHT_CONTEXTUAL_THRESHOLD = 0.70;
  const PERSONAL_EXACTISH_THRESHOLD = 0.92;
  const PERSONAL_CONTEXTUAL_THRESHOLD = 0.76;
  const IMPORTED_EXACTISH_THRESHOLD = 0.90;
  const IMPORTED_CONTEXTUAL_THRESHOLD = 0.67;
  const MAX_HISTORICAL_MATCHES = 5;
  const MAX_HISTORICAL_PAIRS_SCANNED = 1200;
  const MAX_HISTORICAL_CONTEXT_CHARS = 5600;
  const EXPLICIT_RECALL_RE=/\b(ingat\s+(?:nggak|ngga|gak|ga|ndak)|masih ingat|(?:aku|saya) pernah (?:bilang|cerita)|tadi (?:aku|saya) bilang|hari ini (?:aku|saya) (?:perintah|minta)(?:\s+kamu)?\s+apa saja|apa saja yang tadi (?:aku|saya) suruh|dulu (?:aku|saya) cerita|kemarin kita bahas|sebelumnya kita bahas|lanjut (?:yang tadi|yang kemarin|pembahasan sebelumnya)|waktu itu|yang pernah (?:aku|saya) ceritakan)\b/i;
  const CONTINUITY_RE=/\b(lanjut|lanjutin|teruskan|sambung|kembali ke|balik ke)\b/i;
  const SUMMARY_RECALL_RE=/\b(hari ini (?:aku|saya) (?:perintah|minta)(?:\s+kamu)?\s+apa saja|apa saja yang tadi (?:aku|saya) suruh|hari ini .*\b(?:perintah|minta)\b.*\bapa saja|(?:ingat\s+(?:nggak|ngga|gak|ga|ndak)\s+)?kemarin kita bahas apa)\b/i;
  const CURRENT_TRUTH_RE=/\b(sekarang|saat ini|terkini|hari ini|current|terbaru)\b/i;
  const DIRECT_RECALL_RE=/\b(apa yang (?:aku|saya) (?:bilang|ceritakan)|aku bilang apa|saya bilang apa|ingat (?:nggak|ngga|gak|ga|ndak)|masih ingat|apa yang kita bahas)\b/i;
  const RECALL_NOISE=new Set("ingat masih nggak ngga gak ga ndak pernah bilang cerita ceritakan dulu kemarin hari ini waktu itu sebelumnya yang lanjut lanjutin pembahasan bahas kita aku saya kamu soal tentang kan fi fifi minggu lalu bulan tadi perintah minta suruh apa saja".split(" "));
  let loading = null;
  const importedPartitionCache=new WeakMap();
  const canonicalViewCache=new WeakMap();

  const CURRENT_STATE_PATTERNS = [
    /\b(saldo|treasury|rekening|akun keuangan|account balance|balance)\b/i,
    /\b(pemasukan|pengeluaran|transaksi|cash\s*flow|arus kas|equity|ekuitas|dividen|utang|piutang|investasi)\b/i,
    /\b(jadwal|agenda|kalender|calendar|reminder|pengingat|podomoro|pomodoro)\b/i,
    /\b(buka|pindah|navigasi)\b.*\b(dashboard|transaksi|saldo|laporan|pengaturan|fifi|fafa|kalender|podomoro)\b/i
  ];
  const BLOCKED_MODES=new Set(["MUTATE","NAVIGATE","SETTINGS","TROUBLESHOOT"]);

  function isCurrentStateIntent(text){ return CURRENT_STATE_PATTERNS.some((re)=>re.test(String(text||""))); }
  function isExplicitRecall(text){return EXPLICIT_RECALL_RE.test(String(text||""));}
  function memoryEligibility(text,plan=null){
    const explicit=isExplicitRecall(text),mode=String(plan?.mode||"CONVERSATIONAL").toUpperCase(),domain=String(plan?.domain||"GENERAL").toUpperCase();
    if(BLOCKED_MODES.has(mode))return Object.freeze({eligible:false,reason:`mode_${mode.toLowerCase()}_priority`,explicit_recall:explicit});
    if(plan?.protectedKnowledge||plan?.productKnowledgeMode)return Object.freeze({eligible:false,reason:"protected_or_product_knowledge",explicit_recall:explicit});
    if(isCurrentStateIntent(text)&&(!explicit||CURRENT_TRUTH_RE.test(String(text||""))))return Object.freeze({eligible:false,reason:"current_state_priority",explicit_recall:explicit});
    if(explicit)return Object.freeze({eligible:true,reason:"explicit_historical_recall",explicit_recall:true});
    if(!plan)return Object.freeze({eligible:true,reason:"general_without_plan",explicit_recall:false});
    if(domain!=="GENERAL")return Object.freeze({eligible:false,reason:`domain_${domain.toLowerCase()}_priority`});
    return Object.freeze({eligible:true,reason:"general_conversation"});
  }

  function norm(text){return String(text||"").normalize("NFKC").toLocaleLowerCase("id-ID").replace(/https?:\/\/\S+/g," ").replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();}
  function coreTokens(text){
    const base=window.ACMSCompanionMemoryIndex?.tokenList?.(text)||norm(text).split(" ");
    return [...new Set(base.filter((token)=>token.length>1&&!RECALL_NOISE.has(token)))].slice(0,28);
  }
  function phraseCore(text){return norm(text).split(" ").filter((token)=>token.length>1&&!RECALL_NOISE.has(token)).join(" ").trim();}
  function overlapScore(queryTokens,pairTokens){
    const q=new Set(queryTokens),p=new Set(pairTokens);if(!q.size||!p.size)return{containment:0,jaccard:0,hits:0};
    let hits=0;for(const token of q)if(p.has(token))hits+=1;
    return{containment:hits/Math.max(1,q.size),jaccard:hits/Math.max(1,q.size+p.size-hits),hits};
  }
  function ageScore(timestamp,nowMs){
    const at=Date.parse(String(timestamp||""));if(!Number.isFinite(at))return 0;
    const days=Math.max(0,(nowMs-at)/86400000);return 1/(1+(days/45));
  }
  function temporalScore(text,timestamp,nowMs){
    const at=Date.parse(String(timestamp||""));if(!Number.isFinite(at))return 0;const days=Math.max(0,(nowMs-at)/86400000),n=norm(text);
    if(/\b(hari ini|today)\b/.test(n))return days<=1.5?1:Math.max(0,1-(days/7));
    if(/\b(kemarin|yesterday)\b/.test(n))return days<=2.5?1:Math.max(0,1-(days/14));
    if(/\bminggu lalu\b/.test(n))return days>=4&&days<=14?1:Math.max(0,1-(Math.abs(days-7)/35));
    if(/\bbulan lalu\b/.test(n))return days>=18&&days<=45?1:Math.max(0,1-(Math.abs(days-30)/90));
    if(/\b(tadi|sebelumnya|waktu itu|dulu)\b/.test(n))return ageScore(timestamp,nowMs);
    return 0;
  }
  function historicalMatch(pair,layer,text,nowMs){
    const userText=String(pair?.prompt_text||""),assistantText=String(pair?.reply_text||""),combined=`${userText} ${assistantText}`,queryTokens=coreTokens(text),pairTokens=coreTokens(combined),overlap=overlapScore(queryTokens,pairTokens),core=phraseCore(text),combinedNorm=norm(combined);
    const phrase=core.length>=4&&combinedNorm.includes(core),exact=core.length>=4&&norm(userText)===core,explicit=isExplicitRecall(text),continuity=CONTINUITY_RE.test(text)||SUMMARY_RECALL_RE.test(text),recent=ageScore(pair?.prompt_at||pair?.reply_at||pair?.taught_at,nowMs),temporal=temporalScore(text,pair?.prompt_at||pair?.reply_at||pair?.taught_at,nowMs);
    let score=(.52*overlap.containment)+(.16*overlap.jaccard)+(phrase?0.18:0)+(exact?0.08:0)+(.06*recent)+(.08*temporal)+(explicit?0.04:0)+(layer==="user_taught"?0.10:0);
    if(continuity&&!queryTokens.length)score=.70*recent+.18*temporal+.08;
    score=Math.min(1,score);
    const reasons=[];if(exact)reasons.push("exact_phrase");else if(phrase)reasons.push("near_phrase");if(overlap.hits)reasons.push(`topic_tokens:${overlap.hits}`);if(temporal)reasons.push("temporal_cue");if(continuity)reasons.push("conversation_continuity");if(layer==="user_taught")reasons.push("user_taught");if(!reasons.length)reasons.push("weak_context");
    return{source:layer,timestamp:String(pair?.prompt_at||pair?.reply_at||pair?.taught_at||""),relevance_score:Number(score.toFixed(4)),match_reason:reasons.join(","),user_text:userText,assistant_text:assistantText,pair_id:String(pair?.id||""),thread_id:String(pair?.thread_id||""),_hits:overlap.hits,_phrase:phrase||exact};
  }
  function rankHistoricalPairs(personal,text,{now_ms=Date.now(),limit=MAX_HISTORICAL_MATCHES}={}){
    const rows=[];for(const [layer,pairs] of [["user_taught",personal?.taught_pairs],["historical_conversation",personal?.conversation_pairs]])for(const pair of (Array.isArray(pairs)?pairs:[]).slice(-MAX_HISTORICAL_PAIRS_SCANNED))rows.push(historicalMatch(pair,layer,text,now_ms));
    const explicit=isExplicitRecall(text),continuity=CONTINUITY_RE.test(text)||SUMMARY_RECALL_RE.test(text),threshold=explicit?(continuity?.18:.28):.44;
    return Object.freeze(rows.filter((item)=>item.relevance_score>=threshold&&(explicit||item._phrase||item._hits>=2)).sort((a,b)=>b.relevance_score-a.relevance_score||Date.parse(b.timestamp||0)-Date.parse(a.timestamp||0)).slice(0,Math.max(1,Math.min(MAX_HISTORICAL_MATCHES,Number(limit)||MAX_HISTORICAL_MATCHES))).map((item)=>Object.freeze({source:item.source,timestamp:item.timestamp,relevance_score:item.relevance_score,match_reason:item.match_reason,user_text:item.user_text,assistant_text:item.assistant_text,pair_id:item.pair_id,thread_id:item.thread_id})));
  }
  function localDayKey(value){const d=new Date(value);if(!Number.isFinite(d.getTime()))return"";return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,"0")}-${String(d.getDate()).padStart(2,"0")}`;}
  function temporalRecallWindow(text,matches,nowMs=Date.now()){
    const n=norm(text),offset=/\b(kemarin|yesterday)\b/.test(n)?-1:/\b(hari ini|today|tadi)\b/.test(n)?0:null;
    if(offset===null)return matches;
    const target=new Date(nowMs);target.setDate(target.getDate()+offset);const key=localDayKey(target);
    return Object.freeze(matches.filter((match)=>localDayKey(match.timestamp)===key));
  }
  function buildHistoricalPacket(text,matches,explicit){
    const selected=[];for(const match of matches.slice(0,MAX_HISTORICAL_MATCHES)){
      selected.push(Object.freeze({source:match.source,timestamp:match.timestamp,relevance_score:match.relevance_score,match_reason:match.match_reason,user_text:String(match.user_text||"").slice(0,520),assistant_text:String(match.assistant_text||"").slice(0,680)}));
      if(JSON.stringify(selected).length>MAX_HISTORICAL_CONTEXT_CHARS){selected.pop();break;}
    }
    return Object.freeze({mode:"historical_context",context_class:"HISTORICAL_CONTEXT_NOT_CURRENT_STATE",instruction:"Gunakan hanya sebagai konteks percakapan historis. Fakta runtime ACMS dan hasil tool saat ini selalu menang. Jangan gunakan riwayat ini untuk mengotorisasi atau mengisi slot mutasi secara diam-diam. Jangan mengklaim angka/status lama sebagai keadaan sekarang.",query:String(text||"").slice(0,420),explicit_recall:Boolean(explicit),matches:Object.freeze(selected)});
  }
  function historicalReply(match){
    const when=match?.timestamp?` pada ${new Date(match.timestamp).toLocaleDateString("id-ID")}`:"";
    return `Iya, aku menemukan percakapan lama${when}. Waktu itu kamu bilang: “${String(match?.user_text||"").slice(0,520)}”`;
  }
  function historicalSummaryReply(matches){
    const items=matches.slice(0,MAX_HISTORICAL_MATCHES).map((match,index)=>`${index+1}. ${String(match?.user_text||"").slice(0,360)}`).filter((item)=>item.trim());
    return items.length?`Dari riwayat percakapan Fifi yang relevan, kamu meminta atau membahas:\n${items.join("\n")}`:"Aku belum menemukan percakapan yang cocok pada riwayat Fifi.";
  }

  async function bundle() {
    if (!loading) loading = window.ACMSCompanionMemoryStore?.loadBundle?.().catch(()=>null).finally(()=>{ loading=null; });
    return loading;
  }

  function profileContext(data,persona,candidates=[]) {
    const profile=data?.profiles?.[persona] || null;
    const samples=candidates.slice(0,3).map((item)=>({
      source_role:item.pair.role_source,
      score:Number(item.score.toFixed(3)),
      prompt:String(item.pair.prompt_text||"").slice(0,500),
      reply:String(item.pair.reply_text||"").slice(0,700)
    }));
    return { mode:"personality", persona, principle:profile?.principle || "Gunakan personality canonical ACMS.", stats:profile?.stats || null, samples };
  }

  function isUserImportedSource(source){return source?.source_origin==="user-imported"||source?.memory_scope==="user-imported-memory"||/^imported-(?:txt|markdown|json|js-data)$/.test(String(source?.source_format||""));}
  function importedSourcePersona(source){return String(source?.target_persona||source?.persona||"fifi").toLowerCase()==="fafa"?"fafa":"fifi";}
  function importedPartitions(data,persona="fifi"){
    if(!data||typeof data!=="object")return[];
    const target=persona==="fafa"?"fafa":"fifi",sources=(Array.isArray(data.sources)?data.sources:[]).filter((source)=>isUserImportedSource(source)&&source?.enabled!==false&&importedSourcePersona(source)===target),pairs=Array.isArray(data.pairs)?data.pairs:[],partitions=[];
    for(const source of sources){const sourcePairs=pairs.filter((pair)=>pair?.persona===target&&pair?.source_id===source.source_id);if(sourcePairs.length)partitions.push(Object.freeze({source,bundle:{...data,sources:[source],pairs:sourcePairs}}));}
    return Object.freeze(partitions);
  }
  function eligibleImportedPool(data,persona,text){
    const target=persona==="fafa"?"fafa":"fifi",results=window.ACMSCompanionMemoryIndex?.search?.(data,target,text,{limit:32})||[],tokens=window.ACMSCompanionMemoryIndex?.tokenList?.(text)||[];
    const exact=results.filter((item)=>item?.exact);if(exact.length)return{mode:"exact_echo",pool:exact};
    if(tokens.length>=2){const exactish=results.filter((item)=>Number(item?.score||0)>=IMPORTED_EXACTISH_THRESHOLD);if(exactish.length)return{mode:"exact_echo",pool:exactish};const contextual=results.filter((item)=>Number(item?.score||0)>=IMPORTED_CONTEXTUAL_THRESHOLD);if(contextual.length)return{mode:"contextual_echo",pool:contextual};}
    return null;
  }
  function importedCandidateRow(source,item){const pair=item?.pair||{};return{source,item,pair,score:Number(item?.score||0),exact:Boolean(item?.exact),at:Number(pair?.reply_start_ms||pair?.prompt_start_ms||0),order:Number(pair?.source_order||0)};}
  function importedSort(a,b){return Number(b.exact)-Number(a.exact)||b.score-a.score||b.at-a.at||b.order-a.order||String(a.pair?.id||"").localeCompare(String(b.pair?.id||""));}
  function importedMemoryContext(persona,candidates,{mode="contextual_echo",query=""}={}){
    const target=persona==="fafa"?"fafa":"fifi",rows=candidates.slice(0,3);
    return Object.freeze({
      mode:mode==="personality"?"personality":"contextual_echo",
      instruction:`IMPORT CHAT ${target.toUpperCase()} adalah riwayat percakapan nyata sebelumnya, bukan sekadar style note. Prioritaskan wording, pilihan kata, sapaan, slang, campuran bahasa, ritme, humor, emoji, tingkat kedekatan, dan panjang respons yang benar-benar tampak pada contoh impor. Jika situasi sekarang sama atau sangat mirip, pertahankan respons historis sama persis atau sedekat mungkin selama konteksnya masih cocok. Jangan menyebut import, memory, file, canonical, atau proses peniruan. Jangan membawa fakta temporal/status lama sebagai fakta saat ini. Canonical ${target==="fafa"?"Fafa":"Fifi"} hanya fallback bila histori impor tidak memberi sinyal yang cukup.`,
      principle:"Imported conversation examples outrank canonical persona style for conversational language continuity; runtime facts, current user instruction, tools, and hard safety boundaries still win.",
      samples:rows.map((row)=>({source_role:"imported_real_conversation",score:Number(row.score.toFixed(3)),prompt:String(row.pair?.prompt_text||"").slice(0,500),reply:String(row.pair?.reply_text||"").slice(0,700)})),
      candidates:rows.map((row)=>({source_role:"imported_real_conversation",score:Number(row.score.toFixed(3)),prompt:String(row.pair?.prompt_text||"").slice(0,650),reply:String(row.pair?.reply_text||"").slice(0,900)})),
      query:String(query||"").slice(0,420)
    });
  }
  function importedStyleCandidates(data,persona){
    const rows=[];
    for(const partition of importedPartitions(data,persona)){
      for(const pair of partition.bundle.pairs){
        if(String(pair?.role_source||"")==="user_imported_conversation")rows.push({source:partition.source,item:{pair,score:.72,exact:false},pair,score:.72,exact:false,at:Number(pair?.reply_start_ms||pair?.prompt_start_ms||0),order:Number(pair?.source_order||0)});
      }
    }
    return rows.sort((a,b)=>b.at-a.at||b.order-a.order).slice(0,12);
  }
  function matchImportedPriority(data,persona,text){
    const target=persona==="fafa"?"fafa":"fifi",eligible=[];
    for(const partition of importedPartitions(data,target)){const hit=eligibleImportedPool(partition.bundle,target,text);if(hit)for(const item of hit.pool)eligible.push(importedCandidateRow(partition.source,item));}
    if(eligible.length){
      eligible.sort(importedSort);const selected=eligible[0],pair=selected.pair||{},mode=selected.exact||selected.score>=IMPORTED_EXACTISH_THRESHOLD?"exact_echo":"contextual_echo",context=importedMemoryContext(target,eligible,{mode:"contextual_echo",query:text});
      if(mode==="exact_echo")return Object.freeze({mode,layer:"user_imported_conversation",score:selected.score,reply:String(pair.reply_text||""),memory_context:context,provenance:Object.freeze({layer:"user_imported_conversation",pair_id:String(pair.id||""),source_id:String(selected.source?.source_id||""),source_format:String(selected.source?.source_format||""),role_source:String(pair.role_source||"")}),reason:"user_imported_exact_or_near_exact_priority"});
      return Object.freeze({mode,layer:"user_imported_conversation",score:selected.score,memory_context:context,provenance:Object.freeze({layer:"user_imported_conversation",pair_id:String(pair.id||""),source_id:String(selected.source?.source_id||""),source_format:String(selected.source?.source_format||""),role_source:String(pair.role_source||"")}),reason:"user_imported_contextual_language_priority"});
    }
    const style=importedStyleCandidates(data,target);
    if(style.length)return Object.freeze({mode:"personality_echo",layer:"user_imported_conversation",persona:target,score:0,memory_context:importedMemoryContext(target,style,{mode:"personality",query:text}),reason:"user_imported_style_continuity_priority"});
    return Object.freeze({mode:"none",layer:"user_imported_conversation",score:0,reason:"no_imported_source_for_persona"});
  }
  // Backward-compatible function name retained for historical callers/tests; semantics are now deterministic priority rather than random source fairness.
  function matchImportedFair(data,text,persona="fifi"){return matchImportedPriority(data,persona,text);}
  function canonicalView(data){
    if(!data||typeof data!=="object")return data;const cached=canonicalViewCache.get(data);if(cached)return cached;
    const sources=(Array.isArray(data.sources)?data.sources:[]).filter((source)=>!isUserImportedSource(source)),ids=new Set(sources.map((source)=>String(source?.source_id||""))),pairs=(Array.isArray(data.pairs)?data.pairs:[]).filter((pair)=>ids.has(String(pair?.source_id||""))),view={...data,sources,pairs};canonicalViewCache.set(data,view);return view;
  }

  function personalBundle(pairs,layer){
    const rows=Array.isArray(pairs)?pairs:[];
    return {
      schema:"acms-companion-canonical-memory-v1",bundle_scope:"personal-conversation-memory",
      pairs:rows.map((pair,index)=>({
        id:String(pair?.id||`${layer}:${index}`),persona:"fifi",prompt_text:String(pair?.prompt_text||""),reply_text:String(pair?.reply_text||""),
        source_id:String(pair?.source||layer),role_source:layer,weight:layer==="user_taught"?1.08:1,
        prompt_message_id:String(pair?.prompt_message_id||""),reply_message_id:String(pair?.reply_message_id||""),thread_id:String(pair?.thread_id||"")
      })).filter((pair)=>pair.prompt_text&&pair.reply_text)
    };
  }

  function matchPersonalPairs(pairs,text,layer){
    if(!Array.isArray(pairs)||!pairs.length)return Object.freeze({mode:"none",layer,score:0,reason:"empty_personal_memory"});
    const data=personalBundle(pairs,layer);
    const results=window.ACMSCompanionMemoryIndex?.search?.(data,"fifi",text,{limit:6})||[];
    const best=results[0]||null,qTokens=window.ACMSCompanionMemoryIndex?.tokenList?.(text)||[];
    const exactish=layer==="user_taught"?TAUGHT_EXACTISH_THRESHOLD:PERSONAL_EXACTISH_THRESHOLD;
    const contextual=layer==="user_taught"?TAUGHT_CONTEXTUAL_THRESHOLD:PERSONAL_CONTEXTUAL_THRESHOLD;
    const provenance=Object.freeze({layer,pair_id:String(best?.pair?.id||""),prompt_message_id:String(best?.pair?.prompt_message_id||""),reply_message_id:String(best?.pair?.reply_message_id||""),thread_id:String(best?.pair?.thread_id||"")});
    if(best?.exact || (best&&qTokens.length>=2&&Number(best.score||0)>=exactish))return Object.freeze({mode:"exact_echo",layer,score:Number(best?.score||0),reply:String(best?.pair?.reply_text||""),provenance,reason:`${layer}_exact_match`});
    if(best&&qTokens.length>=2&&Number(best.score||0)>=contextual)return Object.freeze({mode:"contextual_echo",layer,score:Number(best.score||0),reply:String(best?.pair?.reply_text||""),provenance,reason:`${layer}_contextual_match`});
    return Object.freeze({mode:"none",layer,score:Number(best?.score||0),reason:"insufficient_personal_match"});
  }

  async function personalConversationMemory(){
    return await window.ACMSCompanionChatStore?.getPersonalConversationMemory?.("fifi").catch(()=>null) || null;
  }

  async function retrieve(persona,text,{plan=null}={}) {
    const normalizedPersona = persona === "fafa" ? "fafa" : "fifi";
    const gate=memoryEligibility(text,plan);
    if(!gate.eligible)return Object.freeze({ mode:"runtime", persona:normalizedPersona, reason:gate.reason });

    // Founder boundary: only Fifi may consume User-Taught / Personal Conversation Echo derived from Fifi Conversation Vault.
    if(normalizedPersona==="fifi"){
      const personal=await personalConversationMemory();
      if(personal){
        const rankedMatches=rankHistoricalPairs(personal,text),historicalMatches=temporalRecallWindow(text,rankedMatches),explicit=isExplicitRecall(text),summary=SUMMARY_RECALL_RE.test(String(text||""));
        if(historicalMatches.length){
          const packet=buildHistoricalPacket(text,historicalMatches,explicit),best=historicalMatches[0],direct=explicit&&DIRECT_RECALL_RE.test(String(text||""))&&!summary,strong=best.relevance_score>=.78||/exact_phrase|near_phrase/.test(best.match_reason),reply=summary?historicalSummaryReply(historicalMatches):historicalReply(best);
          if(direct&&strong)return Object.freeze({mode:"exact_echo",layer:"historical_conversation",persona:"fifi",score:best.relevance_score,reply:historicalReply(best),query:String(text||""),explicit_recall:true,matches:historicalMatches,memory_context:packet,provenance:Object.freeze({layer:best.source,pair_id:best.pair_id,thread_id:best.thread_id,timestamp:best.timestamp}),reason:"longitudinal_exact_recall"});
          return Object.freeze({mode:"contextual_echo",layer:"historical_conversation",persona:"fifi",score:best.relevance_score,reply,query:String(text||""),explicit_recall:explicit,matches:historicalMatches,memory_context:packet,provenance:Object.freeze({layer:best.source,pair_id:best.pair_id,thread_id:best.thread_id,timestamp:best.timestamp}),reason:summary?"longitudinal_summary_recall":"longitudinal_context_recall"});
        }
        const taughtHit=matchPersonalPairs(personal.taught_pairs,text,"user_taught");
        if(taughtHit.mode!=="none")return Object.freeze({...taughtHit,persona:"fifi"});
        const conversationHit=matchPersonalPairs(personal.conversation_pairs,text,"personal_conversation");
        if(conversationHit.mode!=="none")return Object.freeze({...conversationHit,persona:"fifi"});
      }
      if(gate.explicit_recall)return Object.freeze({mode:"none",layer:"historical_conversation",persona:"fifi",explicit_recall:true,reason:"no_historical_match"});
    }

    const data=await bundle();
    if(!data)return Object.freeze({ mode:"none", persona:normalizedPersona });
    const importedHit=matchImportedPriority(data,normalizedPersona,text);
    if(importedHit.mode!=="none")return Object.freeze({...importedHit,persona:normalizedPersona});
    const canonical=canonicalView(data);
    const results=window.ACMSCompanionMemoryIndex?.search?.(canonical,normalizedPersona,text,{limit:5}) || [];
    const best=results[0] || null;
    const qTokens=window.ACMSCompanionMemoryIndex?.tokenList?.(text) || [];
    if(best?.exact || (best && best.score >= EXACTISH_THRESHOLD && qTokens.length >= 2)) {
      return Object.freeze({
        mode:"exact_echo", persona:normalizedPersona, layer:"canonical", score:best.score, reply:best.pair.reply_text,
        provenance:Object.freeze({ pair_id:best.pair.id, source_id:best.pair.source_id, role_source:best.pair.role_source, prompt_start_ms:best.pair.prompt_start_ms, reply_start_ms:best.pair.reply_start_ms })
      });
    }
    if(best && best.score >= CONTEXTUAL_THRESHOLD && (qTokens.length >= 3 || best.score >= .84)) {
      const memory_context=Object.freeze({
        mode:"contextual_echo",
        instruction:"Gunakan reply canonical sebagai precedent utama. Pertahankan wording, ritme, sapaan, humor, dan punchline sedekat mungkin. Ubah hanya detail yang memang tidak cocok dengan konteks sekarang. Jangan ungkap sumber/provenance.",
        candidates:results.slice(0,3).map((item)=>({ source_role:item.pair.role_source, score:Number(item.score.toFixed(3)), prompt:String(item.pair.prompt_text||"").slice(0,650), reply:String(item.pair.reply_text||"").slice(0,900) }))
      });
      return Object.freeze({
        mode:"contextual_echo", persona:normalizedPersona, layer:"canonical", score:best.score,
        // Fifi Generic can answer from the canonical precedent locally. Fafa keeps the provider-assisted contextual path.
        reply:normalizedPersona==="fifi"?String(best.pair.reply_text||""):undefined,
        memory_context,
        provenance:Object.freeze({ pair_id:best.pair.id, source_id:best.pair.source_id, role_source:best.pair.role_source })
      });
    }
    return Object.freeze({ mode:"personality_echo", persona:normalizedPersona, score:best?.score || 0, memory_context:Object.freeze(profileContext(canonical,normalizedPersona,results)) });
  }

  async function getStatus(){
    const status=await window.ACMSCompanionMemoryStore?.getStatus?.();
    const personal=await personalConversationMemory();
    return Object.freeze({ ...(status||{ready:false}), personal_taught_pairs:Number(personal?.taught_pairs?.length||0), personal_conversation_pairs:Number(personal?.conversation_pairs?.length||0), scanned_messages:Number(personal?.scanned_messages||0), longitudinal_recall:true, historical_match_limit:MAX_HISTORICAL_MATCHES, historical_context_char_limit:MAX_HISTORICAL_CONTEXT_CHARS, runtime_priority:true, policy_version:VERSION });
  }

  window.ACMSCompanionMemoryRetriever = Object.freeze({ version:VERSION, retrieve, getStatus, isCurrentStateIntent, isExplicitRecall, memoryEligibility, rankHistoricalPairs, buildHistoricalPacket, matchImportedFair, matchImportedPriority, importedMemoryContext, isUserImportedSource, limits:Object.freeze({matches:MAX_HISTORICAL_MATCHES,pairs_scanned:MAX_HISTORICAL_PAIRS_SCANNED,context_chars:MAX_HISTORICAL_CONTEXT_CHARS}) });
})();
