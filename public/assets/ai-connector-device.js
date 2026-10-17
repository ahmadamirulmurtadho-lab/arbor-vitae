import { financeDeviceCapabilities } from './ai-connector-finance-contract.js';

function financeAccessReady(runtime, userId) {
  return runtime.ACMS_FINANCE_SYNC?.isEnabledForUser?.(userId) === true || runtime.ACMS_PRIVACY?.isUnlocked?.() === true;
}

export async function executeFinanceOperation(id, input, runtime = globalThis) {
  const capability = financeDeviceCapabilities.find(item => item.id === id);
  const bridge = runtime.ACMS_APP_BRIDGE;
  if (!capability || !bridge?.getCurrentUser?.()?.id || bridge.isDemoMode?.() || !financeAccessReady(runtime, bridge.getCurrentUser().id)) throw Error('Masuk ke Finance dan buka Privacy Vault pada tab ini. Mode Demo tidak dapat dipasangkan.');
  if (bridge.isFinanceDataReady?.() !== true) throw Error('Data Finance untuk akun dan periode ini belum selesai dimuat. Buka kembali Finance sampai pemuatan berhasil.');
  if (capability.handler === 'finance.query') {
    const snapshot = bridge.getCompanionFinanceSnapshot();
    const query = runtime.ACMSCompanionFinanceQuery.plan(input.question) || (/\b(pengeluaran|pemasukan|cashflow|arus kas|equity|posisi keuangan|ringkasan|laporan)\b/i.test(input.question) ? { kind: 'rich_summary' } : null);
    if (!query) throw Error('Pertanyaan belum didukung perencana Finance. Gunakan laporan atau grafik native.');
    return runtime.ACMSCompanionFinanceQuery.execute(query, snapshot);
  }
  if (capability.handler.startsWith('read.')) {
    const kind = capability.handler.slice(5), snapshot = bridge.getSnapshot();
    if (kind === 'planning') return runtime.ACMS_FINANCE_PLANNING.getPlanningSnapshot();
    const field = { treasury: 'accounts', transactions: 'transactions', categories: 'categories', recurring: 'recurring', periods: 'periods' }[kind];
    return { period: snapshot.period, rows: snapshot[field].slice(0, 200), truncated: snapshot[field].length > 200, source: 'loaded_device_runtime' };
  }
  if (capability.handler === 'planning.openReconciliation') {
    await runtime.ACMS_FINANCE_PLANNING.openReconciliation(input.account_id);
    return { handoff: true, message: 'Selesaikan rekonsiliasi pada dialog Finance native. Membuka dialog belum menyimpan perubahan.' };
  }
  if (capability.handler === 'planning.savePlan') return runtime.ACMS_FINANCE_PLANNING.savePlan(input);
  const fn = bridge[capability.handler];
  if (typeof fn !== 'function') throw Error('Fungsi Finance native belum tersedia pada versi aplikasi ini.');
  return fn(input);
}

if (typeof document !== 'undefined') {
  const match = /^#ai-(device|finance)=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if (match) setupDeviceReview(match[1], match[2]);
}

function setupDeviceReview(kind, id) {
  const bridge = () => window.ACMS_APP_BRIDGE;
  let review = null, busy = false, loading = false, generation = 0, awaitingFinance = false, share = null;
  const dialog = document.createElement('dialog'); dialog.className = 'ai-admin-dialog ai-device-dialog'; dialog.setAttribute('aria-labelledby', 'aiDeviceTitle');
  dialog.innerHTML = '<h2 id="aiDeviceTitle">Finance melalui perangkat ini</h2><p>Periksa akun dan permintaan dari klien AI. Setiap operasi tetap memerlukan persetujuan Anda. Hasil keuangan tetap di perangkat, kecuali ringkasan yang Anda pilih untuk dibagikan. Kunci Privacy Vault tetap di perangkat.</p><p id="aiDeviceStatus" role="status" aria-live="polite"></p><button class="button" id="aiDeviceOpenFinance" type="button">Masuk dan buka Finance</button><pre id="aiDeviceDetails"></pre><pre id="aiDeviceSummary"></pre><button class="button" id="aiDeviceShare" type="button" hidden>Bagikan ringkasan ini ke klien AI</button><label><input id="aiDeviceRead" type="checkbox" disabled> Izinkan pembacaan pada perangkat ini</label><label><input id="aiDeviceWrite" type="checkbox" disabled> Izinkan persiapan perubahan; setiap operasi tetap dikonfirmasi</label><label for="aiDevicePhrase">Ketik SETUJU untuk permintaan yang ditampilkan</label><input id="aiDevicePhrase" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="6" aria-describedby="aiDeviceHint"><p id="aiDeviceHint" role="status" aria-live="polite"></p><div class="ai-admin-actions"><button class="button" id="aiDeviceLoad" type="button">Muat permintaan</button><button class="button" id="aiDeviceApprove" type="button" aria-describedby="aiDeviceHint" disabled>Setujui permintaan ini</button><button class="button" id="aiDeviceRevoke" type="button">Cabut pairing</button><button class="button" id="aiDeviceClose" type="button">Tutup</button></div>';
  const launcher = document.createElement('button'); launcher.className = 'button ai-admin-launcher ai-device-launcher'; launcher.type = 'button'; launcher.textContent = 'Tinjau permintaan Finance AI';
  document.body.append(launcher, dialog);
  const $ = key => dialog.querySelector('#aiDevice' + key), status = text => { $('Status').textContent = text; };
  const user = () => bridge()?.getCurrentUser?.()?.id;
  const pairKey = () => 'av-ai-device:' + user();
  const localPair = () => { try { return JSON.parse(sessionStorage.getItem(pairKey()) || 'null'); } catch { return null; } };
  const receiptKey = () => 'av-ai-receipt:' + user() + ':' + id;
  const call = (action, body) => bridge().requestThalamus('/oauth/device/' + action, { method: 'POST', body });
  const digest = async value => {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value))));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const snapshot = input => ({ native: bridge().getSnapshot(), planning: input.account_id ? window.ACMS_FINANCE_PLANNING?.getPlan?.(input.account_id) : null });
  function prerequisite() {
    if (!user()) return 'Masuk ke Arbor Vitae, lalu buka Finance pada tab ini. Tekan Masuk dan buka Finance untuk melanjutkan.';
    if (bridge().isDemoMode?.()) return 'Mode Demo tidak dapat dipasangkan. Masuk dengan akun Arbor Vitae Anda.';
    if (!navigator.onLine) return 'Perangkat offline. Sambungkan kembali, lalu muat permintaan. Tidak ada operasi yang dijalankan.';
    if (!financeAccessReady(window, user()) || document.getElementById('appView')?.classList.contains('hidden')) return 'Buka Finance pada tab ini. Vault lama memerlukan PIN atau kunci perangkat tepercaya; mode Finance server memakai akses akun yang telah diaktifkan.';
    if (bridge().isFinanceDataReady?.() !== true) return 'Data Finance belum selesai dimuat. Buka kembali Finance sampai pemuatan berhasil.';
    return '';
  }
  function runtimeReady() { const reason = prerequisite(); if (reason) throw Error(reason); }
  function updateApproval() {
    const reason = busy ? 'Menunggu hasil. Jangan membuat permintaan baru.' : loading ? 'Sedang memuat permintaan...' : !review ? 'Muat permintaan setelah Finance terbuka.' : prerequisite() || (review.user !== user() ? 'Akun berubah. Muat ulang permintaan.' : kind === 'device' && !$('Read').checked ? 'Centang izin pembacaan untuk pairing ini.' : $('Phrase').value !== 'SETUJU' ? 'Ketik SETUJU setelah memeriksa permintaan.' : 'Siap disetujui. Tekan Setujui permintaan ini.');
    $('Approve').disabled = busy || loading || !review || Boolean(prerequisite()) || review.user !== user() || (kind === 'device' && !$('Read').checked) || $('Phrase').value !== 'SETUJU';
    $('Hint').textContent = reason;
    $('Load').disabled = busy || loading;
    $('OpenFinance').disabled = busy || loading;
    $('OpenFinance').hidden = !prerequisite();
    $('OpenFinance').textContent = user() ? 'Buka kembali Finance' : 'Masuk dan buka Finance';
    $('Revoke').disabled = busy || loading || !user();
  }
  function clear() { review = null; $('Phrase').value = ''; $('Read').checked = $('Write').checked = false; $('Read').disabled = $('Write').disabled = true; updateApproval(); }
  function resetShared() { share = null; $('Share').hidden = true; $('Share').disabled = false; $('Summary').textContent = ''; $('Details').textContent = ''; }
  function errorText(error) {
    const code = error.details?.error?.code || error.details?.error || error.code || error.message;
    return ({ pairing_consent_invalid: 'Tautan pairing kedaluwarsa atau sudah dipakai. Minta tautan pairing baru dari klien AI.', device_not_found: 'Permintaan pairing tidak ditemukan untuk akun ini. Periksa akun atau minta tautan baru.', device_revoked: 'Pairing sudah dicabut. Minta tautan pairing baru.', connection_inactive: 'Koneksi AI tidak aktif. Hubungkan kembali klien AI.', operation_not_found: 'Permintaan operasi tidak ditemukan untuk akun ini.', review_stale_or_replayed: 'Peninjauan kedaluwarsa atau sudah digunakan. Muat ulang permintaan.' })[code] || error.message;
  }
  async function load() {
    if (busy || loading) return;
    const turn = ++generation, actor = user(); loading = true;
    clear(); resetShared(); status('Memeriksa akun dan permintaan...');
    const current = () => turn === generation && actor === user();
    try {
      runtimeReady();
      if (kind === 'device') {
        const pair = await call('pair-load', { id });
        if (!current()) return;
        if (pair.user_id !== actor || pair.device_id !== id) throw Error('Identitas permintaan tidak cocok dengan akun dan tautan ini.');
        $('Details').textContent = JSON.stringify({ akun: pair.user_id, koneksi: pair.connection_id, status: pair.state, perubahan_diminta: pair.requested_write }, null, 2);
        if (pair.state === 'expired') { status('Tautan pairing kedaluwarsa. Minta tautan pairing baru dari klien AI.'); return; }
        if (pair.state !== 'prepared') { status(localPair()?.device_id === id ? 'Pairing aktif pada tab ini. Setiap operasi berikutnya tetap dikonfirmasi.' : 'Pairing sudah dipakai pada tab lain atau kunci tab tidak tersedia. Kembali ke tab asal atau minta tautan pairing baru; jangan gunakan ulang tautan ini.'); return; }
        $('Read').disabled = false; $('Write').disabled = !pair.requested_write;
        review = { user: actor, pair };
      } else {
        const pair = localPair();
        if (!pair || pair.user_id !== user()) throw Error('Pairing belum tersedia di tab ini. Buka tautan pairing dari klien AI pada tab ini terlebih dahulu.');
        const operation = await call('load', { id, device_token: pair.device_token });
        if (!current()) return;
        if (operation.user_id !== actor) throw Error('Akun permintaan berubah. Muat ulang.');
        if (operation.device_id !== pair.device_id) throw Error('Permintaan ditujukan ke perangkat lain.');
        const captured = snapshot(operation.input), native = captured.native;
        const target = { periode: native.period, transaksi: native.transactions?.find(row => row.id === operation.input.transaction_id), transfer_rutin: native.recurring?.find(row => row.id === operation.input.recurring_id), treasury: native.accounts?.filter(row => [operation.input.account_id, operation.input.from_account_id, operation.input.to_account_id].includes(row.id)), kategori: native.categories?.find(row => row.id === operation.input.category_id), perencanaan: captured.planning };
        $('Details').textContent = JSON.stringify({ akun: operation.user_id, tindakan: operation.capability, input: operation.input, kondisi_sekarang_di_perangkat: target, status: operation.state }, null, 2);
        const prior = JSON.parse(sessionStorage.getItem(receiptKey()) || 'null');
        if (prior?.outcome) {
          await call('finish', { id, device_token: pair.device_token, receipt: prior.receipt, state: prior.outcome });
          status('Status sebelumnya dikirim ulang tanpa menjalankan transaksi ulang: ' + prior.outcome); return;
        }
        if (prior || operation.state !== 'pending') { status('Status: ' + operation.state + '. Periksa catatan Finance; permintaan tidak dijalankan ulang.'); return; }
        const fingerprint = await digest(captured);
        if (!current()) return;
        const approved = await call('review', { id, device_token: pair.device_token, snapshot: fingerprint });
        if (!current()) return;
        review = { user: actor, pair, operation, snapshot: fingerprint, nonce: approved.nonce };
      }
      status('Periksa permintaan. Persetujuan hanya berlaku untuk tindakan yang ditampilkan.');
    } catch (error) { if (current()) status('Belum dapat memuat: ' + errorText(error)); }
    finally { if (turn === generation) { loading = false; updateApproval(); } }
  }
  async function approve() {
    updateApproval(); if ($('Approve').disabled) return;
    const r = review; busy = true; updateApproval();
    try {
      runtimeReady(); if (r.user !== user()) throw Error('Akun berubah. Muat ulang permintaan.');
      if (kind === 'device') {
        const pair = await call('pair-approve', { id, read: $('Read').checked, write: $('Write').checked });
        if (r.user !== user()) throw Error('Akun berubah setelah persetujuan. Kembali ke akun asal untuk memeriksa pairing.');
        sessionStorage.setItem(pairKey(), JSON.stringify(pair));
        status('Pairing aktif pada tab ini. Device ID: ' + pair.device_id);
      } else {
        if (!navigator.locks) throw Error('Browser ini belum mendukung penguncian operasi perangkat. Gunakan browser yang mendukung Web Locks.');
        await navigator.locks.request('av-finance-ai:' + user(), { ifAvailable: true }, async lock => {
          if (!lock) throw Error('Operasi Finance lain sedang berjalan pada perangkat ini.');
          if (r.user !== user() || r.snapshot !== await digest(snapshot(r.operation.input))) throw Error('Data/periode berubah sejak peninjauan. Muat ulang sebelum menyetujui.');
          runtimeReady();
          const started = await call('begin', { id, device_token: r.pair.device_token, snapshot: r.snapshot, nonce: r.nonce });
          const receipt = { receipt: started.receipt }; sessionStorage.setItem(receiptKey(), JSON.stringify(receipt));
          let outcome = 'uncertain';
          try {
            runtimeReady();
            if (r.user !== user()) throw Error('Sesi berubah sebelum eksekusi.');
            const result = await executeFinanceOperation(r.operation.capability, { ...r.operation.input, mutation_id: 'ai-' + id });
            if (result?.handoff) status(result.message);
            else { $('Details').textContent = JSON.stringify(result, null, 2); status('Operasi selesai pada perangkat. Hasil keuangan di bawah ini tidak dikirim ke Worker atau klien AI.'); }
            outcome = result?.handoff ? 'handoff' : 'complete';
            if (r.operation.capability === 'query') {
              const summary = 'Periode data ' + (result.period?.start || '') + ' sampai ' + (result.period?.end || '') + '. ' + String(window.ACMSCompanionFinanceQuery.format(result));
              if (summary.length <= 2000 && summary.trim()) {
                share = { summary, user: r.user, device_token: r.pair.device_token };
                $('Summary').textContent = 'Ringkasan yang dapat Anda bagikan ke klien AI: ' + summary;
                $('Share').hidden = false;
              }
            }
          } finally {
            receipt.outcome = outcome; sessionStorage.setItem(receiptKey(), JSON.stringify(receipt));
            await call('finish', { id, device_token: r.pair.device_token, receipt: started.receipt, state: outcome });
          }
        });
      }
    } catch (error) { status('Belum dapat dipastikan: ' + errorText(error) + ' Periksa Finance sebelum membuat permintaan baru.'); }
    finally { busy = false; clear(); }
  }
  $('Share').addEventListener('click', async () => {
    if (busy || !share) return;
    try {
      runtimeReady(); if (share.user !== user()) throw Error('Akun berubah.');
      if (!window.confirm('Bagikan hanya ringkasan yang ditampilkan ke klien AI pada koneksi ini selama dua menit?')) return;
      $('Share').disabled = true;
      await call('share', { id, device_token: share.device_token, summary: share.summary });
      share = null; $('Share').hidden = true;
      status('Ringkasan pilihan Anda tersedia untuk koneksi AI ini selama dua menit. Minta klien mengulangi request ID yang sama.');
    } catch (error) { $('Share').disabled = false; status('Ringkasan belum terkonfirmasi terkirim: ' + error.message); }
  });
  $('Read').closest('label').hidden = $('Write').closest('label').hidden = kind !== 'device';
  $('Phrase').addEventListener('input', updateApproval);
  $('Read').addEventListener('change', updateApproval); $('Write').addEventListener('change', updateApproval);
  $('Load').addEventListener('click', load); $('Approve').addEventListener('click', approve);
  $('Close').addEventListener('click', () => dialog.close());
  $('Revoke').addEventListener('click', async () => {
    if (busy) return;
    try { const pair = localPair(); await call('pair-revoke', { id: kind === 'device' ? id : pair.device_id }); sessionStorage.removeItem(pairKey()); clear(); share = null; $('Share').hidden = true; $('Summary').textContent = ''; $('Details').textContent = ''; status('Pairing dicabut. Permintaan berikutnya ditolak.'); }
    catch (error) { status('Pencabutan belum terkonfirmasi: ' + error.message); }
  });
  function showReview() { if (!dialog.open) dialog.showModal(); updateApproval(); if (!review && !prerequisite()) void load(); else if (!review) status(prerequisite()); }
  async function openFinance() {
    if (busy || loading) return;
    awaitingFinance = true; dialog.close();
    if (!user()) { document.querySelector('#loginForm input')?.focus(); return; }
    try {
      await bridge().openFinanceWorkspace();
      if (!awaitingFinance) return;
      awaitingFinance = false; showReview();
    } catch (error) { awaitingFinance = false; showReview(); status('Finance belum terbuka: ' + error.message); }
  }
  $('OpenFinance').addEventListener('click', openFinance);
  launcher.addEventListener('click', showReview);
  showReview();
  window.addEventListener('acms:session-change', () => { generation++; loading = false; clear(); resetShared(); status('Sesi berubah. Muat ulang untuk memeriksa akun.'); if (awaitingFinance && user() && !bridge().isDemoMode?.()) void openFinance(); });
  window.addEventListener('acms:app-render', () => { updateApproval(); if (awaitingFinance && !prerequisite()) { awaitingFinance = false; showReview(); } });
  window.addEventListener('offline', () => { generation++; loading = false; clear(); status(prerequisite()); });
  window.addEventListener('online', updateApproval);
  window.addEventListener('hashchange', () => { if (!busy && location.hash !== '#ai-' + kind + '=' + id) location.reload(); });
}
