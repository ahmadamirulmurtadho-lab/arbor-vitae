(() => {
  "use strict";

  const VERSION = "rc35m-r2";
  const DB_NAME = "ACMS_COMPANION_MEMORY_DB_V1";
  const DB_VERSION = 1;
  const STORE = "secure";
  const KEY_ID = "device-key";
  const BUNDLE_PREFIX = "canonical-bundle:";
  let cachedBundle = null;
  let cachedOwnerId = "";

  function currentOwnerId() {
    const id = String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || "").trim();
    if (!id) throw Object.assign(new Error("Login diperlukan untuk mengakses Memory Vault."), { code:"AUTH_REQUIRED" });
    return id;
  }
  function bundleId(ownerId=currentOwnerId()) { return `${BUNDLE_PREFIX}${ownerId}`; }

  function openDB() {
    return new Promise((resolve,reject) => {
      const request = indexedDB.open(DB_NAME,DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE,{ keyPath:"id" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("IndexedDB memory store gagal dibuka."));
    });
  }

  async function txGet(id) {
    const db = await openDB();
    try {
      return await new Promise((resolve,reject) => {
        const tx = db.transaction(STORE,"readonly");
        const req = tx.objectStore(STORE).get(id);
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error || new Error("Memory store gagal dibaca."));
      });
    } finally { db.close(); }
  }

  async function txPut(record) {
    const db = await openDB();
    try {
      await new Promise((resolve,reject) => {
        const tx = db.transaction(STORE,"readwrite");
        tx.objectStore(STORE).put(record);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("Memory store gagal disimpan."));
        tx.onabort = () => reject(tx.error || new Error("Memory store dibatalkan."));
      });
    } finally { db.close(); }
  }

  async function txDelete(id) {
    const db = await openDB();
    try {
      await new Promise((resolve,reject) => {
        const tx = db.transaction(STORE,"readwrite");
        tx.objectStore(STORE).delete(id);
        tx.oncomplete = () => resolve();
        tx.onerror = () => reject(tx.error || new Error("Memory store gagal dihapus."));
      });
    } finally { db.close(); }
  }

  async function getOrCreateDeviceKey() {
    const existing = await txGet(KEY_ID);
    if (existing?.key) return existing.key;
    if (!globalThis.crypto?.subtle) throw new Error("Web Crypto tidak tersedia untuk Memory Vault.");
    const key = await crypto.subtle.generateKey({ name:"AES-GCM", length:256 }, false, ["encrypt","decrypt"]);
    await txPut({ id:KEY_ID, key, created_at:new Date().toISOString() });
    return key;
  }

  function summaryOf(bundle,ownerId) {
    const pairs = Array.isArray(bundle?.pairs) ? bundle.pairs : [];
    return Object.freeze({
      schema:String(bundle?.schema || ""),
      bundle_version:String(bundle?.bundle_version || ""),
      bundle_sha256:String(bundle?.bundle_sha256 || ""),
      source_count:Array.isArray(bundle?.sources) ? bundle.sources.length : 0,
      pair_count:pairs.length,
      fifi_pairs:pairs.filter((item)=>item?.persona === "fifi").length,
      fafa_pairs:pairs.filter((item)=>item?.persona === "fafa").length,
      owner_id:String(ownerId),
      imported_at:new Date().toISOString()
    });
  }

  async function saveBundle(bundle) {
    if (!bundle || bundle.schema !== "acms-companion-canonical-memory-v1") throw new Error("Schema memory bundle tidak didukung.");
    const ownerId=currentOwnerId();
    const key = await getOrCreateDeviceKey();
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const encoded = new TextEncoder().encode(JSON.stringify(bundle));
    const ciphertext = await crypto.subtle.encrypt({ name:"AES-GCM", iv }, key, encoded);
    const summary = summaryOf(bundle,ownerId);
    await txPut({ id:bundleId(ownerId), owner_id:ownerId, iv, ciphertext, summary, updated_at:new Date().toISOString() });
    cachedBundle = bundle; cachedOwnerId=ownerId;
    window.dispatchEvent(new CustomEvent("acms:companion-memory-change",{ detail:{ status:"ready", summary } }));
    return summary;
  }

  async function loadBundle({ force = false } = {}) {
    const ownerId=currentOwnerId();
    if (cachedBundle && cachedOwnerId===ownerId && !force) return cachedBundle;
    cachedBundle=null; cachedOwnerId="";
    const record = await txGet(bundleId(ownerId));
    if (!record?.ciphertext || !record?.iv || record?.owner_id!==ownerId) return null;
    const keyRecord = await txGet(KEY_ID);
    if (!keyRecord?.key) throw new Error("Memory Vault key tidak tersedia pada perangkat ini.");
    const plain = await crypto.subtle.decrypt({ name:"AES-GCM", iv:new Uint8Array(record.iv) }, keyRecord.key, record.ciphertext);
    const bundle = JSON.parse(new TextDecoder().decode(plain));
    if (bundle?.schema !== "acms-companion-canonical-memory-v1") throw new Error("Memory bundle terenkripsi tidak valid.");
    cachedBundle = bundle; cachedOwnerId=ownerId;
    return bundle;
  }

  async function getStatus() {
    let ownerId;
    try { ownerId=currentOwnerId(); } catch (_) { return Object.freeze({ ready:false, encrypted:false, authenticated:false, summary:null }); }
    const record = await txGet(bundleId(ownerId)).catch(()=>null);
    return Object.freeze({ ready:Boolean(record?.summary && record?.owner_id===ownerId), encrypted:Boolean(record?.ciphertext), authenticated:true, owner_id:ownerId, summary:record?.summary || null });
  }

  async function clear() {
    const ownerId=currentOwnerId();
    if(cachedOwnerId===ownerId){ cachedBundle = null; cachedOwnerId=""; }
    await txDelete(bundleId(ownerId));
    window.dispatchEvent(new CustomEvent("acms:companion-memory-change",{ detail:{ status:"empty", owner_id:ownerId } }));
  }

  function clearRuntimeCache(){ cachedBundle=null; cachedOwnerId=""; }
  window.addEventListener("acms:session-change",clearRuntimeCache);

  window.ACMSCompanionMemoryStore = Object.freeze({
    version:VERSION,
    saveBundle,
    loadBundle,
    getStatus,
    clear
  });
})();
