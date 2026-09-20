/* REWARD-PAYOUT-001C — Administrator payout + reward-to-access conversion */
(() => {
  "use strict";
  const VERSION = "REWARD-PAYOUT-001C";
  const $ = id => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  const rupiah = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
  const output = text => { const node = $("systemMaintainerRewardPayoutOutput"); if (node) node.value = String(text || "").slice(0, 18000); };
  const conversionOutput = text => { const node = $("systemMaintainerRewardConversionOutput"); if (node) node.value = String(text || "").slice(0, 18000); };

  async function responseJson(path, options = {}) {
    const response = await bridge()?.requestAIMaintainer?.(path, options);
    const data = await response?.json?.().catch(() => null);
    if (!response?.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Pencairan reward belum dapat diproses."), { status: response?.status });
    return data;
  }

  function fillPolicy(policy = {}) {
    if ($("systemMaintainerRewardPayoutEnabled")) $("systemMaintainerRewardPayoutEnabled").value = policy.enabled === false ? "false" : "true";
    if ($("systemMaintainerRewardPayoutMinimum")) $("systemMaintainerRewardPayoutMinimum").value = String(Number(policy.minimum_payout_idr || 0));
  }

  async function loadPolicy() {
    try {
      const data = await responseJson("/api/maintainer-reward-payout-policy", { method: "GET" });
      fillPolicy(data.policy);
      output(`Kebijakan pencairan reward\nStatus: ${data.policy?.enabled === false ? "NONAKTIF" : "AKTIF"}\nMinimum: ${Number(data.policy?.minimum_payout_idr || 0) ? rupiah(data.policy.minimum_payout_idr) : "tidak ada"}\nMetode: Bank dan E-wallet\nSebagian: boleh\nBiaya admin: Rp0\nProses: manual Administrator\nRetensi bukti: ${data.policy?.proof_retention_days || 30} hari.`);
      return data;
    } catch (error) { output(`Kebijakan payout gagal dimuat: ${error.message || error}`); return null; }
  }

  async function savePolicy() {
    try {
      const minimum = Number($("systemMaintainerRewardPayoutMinimum")?.value || 0);
      if (!Number.isInteger(minimum) || minimum < 0) throw new Error("Minimum payout harus bilangan bulat rupiah; isi 0 untuk tanpa minimum.");
      const data = await responseJson("/api/maintainer-reward-payout-policy", { method: "POST", body: { policy: { enabled: $("systemMaintainerRewardPayoutEnabled")?.value !== "false", minimum_payout_idr: minimum } } });
      fillPolicy(data.policy);
      output(`Kebijakan payout DITERAPKAN\nStatus: ${data.policy?.enabled === false ? "NONAKTIF" : "AKTIF"}\nMinimum: ${Number(data.policy?.minimum_payout_idr || 0) ? rupiah(data.policy.minimum_payout_idr) : "tidak ada"}\nAudit: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}`);
    } catch (error) { output(`Kebijakan payout TIDAK diterapkan: ${error.message || error}`); }
  }

  function line(text) { const node = document.createElement("span"); node.textContent = text; return node; }
  function labelInput(text, type, value = "") {
    const label = document.createElement("label"), input = document.createElement("input");
    label.textContent = text;
    input.type = type;
    input.value = value;
    label.appendChild(input);
    return { label, input };
  }

  async function openProof(item, button) {
    const old = button.textContent;
    try {
      button.disabled = true; button.textContent = "Membuka…";
      const path = `/api/maintainer-reward-payout-proof?user_id=${encodeURIComponent(item.user_id)}&request_id=${encodeURIComponent(item.request_id)}`;
      const response = await bridge()?.requestAIMaintainer?.(path, { method: "GET" });
      if (!response?.ok) { const data = await response?.json?.().catch(() => null); throw new Error(data?.error?.message || "Bukti tidak dapat dibuka."); }
      const url = URL.createObjectURL(await response.blob());
      const opened = window.open(url, "_blank", "noopener,noreferrer");
      if (!opened) throw new Error("Browser memblokir jendela bukti.");
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    } catch (error) { output(`Bukti payout tidak dapat dibuka: ${error.message || error}`); }
    finally { button.disabled = false; button.textContent = old; }
  }

  async function applyAction(item, action, controls, button) {
    const old = button.textContent;
    try {
      button.disabled = true; button.textContent = "Memproses…";
      const form = new FormData();
      form.set("user_id", item.user_id);
      form.set("request_id", item.request_id);
      form.set("action", action);
      form.set("reason", controls.reason.value);
      if (action === "PAID") {
        const actual = Number(controls.actual.input.value || 0), proof = controls.proof.input.files?.[0];
        if (!Number.isInteger(actual) || actual !== Number(item.amount_idr)) throw new Error("Nominal aktual harus sama dengan nominal permintaan karena biaya admin Rp0.");
        if (!controls.reference.input.value.trim()) throw new Error("Referensi transaksi wajib diisi.");
        if (!proof) throw new Error("Bukti pencairan wajib diunggah.");
        form.set("actual_paid_idr", String(actual));
        form.set("transaction_reference", controls.reference.input.value.trim());
        form.set("proof", proof, proof.name || "proof");
      }
      const data = await responseJson("/api/maintainer-reward-payout-action", { method: "POST", body: form });
      output(`Payout DITERAPKAN\nAksi: ${action}\nUser: ${item.user_id}\nPermintaan: ${item.request_id}\nNominal: ${rupiah(item.amount_idr)}\nStatus: ${data.result?.request?.status || "-"}\nAudit: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}`);
      await loadQueue();
    } catch (error) { output(`Payout TIDAK diterapkan: ${error.message || error}`); }
    finally { button.disabled = false; button.textContent = old; }
  }

  async function deleteProof(item, button) {
    const old = button.textContent;
    try {
      button.disabled = true; button.textContent = "Menghapus…";
      const data = await responseJson("/api/maintainer-reward-payout-retention", { method: "POST", body: { action: "DELETE_PROOF", user_id: item.user_id, request_id: item.request_id } });
      output(`Bukti payout ${data.result?.deleted ? "DIHAPUS" : "SUDAH TIDAK ADA"}. Riwayat payout dan audit tetap disimpan.`);
      await loadQueue();
    } catch (error) { output(`Bukti payout TIDAK dihapus: ${error.message || error}`); }
    finally { button.disabled = false; button.textContent = old; }
  }

  function renderQueue(items = []) {
    const root = $("systemMaintainerRewardPayoutList");
    if (!root) return;
    root.replaceChildren();
    if (!items.length) { const empty = document.createElement("p"); empty.className = "field-help"; empty.textContent = "Belum ada pengajuan pencairan."; root.appendChild(empty); return; }
    for (const item of items) {
      const card = document.createElement("section"); card.className = "system-maintainer-payment-item";
      const meta = document.createElement("div"); meta.className = "system-maintainer-payment-meta";
      meta.append(line(`User: ${item.user_id}`), line(`Status: ${item.status} | Nominal: ${rupiah(item.amount_idr)}`), line(`Metode: ${item.method} — ${item.provider_name || "-"} | Tujuan: ${item.destination}`), line(`Pemilik: ${item.account_holder}`), line(`Diajukan: ${item.requested_at ? new Date(item.requested_at).toLocaleString("id-ID") : "-"}`));
      const reason = labelInput("Alasan untuk Tolak/Batal", "text");
      const actual = labelInput("Nominal aktual dibayar", "number", String(item.amount_idr || "")); actual.input.min = "1"; actual.input.step = "1";
      const reference = labelInput("Referensi transaksi", "text");
      const proof = labelInput("Bukti pencairan", "file"); proof.input.accept = "image/jpeg,image/png,image/webp";
      const controls = { reason: reason.input, actual, reference, proof };
      const fields = document.createElement("div"); fields.className = "system-maintainer-subscription-decision"; fields.append(reason.label, actual.label, reference.label, proof.label);
      const actions = document.createElement("div"); actions.className = "system-maintainer-payment-actions";
      const addAction = (action, text, enabled) => { const button = document.createElement("button"); button.type = "button"; button.className = action === "PAID" || action === "APPROVE" ? "button primary" : "button"; button.textContent = text; button.disabled = !enabled; button.addEventListener("click", () => void applyAction(item, action, controls, button)); actions.appendChild(button); };
      addAction("APPROVE", "Setujui payout", item.status === "PENDING_REVIEW");
      addAction("REJECT", "Tolak", item.status === "PENDING_REVIEW" || item.status === "APPROVED");
      addAction("CANCEL", "Batalkan", item.status === "PENDING_REVIEW" || item.status === "APPROVED");
      addAction("PAID", "Tandai Dibayar", item.status === "APPROVED");
      const view = document.createElement("button"); view.type = "button"; view.className = "button"; view.textContent = "Lihat bukti pencairan"; view.disabled = !item.proof_available; view.addEventListener("click", () => void openProof(item, view)); actions.appendChild(view);
      const remove = document.createElement("button"); remove.type = "button"; remove.className = "button"; remove.textContent = "Hapus bukti pencairan"; remove.disabled = !item.proof_available; remove.addEventListener("click", () => void deleteProof(item, remove)); actions.appendChild(remove);
      card.append(meta, fields, actions); root.appendChild(card);
    }
  }

  async function applyConversionAction(item, action, controls, button) {
    const old = button.textContent;
    try {
      button.disabled = true; button.textContent = "Memproses…";
      const days = Number(controls.days.input.value || 0);
      if (action === "APPROVE" && (!Number.isInteger(days) || days < 1 || days > 36500)) throw new Error("Jumlah hari harus bilangan bulat antara 1 sampai 36.500.");
      const data = await responseJson("/api/maintainer-reward-conversion-action", { method: "POST", body: { action, user_id: item.user_id, request_id: item.request_id, approved_days: action === "APPROVE" ? days : null, reason: controls.reason.input.value.trim() } });
      conversionOutput(`Konversi reward DITERAPKAN\nAksi: ${action}\nUser: ${item.user_id}\nPermintaan: ${item.request_id}\nNominal: ${rupiah(item.amount_idr)}\nStatus: ${data.result?.conversion?.status || "-"}\nMasa aktif: ${data.result?.conversion?.approved_days ? `${data.result.conversion.approved_days} hari` : "-"}\nAktif sampai: ${data.access?.valid_until ? new Date(data.access.valid_until).toLocaleString("id-ID") : data.access?.lifetime ? "Lifetime" : "-"}\nAudit: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}`);
      await loadConversions();
    } catch (error) { conversionOutput(`Konversi reward TIDAK diterapkan: ${error.message || error}`); }
    finally { button.disabled = false; button.textContent = old; }
  }

  function renderConversionQueue(items = []) {
    const root = $("systemMaintainerRewardConversionList"); if (!root) return; root.replaceChildren();
    if (!items.length) { const empty = document.createElement("p"); empty.className = "field-help"; empty.textContent = "Belum ada pengajuan konversi reward."; root.append(empty); return; }
    for (const item of items) {
      const card = document.createElement("section"); card.className = "system-maintainer-payment-item";
      const meta = document.createElement("div"); meta.className = "system-maintainer-payment-meta";
      meta.append(line(`User: ${item.user_id}`), line(`Status: ${item.status} | Nominal: ${rupiah(item.amount_idr)}`), line(`Diajukan: ${item.requested_at ? new Date(item.requested_at).toLocaleString("id-ID") : "-"}`), line(item.approved_days ? `Hari yang ditetapkan: ${item.approved_days}` : "Administrator belum menetapkan jumlah hari."));
      const days = labelInput("Masa aktif yang diberikan (hari)", "number", String(item.approved_days || 7)); days.input.min = "1"; days.input.max = "36500"; days.input.step = "1";
      const reason = labelInput("Alasan penolakan/pembatalan (opsional)", "text", item.reason || "");
      const controls = { days, reason };
      const fields = document.createElement("div"); fields.className = "system-maintainer-subscription-decision"; fields.append(days.label, reason.label);
      const actions = document.createElement("div"); actions.className = "system-maintainer-payment-actions";
      const addAction = (action, text, enabled) => { const button = document.createElement("button"); button.type = "button"; button.className = action === "APPROVE" ? "button primary" : "button"; button.textContent = text; button.disabled = !enabled; button.addEventListener("click", () => void applyConversionAction(item, action, controls, button)); actions.append(button); };
      addAction("APPROVE", item.status === "APPROVED" ? "Lanjutkan Penerapan" : "Setujui & Tetapkan Hari", ["PENDING_REVIEW", "APPROVED"].includes(item.status));
      addAction("REJECT", "Tolak", item.status === "PENDING_REVIEW");
      addAction("CANCEL", "Batalkan", item.status === "PENDING_REVIEW");
      card.append(meta, fields, actions); root.append(card);
    }
  }

  async function loadConversions() {
    try {
      const data = await responseJson("/api/maintainer-reward-conversions", { method: "GET" });
      renderConversionQueue(data.conversions || []);
      conversionOutput(`Antrean konversi reward: ${(data.conversions || []).length}\nAkun dipindai: ${data.scanned_accounts || 0}${data.truncated ? " (dibatasi)" : ""}\nAdministrator menentukan jumlah hari saat menyetujui. Pengajuan Pending menahan saldo reward agar tidak dapat dipakai untuk payout lain.`);
      return data;
    } catch (error) { conversionOutput(`Antrean konversi gagal dimuat: ${error.message || error}`); return null; }
  }

  async function loadQueue() {
    try {
      const data = await responseJson("/api/maintainer-reward-payouts", { method: "GET" });
      fillPolicy(data.policy);
      renderQueue(data.requests || []);
      output(`Antrean pencairan: ${(data.requests || []).length}\nAkun dipindai: ${data.scanned_accounts || 0}${data.truncated ? " (dibatasi)" : ""}\nMinimum: ${Number(data.policy?.minimum_payout_idr || 0) ? rupiah(data.policy.minimum_payout_idr) : "tidak ada"}\nPencairan dilakukan manual Administrator.`);
      return data;
    } catch (error) { output(`Antrean payout gagal dimuat: ${error.message || error}`); return null; }
  }

  async function loadRetention() {
    try { const data = await responseJson("/api/maintainer-reward-payout-retention", { method: "GET" }); output(`Retensi bukti pencairan\nMasa simpan: ${data.retention_days || 30} hari\nBukti tersimpan: ${data.proofs || 0}\nSiap dibersihkan: ${data.eligible || 0}\nAkun dipindai: ${data.scanned_accounts || 0}`); return data; }
    catch (error) { output(`Retensi payout gagal dimuat: ${error.message || error}`); return null; }
  }

  async function cleanupEligible() {
    try {
      const data = await responseJson("/api/maintainer-reward-payout-retention", { method: "POST", body: { action: "CLEAN_ELIGIBLE" } });
      output(`Pembersihan bukti payout selesai\nDipindai: ${data.result?.scanned_requests || 0}\nEligible: ${data.result?.eligible || 0}\nDihapus: ${data.result?.deleted || 0}\nGagal: ${data.result?.failed || 0}\nRiwayat dan audit payout tetap disimpan.`);
      await loadQueue();
    } catch (error) { output(`Pembersihan payout TIDAK dilakukan: ${error.message || error}`); }
  }

  function bind() {
    $("loadSystemMaintainerRewardPayoutPolicyButton")?.addEventListener("click", () => void loadPolicy());
    $("saveSystemMaintainerRewardPayoutPolicyButton")?.addEventListener("click", () => void savePolicy());
    $("loadSystemMaintainerRewardPayoutsButton")?.addEventListener("click", () => void loadQueue());
    $("loadSystemMaintainerRewardConversionsButton")?.addEventListener("click", () => void loadConversions());
    $("loadSystemMaintainerRewardPayoutRetentionButton")?.addEventListener("click", () => void loadRetention());
    $("cleanSystemMaintainerRewardPayoutProofsButton")?.addEventListener("click", () => void cleanupEligible());
    window.addEventListener("acms:system-maintainer-card-change", event => {
      if (event.detail?.card_id === "systemMaintainerCardPayment") void loadConversions();
    });
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true }); else bind();
  window.ACMSRewardPayoutMaintainer = Object.freeze({ version: VERSION, loadPolicy, loadQueue, loadConversions, loadRetention });
})();
