(() => {
  "use strict";

  const VAULT_TABLE = "acms_privacy_vaults";
  const SESSION_PREFIX = "acms_owner_blind_dek_v1:";
  const KDF_ITERATIONS = 310000;
  const TRUSTED_META_KEY = "acms.trusted-device.meta.v1";
  const TRUSTED_DB_NAME = "ACMS_TRUSTED_DEVICE_V1";
  const TRUSTED_DB_VERSION = 1;
  const TRUSTED_STORE = "vault_keys";
  const encoder = new TextEncoder();
  const decoder = new TextDecoder();

  const FIELD_MAP = Object.freeze({
    acms_settings: {
      report_note: ["report_note_cipher", ""],
      report_title: ["report_title_cipher", "••••••"],
      signatory_name: ["signatory_name_cipher", "••••••"],
      signatory_role: ["signatory_role_cipher", "••••••"]
    },
    acms_accounts: {
      name: ["name_cipher", "••••••"],
      kind: ["kind_cipher", "cash"],
      opening_balance: ["opening_balance_cipher", 0],
      planning_mode: ["planning_mode_cipher", "non_budget"]
    },
    acms_categories: {
      name: ["name_cipher", "••••••"],
      group_kind: ["group_kind_cipher", "other"]
    },
    acms_recurring_transfers: {
      name: ["name_cipher", "••••••"],
      from_account_id: ["from_account_id_cipher", null],
      to_account_id: ["to_account_id_cipher", null],
      amount: ["amount_cipher", 0]
    },
    acms_transactions: {
      transaction_type: ["transaction_type_cipher", "encrypted"],
      amount: ["amount_cipher", 0],
      from_account_id: ["from_account_id_cipher", null],
      to_account_id: ["to_account_id_cipher", null],
      category_id: ["category_id_cipher", null],
      valuation_direction: ["valuation_direction_cipher", 1],
      compliance_status: ["compliance_status_cipher", "encrypted"],
      purpose: ["purpose_cipher", null],
      evaluation: ["evaluation_cipher", null],
      reconciliation_plan: ["reconciliation_plan_cipher", null],
      notes: ["notes_cipher", null]
    },
    acms_treasury_plans: {
      budget_amount: ["budget_amount_cipher", 0],
      budget_is_set: ["budget_is_set_cipher", false],
      potential_income_amount: ["potential_income_amount_cipher", 0],
      potential_income_is_set: ["potential_income_is_set_cipher", false]
    },
    acms_treasury_budget_adjustments: {
      adjustment_amount: ["adjustment_amount_cipher", 0],
      reason: ["reason_cipher", ""]
    },
    acms_period_balances: {
      opening_balance: ["opening_balance_cipher", 0],
      actual_closing_balance: ["actual_closing_balance_cipher", null],
      notes: ["notes_cipher", ""]
    },
    acms_period_debt_summary: {
      outstanding_amount: ["outstanding_amount_cipher", 0],
      note: ["note_cipher", ""],
      receivable_amount: ["receivable_amount_cipher", 0],
      receivable_note: ["receivable_note_cipher", ""]
    },
    acms_transaction_classifications: {
      source_category_id: ["source_category_id_cipher", null],
      spending_character_id: ["spending_character_id_cipher", null],
      planning_status_id: ["planning_status_id_cipher", null]
    },
    acms_focus_notes: {
      title: ["title_cipher", ""],
      content: ["content_cipher", "••••••"]
    }
  });

  let api = null;
  let user = null;
  let dataKey = null;
  let dataKeyRaw = null;
  let vaultRecord = null;
  let activeDialog = null;

  function bytesToBase64(bytes) {
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
    return btoa(binary);
  }

  function base64ToBytes(value) {
    const binary = atob(String(value || ""));
    const out = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) out[i] = binary.charCodeAt(i);
    return out;
  }

  function bytesToBase64Url(bytes) {
    return bytesToBase64(bytes).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
  }

  function base64UrlToBytes(value) {
    const normalized = String(value || "").replace(/\s|-/g, (m) => m === "-" ? "+" : "").replace(/_/g, "/");
    const padded = normalized + "=".repeat((4 - normalized.length % 4) % 4);
    return base64ToBytes(padded);
  }


  function bytesToHex(bytes) {
    return [...bytes].map((value) => value.toString(16).padStart(2, "0")).join("");
  }

  function hexToBytes(value) {
    const clean = String(value || "").replace(/[^0-9a-f]/gi, "");
    if (clean.length !== 64) throw new Error("Recovery key tidak valid.");
    const out = new Uint8Array(32);
    for (let i = 0; i < 32; i++) out[i] = Number.parseInt(clean.slice(i * 2, i * 2 + 2), 16);
    return out;
  }

  function randomBytes(length) {
    const bytes = new Uint8Array(length);
    crypto.getRandomValues(bytes);
    return bytes;
  }


  function getTrustedDeviceMeta() {
    try {
      const raw = localStorage.getItem(TRUSTED_META_KEY);
      const parsed = raw ? JSON.parse(raw) : null;
      return parsed && parsed.enabled === true && parsed.userId ? parsed : null;
    } catch { return null; }
  }

  function setTrustedDeviceMeta(meta) {
    try {
      if (meta?.enabled && meta?.userId) localStorage.setItem(TRUSTED_META_KEY, JSON.stringify(meta));
      else localStorage.removeItem(TRUSTED_META_KEY);
    } catch {}
    window.dispatchEvent(new CustomEvent("acms:trusted-device-change", { detail: { enabled: Boolean(meta?.enabled), userId: meta?.userId || null } }));
  }

  function openTrustedDb() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) return reject(new Error("IndexedDB tidak tersedia pada browser ini."));
      const request = indexedDB.open(TRUSTED_DB_NAME, TRUSTED_DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(TRUSTED_STORE)) db.createObjectStore(TRUSTED_STORE, { keyPath: "userId" });
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error || new Error("Penyimpanan perangkat tepercaya tidak dapat dibuka."));
    });
  }

  async function trustedDbRequest(mode, action) {
    const db = await openTrustedDb();
    try {
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(TRUSTED_STORE, mode);
        const store = tx.objectStore(TRUSTED_STORE);
        let request;
        try { request = action(store); } catch (error) { reject(error); return; }
        let result = true;
        if (request) {
          request.onsuccess = () => { result = request.result; };
          request.onerror = () => reject(request.error || new Error("Penyimpanan perangkat tepercaya gagal."));
        }
        tx.oncomplete = () => resolve(result);
        tx.onerror = tx.onabort = () => reject(tx.error || new Error("Penyimpanan perangkat tepercaya gagal."));
      });
    } finally { db.close(); }
  }

  async function getTrustedRecord(userId) { return trustedDbRequest("readonly", (store) => store.get(userId)); }
  async function putTrustedRecord(record) { return trustedDbRequest("readwrite", (store) => store.put(record)); }
  async function deleteTrustedRecord(userId) {
    if (!userId) return;
    try { await trustedDbRequest("readwrite", (store) => store.delete(userId)); } catch {}
  }

  function trustedKeyInvalid(message = "Kunci perangkat tepercaya tidak valid.") {
    const error = new Error(message);
    error.code = "ACMS_TRUSTED_KEY_INVALID";
    return error;
  }

  async function decryptTrustedRecord(stored, record, targetUserId) {
    if (!stored?.wrappingKey || !stored?.iv || !stored?.wrappedDek) throw trustedKeyInvalid("Material perangkat tepercaya tidak lengkap.");
    let rawBuffer;
    try {
      rawBuffer = await crypto.subtle.decrypt({
        name: "AES-GCM",
        iv: base64ToBytes(stored.iv),
        additionalData: encoder.encode(`ACMS|TRUSTED-DEVICE|v1|${targetUserId}`),
        tagLength: 128
      }, stored.wrappingKey, base64ToBytes(stored.wrappedDek));
    } catch (error) {
      const invalid = trustedKeyInvalid("Kunci perangkat tepercaya tidak dapat diverifikasi.");
      invalid.cause = error;
      throw invalid;
    }
    const raw = new Uint8Array(rawBuffer);
    const key = await importAesKey(raw);
    if (!await verifyDataKey(key, record)) throw trustedKeyInvalid("Kunci perangkat tepercaya tidak cocok.");
    return { raw, key };
  }

  async function verifyTrustedDevicePersistence(targetUserId = user?.id, record = vaultRecord) {
    if (!targetUserId || !record) return false;
    const stored = await getTrustedRecord(targetUserId);
    if (!stored) throw trustedKeyInvalid("Data perangkat tepercaya tidak ditemukan setelah disimpan.");
    await decryptTrustedRecord(stored, record, targetUserId);
    return true;
  }

  async function enableTrustedDevice() {
    if (!user?.id || !dataKeyRaw || !dataKey) throw new Error("Brankas privasi harus terbuka sebelum Simpan login diaktifkan.");
    if (!crypto?.subtle || !window.indexedDB) throw new Error("Browser ini belum mendukung penyimpanan perangkat tepercaya.");
    const targetUserId = user.id, targetRecord = vaultRecord, targetKey = dataKey;
    const raw = dataKeyRaw.slice();
    const unchanged = () => user?.id === targetUserId && dataKey === targetKey && vaultRecord === targetRecord;
    const wrappingKey = await crypto.subtle.generateKey({ name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
    const iv = randomBytes(12);
    const aad = encoder.encode(`ACMS|TRUSTED-DEVICE|v1|${targetUserId}`);
    const ciphertext = await crypto.subtle.encrypt({ name: "AES-GCM", iv, additionalData: aad, tagLength: 128 }, wrappingKey, raw);
    raw.fill(0);
    const createdAt = new Date().toISOString();
    try {
      if (!unchanged()) throw new Error("Sesi vault berubah sebelum kunci perangkat disimpan.");
      await putTrustedRecord({
        userId: targetUserId,
        version: 1,
        wrappingKey,
        iv: bytesToBase64(iv),
        wrappedDek: bytesToBase64(new Uint8Array(ciphertext)),
        createdAt
      });
      // Critical mobile guard: close/reopen IndexedDB and prove the non-extractable CryptoKey
      // can actually decrypt the vault before reporting "Perangkat tepercaya".
      await verifyTrustedDevicePersistence(targetUserId, targetRecord);
      if (!unchanged()) throw new Error("Sesi vault berubah saat memverifikasi perangkat.");
    } catch (error) {
      // Activation is atomic: a failed mobile persistence verification must not leave an
      // orphaned device key that looks valid on the next startup.
      await deleteTrustedRecord(targetUserId);
      throw error;
    }
    setTrustedDeviceMeta({ enabled: true, userId: targetUserId, version: 1, createdAt });
    if (getTrustedDeviceMeta()?.userId !== targetUserId) {
      await deleteTrustedRecord(targetUserId);
      throw new Error("Pengaturan tanpa PIN belum tersimpan. Periksa izin penyimpanan browser.");
    }
    return true;
  }

  async function restoreTrustedDeviceKey(record = vaultRecord) {
    const meta = getTrustedDeviceMeta();
    if (!meta?.enabled || !user?.id || meta.userId !== user.id) return false;
    const stored = await getTrustedRecord(user.id);
    if (!stored) throw trustedKeyInvalid("Data perangkat tepercaya tidak ditemukan.");
    const restored = await decryptTrustedRecord(stored, record, user.id);
    dataKeyRaw = restored.raw;
    dataKey = restored.key;
    rememberSessionKey(restored.raw);
    return true;
  }

  async function forgetTrustedDevice(userId = null) {
    const meta = getTrustedDeviceMeta();
    const target = userId || meta?.userId || null;
    if (target) await deleteTrustedRecord(target);
    if (!meta || !target || meta.userId === target) setTrustedDeviceMeta(null);
    return true;
  }

  async function importAesKey(raw, extractable = false) {
    return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, extractable, ["encrypt", "decrypt"]);
  }

  async function derivePinKey(pin, salt, iterations = KDF_ITERATIONS) {
    const material = await crypto.subtle.importKey("raw", encoder.encode(pin), "PBKDF2", false, ["deriveKey"]);
    return crypto.subtle.deriveKey(
      { name: "PBKDF2", salt, iterations, hash: "SHA-256" },
      material,
      { name: "AES-GCM", length: 256 },
      false,
      ["encrypt", "decrypt"]
    );
  }

  async function aesEncrypt(key, value, aadText) {
    const iv = randomBytes(12);
    const plaintext = value instanceof Uint8Array ? value : encoder.encode(String(value));
    const ciphertext = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv, additionalData: encoder.encode(aadText), tagLength: 128 },
      key,
      plaintext
    );
    return { iv: bytesToBase64(iv), ciphertext: bytesToBase64(new Uint8Array(ciphertext)) };
  }

  async function aesDecrypt(key, ivB64, ciphertextB64, aadText) {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: base64ToBytes(ivB64), additionalData: encoder.encode(aadText), tagLength: 128 },
      key,
      base64ToBytes(ciphertextB64)
    );
    return new Uint8Array(plaintext);
  }

  function fieldAad(table, field) {
    if (!user?.id) throw new Error("Identitas pengguna tidak tersedia untuk enkripsi.");
    return `ACMS|OWNER-BLIND|v1|${user.id}|${table}|${field}`;
  }

  async function encryptField(table, field, value) {
    if (!dataKey) throw new Error("Brankas privasi belum dibuka.");
    const encrypted = await aesEncrypt(dataKey, JSON.stringify(value), fieldAad(table, field));
    return `v1.${encrypted.iv}.${encrypted.ciphertext}`;
  }

  async function decryptField(table, field, packed) {
    if (!dataKey) throw new Error("Brankas privasi belum dibuka.");
    if (packed === null || packed === undefined || packed === "") return undefined;
    const parts = String(packed).split(".");
    if (parts.length !== 3 || parts[0] !== "v1") throw new Error(`Format ciphertext ${table}.${field} tidak dikenali.`);
    const plain = await aesDecrypt(dataKey, parts[1], parts[2], fieldAad(table, field));
    return JSON.parse(decoder.decode(plain));
  }

  async function rawRequest(path, options = {}) {
    if (!api?.rawRestRequest) throw new Error("Koneksi vault belum mendukung raw request.");
    return api.rawRestRequest(path, options);
  }

  function sessionKey() {
    return `${SESSION_PREFIX}${user?.id || "guest"}`;
  }

  async function verifyDataKey(candidateKey, record = vaultRecord) {
    const result = await aesDecrypt(candidateKey, record.verification_iv, record.verification_ciphertext, `ACMS|VAULT-VERIFY|v1|${user.id}`);
    return decoder.decode(result) === `ACMS-VAULT-OK:${user.id}`;
  }

  function rememberSessionKey(raw) {
    try { sessionStorage.setItem(sessionKey(), bytesToBase64(raw)); } catch {}
  }

  async function restoreSessionKey(record) {
    try {
      const stored = sessionStorage.getItem(sessionKey());
      if (!stored) return false;
      const raw = base64ToBytes(stored);
      const key = await importAesKey(raw);
      if (!await verifyDataKey(key, record)) throw new Error("Kunci sesi tidak cocok.");
      dataKeyRaw = raw;
      dataKey = key;
      return true;
    } catch {
      try { sessionStorage.removeItem(sessionKey()); } catch {}
      return false;
    }
  }

  function createDialog(title, intro, bodyHtml) {
    activeDialog?.remove();
    const overlay = document.createElement("div");
    overlay.className = "privacy-vault-overlay";
    overlay.innerHTML = `<section class="privacy-vault-card" role="dialog" aria-modal="true" aria-labelledby="privacyVaultTitle">
      <div class="privacy-vault-mark" aria-hidden="true">🔐</div>
      <h2 id="privacyVaultTitle">${title}</h2>
      <p class="privacy-vault-intro">${intro}</p>
      <div class="privacy-vault-body">${bodyHtml}</div>
    </section>`;
    document.body.appendChild(overlay);
    activeDialog = overlay;
    return overlay;
  }

  function closeDialog() {
    activeDialog?.remove();
    activeDialog = null;
  }

  function setDialogError(form, message) {
    const box = form.querySelector("[data-vault-error]");
    if (!box) return;
    box.textContent = message || "";
    box.classList.toggle("hidden", !message);
  }

  function setBusy(button, busy, text = "Memproses…") {
    if (!button) return;
    if (busy) {
      button.dataset.originalText = button.textContent;
      button.textContent = text;
      button.disabled = true;
    } else {
      button.textContent = button.dataset.originalText || button.textContent;
      button.disabled = false;
    }
  }

  async function fetchVaultRecord() {
    const { data } = await rawRequest(VAULT_TABLE, {
      query: { select: "*", user_id: `eq.${user.id}`, limit: "1" }
    });
    return Array.isArray(data) ? data[0] || null : null;
  }

  async function createVault(pin) {
    const dekRaw = randomBytes(32);
    const dekKey = await importAesKey(dekRaw);
    const salt = randomBytes(16);
    const pinKey = await derivePinKey(pin, salt, KDF_ITERATIONS);
    const recoveryRaw = randomBytes(32);
    const recoveryKey = await importAesKey(recoveryRaw);
    const pinWrapped = await aesEncrypt(pinKey, dekRaw, `ACMS|WRAP-PIN|v1|${user.id}`);
    const recoveryWrapped = await aesEncrypt(recoveryKey, dekRaw, `ACMS|WRAP-RECOVERY|v1|${user.id}`);
    const verification = await aesEncrypt(dekKey, `ACMS-VAULT-OK:${user.id}`, `ACMS|VAULT-VERIFY|v1|${user.id}`);
    const row = {
      user_id: user.id,
      vault_version: 1,
      kdf_algorithm: "PBKDF2-SHA256",
      kdf_iterations: KDF_ITERATIONS,
      kdf_salt: bytesToBase64(salt),
      pin_wrap_iv: pinWrapped.iv,
      wrapped_dek_pin: pinWrapped.ciphertext,
      recovery_wrap_iv: recoveryWrapped.iv,
      wrapped_dek_recovery: recoveryWrapped.ciphertext,
      verification_iv: verification.iv,
      verification_ciphertext: verification.ciphertext
    };
    const { data } = await rawRequest(VAULT_TABLE, {
      method: "POST",
      body: [row],
      headers: { Prefer: "return=representation" }
    });
    vaultRecord = Array.isArray(data) ? data[0] : row;
    dataKeyRaw = dekRaw;
    dataKey = dekKey;
    rememberSessionKey(dekRaw);
    return bytesToHex(recoveryRaw).match(/.{1,4}/g).join("-");
  }

  async function unwrapWithPin(pin, record = vaultRecord) {
    const pinKey = await derivePinKey(pin, base64ToBytes(record.kdf_salt), Number(record.kdf_iterations) || KDF_ITERATIONS);
    const raw = await aesDecrypt(pinKey, record.pin_wrap_iv, record.wrapped_dek_pin, `ACMS|WRAP-PIN|v1|${user.id}`);
    const key = await importAesKey(raw);
    if (!await verifyDataKey(key, record)) throw new Error("PIN privasi tidak cocok.");
    dataKeyRaw = raw;
    dataKey = key;
    rememberSessionKey(raw);
  }

  async function unwrapWithRecovery(recoveryText, newPin, record = vaultRecord) {
    const recoveryRaw = hexToBytes(recoveryText);
    const recoveryKey = await importAesKey(recoveryRaw);
    const raw = await aesDecrypt(recoveryKey, record.recovery_wrap_iv, record.wrapped_dek_recovery, `ACMS|WRAP-RECOVERY|v1|${user.id}`);
    const key = await importAesKey(raw);
    if (!await verifyDataKey(key, record)) throw new Error("Recovery key tidak cocok.");

    const salt = randomBytes(16);
    const pinKey = await derivePinKey(newPin, salt, KDF_ITERATIONS);
    const pinWrapped = await aesEncrypt(pinKey, raw, `ACMS|WRAP-PIN|v1|${user.id}`);
    const patch = {
      kdf_iterations: KDF_ITERATIONS,
      kdf_salt: bytesToBase64(salt),
      pin_wrap_iv: pinWrapped.iv,
      wrapped_dek_pin: pinWrapped.ciphertext
    };
    const { data } = await rawRequest(VAULT_TABLE, {
      method: "PATCH",
      query: { user_id: `eq.${user.id}` },
      body: patch,
      headers: { Prefer: "return=representation" }
    });
    vaultRecord = Array.isArray(data) ? data[0] : { ...record, ...patch };
    dataKeyRaw = raw;
    dataKey = key;
    rememberSessionKey(raw);
  }

  function downloadRecoveryKey(code) {
    const content = `ACMS REPORTS — RECOVERY KEY\n\nAkun: ${user?.email || user?.id || ""}\nRecovery key: ${code}\n\nSimpan file ini di tempat aman dan terpisah dari perangkat utama. Pengelola ACMS dan Supabase tidak dapat memulihkan data tanpa PIN atau recovery key ini.\n`;
    const blob = new Blob([content], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "ACMS-Recovery-Key.txt";
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  async function setupFlow() {
    return new Promise((resolve, reject) => {
      const dialog = createDialog(
        "Aktifkan brankas privasi",
        "Buat PIN privasi khusus. Nominal dan rincian keuangan akan dienkripsi di perangkat ini sebelum disimpan ke Supabase.",
        `<form data-vault-setup-form>
          <label>PIN privasi</label>
          <input aria-label="PIN privasi" data-vault-pin type="password" minlength="8" autocomplete="new-password" required placeholder="Minimal 8 karakter" />
          <label>Ulangi PIN privasi</label>
          <input aria-label="Ulangi PIN privasi" data-vault-pin-confirm type="password" minlength="8" autocomplete="new-password" required placeholder="Ketik ulang PIN" />
          <p class="privacy-vault-help">PIN ini berbeda dari password login. Jangan gunakan PIN yang mudah ditebak.</p>
          <div class="privacy-vault-error hidden" data-vault-error></div>
          <button class="button primary wide" type="submit">Aktifkan enkripsi</button>
        </form>`
      );
      const form = dialog.querySelector("[data-vault-setup-form]");
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        const pin = form.querySelector("[data-vault-pin]").value;
        const confirmPin = form.querySelector("[data-vault-pin-confirm]").value;
        if (pin.length < 8) return setDialogError(form, "PIN privasi minimal 8 karakter.");
        if (pin !== confirmPin) return setDialogError(form, "Ulangi PIN dengan nilai yang sama.");
        const button = form.querySelector("button[type=submit]");
        setBusy(button, true, "Membuat vault…");
        setDialogError(form, "");
        try {
          const recoveryCode = await createVault(pin);
          dialog.querySelector(".privacy-vault-body").innerHTML = `<div class="privacy-recovery-panel">
            <div class="privacy-vault-success">Brankas privasi berhasil dibuat.</div>
            <p><strong>Simpan recovery key berikut sekarang.</strong> Kunci hanya ditampilkan pada tahap ini.</p>
            <code class="privacy-recovery-code" data-recovery-code>${recoveryCode}</code>
            <div class="privacy-vault-actions">
              <button class="button" type="button" data-copy-recovery>Salin</button>
              <button class="button" type="button" data-download-recovery>Unduh file</button>
            </div>
            <label class="privacy-confirm-check"><input aria-label="Konfirmasi recovery key telah disimpan" type="checkbox" data-recovery-confirm /> Saya sudah menyimpan recovery key.</label>
            <button class="button primary wide" type="button" data-recovery-finish disabled>Lanjutkan ke ACMS</button>
          </div>`;
          const finish = dialog.querySelector("[data-recovery-finish]");
          dialog.querySelector("[data-recovery-confirm]").addEventListener("change", (e) => { finish.disabled = !e.target.checked; });
          dialog.querySelector("[data-copy-recovery]").addEventListener("click", async () => {
            try { await navigator.clipboard.writeText(recoveryCode); } catch {}
          });
          dialog.querySelector("[data-download-recovery]").addEventListener("click", () => downloadRecoveryKey(recoveryCode));
          finish.addEventListener("click", () => { closeDialog(); resolve(true); });
        } catch (error) {
          setDialogError(form, error.message || String(error));
          setBusy(button, false);
        }
      });
      form.querySelector("input")?.focus();
    });
  }

  async function unlockFlow() {
    return new Promise((resolve) => {
      const dialog = createDialog(
        "Buka brankas privasi",
        "Masukkan PIN privasi untuk mendekripsi data keuangan hanya di perangkat Anda.",
        `<form data-vault-unlock-form>
          <label>PIN privasi</label>
          <input aria-label="PIN privasi" data-vault-pin type="password" autocomplete="current-password" required autofocus />
          <div class="privacy-vault-error hidden" data-vault-error></div>
          <button class="button primary wide" type="submit">Buka brankas</button>
          <button class="privacy-link-button" type="button" data-use-recovery>Gunakan recovery key</button>
        </form>`
      );
      const body = dialog.querySelector(".privacy-vault-body");
      const bindPinForm = () => {
        const form = body.querySelector("[data-vault-unlock-form]");
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const button = form.querySelector("button[type=submit]");
          setBusy(button, true, "Membuka…");
          setDialogError(form, "");
          try {
            await unwrapWithPin(form.querySelector("[data-vault-pin]").value);
            closeDialog();
            resolve(true);
          } catch {
            setDialogError(form, "PIN privasi salah atau data vault tidak valid.");
            setBusy(button, false);
          }
        });
        form.querySelector("[data-use-recovery]").addEventListener("click", () => {
          body.innerHTML = `<form data-vault-recovery-form>
            <label>Recovery key</label>
            <textarea aria-label="Recovery key" data-vault-recovery rows="3" required placeholder="Tempel recovery key"></textarea>
            <label>PIN privasi baru</label>
            <input aria-label="PIN privasi baru" data-vault-new-pin type="password" minlength="8" required autocomplete="new-password" />
            <label>Ulangi PIN baru</label>
            <input aria-label="Ulangi PIN privasi baru" data-vault-new-pin-confirm type="password" minlength="8" required autocomplete="new-password" />
            <div class="privacy-vault-error hidden" data-vault-error></div>
            <button class="button primary wide" type="submit">Pulihkan dan ganti PIN</button>
            <button class="privacy-link-button" type="button" data-back-pin>Kembali ke PIN</button>
          </form>`;
          bindRecoveryForm();
        });
        form.querySelector("input")?.focus();
      };
      const bindRecoveryForm = () => {
        const form = body.querySelector("[data-vault-recovery-form]");
        form.addEventListener("submit", async (event) => {
          event.preventDefault();
          const pin = form.querySelector("[data-vault-new-pin]").value;
          const confirmPin = form.querySelector("[data-vault-new-pin-confirm]").value;
          if (pin.length < 8) return setDialogError(form, "PIN baru minimal 8 karakter.");
          if (pin !== confirmPin) return setDialogError(form, "Ulangi PIN baru dengan nilai yang sama.");
          const button = form.querySelector("button[type=submit]");
          setBusy(button, true, "Memulihkan…");
          try {
            await unwrapWithRecovery(form.querySelector("[data-vault-recovery]").value, pin);
            closeDialog();
            resolve(true);
          } catch {
            setDialogError(form, "Recovery key salah atau data vault tidak valid.");
            setBusy(button, false);
          }
        });
        form.querySelector("[data-back-pin]").addEventListener("click", () => {
          body.innerHTML = `<form data-vault-unlock-form>
            <label>PIN privasi</label><input aria-label="PIN privasi" data-vault-pin type="password" autocomplete="current-password" required />
            <div class="privacy-vault-error hidden" data-vault-error></div>
            <button class="button primary wide" type="submit">Buka brankas</button>
            <button class="privacy-link-button" type="button" data-use-recovery>Gunakan recovery key</button>
          </form>`;
          bindPinForm();
        });
        form.querySelector("textarea")?.focus();
      };
      bindPinForm();
    });
  }

  async function unlock(client, currentUser, options = {}) {
    if (!crypto?.subtle) throw new Error("Browser ini tidak mendukung Web Crypto API.");
    api = client;
    user = currentUser;
    vaultRecord = await fetchVaultRecord();
    if (!vaultRecord) return options.trustedOnly ? false : setupFlow();
    if (await restoreSessionKey(vaultRecord)) return true;
    const trustedMeta = getTrustedDeviceMeta();
    if (trustedMeta?.enabled && trustedMeta.userId === user.id) {
      try {
        if (await restoreTrustedDeviceKey(vaultRecord)) return true;
      } catch (error) {
        // Only erase trusted-device material when corruption/mismatch is proven.
        // IndexedDB/storage failures may be temporary on mobile and must not silently disable Simpan login.
        if (error?.code === "ACMS_TRUSTED_KEY_INVALID") await forgetTrustedDevice(user.id);
        else window.dispatchEvent(new CustomEvent("acms:trusted-device-storage-error", { detail: { userId: user.id } }));
      }
    }
    if (options.trustedOnly) return false;
    return unlockFlow();
  }

  function lock() {
    if (user?.id) {
      try { sessionStorage.removeItem(sessionKey()); } catch {}
    }
    dataKey = null;
    dataKeyRaw = null;
    vaultRecord = null;
    user = null;
    api = null;
    closeDialog();
  }

  function tableFromPath(path) {
    const clean = String(path || "").replace(/^\/+/, "");
    return clean.includes("/") ? null : clean;
  }

  function includeCipherColumns(table, query) {
    const map = FIELD_MAP[table];
    if (!map || !query?.select || query.select === "*") return query;
    const parts = new Set(String(query.select).split(",").map((x) => x.trim()).filter(Boolean));
    Object.values(map).forEach(([cipher]) => parts.add(cipher));
    return { ...query, select: [...parts].join(",") };
  }

  async function transformRowForWrite(table, source) {
    const map = FIELD_MAP[table];
    if (!map || !source || typeof source !== "object") return source;
    const row = { ...source };
    for (const [field, [cipherColumn, mask]] of Object.entries(map)) {
      if (!Object.prototype.hasOwnProperty.call(source, field)) continue;
      row[cipherColumn] = await encryptField(table, field, source[field]);
      row[field] = mask;
    }
    return row;
  }

  async function transformRowForRead(table, source) {
    const map = FIELD_MAP[table];
    if (!map || !source || typeof source !== "object") return source;
    const row = { ...source };
    for (const [field, [cipherColumn, mask]] of Object.entries(map)) {
      if (source[cipherColumn]) {
        row[field] = await decryptField(table, field, source[cipherColumn]);
      } else if (table === "acms_period_debt_summary" && (field === "receivable_amount" || field === "receivable_note")) {
        row[field] = mask;
      } else if (table === "acms_period_debt_summary" && (field === "outstanding_amount" || field === "note")) {
        throw new Error("Data Saldo Utang terenkripsi tidak tersedia.");
      }
      delete row[cipherColumn];
    }
    return row;
  }

  async function prepareRequest(path, options = {}) {
    const table = tableFromPath(path);
    if (!table || table === VAULT_TABLE || !FIELD_MAP[table]) return options;
    const method = String(options.method || "GET").toUpperCase();
    const prepared = { ...options, query: includeCipherColumns(table, options.query || {}) };
    if (["POST", "PATCH", "PUT"].includes(method) && options.body !== null && options.body !== undefined) {
      prepared.body = Array.isArray(options.body)
        ? await Promise.all(options.body.map((row) => transformRowForWrite(table, row)))
        : await transformRowForWrite(table, options.body);
    }
    return prepared;
  }

  async function processResponse(path, data) {
    const table = tableFromPath(path);
    if (!table || table === VAULT_TABLE || !FIELD_MAP[table]) return data;
    if (Array.isArray(data)) return Promise.all(data.map((row) => transformRowForRead(table, row)));
    if (data && typeof data === "object") return transformRowForRead(table, data);
    return data;
  }

  async function encryptRpcBody(name, body) {
    if (["acms_finalize_period_v1_3", "acms_finalize_period", "acms_finalize_period_v1_4"].includes(name)) {
      const currentStart = body.p_period_start;
      const nextStart = body.p_next_period_start;
      const balances = await Promise.all((body.p_balances || []).map(async (item) => ({
        account_id: item.account_id,
        opening_balance_cipher: await encryptField("acms_period_balances", "opening_balance", Number(item.opening_balance || 0)),
        actual_closing_balance_cipher: await encryptField("acms_period_balances", "actual_closing_balance", item.actual_closing_balance === null || item.actual_closing_balance === undefined || item.actual_closing_balance === "" ? Number(item.theoretical_closing_balance || item.opening_balance || 0) : Number(item.actual_closing_balance)),
        next_opening_balance_cipher: await encryptField("acms_period_balances", "opening_balance", item.actual_closing_balance === null || item.actual_closing_balance === undefined || item.actual_closing_balance === "" ? Number(item.theoretical_closing_balance || item.opening_balance || 0) : Number(item.actual_closing_balance)),
        period_start: currentStart,
        next_period_start: nextStart
      })));
      return { ...body, p_balances: balances };
    }
    if (name === "acms_split_active_period_v1_4") {
      const rows = await Promise.all((body.p_opening_balances || []).map(async (item) => ({
        account_id: item.account_id,
        source: item.source || "calculated",
        opening_balance_cipher: await encryptField("acms_period_balances", "opening_balance", Number(item.opening_balance || 0))
      })));
      return { ...body, p_opening_balances: rows };
    }
    return body;
  }

  window.ACMS_PRIVACY = Object.freeze({
    unlock,
    lock,
    isUnlocked: () => Boolean(dataKey),
    getTrustedDeviceMeta,
    isTrustedDeviceEnabledForUser: (userId) => Boolean(getTrustedDeviceMeta()?.enabled && getTrustedDeviceMeta()?.userId === userId),
    enableTrustedDevice,
    verifyTrustedDevicePersistence,
    forgetTrustedDevice,
    prepareRequest,
    processResponse,
    requiresVault: path => Boolean(FIELD_MAP[tableFromPath(path)]),
    encryptRpcBody,
    decodeFinanceClosure: async source => {
      if (!dataKey) throw new Error("Buka vault lama untuk migrasi log Finance.");
      const result = { ...source };
      for (const key of ['current_finalized_rows', 'carry_forward_rows']) if (Array.isArray(result[key])) result[key] = await Promise.all(result[key].map(row => transformRowForRead('acms_period_balances', row)));
      if (Array.isArray(result.current_before_rows)) result.current_before_rows = await Promise.all(result.current_before_rows.map(async item => ({ ...item, row: item.row ? await transformRowForRead('acms_period_balances', item.row) : null })));
      if (Array.isArray(result.request_balances)) result.request_balances = await Promise.all(result.request_balances.map(async item => {
        const row = { ...item };
        for (const [cipher, field] of [['opening_balance_cipher', 'opening_balance'], ['actual_closing_balance_cipher', 'actual_closing_balance'], ['next_opening_balance_cipher', 'next_opening_balance']]) if (row[cipher]) { row[field] = await decryptField('acms_period_balances', field === 'next_opening_balance' ? 'opening_balance' : field, row[cipher]); delete row[cipher]; }
        return row;
      }));
      return result;
    },
    encryptValue: async (context, value) => {
      if (!dataKey) throw new Error("Brankas privasi belum dibuka.");
      const result = await aesEncrypt(dataKey, JSON.stringify(value), `ACMS|GENERIC|v1|${user.id}|${context}`);
      return `v1.${result.iv}.${result.ciphertext}`;
    }
  });
})();
