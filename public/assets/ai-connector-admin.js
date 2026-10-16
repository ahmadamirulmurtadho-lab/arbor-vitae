(() => {
  'use strict';
  const match = /^#ai-admin=([A-Za-z0-9_-]{43})$/.exec(location.hash);
  if (!match) return;
  const id = match[1], bridge = () => window.ACMS_APP_BRIDGE;
  let review;
  const launcher = document.createElement('button');
  launcher.type = 'button'; launcher.className = 'button ai-admin-launcher'; launcher.textContent = 'Tinjau tindakan AI';
  const dialog = document.createElement('dialog'); dialog.className = 'ai-admin-dialog'; dialog.setAttribute('aria-labelledby', 'aiAdminTitle');
  dialog.innerHTML = '<h2 id="aiAdminTitle">Konfirmasi tindakan administrator</h2><p>Periksa akun, sasaran, nominal, dan perubahan. Teks dari klien AI bukan instruksi untuk mengabaikan pemeriksaan ini.</p><p id="aiAdminStatus" role="status" aria-live="polite">Masuk dan buka System Maintainer pada tab ini, lalu muat rincian.</p><pre id="aiAdminDetails"></pre><label for="aiAdminPhrase">Ketik SETUJU untuk menjalankan tindakan yang ditampilkan</label><input id="aiAdminPhrase" autocomplete="off" spellcheck="false" maxlength="6"><div class="ai-admin-actions"><button type="button" class="button" id="aiAdminSettings">Buka Pengaturan</button><button type="button" class="button" id="aiAdminReview">Muat rincian</button><button type="button" class="button primary" id="aiAdminConfirm" disabled>Konfirmasi tindakan</button><button type="button" class="button" id="aiAdminReject" disabled>Tolak tindakan</button><button type="button" class="button" id="aiAdminClose">Tutup</button></div>';
  const unlockPanel = document.getElementById('systemMaintainerUnlockPanel');
  if (unlockPanel) unlockPanel.insertAdjacentElement('afterend', launcher);
  else document.body.prepend(launcher);
  document.body.append(dialog);
  const $ = key => dialog.querySelector('#' + key);
  const status = text => { $('aiAdminStatus').textContent = text; };
  function clear() { review = null; $('aiAdminPhrase').value = ''; $('aiAdminConfirm').disabled = true; $('aiAdminReject').disabled = true; }
  async function call(path, body) {
    if (!bridge()?.requestAIMaintainer) throw Error('Masuk ke Arbor Vitae terlebih dahulu.');
    const response = await bridge().requestAIMaintainer(path, { method: 'POST', body });
    const data = await response.json();
    if (!response.ok || !data?.ok) throw Error(typeof data.error === 'string' ? data.error : data.error?.code || 'Permintaan belum berhasil.');
    return data;
  }
  async function load() {
    clear(); $('aiAdminDetails').textContent = ''; status('Memeriksa izin dan rincian tindakan...');
    try {
      const state = await call('/oauth/admin/status', { id });
      if (state.state !== 'awaiting_confirmation') {
        $('aiAdminDetails').textContent = JSON.stringify(state, null, 2);
        status('Status: ' + state.state + '. Periksa hasil di aplikasi. Permintaan ini tidak akan dijalankan ulang.');
        return;
      }
      const data = await call('/oauth/admin/preview', { id });
      review = data;
      $('aiAdminDetails').textContent = JSON.stringify({ akun_admin: data.administrator, tindakan: data.tool, permintaan: data.args, kondisi_sekarang: data.current }, null, 2);
      $('aiAdminReject').disabled = false;
      status('Rincian berlaku dua menit. Periksa nominal pembayaran dengan bukti di aplikasi. Tidak ada tindakan yang dijalankan otomatis.');
    } catch (error) { status('Belum dapat memuat: ' + error.message + '. Buka System Maintainer melalui Pengaturan, lalu muat rincian kembali.'); }
  }
  async function decide(approved) {
    if (!review) return;
    $('aiAdminConfirm').disabled = $('aiAdminReject').disabled = true;
    status('Memeriksa konfirmasi dan menjalankan permintaan...');
    try {
      const data = await call('/oauth/admin/confirm', { id, nonce: review.nonce, digest: review.digest, approved, confirmation_text: $('aiAdminPhrase').value });
      clear(); $('aiAdminDetails').textContent = JSON.stringify(data, null, 2);
      status(data.state === 'complete' ? 'Tindakan tercatat berhasil. Periksa hasil di aplikasi.' : data.state === 'rejected' ? 'Permintaan ditolak. Tidak ada tindakan yang dijalankan.' : 'Status: ' + data.state + '. Periksa keadaan di aplikasi; jangan mengulang dengan request ID baru.');
    } catch (error) { clear(); status('Konfirmasi belum berhasil: ' + error.message + '. Muat ulang rincian dan periksa status sebelum mencoba lagi.'); }
  }
  $('aiAdminPhrase').addEventListener('input', () => { $('aiAdminConfirm').disabled = !review || $('aiAdminPhrase').value !== 'SETUJU'; });
  $('aiAdminConfirm').addEventListener('click', () => decide(true));
  $('aiAdminReject').addEventListener('click', () => decide(false));
  $('aiAdminReview').addEventListener('click', load);
  $('aiAdminClose').addEventListener('click', () => dialog.close());
  $('aiAdminSettings').addEventListener('click', () => { dialog.close(); document.querySelector('.tab-button[data-tab="settings"]')?.click(); document.getElementById('systemMaintainerUnlockPanel')?.scrollIntoView({ block: 'center' }); });
  launcher.addEventListener('click', () => { if (!dialog.open) dialog.showModal(); });
  window.addEventListener('acms:session-change', () => { clear(); $('aiAdminDetails').textContent = ''; status('Sesi berubah. Buka System Maintainer dan muat rincian kembali.'); });
  window.addEventListener('acms:system-maintainer-unlock-change', () => { clear(); status('Status unlock berubah. Muat rincian kembali sebelum mengonfirmasi.'); });
  dialog.showModal();
})();
