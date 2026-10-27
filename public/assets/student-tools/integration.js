(() => {
  'use strict';
  const el = (tag, text, cls) => {const n = document.createElement(tag); if (text) n.textContent = text; if (cls) n.className = cls; return n;};
  const button = (text, fn, label = text) => {const n = el('button', text); n.type = 'button'; n.setAttribute('aria-label', label); n.onclick = fn; return n;};
  const select = (values, label) => {const n = el('select'); n.setAttribute('aria-label', label); for (const [value, text] of values) {const o = el('option', text); o.value = value; n.append(o);} return n;};
  const download = (text, name, type = 'text/plain;charset=utf-8') => {const url = URL.createObjectURL(new Blob([text], {type})), a = el('a'); a.href = url; a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 30000);};
  const mounts = new WeakMap();
  let ambient = null;
  const demo = () => window.ACMS_APP_BRIDGE?.isDemoMode?.() === true || Boolean(window.ArborExplore);
  const identity = () => [window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || '', demo(), window.ArborExplore?.session?.id || ''].join(':');
  window.addEventListener('arbor:explore-expired', () => {try {for (const key of Object.keys(sessionStorage)) if (key.startsWith('student-tools-demo-favorites:')) sessionStorage.removeItem(key);} catch {}});
  async function request(path, options = {}) {
    const owner = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id;
    if (!owner || !window.ACMS_APP_BRIDGE?.requestStudentTools) throw Error('Sesi aplikasi belum siap. Buka kembali Student Tools.');
    const response = await window.ACMS_APP_BRIDGE.requestStudentTools(path, options), data = await response.json();
    if (owner !== window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id) throw Error('Akun berubah. Buka kembali Student Tools.');
    if (!response.ok || !data.ok) throw Object.assign(Error(data.error?.message || 'Pengaturan belum dapat dimuat.'), {code: data.error?.code});
    return data;
  }
  async function mount(root) {
    mounts.get(root)?.();
    root.classList.add('student-tools-ready');
    root.querySelector('.student-tools-page')?.remove();
    const page = el('div', '', 'student-tools-page'), heading = el('header', '', 'student-tools-heading'), filters = el('div', '', 'student-tools-filters'), status = el('p', 'Memuat layanan…'), search = el('input'), filter = el('select'), grid = el('div', '', 'student-tools-grid');
    heading.append(el('h1', 'Student Tools')); search.type = 'search'; search.placeholder = 'Cari layanan'; search.setAttribute('aria-label', 'Cari layanan'); filter.setAttribute('aria-label', 'Kategori'); status.setAttribute('role', 'status');
    const searchLabel = el('label', 'Cari layanan'), categoryLabel = el('label', 'Kategori'); searchLabel.append(search); categoryLabel.append(filter); filters.append(searchLabel, categoryLabel);
    page.append(heading, filters, status, grid); root.prepend(page);
    const controller = new AbortController(), owner = identity(), temporary = demo(), demoKey = 'student-tools-demo-favorites:' + owner;
    let observer, timer, disposed = false;
    const dispose = () => {if (disposed) return; disposed = true; controller.abort(); observer?.disconnect(); clearInterval(timer); window.removeEventListener('arbor:explore-expired', expire); root.querySelectorAll('dialog').forEach(d => {d.querySelectorAll('input').forEach(n => n.value = ''); d.remove();});};
    const expire = () => {if (temporary) {try {sessionStorage.removeItem(demoKey);} catch {}} dispose(); page.replaceChildren(el('p', 'Sesi demo telah berakhir.'));};
    window.addEventListener('arbor:explore-expired', expire, {once: true});
    mounts.set(root, dispose);
    let catalog;
    try {catalog = await request('/api/student-tools/catalog', {signal: controller.signal});}
    catch (error) {
      if (controller.signal.aborted) return;
      status.replaceChildren(el('span', 'Daftar layanan belum dapat dimuat. '), button('Coba lagi', () => void mount(root))); return;
    }
    if (!root.isConnected || disposed) return;
    observer = new MutationObserver(() => {if (!root.isConnected) dispose();}); if (root.parentNode) observer.observe(root.parentNode, {childList: true});
    timer = setInterval(() => {if (owner !== identity()) {if (temporary) {try {sessionStorage.removeItem(demoKey);} catch {}} dispose(); page.replaceChildren(el('p', 'Akun berubah. Buka kembali Student Tools.'));}}, 500);
    const items = catalog.items.filter(item => item.enabled).sort((a, b) => a.sortOrder - b.sortOrder);
    for (const value of ['Semua', ...new Set(items.map(x => x.category))]) {const option = el('option', value); option.value = value; filter.append(option);}
    const context = {root, catalog, request: async (path, options = {}) => {if (disposed || owner !== identity()) throw Error('Sesi berubah. Buka kembali Student Tools.'); return request(path, {...options, signal: controller.signal});}, reload: async () => {if (disposed || owner !== identity()) return; await mount(root); root.querySelector('.student-admin-trigger')?.focus();}};
    window.ArborStudentAdmin?.attach(heading, context);
    let favorites = new Set(), favoriteRevision = 'initial', favoritesReady = false, favoriteBusy = false, favoriteError = '', onlyFavorites = false;
    const favoriteFilter = button('Favorit', () => {onlyFavorites = !onlyFavorites; favoriteFilter.setAttribute('aria-pressed', String(onlyFavorites)); render();}); favoriteFilter.className = 'student-favorites-filter'; favoriteFilter.setAttribute('aria-pressed', 'false'); filters.append(favoriteFilter);
    async function loadFavorites() {
      favoritesReady = false; favoriteError = ''; render();
      try {
        if (temporary) {const stored = JSON.parse(sessionStorage.getItem(demoKey) || '[]'); favorites = new Set(Array.isArray(stored) ? stored.filter(id => typeof id === 'string') : []);}
        else {const result = await context.request('/api/student-tools/favorites'); if (disposed || owner !== identity()) return; favorites = new Set(result.ids); favoriteRevision = result.revision;}
        favoritesReady = true;
      } catch (error) {if (!disposed) favoriteError = error.message || 'Favorit belum dapat dimuat.';}
      if (!disposed) render();
    }
    async function toggleFavorite(item) {
      if (favoriteBusy || !favoritesReady || disposed || owner !== identity()) return;
      const wanted = !favorites.has(item.id); favoriteBusy = true; favoriteError = ''; render();
      try {
        if (temporary) {const next = new Set(favorites); wanted ? next.add(item.id) : next.delete(item.id); sessionStorage.setItem(demoKey, JSON.stringify([...next])); favorites = next;}
        else {const result = await context.request('/api/student-tools/favorites', {method: 'POST', body: {id: item.id, favorite: wanted, expected_revision: favoriteRevision}}); if (disposed || owner !== identity()) return; favorites = new Set(result.ids); favoriteRevision = result.revision;}
      } catch (error) {if (!disposed) {favoriteError = error.message; if (error.code === 'FAVORITES_CONFLICT') favoritesReady = false;}}
      finally {favoriteBusy = false; if (!disposed) {render(); const next = [...grid.querySelectorAll('.student-tool-favorite')].find(n => n.dataset.id === item.id); (next || favoriteFilter).focus();}}
    }
    const render = () => {
      grid.replaceChildren();
      for (const item of items) {
        if (filter.value !== 'Semua' && filter.value !== item.category || !(item.name + ' ' + item.description).toLowerCase().includes(search.value.toLowerCase()) || onlyFavorites && !favorites.has(item.id)) continue;
        const tile = el('article', '', 'student-tool-tile');
        const card = button('', () => open(item, root), item.name); card.className = 'student-tool-card';
        const mark = el('span', '', 'student-tool-mark');
        if (item.logo) {const logo = el('img'); logo.src = item.logo; logo.alt = ''; logo.width = logo.height = 40; logo.onerror = () => logo.replaceWith(el('span', item.name.slice(0, 2))); mark.append(logo);}
        else mark.append(el('span', item.name.slice(0, 2).toUpperCase(), 'student-tool-initials'));
        const heart = button(favorites.has(item.id) ? '♥' : '♡', () => void toggleFavorite(item), (favorites.has(item.id) ? 'Hapus favorit ' : 'Favoritkan ') + item.name); heart.className = 'student-tool-favorite'; heart.dataset.id = item.id; heart.setAttribute('aria-pressed', String(favorites.has(item.id))); heart.disabled = !favoritesReady || favoriteBusy;
        card.append(mark, el('strong', item.name), el('span', item.description), el('small', item.integrationLabel || 'Browser internal')); tile.append(card, heart); grid.append(tile);
      }
      status.textContent = favoriteError || (!favoritesReady ? 'Memuat favorit…' : !grid.children.length ? onlyFavorites ? 'Belum ada favorit yang cocok. Tambahkan melalui simbol hati pada layanan.' : 'Tidak ada layanan yang cocok.' : '');
      if (favoriteError) status.append(' ', button('Muat ulang favorit', () => void loadFavorites()));
    };
    search.oninput = filter.onchange = render; render(); void loadFavorites();
  }
  function open(item, parent) {
    if (item.persistentAudio && ambient) {if (ambient.owner === identity()) {ambient.show(); return;} ambient.stop();}
    const layer = el('section', '', 'student-browser'), header = el('header'), body = el('div', '', 'student-browser-body'), info = el('dialog'), status = el('p', 'Memuat layanan…');
    layer.setAttribute('role', 'dialog'); layer.setAttribute('aria-modal', 'true'); layer.setAttribute('aria-label', item.name); status.setAttribute('role', 'status');
    const controller = new AbortController(), cleanup = [], owner = window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id, sessionOwner = identity(), persistent = item.persistentAudio === true;
    let dirty = false, closed = false, refresh = () => {};
    const dock = persistent ? el('aside', '', 'student-audio-dock') : null;
    const park = () => {if (closed) return; layer.classList.add('student-audio-parked'); layer.inert = true; layer.setAttribute('aria-hidden', 'true'); layer.removeAttribute('aria-modal'); dock.hidden = false; if (parent.isConnected) {parent.hidden = false; parent.querySelector('input')?.focus();} else dock.querySelector('button')?.focus();};
    const show = () => {if (closed) return; layer.classList.remove('student-audio-parked'); layer.inert = false; layer.removeAttribute('aria-hidden'); layer.setAttribute('aria-modal', 'true'); dock.hidden = true; header.querySelector('button')?.focus();};
    const close = (force = false) => {if (persistent && !force) {park(); return;} if (closed || !force && dirty && !confirm('Diagram belum diunduh. Tutup dan buang perubahan?')) return; closed = true; controller.abort(); observer.disconnect(); cleanup.forEach(fn => fn()); layer.querySelectorAll('iframe').forEach(n => n.src = 'about:blank'); layer.remove(); dock?.remove(); if (persistent) ambient = null; if (parent.isConnected) {parent.hidden = false; parent.querySelector('input')?.focus();}};
    const observer = new MutationObserver(() => {if (!parent.isConnected) {observer.disconnect(); if (persistent) park(); else close(true);}}); observer.observe(parent.parentNode, {childList: true});
    const expiry = () => close(true); window.addEventListener('arbor:explore-expired', expiry); cleanup.push(() => window.removeEventListener('arbor:explore-expired', expiry));
    const accountWatch = setInterval(() => {if (sessionOwner !== identity()) close(true);}, 500); cleanup.push(() => clearInterval(accountWatch));
    header.append(button('←', () => close(), 'Kembali ke Student Tools')); const title = el('strong', item.name), logo = el('img'); if (item.logo) {logo.src = item.logo; logo.alt = ''; logo.width = logo.height = 24; title.prepend(logo);} header.append(title);
    header.append(button('↻', () => refresh(), 'Muat ulang layanan'), button('ⓘ', () => info.showModal(), 'Informasi situs'), button('×', () => close(persistent), persistent ? 'Hentikan dan tutup audio' : 'Tutup'));
    info.append(el('h2', item.name), el('p', new URL(item.officialUrl).origin), el('p', item.integrationDescription || 'Layanan disediakan oleh situs aslinya. Login, unggah, dan unduh mengikuti kebijakan penyedia. Sebagian fitur dapat dibatasi dalam tampilan tertanam.'));
    for (const origin of item.integrationOrigins || []) info.append(el('p', origin)); info.append(button('Tutup informasi', () => info.close()));
    layer.addEventListener('keydown', event => {
      if (info.open) return; if (event.key === 'Escape') {event.preventDefault(); close();}
      if (event.key === 'Tab') {const nodes = [...layer.querySelectorAll('button:not(:disabled),input:not(:disabled),textarea:not(:disabled),select:not(:disabled),iframe')].filter(n => !n.closest('dialog') && n.getClientRects().length); if (event.shiftKey && document.activeElement === nodes[0]) {event.preventDefault(); nodes.at(-1)?.focus();} else if (!event.shiftKey && document.activeElement === nodes.at(-1)) {event.preventDefault(); nodes[0]?.focus();}}
    });
    const makeFrame = (url, label = item.name) => {const n = el('iframe'); n.title = label; n.referrerPolicy = 'no-referrer'; n.setAttribute('sandbox', 'allow-scripts allow-same-origin allow-forms allow-downloads allow-modals'); n.src = url; return n;};
    const api = async (path, options = {}) => {
      if (!window.ACMS_APP_BRIDGE?.requestStudentTools) throw Error('Sesi aplikasi belum siap. Muat ulang konfigurasi.');
      const r = await window.ACMS_APP_BRIDGE.requestStudentTools(path, {...options, signal: controller.signal}), data = await r.json();
      if (closed || owner !== window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id) throw new DOMException('Sesi berubah.', 'AbortError');
      if (!r.ok || !data.ok) throw Error(data.error?.message || 'Layanan belum tersedia.'); return data;
    };
    body.append(status);
    if (item.integration === 'pdf24-widget') {
      const tools = select([['merge-pdf', 'Gabungkan PDF'], ['split-pdf', 'Pisahkan PDF'], ['compress-pdf', 'Kompres PDF'], ['convert-to-pdf', 'Ubah ke PDF'], ['convert-pdf-to', 'Ubah dari PDF'], ['rotate-pdf', 'Putar PDF']], 'Alat PDF24');
      const toolbar = el('div', '', 'student-tool-toolbar'); toolbar.append(tools); body.prepend(toolbar); let frame, timeout;
      const load = () => {clearTimeout(timeout); frame?.remove(); status.textContent = 'Memuat widget PDF24…'; frame = makeFrame('https://tools.pdf24.org/id/' + tools.value + '-widget'); body.append(frame); timeout = setTimeout(() => {status.textContent = 'Widget belum siap. Coba muat ulang atau pilih alat lain.';}, 25000);};
      const message = event => {if (event.origin !== 'https://tools.pdf24.org' || event.source !== frame?.contentWindow || event.data?.action !== 'pdf24Widget:ready') return; clearTimeout(timeout); status.textContent = 'Pilih berkas untuk diproses oleh PDF24. Hasil dapat diunduh dari widget.'; frame.contentWindow.postMessage({action: 'setConfig', config: {theme: 'lightTheme'}}, 'https://tools.pdf24.org');};
      tools.onchange = load; refresh = load; window.addEventListener('message', message); cleanup.push(() => {clearTimeout(timeout); window.removeEventListener('message', message);}); load();
    } else if (item.integration === 'drawio') {
      const origin = 'https://embed.diagrams.net'; let xml = '<mxfile><diagram name="Halaman 1"><mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/></root></mxGraphModel></diagram></mxfile>', ready = false;
      const frame = makeFrame(origin + '/?embed=1&proto=json&spin=1&libraries=1&lang=id&suppressNewWindows=1'), toolbar = el('div', '', 'student-tool-toolbar'), input = el('input'); input.type = 'file'; input.accept = '.drawio,.xml'; input.setAttribute('aria-label', 'Impor diagram .drawio'); input.disabled = true;
      const save = () => {download(xml, 'diagram-arbor.drawio', 'application/xml'); dirty = false; status.textContent = 'Diagram dikirim ke unduhan. Simpan berkas tersebut untuk dibuka kembali.';}; const saveButton = button('Unduh .drawio', () => send({action: 'export', format: 'xml'})); saveButton.disabled = true; toolbar.append(input, saveButton); body.prepend(toolbar); body.append(frame);
      const send = value => frame.contentWindow.postMessage(JSON.stringify(value), origin), load = () => send({action: 'load', xml, autosave: 1, title: 'Diagram Arbor Vitae'});
      input.onchange = async () => {const file = input.files?.[0]; input.value = ''; if (!file) return; if (file.size > 2000000) {status.textContent = 'Ukuran diagram maksimal 2 MB.'; return;} const value = await file.text(); if (closed) return; const parsed = new DOMParser().parseFromString(value, 'application/xml'); if (parsed.querySelector('parsererror') || /<!DOCTYPE/i.test(value) || !['mxfile', 'mxGraphModel'].includes(parsed.documentElement.nodeName)) {status.textContent = 'Berkas bukan XML diagram yang valid.'; return;} if (dirty && !confirm('Ganti diagram yang belum diunduh?')) return; xml = value; dirty = false; load();};
      const message = event => {if (event.origin !== origin || event.source !== frame.contentWindow || typeof event.data !== 'string' || event.data.length > 3000000) return; let data; try {data = JSON.parse(event.data);} catch {return;}
        if (data.event === 'init') {ready = true; input.disabled = saveButton.disabled = false; load();}
        if (['save', 'autosave'].includes(data.event) && typeof data.xml === 'string' && data.xml.length <= 2000000) {xml = data.xml; dirty = true; status.textContent = 'Perubahan masih di sesi ini. Unduh .drawio untuk menyimpannya.';}
        if (data.event === 'save' && typeof data.xml === 'string' && data.xml.length <= 2000000) {save(); send({action: 'status', message: 'Berkas dikirim ke unduhan.', modified: false}); if (data.exit) close();}
        if (data.event === 'export' && data.format === 'xml' && typeof data.xml === 'string' && data.xml.length <= 2000000) {xml = data.xml; save();}
        if (data.event === 'load') status.textContent = 'Editor siap. Diagram dapat diimpor dan diunduh sebagai .drawio.'; if (data.event === 'exit') close();
      };
      const timeout = setTimeout(() => {if (!ready) status.textContent = 'Editor belum siap. Coba muat ulang.';}, 30000); window.addEventListener('message', message); cleanup.push(() => {clearTimeout(timeout); window.removeEventListener('message', message); xml = '';});
      refresh = () => {if (dirty && !confirm('Muat ulang editor dengan perubahan terakhir di sesi ini?')) return; ready = false; input.disabled = saveButton.disabled = true; status.textContent = 'Memuat editor…'; frame.src = frame.src;};
    } else if (item.integration === 'molview') {
      const form = el('form', '', 'student-tool-toolbar'), cid = el('input'), style = select([['balls', 'Bola dan batang'], ['stick', 'Batang'], ['vdw', 'Ruang molekul'], ['wireframe', 'Kerangka']], 'Tampilan molekul'); cid.type = 'text'; cid.inputMode = 'numeric'; cid.pattern = '[1-9][0-9]{0,8}'; cid.required = true; cid.value = '2244'; cid.setAttribute('aria-label', 'CID PubChem');
      const examples = select([['2244', 'Aspirin'], ['2519', 'Kafeina'], ['962', 'Air']], 'Contoh molekul'), frame = makeFrame('about:blank');
      const load = () => {if (!/^[1-9][0-9]{0,8}$/.test(cid.value)) return; status.textContent = 'Memuat model 3D. Penampil ini tidak mencakup editor struktur lengkap.'; frame.src = 'https://embed.molview.org/v1/?cid=' + cid.value + '&mode=' + style.value + '&bg=white';};
      form.append(el('label', 'CID PubChem'), cid, style, button('Tampilkan', () => {if (form.reportValidity()) load();}), examples); body.prepend(form); body.append(frame); form.onsubmit = event => {event.preventDefault(); if (form.reportValidity()) load();}; examples.onchange = () => {cid.value = examples.value; load();}; style.onchange = load; refresh = load; load();
    } else if (['deepl', 'languagetool'].includes(item.integration)) {
      const provider = item.integration, form = el('form', '', 'student-api-form'), text = el('textarea'), result = el('section', '', 'student-tool-result'), consent = el('input'); text.rows = 8; text.maxLength = 5000; text.required = true; text.setAttribute('aria-label', 'Teks yang diproses'); text.placeholder = 'Tempel teks di sini, maksimal 5.000 karakter';
      const language = provider === 'deepl' ? select([['ID', 'Bahasa Indonesia'], ['EN-US', 'English (US)'], ['EN-GB', 'English (UK)'], ['DE', 'Deutsch'], ['FR', 'Français'], ['ES', 'Español'], ['JA', '日本語']], 'Bahasa tujuan') : select([['en-US', 'English (US)'], ['en-GB', 'English (UK)'], ['de-DE', 'Deutsch'], ['fr', 'Français'], ['es', 'Español']], 'Bahasa teks');
      consent.type = 'checkbox'; consent.required = true; const consentLabel = el('label', '', 'student-tool-consent'); consentLabel.append(consent, document.createTextNode('Saya setuju mengirim teks ini ke ' + item.name + ' untuk diproses.'));
      const count = el('small', '0 / 5.000 karakter'); text.oninput = () => {count.textContent = text.value.length.toLocaleString('id') + ' / 5.000 karakter'; result.replaceChildren();};
      const submit = el('button', provider === 'deepl' ? 'Terjemahkan' : 'Periksa tulisan'); submit.type = 'submit'; submit.disabled = true; const reload = button('Muat ulang konfigurasi', () => void configure()); form.append(language, text, count, consentLabel, submit, reload); body.append(form, result);
      const attribution = el('p', 'Pemrosesan oleh ' + item.name + '. Teks dan hasil tidak disimpan oleh panel Arbor ini.'); body.append(attribution);
      if (provider === 'languagetool') {const credit = el('a', 'LanguageTool'); credit.href = 'https://languagetool.org/'; credit.onclick = event => {event.preventDefault(); info.showModal();}; attribution.append(' ', credit);}
      let configured = false, busy = false;
      async function configure() {submit.disabled = true; status.textContent = 'Memeriksa konfigurasi API…'; try {const data = await api('/api/student-tools/status'); configured = data.providers[provider]?.configured === true; status.textContent = configured ? 'Siap memproses teks setelah persetujuan Anda.' : 'API ' + item.name + ' belum dikonfigurasi oleh administrator.';} catch (error) {configured = false; if (!closed) status.textContent = error.message;} finally {submit.disabled = !configured || busy;}}
      form.onsubmit = async event => {event.preventDefault(); if (busy || !configured || !form.reportValidity()) return; busy = true; submit.disabled = true; text.readOnly = true; language.disabled = true; result.replaceChildren(); status.textContent = 'Memproses teks…'; const original = text.value;
        try {const data = await api('/api/student-tools/process', {method: 'POST', body: {provider, text: original, consent: consent.checked, ...(provider === 'deepl' ? {target_language: language.value} : {language: language.value})}});
          if (provider === 'deepl') {const output = el('textarea'); output.readOnly = true; output.rows = 8; output.value = data.text; output.setAttribute('aria-label', 'Hasil terjemahan'); result.append(el('h2', 'Hasil terjemahan'), output, button('Unduh teks', () => download(data.text, 'terjemahan-arbor.txt')));}
          else {result.append(el('h2', data.matches.length ? data.matches.length + ' saran perbaikan' : 'Tidak ditemukan saran perbaikan')); for (const match of data.matches) {const row = el('div', '', 'student-tool-suggestion'); row.append(el('strong', original.slice(match.offset, match.offset + match.length) || 'Posisi ' + (match.offset + 1)), el('p', match.message), el('p', match.replacements.length ? 'Saran: ' + match.replacements.join(' / ') : 'Tidak ada pengganti otomatis.')); result.append(row);} result.append(button('Unduh hasil pemeriksaan', () => download([original, ...data.matches.map(m => m.message + ' | ' + m.replacements.join(' / '))].join('\n\n'), 'pemeriksaan-arbor.txt')));}
          status.textContent = 'Pemrosesan selesai.';
        } catch (error) {if (!closed) status.textContent = error.message;} finally {busy = false; submit.disabled = !configured; text.readOnly = false; language.disabled = false;}
      }; refresh = () => void configure(); void configure();
    } else {const target = item.integration === 'website' ? '/api/student-tools/browser/' + encodeURIComponent(item.id) : item.officialUrl; const frame = makeFrame(target); frame.onload = () => {status.textContent = persistent ? 'Gunakan tombol kembali untuk menyimpan sesi audio saat pindah menu. Tombol × menghentikan sesi. Jika situs kosong, penyedia mungkin membatasi tampilan internal.' : 'Jika situs kosong atau menolak tampilan internal, coba muat ulang. Administrator dapat mengarsipkan layanan yang belum kompatibel.';}; body.append(frame); refresh = () => {frame.src = target;};}
    layer.append(header, body, info); parent.hidden = true;
    if (persistent) {dock.append(button('A Soft Murmur', show, 'Kembali ke A Soft Murmur'), button('×', () => close(true), 'Hentikan audio')); dock.setAttribute('aria-label', 'Sesi audio A Soft Murmur'); dock.hidden = true; document.body.append(layer, dock); ambient = {owner: sessionOwner, show, stop: () => close(true)};}
    else parent.parentNode.append(layer);
    header.querySelector('button').focus();
  }
  window.ArborStudentTools = Object.freeze({mount});
})();

