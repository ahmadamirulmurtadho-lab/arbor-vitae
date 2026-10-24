/* REFERRAL-001C + REWARD-PAYOUT-001C + REWARD-ACCESS-CONVERSION-001A + ADMIN-CHAT-004 */
(() => {
  "use strict";
  const VERSION = "REFERRAL-001C+REWARD-PAYOUT-001C+REWARD-ACCESS-CONVERSION-001A+ADMIN-CHAT-004";
  const $ = id => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  const rupiah = value => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(Number(value || 0));
  let currentCode = "";
  let currentPayout = null;
  let currentAccess = null;
  let rewardChatMessages = [];

  function badge(text, type = "neutral") {
    const node = $("hcmsRewardBadge");
    if (!node) return;
    node.textContent = text;
    node.className = `status-badge ${type}`;
  }
  function notify(message, type = "success") { bridge()?.notify?.(message, type, 5000); }

  function formatDate(value) {
    const ms = Date.parse(String(value || ""));
    return Number.isFinite(ms) ? new Intl.DateTimeFormat("id-ID", { dateStyle: "long" }).format(new Date(ms)) : "—";
  }

  function updateConversionAvailability() {
    const button = $("hcmsRewardConversionSubmit"), statusNode = $("hcmsRewardConversionStatus");
    const accessStatus = String(currentAccess?.status || "").toUpperCase();
    const lifetime = Boolean(currentAccess?.lifetime || ["LIFETIME", "ADMINISTRATOR"].includes(accessStatus));
    const available = Math.max(0, Number(currentPayout?.available_idr || 0));
    const loaded = Boolean(currentAccess && currentPayout);
    let message = "Memeriksa kelayakan konversi…";
    if (loaded && lifetime) message = "Konversi tidak berlaku untuk akun Administrator/Lifetime karena masa aktifnya tidak berbatas waktu.";
    else if (loaded && available < 1) message = "Konversi belum dapat diajukan karena reward tersedia Rp0.";
    else if (loaded) message = `Dapat diajukan sampai ${rupiah(available)}. Administrator akan menetapkan jumlah hari.`;
    if (button) button.disabled = !loaded || lifetime || available < 1;
    if (statusNode) statusNode.textContent = message;
  }

  function renderAccess(access = {}) {
    currentAccess = access;
    const status = String(access.status || "").toUpperCase();
    const packageText = access.lifetime || status === "LIFETIME" || status === "ADMINISTRATOR"
      ? "Lifetime"
      : Number(access.package_duration_months || 0) > 0
        ? `${Number(access.package_duration_months)} bulan`
        : status === "LEGACY_ACTIVE"
          ? "Akses legacy"
          : access.valid_until
            ? "Sesuai keputusan Administrator"
            : "Belum aktif";
    let remaining = "Belum aktif";
    if (access.lifetime || status === "LIFETIME" || status === "ADMINISTRATOR") remaining = "Lifetime";
    else if (access.valid_until) {
      const remainingMs = Date.parse(access.valid_until) - Date.now();
      remaining = remainingMs > 0 ? `${Math.max(1, Math.ceil(remainingMs / 86400000))} hari · sampai ${formatDate(access.valid_until)}` : "Sudah berakhir";
    } else if (status === "LEGACY_ACTIVE") remaining = "Aktif tanpa tanggal berakhir tercatat";
    if ($("hcmsRewardPackageActive")) $("hcmsRewardPackageActive").textContent = packageText;
    if ($("hcmsRewardRemainingActive")) $("hcmsRewardRemainingActive").textContent = remaining;
    if ($("hcmsRewardActiveBonus")) $("hcmsRewardActiveBonus").textContent = Number(access.signup_bonus_days || 0) > 0 ? `+${Number(access.signup_bonus_days)} hari` : "Tidak ada";
    updateConversionAvailability();
  }

  function renderReferral(referral = {}) {
    const reward = referral.reward || {};
    const policy = referral.reward_policy || {};
    const bonus = referral.signup_bonus || {};
    currentCode = String(referral.code || "");
    if ($("hcmsRewardCode")) $("hcmsRewardCode").textContent = currentCode || "Belum tersedia";
    if ($("hcmsRewardCopyButton")) $("hcmsRewardCopyButton").disabled = !currentCode;
    if ($("hcmsRewardConfirmedCount")) $("hcmsRewardConfirmedCount").textContent = String(Number(reward.successful_referrals || 0));
    if ($("hcmsRewardRate")) $("hcmsRewardRate").textContent = `${Number(policy.reward_percent || 0).toLocaleString("id-ID", { maximumFractionDigits: 2 })}%`;
    if ($("hcmsRewardSignupBonus")) $("hcmsRewardSignupBonus").textContent = bonus.granted ? `+${Number(bonus.days || 0)} hari` : "Tidak ada";
    const registration = referral.registration_referral || {};
    if ($("hcmsRewardRegistrationStatus")) {
      $("hcmsRewardRegistrationStatus").textContent = registration.captured
        ? `Referral pendaftaran tercatat: ${registration.code}.${bonus.granted ? ` Bonus user baru ${bonus.days} hari diberikan sekali.` : ""}`
        : "Akun ini tidak memiliki referral pendaftaran yang tercatat.";
    }
  }

  function renderPayout(payout = {}) {
    currentPayout = payout;
    if ($("hcmsRewardBalance")) $("hcmsRewardBalance").textContent = rupiah(payout.available_idr || 0);
    if ($("hcmsRewardHeld")) $("hcmsRewardHeld").textContent = rupiah(payout.held_idr || 0);
    if ($("hcmsRewardPaid")) $("hcmsRewardPaid").textContent = rupiah(payout.paid_idr || 0);
    for (const id of ["hcmsRewardPayoutAmount", "hcmsRewardConversionAmount"]) {
      const input = $(id); if (input) input.max = String(Math.max(0, Math.floor(Number(payout.available_idr || 0))));
    }
    const policy = payout.policy || {};
    if ($("hcmsRewardPayoutPolicy")) $("hcmsRewardPayoutPolicy").textContent = policy.enabled === false
      ? "Pencairan sedang dinonaktifkan Founder."
      : `Minimum pencairan: ${Number(policy.minimum_payout_idr || 0) > 0 ? rupiah(policy.minimum_payout_idr) : "tidak ada"}. Metode: bank atau e-wallet.`;
    if ($("hcmsRewardPayoutSubmit")) $("hcmsRewardPayoutSubmit").disabled = policy.enabled === false || Number(payout.available_idr || 0) < 1;
    updateConversionAvailability();
    const root = $("hcmsRewardPayoutHistory");
    if (!root) return;
    root.replaceChildren();
    const requests = Array.isArray(payout.requests) ? payout.requests : [];
    renderRewardChatReferences(requests, Array.isArray(payout.conversions) ? payout.conversions : []);
    renderConversions(Array.isArray(payout.conversions) ? payout.conversions : []);
    if (!requests.length) {
      const empty = document.createElement("p");
      empty.className = "field-help";
      empty.textContent = "Belum ada pengajuan pencairan.";
      root.appendChild(empty);
      return;
    }
    for (const item of requests) {
      const card = document.createElement("section");
      card.className = "hcms-reward-payout-item";
      const title = document.createElement("strong");
      title.textContent = `${rupiah(item.amount_idr)} — ${String(item.status || "")}`;
      const detail = document.createElement("span");
      detail.textContent = `${item.method === "BANK" ? "Bank" : "E-wallet"} · ${item.provider_name || "Jenis belum tercatat"} · ${item.destination || "—"} · ${item.requested_at ? new Date(item.requested_at).toLocaleString("id-ID") : "—"}`;
      card.append(title, detail);
      if (item.reason) { const reason = document.createElement("small"); reason.textContent = item.reason; card.appendChild(reason); }
      if (item.status === "PENDING_REVIEW") {
        const cancel = document.createElement("button");
        cancel.type = "button";
        cancel.className = "button";
        cancel.textContent = "Batalkan";
        cancel.addEventListener("click", () => void cancelPayout(item.request_id, cancel));
        card.appendChild(cancel);
      }
      root.appendChild(card);
    }
  }

  function renderConversions(conversions = []) {
    const root = $("hcmsRewardConversionHistory"); if (!root) return; root.replaceChildren();
    if (!conversions.length) { const empty = document.createElement("p"); empty.className = "field-help"; empty.textContent = "Belum ada pengajuan konversi reward."; root.append(empty); return; }
    for (const item of conversions) {
      const card = document.createElement("section"); card.className = "hcms-reward-payout-item";
      const title = document.createElement("strong"); title.textContent = `${rupiah(item.amount_idr)} — ${String(item.status || "")}`;
      const detail = document.createElement("span"); detail.textContent = item.status === "APPLIED" ? `Dikonversi menjadi ${Number(item.approved_days || 0)} hari masa aktif.` : item.status === "APPROVED" ? `Disetujui ${Number(item.approved_days || 0)} hari; sedang diterapkan.` : "Menunggu keputusan Administrator.";
      card.append(title, detail);
      if (item.reason) { const reason = document.createElement("small"); reason.textContent = item.reason; card.append(reason); }
      if (item.status === "PENDING_REVIEW") {
        const cancel = document.createElement("button"); cancel.type = "button"; cancel.className = "button"; cancel.textContent = "Batalkan"; cancel.addEventListener("click", () => void cancelConversion(item.request_id, cancel)); card.append(cancel);
      }
      root.append(card);
    }
  }

  function renderRewardChatReferences(requests = [], conversions = []) {
    const select = $("hcmsRewardAdminChatReference"); if (!select) return;
    const selected = select.value; select.replaceChildren(new Option("Tanpa referensi khusus", ""));
    for (const item of requests) select.add(new Option(`${rupiah(item.amount_idr)} — ${item.status} — ${String(item.request_id).slice(0, 8)}`, item.request_id));
    for (const item of conversions) select.add(new Option(`Konversi ${rupiah(item.amount_idr)} — ${item.status} — ${String(item.request_id).slice(0, 8)}`, item.request_id));
    if ([...select.options].some(option => option.value === selected)) select.value = selected;
  }

  function renderRewardChat() {
    const root = $("hcmsRewardAdminChatMessages"); if (!root) return; root.replaceChildren();
    if (!rewardChatMessages.length) { const p = document.createElement("p"); p.className = "field-help"; p.textContent = "Belum ada pesan ACMS Reward."; root.append(p); return; }
    for (const item of rewardChatMessages) {
      const card = document.createElement("article"); card.className = `hcms-reward-admin-chat-message ${item.sender_role === "user" ? "is-user" : "is-admin"}`;
      const role = document.createElement("strong"); role.textContent = item.sender_role === "user" ? "Anda" : "Administrator";
      const body = document.createElement("span"); body.textContent = String(item.body || "");
      const meta = document.createElement("small"); meta.textContent = `${item.topic || "OTHER"}${item.reference_id ? ` · Ref ${String(item.reference_id).slice(0, 8)}` : ""}${item.created_at ? ` · ${new Date(item.created_at).toLocaleString("id-ID")}` : ""}`;
      card.append(role, body, meta); root.append(card);
    }
    root.scrollTop = root.scrollHeight;
  }

  function reset() {
    currentCode = "";
    currentPayout = null;
    currentAccess = null;
    if ($("hcmsRewardCode")) $("hcmsRewardCode").textContent = "Masuk untuk melihat kode";
    if ($("hcmsRewardCopyButton")) $("hcmsRewardCopyButton").disabled = true;
    if ($("hcmsRewardRegistrationStatus")) $("hcmsRewardRegistrationStatus").textContent = "Kode referral tersedia setelah login.";
    renderReferral({});
    renderPayout({ policy: { enabled: false }, requests: [] });
    renderAccess({});
    rewardChatMessages = []; renderRewardChat();
    badge("Belum dimuat");
  }

  async function requestJson(path, options = {}) {
    const response = await bridge()?.requestAIMaintainer?.(path, options);
    const data = await response?.json?.().catch(() => null);
    if (!response?.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "ACMS Reward belum dapat diproses."), { status: response?.status });
    return data;
  }

  async function load() {
    if(window.ArborExplore){
      renderReferral({});renderAccess({status:'DEMO'});renderPayout({available_idr:0,held_idr:0,paid_idr:0,requests:[],conversions:[],policy:{enabled:false}});badge('Mode Jelajah','neutral');
      if($('hcmsRewardPayoutPolicy'))$('hcmsRewardPayoutPolicy').textContent='Pencairan reward tersedia setelah mendaftar. Demo tidak mengirim uang.';
      if($('hcmsRewardRemainingActive'))$('hcmsRewardRemainingActive').textContent='Mode Jelajah · 5 menit';
      return {demo:true};
    }
    const user = bridge()?.getCurrentUser?.();
    if (!user?.id) { reset(); return null; }
    badge("Memuat…");
    try {
      const [referralData, payoutData, accessData] = await Promise.all([
        requestJson("/api/referral/me", { method: "GET" }),
        requestJson("/api/reward/payout", { method: "GET" }),
        requestJson("/api/access/status", { method: "GET" })
      ]);
      renderReferral(referralData.referral || {});
      renderPayout(payoutData.payout || {});
      renderAccess(accessData.access || {});
      await loadRewardChat();
      badge("Aktif", "success");
      return { referral: referralData.referral, payout: payoutData.payout };
    } catch (error) { badge("Gagal", "warning"); notify(String(error?.message || error), "warning"); return null; }
  }

  async function submitPayout(event) {
    event.preventDefault();
    const button = $("hcmsRewardPayoutSubmit");
    const old = button?.textContent;
    try {
      const amount = Number($("hcmsRewardPayoutAmount")?.value || 0);
      if (!Number.isInteger(amount) || amount < 1) throw new Error("Isi nominal pencairan dalam rupiah.");
      if (amount > Number(currentPayout?.available_idr || 0)) throw new Error("Nominal melebihi reward tersedia.");
      if (button) { button.disabled = true; button.textContent = "Mengajukan…"; }
      const data = await requestJson("/api/reward/payout", { method: "POST", body: {
        action: "REQUEST", request_id: crypto.randomUUID(), amount_idr: amount,
        method: String($("hcmsRewardPayoutMethod")?.value || "BANK"),
        provider_name: String($("hcmsRewardPayoutProvider")?.value || ""),
        account_holder: String($("hcmsRewardPayoutHolder")?.value || ""),
        destination: String($("hcmsRewardPayoutDestination")?.value || "")
      } });
      renderPayout(data.payout || {});
      if ($("hcmsRewardPayoutAmount")) $("hcmsRewardPayoutAmount").value = "";
      if ($("hcmsRewardPayoutProvider")) $("hcmsRewardPayoutProvider").value = "";
      notify("Pengajuan pencairan dikirim ke Administrator.");
    } catch (error) { notify(String(error?.message || error), "warning"); }
    finally { if (button) { button.textContent = old || "Ajukan Pencairan"; button.disabled = currentPayout?.policy?.enabled === false || Number(currentPayout?.available_idr || 0) < 1; } }
  }

  async function cancelPayout(requestId, button) {
    const old = button?.textContent;
    try {
      button.disabled = true;
      button.textContent = "Membatalkan…";
      const data = await requestJson("/api/reward/payout", { method: "POST", body: { action: "CANCEL", request_id: requestId } });
      renderPayout(data.payout || {});
      notify("Pengajuan pencairan dibatalkan.");
    } catch (error) { notify(String(error?.message || error), "warning"); }
    finally { button.textContent = old || "Batalkan"; }
  }

  async function submitConversion(event) {
    event.preventDefault();
    const button = $("hcmsRewardConversionSubmit"), old = button?.textContent;
    try {
      const amount = Number($("hcmsRewardConversionAmount")?.value || 0), available = Number(currentPayout?.available_idr || 0);
      if (!Number.isInteger(amount) || amount < 1) throw new Error("Isi nominal reward yang akan dikonversi dalam rupiah.");
      if (amount > available) throw new Error("Nominal konversi melebihi reward tersedia.");
      if (button) { button.disabled = true; button.textContent = "Mengajukan…"; }
      const data = await requestJson("/api/reward/conversion", { method: "POST", body: { action: "REQUEST", request_id: crypto.randomUUID(), amount_idr: amount } });
      renderPayout(data.payout || {}); if ($("hcmsRewardConversionAmount")) $("hcmsRewardConversionAmount").value = "";
      notify("Pengajuan konversi dikirim. Administrator akan menentukan jumlah hari masa aktif.");
    } catch (error) { notify(String(error?.message || error), "warning"); }
    finally { if (button) button.textContent = old || "Ajukan Konversi"; updateConversionAvailability(); }
  }

  async function cancelConversion(requestId, button) {
    const old = button?.textContent;
    try {
      button.disabled = true; button.textContent = "Membatalkan…";
      const data = await requestJson("/api/reward/conversion", { method: "POST", body: { action: "CANCEL", request_id: requestId } });
      renderPayout(data.payout || {}); notify("Pengajuan konversi reward dibatalkan.");
    } catch (error) { notify(String(error?.message || error), "warning"); }
    finally { button.textContent = old || "Batalkan"; }
  }

  async function copy() {
    if (!currentCode) return;
    try { await navigator.clipboard.writeText(currentCode); notify("Kode referral ACMS disalin."); }
    catch { notify("Kode tidak dapat disalin otomatis. Salin manual dari ACMS Reward.", "warning"); }
  }

  async function loadRewardChat() {
    try { const data = await requestJson("/api/admin-chat?channel=ACMS_REWARD&limit=200", { method: "GET" }); rewardChatMessages = Array.isArray(data.messages) ? data.messages : []; renderRewardChat(); return true; }
    catch (error) { notify(String(error?.message || error), "warning"); return false; }
  }

  async function submitRewardChat(event) {
    event.preventDefault(); const button = $("hcmsRewardAdminChatSubmit"), old = button?.textContent;
    const message = String($("hcmsRewardAdminChatMessage")?.value || "").trim(); if (!message) return;
    try {
      if (button) { button.disabled = true; button.textContent = "Mengirim…"; }
      await requestJson("/api/admin-chat", { method: "POST", body: { channel: "ACMS_REWARD", topic: String($("hcmsRewardAdminChatTopic")?.value || "OTHER"), reference_id: String($("hcmsRewardAdminChatReference")?.value || "") || null, message } });
      if ($("hcmsRewardAdminChatMessage")) $("hcmsRewardAdminChatMessage").value = ""; await loadRewardChat(); notify("Pesan ACMS Reward dikirim ke Administrator.");
    } catch (error) { notify(String(error?.message || error), "warning"); }
    finally { if (button) { button.disabled = false; button.textContent = old || "Kirim ke Administrator"; } }
  }

  function bind() {
    $("hcmsRewardRefreshButton")?.addEventListener("click", () => void load());
    $("hcmsRewardPayoutRefresh")?.addEventListener("click", () => void load());
    $("hcmsRewardCopyButton")?.addEventListener("click", () => void copy());
    $("hcmsRewardPayoutForm")?.addEventListener("submit", event => void submitPayout(event));
    $("hcmsRewardConversionForm")?.addEventListener("submit", event => void submitConversion(event));
    $("hcmsRewardAdminChatForm")?.addEventListener("submit", event => void submitRewardChat(event));
    $("hcmsRewardAdminChatRefresh")?.addEventListener("click", () => void loadRewardChat());
    window.addEventListener("acms:session-change", event => { if (event.detail?.authenticated) void load(); else reset(); });
    if (bridge()?.getCurrentUser?.()?.id) void load(); else reset();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once: true }); else bind();
  const api = Object.freeze({ version: VERSION, load });
  window.ACMSReward = api;
  window.HCMSReward = api;
})();
