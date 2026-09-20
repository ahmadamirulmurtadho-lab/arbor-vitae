(() => {
  "use strict";

  const VERSION = "m3c-integrated-personal-memory-r1-mem-fifi-001";
  const DB_NAME = "ACMS_FIFI_CONVERSATION_DB_V1";
  const DB_VERSION = 2;
  const KEY_STORE = "keys";
  const MESSAGE_STORE = "messages";
  const ACTIVE_WINDOW_MESSAGES = 48;
  const SCHEMA_VERSION = 1;
  const DEFAULT_THREAD_ID = "fifi-primary";
  const ENABLED_KEY_PREFIX = "acms-fifi-conversation-memory-enabled-v1:";
  const THREAD_KEY_PREFIX = "acms-fifi-conversation-thread-v1:";
  const MAX_PROVIDER_STEPS = 96;
  const MAX_PROVIDER_BYTES = 90000;
  const LONGITUDINAL_MAX_MESSAGES = 2400;
  const messages = [];
  const fafaMessages = [];
  const providerHistory = {fifi:[],fafa:[]};
  let activePersona = "fifi";
  let hydratedScopeKey = "";
  let persistenceQueue = Promise.resolve();
  let lastPersistenceError = null;
  let sequenceTick = 0;
  let personalMemoryCache = {ownerId:"",messages:null,bundle:null};

  function clearPersonalMemoryCache(){personalMemoryCache={ownerId:"",messages:null,bundle:null};}

  function pid(value=activePersona){return value === "fafa" ? "fafa" : "fifi";}
  function clone(value){try{return structuredClone(value);}catch(_){return JSON.parse(JSON.stringify(value));}}
  function trimProviderHistory(items){
    let working=Array.isArray(items)?items.slice(-MAX_PROVIDER_STEPS):[];
    while(working.length>1){let size=0;try{size=JSON.stringify(working).length;}catch(_){size=MAX_PROVIDER_BYTES+1;}if(size<=MAX_PROVIDER_BYTES)break;working.shift();}
    const firstUser=working.findIndex((step)=>step&&step.type==="user_input");
    if(firstUser<0)return [];
    return firstUser>0?working.slice(firstUser):working;
  }
  function getProviderHistory(persona=activePersona){return Object.freeze(clone(providerHistory[pid(persona)]));}
  function setProviderHistory(items,persona=activePersona){const p=pid(persona);providerHistory[p]=trimProviderHistory(clone(items||[]));return getProviderHistory(p);}

  function currentOwnerId(){
    return String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "").trim();
  }

  function isDemo(){
    return Boolean(window.ACMS_APP_BRIDGE?.isDemoMode?.());
  }

  function readLocal(key){
    try{return localStorage.getItem(key);}catch(_){return null;}
  }

  function writeLocal(key,value){
    try{localStorage.setItem(key,String(value));return true;}catch(_){return false;}
  }

  function memoryEnabledFor(ownerId){
    if(!ownerId || isDemo())return false;
    return readLocal(`${ENABLED_KEY_PREFIX}${ownerId}`)!=="0";
  }

  function activeThreadFor(ownerId){
    if(!ownerId || isDemo())return DEFAULT_THREAD_ID;
    return String(readLocal(`${THREAD_KEY_PREFIX}${ownerId}`)||DEFAULT_THREAD_ID).trim()||DEFAULT_THREAD_ID;
  }

  function setActiveThreadFor(ownerId,threadId){
    if(!ownerId || isDemo())return false;
    return writeLocal(`${THREAD_KEY_PREFIX}${ownerId}`,String(threadId||DEFAULT_THREAD_ID));
  }

  function makeThreadId(){
    return `thread-${globalThis.crypto?.randomUUID?.()||`${Date.now()}-${Math.random().toString(16).slice(2)}`}`;
  }

  function scope(){
    if(isDemo())return Object.freeze({authenticated:Boolean(currentOwnerId()),persistent:false,memoryEnabled:false,ownerId:"",threadId:DEFAULT_THREAD_ID,key:"demo"});
    const ownerId=currentOwnerId();
    const memoryEnabled=memoryEnabledFor(ownerId);
    const threadId=activeThreadFor(ownerId);
    return Object.freeze({
      authenticated:Boolean(ownerId),
      persistent:Boolean(ownerId&&memoryEnabled),
      memoryEnabled,
      ownerId,
      threadId,
      key:ownerId?`user:${ownerId}:thread:${threadId}:memory:${memoryEnabled?"on":"off"}`:"guest"
    });
  }

  function openDB(){
    return new Promise((resolve,reject)=>{
      const request=indexedDB.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains(KEY_STORE))db.createObjectStore(KEY_STORE,{keyPath:"owner_id"});
        let store;
        if(!db.objectStoreNames.contains(MESSAGE_STORE))store=db.createObjectStore(MESSAGE_STORE,{keyPath:"id"});
        else store=request.transaction.objectStore(MESSAGE_STORE);
        if(!store.indexNames.contains("owner_sequence"))store.createIndex("owner_sequence",["owner_id","sequence"],{unique:false});
        if(!store.indexNames.contains("owner_created_at"))store.createIndex("owner_created_at",["owner_id","created_at"],{unique:false});
        if(!store.indexNames.contains("owner_thread_sequence"))store.createIndex("owner_thread_sequence",["owner_id","thread_id","sequence"],{unique:false});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||new Error("Conversation Vault gagal dibuka."));
    });
  }

  async function getKeyRecord(ownerId){
    const db=await openDB();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(KEY_STORE,"readonly");
        const req=tx.objectStore(KEY_STORE).get(ownerId);
        req.onsuccess=()=>resolve(req.result||null);
        req.onerror=()=>reject(req.error||new Error("Conversation Vault key gagal dibaca."));
      });
    }finally{db.close();}
  }

  async function putKeyRecord(record){
    const db=await openDB();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(KEY_STORE,"readwrite");
        tx.objectStore(KEY_STORE).put(record);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error("Conversation Vault key gagal disimpan."));
        tx.onabort=()=>reject(tx.error||new Error("Conversation Vault key dibatalkan."));
      });
    }finally{db.close();}
  }

  async function deleteKeyRecord(ownerId){
    const db=await openDB();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(KEY_STORE,"readwrite");
        tx.objectStore(KEY_STORE).delete(ownerId);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error("Conversation Vault key gagal dihapus."));
        tx.onabort=()=>reject(tx.error||new Error("Penghapusan Conversation Vault key dibatalkan."));
      });
    }finally{db.close();}
  }

  async function getOrCreateAccountKey(ownerId){
    const existing=await getKeyRecord(ownerId);
    if(existing?.key)return existing.key;
    if(!globalThis.crypto?.subtle)throw new Error("Web Crypto tidak tersedia untuk Conversation Vault.");
    const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    await putKeyRecord({owner_id:ownerId,key,created_at:new Date().toISOString(),schema_version:SCHEMA_VERSION});
    return key;
  }

  function nextSequence(){
    const base=Date.now()*1000;
    sequenceTick=(sequenceTick+1)%1000;
    return base+sequenceTick;
  }

  function makeMessage(role,text,meta={},identity={}){
    const cleanRole=["user","assistant","system"].includes(role)?role:"system";
    const cleanText=String(text||"").trim();
    if(!cleanText)return null;
    return Object.freeze({
      id:String(identity.id||globalThis.crypto?.randomUUID?.()||`msg-${Date.now()}-${Math.random().toString(16).slice(2)}`),
      role:cleanRole,
      text:cleanText,
      at:String(identity.at||new Date().toISOString()),
      sequence:Number(identity.sequence||nextSequence()),
      thread_id:String(identity.thread_id||DEFAULT_THREAD_ID),
      meta:Object.freeze({...(meta||{})})
    });
  }

  function addToActiveWindow(message){
    messages.push(message);
    if(messages.length>ACTIVE_WINDOW_MESSAGES)messages.splice(0,messages.length-ACTIVE_WINDOW_MESSAGES);
  }

  function addToFafaWindow(message){
    fafaMessages.push(message);
    if(fafaMessages.length>ACTIVE_WINDOW_MESSAGES)fafaMessages.splice(0,fafaMessages.length-ACTIVE_WINDOW_MESSAGES);
  }

  function aadBytes(record){
    return new TextEncoder().encode([
      record.owner_id,record.message_id,record.role,record.created_at,String(record.sequence),record.thread_id,String(record.schema_version)
    ].join("|"));
  }

  async function contentHash(message){
    const normalized=`${message.role}\n${message.at}\n${String(message.text||"").trim().replace(/\s+/g," ")}`;
    const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(normalized));
    return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,"0")).join("");
  }

  async function encryptedRecordForMessage(message,ownerId,key){
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const record={
      id:`${ownerId}:${message.id}`,
      message_id:message.id,
      owner_id:ownerId,
      thread_id:message.thread_id,
      role:message.role,
      created_at:message.at,
      sequence:message.sequence,
      schema_version:SCHEMA_VERSION,
      content_hash:await contentHash(message),
      iv,
      ciphertext:null
    };
    const payload=new TextEncoder().encode(JSON.stringify({text:message.text,meta:message.meta||{}}));
    record.ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aadBytes(record)},key,payload);
    return record;
  }

  async function persistMessage(message,capturedScope){
    if(!capturedScope?.persistent||!capturedScope.ownerId)return false;
    const key=await getOrCreateAccountKey(capturedScope.ownerId);
    const record=await encryptedRecordForMessage(message,capturedScope.ownerId,key);
    const db=await openDB();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readwrite");
        tx.objectStore(MESSAGE_STORE).put(record);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error("Conversation Vault gagal menyimpan pesan."));
        tx.onabort=()=>reject(tx.error||new Error("Conversation Vault dibatalkan."));
      });
    }finally{db.close();}
    if(personalMemoryCache.ownerId===capturedScope.ownerId&&Array.isArray(personalMemoryCache.messages)){
      if(!personalMemoryCache.messages.some((item)=>String(item.id)===String(message.id)))personalMemoryCache.messages.push(message);
      if(personalMemoryCache.messages.length>LONGITUDINAL_MAX_MESSAGES)personalMemoryCache.messages.splice(0,personalMemoryCache.messages.length-LONGITUDINAL_MAX_MESSAGES);
      personalMemoryCache.bundle=null;
    }
    return true;
  }

  function queuePersistence(message,capturedScope){
    if(!capturedScope?.persistent)return;
    persistenceQueue=persistenceQueue
      .then(()=>persistMessage(message,capturedScope))
      .then(()=>{lastPersistenceError=null;})
      .catch((error)=>{
        lastPersistenceError=error||new Error("Conversation Vault gagal menyimpan pesan.");
        console.error("[ACMS Conversation Vault]",lastPersistenceError);
      });
  }

  function appendMessage(role,text,meta={},persona=activePersona){
    const p=pid(persona);
    if(p==="fafa"){
      const message=makeMessage(role,text,meta,{thread_id:"fafa-session"});
      if(!message)return null;
      addToFafaWindow(message);
      return message;
    }
    const capturedScope=scope();
    const message=makeMessage(role,text,meta,{thread_id:capturedScope.threadId});
    if(!message)return null;
    addToActiveWindow(message);
    queuePersistence(message,capturedScope);
    return message;
  }

  async function loadRecentRecords(ownerId,threadId,limit=ACTIVE_WINDOW_MESSAGES){
    const db=await openDB();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readonly");
        const index=tx.objectStore(MESSAGE_STORE).index("owner_thread_sequence");
        const range=IDBKeyRange.bound([ownerId,threadId,0],[ownerId,threadId,Number.MAX_SAFE_INTEGER]);
        const req=index.openCursor(range,"prev");
        const found=[];
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor||found.length>=limit){resolve(found.reverse());return;}
          found.push(cursor.value);
          cursor.continue();
        };
        req.onerror=()=>reject(req.error||new Error("Conversation Vault gagal membaca riwayat."));
      });
    }finally{db.close();}
  }

  async function decryptRecord(record,key){
    const plain=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(record.iv),additionalData:aadBytes(record)},key,record.ciphertext);
    const payload=JSON.parse(new TextDecoder().decode(plain));
    return makeMessage(record.role,payload?.text||"",payload?.meta||{},
      {id:record.message_id,at:record.created_at,sequence:record.sequence,thread_id:record.thread_id});
  }

  async function restoreRecent({force=false}={}){
    const capturedScope=scope();
    if(!force&&hydratedScopeKey===capturedScope.key)return getMessages();
    messages.splice(0,messages.length);
    clearPersonalMemoryCache();
    hydratedScopeKey=capturedScope.key;
    if(!capturedScope.persistent)return getMessages();
    const keyRecord=await getKeyRecord(capturedScope.ownerId);
    if(!keyRecord?.key)return getMessages();
    const records=await loadRecentRecords(capturedScope.ownerId,capturedScope.threadId,ACTIVE_WINDOW_MESSAGES);
    const restored=[];
    for(const record of records){
      if(record?.owner_id!==capturedScope.ownerId||record?.thread_id!==capturedScope.threadId)continue;
      try{
        const message=await decryptRecord(record,keyRecord.key);
        if(message)restored.push(message);
      }catch(error){console.error("[ACMS Conversation Vault] Pesan terenkripsi tidak dapat dipulihkan.",error);}
    }
    const current=scope();
    if(current.key!==capturedScope.key||!current.persistent)return getMessages();
    messages.splice(0,messages.length,...restored.slice(-ACTIVE_WINDOW_MESSAGES));
    hydratedScopeKey=capturedScope.key;
    return getMessages();
  }

  function estimatedRecordBytes(record){
    const cipherBytes=Number(record?.ciphertext?.byteLength||0);
    const ivBytes=Number(record?.iv?.byteLength||record?.iv?.length||0);
    const textBytes=[record?.id,record?.message_id,record?.owner_id,record?.thread_id,record?.role,record?.created_at,record?.content_hash]
      .reduce((sum,value)=>sum+new TextEncoder().encode(String(value||"")).byteLength,0);
    return cipherBytes+ivBytes+textBytes+64;
  }

  async function getVaultSummary(){
    const capturedScope=scope();
    if(!capturedScope.authenticated||isDemo())return Object.freeze({authenticated:capturedScope.authenticated,demo:isDemo(),memory_enabled:false,message_count:0,thread_count:0,estimated_bytes:0,oldest_at:"",newest_at:""});
    const db=await openDB();
    try{
      const summary=await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readonly");
        const index=tx.objectStore(MESSAGE_STORE).index("owner_sequence");
        const range=IDBKeyRange.bound([capturedScope.ownerId,0],[capturedScope.ownerId,Number.MAX_SAFE_INTEGER]);
        const req=index.openCursor(range,"next");
        let count=0,estimatedBytes=0,oldestAt="",newestAt="";
        const threads=new Set();
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor){resolve({count,estimatedBytes,oldestAt,newestAt,threadCount:threads.size});return;}
          const record=cursor.value;
          count+=1;
          estimatedBytes+=estimatedRecordBytes(record);
          if(record?.thread_id)threads.add(record.thread_id);
          const at=String(record?.created_at||"");
          if(at&&!oldestAt)oldestAt=at;
          if(at)newestAt=at;
          cursor.continue();
        };
        req.onerror=()=>reject(req.error||new Error("Statistik Conversation Vault gagal dibaca."));
      });
      return Object.freeze({
        authenticated:true,
        demo:false,
        memory_enabled:memoryEnabledFor(capturedScope.ownerId),
        message_count:summary.count,
        thread_count:summary.threadCount,
        estimated_bytes:summary.estimatedBytes,
        oldest_at:summary.oldestAt,
        newest_at:summary.newestAt
      });
    }finally{db.close();}
  }

  async function deleteMessagesForOwner(ownerId){
    const db=await openDB();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readwrite");
        const index=tx.objectStore(MESSAGE_STORE).index("owner_sequence");
        const range=IDBKeyRange.bound([ownerId,0],[ownerId,Number.MAX_SAFE_INTEGER]);
        const req=index.openCursor(range,"next");
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor)return;
          cursor.delete();
          cursor.continue();
        };
        req.onerror=()=>reject(req.error||new Error("Conversation Vault gagal menghapus riwayat."));
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error("Conversation Vault gagal menghapus riwayat."));
        tx.onabort=()=>reject(tx.error||new Error("Penghapusan Conversation Vault dibatalkan."));
      });
    }finally{db.close();}
  }

  async function deleteAllForCurrentAccount(){
    const capturedScope=scope();
    if(!capturedScope.authenticated||isDemo())return false;
    await waitForPersistence();
    await deleteMessagesForOwner(capturedScope.ownerId);
    await deleteKeyRecord(capturedScope.ownerId);
    setActiveThreadFor(capturedScope.ownerId,makeThreadId());
    messages.splice(0,messages.length);
    clearPersonalMemoryCache();
    hydratedScopeKey=scope().key;
    lastPersistenceError=null;
    window.dispatchEvent(new CustomEvent("acms:conversation-memory-change",{detail:{action:"delete-all",owner_id:capturedScope.ownerId}}));
    return true;
  }

  async function beginNewConversation({persona="fifi"}={}){
    const p=pid(persona);
    if(p==="fafa"){
      fafaMessages.splice(0,fafaMessages.length);
      providerHistory.fafa=[];
      return getMessages("fafa");
    }
    const capturedScope=scope();
    await waitForPersistence();
    if(capturedScope.authenticated&&!isDemo())setActiveThreadFor(capturedScope.ownerId,makeThreadId());
    messages.splice(0,messages.length);
    providerHistory.fifi=[];
    hydratedScopeKey=scope().key;
    window.dispatchEvent(new CustomEvent("acms:conversation-memory-change",{detail:{action:"new-conversation",owner_id:capturedScope.ownerId||""}}));
    return getMessages("fifi");
  }

  function setMemoryEnabled(enabled){
    const capturedScope=scope();
    if(!capturedScope.authenticated||isDemo())return false;
    const value=Boolean(enabled);
    if(!writeLocal(`${ENABLED_KEY_PREFIX}${capturedScope.ownerId}`,value?"1":"0"))return false;
    if(!value)clearPersonalMemoryCache();
    hydratedScopeKey=scope().key;
    window.dispatchEvent(new CustomEvent("acms:conversation-memory-change",{detail:{action:"toggle",owner_id:capturedScope.ownerId,enabled:value}}));
    return true;
  }


  async function loadAllRecordsForOwner(ownerId){
    const db=await openDB();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readonly");
        const index=tx.objectStore(MESSAGE_STORE).index("owner_sequence");
        const range=IDBKeyRange.bound([ownerId,0],[ownerId,Number.MAX_SAFE_INTEGER]);
        const req=index.openCursor(range,"next");
        const found=[];
        req.onsuccess=()=>{
          const cursor=req.result;
          if(!cursor){resolve(found);return;}
          found.push(cursor.value);
          cursor.continue();
        };
        req.onerror=()=>reject(req.error||new Error("Conversation Vault gagal membaca seluruh riwayat."));
      });
    }finally{db.close();}
  }

  async function loadBoundedRecordsForOwner(ownerId,limit=LONGITUDINAL_MAX_MESSAGES){
    const db=await openDB();
    try{
      return await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readonly"),index=tx.objectStore(MESSAGE_STORE).index("owner_sequence");
        const range=IDBKeyRange.bound([ownerId,0],[ownerId,Number.MAX_SAFE_INTEGER]),req=index.openCursor(range,"prev"),found=[];
        req.onsuccess=()=>{const cursor=req.result;if(!cursor||found.length>=limit){resolve(found.reverse());return;}found.push(cursor.value);cursor.continue();};
        req.onerror=()=>reject(req.error||new Error("Conversation Vault gagal membaca riwayat longitudinal."));
      });
    }finally{db.close();}
  }

  async function exportConversationPayload(){
    const capturedScope=scope();
    if(!capturedScope.authenticated)throw new Error("Login diperlukan untuk mengekspor riwayat percakapan.");
    if(isDemo())throw new Error("Mode Demo tidak memiliki Conversation Vault persisten.");
    await waitForPersistence();
    const records=await loadAllRecordsForOwner(capturedScope.ownerId);
    const keyRecord=records.length?await getKeyRecord(capturedScope.ownerId):null;
    if(records.length&&!keyRecord?.key)throw new Error("Kunci Conversation Vault tidak tersedia. Riwayat terenkripsi tidak dapat diekspor.");
    const exported=[];
    for(const record of records){
      if(record?.owner_id!==capturedScope.ownerId)continue;
      const message=await decryptRecord(record,keyRecord.key);
      if(!message)continue;
      exported.push({
        message_id:message.id,
        thread_id:message.thread_id,
        role:message.role,
        created_at:message.at,
        sequence:message.sequence,
        content_hash:String(record.content_hash||await contentHash(message)),
        text:message.text,
        meta:{...(message.meta||{})}
      });
    }
    return Object.freeze({
      schema:"ACMS_FIFI_CONVERSATION_TXT_V1",
      package_version:1,
      exported_at:new Date().toISOString(),
      owner_id:capturedScope.ownerId,
      message_count:exported.length,
      messages:Object.freeze(exported.map((item)=>Object.freeze(item)))
    });
  }

  function validImportedRole(role){return ["user","assistant","system"].includes(String(role||""));}

  async function normalizeImportedMessage(item,index){
    if(!item||typeof item!=="object")throw new Error(`Pesan impor #${index+1} tidak valid.`);
    const messageId=String(item.message_id||item.id||"").trim();
    const threadId=String(item.thread_id||"").trim();
    const role=String(item.role||"").trim();
    const createdAt=String(item.created_at||item.at||"").trim();
    const text=String(item.text??"").trim();
    const sequence=Number(item.sequence);
    if(!messageId||!threadId||!validImportedRole(role)||!createdAt||!text||!Number.isFinite(sequence)||sequence<=0){
      throw new Error(`Pesan impor #${index+1} memiliki field wajib yang tidak valid.`);
    }
    if(Number.isNaN(Date.parse(createdAt)))throw new Error(`Timestamp pesan impor #${index+1} tidak valid.`);
    const message=makeMessage(role,text,item.meta&&typeof item.meta==="object"?item.meta:{},{id:messageId,at:createdAt,sequence,thread_id:threadId});
    if(!message)throw new Error(`Pesan impor #${index+1} kosong.`);
    const computedHash=await contentHash(message);
    const suppliedHash=String(item.content_hash||"").trim().toLowerCase();
    if(suppliedHash&&suppliedHash!==computedHash)throw new Error(`Integritas pesan impor #${index+1} tidak cocok.`);
    return {message,content_hash:computedHash};
  }

  async function importConversationPayload(payload,{mode="merge"}={}){
    const capturedScope=scope();
    if(!capturedScope.authenticated)throw new Error("Login diperlukan untuk mengimpor riwayat percakapan.");
    if(isDemo())throw new Error("Mode Demo tidak menerima impor Conversation Vault.");
    if(!payload||payload.schema!=="ACMS_FIFI_CONVERSATION_TXT_V1"||Number(payload.package_version)!==1||!Array.isArray(payload.messages))throw new Error("Format TXT Riwayat Percakapan Fifi tidak dikenali.");
    if(String(payload.owner_id||"").trim()!==capturedScope.ownerId)throw new Error("File riwayat ini berasal dari akun ACMS yang berbeda.");
    const normalizedMode=String(mode||"merge").toLowerCase();
    if(!["merge","replace"].includes(normalizedMode))throw new Error("Mode impor tidak valid.");

    await waitForPersistence();
    const incoming=[];
    const incomingIds=new Map();
    const incomingHashes=new Map();
    let duplicateInsideFile=0;
    let conflictInsideFile=0;
    for(let index=0;index<payload.messages.length;index+=1){
      const normalized=await normalizeImportedMessage(payload.messages[index],index);
      const id=normalized.message.id;
      const hash=normalized.content_hash;
      if(incomingIds.has(id)){
        if(incomingIds.get(id)===hash)duplicateInsideFile+=1; else conflictInsideFile+=1;
        continue;
      }
      if(incomingHashes.has(hash)){duplicateInsideFile+=1;continue;}
      incomingIds.set(id,hash);
      incomingHashes.set(hash,id);
      incoming.push(normalized);
    }

    const existingRecords=await loadAllRecordsForOwner(capturedScope.ownerId);
    const existingById=new Map(existingRecords.map((record)=>[String(record.message_id||""),String(record.content_hash||"")]));
    const existingByHash=new Map(existingRecords.map((record)=>[String(record.content_hash||""),String(record.message_id||"")]));
    const accepted=[];
    let duplicates=duplicateInsideFile;
    let conflicts=conflictInsideFile;
    for(const item of incoming){
      const id=item.message.id,hash=item.content_hash;
      if(normalizedMode==="merge"&&existingById.has(id)){
        if(existingById.get(id)===hash)duplicates+=1; else conflicts+=1;
        continue;
      }
      if(normalizedMode==="merge"&&existingByHash.has(hash)){duplicates+=1;continue;}
      accepted.push(item);
    }

    const key=await getOrCreateAccountKey(capturedScope.ownerId);
    const encrypted=[];
    for(const item of accepted)encrypted.push(await encryptedRecordForMessage(item.message,capturedScope.ownerId,key));

    const db=await openDB();
    try{
      await new Promise((resolve,reject)=>{
        const tx=db.transaction(MESSAGE_STORE,"readwrite");
        const store=tx.objectStore(MESSAGE_STORE);
        if(normalizedMode==="replace"){
          for(const record of existingRecords)store.delete(record.id);
        }
        for(const record of encrypted)store.put(record);
        tx.oncomplete=()=>resolve();
        tx.onerror=()=>reject(tx.error||new Error("Impor Conversation Vault gagal disimpan."));
        tx.onabort=()=>reject(tx.error||new Error("Impor Conversation Vault dibatalkan."));
      });
    }finally{db.close();}

    const allImported=normalizedMode==="replace"?incoming:accepted;
    const latest=allImported.slice().sort((a,b)=>a.message.sequence-b.message.sequence).at(-1);
    if(latest?.message?.thread_id)setActiveThreadFor(capturedScope.ownerId,latest.message.thread_id);
    messages.splice(0,messages.length);
    hydratedScopeKey="";
    clearPersonalMemoryCache();
    await restoreRecent({force:true});
    window.dispatchEvent(new CustomEvent("acms:conversation-memory-change",{detail:{action:"import",owner_id:capturedScope.ownerId,mode:normalizedMode,added:encrypted.length,duplicates,conflicts}}));
    return Object.freeze({
      mode:normalizedMode,
      imported:encrypted.length,
      duplicates,
      conflicts,
      source_messages:payload.messages.length,
      current_messages:(await getVaultSummary()).message_count
    });
  }

  function personalEchoEligibleUser(message){
    if(!message||message.role!=="user")return false;
    const meta=message.meta&&typeof message.meta==="object"?message.meta:{};
    if(meta.personal_memory_control||meta.personal_taught||meta.memory_command)return false;
    const plan=meta.language_plan&&typeof meta.language_plan==="object"?meta.language_plan:null;
    if(!plan)return true;
    const domain=String(plan.domain||"GENERAL").toUpperCase();
    const mode=String(plan.mode||"CONVERSATIONAL").toUpperCase();
    return domain==="GENERAL"&&["CONVERSATIONAL","READ","EXPLAIN"].includes(mode);
  }

  function makePersonalPair(kind,prompt,reply,extra={}){
    const promptText=String(prompt||"").trim(),replyText=String(reply||"").trim();
    if(!promptText||!replyText)return null;
    return Object.freeze({
      id:String(extra.id||`${kind}:${extra.prompt_message_id||""}:${extra.reply_message_id||""}`),
      kind:String(kind||"conversation"), prompt_text:promptText, reply_text:replyText,
      prompt_message_id:String(extra.prompt_message_id||""), reply_message_id:String(extra.reply_message_id||""),
      thread_id:String(extra.thread_id||""), prompt_at:String(extra.prompt_at||""), reply_at:String(extra.reply_at||""),
      taught_at:String(extra.taught_at||""), source:String(extra.source||"conversation-vault")
    });
  }

  async function getPersonalConversationMemory(persona="fifi"){
    if(pid(persona)!=="fifi")return Object.freeze({authenticated:Boolean(currentOwnerId()),demo:isDemo(),taught_pairs:Object.freeze([]),conversation_pairs:Object.freeze([]),persona:"fafa",isolated:true});
    const capturedScope=scope();
    if(!capturedScope.authenticated||isDemo()||!capturedScope.memoryEnabled)return Object.freeze({authenticated:capturedScope.authenticated,demo:isDemo(),memory_enabled:capturedScope.memoryEnabled,taught_pairs:Object.freeze([]),conversation_pairs:Object.freeze([]),persona:"fifi"});
    await waitForPersistence();
    if(personalMemoryCache.ownerId===capturedScope.ownerId&&personalMemoryCache.bundle)return personalMemoryCache.bundle;
    let decrypted=personalMemoryCache.ownerId===capturedScope.ownerId&&Array.isArray(personalMemoryCache.messages)?personalMemoryCache.messages:null;
    if(!decrypted){
      const records=await loadBoundedRecordsForOwner(capturedScope.ownerId,LONGITUDINAL_MAX_MESSAGES);
      if(!records.length)return Object.freeze({authenticated:true,demo:false,memory_enabled:true,taught_pairs:Object.freeze([]),conversation_pairs:Object.freeze([]),persona:"fifi",scanned_messages:0,bounded:true});
      const keyRecord=await getKeyRecord(capturedScope.ownerId);
      if(!keyRecord?.key)return Object.freeze({authenticated:true,demo:false,memory_enabled:true,taught_pairs:Object.freeze([]),conversation_pairs:Object.freeze([]),persona:"fifi",scanned_messages:0,bounded:true});
      decrypted=[];
      for(const record of records){
        if(record?.owner_id!==capturedScope.ownerId)continue;
        try{const message=await decryptRecord(record,keyRecord.key);if(message)decrypted.push(message);}catch(_){/* damaged row stays isolated */}
      }
      if(scope().ownerId!==capturedScope.ownerId)return Object.freeze({authenticated:false,demo:isDemo(),taught_pairs:Object.freeze([]),conversation_pairs:Object.freeze([]),persona:"fifi",account_changed:true});
      personalMemoryCache={ownerId:capturedScope.ownerId,messages:decrypted,bundle:null};
    }
    decrypted.sort((a,b)=>Number(a.sequence||0)-Number(b.sequence||0)||String(a.at||"").localeCompare(String(b.at||"")));

    const taught=[];
    for(const message of decrypted){
      const t=message?.meta?.personal_taught;
      if(message?.role!=="user"||!t||typeof t!=="object")continue;
      const pair=makePersonalPair("taught",t.prompt,t.reply,{
        id:`taught:${message.id}`,prompt_message_id:String(t.prompt_message_id||""),reply_message_id:message.id,
        thread_id:message.thread_id,prompt_at:String(t.prompt_at||""),reply_at:message.at,taught_at:String(t.taught_at||message.at),source:"user-taught-conversation-memory"
      });
      if(pair)taught.push(pair);
    }

    const byThread=new Map();
    for(const message of decrypted){
      const thread=String(message.thread_id||DEFAULT_THREAD_ID);
      if(!byThread.has(thread))byThread.set(thread,[]);
      byThread.get(thread).push(message);
    }
    const conversation=[];
    for(const [thread,items] of byThread){
      for(let i=0;i<items.length;i+=1){
        const prompt=items[i];
        if(!personalEchoEligibleUser(prompt))continue;
        let reply=null;
        for(let j=i+1;j<items.length;j+=1){
          const candidate=items[j];
          if(candidate.role==="user")break;
          if(candidate.role!=="assistant")continue;
          if(candidate?.meta?.personal_memory_control)break;
          reply=candidate;break;
        }
        if(!reply)continue;
        const pair=makePersonalPair("conversation",prompt.text,reply.text,{
          id:`conversation:${prompt.id}:${reply.id}`,prompt_message_id:prompt.id,reply_message_id:reply.id,thread_id:thread,prompt_at:prompt.at,reply_at:reply.at,source:"personal-conversation-echo"
        });
        if(pair)conversation.push(pair);
      }
    }
    const result=Object.freeze({authenticated:true,demo:false,memory_enabled:true,taught_pairs:Object.freeze(taught),conversation_pairs:Object.freeze(conversation),persona:"fifi",scanned_messages:decrypted.length,bounded:true,max_scanned_messages:LONGITUDINAL_MAX_MESSAGES});
    personalMemoryCache.bundle=result;
    return result;
  }

  function getMessages(persona="fifi"){return Object.freeze((pid(persona)==="fafa"?fafaMessages:messages).slice());}

  // M3B: clearSession hanya membersihkan plaintext working window/provider history; persistent Fifi Vault tetap utuh.
  function clearSession({persona=activePersona,all=false}={}){
    if(all||pid(persona)==="fifi"){messages.splice(0,messages.length);providerHistory.fifi=[];hydratedScopeKey=scope().key;}
    if(all||pid(persona)==="fafa"){fafaMessages.splice(0,fafaMessages.length);providerHistory.fafa=[];}
  }

  // Pergantian session/account/demo membersihkan plaintext runtime tanpa menghapus ciphertext Fifi.
  function resetRuntime({all=true}={}){
    messages.splice(0,messages.length);providerHistory.fifi=[];hydratedScopeKey="";
    clearPersonalMemoryCache();
    if(all){fafaMessages.splice(0,fafaMessages.length);providerHistory.fafa=[];}
  }

  async function waitForPersistence(){await persistenceQueue;return !lastPersistenceError;}

  window.ACMSCompanionChatStore=Object.freeze({
    version:VERSION,
    appendMessage,getMessages,restoreRecent,clearSession,resetRuntime,waitForPersistence,
    beginNewConversation,getVaultSummary,deleteAllForCurrentAccount,setMemoryEnabled,
    exportConversationPayload,importConversationPayload,getPersonalConversationMemory,
    getProviderHistory,setProviderHistory,
    isMemoryEnabled:()=>scope().memoryEnabled,
    getActiveThreadId:()=>scope().threadId,
    getPersona:()=>activePersona,setPersona:(value)=>{activePersona=pid(value);return activePersona;},
    getSessionCounts:()=>Object.freeze({fifi:messages.length,fafa:fafaMessages.length}),
    getPersistenceStatus:(persona="fifi")=>{
      if(pid(persona)==="fafa")return Object.freeze({authenticated:Boolean(currentOwnerId()),persistent:false,memory_enabled:false,demo:isDemo(),encrypted:false,database:"session-only",active_thread_id:"fafa-session",active_window_limit:ACTIVE_WINDOW_MESSAGES,secondary_local_backup:false,error:""});
      const current=scope();
      return Object.freeze({
        authenticated:current.authenticated,
        persistent:current.persistent,
        memory_enabled:current.memoryEnabled,
        demo:isDemo(),
        encrypted:true,
        database:DB_NAME,
        active_thread_id:current.threadId,
        active_window_limit:ACTIVE_WINDOW_MESSAGES,
        secondary_local_backup:false,
        fafa_persistence:false,
        error:lastPersistenceError?String(lastPersistenceError.message||lastPersistenceError):""
      });
    }
  });
})();
