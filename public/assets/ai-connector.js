(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pending = new URLSearchParams(location.search).get('pending');
  if (/^[A-Za-z0-9_-]{43}$/.test(pending || '')) $('login').href = '/#ai-connect=' + pending;
  const status = message => {
    $('status').textContent = message;
    if (pending && !$('consent').hidden) $('status').scrollIntoView({ block: 'nearest' });
  };
  let deciding = false;
  let consentReady = false;
  let displayedSession;
  function decisionControls() {
    $('approve').parentElement.setAttribute('aria-busy', String(deciding));
    $('deny').disabled = deciding || !consentReady;
    try { session(); $('approve').disabled = deciding || !consentReady; }
    catch { $('approve').disabled = true; }
  }
  function session() {
    let value;
    try {
      const raw = sessionStorage.getItem('acms_supabase_session_v2') || localStorage.getItem('acms_supabase_session_v2');
      value = raw && JSON.parse(raw);
    } catch {}
    if (typeof value?.access_token !== 'string' || !value.access_token || !Number.isFinite(value.expires_at) || value.expires_at * 1000 <= Date.now()) throw Error('Sesi login tidak tersedia atau berakhir. Tekan Buka Arbor Vitae untuk masuk pada tab ini. Setelah login, halaman izin akan terbuka otomatis; jangan menekan Kembali di browser.');
    return value;
  }
  function syncConsentSession() {
    if (!pending || !consentReady || deciding) return;
    let identity = '', account = '', message;
    try {
      const current = session();
      account = 'Akun: ' + (current.user?.email || current.user?.id || 'sesi aktif');
      identity = account + ':' + current.expires_at;
      message = 'Periksa akun dan izin sebelum mengizinkan koneksi.';
    } catch (error) { message = error.message; }
    if (identity !== displayedSession) {
      displayedSession = identity;
      $('account').textContent = account;
      status(message);
    }
    decisionControls();
  }
  async function call(path, body, authenticated = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (authenticated) headers.Authorization = `Bearer ${session().access_token}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 20000);
    try {
      const response = await fetch(path, { method: 'POST', credentials: 'same-origin', cache: 'no-store', signal: controller.signal, headers, body: JSON.stringify(body) });
      let data;
      try { data = await response.json(); }
      catch (error) {
        if (controller.signal.aborted) throw error;
        throw Object.assign(Error('Server mengirim respons yang tidak dapat dibaca. Mulai koneksi baru dari ChatGPT atau klien AI.'), { uncertain: true });
      }
      if (!response.ok) {
        const code = typeof data?.error === 'string' ? data.error : data?.error?.code || data?.code || response.status;
        const message = response.status === 401 ? 'Sesi login tidak valid. Tekan Buka Arbor Vitae untuk masuk pada tab ini. Halaman izin akan terbuka otomatis setelah login.'
          : code === 'invalid_authorization_request' ? 'Permintaan koneksi kedaluwarsa, sudah digunakan, atau cookie tidak cocok. Mulai koneksi baru dari ChatGPT atau klien AI.'
          : 'Permintaan gagal (' + code + '). Ulangi koneksi dari klien AI atau masuk kembali.';
        throw Object.assign(Error(message), { code });
      }
      return data;
    } catch (error) {
      if (controller.signal.aborted || error instanceof TypeError) throw Object.assign(Error('Server belum memberikan kepastian hasil. Mulai koneksi baru dari ChatGPT atau klien AI; jangan kirim ulang persetujuan ini.'), { uncertain: true });
      throw error;
    } finally { clearTimeout(timer); }
  }
  async function decide(approved) {
    if (deciding || !consentReady) return;
    deciding = true;
    decisionControls();
    status(approved ? 'Menghubungkan akun...' : 'Menolak permintaan...');
    try {
      const data = await call('/oauth/approve', { id: pending, approved, ...(approved ? { persistent: $('persistent').checked, server_finance: $('persistent').checked && $('server-finance').checked, admin_delegation: $('persistent').checked && $('admin-delegation').checked, selected_scopes: [...$('scopes').querySelectorAll('input:checked')].map(input => input.value) } : {}) }, approved);
      consentReady = false;
      const target = new URL(data.redirect);
      if (target.protocol !== 'https:' && !(target.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(target.hostname))) throw Error('Alamat kembali ke klien AI tidak valid. Mulai koneksi baru dari klien AI.');
      const link = $('return-client');
      link.href = target.href;
      link.textContent = 'Lanjutkan ke ' + target.host;
      link.hidden = false;
      status(approved ? 'Persetujuan tersimpan. Mengalihkan ke klien AI. Jika halaman tetap di sini, tekan tautan di bawah.' : 'Permintaan ditolak. Mengalihkan ke klien AI. Jika halaman tetap di sini, tekan tautan di bawah.');
      try { location.assign(target.href); } catch {}
    }
    catch (error) {
      if (error.uncertain || error.code === 'invalid_authorization_request') consentReady = false;
      status(error.message);
    }
    finally { deciding = false; decisionControls(); }
  }
  async function reload() {
    $('reload').disabled = true;
    status('Memuat koneksi akun...');
    try {
      const data = await call('/oauth/connections', {});
      $('connections').replaceChildren();
      for (const connection of data.connections) {
        const row = document.createElement('div'); row.className = 'connection';
        const label = document.createElement('p'); label.textContent = `${connection.client_id} • ${connection.scopes.join(', ')}`;
        const button = document.createElement('button'); button.type = 'button'; button.className = 'secondary'; button.textContent = 'Cabut koneksi';
        button.addEventListener('click', async () => {
          if (!window.confirm('Cabut akses klien AI ini ke akun Anda?')) return;
          button.disabled = true;
          try { await call('/oauth/disconnect', { id: connection.id }); await reload(); }
          catch (error) { status(error.message); button.disabled = false; }
        });
        const mode = document.createElement('p'); mode.textContent = connection.delegation?.persistent ? 'Berlaku sampai dicabut. Finance server: ' + (connection.delegation.finance ? 'diizinkan' : 'tidak diizinkan') + '. Delegasi admin: ' + (connection.delegation.admin ? 'diizinkan' : 'tidak diizinkan') + '.' : 'Mengikuti sesi login asal.';
        const scopes = document.createElement('fieldset'), legend = document.createElement('legend'); legend.textContent = 'Kurangi cakupan koneksi'; scopes.append(legend);
        for (const scope of connection.scopes) { const choice = document.createElement('label'); choice.className = 'choice'; const checkbox = document.createElement('input'); checkbox.type = 'checkbox'; checkbox.value = scope; checkbox.checked = true; choice.append(checkbox, document.createTextNode(scope)); scopes.append(choice); }
        const reduce = document.createElement('button'); reduce.type = 'button'; reduce.className = 'secondary'; reduce.textContent = 'Simpan pengurangan izin';
        reduce.addEventListener('click', async () => { const selected = [...scopes.querySelectorAll('input:checked')].map(input => input.value); if (!selected.length) { status('Untuk menghapus seluruh izin, tekan Cabut koneksi.'); return; } reduce.disabled = true; try { await call('/oauth/grants/reduce', { id: connection.id, scopes: selected }); await reload(); } catch (error) { status(error.message); reduce.disabled = false; } });
        row.append(label, mode, scopes, reduce, button); $('connections').append(row);
      }
      const activity = await call('/oauth/activity', {}); $('grant-audit').replaceChildren(); for (const event of activity.activity) { const li = document.createElement('li'); li.textContent = `${event.at}: ${event.action}${event.tool ? ' • ' + event.tool : ''}${event.outcome ? ' • ' + event.outcome : ''}`; $('grant-audit').append(li); }
      if (!data.connections.length) $('connections').textContent = 'Belum ada koneksi aktif. Hubungkan akun melalui klien MCP untuk menambahkan koneksi.';
      status(data.truncated ? 'Daftar koneksi terpotong. Hubungi pengelola untuk pemeriksaan lengkap.' : 'Daftar koneksi diperbarui.');
    } catch (error) { status(error.message); }
    finally { $('reload').disabled = false; }
  }
  $('persistent').addEventListener('change', () => { for (const id of ['server-finance', 'admin-delegation']) { $(id).disabled = !$('persistent').checked; if (!$('persistent').checked) $(id).checked = false; } });
  async function financeSettings() {
    try {
      const state = await call('/api/finance/status', {}); $('finance-settings').hidden = false;
      $('finance-state').textContent = state.enabled ? 'Finance server aktif. Data tersedia untuk koneksi yang Anda izinkan.' : 'Finance server belum aktif. Migrasi atau pemeriksaan akun kosong diperlukan.';
      $('finance-defaults').hidden = !state.enabled;
      if (!state.enabled) return;
      for (const [table, target, selected] of [['acms_accounts', 'default-treasury', state.defaults.treasury_id], ['acms_categories', 'default-category', state.defaults.category_id]]) {
        const result = await call('/api/finance/native/query', { table, query: { active: 'eq.true', order: 'name.asc' }, range: [0, 999] });
        $(target).replaceChildren(new Option('Belum ditentukan', ''));
        for (const row of result.data) $(target).append(new Option(row.name, row.id, false, row.id === selected));
      }
      $('default-zone').value = state.defaults.time_zone || 'Asia/Jakarta';
    } catch (error) { if (!pending) status(error.message); }
  }
  $('finance-defaults').addEventListener('submit', async event => { event.preventDefault(); const button = event.submitter; button.disabled = true; try { await call('/api/finance/defaults', { defaults: { treasury_id: $('default-treasury').value || null, category_id: $('default-category').value || null, time_zone: $('default-zone').value } }); status('Default Finance tersimpan.'); } catch (error) { status(error.message); } finally { button.disabled = false; } });
  $('finance-activity').addEventListener('click', async () => { try { const result = await call('/api/finance/activity', {}); $('finance-audit').replaceChildren(); for (const activity of result.activity) { const li = document.createElement('li'); li.textContent = `${activity.at}: ${activity.action} • ${activity.status} • ${activity.request_id}`; $('finance-audit').append(li); } } catch (error) { status(error.message); } });
  if (!pending) void financeSettings();
  $('approve').addEventListener('click', () => decide(true));
  $('deny').addEventListener('click', () => decide(false));
  $('reload').addEventListener('click', reload);
  window.addEventListener('pageshow', syncConsentSession);
  window.addEventListener('focus', syncConsentSession);
  if (pending) {
    call('/oauth/pending', { id: pending }, false).then(data => {
      $('client').textContent = `${data.client_name} meminta akses. Tujuan kembali: ${data.redirect_host}. Nama klien diberikan oleh pembuat klien; periksa tujuan sebelum menyetujui.`;
      for (const scope of data.scopes) { const li = document.createElement('li'), label = document.createElement('label'), input = document.createElement('input'); label.className = 'choice'; input.type = 'checkbox'; input.checked = true; input.value = scope.name; label.append(input, document.createTextNode(`${scope.name}: ${scope.description}`)); li.append(label); $('scopes').append(li); }
      $('finance-choice').hidden = $('finance-disclosure').hidden = !data.scopes.some(scope => scope.name.startsWith('finance:'));
      $('admin-choice').hidden = !data.scopes.some(scope => ['system:write', 'learning:admin'].includes(scope.name));
      $('consent').insertBefore($('status'), $('approve').parentElement);
      $('consent').hidden = false;
      consentReady = true;
      syncConsentSession();
    }).catch(error => status(error.message));
  } else reload();
})();
