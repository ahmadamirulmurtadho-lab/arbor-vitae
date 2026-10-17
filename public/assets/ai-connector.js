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
  let learningTerms = null;
  let refreshingSession;
  function decisionControls() {
    $('approve').parentElement.setAttribute('aria-busy', String(deciding));
    $('deny').disabled = deciding || !consentReady;
    try { session(); $('approve').disabled = deciding || !consentReady; }
    catch { $('approve').disabled = true; }
  }
  function storedSession() {
    let value;
    try {
      const raw = sessionStorage.getItem('acms_supabase_session_v2') || localStorage.getItem('acms_supabase_session_v2');
      value = raw && JSON.parse(raw);
    } catch {}
    return value;
  }
  function session() {
    const value=storedSession();
    if (typeof value?.access_token !== 'string' || !value.access_token || !Number.isFinite(value.expires_at) || value.expires_at * 1000 <= Date.now()) throw Error('Sesi login tidak tersedia atau berakhir. Tekan Buka Arbor Vitae untuk masuk pada tab ini. Setelah login, halaman izin akan terbuka otomatis; jangan menekan Kembali di browser.');
    return value;
  }
  async function freshSession(){
    const current=storedSession();
    if(current?.expires_at*1000>Date.now()+60000||!current?.refresh_token)return session();
    if(refreshingSession)return refreshingSession;
    refreshingSession=(async()=>{
      const config=window.ACMS_CONFIG||{},key=config.supabasePublishableKey||config.supabaseAnonKey;
      if(!config.supabaseUrl||!key)return session();
      const response=await fetch(config.supabaseUrl.replace(/\/$/,'')+'/auth/v1/token?grant_type=refresh_token',{method:'POST',headers:{apikey:key,'Content-Type':'application/json'},body:JSON.stringify({refresh_token:current.refresh_token}),signal:AbortSignal.timeout(10000)});
      if(!response.ok)return session();
      const data=await response.json();
      if(data.user?.id!==current.user?.id||storedSession()?.user?.id!==current.user?.id||!data.access_token||!data.refresh_token)throw Error('Akun berubah saat sesi diperbarui. Buka Arbor Vitae untuk melanjutkan.');
      const next={...current,...data,expires_at:Number(data.expires_at||Math.floor(Date.now()/1000)+data.expires_in)};
      sessionStorage.setItem('acms_supabase_session_v2',JSON.stringify(next));
      if(localStorage.getItem('acms_supabase_session_v2'))localStorage.setItem('acms_supabase_session_v2',JSON.stringify(next));
      return session();
    })().finally(()=>{refreshingSession=null;});
    return refreshingSession;
  }
  async function syncConsentSession() {
    if (!pending || !consentReady || deciding) return;
    let identity = '', account = '', message;
    try {
      const current = await freshSession();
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
    if (authenticated) headers.Authorization = `Bearer ${(await freshSession()).access_token}`;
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
      if (controller.signal.aborted || error instanceof TypeError) throw Object.assign(Error('Hasil belum terkonfirmasi. Tekan Izinkan koneksi untuk melanjutkan permintaan yang sama saat jaringan pulih.'), { uncertain: true });
      throw error;
    } finally { clearTimeout(timer); }
  }
  async function decide(approved) {
    if (deciding || !consentReady) return;
    deciding = true;
    decisionControls();
    status(approved ? 'Menghubungkan akun...' : 'Menolak permintaan...');
    try {
      const selectedScopes = [...$('scopes').querySelectorAll('input:checked')].map(input => input.value).filter(scope => !scope.startsWith('finance:') || $('server-finance').checked);
      const decision = { id: pending, approved, ...(approved ? { persistent: true, server_finance: !$('finance-choice').hidden && $('server-finance').checked, admin_delegation: !$('admin-choice').hidden && $('admin-delegation').checked, selected_scopes: selectedScopes, ...(learningTerms && selectedScopes.some(scope => scope.startsWith('learning:')) ? { learning_terms: learningTerms } : {}) } : {}) };
      let data;
      for(let attempt=0;attempt<2;attempt++){
        try{data=await call('/oauth/approve',decision,approved);break;}
        catch(error){if(!error.uncertain||attempt===1)throw error;status('Mencoba kembali menyimpan persetujuan yang sama...');}
      }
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
      if (error.code === 'invalid_authorization_request') consentReady = false;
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
          button.disabled = true;
          try { await call('/oauth/disconnect', { id: connection.id }); await reload(); }
          catch (error) { status(error.message); button.disabled = false; }
        });
        const mode = document.createElement('p'); mode.textContent = 'Berlaku sampai dicopot atau dicabut. Finance server: ' + (connection.scopes.some(scope=>scope.startsWith('finance:')) ? 'diizinkan' : 'tidak diizinkan') + '. Delegasi admin: ' + (connection.delegation?.admin ? 'diizinkan' : 'tidak diizinkan') + '.';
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
      if (data.learning_consent) {
        learningTerms = { version: data.learning_consent.version, content_hash: data.learning_consent.content_hash };
        $('learning-terms').hidden = false;
        $('learning-document').textContent = data.learning_consent.text;
        for (const affirmation of data.learning_consent.affirmations) { const row = document.createElement('li'); row.textContent = affirmation.label; $('learning-affirmations').append(row); }
      }
      $('consent').insertBefore($('status'), $('approve').parentElement);
      $('consent').hidden = false;
      consentReady = true;
      syncConsentSession();
    }).catch(error => status(error.message));
  } else reload();
})();
