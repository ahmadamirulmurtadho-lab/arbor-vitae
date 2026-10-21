(() => {
  'use strict';
  // Historical Vault compatibility; native Focus Notes still require encrypted columns.
  const META = 'acms.trusted-device.meta.v1';
  const encoder = new TextEncoder(), decoder = new TextDecoder();
  let owner = null, key = null, epoch = 0, unlockFlight = null;
  const bytes = value => Uint8Array.from(atob(value), c => c.charCodeAt(0));
  const meta = () => { try { return JSON.parse(localStorage.getItem(META)) || null; } catch { return null; } };
  const decrypt = async (candidate, iv, ciphertext, aad) => crypto.subtle.decrypt({ name: 'AES-GCM', iv: bytes(iv), additionalData: encoder.encode(aad), tagLength: 128 }, candidate, bytes(ciphertext));
  async function storedKey(id) {
    if (indexedDB.databases && !(await indexedDB.databases()).some(db => db.name === 'ACMS_TRUSTED_DEVICE_V1')) return null;
    return new Promise((resolve, reject) => {
      const request = indexedDB.open('ACMS_TRUSTED_DEVICE_V1');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains('vault_keys')) { db.close(); resolve(null); return; }
        const read = db.transaction('vault_keys').objectStore('vault_keys').get(id);
        read.onsuccess = () => { db.close(); resolve(read.result || null); };
        read.onerror = () => { db.close(); reject(read.error); };
      };
    });
  }
  async function loadKey(client, user) {
    if (owner !== user?.id) { key = null; epoch++; }
    owner = user?.id || null;
    if (!owner || key) return Boolean(owner);
    const account = owner, serial = epoch;
    const candidates = [async () => { const saved = sessionStorage.getItem('acms_owner_blind_dek_v1:' + account); return saved ? bytes(saved) : null; }, async () => { const record = await storedKey(account); return record ? new Uint8Array(await decrypt(record.wrappingKey, record.iv, record.wrappedDek, `ACMS|TRUSTED-DEVICE|v1|${account}`)) : null; }];
    for (const load of candidates) {
      let raw;
      try {
        raw = await load(); if (!raw) continue;
        const candidate = await crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt','decrypt']);
        const result = await client.rawRestRequest('acms_privacy_vaults', { query: { select: '*', user_id: 'eq.' + account, limit: '1' } });
        const record = result.data?.[0];
        if (record && decoder.decode(await decrypt(candidate, record.verification_iv, record.verification_ciphertext, `ACMS|VAULT-VERIFY|v1|${account}`)) === 'ACMS-VAULT-OK:' + account && owner === account && epoch === serial) { key = candidate; break; }
      } catch { /* Retain historical keys and try the other existing key. */ }
      finally { raw?.fill(0); }
    }
    return Boolean(key);
  }
  function unlock(client,user){
    const account=user?.id;
    if(unlockFlight?.account===account&&unlockFlight.epoch===epoch)return unlockFlight.promise;
    const flight={account};
    flight.promise=loadKey(client,user).finally(()=>{if(unlockFlight===flight)unlockFlight=null;});
    flight.epoch=epoch;unlockFlight=flight;return flight.promise;
  }
  async function unlockWithRecoveryKey(client,user,value){
    const account=user?.id,serial=epoch,current=()=>window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id;
    const clean=String(value||'').replace(/[\s-]/g,'');
    if(!account||current()!==account||!/^[0-9a-f]{64}$/i.test(clean))throw Object.assign(Error('Recovery Key belum dapat diverifikasi.'),{code:'VAULT_RECOVERY_REJECTED'});
    let raw,dek;
    try{
      const result=await client.rawRestRequest('acms_privacy_vaults',{query:{select:'user_id,recovery_wrap_iv,wrapped_dek_recovery,verification_iv,verification_ciphertext',user_id:'eq.'+account,limit:'1'}});
      const record=result.data?.[0];
      if(!record||record.user_id!==account)throw Error('VAULT_RECORD_UNAVAILABLE');
      raw=Uint8Array.from(clean.match(/../g),part=>parseInt(part,16));
      const wrapping=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['decrypt']);
      dek=new Uint8Array(await decrypt(wrapping,record.recovery_wrap_iv,record.wrapped_dek_recovery,`ACMS|WRAP-RECOVERY|v1|${account}`));
      const candidate=await crypto.subtle.importKey('raw',dek,'AES-GCM',false,['encrypt','decrypt']);
      const proof=decoder.decode(await decrypt(candidate,record.verification_iv,record.verification_ciphertext,`ACMS|VAULT-VERIFY|v1|${account}`));
      if(proof!=='ACMS-VAULT-OK:'+account||current()!==account||serial!==epoch)throw Error('VAULT_PROOF_REJECTED');
      epoch++;owner=account;key=candidate;
      return true;
    }catch{throw Object.assign(Error('Recovery Key lama belum dapat membuka catatan akun ini. Periksa kunci dan koneksi Anda.'),{code:'VAULT_RECOVERY_REJECTED'});}
    finally{raw?.fill(0);dek?.fill(0);}
  }
  async function field(table, name, packed) {
    if(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id&&window.ACMS_APP_BRIDGE.getCurrentUser().id!==owner)throw Object.assign(Error('Identitas kunci catatan berubah.'),{code:'LEGACY_KEY_UNAVAILABLE'});
    if (!key) throw Object.assign(Error('Data lama masih terenkripsi dan kuncinya tidak tersedia di browser ini. Buka pada browser yang pernah digunakan; data asal tetap tersimpan. Hubungi administrator jika browser tersebut tidak tersedia.'), { code: 'LEGACY_KEY_UNAVAILABLE' });
    const parts = String(packed).split('.');
    if (parts.length !== 3 || parts[0] !== 'v1') throw Error('Format data lama tidak dikenali. Data asal tetap tersimpan.');
    const identity=owner,plain=await decrypt(key, parts[1], parts[2], `ACMS|OWNER-BLIND|v1|${identity}|${table}|${name}`);
    if(identity!==owner||window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id&&window.ACMS_APP_BRIDGE.getCurrentUser().id!==identity)throw Object.assign(Error('Identitas kunci catatan berubah.'),{code:'LEGACY_KEY_UNAVAILABLE'});
    return JSON.parse(decoder.decode(plain));
  }
  async function processResponse(table, source) {
    if (Array.isArray(source)) return Promise.all(source.map(row => processResponse(table, row)));
    if (!source || typeof source !== 'object') return source;
    const row = { ...source };
    for (const name of Object.keys(row).filter(name => name.endsWith('_cipher'))) {
      if (row[name]) row[name.slice(0, -7)] = await field(table, name.slice(0, -7), row[name]);
      delete row[name];
    }
    return row;
  }
  async function encryptNoteField(name,value){
    const identity=owner,current=window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id;if(current&&current!==identity)throw Object.assign(Error('Identitas kunci catatan berubah.'),{code:'LEGACY_KEY_UNAVAILABLE'});
    if(!owner||!key)throw Object.assign(Error('Catatan memerlukan kunci enkripsi akun pada perangkat ini. Buka pada perangkat yang memiliki kunci lama atau hubungi Administrator untuk pemulihan resmi. Data lama tetap tersimpan.'),{code:'LEGACY_KEY_UNAVAILABLE'});
    const iv=crypto.getRandomValues(new Uint8Array(12)),aad=encoder.encode(`ACMS|OWNER-BLIND|v1|${owner}|acms_focus_notes|${name}`);
    const ciphertext=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:aad,tagLength:128},key,encoder.encode(JSON.stringify(value))));
    if(identity!==owner||window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id&&window.ACMS_APP_BRIDGE.getCurrentUser().id!==identity)throw Object.assign(Error('Identitas kunci catatan berubah.'),{code:'LEGACY_KEY_UNAVAILABLE'});
    const base64=bytes=>btoa(String.fromCharCode(...bytes));
    return 'v1.'+base64(iv)+'.'+base64(ciphertext);
  }
  async function decodeFinanceClosure(source) {
    const row = { ...source };
    for (const name of ['current_finalized_rows', 'carry_forward_rows']) if (Array.isArray(row[name])) row[name] = await processResponse('acms_period_balances', row[name]);
    if (Array.isArray(row.current_before_rows)) row.current_before_rows = await Promise.all(row.current_before_rows.map(async item => ({ ...item, row: await processResponse('acms_period_balances', item.row) })));
    if (Array.isArray(row.request_balances)) row.request_balances = await Promise.all(row.request_balances.map(async item => {
      const result = { ...item };
      for (const name of ['opening_balance', 'actual_closing_balance', 'next_opening_balance']) if (result[name + '_cipher']) { result[name] = await field('acms_period_balances', name === 'next_opening_balance' ? 'opening_balance' : name, result[name + '_cipher']); delete result[name + '_cipher']; }
      return result;
    }));
    return row;
  }
  window.ACMS_PRIVACY = Object.freeze({
    unlock, unlockWithRecoveryKey, lock: () => { epoch++; owner = null; key = null; unlockFlight = null; }, isUnlocked: id => Boolean(key&&(!id||owner===id)),
    requiresVault: path => path==='acms_focus_notes', getTrustedDeviceMeta: meta,
    isTrustedDeviceEnabledForUser: id => Boolean(meta()?.enabled && meta()?.userId === id),
    processResponse, decodeFinanceClosure,
    prepareRequest: async (path, options) => {
      if (path !== 'acms_focus_notes' || !options.body) return options;
      const encrypted = async row => ({ ...row, ...(Object.hasOwn(row, 'title') ? {title:'',title_cipher:await encryptNoteField('title',row.title)} : {}), ...(Object.hasOwn(row, 'content') ? {content:'••••••',content_cipher:await encryptNoteField('content',row.content)} : {}) });
      return { ...options, body: Array.isArray(options.body) ? await Promise.all(options.body.map(encrypted)) : await encrypted(options.body) };
    },
    encryptRpcBody: async (name, body) => body
  });
})();
