(() => {
  'use strict';
  let migrating = false;
  let owner = null, api = null, database = null, mode = false, flushing = null, refresh = null;
  const domain = import('./finance-server-domain.js');
  const open = account => new Promise((resolve, reject) => {
    const request = indexedDB.open('arbor-finance-server-v1-' + account, 1);
    request.onupgradeneeded = () => { for (const name of ['records', 'outbox', 'meta', 'backups']) request.result.createObjectStore(name); };
    request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error);
  });
  function transaction(stores, action) {
    return new Promise((resolve, reject) => { const tx = database.transaction(stores, 'readwrite'); let result; try { result = action(tx); } catch (error) { tx.abort(); reject(error); return; } tx.oncomplete = () => resolve(result); tx.onerror = tx.onabort = () => reject(tx.error || Error('Penyimpanan lokal gagal.')); });
  }
  const read = (store, key) => new Promise((resolve, reject) => { const request = database.transaction(store).objectStore(store).get(key); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const list = store => new Promise((resolve, reject) => { const request = database.transaction(store).objectStore(store).getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
  const put = (store, key, value) => transaction([store], tx => tx.objectStore(store).put(value, key));
  function notice(text, bad = false) {
    let node = document.getElementById('finance-sync-status');
    if (!node) { node = document.createElement('p'); node.id = 'finance-sync-status'; node.setAttribute('role', 'status'); node.setAttribute('aria-live', 'polite'); const target = document.getElementById('openAcmsWorkspaceButton'); document.getElementById('acmsMainLandmark')?.prepend(node); node.style.padding = '1rem'; }
    node.textContent = text; node.dataset.state = bad ? 'attention' : 'normal';
  }
  async function call(action, body = {}) {
    const account = owner;
    return api.withSessionRetry(async session => {
      if (account !== owner || session.user?.id !== account) throw Object.assign(Error('Identitas sesi Finance berubah.'), { status: 401 });
      let response;
      try { response = await fetch('/api/finance/' + action, { method: 'POST', credentials: 'same-origin', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) }); }
      catch { throw Object.assign(Error('Hasil server belum diketahui. Permintaan lokal disimpan untuk diperiksa dengan request_id yang sama.'), { uncertain: true }); }
      const data = await response.json().catch(() => null);
      if (!data) throw Object.assign(Error('Respons server belum dapat dibaca.'), { uncertain: true });
      if (!response.ok) throw Object.assign(Error(data.error || 'FINANCE_UNAVAILABLE'), { status: response.status });
      return data;
    });
  }
  async function pull() {
    if (refresh) return refresh;
    const account = owner, db = database;
    refresh = (async () => {
      let cursor = await read('meta', 'cursor') || 0, more;
      do {
        const page = await call('pull', { after: cursor, limit: 200 });
        if (account !== owner || db !== database) throw Error('Akun telah berubah.');
        const outbox = await list('outbox'), pending = new Set(outbox.flatMap(op => op.body.changes.map(row => row.table + ':' + row.id)));
        await transaction(['records', 'meta'], tx => { const records = tx.objectStore('records'); for (const row of page.changes) { const key = row.table + ':' + row.id; if (!pending.has(key)) records.put({ ...row, ...(row.record ? { record: { ...row.record, _av_revision: row.revision } } : {}) }, key); } tx.objectStore('meta').put(page.cursor, 'cursor'); });
        cursor = page.cursor; more = page.has_more;
      } while (more);
    })().finally(() => { refresh = null; });
    return refresh;
  }
  async function flush() {
    if (flushing) return flushing;
    const account = owner, db = database;
    flushing = (async () => {
      for (const operation of (await list('outbox')).sort((a, b) => a.created - b.created)) {
        if (operation.state === 'conflict') { notice('Ada konflik Finance. Salinan perubahan lokal dipertahankan; buka Finance server untuk memilih versi server.', true); break; }
        try {
          const result = await call('push', operation.body);
          if (account !== owner || db !== database) throw Error('Akun telah berubah.');
          await transaction(['records', 'outbox'], tx => { for (const row of result.changes) tx.objectStore('records').put({ ...row, ...(row.record ? { record: { ...row.record, _av_revision: row.revision } } : {}) }, row.table + ':' + row.id); tx.objectStore('outbox').delete(operation.id); });
        } catch (error) {
          if (error.status === 409) { await put('outbox', operation.id, { ...operation, state: 'conflict', error: error.message }); notice('Konflik Finance: perubahan lokal tidak menimpa server. Buka Finance server untuk menanganinya.', true); }
          else notice(error.status ? 'Sinkronisasi ditolak: ' + error.message : 'Finance lokal pending. Belum ada kepastian tersimpan di server.', true);
          return;
        }
      }
      if (!(await list('outbox')).length) { await pull(); notice('Finance tersinkron ke server.'); }
    })().finally(() => { flushing = null; });
    return flushing;
  }
  async function activate(client, user) {
    if (!user?.id) return false;
    if (owner !== user.id) { database?.close(); owner = user.id; database = await open(owner); mode = false; }
    api = client;
    try { const status = await call('status'); mode = status.enabled === true; await put('meta', 'enabled', mode); }
    catch (error) { if (error.status) throw error; mode = await read('meta', 'enabled') === true; }
    if (mode) { await flush(); if (!await read('meta', 'initialized')) { await pull(); await put('meta', 'initialized', true); } }
    return mode;
  }
  async function rest(path, options = {}) {
    if (!mode) return null;
    if (window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id !== owner) { mode = false; return null; }
    const d = await domain, rpc = /^rpc\/acms_(ensure_period_for_date|check_reopen_period|finalize_period|reopen_period|preview_period_split|split_active_period|period_delete_preview|delete_periods)_v1_4$/.test(path);
    if (!d.financeTables.includes(path) && !rpc) return null;
    if (rpc) {
      const result = await call('native/rpc', { name: path.slice(4), input: options.body || {}, request_id: crypto.randomUUID() }); await pull(); return result;
    }
    const method = options.method || 'GET', query = options.query || {}, range = String(options.headers?.Range || '0-999').split('-').map(Number);
    const cached = (await list('records')).filter(row => row.table === path && !row.deleted).map(row => row.record);
    if (method === 'GET') return { data: d.filterFinanceRows(path, cached, query, range) };
    const outbox = await list('outbox'), pending = new Set(outbox.flatMap(op => op.body.changes.map(row => row.table + ':' + row.id)));
    const changes = [], targets = d.filterFinanceRows(path, cached, { ...query, select: '*', limit: 1000 }, [0, 999]);
    if (method === 'POST') {
      for (const source of Array.isArray(options.body) ? options.body : [options.body]) {
        const row = { ...source, user_id: source.user_id || owner };
        const columns = String(query.on_conflict || '').split(',').filter(Boolean);
        const existing = columns.length ? cached.find(old => columns.every(column => old[column] === row[column])) : cached.find(old => row.id && old.id === row.id);
        row.id ||= existing?.id || crypto.randomUUID();
        const id = d.recordId(path, row, owner), tombstone = await read('records', path + ':' + id);
        changes.push({ table: path, id, expected_revision: existing?._av_revision || tombstone?.revision || 0, record: d.cleanFinanceRecord(path, { ...(existing || {}), ...row }, owner) });
      }
    } else if (method === 'PATCH' || method === 'DELETE') {
      if (targets.length > 100) throw Error('Perubahan terlalu besar. Batasi pilihan menjadi paling banyak 100 record.');
      for (const before of targets) changes.push({ table: path, id: d.recordId(path, before, owner), expected_revision: before._av_revision, ...(method === 'DELETE' ? { deleted: true } : { record: d.cleanFinanceRecord(path, { ...before, ...options.body }, owner) }) });
    } else throw Error('Metode Finance tidak didukung.');
    if (!changes.length) return { data: [] };
    for (const row of changes) if (pending.has(row.table + ':' + row.id)) throw Error('Record ini masih pending. Selesaikan sinkronisasi sebelum mengubahnya lagi.');
    const operation = { id: crypto.randomUUID(), created: Date.now(), state: 'pending', body: { request_id: crypto.randomUUID(), action: 'native.' + method.toLowerCase(), changes } };
    await transaction(['outbox', 'records'], tx => { tx.objectStore('outbox').put(operation, operation.id); for (const row of changes) tx.objectStore('records').put({ ...row, revision: row.expected_revision, pending: true, ...(row.record ? { record: { ...row.record, _av_revision: row.expected_revision, _av_pending: true } } : {}) }, row.table + ':' + row.id); });
    await flush();
    const remaining = await read('outbox', operation.id);
    if (remaining?.state === 'conflict') throw Error('Konflik revisi. Salinan lokal disimpan; server tidak ditimpa.');
    if (remaining) notice('Perubahan Finance pending di perangkat. Belum tersimpan di server.', true);
    const result = [];
    for (const row of changes) { const saved = await read('records', row.table + ':' + row.id); if (!saved.deleted) result.push(saved.record); }
    return { data: result, sync_state: remaining ? 'pending' : 'complete' };
  }
  async function legacySnapshot(client, account) {
    const d = await domain, rows = [], inventory = [];
    for (const table of d.financeTables) {
      let count = 0;
      for (let offset = 0;; offset += 100) {
        let response;
        try { response = await client.rawRestRequest(table, { query: { select: '*', order: table === 'acms_settings' ? 'user_id.asc' : table.includes('category_classifications') ? 'category_id.asc' : table.includes('transaction_classifications') ? 'transaction_id.asc' : 'id.asc' }, headers: { 'Range-Unit': 'items', Range: offset + '-' + (offset + 99) } }); }
        catch (error) { if (error.status === 404 && ['42P01', 'PGRST205'].includes(error.details?.code)) break; throw error; }
        if (!Array.isArray(response.data)) throw Error('Inventaris Finance tidak lengkap.');
        for (const encrypted of response.data) {
          let record = await window.ACMS_PRIVACY.processResponse(table, encrypted);
          if (table === 'acms_period_closure_log_v1_3') record = await window.ACMS_PRIVACY.decodeFinanceClosure(record);
          record = window.ACMSAdminFees?.decode(table, record) || record;
          rows.push({ table, record: d.cleanFinanceRecord(table, record, account, { migration: true }), encrypted }); count++;
        }
        if (response.data.length < 100) break;
        if (offset >= 99900) throw Error('Migrasi melebihi batas inventaris aman; sumber lama tetap utuh.');
      }
      inventory.push({ table, count });
    }
    return { rows, inventory };
  }
  async function migrate() {
    const bridge = window.ACMS_APP_BRIDGE, user = bridge?.getCurrentUser?.();
    if (!user?.id || !api) throw Error('Masuk ke Arbor Vitae terlebih dahulu.');
    if (migrating) throw Error('Migrasi sedang berjalan pada halaman ini.');
    migrating = true;
    try {
      notice('Membuka vault lama satu kali dan memeriksa seluruh tabel Finance…');
      await window.ACMS_PRIVACY.unlock(api, user);
      const snapshot = await legacySnapshot(api, user.id), d = await domain;
      const fingerprint = async value => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(d.stable(value))))].map(n => n.toString(16).padStart(2, '0')).join('');
      const sourceHash = await fingerprint(snapshot.rows.map(row => [row.table, row.record]));
      let journal = await read('meta', 'migration');
      if (!journal || journal.source_hash !== sourceHash) { journal = { id: crypto.randomUUID(), source_hash: sourceHash, at: new Date().toISOString() }; await put('meta', 'migration', journal); }
      await put('backups', journal.id, { at: journal.at, inventory: snapshot.inventory, rows: snapshot.rows.map(row => ({ table: row.table, encrypted: row.encrypted })) });
      const batches = [];
      for (let offset = 0; offset < snapshot.rows.length;) {
        notice('Migrasi: menyiapkan record ' + offset + ' dari ' + snapshot.rows.length + '. Data lama tetap utuh.');
        const records = []; let bytes = 0;
        for (let i = offset; i < snapshot.rows.length && records.length < 100; i++) { const { table, record } = snapshot.rows[i], size = new TextEncoder().encode(JSON.stringify({ table, record })).length; if (records.length && bytes + size > 600000) break; if (size > 600000) throw Error('Record migrasi terlalu besar; sumber lama tetap utuh.'); records.push({ table, record }); bytes += size; }
        const result = await call('migration/batch', { migration_id: journal.id, batch_id: 'batch_' + String(offset).padStart(8, '0'), records }); offset += records.length;
        batches.push({ batch_id: result.batch_id, digest: result.digest, count: result.count });
      }
      const after = await legacySnapshot(api, user.id);
      if (sourceHash !== await fingerprint(after.rows.map(row => [row.table, row.record]))) throw Error('Data sumber berubah selama migrasi. Ulangi migrasi; tidak ada data lama yang dihapus.');
      const result = await call('migration/commit', { migration_id: journal.id, manifest: { tables: d.financeTables, batches, inventory: snapshot.inventory } });
      if (result.state === 'conflict') { notice('Migrasi berhenti: ' + result.conflicts.length + ' record berbeda dengan server. Salinan lama dan server tetap utuh.', true); return; }
      if (!result.enabled || result.migration?.state !== 'complete') throw Error('Migrasi belum tervalidasi.');
      mode = true; await put('meta', 'enabled', true); await pull(); notice('Migrasi tervalidasi. Finance server aktif; data lama dan salinan pemulihan tetap disimpan.');
    } finally { migrating = false; }
  }
  function settings() {
    const dialog = document.createElement('dialog'), title = document.createElement('h2'), text = document.createElement('p'), actions = document.createElement('div');
    dialog.style.maxWidth = 'min(44rem, calc(100vw - 2rem))'; dialog.style.maxHeight = '85dvh'; dialog.style.overflow = 'auto'; actions.style.display = 'flex'; actions.style.flexWrap = 'wrap'; actions.style.gap = '.75rem'; title.textContent = 'Finance server'; text.textContent = 'Aktifkan Finance server agar plugin dapat bekerja saat perangkat tertutup. Finance akan disimpan pada server tanpa enkripsi PIN vault. Akses dibatasi per akun. Migrasi membuka vault lama satu kali dan mempertahankan data asal. Jangan mengedit Finance pada tab atau perangkat lain selama migrasi.';
    const add = (label, action) => { const button = document.createElement('button'); button.type = 'button'; button.textContent = label; button.addEventListener('click', async () => { button.disabled = true; try { await action(); } catch (error) { notice(error.message, true); } finally { button.disabled = false; } }); actions.append(button); };
    add('Aktifkan akun Finance kosong', async () => { const result = await call('activate-empty'); mode = result.enabled; await put('meta', 'enabled', mode); await pull(); notice('Finance server aktif untuk akun kosong.'); dialog.close(); });
    add('Migrasikan Finance lama', async () => { await migrate(); if (mode) dialog.close(); });
    add('Periksa sinkronisasi', async () => { await flush(); await window.ACMS_APP_BRIDGE?.refreshFinanceServer?.(); });
    add('Pakai versi server untuk konflik lokal', async () => {
      const conflicts = (await list('outbox')).filter(op => op.state === 'conflict');
      if (!conflicts.length) { notice('Tidak ada konflik lokal.'); return; }
      if (!window.confirm('Simpan salinan pemulihan dan gunakan versi server untuk ' + conflicts.length + ' perubahan lokal yang konflik?')) return;
      await transaction(['outbox', 'backups', 'records', 'meta'], tx => { for (const op of conflicts) { tx.objectStore('backups').put(op, 'conflict:' + op.id); tx.objectStore('outbox').delete(op.id); for (const row of op.body.changes) tx.objectStore('records').delete(row.table + ':' + row.id); } tx.objectStore('meta').put(0, 'cursor'); });
      await pull(); notice('Versi server digunakan. Salinan konflik tetap tersimpan di perangkat.');
    });
    add('Unduh pemulihan Finance server (tanpa enkripsi PIN)', async () => {
      const status = await call('status'), records = []; let cursor = 0, more;
      do { const page = await call('pull', { after: cursor, limit: 200 }); if (page.revision !== status.revision) throw Error('Server berubah saat ekspor; ulangi agar salinan konsisten.'); records.push(...page.changes); cursor = page.cursor; more = page.has_more; } while (more);
      const outbox = await list('outbox'), blob = new Blob([JSON.stringify({ format: 'arbor-finance-server-recovery-v1', owner, revision: status.revision, defaults: status.defaults, migration: status.migration, records, local_outbox: outbox })], { type: 'application/json' });
      const url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = 'arbor-finance-server-recovery.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    add('Unduh salinan pemulihan terenkripsi', async () => {
      const backups = (await list('backups')).filter(item => item.inventory);
      if (!backups.length) throw Error('Belum ada salinan migrasi pada perangkat ini.');
      const blob = new Blob([JSON.stringify({ format: 'arbor-finance-legacy-encrypted-v1', owner, backups })], { type: 'application/json' }), url = URL.createObjectURL(blob), link = document.createElement('a'); link.href = url; link.download = 'arbor-finance-encrypted-recovery.json'; link.click(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    });
    const close = document.createElement('button'); close.type = 'button'; close.textContent = 'Tutup'; close.addEventListener('click', () => dialog.close()); dialog.append(title, text, actions, close); dialog.addEventListener('close', () => dialog.remove()); document.body.append(dialog); dialog.showModal();
  }
  window.ACMS_FINANCE_SYNC = Object.freeze({ activate, rest, isEnabled: () => mode, isEnabledForUser: userId => Boolean(mode && owner === userId), migrate, settings });
  setInterval(() => { if (mode && document.visibilityState === 'visible') void flush().catch(error => notice(error.message, true)); }, 30000);
  window.addEventListener('online', () => { if (mode) void flush().catch(error => notice(error.message, true)); });
  document.addEventListener('DOMContentLoaded', () => {
    const parent = document.getElementById('openAcmsWorkspaceButton')?.parentElement;
    if (!parent) return;
    const button = document.createElement('button'); button.type = 'button'; button.className = 'button'; button.textContent = 'Finance server';
    button.addEventListener('click', async () => { const bridge = window.ACMS_APP_BRIDGE, user = bridge?.getCurrentUser?.(); if (!user?.id) { notice('Masuk terlebih dahulu.', true); return; } if (!api) { notice('Buka Finance satu kali untuk menyiapkan koneksi, lalu kembali ke halaman ini.', true); return; } settings(); }); parent.append(button);
    const nav = document.getElementById('appView')?.querySelector('nav'); if (nav) { const second = button.cloneNode(true); second.addEventListener('click', () => button.click()); nav.append(second); }
    const access = document.createElement('a'); access.href = '/ai-connector'; access.textContent = 'Akses Plugin AI'; access.className = 'button'; parent.append(access);
  });
})();
