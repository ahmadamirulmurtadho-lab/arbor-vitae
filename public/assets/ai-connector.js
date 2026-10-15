(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const pending = new URLSearchParams(location.search).get('pending');
  const status = message => { $('status').textContent = message; };
  function session() {
    const raw = sessionStorage.getItem('acms_supabase_session_v2') || localStorage.getItem('acms_supabase_session_v2');
    const value = raw && JSON.parse(raw);
    if (!value?.access_token || value.expires_at * 1000 <= Date.now()) throw Error('Sesi login berakhir. Buka Arbor Vitae untuk masuk, lalu ulangi koneksi dari klien AI.');
    return value;
  }
  async function call(path, body, authenticated = true) {
    const headers = { 'Content-Type': 'application/json' };
    if (authenticated) headers.Authorization = `Bearer ${session().access_token}`;
    const response = await fetch(path, { method: 'POST', credentials: 'same-origin', headers, body: JSON.stringify(body) });
    const data = await response.json();
    if (!response.ok) throw Error('Permintaan gagal: ' + (data.error || data.code || response.status) + '. Muat ulang atau masuk kembali.');
    return data;
  }
  async function decide(approved) {
    $('approve').disabled = $('deny').disabled = true;
    status(approved ? 'Menghubungkan akun...' : 'Menolak permintaan...');
    try { const data = await call('/oauth/approve', { id: pending, approved }, approved); location.assign(data.redirect); }
    catch (error) { status(error.message); $('approve').disabled = $('deny').disabled = false; }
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
  if (pending) {
    call('/oauth/pending', { id: pending }, false).then(data => {
      $('client').textContent = `${data.client_name} meminta akses. Tujuan kembali: ${data.redirect_host}. Nama klien diberikan oleh pembuat klien; periksa tujuan sebelum menyetujui.`;
      for (const scope of data.scopes) { const li = document.createElement('li'); li.textContent = `${scope.name}: ${scope.description}`; $('scopes').append(li); }
      try { const current = session(); $('account').textContent = 'Akun: ' + (current.user?.email || current.user?.id || 'sesi aktif'); }
      catch (error) { $('approve').disabled = true; status(error.message); }
      $('consent').hidden = false;
      if (!$('approve').disabled) status('Periksa akun dan izin sebelum mengizinkan koneksi.');
    }).catch(error => status(error.message));
  } else reload();
})();
