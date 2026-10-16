import { financeDeviceCapabilities } from './ai-connector-finance-contract.js';

export async function executeFinanceOperation(id, input, runtime = globalThis) {
  const capability = financeDeviceCapabilities.find(item => item.id === id);
  const bridge = runtime.ACMS_APP_BRIDGE;
  if (!capability || !bridge?.getCurrentUser?.()?.id || bridge.isDemoMode?.() || !runtime.ACMS_PRIVACY?.isUnlocked?.()) throw Error('Masuk ke Finance dan buka Privacy Vault pada tab ini. Mode Demo tidak dapat dipasangkan.');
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
  let review = null, busy = false, share = null;
  const dialog = document.createElement('dialog'); dialog.className = 'ai-admin-dialog ai-device-dialog'; dialog.setAttribute('aria-labelledby', 'aiDeviceTitle');
  dialog.innerHTML = '<h2 id="aiDeviceTitle">Finance melalui perangkat ini</h2><p>Periksa akun dan permintaan dari klien AI. Hasil keuangan tampil di perangkat ini; klien AI menerima status operasi. Untuk pertanyaan Finance, Anda dapat memilih membagikan ringkasan yang ditampilkan selama dua menit. Kunci Privacy Vault tetap di perangkat.</p><p id="aiDeviceStatus" role="status" aria-live="polite">Masuk, buka Finance dan Privacy Vault, lalu muat permintaan.</p><pre id="aiDeviceDetails"></pre><pre id="aiDeviceSummary"></pre><button class="button" id="aiDeviceShare" type="button" hidden>Bagikan ringkasan ini ke klien AI</button><label><input id="aiDeviceRead" type="checkbox"> Izinkan pembacaan pada perangkat ini</label><label><input id="aiDeviceWrite" type="checkbox"> Izinkan persiapan perubahan; setiap operasi tetap dikonfirmasi</label><label for="aiDevicePhrase">Ketik SETUJU untuk permintaan yang ditampilkan</label><input id="aiDevicePhrase" autocomplete="off" spellcheck="false" maxlength="6"><div class="ai-admin-actions"><button class="button" id="aiDeviceLoad" type="button">Muat permintaan</button><button class="button" id="aiDeviceApprove" type="button" disabled>Setujui permintaan ini</button><button class="button" id="aiDeviceRevoke" type="button">Cabut pairing</button><button class="button" id="aiDeviceClose" type="button">Tutup</button></div>';
  const launcher = document.createElement('button'); launcher.className = 'button ai-admin-launcher'; launcher.type = 'button'; launcher.textContent = 'Tinjau permintaan Finance AI';
  (document.getElementById('tab-settings') || document.body).append(launcher); document.body.append(dialog);
  const $ = key => dialog.querySelector('#aiDevice' + key), status = text => { $('Status').textContent = text; };
  const user = () => bridge()?.getCurrentUser?.()?.id;
  const pairKey = () => 'av-ai-device:' + user();
  const localPair = () => JSON.parse(sessionStorage.getItem(pairKey()) || 'null');
  const receiptKey = () => 'av-ai-receipt:' + user() + ':' + id;
  const call = (action, body) => bridge().requestThalamus('/oauth/device/' + action, { method: 'POST', body });
  const digest = async value => {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(value))));
    return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  };
  const snapshot = input => ({ native: bridge().getSnapshot(), planning: input.account_id ? window.ACMS_FINANCE_PLANNING?.getPlan?.(input.account_id) : null });
  function runtimeReady() {
    if (!user() || bridge().isDemoMode?.() || !window.ACMS_PRIVACY?.isUnlocked?.() || document.getElementById('appView')?.classList.contains('hidden')) throw Error('Masuk dan buka Finance serta Privacy Vault pada tab ini terlebih dahulu.');
    if (!navigator.onLine) throw Error('Perangkat offline. Permintaan belum dijalankan.');
    if (bridge().isFinanceDataReady?.() !== true) throw Error('Data Finance belum selesai dimuat. Buka kembali Finance sampai pemuatan berhasil.');
  }
  function clear() { review = null; $('Approve').disabled = true; $('Phrase').value = ''; }
  async function load() {
    if (busy) return;
    clear(); share = null; $('Share').hidden = true; $('Summary').textContent = ''; $('Details').textContent = ''; status('Memeriksa akun dan permintaan...');
    try {
      runtimeReady();
      if (kind === 'device') {
        const pair = await call('pair-load', { id });
        $('Details').textContent = JSON.stringify({ akun: pair.user_id, koneksi: pair.connection_id, status: pair.state, perubahan_diminta: pair.requested_write }, null, 2);
        $('Write').disabled = !pair.requested_write; $('Write').checked = false; $('Read').checked = false;
        if (pair.state !== 'prepared') { status('Pairing sudah aktif. Gunakan device ID ini pada klien AI.'); return; }
        review = { user: user(), pair };
      } else {
        const pair = localPair();
        if (!pair || pair.user_id !== user()) throw Error('Pairing belum tersedia di tab ini. Buka tautan pairing dari klien AI pada tab ini terlebih dahulu.');
        const operation = await call('load', { id, device_token: pair.device_token });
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
        const current = await digest(captured);
        const approved = await call('review', { id, device_token: pair.device_token, snapshot: current });
        review = { user: user(), pair, operation, snapshot: current, nonce: approved.nonce };
      }
      status('Periksa permintaan. Persetujuan hanya berlaku untuk tindakan yang ditampilkan.');
      $('Approve').disabled = $('Phrase').value !== 'SETUJU';
    } catch (error) { status('Belum dapat memuat: ' + error.message); }
  }
  async function approve() {
    if (busy || !review || $('Phrase').value !== 'SETUJU') return;
    const r = review; busy = true; $('Approve').disabled = true;
    try {
      runtimeReady(); if (r.user !== user()) throw Error('Akun berubah. Muat ulang permintaan.');
      if (kind === 'device') {
        const pair = await call('pair-approve', { id, read: $('Read').checked, write: $('Write').checked });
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
    } catch (error) { status('Belum dapat dipastikan: ' + error.message + ' Periksa Finance sebelum membuat permintaan baru.'); }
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
  $('Phrase').addEventListener('input', () => { $('Approve').disabled = busy || !review || $('Phrase').value !== 'SETUJU'; });
  $('Load').addEventListener('click', load); $('Approve').addEventListener('click', approve);
  $('Close').addEventListener('click', () => dialog.close());
  $('Revoke').addEventListener('click', async () => {
    if (busy) return;
    try { const pair = localPair(); await call('pair-revoke', { id: kind === 'device' ? id : pair.device_id }); sessionStorage.removeItem(pairKey()); clear(); share = null; $('Share').hidden = true; $('Summary').textContent = ''; $('Details').textContent = ''; status('Pairing dicabut. Permintaan berikutnya ditolak.'); }
    catch (error) { status('Pencabutan belum terkonfirmasi: ' + error.message); }
  });
  launcher.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); });
  dialog.showModal();
  window.addEventListener('acms:session-change', () => { if (!busy) { clear(); share = null; $('Share').hidden = true; $('Summary').textContent = ''; $('Details').textContent = ''; status('Sesi berubah. Muat ulang untuk memeriksa akun.'); } });
  window.addEventListener('hashchange', () => { if (!busy && location.hash !== '#ai-' + kind + '=' + id) location.reload(); });
}
