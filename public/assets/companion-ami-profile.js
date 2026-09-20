(() => {
  "use strict";

  const VERSION="ami-local-001-r1";
  const SCHEMA="acms-ami-private-health-profile-v1";
  const DB_NAME="ACMS_AMI_PRIVATE_HEALTH_PROFILE_V1";
  const DB_VERSION=1;
  const KEY_STORE="keys";
  const PROFILE_STORE="profiles";
  const OPTIONAL_NUMBERS=Object.freeze({
    systolic_bp:Object.freeze({min:40,max:300}),
    diastolic_bp:Object.freeze({min:20,max:200}),
    total_cholesterol:Object.freeze({min:1,max:1000}),
    ldl:Object.freeze({min:0,max:1000}),
    hdl:Object.freeze({min:1,max:300}),
    triglycerides:Object.freeze({min:1,max:2000})
  });
  const PERSISTENCE_CONTRACT=Object.freeze({
    database:DB_NAME,
    encrypted:true,
    algorithm:"AES-GCM",
    account_scoped:true,
    local_only:true,
    plaintext_local_storage:false,
    server_copy:false
  });

  function engine(){return window.ACMSCompanionAmiWellnessEngine;}
  function profileError(code,message,field=""){
    const error=new Error(message);error.code=code;if(field)error.field=field;return error;
  }
  function currentOwnerId(){
    const ownerId=String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||"").trim();
    if(!ownerId)throw profileError("AUTH_REQUIRED","Login diperlukan untuk menyimpan Health Profile.");
    if(window.ACMS_APP_BRIDGE?.isDemoMode?.())throw profileError("DEMO_RESTRICTION","Health Profile pribadi tidak disimpan pada Mode Demo.");
    return ownerId;
  }
  function recordId(ownerId){return`health-profile:${ownerId}`;}
  function ensureOwner(ownerId){if(currentOwnerId()!==ownerId)throw profileError("ACCOUNT_CHANGED","Akun berubah saat Health Profile diproses.");}
  function optionalNumber(source,field,limits){
    const raw=source?.[field];if(raw===null||raw===undefined||String(raw).trim()==="")return null;
    const value=Number(raw);
    if(!Number.isFinite(value)||value<limits.min||value>limits.max)throw profileError("INVALID_PROFILE",`${field} harus angka finite dalam rentang ${limits.min}–${limits.max}.`,field);
    return value;
  }
  function optionalDate(value){
    if(value===null||value===undefined||String(value).trim()==="")return null;
    const clean=String(value).trim(),match=/^(\d{4})-(\d{2})-(\d{2})$/.exec(clean);
    if(!match)throw profileError("INVALID_PROFILE","Tanggal pemeriksaan harus berformat YYYY-MM-DD.","examination_date");
    const date=new Date(Date.UTC(Number(match[1]),Number(match[2])-1,Number(match[3]),12));
    if(date.getUTCFullYear()!==Number(match[1])||date.getUTCMonth()!==Number(match[2])-1||date.getUTCDate()!==Number(match[3]))throw profileError("INVALID_PROFILE","Tanggal pemeriksaan tidak valid.","examination_date");
    return clean;
  }
  function normalizeProfile(input){
    if(!engine()?.validateCore)throw profileError("ENGINE_UNAVAILABLE","Wellness Engine lokal belum tersedia.");
    const core=engine().validateCore(input),records={},optionalSource={...(input?.records||{}),...(input||{})};
    for(const [field,limits] of Object.entries(OPTIONAL_NUMBERS))records[field]=optionalNumber(optionalSource,field,limits);
    records.examination_date=optionalDate(optionalSource.examination_date);
    return Object.freeze({
      schema:SCHEMA,
      age:core.age,
      sex:core.sex,
      weight_kg:core.weight_kg,
      height_cm:core.height_cm,
      activity_level:core.activity_level,
      records:Object.freeze(records)
    });
  }
  function openDB(){
    return new Promise((resolve,reject)=>{
      if(!window.indexedDB)return reject(profileError("STORAGE_UNAVAILABLE","IndexedDB tidak tersedia untuk Health Profile."));
      const request=indexedDB.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded=()=>{
        const db=request.result;
        if(!db.objectStoreNames.contains(KEY_STORE))db.createObjectStore(KEY_STORE,{keyPath:"owner_id"});
        if(!db.objectStoreNames.contains(PROFILE_STORE))db.createObjectStore(PROFILE_STORE,{keyPath:"id"});
      };
      request.onsuccess=()=>resolve(request.result);
      request.onerror=()=>reject(request.error||profileError("STORAGE_UNAVAILABLE","Penyimpanan Health Profile gagal dibuka."));
    });
  }
  async function getRecord(storeName,id){
    const db=await openDB();
    try{return await new Promise((resolve,reject)=>{
      const request=db.transaction(storeName,"readonly").objectStore(storeName).get(id);
      request.onsuccess=()=>resolve(request.result||null);
      request.onerror=()=>reject(request.error||profileError("STORAGE_READ_FAILED","Health Profile gagal dibaca."));
    });}finally{db.close();}
  }
  async function putRecord(storeName,record){
    const db=await openDB();
    try{await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,"readwrite");tx.objectStore(storeName).put(record);
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||profileError("STORAGE_WRITE_FAILED","Health Profile gagal disimpan."));
      tx.onabort=()=>reject(tx.error||profileError("STORAGE_WRITE_FAILED","Penyimpanan Health Profile dibatalkan."));
    });}finally{db.close();}
  }
  async function deleteRecord(storeName,id){
    const db=await openDB();
    try{await new Promise((resolve,reject)=>{
      const tx=db.transaction(storeName,"readwrite");tx.objectStore(storeName).delete(id);
      tx.oncomplete=()=>resolve();
      tx.onerror=()=>reject(tx.error||profileError("STORAGE_WRITE_FAILED","Health Profile gagal dihapus."));
      tx.onabort=()=>reject(tx.error||profileError("STORAGE_WRITE_FAILED","Penghapusan Health Profile dibatalkan."));
    });}finally{db.close();}
  }
  async function getOrCreateKey(ownerId){
    const existing=await getRecord(KEY_STORE,ownerId);if(existing?.key)return existing.key;
    if(!globalThis.crypto?.subtle)throw profileError("CRYPTO_UNAVAILABLE","Web Crypto tidak tersedia untuk Health Profile.");
    const key=await crypto.subtle.generateKey({name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
    ensureOwner(ownerId);
    await putRecord(KEY_STORE,{owner_id:ownerId,key,created_at:new Date().toISOString(),schema_version:1});
    return key;
  }
  function aad(ownerId,id){return new TextEncoder().encode(`${SCHEMA}|${ownerId}|${id}|1`);}
  async function save(input){
    const ownerId=currentOwnerId(),id=recordId(ownerId),profile=normalizeProfile(input),key=await getOrCreateKey(ownerId);
    ensureOwner(ownerId);
    const iv=crypto.getRandomValues(new Uint8Array(12));
    const plaintext=new TextEncoder().encode(JSON.stringify(profile));
    const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv,additionalData:aad(ownerId,id)},key,plaintext);
    ensureOwner(ownerId);
    await putRecord(PROFILE_STORE,{id,owner_id:ownerId,schema_version:1,iv,ciphertext,updated_at:new Date().toISOString()});
    ensureOwner(ownerId);
    window.dispatchEvent(new CustomEvent("acms:ami-profile-change",{detail:{owner_id:ownerId,status:"saved"}}));
    return Object.freeze({saved:true,encrypted:true,owner_id:ownerId});
  }
  async function load(){
    const ownerId=currentOwnerId(),id=recordId(ownerId),record=await getRecord(PROFILE_STORE,id);
    ensureOwner(ownerId);
    if(!record)return null;
    if(record.owner_id!==ownerId||record.id!==id||!record.iv||!record.ciphertext)throw profileError("PROFILE_INVALID","Health Profile terenkripsi tidak valid.");
    const keyRecord=await getRecord(KEY_STORE,ownerId);ensureOwner(ownerId);
    if(!keyRecord?.key)throw profileError("KEY_UNAVAILABLE","Kunci Health Profile tidak tersedia pada perangkat ini.");
    const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv:new Uint8Array(record.iv),additionalData:aad(ownerId,id)},keyRecord.key,record.ciphertext);
    ensureOwner(ownerId);
    const profile=JSON.parse(new TextDecoder().decode(plaintext));
    if(profile?.schema!==SCHEMA)throw profileError("PROFILE_INVALID","Schema Health Profile tidak didukung.");
    return normalizeProfile({...profile,...(profile.records||{})});
  }
  async function clear(){
    const ownerId=currentOwnerId();await deleteRecord(PROFILE_STORE,recordId(ownerId));ensureOwner(ownerId);
    window.dispatchEvent(new CustomEvent("acms:ami-profile-change",{detail:{owner_id:ownerId,status:"empty"}}));
    return true;
  }
  async function getStatus(){
    let ownerId;try{ownerId=currentOwnerId();}catch(_){return Object.freeze({authenticated:false,ready:false,encrypted:false});}
    const record=await getRecord(PROFILE_STORE,recordId(ownerId)).catch(()=>null);
    return Object.freeze({authenticated:true,ready:Boolean(record?.ciphertext&&record?.owner_id===ownerId),encrypted:Boolean(record?.ciphertext),owner_id:ownerId});
  }

  window.ACMSCompanionAmiProfile=Object.freeze({
    version:VERSION,
    schema:SCHEMA,
    persistenceContract:PERSISTENCE_CONTRACT,
    normalizeProfile,
    save,
    load,
    clear,
    getStatus
  });
})();
