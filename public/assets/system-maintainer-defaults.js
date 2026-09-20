(() => {
  "use strict";

  const VERSION = "sys-maint-003-global-feature-ceiling";
  const PATH = "/api/maintainer-global-defaults";
  const APPS = Object.freeze([
    { id:"fifi", label:"Fifi" },
    { id:"fafa", label:"Fafa" },
    { id:"ami", label:"Dokter Ami" }
  ]);
  const MAX_FALLBACKS = 5;
  const featureIds = Object.freeze({
    fifi:"systemMaintainerDefaultFeatureFifi",
    fafa:"systemMaintainerDefaultFeatureFafa",
    dokter_ami:"systemMaintainerDefaultFeatureAmi",
    clinic:"systemMaintainerDefaultFeatureClinic",
    music:"systemMaintainerDefaultFeatureMusic"
  });
  const $ = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  let currentAccountPolicy = null;
  let currentProviderPolicy = null;
  let currentRegistry = null;
  const stateLabel=(value)=>({active:"Aktif",paused:"Dijeda",maintenance:"Pemeliharaan",restricted:"Dibatasi"}[String(value||"")]||String(value||"—"));
  function hardStopFeatures(policy){const labels={fifi:"Fifi",fafa:"Fafa",dokter_ami:"Dokter Ami",clinic:"Klinik",music:"Musik"};return Object.entries(policy?.features||{}).filter(([,state])=>String(state)!=="active").map(([key,state])=>`${labels[key]||key}=${stateLabel(state)}`);}

  function badge(text, kind="neutral") {
    const node = $("systemMaintainerDefaultsBadge");
    if (!node) return;
    node.textContent = text;
    node.classList.remove("neutral","success","warning","danger");
    node.classList.add(kind);
  }
  function output(value) {
    const node = $("systemMaintainerDefaultsOutput");
    if (node) node.value = String(value || "").slice(0,22000);
  }
  function escapeHtml(value) {
    return String(value ?? "").replace(/[&<>"']/g, (char) => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]));
  }
  function providerById(id) {
    return currentRegistry?.providers?.find?.((provider) => provider.id === id) || null;
  }
  function providerLabel(id) {
    return providerById(id)?.label || id || "—";
  }
  function providerPolicyEligible(provider, appId) {
    if (!provider) return false;
    if ((appId === "ami" || appId === "fafa") && provider.id === "local_deterministic") return false;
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
  function selectOptions(selected, appId, allowBlank=false) {
    const providers = Array.isArray(currentRegistry?.providers) ? currentRegistry.providers : [];
    const options = providers
      .filter((provider) => !((appId === "ami" || appId === "fafa") && provider.id === "local_deterministic"))
      .map((provider) => {
        const disabled = !providerPolicyEligible(provider, appId);
        return `<option value="${escapeHtml(provider.id)}"${provider.id === selected ? " selected" : ""}${disabled ? " disabled" : ""}>${escapeHtml(provider.label)} · ${escapeHtml(statusText(provider))}</option>`;
      }).join("");
    return `${allowBlank ? '<option value="">— Tidak ada —</option>' : ""}${options}`;
  }
  function providerAppPolicy(appId) {
    return currentProviderPolicy?.apps?.[appId] || { default_provider:"gemini", fallback_order:[], allowed_providers:["gemini"] };
  }
  function renderProviderEditor() {
    const root = $("systemMaintainerDefaultProviderPolicyEditor");
    if (!root || !currentProviderPolicy || !currentRegistry) return;
    root.innerHTML = APPS.map(({id,label}) => {
      const policy = providerAppPolicy(id);
      const fallbacks = Array.isArray(policy.fallback_order) ? policy.fallback_order : [];
      const allowed = new Set(Array.isArray(policy.allowed_providers) ? policy.allowed_providers : []);
      const providers = currentRegistry.providers.filter((provider) => !((id === "ami" || id === "fafa") && provider.id === "local_deterministic"));
      const fallbackControls = Array.from({length:MAX_FALLBACKS}, (_,index) => `<label>Fallback #${index+1}<select data-global-provider-fallback="${id}" data-global-provider-fallback-index="${index}">${selectOptions(fallbacks[index] || "", id, true)}</select></label>`).join("");
      const allowControls = providers.map((provider) => {
        const eligible = providerPolicyEligible(provider,id);
        const checked = allowed.has(provider.id);
        return `<label class="system-maintainer-provider-toggle"><input type="checkbox" data-global-provider-allow="${id}" value="${escapeHtml(provider.id)}"${checked ? " checked" : ""}${eligible ? "" : " disabled"}/> <span><strong>${escapeHtml(provider.label)}</strong><small>${escapeHtml(statusText(provider))}</small></span></label>`;
      }).join("");
      return `<section class="system-maintainer-provider-card" data-global-provider-app="${id}">
        <div class="panel-heading"><div><h4>${escapeHtml(label)}</h4><p>Default global untuk user tanpa override provider per-user.</p></div></div>
        <div class="settings-form-grid">
          <label>Default Provider<select data-global-provider-default="${id}">${selectOptions(policy.default_provider,id,false)}</select></label>
          ${fallbackControls}
        </div>
        <div class="system-maintainer-provider-allow-grid">${allowControls}</div>
      </section>`;
    }).join("");

    root.querySelectorAll("select[data-global-provider-default]").forEach((select) => {
      select.addEventListener("change", () => {
        const appId = select.dataset.globalProviderDefault;
        const checkbox = root.querySelector(`input[data-global-provider-allow="${appId}"][value="${CSS.escape(select.value)}"]`);
        if (checkbox) checkbox.checked = true;
      });
    });
    root.querySelectorAll("select[data-global-provider-fallback]").forEach((select) => {
      select.addEventListener("change", () => {
        if (!select.value) return;
        const appId = select.dataset.globalProviderFallback;
        const checkbox = root.querySelector(`input[data-global-provider-allow="${appId}"][value="${CSS.escape(select.value)}"]`);
        if (checkbox) checkbox.checked = true;
      });
    });
  }
  function fillAccountPolicy(policy) {
    if (!policy) return;
    for (const [key,id] of Object.entries(featureIds)) {
      const node = $(id);
      if (node && policy.features?.[key]) node.value = policy.features[key];
    }
    const citation = $("systemMaintainerDefaultClinicCitationMode");
    if (citation && policy.clinic_citation_mode) citation.value = policy.clinic_citation_mode;
  }
  function accountPolicyFromForm() {
    const features = {};
    for (const [key,id] of Object.entries(featureIds)) features[key] = String($(id)?.value || "active");
    return { version:"acms.account-feature-policy.v1", features, clinic_citation_mode:String($("systemMaintainerDefaultClinicCitationMode")?.value || "generic") };
  }
  function providerPolicyFromEditor() {
    const root = $("systemMaintainerDefaultProviderPolicyEditor");
    const apps = {};
    for (const {id} of APPS) {
      const defaultProvider = String(root?.querySelector(`select[data-global-provider-default="${id}"]`)?.value || "gemini");
      const allowed = [...(root?.querySelectorAll(`input[data-global-provider-allow="${id}"]:checked`) || [])].map((node) => node.value);
      if (!allowed.includes(defaultProvider)) allowed.unshift(defaultProvider);
      const fallbackOrder = [...(root?.querySelectorAll(`select[data-global-provider-fallback="${id}"]`) || [])]
        .map((node) => String(node.value || ""))
        .filter((value,index,array) => value && value !== defaultProvider && array.indexOf(value) === index && allowed.includes(value));
      apps[id] = { default_provider:defaultProvider, fallback_order:fallbackOrder, allowed_providers:allowed };
    }
    return { version:"hcms.ai-provider-account-policy.v1", apps };
  }
  function formatAccount(policy) {
    const f = policy?.features || {};
    return [
      `Fifi: ${f.fifi || "active"}`,
      `Fafa: ${f.fafa || "active"}`,
      `Dokter Ami: ${f.dokter_ami || "active"}`,
      `Klinik: ${f.clinic || "active"}`,
      `Musik: ${f.music || "active"}`,
      `Sitasi Dokter Ami: ${policy?.clinic_citation_mode || "generic"}`,
      `Diperbarui: ${policy?.updated_at || "belum pernah / default bawaan"}`
    ].join("\n");
  }
  function formatProvider(policy) {
    const lines = [];
    for (const app of APPS) {
      const value = policy?.apps?.[app.id] || {};
      lines.push(`${app.label}: ${providerLabel(value.default_provider)} → ${(value.fallback_order || []).map(providerLabel).join(" → ") || "tanpa fallback"}`);
      lines.push(`  Diizinkan: ${(value.allowed_providers || []).map(providerLabel).join(", ") || "—"}`);
    }
    lines.push(`Diperbarui: ${policy?.updated_at || "belum pernah / default bawaan"}`);
    return lines.join("\n");
  }
  function fillFromResponse(data) {
    currentAccountPolicy = data.account_policy;
    currentProviderPolicy = data.provider_policy;
    currentRegistry = data.registry;
    fillAccountPolicy(currentAccountPolicy);
    renderProviderEditor();
  }
  async function load() {
    badge("Memuat…");
    try {
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"GET"});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Pengaturan Default gagal dimuat."),{status:response.status});
      fillFromResponse(data);
      const stops=hardStopFeatures(data.account_policy);
      output(`PENGATURAN DEFAULT\nFitur global nonaktif adalah HARD-PAUSE lintas akun. Override user hanya berlaku saat status global fitur tersebut Aktif.\n\nFITUR & SITASI\n${formatAccount(data.account_policy)}\n\nHARD-PAUSE GLOBAL\n${stops.length?stops.join("\\n"):"Tidak ada — semua fitur global Aktif"}\n\nPROVIDER AI\n${formatProvider(data.provider_policy)}`);
      badge("Dimuat","success");
      return data;
    } catch (error) {
      output(`Pengaturan Default belum dapat dimuat: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Terkunci" : "Gagal","warning");
      return null;
    }
  }
  async function preview() {
    badge("Menyusun pratinjau…");
    try {
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"preview",account_policy:accountPolicyFromForm(),provider_policy:providerPolicyFromEditor()}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Pratinjau Pengaturan Default gagal."),{status:response.status});
      currentRegistry = data.registry || currentRegistry;
      const stops=hardStopFeatures(data.preview?.next?.account_policy);
      output(`PRATINJAU — belum diterapkan\n\nSEBELUM — FITUR & SITASI\n${formatAccount(data.preview?.current?.account_policy)}\n\nSEBELUM — PROVIDER\n${formatProvider(data.preview?.current?.provider_policy)}\n\nSESUDAH — FITUR & SITASI\n${formatAccount(data.preview?.next?.account_policy)}\n\nHARD-PAUSE GLOBAL SETELAH APPLY\n${stops.length?stops.join("\\n"):"Tidak ada"}\n\nSESUDAH — PROVIDER\n${formatProvider(data.preview?.next?.provider_policy)}\n\nOverride per-user tetap tersimpan, tetapi tidak dapat mengaktifkan fitur yang globalnya Dijeda/Pemeliharaan/Dibatasi. Gunakan tombol Terapkan selama System Maintainer masih terbuka.`);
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
      const response = await bridge()?.requestAIMaintainer?.(PATH,{method:"POST",body:{mode:"apply",account_policy:accountPolicyFromForm(),provider_policy:providerPolicyFromEditor()}});
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Pengaturan Default gagal diterapkan."),{status:response.status});
      fillFromResponse(data);
      const stops=hardStopFeatures(data.account_policy);
      output(`PENGATURAN DEFAULT DITERAPKAN\n\nFITUR & SITASI\n${formatAccount(data.account_policy)}\n\nHARD-PAUSE GLOBAL\n${stops.length?stops.join("\\n"):"Tidak ada — semua fitur global Aktif"}\n\nPROVIDER AI\n${formatProvider(data.provider_policy)}\n\nAudit log: ${data.audit_logged ? "TERCATAT" : "TIDAK TERKONFIRMASI"}\n${stops.length?"GLOBAL HARD-PAUSE AKTIF — override user tidak dapat melewati fitur di atas.":"Global semua Aktif — override user berlaku normal."}`);
      badge("Diterapkan","success");
      await window.ACMSAccountFeaturePolicy?.refresh?.();
      return data;
    } catch (error) {
      output(`Pengaturan Default TIDAK diterapkan: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Ditolak" : "Gagal","warning");
      return null;
    }
  }
  function bind() {
    $("loadSystemMaintainerDefaultsButton")?.addEventListener("click",() => void load());
    $("previewSystemMaintainerDefaultsButton")?.addEventListener("click",() => void preview());
    $("applySystemMaintainerDefaultsButton")?.addEventListener("click",() => void apply());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",bind,{once:true}); else bind();
  window.ACMSSystemMaintainerDefaults = Object.freeze({version:VERSION,load,preview,apply,getState:() => Object.freeze({account_policy:currentAccountPolicy,provider_policy:currentProviderPolicy,registry:currentRegistry})});
})();
