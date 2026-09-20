(() => {
  "use strict";

  const VERSION = "system-maintainer-provider-control-001a-router-001d-observability-001e";
  const PATH = "/api/maintainer-provider-policy";
  const APPS = Object.freeze([
    { id:"fifi", label:"Fifi" },
    { id:"fafa", label:"Fafa" },
    { id:"ami", label:"Dokter Ami" }
  ]);
  const MAX_FALLBACKS = 5;
  const $ = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  let currentPolicy = null;
  let currentRegistry = null;
  let currentRuntime = null;
  let currentSource = "";

  function badge(text, kind="neutral") {
    const node = $("systemMaintainerProviderPolicyBadge");
    if (!node) return;
    node.textContent = text;
    node.classList.remove("neutral","success","warning","danger");
    node.classList.add(kind);
  }
  function output(value) {
    const node = $("systemMaintainerProviderPolicyOutput");
    if (node) node.value = String(value || "").slice(0,18000);
  }
  function sourceLabel(source) { return source === "USER_OVERRIDE" ? "Override user" : "Default global"; }
  function sourceNotice(source) {
    const node = $("systemMaintainerProviderPolicySource");
    if (node) node.innerHTML = `<strong>Sumber kebijakan provider:</strong> ${sourceLabel(source)}${source === "USER_OVERRIDE" ? " — perubahan default global tidak menimpa user ini sampai override dihapus." : " — user ini mengikuti Pengaturan Default."}`;
  }
  function targetUserId() {
    return String($("systemMaintainerTargetUserId")?.value || "").trim();
  }
  function providerById(id) {
    return currentRegistry?.providers?.find?.((provider) => provider.id === id) || null;
  }
  function providerLabel(id) {
    return providerById(id)?.label || id || "—";
  }
  function providerPolicyEligible(provider, appId) {
    if (!provider) return false;
    if (appId === "ami" && provider.id === "local_deterministic") return false;
    if (provider.id === "local_deterministic") return Boolean(provider.configured);
    return Boolean(provider.configured && provider.adapter_implemented);
  }
  function statusText(provider) {
    if (!provider) return "UNKNOWN";
    if (!provider.configured) return "BELUM DIKONFIGURASI";
    if (provider.id === "local_deterministic") return "LOCAL";
    if (provider.route_enabled) return provider.id === "gemini" ? "ROUTABLE / LEGACY" : "ROUTABLE";
    if (provider.adapter_implemented) return "ADAPTER ADA / ROUTE OFF";
    return "BELUM ADA ADAPTER";
  }
  function optionHtml(provider, selected, appId, allowBlank=false) {
    if (!provider && allowBlank) return `<option value=""${selected ? " selected" : ""}>— Tidak ada —</option>`;
    const disabled = !providerPolicyEligible(provider, appId);
    return `<option value="${provider.id}"${provider.id === selected ? " selected" : ""}${disabled ? " disabled" : ""}>${provider.label} · ${statusText(provider)}</option>`;
  }
  function selectOptions(selected, appId, allowBlank=false) {
    const providers = Array.isArray(currentRegistry?.providers) ? currentRegistry.providers : [];
    return `${allowBlank ? '<option value="">— Tidak ada —</option>' : ""}${providers.filter((provider) => !(appId === "ami" && provider.id === "local_deterministic")).map((provider) => optionHtml(provider, selected, appId)).join("")}`;
  }
  function appPolicy(appId) {
    return currentPolicy?.apps?.[appId] || { default_provider:"gemini", fallback_order:[], allowed_providers:["gemini"] };
  }
  function renderEditor() {
    const root = $("systemMaintainerProviderPolicyEditor");
    if (!root || !currentPolicy || !currentRegistry) return;
    root.innerHTML = APPS.map(({id,label}) => {
      const policy = appPolicy(id);
      const fallbacks = Array.isArray(policy.fallback_order) ? policy.fallback_order : [];
      const allowed = new Set(Array.isArray(policy.allowed_providers) ? policy.allowed_providers : []);
      const providers = currentRegistry.providers.filter((provider) => !(id === "ami" && provider.id === "local_deterministic"));
      const fallbackControls = Array.from({length:MAX_FALLBACKS}, (_,index) => `<label>Fallback #${index+1}<select data-provider-fallback="${id}" data-provider-fallback-index="${index}">${selectOptions(fallbacks[index] || "", id, true)}</select></label>`).join("");
      const allowControls = providers.map((provider) => {
        const eligible = providerPolicyEligible(provider,id);
        const checked = allowed.has(provider.id);
        return `<label class="system-maintainer-provider-toggle"><input type="checkbox" data-provider-allow="${id}" value="${provider.id}"${checked ? " checked" : ""}${eligible ? "" : " disabled"}/> <span><strong>${provider.label}</strong><small>${statusText(provider)}</small></span></label>`;
      }).join("");
      return `<section class="system-maintainer-provider-card" data-provider-app="${id}">
        <div class="panel-heading"><div><h4>${label}</h4><p>Provider pertama yang dipilih, lalu fallback berurutan bila terjadi kegagalan provider yang memenuhi syarat.</p></div></div>
        <div class="settings-form-grid">
          <label>Default Provider<select data-provider-default="${id}">${selectOptions(policy.default_provider,id,false)}</select></label>
          ${fallbackControls}
        </div>
        <div class="system-maintainer-provider-allow-grid">${allowControls}</div>
        <p class="field-help">Router 001D aktif: default provider benar-benar dicoba pertama. Fallback berurutan hanya terjadi untuk kegagalan provider yang memenuhi syarat; consent, auth, safety, entitlement, dan execution gate tidak boleh dilewati.</p>
      </section>`;
    }).join("");

    root.querySelectorAll("select[data-provider-default]").forEach((select) => {
      select.addEventListener("change", () => {
        const appId = select.dataset.providerDefault;
        const checkbox = root.querySelector(`input[data-provider-allow="${appId}"][value="${CSS.escape(select.value)}"]`);
        if (checkbox) checkbox.checked = true;
      });
    });
    root.querySelectorAll("select[data-provider-fallback]").forEach((select) => {
      select.addEventListener("change", () => {
        const appId = select.dataset.providerFallback;
        if (!select.value) return;
        const checkbox = root.querySelector(`input[data-provider-allow="${appId}"][value="${CSS.escape(select.value)}"]`);
        if (checkbox) checkbox.checked = true;
      });
    });
  }
  function policyFromEditor() {
    const root = $("systemMaintainerProviderPolicyEditor");
    const apps = {};
    for (const {id} of APPS) {
      const defaultProvider = String(root?.querySelector(`select[data-provider-default="${id}"]`)?.value || "gemini");
      const allowed = [...(root?.querySelectorAll(`input[data-provider-allow="${id}"]:checked`) || [])].map((node) => node.value);
      if (!allowed.includes(defaultProvider)) allowed.unshift(defaultProvider);
      const fallbackOrder = [...(root?.querySelectorAll(`select[data-provider-fallback="${id}"]`) || [])]
        .map((node) => String(node.value || ""))
        .filter((value,index,array) => value && value !== defaultProvider && array.indexOf(value) === index && allowed.includes(value));
      apps[id] = { default_provider:defaultProvider, fallback_order:fallbackOrder, allowed_providers:allowed };
    }
    return { version:"hcms.ai-provider-account-policy.v1", apps };
  }
  function formatPolicy(label, policy, runtime = currentRuntime) {
    const lines = [
      `Target: ${label || "akun target"}`,
      `Router runtime: ${policy?.router_enabled ? "AKTIF" : "BELUM AKTIF"}`,
      `Fallback otomatis: ${policy?.automatic_failover_active ? "AKTIF" : "BELUM AKTIF"}`
    ];
    for (const app of APPS) {
      const value = policy?.apps?.[app.id] || {};
      const last = runtime?.[app.id] || null;
      lines.push("", app.label.toUpperCase());
      lines.push(`Default policy: ${providerLabel(value.default_provider)}`);
      lines.push(`Fallback: ${(value.fallback_order || []).map(providerLabel).join(" → ") || "tidak ada"}`);
      lines.push(`Diizinkan: ${(value.allowed_providers || []).map(providerLabel).join(", ") || "tidak ada"}`);
      lines.push(`Provider pertama runtime: ${providerLabel(value.effective_provider || value.default_provider || "gemini")}`);
      if(last?.recorded_at){
        lines.push(`Eksekusi terakhir: ${last.final_provider ? providerLabel(last.final_provider) : (last.local_fallback_required ? "Local deterministic terminal" : "gagal")}${last.fallback_used ? " (fallback)" : ""}`);
        lines.push(`Waktu eksekusi terakhir: ${last.recorded_at}`);
        if(Array.isArray(last.attempts)&&last.attempts.length)lines.push(`Jejak provider: ${last.attempts.map((item)=>`${providerLabel(item.provider_id)}=${item.ok?"OK":(item.error_code||"FAIL")}`).join(" → ")}`);
      }else lines.push("Eksekusi terakhir: belum ada telemetry runtime");
    }
    lines.push("", `Diperbarui: ${policy?.updated_at || "belum pernah / default"}`);
    lines.push("", "CATATAN: router 001D aktif. Fallback hanya untuk kegagalan availability/capability yang eligible; safety, consent, auth, entitlement, step-up, strong confirmation, dan mutation gate tetap fail-closed.");
    return lines.join("\n");
  }

  async function load() {
    badge("Memuat…");
    try {
      const target = targetUserId();
      const path = target ? `${PATH}?target_user_id=${encodeURIComponent(target)}` : PATH;
      const response = await bridge()?.requestAIMaintainer?.(path,{method:"GET"});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Kebijakan provider gagal dimuat."),{status:response.status});
      currentPolicy = data.policy;
      currentRegistry = data.registry;
      currentRuntime = data.runtime || null;
      currentSource = String(data.policy_source || "");
      renderEditor();
      sourceNotice(currentSource);
      output(`${formatPolicy(data.target_label,data.policy,currentRuntime)}

Sumber: ${sourceLabel(currentSource)}`);
      badge("Dimuat","success");
      return data;
    } catch (error) {
      output(`Kebijakan provider belum dapat dimuat: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Terkunci" : "Gagal","warning");
      return null;
    }
  }
  async function preview() {
    badge("Menyusun pratinjau…");
    try {
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"preview",target_user_id:targetUserId(),policy:policyFromEditor()}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Pratinjau provider gagal."),{status:response.status});
      currentRegistry = data.registry || currentRegistry;
      output(`PRATINJAU — belum ada perubahan yang diterapkan\n\nSEBELUM\n${formatPolicy(data.preview?.target_label,data.preview?.current)}\n\nSESUDAH\n${formatPolicy(data.preview?.target_label,data.preview?.next)}\n\nGunakan tombol Terapkan selama System Maintainer masih terbuka.`);
      badge("Pratinjau siap","success");
      return data;
    } catch (error) {
      output(`Pratinjau gagal: ${String(error?.message || error)}`);
      badge("Pratinjau gagal","warning");
      return null;
    }
  }
  async function apply() {
    badge("Menerapkan…");
    try {
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"apply",target_user_id:targetUserId(),policy:policyFromEditor()}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Kebijakan provider gagal diterapkan."),{status:response.status});
      currentPolicy = data.policy;
      currentRegistry = data.registry || currentRegistry;
      renderEditor();
      output(`${formatPolicy(data.target_label,data.policy)}\n\nStatus: DITERAPKAN\nAudit log: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}`);
      badge("Diterapkan","success");
      return data;
    } catch (error) {
      output(`Perubahan TIDAK diterapkan: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Ditolak" : "Gagal","warning");
      return null;
    }
  }
  async function useDefault() {
    badge("Menerapkan…");
    try {
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"use_default",target_user_id:targetUserId()}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Override provider gagal dihapus."),{status:response.status});
      currentPolicy = data.policy;
      currentRegistry = data.registry || currentRegistry;
      currentSource = String(data.policy_source || "GLOBAL_DEFAULT");
      renderEditor();
      sourceNotice(currentSource);
      output(`${formatPolicy(data.target_label,data.policy)}

Sumber: ${sourceLabel(currentSource)}
Status: OVERRIDE DIHAPUS — mengikuti Pengaturan Default
Audit log: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}`);
      badge("Mengikuti default","success");
      return data;
    } catch (error) {
      output(`Override tidak dihapus: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Ditolak" : "Gagal","warning");
      return null;
    }
  }
  function bind() {
    $("loadSystemMaintainerProviderPolicyButton")?.addEventListener("click",() => void load());
    $("previewSystemMaintainerProviderPolicyButton")?.addEventListener("click",() => void preview());
    $("applySystemMaintainerProviderPolicyButton")?.addEventListener("click",() => void apply());
    $("useSystemMaintainerProviderPolicyDefaultButton")?.addEventListener("click",() => void useDefault());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",bind,{once:true}); else bind();
  window.ACMSSystemMaintainerProviderPolicy = Object.freeze({version:VERSION,load,preview,apply,useDefault,getState:() => Object.freeze({current_policy:currentPolicy,policy_source:currentSource,registry:currentRegistry,runtime:currentRuntime})});
})();
