(() => {
  'use strict';
  let owner = null, api = null, mode = false, initializing = null;
  const domain = import('./finance-server-domain.js');
  async function call(action, body = {}) {
    const account = owner;
    const readOnly = ['status', 'native/query', 'native/query-batch'].includes(action);
    return api.withSessionRetry(async session => {
      if (account !== owner || session.user?.id !== account) throw Object.assign(Error('Identitas sesi Finance berubah.'), { status: 401 });
      let response;
      for (let attempt = 0; attempt < (readOnly ? 2 : 1); attempt++) {
        if (account !== owner || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id !== account) throw Object.assign(Error('Akun berubah saat Finance dimuat.'), {status:401});
        try {
          response = await fetch('/api/finance/' + action, { method: 'POST', cache: 'no-store', credentials: 'same-origin', headers: { Authorization: 'Bearer ' + session.access_token, 'Content-Type': 'application/json' }, body: JSON.stringify(body), signal: AbortSignal.timeout(readOnly ? 15000 : 60000) });
          if (!readOnly || attempt || ![408,500,502,503,504].includes(response.status)) break;
          await response.body?.cancel();
        } catch (error) {
          if (!readOnly) throw Object.assign(Error('Server belum mengonfirmasi penyimpanan. Periksa data saat koneksi pulih sebelum mencatat ulang.'), { uncertain: true });
          if (attempt) throw Object.assign(Error('Pembacaan Finance belum tersedia. Coba muat ulang saat koneksi pulih.'), {code:'FINANCE_READ_UNAVAILABLE',name:error.name});
        }
        await new Promise(resolve => setTimeout(resolve, 350));
      }
      const data = await response.json().catch(() => null);
      if (account !== owner) throw Object.assign(Error('Akun berubah saat Finance dimuat.'), { status: 401 });
      if (!data) throw Object.assign(Error('Respons server belum dapat dibaca. Periksa data sebelum mencatat ulang.'), { uncertain: true });
      if (!response.ok) throw Object.assign(Error(data.error || 'FINANCE_UNAVAILABLE'), { status: response.status, code: data.error });
      return data;
    });
  }
  async function legacySnapshot(client, account) {
    const d = await domain, rows = [], inventory = [];
    for (const table of d.financeTables) {
      let count = 0;
      for (let offset = 0;; offset += 100) {
        let response;
        try { response = await client.rawRestRequest(table, { query: { select: '*', order: table === 'acms_settings' ? 'user_id.asc' : table.includes('category_classifications') ? 'category_id.asc' : table.includes('transaction_classifications') ? 'transaction_id.asc' : 'id.asc' }, headers: { 'Range-Unit': 'items', Range: offset + '-' + (offset + 99) } }); }
        catch (error) { if (error.status === 404 && ['42P01', 'PGRST205'].includes(error.details?.code)) break; throw error; }
        if (!Array.isArray(response.data)) throw Error('Data Finance belum dapat dibaca lengkap.');
        for (const encrypted of response.data) {
          let record = await window.ACMS_PRIVACY.processResponse(table, encrypted);
          if (table === 'acms_period_closure_log_v1_3') record = await window.ACMS_PRIVACY.decodeFinanceClosure(record);
          record = window.ACMSAdminFees?.decode(table, record) || record;
          rows.push({ table, record: d.cleanFinanceRecord(table, record, account, { migration: true }) }); count++;
        }
        if (response.data.length < 100) break;
      }
      inventory.push({ table, count });
    }
    return { rows, inventory };
  }
  async function initialize() {
    const status = await call('status');
    if (status.enabled) return status;
    await window.ACMS_PRIVACY.unlock(api, { id: owner });
    const snapshot = await legacySnapshot(api, owner), d = await domain;
    if (!snapshot.rows.length) return call('activate-empty');
    const migrationId = crypto.randomUUID(), batches = [];
    for (let offset = 0; offset < snapshot.rows.length;) {
      const records = []; let bytes = 0;
      while (offset < snapshot.rows.length && records.length < 100) {
        const item = snapshot.rows[offset], size = new TextEncoder().encode(JSON.stringify(item)).length;
        if (size > 600000) throw Error('Data lama terlalu besar untuk dipindahkan otomatis. Sumber tetap tersimpan.');
        if (records.length && bytes + size > 600000) break;
        records.push(item); bytes += size; offset++;
      }
      const result = await call('migration/batch', { migration_id: migrationId, batch_id: 'batch_' + String(offset).padStart(8, '0'), records });
      batches.push({ batch_id: result.batch_id, digest: result.digest, count: result.count });
    }
    const after = await legacySnapshot(api, owner);
    if (d.stable(snapshot) !== d.stable(after)) throw Error('Data Finance berubah saat disiapkan. Buka kembali Finance. Data asal tetap tersimpan.');
    const result = await call('migration/commit', { migration_id: migrationId, manifest: { tables: d.financeTables, batches, inventory: snapshot.inventory } });
    if (!result.enabled || result.state === 'conflict') throw Error('Data lama berbeda dengan server. Hubungi administrator; kedua salinan tetap tersimpan.');
    return result;
  }
  async function activate(client, user) {
    if (!user?.id) return false;
    if (owner !== user.id) { owner = user.id; mode = false; initializing = null; }
    api = client;
    if (!initializing) initializing = initialize().finally(() => { initializing = null; });
    const account = owner;
    await initializing;
    if (account !== owner) throw Error('Akun berubah saat Finance dibuka.');
    mode = true;
    await reconcileHistoricalQueue(account);
    return true;
  }
  async function reconcileHistoricalQueue(account) {
    let db, known = false;
    try {
      if (!indexedDB.databases || !(await indexedDB.databases()).some(db => db.name === 'arbor-finance-server-v1-' + account)) return;
      known = true;
      db = await new Promise((resolve, reject) => { const request = indexedDB.open('arbor-finance-server-v1-' + account); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      if (!db.objectStoreNames.contains('outbox')) return;
      const operations = await new Promise((resolve, reject) => { const request = db.transaction('outbox').objectStore('outbox').getAll(); request.onsuccess = () => resolve(request.result); request.onerror = () => reject(request.error); });
      for (const operation of operations.sort((a, b) => a.created - b.created)) {
        if (owner !== account) throw Error('Akun berubah saat Finance dibuka.');
        if (operation.state === 'conflict') throw Error('LEGACY_QUEUE_CONFLICT');
        const result = await call('push', operation.body);
        if (result.state !== 'complete') throw Error('LEGACY_QUEUE_UNCONFIRMED');
        // Retain a recovery copy before retiring an already-confirmed historical item.
        if (db.objectStoreNames.contains('backups')) await new Promise((resolve, reject) => {
          const tx = db.transaction(['outbox', 'backups'], 'readwrite');
          tx.objectStore('backups').put(operation, 'retired-outbox:' + operation.id);
          tx.objectStore('outbox').delete(operation.id);
          tx.oncomplete = resolve; tx.onerror = tx.onabort = () => reject(tx.error);
        });
      }
    } catch {
      if (!known) return;
      let notice = document.getElementById('historicalFinanceNotice');
      if (!notice) { notice = document.createElement('p'); notice.id = 'historicalFinanceNotice'; notice.className = 'notice warning'; notice.setAttribute('role', 'status'); document.querySelector('#appView .workspace-header')?.after(notice); }
      notice.textContent = 'Ada perubahan dari versi lama yang belum dapat dipastikan tersimpan. Salinan lama dipertahankan. Hubungi administrator untuk memeriksa perbedaannya.';
    } finally { db?.close(); }
  }
  async function selectAllMany(queries) {
    const d = await domain;
    if (!mode || !owner || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id !== owner) throw Error('Buka Finance untuk menghubungkan akun ke server.');
    if (!queries.length || queries.length > 8 || queries.some(item => !d.financeTables.includes(item.table))) throw Error('Pembacaan Finance tidak valid.');
    const results = queries.map(() => []);
    let revision;
    let pending = queries.map((item, index) => ({ ...item, index, offset: 0 }));
    while (pending.length) {
      const batch = await call('native/query-batch', { queries: pending.map(item => ({ table: item.table, query: item.query || {}, range: [item.offset, item.offset + 499] })) });
      if(revision!==undefined&&revision!==batch.revision)throw Object.assign(Error('Data Finance berubah saat dimuat. Muat ulang sebelum melanjutkan.'),{code:'REVISION_CONFLICT'});
      revision=batch.revision;
      const next = [];
      pending.forEach((item, index) => {
        const rows = batch.data[index];
        if (!Array.isArray(rows)) throw Error('Data Finance belum dapat dibaca lengkap.');
        results[item.index].push(...rows);
        if (rows.length === 500) next.push({ ...item, offset: item.offset + 500 });
      });
      pending = next;
    }
    Object.defineProperty(results,'serverRevision',{value:revision});
    return results;
  }
  async function rest(path, options = {}) {
    const d = await domain, rpc = /^rpc\/acms_(ensure_period_for_date|check_reopen_period|finalize_period|reopen_period|preview_period_split|split_active_period|period_delete_preview|delete_periods)_v1_4$/.test(path);
    if (!d.financeTables.includes(path) && !rpc) return null;
    if (!mode || !owner || window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id !== owner) throw Error('Buka Finance untuk menghubungkan akun ke server.');
    if (rpc) return call('native/rpc', { name: path.slice(4), input: options.body || {}, request_id: options.requestId || crypto.randomUUID() });
    const method = String(options.method || 'GET').toUpperCase(), query = options.query || {}, range = String(options.headers?.Range || '0-999').split('-').map(Number);
    if (method === 'GET') return call('native/query', { table: path, query, range });
    const records = method === 'POST' ? [] : (await call('native/query', { table: path, query: { ...query, select: '*', limit: 101 }, range: [0, 100] })).data;
    const changes = [];
    if (method === 'POST') {
      for (const source of Array.isArray(options.body) ? options.body : [options.body]) {
        const row = { ...source, user_id: source.user_id || owner }, columns = String(query.on_conflict || '').split(',').filter(Boolean);
        // Upserts resolve their unique key on the server, including tables larger than one page.
        const lookup = columns.length ? Object.fromEntries(columns.map(column => [column, 'eq.' + row[column]])) : row.id ? { id: 'eq.' + row.id } : null;
        const existing = lookup ? (await call('native/query', { table: path, query: lookup, range: [0, 0] })).data[0] : null;
        row.id ||= existing?.id || crypto.randomUUID();
        changes.push({ table: path, id: d.recordId(path, row, owner), expected_revision: existing?._av_revision || 0, record: d.cleanFinanceRecord(path, { ...(existing || {}), ...row }, owner) });
      }
    } else if (method === 'PATCH' || method === 'DELETE') {
      if (records.length > 100) throw Error('Batasi perubahan menjadi 100 record per permintaan.');
      for (const before of records) changes.push({ table: path, id: d.recordId(path, before, owner), expected_revision: before._av_revision, ...(method === 'DELETE' ? { deleted: true } : { record: d.cleanFinanceRecord(path, { ...before, ...options.body }, owner) }) });
    } else throw Error('Metode Finance tidak didukung.');
    if (!changes.length) return { data: [] };
    const result = await call('push', { request_id: options.requestId || crypto.randomUUID(), action: 'native.' + method.toLowerCase(), changes, ...(options.expectedRevision!==undefined?{expected_revision:options.expectedRevision}:{}) });
    if (result.state !== 'complete') throw Error('Penyimpanan Finance belum dikonfirmasi server.');
    return { data: result.changes.filter(row => row.table === path && !row.deleted).map(row => ({ ...row.record, _av_revision: row.revision })), sync_state: 'complete' };
  }
  async function budgetSetting() {
    const form = document.getElementById('mainBudgetForm');
    if (!form || !mode) return;
    try {
      const [status, result] = await Promise.all([call('status'), call('native/query', { table: 'acms_accounts', query: { active: 'eq.true', planning_mode: 'eq.budget', order: 'name.asc' }, range: [0, 999] })]);
      const select = document.getElementById('mainBudgetTreasury');
      select.replaceChildren(new Option('Belum ditentukan', ''));
      for (const account of result.data) select.append(new Option(account.name, account.id, false, account.id === status.defaults.treasury_id));
    } catch (error) { window.ACMS_APP_BRIDGE?.notify?.(error.message, 'error'); }
  }
  document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('mainBudgetForm')?.addEventListener('submit', async event => {
      event.preventDefault(); const button = event.submitter; if (button) button.disabled = true;
      try { const status = await call('status'); await call('defaults', { defaults: { ...status.defaults, treasury_id: document.getElementById('mainBudgetTreasury').value || null } }); window.ACMS_APP_BRIDGE?.notify?.('Kantong Budget utama tersimpan.', 'success'); }
      catch (error) { window.ACMS_APP_BRIDGE?.notify?.(error.message, 'error'); }
      finally { if (button) button.disabled = false; }
    });
  });
  window.addEventListener('acms:app-render', event => { if (event.detail?.tab === 'settings') void budgetSetting(); });
  window.ACMS_FINANCE_SYNC = Object.freeze({ activate, rest, selectAllMany, isEnabled: () => mode, isEnabledForUser: id => Boolean(mode && owner === id) });
})();
