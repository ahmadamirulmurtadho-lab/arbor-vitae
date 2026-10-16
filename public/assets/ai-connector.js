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
      const data = await call('/oauth/approve', { id: pending, approved }, approved);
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
        row.append(label, button); $('connections').append(row);
      }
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
      for (const scope of data.scopes) { const li = document.createElement('li'); li.textContent = `${scope.name}: ${scope.description}`; $('scopes').append(li); }
      $('consent').insertBefore($('status'), $('approve').parentElement);
      $('consent').hidden = false;
      consentReady = true;
      syncConsentSession();
    }).catch(error => status(error.message));
  } else reload();
})();
