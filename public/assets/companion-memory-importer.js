(() => {
  "use strict";

  const VERSION="mem-canon-import-013c";
  const MAX_CANONICAL_PACKAGE_BYTES=32*1024*1024;
  const MAX_IMPORTED_SOURCE_BYTES=5*1024*1024;
  const MAX_IMPORTED_SOURCES=5;
  const MAX_PAIRS=50000;

  function adapters(){return window.ACMSCompanionCanonicalMemoryImportAdapters;}
  function store(){return window.ACMSCompanionMemoryStore;}
  function cleanFilename(file){return String(file?.name||"").trim();}
  function normalizedFilename(file){return cleanFilename(file).toLowerCase();}
  function isUserSource(source){return source?.source_origin==="user-imported"||source?.memory_scope==="user-imported-memory"||/^imported-(?:txt|markdown|json|js-data)$/.test(String(source?.source_format||""));}
  function knownSourceBytes(source){
    const raw=source?.source_bytes;if(raw===null||raw===undefined||raw==="")return null;
    const value=Number(raw);return Number.isFinite(value)&&value>=0?value:null;
  }
  function sourceEnabled(source){return source?.enabled!==false;}
  function normalizePersona(value){return String(value||"").toLowerCase()==="fafa"?"fafa":"fifi";}
  function sourcePersona(source){return normalizePersona(source?.target_persona||source?.persona||"fifi");}
  function formatBytes(bytes){
    const value=Number(bytes||0);if(value<1024)return`${value} B`;if(value<1024*1024)return`${(value/1024).toFixed(1)} KB`;return`${(value/(1024*1024)).toFixed(2)} MB`;
  }
  function serializedBytes(value){return new TextEncoder().encode(JSON.stringify(value)).byteLength;}
  async function sha256Hex(text){
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(String(text||"")));
    return Array.from(new Uint8Array(digest),(byte)=>byte.toString(16).padStart(2,"0")).join("");
  }
  async function refreshBundleHash(bundle){const next={...bundle,bundle_sha256:""};next.bundle_sha256=await sha256Hex(JSON.stringify(next));return next;}

  function userSourcesOf(bundle){return(Array.isArray(bundle?.sources)?bundle.sources:[]).filter(isUserSource);}
  function userSourceIds(bundle){return new Set(userSourcesOf(bundle).map((source)=>String(source?.source_id||"")).filter(Boolean));}
  function quotaState(bundle){
    const sources=userSourcesOf(bundle);let total=0,unknown=0;
    for(const source of sources){const bytes=knownSourceBytes(source);if(bytes===null)unknown+=1;else total+=bytes;}
    return Object.freeze({source_count:sources.length,active_source_count:sources.filter(sourceEnabled).length,total_bytes:total,unknown_source_bytes:unknown,max_sources:MAX_IMPORTED_SOURCES,max_total_bytes:MAX_IMPORTED_SOURCE_BYTES,remaining_bytes:unknown?null:Math.max(0,MAX_IMPORTED_SOURCE_BYTES-total)});
  }
  function assertImportedQuota(bundle){
    const quota=quotaState(bundle);
    if(quota.source_count>MAX_IMPORTED_SOURCES)throw new Error(`Maksimal ${MAX_IMPORTED_SOURCES} sumber User Imported Memory.`);
    if(quota.unknown_source_bytes)throw new Error("Ukuran sumber User Imported Memory lama belum tercatat. Impor ulang atau hapus sumber tersebut sebelum menambah sumber baru.");
    if(quota.total_bytes>MAX_IMPORTED_SOURCE_BYTES)throw new Error(`Total sumber User Imported Memory melebihi 5 MB (${formatBytes(quota.total_bytes)} / 5 MB).`);
    return quota;
  }

  async function validateBundle(bundle){
    if(!bundle||bundle.schema!=="acms-companion-canonical-memory-v1")throw new Error("Ini bukan paket Canonical Memory ACMS yang didukung.");
    if(!Array.isArray(bundle.sources)||!bundle.sources.length)throw new Error("Provenance source tidak tersedia.");
    if(!Array.isArray(bundle.pairs)||!bundle.pairs.length)throw new Error("Echo pair tidak tersedia.");
    if(bundle.pairs.length>MAX_PAIRS)throw new Error("Jumlah Echo pair melebihi batas importer.");
    if(serializedBytes(bundle)>MAX_CANONICAL_PACKAGE_BYTES)throw new Error("Paket Canonical Memory melebihi batas 32 MB.");
    const allowedPersona=new Set(["fifi","fafa"]),sources=new Set(),sourceMap=new Map();
    for(const source of bundle.sources){const id=String(source?.source_id||"").trim();if(!id||sources.has(id))throw new Error("Source registry Canonical Memory tidak valid atau duplikat.");sources.add(id);sourceMap.set(id,source);}
    for(const pair of bundle.pairs){
      if(!pair?.id||!allowedPersona.has(pair?.persona)||!pair?.prompt_text||!pair?.reply_text||!pair?.source_id)throw new Error("Record Echo tidak valid.");
      if(!sources.has(pair.source_id))throw new Error("Ada Echo pair tanpa provenance source.");
      const source=sourceMap.get(pair.source_id);
      if(isUserSource(source)&&pair.persona!==sourcePersona(source))throw new Error("Persona User Imported Memory tidak cocok dengan target sumber.");
    }
    assertImportedQuota(bundle);return true;
  }

  async function readCanonicalText(file){
    if(!file)throw new Error("Pilih paket memory terlebih dahulu.");
    if(Number(file.size||0)>MAX_CANONICAL_PACKAGE_BYTES)throw new Error("Paket memory melebihi batas 32 MB.");
    const name=normalizedFilename(file);
    if(name.endsWith(".gz")){
      if(typeof DecompressionStream!=="function")throw new Error("Browser ini belum mendukung impor gzip. Gunakan paket .json.");
      const stream=file.stream().pipeThrough(new DecompressionStream("gzip"));return new Response(stream).text();
    }
    return file.text();
  }
  function preservedUserSegment(bundle){
    const ids=userSourceIds(bundle);
    return{sources:userSourcesOf(bundle).map((source)=>({...source})),pairs:(Array.isArray(bundle?.pairs)?bundle.pairs:[]).filter((pair)=>ids.has(String(pair?.source_id||""))).map((pair)=>({...pair}))};
  }
  async function canonicalBundleWithPreservedUserSources(incoming){
    const existing=await store()?.loadBundle?.().catch(()=>null),preserved=preservedUserSegment(existing),incomingUserIds=userSourceIds(incoming);
    const canonicalSources=incoming.sources.filter((source)=>!isUserSource(source));
    const canonicalIds=new Set(canonicalSources.map((source)=>String(source.source_id)));
    const canonicalPairs=incoming.pairs.filter((pair)=>canonicalIds.has(String(pair?.source_id||""))&&!incomingUserIds.has(String(pair?.source_id||"")));
    const incomingUser=preserved.sources.length?preserved:preservedUserSegment(incoming);
    const merged={...incoming,sources:[...canonicalSources,...incomingUser.sources],pairs:[...canonicalPairs,...incomingUser.pairs]};
    return refreshBundleHash(merged);
  }
  async function importCanonicalPackage(bundle){
    await validateBundle(bundle);
    const merged=await canonicalBundleWithPreservedUserSources(bundle);await validateBundle(merged);
    const summary=await store()?.saveBundle?.(merged);window.ACMSCompanionMemoryIndex?.invalidate?.();
    return Object.freeze({...summary,mode:"canonical-package",format:"canonical-json",duplicate_status:"not_applicable",quota:quotaState(merged)});
  }

  function segmentContract(segment){
    const source=segment?.source||segment?.sources?.[0],pairs=Array.isArray(segment?.pairs)?segment.pairs:[];
    if(segment?.schema!=="acms-companion-canonical-memory-segment-v1"||!source||!isUserSource(source)||!pairs.length)throw new Error("Hasil adapter User Imported Memory tidak valid.");
    const target=sourcePersona(source);
    if(pairs.some((pair)=>pair?.persona!==target||pair?.source_id!==source.source_id||!pair?.prompt_text||!pair?.reply_text))throw new Error("Record adapter User Imported Memory tidak valid.");
    return{source:{...source,target_persona:target,continuity_role:"prior_real_conversation"},pairs:pairs.map((pair)=>({...pair,persona:target}))};
  }
  async function mergeSourceSegment(existingRaw,segment){
    const incoming=segmentContract(segment),existing=existingRaw&&existingRaw.schema==="acms-companion-canonical-memory-v1"?existingRaw:{schema:"acms-companion-canonical-memory-v1",bundle_version:VERSION,bundle_scope:"canonical-with-user-imported-memory",bundle_sha256:"",sources:[],pairs:[],profiles:{fifi:null,fafa:null}};
    const currentSources=Array.isArray(existing.sources)?existing.sources.map((source)=>({...source})):[],currentPairs=Array.isArray(existing.pairs)?existing.pairs.map((pair)=>({...pair})):[];
    const userSources=currentSources.filter(isUserSource),incomingPersona=sourcePersona(incoming.source),sameIndex=userSources.findIndex((source)=>sourcePersona(source)===incomingPersona&&(source.source_id===incoming.source.source_id||source.source_sha256===incoming.source.source_sha256)),replacing=sameIndex>=0;
    if(!replacing&&userSources.length>=MAX_IMPORTED_SOURCES)throw new Error(`Maksimal ${MAX_IMPORTED_SOURCES} sumber User Imported Memory. Hapus salah satu sumber sebelum menambah file baru.`);
    const previous=replacing?userSources[sameIndex]:null;if(previous)incoming.source.enabled=previous.enabled!==false;
    const removeIds=new Set([incoming.source.source_id]);if(previous?.source_id)removeIds.add(previous.source_id);
    const nextSources=currentSources.filter((source)=>!removeIds.has(source.source_id));nextSources.push(incoming.source);
    const nextPairs=currentPairs.filter((pair)=>!removeIds.has(pair?.source_id));nextPairs.push(...incoming.pairs);
    const bundle={...existing,bundle_version:VERSION,memory_policy_version:VERSION,sources:nextSources,pairs:nextPairs,profiles:existing.profiles||{fifi:null,fafa:null},import_contract:{...(existing.import_contract||{}),max_total_source_bytes:MAX_IMPORTED_SOURCE_BYTES,max_sources:MAX_IMPORTED_SOURCES,accepted_formats:["txt","markdown","json","js-data"],content_sanitized:false,encrypted_local_storage:true,account_scoped:true,raw_files_persisted:false,multi_source_fair:false,imported_conversation_priority:true,exact_or_near_exact_reuse:true,canonical_fallback_only:true}};
    const quota=assertImportedQuota(bundle);if(bundle.pairs.length>MAX_PAIRS)throw new Error("Jumlah Echo pair gabungan melebihi batas importer.");
    const hashed=await refreshBundleHash(bundle);await validateBundle(hashed);
    const duplicate=Boolean(previous&&previous.source_sha256===incoming.source.source_sha256);
    return Object.freeze({bundle:hashed,quota,replacing,duplicate,source:incoming.source,pairs_added:incoming.pairs.length});
  }
  async function importSourceSegment(segment){
    const existing=await store()?.loadBundle?.().catch(()=>null),merged=await mergeSourceSegment(existing,segment),summary=await store()?.saveBundle?.(merged.bundle);
    window.ACMSCompanionMemoryIndex?.invalidate?.();
    return Object.freeze({...summary,mode:"user-imported-source",format:merged.source.source_format,source_name:merged.source.original_filename,usable_items:merged.pairs_added,skipped:Number(segment?.stats?.skipped||0),duplicate_status:merged.duplicate?"replaced_same_source":"new_source",replaced:merged.replacing,quota:merged.quota});
  }
  async function importFile(file,{persona="fifi"}={}){
    const name=normalizedFilename(file);
    if(name.endsWith(".gz")){
      const text=await readCanonicalText(file);let bundle;try{bundle=JSON.parse(text);}catch(_){throw new Error("Paket memory bukan JSON valid.");}return importCanonicalPackage(bundle);
    }
    if(name.endsWith(".json")){
      const text=await readCanonicalText(file);let data=null;try{data=JSON.parse(text);}catch(_){data=null;}
      if(data?.schema==="acms-companion-canonical-memory-v1")return importCanonicalPackage(data);
    }
    if(!adapters()?.parseFile)throw new Error("Adapter User Imported Memory belum siap.");
    return importSourceSegment(await adapters().parseFile(file,{persona:normalizePersona(persona)}));
  }

  async function rewriteUserSource(sourceId,update){
    const existing=await store()?.loadBundle?.({force:true});if(!existing)throw new Error("Canonical Memory belum tersedia.");
    const sources=existing.sources.map((source)=>source?.source_id===sourceId&&isUserSource(source)?update({...source}):({...source}));
    if(!sources.some((source)=>source.source_id===sourceId&&isUserSource(source)))throw new Error("Sumber User Imported Memory tidak ditemukan.");
    const bundle=await refreshBundleHash({...existing,sources});await validateBundle(bundle);const summary=await store()?.saveBundle?.(bundle);window.ACMSCompanionMemoryIndex?.invalidate?.();return summary;
  }
  async function setSourceEnabled(sourceId,enabled){return rewriteUserSource(sourceId,(source)=>({...source,enabled:Boolean(enabled)}));}
  async function deleteSource(sourceId){
    const existing=await store()?.loadBundle?.({force:true});if(!existing)return null;
    const target=existing.sources.find((source)=>source?.source_id===sourceId&&isUserSource(source));if(!target)return null;
    const sources=existing.sources.filter((source)=>source.source_id!==sourceId),pairs=existing.pairs.filter((pair)=>pair?.source_id!==sourceId);
    if(!sources.length){await clear();return null;}
    const bundle=await refreshBundleHash({...existing,sources,pairs});await validateBundle(bundle);const summary=await store()?.saveBundle?.(bundle);window.ACMSCompanionMemoryIndex?.invalidate?.();return summary;
  }
  async function clear(){await store()?.clear?.();window.ACMSCompanionMemoryIndex?.invalidate?.();}

  async function refreshUI(){
    const statusNode=document.getElementById("companionMemoryStatus"),clearButton=document.getElementById("companionMemoryClearButton");
    const status=await store()?.getStatus?.().catch(()=>null),bundle=status?.ready?await store()?.loadBundle?.().catch(()=>null):null,quota=quotaState(bundle);
    if(statusNode){
      if(status?.ready){const summary=status.summary||{},imported=userSourcesOf(bundle),fifiSources=imported.filter((source)=>sourcePersona(source)==="fifi").length,fafaSources=imported.filter((source)=>sourcePersona(source)==="fafa").length;statusNode.textContent=`Aktif • ${Number(summary.fifi_pairs||0).toLocaleString("id-ID")} Echo Fifi • ${Number(summary.fafa_pairs||0).toLocaleString("id-ID")} Echo Fafa • impor Fifi ${fifiSources} / Fafa ${fafaSources} • ${formatBytes(quota.total_bytes)} / 5 MB`;statusNode.dataset.state="ready";}
      else{statusNode.textContent="Belum diimpor • 0/5 sumber • 0 B / 5 MB";statusNode.dataset.state="empty";}
    }
    if(clearButton)clearButton.disabled=!status?.ready;
  }
  function bindUI(){
    const button=document.getElementById("companionMemoryImportButton"),input=document.getElementById("companionMemoryFile"),clearButton=document.getElementById("companionMemoryClearButton"),personaSelect=document.getElementById("companionMemoryPersonaSelect");
    button?.addEventListener("click",()=>input?.click());
    input?.addEventListener("change",async()=>{
      const file=input.files?.[0];if(!file)return;if(button){button.disabled=true;button.textContent="Mengimpor…";}
      try{
        const targetPersona=normalizePersona(personaSelect?.value||"fifi");
        const result=await importFile(file,{persona:targetPersona});await refreshUI();const quota=result?.quota||{source_count:0,total_bytes:0};
        const detail=result.mode==="canonical-package"?"Paket Canonical Memory berhasil diimpor.":`${String(result.format||"data").replace("imported-","").toUpperCase()} → ${targetPersona==="fafa"?"Fafa":"Fifi"} • ${Number(result.usable_items||0).toLocaleString("id-ID")} pasangan/konteks • ${result.duplicate_status==="replaced_same_source"?"sumber yang sama diperbarui":"sumber baru"} • ${quota.source_count}/5 sumber • ${formatBytes(quota.total_bytes)} / 5 MB.`;
        window.ACMS_APP_BRIDGE?.notify?.(detail,"success",7000);
      }catch(error){window.ACMS_APP_BRIDGE?.notify?.(String(error?.message||"Impor memory gagal."),"error",7000);}
      finally{if(input)input.value="";if(button){button.disabled=false;button.textContent="Impor / Tambah Memory";}}
    });
    clearButton?.addEventListener("click",async()=>{if(!confirm("Hapus memori canonical Fifi/Fafa dari perangkat ini?"))return;await clear();await refreshUI();});
    window.addEventListener("acms:companion-memory-change",()=>void refreshUI());void refreshUI();
  }

  window.ACMSCompanionMemoryImporter=Object.freeze({
    version:VERSION,importFile,importSourceSegment,importCanonicalPackage,mergeSourceSegment,validateBundle,clear,refreshUI,setSourceEnabled,deleteSource,quotaState,isUserSource,
    limits:Object.freeze({canonical_package_bytes:MAX_CANONICAL_PACKAGE_BYTES,imported_total_bytes:MAX_IMPORTED_SOURCE_BYTES,imported_sources:MAX_IMPORTED_SOURCES,pairs:MAX_PAIRS})
  });
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bindUI,{once:true});else bindUI();
})();
