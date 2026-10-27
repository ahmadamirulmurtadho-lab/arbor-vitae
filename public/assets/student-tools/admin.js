(() => {
  'use strict';
  const el = (tag, text, cls) => {const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n;};
  const button = (text, fn) => {const n = el('button', text); n.type = 'button'; n.onclick = fn; return n;};
  const field = (name, type = 'text', max = 200) => {const label = el('label', name), input = el('input'); input.type = type; input.maxLength = max; label.append(input); return {label, input};};
  const choose = (entries, label) => {const n = el('select'); n.setAttribute('aria-label', label); for (const [value, title] of entries) {const o = el('option', title); o.value = value; n.append(o);} return n;};
  function attach(header, context) {
    if (!context.catalog.can_manage) return;
    const controls = el('div', '', 'student-admin-controls'), menu = el('div', '', 'student-admin-menu');
    const trigger = button('⋮', () => {menu.hidden = !menu.hidden; trigger.setAttribute('aria-expanded', String(!menu.hidden)); if (!menu.hidden) menu.querySelector('button')?.focus();});
    trigger.className = 'student-admin-trigger'; trigger.setAttribute('aria-label', 'Kelola Student Tools'); trigger.setAttribute('aria-expanded', 'false'); menu.hidden = true;
    const action = (label, fn) => menu.append(button(label, () => {menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); fn();}));
    action('Tambah layanan', () => add(context, trigger)); action('Hapus layanan', () => remove(context, trigger));
    action('Arsipkan layanan', () => archive(context, trigger, false));
    action('Pulihkan arsip', () => archive(context, trigger, true));
    action('Atur urutan', () => reorder(context, trigger));
    if (context.catalog.can_configure_api) action('Konfigurasi API', () => credentials(context, trigger));
    controls.append(trigger, menu); header.append(controls);
    controls.addEventListener('focusout', event => {if (!controls.contains(event.relatedTarget)) {menu.hidden = true; trigger.setAttribute('aria-expanded', 'false');}});
    controls.addEventListener('keydown', event => {if (event.key === 'Escape') {event.preventDefault(); menu.hidden = true; trigger.setAttribute('aria-expanded', 'false'); trigger.focus();}});
  }
  function modal(context, title, trigger) {
    const dialog = el('dialog', '', 'student-admin-dialog'), body = el('div'), status = el('p'), footer = el('footer');
    status.setAttribute('role', 'status'); dialog.setAttribute('aria-label', title); footer.append(button('Tutup', () => dialog.close())); dialog.append(el('h2', title), body, status, footer); context.root.append(dialog);
    dialog.addEventListener('close', () => {dialog.querySelectorAll('input').forEach(n => n.value = ''); dialog.remove(); if (trigger.isConnected) trigger.focus();}, {once: true}); dialog.showModal();
    return {dialog, body, status};
  }
  function add(context, trigger) {
    const view = modal(context, 'Tambah layanan', trigger), form = el('form'), type = choose([['custom', 'Situs lainnya'], ...(context.catalog.available_defaults || []).map(i => [i.id, i.name])], 'Layanan yang ditambahkan');
    const group = el('div', '', 'student-admin-fields'), name = field('Nama layanan', 'text', 60), url = field('Alamat situs HTTPS', 'url', 2000), category = field('Kategori', 'text', 60), description = field('Deskripsi', 'text', 200);
    name.input.required = url.input.required = category.input.required = true; url.input.placeholder = 'https://'; group.append(name.label, url.label, category.label, description.label);
    type.onchange = () => {group.hidden = type.value !== 'custom'; for (const f of [name, url, category, description]) f.input.disabled = group.hidden;};
    const submit = el('button', 'Tambahkan'); submit.type = 'submit'; form.append(type, group, el('p', 'Situs dibuka di browser internal. Sebagian penyedia membatasi tampilan tertanam.'), submit); view.body.append(form);
    form.onsubmit = async event => {
      event.preventDefault(); if (!form.reportValidity()) return; submit.disabled = true; view.status.textContent = 'Menambahkan layanan…';
      try {const body = {expected_revision: context.catalog.revision, ...(type.value === 'custom' ? {action: 'add', service: {name: name.input.value, officialUrl: url.input.value, category: category.input.value, description: description.input.value}} : {action: 'restore', id: type.value})}; await context.request('/api/student-tools/catalog', {method: 'POST', body}); view.dialog.close(); await context.reload();}
      catch (error) {view.status.textContent = error.message;} finally {submit.disabled = false;}
    };
  }
  function remove(context, trigger) {
    const view = modal(context, 'Hapus layanan', trigger);
    const items = [...context.catalog.items, ...(context.catalog.archived_items || [])];
    if (!items.length) {view.body.append(el('p', 'Tidak ada layanan untuk dihapus.')); return;}
    const service = choose(items.map(i => [i.id, i.name + (i.archived ? ' (arsip)' : '')]), 'Layanan yang dihapus'), form = el('form'), submit = el('button', 'Hapus dari Student Tools'); submit.type = 'submit';
    form.append(service, el('p', 'Layanan akan hilang dari daftar untuk semua pengguna. Layanan bawaan dapat ditambahkan kembali.'), submit); view.body.append(form);
    form.onsubmit = async event => {
      event.preventDefault(); if (!confirm('Hapus ' + service.selectedOptions[0].textContent + ' dari Student Tools?')) return; submit.disabled = true; view.status.textContent = 'Menghapus layanan…';
      try {await context.request('/api/student-tools/catalog', {method: 'POST', body: {action: 'delete', id: service.value, expected_revision: context.catalog.revision}}); view.dialog.close(); await context.reload();}
      catch (error) {view.status.textContent = error.message;} finally {submit.disabled = false;}
    };
  }
  function archive(context, trigger, restore) {
    const view = modal(context, restore ? 'Pulihkan arsip' : 'Arsipkan layanan', trigger);
    const items = restore ? context.catalog.archived_items || [] : context.catalog.items;
    if (!items.length) {view.body.append(el('p', restore ? 'Belum ada layanan yang diarsipkan.' : 'Tidak ada layanan untuk diarsipkan.')); return;}
    const service = choose(items.map(item => [item.id, item.name]), 'Pilih layanan'), form = el('form'), submit = el('button', restore ? 'Pulihkan layanan' : 'Arsipkan layanan'); submit.type = 'submit';
    form.append(service, el('p', restore ? 'Layanan akan terlihat kembali untuk semua pengguna.' : 'Layanan disembunyikan untuk semua pengguna. Konfigurasi dan favorit tetap tersimpan.'), submit); view.body.append(form);
    form.onsubmit = async event => {
      event.preventDefault(); submit.disabled = true; view.status.textContent = 'Menyimpan perubahan…';
      try {await context.request('/api/student-tools/catalog', {method: 'POST', body: {action: restore ? 'unarchive' : 'archive', id: service.value, expected_revision: context.catalog.revision}}); view.dialog.close(); await context.reload();}
      catch (error) {view.status.textContent = error.message;} finally {submit.disabled = false;}
    };
  }
  function reorder(context, trigger) {
    const view = modal(context, 'Atur urutan layanan', trigger), list = el('ol', '', 'student-order-list');
    const items = [...context.catalog.items, ...(context.catalog.archived_items || [])].sort((a, b) => a.sortOrder - b.sortOrder);
    if (!items.length) {view.body.append(el('p', 'Tambahkan layanan sebelum mengatur urutan.')); return;}
    let busy = false;
    const render = (focusId, direction) => {
      list.replaceChildren();
      items.forEach((item, index) => {
        const row = el('li'), label = el('span', item.name + (item.archived ? ' (arsip)' : '')), actions = el('div');
        for (const [step, text] of [[-1, 'Naik'], [1, 'Turun']]) {
          const control = button(text, () => {const target = index + step; [items[index], items[target]] = [items[target], items[index]]; render(item.id, step); view.status.textContent = item.name + ' di posisi ' + (target + 1) + '. Tekan Simpan urutan untuk menerapkan.';});
          control.setAttribute('aria-label', text + ' ' + item.name); control.dataset.id = item.id; control.dataset.step = step; control.disabled = busy || index + step < 0 || index + step >= items.length; actions.append(control);
        }
        row.append(label, actions); list.append(row);
      });
      if (focusId) {const controls = [...list.querySelectorAll('button')].filter(n => n.dataset.id === focusId); (controls.find(n => n.dataset.step === String(direction) && !n.disabled) || controls.find(n => !n.disabled))?.focus();}
    };
    const save = button('Simpan urutan', async () => {
      if (busy) return; busy = true; save.disabled = true; render(); view.status.textContent = 'Menyimpan urutan…';
      try {await context.request('/api/student-tools/catalog', {method: 'POST', body: {action: 'reorder', ids: items.map(item => item.id), expected_revision: context.catalog.revision}}); view.dialog.close(); await context.reload();}
      catch (error) {view.status.textContent = error.message;} finally {busy = false; save.disabled = false; if (view.dialog.isConnected) render();}
    });
    view.body.append(el('p', 'Urutan ini berlaku untuk semua pengguna. Arsip tetap tersembunyi sampai dipulihkan.'), list, save); render();
  }
  function credentials(context, trigger) {
    const view = modal(context, 'Konfigurasi API Student Tools', trigger), provider = choose([['deepl','DeepL'],['languagetool','LanguageTool']], 'Penyedia API'), form = el('form'), key = field('API key', 'password', 12000), username = field('Email akun API LanguageTool', 'email', 320), password = field('Sandi administrator utama', 'password', 200), plan = choose([['free','DeepL API Free'],['pro','DeepL API Pro']], 'Paket DeepL');
    key.input.autocomplete = 'new-password'; key.input.placeholder = 'Kosongkan untuk memakai key yang tersimpan'; password.input.autocomplete = 'current-password';
    const summary = el('p'), hint = el('p', 'Key disimpan terenkripsi di server dan dipakai oleh layanan aplikasi. Kuota serta biaya mengikuti akun API Anda. Menyimpan key juga menguji koneksi. Langganan situs biasa belum tentu mencakup akses API.'), actions = el('div', '', 'student-admin-actions');
    const test = button('Uji koneksi', () => void run('test')), save = button('Simpan', () => void run('save')), disable = button('Nonaktifkan API', () => void run('disable')), reload = button('Muat ulang status', () => void load());
    actions.append(test, save, disable, reload); form.append(provider, summary, plan, username.label, key.label, password.label, hint, actions); view.body.append(form);
    let state, busy = false;
    const update = () => {
      const id = provider.value, current = state?.providers?.[id];
      summary.textContent = current ? (current.configured ? 'Aktif' : 'Belum aktif') + ' · ' + ({vault:'Key dari menu admin',environment:'Key dari konfigurasi server',disabled:'Dinonaktifkan',not_configured:'Key belum diisi'}[current.source] || '') : 'Memuat status…';
      plan.hidden = id !== 'deepl'; username.label.hidden = id !== 'languagetool'; plan.disabled = busy || id !== 'deepl'; username.input.disabled = busy || id !== 'languagetool'; if (id === 'deepl' && current && !busy) plan.value = current.plan || 'free';
      password.label.hidden = window.ACMS_APP_BRIDGE?.isSystemMaintainerUnlocked?.() === true;
      provider.disabled = key.input.disabled = reload.disabled = busy; for (const node of [test,save,disable]) node.disabled = busy || !state?.vault_ready;
    };
    provider.onchange = () => {key.input.value = username.input.value = ''; update();};
    async function load() {
      view.status.textContent = 'Memuat konfigurasi…';
      try {state = await context.request('/api/student-tools/admin/credentials'); if (!view.dialog.isConnected) return; update(); view.status.textContent = state.vault_ready ? 'Key tidak ditampilkan kembali setelah disimpan.' : 'Vault API belum siap. Periksa konfigurasi server.';} catch (error) {view.status.textContent = error.message;}
    }
    async function run(action) {
      if (busy || !state?.vault_ready || action !== 'disable' && !form.reportValidity()) return;
      if (action === 'disable' && !confirm('Nonaktifkan ' + provider.selectedOptions[0].textContent + ' untuk seluruh pengguna?')) return;
      const id = provider.value, selectedPlan = plan.value;
      const body = {action, provider: id, expected_revision: state.providers[id].revision};
      if (action !== 'disable') {body.api_key = key.input.value; if (id === 'deepl') body.plan = selectedPlan; else body.username = username.input.value;}
      busy = true; update(); view.status.textContent = action === 'test' ? 'Menguji koneksi…' : 'Menyimpan pengaturan…';
      try {
        if (!window.ACMS_APP_BRIDGE.isSystemMaintainerUnlocked()) {if (!password.input.value) throw Error('Isi sandi administrator utama untuk membuka konfigurasi.'); await window.ACMS_APP_BRIDGE.unlockSystemMaintainer(password.input.value); password.input.value = '';}
        if (!view.dialog.isConnected || !view.dialog.open) return;
        const result = await context.request('/api/student-tools/admin/credentials', {method: 'POST', body});
        if (!view.dialog.isConnected || !view.dialog.open) return; state = result; key.input.value = username.input.value = password.input.value = '';
        view.status.textContent = action === 'test' ? 'Koneksi berhasil. Key belum disimpan.' : action === 'disable' ? 'API dinonaktifkan.' : 'API aktif dan tersimpan di server.';
      } catch (error) {view.status.textContent = error.message; password.input.value = '';}
      finally {busy = false; if (view.dialog.isConnected) update();}
    }
    form.onsubmit = event => event.preventDefault(); update(); void load();
  }
  window.ArborStudentAdmin = Object.freeze({attach});
})();

