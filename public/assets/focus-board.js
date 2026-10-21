(() => {
  "use strict";

  const SAFE_LOCAL_ERROR_PATTERNS = [
    /^(?:Pilih|Isi|Masukkan|Tambahkan|Tanggal|Jumlah|Nilai|Nama|Awal periode|Akhir periode|Rentang periode|Treasury|Kategori|Saldo awal|Ukuran logo|Logo harus|Kolom pemilihan|Saat ini ACMS|Koneksi aplikasi belum siap)[^<>{}\[\]]{0,220}$/i
  ];

  function createErrorReference() {
    const bytes = new Uint8Array(6);
    if (globalThis.crypto?.getRandomValues) globalThis.crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    return `ERR-${[...bytes].map((value) => value.toString(16).padStart(2, "0")).join("").toUpperCase()}`;
  }

  function errorStatus(error) {
    const candidates = [error?.status, error?.statusCode, error?.response?.status];
    const status = candidates.map(Number).find((value) => Number.isInteger(value) && value >= 100 && value <= 599);
    return status || null;
  }

  function classifyError(error, operation = "general") {
    const status = errorStatus(error);
    const name = typeof error?.name === "string" ? error.name : "";
    const code = typeof error?.code === "string" ? error.code.toUpperCase() : "";
    if (status === 401 || /AUTH|TOKEN|SESSION|JWT/.test(code)) return "authentication";
    if (status === 403) return "forbidden";
    if (status === 409 || /CONFLICT|DUPLICATE|UNIQUE/.test(code)) return "conflict";
    if (status === 429) return "rate_limit";
    if (name === "AbortError" || status === 408 || status === 504) return "network";
    const message = typeof error?.message === "string" ? error.message : "";
    const fetchNetworkFailure = name === "TypeError"
      && /(?:failed to fetch|networkerror|network request failed|load failed|fetch failed)/i.test(message);
    if (!status && (/NETWORK|FETCH/.test(code) || fetchNetworkFailure)) return "network";
    if (/storage|asset|logo|background|stamp/i.test(operation)) return "storage";
    if (/print|report|laporan/i.test(operation)) return "report";
    return "unexpected";
  }

  function safeLocalErrorMessage(error) {
    if (errorStatus(error) || error?.code) return "";
    const message = typeof error?.message === "string" ? error.message.trim() : "";
    if (!message || /[\r\n]/.test(message)) return "";
    if (/^(?:\s*[\[{])|(?:[\]}]\s*)$/.test(message)) return "";
    if (/\b(?:constraint|schema|table|column|database|postgres|sql|rpc|jwt|token|authorization|bearer|supabase|storage|bucket|policy|payload|ciphertext|https?|url|path|query)\b/i.test(message)) return "";
    if (/(?:[?#&](?:access_token|refresh_token|token|code|state|signature|sig|expires|key)=)|(?:x-amz-|x-goog-|signature=)|https?:\/\//i.test(message)) return "";
    if (/\b(?:eyJ[A-Za-z0-9_-]{12,}|[A-Za-z0-9_-]{28,}\.[A-Za-z0-9_-]{12,}\.[A-Za-z0-9_-]{12,}|[A-Fa-f0-9]{40,}|[A-Za-z0-9+/_=-]{48,})\b/.test(message)) return "";
    return SAFE_LOCAL_ERROR_PATTERNS.some((pattern) => pattern.test(message)) ? message : "";
  }

  function safeUserMessage(error, operation = "general", fallback = "") {
    if(['NOTES_KEY_UNAVAILABLE','NOTES_KEY_STORE_UNAVAILABLE','NOTES_KEY_INVALID','NOTES_CRYPTO_UNAVAILABLE'].includes(error?.code))return 'Kunci enkripsi catatan di server belum dapat digunakan. Data tetap tersimpan. Hubungi Administrator untuk pemeriksaan.';
    if(['NOTES_READ_UNAVAILABLE','NOTES_SOURCE_UNAVAILABLE'].includes(error?.code))return 'Server catatan belum dapat dihubungi. Coba muat ulang saat koneksi tersedia.';
    if(error?.code==='LEGACY_KEY_UNAVAILABLE')return 'Kunci catatan terenkripsi belum tersedia pada perangkat ini. Buka di perangkat yang sebelumnya digunakan atau hubungi Administrator untuk pemulihan resmi. Data lama dipertahankan.';
    if(['WRITE_FAILED','WRITE_UNCONFIRMED','WRITE_UNCERTAIN'].includes(error?.code))return 'Penyimpanan catatan belum terkonfirmasi. Muat ulang catatan sebelum membuat ulang atau mengubah permintaan.';
    const localMessage = safeLocalErrorMessage(error);
    if (localMessage) return localMessage;
    const category = classifyError(error, operation);
    const messages = {
      authentication: "Autentikasi gagal. Silakan masuk kembali.",
      network: "Koneksi bermasalah. Periksa jaringan lalu coba kembali.",
      forbidden: "Akses ditolak untuk operasi ini.",
      conflict: "Data telah berubah atau mengalami konflik. Muat ulang lalu coba kembali.",
      rate_limit: "Terlalu banyak permintaan. Coba kembali beberapa saat lagi.",
      storage: "Penyimpanan aset gagal. Periksa file lalu coba kembali.",
      report: "Proses laporan gagal. Coba kembali.",
      unexpected: fallback || "Terjadi kesalahan tidak terduga."
    };
    return messages[category];
  }

  function reportError(operation, error, fallback = "") {
    const referenceId = createErrorReference();
    const knownCodes=new Set(['LEGACY_KEY_UNAVAILABLE','VAULT_RECOVERY_REJECTED','WRITE_FAILED','WRITE_UNCONFIRMED','WRITE_UNCERTAIN','NOTES_KEY_UNAVAILABLE','NOTES_KEY_STORE_UNAVAILABLE','NOTES_KEY_INVALID','NOTES_CRYPTO_UNAVAILABLE','NOTES_READ_UNAVAILABLE','NOTES_WRITE_UNCERTAIN','NOTES_SOURCE_UNAVAILABLE','NOTES_REVISION_CONFLICT','ACMS_AUTH_SESSION_CHANGED']);
    const diagnostic = Object.freeze({
      referenceId,
      operation: String(operation || "general").slice(0, 64),
      category: classifyError(error, operation),
      status: errorStatus(error),
      code:knownCodes.has(error?.code)?error.code:null,
      timestamp: new Date().toISOString()
    });
    console.error("[ACMS]", diagnostic);
    return { ...diagnostic, message: safeUserMessage(error, operation, fallback) };
  }

  function formatErrorReport(report) {
    return `${report.message} Referensi: ${report.referenceId}`;
  }

  function safeErrorText(operation, error, fallback = "") {
    return formatErrorReport(reportError(operation, error, fallback));
  }


  const TABLE = "acms_focus_notes";
  const COLORS = new Set(["blue", "cyan", "green", "amber", "rose", "violet"]);
  const state = {
    notes: [],
    loading: false,
    notesVisible: true,
    requestSerial: 0,
    userId: null
  };
  let noteDraft=null;
  let recoveryDialog=null;
  const financeVisible=()=>{const view=document.getElementById('appView');return Boolean(view&&!view.hidden&&!view.classList.contains('hidden'));};
  function openKeyRecovery(){
    if(recoveryDialog||!currentUser()||!financeVisible())return;
    const account=currentUser().id,dialog=document.createElement('dialog');recoveryDialog=dialog;
    dialog.className='privacy-vault-card';dialog.style.width='min(460px, calc(100% - 32px))';dialog.style.boxSizing='border-box';
    const title=document.createElement('h2');title.id='notesRecoveryTitle';title.textContent='Buka catatan terenkripsi';dialog.setAttribute('aria-labelledby',title.id);
    const description=document.createElement('p');description.textContent='Gunakan Recovery Key Privacy Vault lama milik akun ini. Kunci hanya diproses pada browser dan tidak dikirim ke server. Recovery Key pendaftaran baru tidak menggantikan kunci catatan lama.';
    const form=document.createElement('form'),label=document.createElement('label'),input=document.createElement('input'),message=document.createElement('p'),submit=document.createElement('button'),close=document.createElement('button');
    label.textContent='Recovery Key Privacy Vault';input.id='notesRecoveryKey';label.htmlFor=input.id;input.type='password';input.autocomplete='off';input.spellcheck=false;input.required=true;input.style.width='100%';input.style.boxSizing='border-box';
    message.setAttribute('role','status');submit.type='submit';submit.className='button';submit.textContent='Buka catatan';close.type='button';close.className='button';close.textContent='Batal';close.onclick=()=>dialog.close();
    form.append(label,input,message,submit,close);dialog.append(title,description,form);document.body.append(dialog);
    dialog.addEventListener('close',()=>{input.value='';dialog.remove();if(recoveryDialog===dialog)recoveryDialog=null;el('reloadFocusNotesButton')?.focus();},{once:true});
    form.onsubmit=async event=>{event.preventDefault();if(submit.disabled)return;submit.disabled=true;message.textContent='Memverifikasi kunci pada perangkat ini…';const value=input.value;input.value='';try{if(currentUser()?.id!==account)throw Error();await bridge().unlockLegacyNotes(value);if(currentUser()?.id!==account||!dialog.isConnected)return;dialog.close();await loadNotes();}catch{if(dialog.isConnected)message.textContent='Kunci belum dapat membuka catatan. Periksa Recovery Key Privacy Vault lama dan koneksi Anda.';}finally{submit.disabled=false;}};
    dialog.showModal();input.focus();
  }

  const el = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  const currentUser = () => bridge()?.getCurrentUser?.() || null;
  const uid = () => {
    if (globalThis.crypto?.randomUUID) return crypto.randomUUID();
    const bytes = new Uint8Array(16);
    if (globalThis.crypto?.getRandomValues) crypto.getRandomValues(bytes);
    else for (let index = 0; index < bytes.length; index += 1) bytes[index] = Math.floor(Math.random() * 256);
    bytes[6] = (bytes[6] & 0x0f) | 0x40;
    bytes[8] = (bytes[8] & 0x3f) | 0x80;
    const hex = [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
  };

  function notify(message, type = "success", duration = 4200) {
    bridge()?.notify?.(message, type, duration);
  }

  async function restRequest(path, options = {}) {
    const api = bridge();
    if (!api?.restRequest) throw new Error("Koneksi aplikasi belum siap.");
    return api.restRequest(path, options);
  }
  async function readNotes(options){
    if(bridge()?.selectFocusNotes)return {data:await bridge().selectFocusNotes(options.query)};
    return restRequest(TABLE,options);
  }

  function formatUpdatedAt(value) {
    if (!value) return "Belum diperbarui";
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return "Waktu tidak tersedia";
    return `Diperbarui ${new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    }).format(date)}`;
  }

  function setLoadState(message = "", type = "") {
    const node = el("focusLoadState");
    if (!node) return;
    node.textContent = message;
    node.classList.toggle("hidden", !message);
    node.classList.toggle("error", type === "error");
  }

  function setButtonBusy(button, busy, busyText = "Menyimpan…") {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = busyText;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      button.disabled = false;
    }
  }

  function createButton(label, action, noteId, className = "button") {
    const button = document.createElement("button");
    button.type = "button";
    button.className = className;
    button.dataset.focusAction = action;
    button.dataset.noteId = noteId;
    button.textContent = label;
    return button;
  }

  function createNoteCard(note) {
    const card = document.createElement("article");
    card.className = "focus-note-card";
    card.dataset.noteId = note.id;
    card.dataset.color = COLORS.has(note.color) ? note.color : "blue";

    const heading = document.createElement("div");
    heading.className = "focus-note-heading";

    const title = document.createElement("h2");
    title.textContent = note.title?.trim() || "Catatan tanpa judul";
    heading.append(title);

    if (note.is_pinned) {
      const pinned = document.createElement("span");
      pinned.className = "focus-note-pin";
      pinned.textContent = "Disematkan";
      heading.append(pinned);
    }

    const content = document.createElement("p");
    content.className = "focus-note-content";
    content.textContent = note.content;

    const meta = document.createElement("div");
    meta.className = "focus-note-meta";
    const updated = document.createElement("span");
    updated.textContent = formatUpdatedAt(note.updated_at);
    const order = document.createElement("span");
    order.textContent = `Urutan ${Number(note.sort_order) || 0}`;
    meta.append(updated, order);

    const actions = document.createElement("div");
    actions.className = "focus-note-actions";
    actions.append(
      createButton(note.is_pinned ? "Lepas sematan" : "Sematkan", "pin", note.id),
      createButton("Edit", "edit", note.id),
      createButton("Hapus", "delete", note.id, "button danger")
    );

    card.append(heading, content, meta, actions);
    if(note.legacy_locked){
      actions.replaceChildren();const recover=document.createElement('button');recover.type='button';recover.className='button';recover.textContent='Pulihkan catatan lama';recover.onclick=openKeyRecovery;actions.append(recover);
    }
    return card;
  }

  function renderNotes() {
    const grid = el("focusNotesGrid");
    const empty = el("focusEmptyState");
    if (!grid || !empty) return;
    grid.replaceChildren(...state.notes.map(createNoteCard));
    empty.classList.toggle("hidden", state.loading || state.notes.length > 0);
  }

  function clearNotesFromView() {
    state.notes = [];
    state.loading = false;
    state.userId = null;
    state.requestSerial += 1;
    el("focusNotesGrid")?.replaceChildren();
    el("focusEmptyState")?.classList.add("hidden");
    el("reloadFocusNotesButton")?.classList.add("hidden");
    setLoadState("");
    closeNoteModal();
    recoveryDialog?.close();
    exitBackgroundMode();
  }

  function isMigrationMissing(error) {
    const text = `${error?.message || ""} ${JSON.stringify(error?.details || {})}`.toLowerCase();
    return error?.status === 404
      || text.includes("acms_focus_notes")
      && (text.includes("does not exist") || text.includes("pgrst205") || text.includes("42p01") || text.includes("schema cache"));
  }

  async function loadNotes() {
    const user = currentUser();
    if (!user) {
      clearNotesFromView();
      return;
    }
    if(!financeVisible())return;
    if (state.userId !== user.id) {
      state.notes = [];
      state.loading = false;
      state.requestSerial += 1;
      state.userId = user.id;
      renderNotes();
    }
    if (state.loading) return;
    const serial = ++state.requestSerial;
    state.loading = true;
    setLoadState("Memuat catatan pribadi…");
    el("reloadFocusNotesButton")?.classList.add("hidden");
    renderNotes();
    try {
      const { data } = await readNotes({
        query: {
          select: "id,user_id,title,content,title_cipher,content_cipher,color,is_pinned,sort_order,created_at,updated_at",
          user_id: `eq.${user.id}`,
          order: "is_pinned.desc,sort_order.asc,updated_at.desc"
        }
      });
      if (serial !== state.requestSerial) return;
      state.notes = Array.isArray(data) ? data : [];
      setLoadState("");
    } catch (error) {
      if (serial !== state.requestSerial) return;
      const report = reportError("focus.notes.load", error, "Catatan gagal dimuat.");
      if (error?.status === 401 || error?.status === 403) {
        clearNotesFromView();
        setLoadState(`Sesi login telah berakhir atau akses ditolak. Silakan masuk kembali. Referensi: ${report.referenceId}`, "error");
        return;
      }
      const message = isMigrationMissing(error)
        ? `Tabel Focus First belum tersedia. Jalankan upgrade_v1.1_to_v1.2.sql pada Supabase, lalu muat ulang. Referensi: ${report.referenceId}`
        : formatErrorReport(report);
      setLoadState(message, "error");
      if(error?.code==='LEGACY_KEY_UNAVAILABLE'){
        const button=document.createElement('button');button.type='button';button.className='button';button.textContent='Buka dengan Recovery Key lama';button.onclick=openKeyRecovery;el('focusLoadState')?.append(document.createElement('br'),button);
      }
      el("reloadFocusNotesButton")?.classList.remove("hidden");
    } finally {
      if (serial === state.requestSerial) {
        state.loading = false;
        renderNotes();
      }
    }
  }

  function nextSortOrder() {
    if (!state.notes.length) return 10;
    return Math.max(...state.notes.map((note) => Number(note.sort_order) || 0)) + 10;
  }

  function openNoteModal(note = null) {
    if (!currentUser()) {
      notify("Masuk terlebih dahulu untuk menggunakan Focus First.", "warning");
      return;
    }
    noteDraft=null;
    el("focusNoteModalTitle").textContent = note ? "Edit Catatan" : "Tambah Catatan";
    el("focusNoteId").value = note?.id || "";
    el("focusNoteTitle").value = note?.title || "";
    el("focusNoteContent").value = note?.content || "";
    el("focusNoteColor").value = COLORS.has(note?.color) ? note.color : "blue";
    el("focusNoteOrder").value = String(note ? Number(note.sort_order) || 0 : nextSortOrder());
    el("focusNotePinned").checked = Boolean(note?.is_pinned);
    el("focusNoteModal").classList.remove("hidden");
    setTimeout(() => (note ? el("focusNoteTitle") : el("focusNoteContent"))?.focus(), 0);
  }

  function closeNoteModal() {
    el("focusNoteModal")?.classList.add("hidden");
    el("focusNoteForm")?.reset();
    if (el("focusNoteId")) el("focusNoteId").value = "";
  }

  async function saveNote(event) {
    event.preventDefault();
    const user = currentUser();
    if (!user) {
      closeNoteModal();
      notify("Sesi login telah berakhir. Silakan masuk kembali.", "warning", 6000);
      return;
    }
    const id = el("focusNoteId").value;
    const title = el("focusNoteTitle").value.trim();
    const content = el("focusNoteContent").value.trim();
    const color = COLORS.has(el("focusNoteColor").value) ? el("focusNoteColor").value : "blue";
    const sortOrder = Math.max(0, Math.min(1000000, Math.trunc(Number(el("focusNoteOrder").value) || 0)));
    if (!content) {
      notify("Isi catatan tidak boleh kosong.", "warning");
      el("focusNoteContent").focus();
      return;
    }
    const button = el("saveFocusNoteButton");
    setButtonBusy(button, true);
    try {
      const payload = {
        title,
        content,
        color,
        is_pinned: el("focusNotePinned").checked,
        sort_order: sortOrder
      };
      const signature=JSON.stringify([user.id,id,payload]);
      if(noteDraft&&noteDraft.signature!==signature&&noteDraft.uncertain)throw canonicalError('WRITE_UNCERTAIN','Periksa catatan tersimpan sebelum mengubah permintaan yang belum terkonfirmasi.');
      if(!noteDraft||noteDraft.signature!==signature)noteDraft={signature,mutation_id:uid(),uncertain:false};
      noteDraft.uncertain=true;
      if(id)await updateNoteCanonical({...payload,note_id:id,mutation_id:noteDraft.mutation_id});
      else await createNoteCanonical({...payload,mutation_id:noteDraft.mutation_id});
      noteDraft.uncertain=false;
      if(currentUser()?.id!==user.id)throw canonicalError('AUTH_REQUIRED','Akun berubah. Masuk kembali untuk memeriksa catatan.');
      closeNoteModal();
      notify(id ? "Catatan berhasil diperbarui." : "Catatan berhasil disimpan.");
      await loadNotes();
    } catch (error) {
      if(error?.code==='INVALID_ARGUMENT'&&noteDraft)noteDraft.uncertain=false;
      const report = reportError("focus.note.save", error, "Catatan gagal disimpan.");
      notify(formatErrorReport(report), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function togglePinned(note, button) {
    const user = currentUser();
    if (!user) return;
    setButtonBusy(button, true, "Memproses…");
    try {
      await restRequest(TABLE, {
        method: "PATCH",
        query: { id: `eq.${note.id}`, user_id: `eq.${user.id}` },
        body: { is_pinned: !note.is_pinned },
        headers: { Prefer: "return=representation" }
      });
      notify(note.is_pinned ? "Sematan catatan dilepas." : "Catatan berhasil disematkan.");
      await loadNotes();
    } catch (error) {
      notify(safeErrorText("focus.note.pin", error, "Status sematan gagal diubah."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  async function deleteNote(note, button) {
    const user = currentUser();
    if (!user || !confirm(`Hapus catatan “${note.title?.trim() || "tanpa judul"}”?`)) return;
    setButtonBusy(button, true, "Menghapus…");
    try {
      await restRequest(TABLE, {
        method: "DELETE",
        query: { id: `eq.${note.id}`, user_id: `eq.${user.id}` },
        headers: { Prefer: "return=minimal" }
      });
      notify("Catatan berhasil dihapus.");
      await loadNotes();
    } catch (error) {
      notify(safeErrorText("focus.note.delete", error, "Catatan gagal dihapus."), "error", 7000);
    } finally {
      setButtonBusy(button, false);
    }
  }

  function emitBackgroundModeChange(active) {
    window.dispatchEvent(new CustomEvent("acms:focus-background-change", {
      detail: Object.freeze({ active: Boolean(active) })
    }));
  }

  function enterBackgroundMode() {
    document.body.classList.add("focus-background-mode");
    el("enterFocusBackgroundButton")?.setAttribute("aria-pressed", "true");
    emitBackgroundModeChange(true);
    const focusTarget=document.body.classList.contains("companion-immersive-mode") ? el("companionHomeButton") : el("exitFocusBackgroundButton");
    focusTarget?.focus({preventScroll:true});
  }

  function exitBackgroundMode() {
    document.body.classList.remove("focus-background-mode");
    el("enterFocusBackgroundButton")?.setAttribute("aria-pressed", "false");
    emitBackgroundModeChange(false);
  }

  function toggleNotesVisibility() {
    state.notesVisible = !state.notesVisible;
    el("focusBoard")?.classList.toggle("notes-hidden", !state.notesVisible);
    const button = el("toggleFocusNotesButton");
    if (button) {
      button.textContent = state.notesVisible ? "Sembunyikan catatan" : "Tampilkan catatan";
      button.setAttribute("aria-pressed", String(!state.notesVisible));
    }
  }

  const CANONICAL_VERSION = "focus-board-canonical-bridge-r1";
  const canonicalMutationReceipts = new Map();

  function canonicalError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function requireCanonicalUser() {
    const user = currentUser();
    if (!user?.id) throw canonicalError("AUTH_REQUIRED", "Login diperlukan untuk mengakses Papan Fokus.");
    return user;
  }

  function canonicalMutationKey(kind, mutationId,input={}) {
    const id = String(mutationId || "").trim();
    const signature=JSON.stringify(Object.fromEntries(Object.entries(input).filter(([name])=>name!=='mutation_id').sort(([a],[b])=>a.localeCompare(b))));
    return id ? {id:`${currentUser()?.id}:${kind}:${id}`,signature} : null;
  }

  function rememberCanonicalMutation(key, value) {
    if (!key) return value;
    canonicalMutationReceipts.set(key.id, {signature:key.signature,value:Object.freeze({ ...value })});
    if (canonicalMutationReceipts.size > 80) canonicalMutationReceipts.delete(canonicalMutationReceipts.keys().next().value);
    return value;
  }

  function replayCanonicalMutation(key) {
    const receipt = key ? canonicalMutationReceipts.get(key.id) : null;
    if(receipt&&receipt.signature!==key.signature)throw canonicalError('IDEMPOTENCY_CONFLICT','ID permintaan catatan telah digunakan untuk isi yang berbeda.');
    return receipt ? { ...receipt.value, duplicate: true } : null;
  }

  function normalizeCanonicalNoteInput(input = {}, { partial = false } = {}) {
    const out = {};
    if (!partial || input.title !== undefined) {
      const title = String(input.title || "").trim();
      if (title.length > 100) throw canonicalError("INVALID_ARGUMENT", "Judul catatan maksimal 100 karakter.");
      out.title = title;
    }
    if (!partial || input.content !== undefined) {
      const content = String(input.content || "").trim();
      if (!content) throw canonicalError("INVALID_ARGUMENT", "Isi catatan tidak boleh kosong.");
      if (content.length > 1000) throw canonicalError("INVALID_ARGUMENT", "Isi catatan maksimal 1000 karakter.");
      out.content = content;
    }
    if (!partial || input.color !== undefined) {
      const color = String(input.color || "blue").trim().toLowerCase();
      if (!COLORS.has(color)) throw canonicalError("INVALID_ARGUMENT", "Warna catatan tidak valid.");
      out.color = color;
    }
    if (!partial || input.is_pinned !== undefined) out.is_pinned = Boolean(input.is_pinned);
    if (input.sort_order !== undefined) {
      const order = Math.trunc(Number(input.sort_order));
      if (!Number.isFinite(order) || order < 0 || order > 1000000) throw canonicalError("INVALID_ARGUMENT", "Urutan catatan tidak valid.");
      out.sort_order = order;
    }
    return out;
  }

  async function listNotesCanonical() {
    const user = requireCanonicalUser();
    const { data } = await readNotes({
      query: {
        select: "id,user_id,title,content,title_cipher,content_cipher,color,is_pinned,sort_order,created_at,updated_at",
        user_id: `eq.${user.id}`,
        order: "is_pinned.desc,sort_order.asc,updated_at.desc"
      }
    });
    return Array.isArray(data) ? data : [];
  }

  async function getCanonicalNote(noteId, userId) {
    const id = String(noteId || "").trim();
    if (!id) throw canonicalError("INVALID_ARGUMENT", "ID catatan wajib diisi.");
    const { data } = await restRequest(TABLE, {
      query: {
        select: "id,user_id,title,content,title_cipher,content_cipher,color,is_pinned,sort_order,created_at,updated_at",
        id: `eq.${id}`,
        user_id: `eq.${userId}`,
        limit: "1"
      }
    });
    const note = Array.isArray(data) ? data[0] : null;
    if (!note) throw canonicalError("NOT_FOUND", "Catatan Papan Fokus tidak ditemukan.");
    if(note.legacy_locked)throw canonicalError('LEGACY_KEY_UNAVAILABLE','Catatan lama belum dapat dibuka; pulihkan kunci lama terlebih dahulu.');
    return note;
  }

  async function createNoteCanonical(input = {}) {
    const user = requireCanonicalUser();
    const key = canonicalMutationKey("create", input.mutation_id,input);
    const replay = replayCanonicalMutation(key); if (replay) return replay;
    const payload = normalizeCanonicalNoteInput(input);
    if (payload.sort_order === undefined) payload.sort_order = nextSortOrder();
    const digest=input.mutation_id?new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(user.id+':focus-note:'+input.mutation_id))):null;
    if(digest){digest[6]=(digest[6]&15)|64;digest[8]=(digest[8]&63)|128;}
    const hex=digest?[...digest.slice(0,16)].map(n=>n.toString(16).padStart(2,'0')).join(''):null;
    const id=hex?`${hex.slice(0,8)}-${hex.slice(8,12)}-${hex.slice(12,16)}-${hex.slice(16,20)}-${hex.slice(20)}`:uid();
    let data;
    try {({data}=await restRequest(TABLE, {
      method: "POST",
      body: [{ ...payload, id, user_id: user.id }],
      headers: { Prefer: "return=representation" }
    }));}catch(error){if(error.status!==409)throw error;data=[await getCanonicalNote(id,user.id)];}
    let note = Array.isArray(data) ? data[0] : null;
    if (!note?.id) throw canonicalError("WRITE_FAILED", "Catatan Papan Fokus gagal dibuat.");
    note=await verifyNoteWrite(id,user.id,payload);
    if (state.userId === user.id) await loadNotes();
    return rememberCanonicalMutation(key, { note, after: note, duplicate: false });
  }

  async function updateNoteCanonical(input = {}) {
    const user = requireCanonicalUser();
    const noteId = String(input.note_id || input.id || "").trim();
    const key = canonicalMutationKey(`update:${noteId}`, input.mutation_id,input);
    const replay = replayCanonicalMutation(key); if (replay) return replay;
    const before = await getCanonicalNote(noteId, user.id);
    const patch = normalizeCanonicalNoteInput(input, { partial: true });
    if (!Object.keys(patch).length) throw canonicalError("INVALID_ARGUMENT", "Tidak ada perubahan catatan yang diberikan.");
    const { data } = await restRequest(TABLE, {
      method: "PATCH",
      query: { id: `eq.${noteId}`, user_id: `eq.${user.id}` },
      body: patch,
      headers: { Prefer: "return=representation" }
    });
    let note = Array.isArray(data) ? data[0] : null;
    if (!note?.id) throw canonicalError("WRITE_FAILED", "Catatan Papan Fokus gagal diperbarui.");
    note=await verifyNoteWrite(noteId,user.id,patch);
    if (state.userId === user.id) await loadNotes();
    return rememberCanonicalMutation(key, { before, note, after: note, duplicate: false });
  }

  async function verifyNoteWrite(id,userId,expected){
    const note=await getCanonicalNote(id,userId);
    if(currentUser()?.id!==userId)throw canonicalError('AUTH_REQUIRED','Akun berubah saat menyimpan catatan.');
    if(Object.entries(expected).some(([field,value])=>note[field]!==value))throw canonicalError('WRITE_UNCONFIRMED','Catatan belum sesuai dengan hasil baca ulang. Muat ulang sebelum mencoba lagi.');
    return note;
  }

  async function deleteNoteCanonical(input = {}) {
    const user = requireCanonicalUser();
    const noteId = String(input.note_id || input.id || "").trim();
    const key = canonicalMutationKey(`delete:${noteId}`, input.mutation_id,input);
    const replay = replayCanonicalMutation(key); if (replay) return replay;
    const before = await getCanonicalNote(noteId, user.id);
    await restRequest(TABLE, {
      method: "DELETE",
      query: { id: `eq.${noteId}`, user_id: `eq.${user.id}` },
      headers: { Prefer: "return=minimal" }
    });
    const readback=await restRequest(TABLE,{query:{select:'id',id:`eq.${noteId}`,user_id:`eq.${user.id}`,limit:'1'}});
    if(currentUser()?.id!==user.id)throw canonicalError('AUTH_REQUIRED','Akun berubah saat menghapus catatan.');
    if(!Array.isArray(readback.data)||readback.data.length)throw canonicalError('WRITE_UNCONFIRMED','Penghapusan catatan belum terkonfirmasi. Muat ulang sebelum mencoba lagi.');
    if (state.userId === user.id) await loadNotes();
    return rememberCanonicalMutation(key, { before, note_id: noteId, deleted: true, duplicate: false });
  }

  async function restoreNoteCanonical({ snapshot } = {}) {
    const user = requireCanonicalUser();
    if (!snapshot?.id) throw canonicalError("INVALID_ARGUMENT", "Snapshot catatan untuk Undo tidak tersedia.");
    const payload = normalizeCanonicalNoteInput(snapshot);
    payload.sort_order = Math.max(0, Math.min(1000000, Math.trunc(Number(snapshot.sort_order) || 0)));
    const { data } = await restRequest(TABLE, {
      method: "POST",
      body: [{ ...payload, id: String(snapshot.id), user_id: user.id }],
      headers: { Prefer: "return=representation" }
    });
    const note = Array.isArray(data) ? data[0] : null;
    if (!note?.id) throw canonicalError("WRITE_FAILED", "Catatan Papan Fokus gagal dipulihkan.");
    if (state.userId === user.id) await loadNotes();
    return { note, restored: true };
  }

  function bindEvents() {
    el("addFocusNoteButton")?.addEventListener("click", () => openNoteModal());
    el("toggleFocusNotesButton")?.addEventListener("click", toggleNotesVisibility);
    el("enterFocusBackgroundButton")?.addEventListener("click", enterBackgroundMode);
    el("exitFocusBackgroundButton")?.addEventListener("click", exitBackgroundMode);
    window.addEventListener("acms:focus-background-exit-request", exitBackgroundMode);
    el("reloadFocusNotesButton")?.addEventListener("click", loadNotes);
    el("focusNoteForm")?.addEventListener("submit", saveNote);
    el("closeFocusNoteModalButton")?.addEventListener("click", closeNoteModal);
    el("cancelFocusNoteButton")?.addEventListener("click", closeNoteModal);
    el("focusNoteModal")?.addEventListener("click", (event) => {
      if (event.target === event.currentTarget) closeNoteModal();
    });
    el("focusNotesGrid")?.addEventListener("click", (event) => {
      const button = event.target.closest("[data-focus-action]");
      if (!button) return;
      const note = state.notes.find((item) => item.id === button.dataset.noteId);
      if (!note) return;
      if (button.dataset.focusAction === "edit") openNoteModal(note);
      if (button.dataset.focusAction === "pin") togglePinned(note, button);
      if (button.dataset.focusAction === "delete") deleteNote(note, button);
    });
    window.addEventListener("acms:session-change", (event) => {
      if (!event.detail?.authenticated) {
        clearNotesFromView();
        return;
      }
      if (state.userId !== event.detail.userId) {
        clearNotesFromView();
        state.userId = event.detail.userId || null;
      }
      if (financeVisible()&&el("tab-focus")?.classList.contains("active")) loadNotes();
    });
    window.addEventListener("acms:tab-change", (event) => {
      if (event.detail?.tab === "focus") loadNotes();
      else exitBackgroundMode();
    });
    document.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      if (!el("focusNoteModal")?.classList.contains("hidden")) closeNoteModal();
      else if (document.body.classList.contains("focus-background-mode")) exitBackgroundMode();
    });
    document.addEventListener("visibilitychange", () => {
      if (!document.hidden && financeVisible()&&el("tab-focus")?.classList.contains("active")) loadNotes();
    });
    window.addEventListener('arbor:surface-change',()=>{if(!financeVisible()){state.requestSerial++;state.loading=false;recoveryDialog?.close();}});
  }

  function init() {
    if (!el("focusBoard") || !bridge()) return;
    bindEvents();
    renderNotes();
    if (currentUser() && el("tab-focus")?.classList.contains("active")) loadNotes();
  }

  init();
  window.ACMSFocusBoard = Object.freeze({
    version: CANONICAL_VERSION,
    listNotes: listNotesCanonical,
    createNoteCanonical,
    updateNoteCanonical,
    deleteNoteCanonical,
    restoreNoteCanonical,
    reload: loadNotes,
    getState: () => Object.freeze({ user_id: state.userId, note_count: state.notes.length, loading: state.loading, notes_visible: state.notesVisible })
  });
})();
