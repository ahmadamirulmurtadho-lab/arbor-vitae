(() => {
  "use strict";

  const VERSION = "obs-ux-001-general-reset";
  const PATH = "/api/maintainer-provider-observability";
  const RESET_PATH = "/api/maintainer-provider-observability-reset";
  const APPS = Object.freeze([
    { id:"fifi", label:"Fifi" },
    { id:"fafa", label:"Fafa" },
    { id:"ami", label:"Dokter Ami" }
  ]);
  const $ = (id) => document.getElementById(id);
  const bridge = () => window.ACMS_APP_BRIDGE;
  let current = null;

  function badge(text, kind="neutral") {
    const node = $("systemMaintainerProviderObservabilityBadge");
    if (!node) return;
    node.textContent = text;
    node.classList.remove("neutral","success","warning","danger");
    node.classList.add(kind);
  }
  function output(value) {
    const node = $("systemMaintainerProviderObservabilityOutput");
    if (node) node.value = String(value || "").slice(0,24000);
  }
  function targetUserId() {
    return String($("systemMaintainerTargetUserId")?.value || "").trim();
  }

  function scope() {
    return String($("systemMaintainerProviderObservabilityScope")?.value || "general").trim().toLowerCase() === "target" ? "target" : "general";
  }
  function scopeLabel() {
    if (scope() === "general") return "General — semua pengguna";
    const target = targetUserId();
    return target ? `Per pengguna — ${target}` : "Per pengguna — Administrator saat ini";
  }
  function registryMap(data) {
    return new Map((Array.isArray(data?.registry?.providers) ? data.registry.providers : []).map((provider) => [provider.id, provider.label || provider.id]));
  }
  function labelProvider(id, labels) {
    return labels.get(id) || id || "—";
  }
  function pct(value) {
    return Number.isFinite(Number(value)) ? `${Number(value).toFixed(1)}%` : "belum ada data";
  }
  function latency(value) {
    return Number.isFinite(Number(value)) ? `${Math.round(Number(value))} ms` : "belum terukur";
  }
  function sampleState(value) {
    const map = {
      NO_DATA:"belum ada data",
      INSUFFICIENT_SAMPLE:"sampel belum cukup (<3 attempt)",
      HEALTHY_SAMPLE:"sampel sehat",
      DEGRADED_SAMPLE:"sampel menurun",
      UNSTABLE_SAMPLE:"sampel tidak stabil"
    };
    return map[value] || String(value || "belum ada data");
  }
  function formatAttempts(attempts, labels) {
    if (!Array.isArray(attempts) || !attempts.length) return "tidak ada attempt provider eksternal";
    return attempts.map((attempt) => {
      const status = attempt?.ok ? "OK" : (attempt?.error_code || "FAIL");
      const ms = Number.isFinite(Number(attempt?.latency_ms)) ? `/${Math.round(Number(attempt.latency_ms))}ms` : "";
      return `${labelProvider(attempt?.provider_id,labels)}=${status}${ms}`;
    }).join(" → ");
  }
  function formatApp(app, value, labels) {
    const totals = value?.totals || {};
    const lines = [
      app.label.toUpperCase(),
      `Periode telemetry: ${value?.started_at || "belum dimulai"} → ${value?.updated_at || "belum ada eksekusi 001E"}`,
      `Eksekusi: ${Number(totals.executions || 0)} | sukses ${Number(totals.successes || 0)} (${pct(totals.success_rate_pct)}) | gagal ${Number(totals.failures || 0)} (${pct(totals.failure_rate_pct)})`,
      `Fallback: ${Number(totals.fallbacks || 0)} (${pct(totals.fallback_rate_pct)}) | local terminal: ${Number(totals.local_terminal || 0)}`,
      `Membutuhkan tool: ${Number(totals.tool_required || 0)} | membutuhkan external search: ${Number(totals.external_search_required || 0)}`
    ];
    const preRouter=value?.pre_router||{};
    const preErrors=preRouter?.error_counts&&typeof preRouter.error_counts==="object"?Object.entries(preRouter.error_counts).filter(([,count])=>Number(count)>0):[];
    lines.push(`Pre-router ditolak: ${Number(preRouter?.rejections||0)}${preErrors.length?` | ${preErrors.map(([code,count])=>`${code}=${count}`).join(", ")}`:""}`);
    const providers = value?.providers && typeof value.providers === "object" ? Object.entries(value.providers) : [];
    if (!providers.length) {
      lines.push("Provider: belum ada sampel runtime.");
    } else {
      lines.push("Provider:");
      for (const [providerId,stats] of providers) {
        lines.push(`- ${labelProvider(providerId,labels)}: attempt ${Number(stats?.attempts||0)}, sukses ${Number(stats?.successes||0)} (${pct(stats?.success_rate_pct)}), avg ${latency(stats?.average_latency_ms)}, terakhir ${latency(stats?.last_latency_ms)}, status ${sampleState(stats?.sample_state)}${stats?.last_error_code ? `, error terakhir ${stats.last_error_code}` : ""}`);
      }
    }
    const errors = value?.error_counts && typeof value.error_counts === "object" ? Object.entries(value.error_counts).filter(([,count]) => Number(count) > 0).sort((a,b) => Number(b[1])-Number(a[1])).slice(0,5) : [];
    if (errors.length) lines.push(`Error teratas: ${errors.map(([code,count]) => `${code}=${count}`).join(", ")}`);
    const recent = Array.isArray(value?.recent_events) ? [...value.recent_events].reverse().slice(0,5) : [];
    if (recent.length) {
      lines.push("5 eksekusi terbaru:");
      for (const event of recent) {
        const finalLabel = event?.local_fallback_required ? "Local deterministic terminal" : labelProvider(event?.final_provider,labels);
        lines.push(`- ${event?.recorded_at || "—"} | ${event?.ok ? "OK" : "FAIL"} | final ${finalLabel}${event?.fallback_used ? " | fallback" : ""} | ${formatAttempts(event?.attempts,labels)}`);
      }
    }
    return lines.join("\n");
  }
  function format(data) {
    const labels = registryMap(data);
    const lines = [
      "AI_PROVIDER_OBSERVABILITY_001E",
      `Cakupan: ${data?.scope === "general" ? "GENERAL — semua pengguna" : "PER USER"}`,
      `Target: ${data?.target_label || "akun target"}`,
      ...(data?.scope === "general" ? [`Pengguna teramati: ${Number(data?.users_observed || 0)} | record telemetry: ${Number(data?.records_observed || 0)}`] : []),
      "Privasi telemetry: isi chat/prompt/jawaban/nominal/transaksi TIDAK disimpan.",
      "Catatan: status sampel hanya mencerminkan traffic runtime HCMS yang tercatat sejak 001E, bukan status uptime global provider. Penolakan pre-router dicatat terpisah dan tidak menurunkan success rate provider."
    ];
    for (const app of APPS) lines.push("", formatApp(app,data?.apps?.[app.id] || {},labels));
    return lines.join("\n");
  }

  async function load() {
    badge("Memuat…");
    try {
      const target = targetUserId();
      const mode = scope();
      const query = new URLSearchParams();
      query.set("scope",mode);
      if(mode === "target" && target)query.set("target_user_id",target);
      const response = await bridge()?.requestAIMaintainer?.(`${PATH}?${query.toString()}`,{method:"GET"});
      const data = await response.json().catch(() => null);
      if (!response?.ok || !data?.ok) throw Object.assign(new Error(data?.error?.message || "Observability provider gagal dimuat."),{status:response?.status});
      current = data;
      output(format(data));
      badge("Dimuat","success");
      return data;
    } catch (error) {
      output(`Observability provider belum dapat dimuat: ${String(error?.message || error)}`);
      badge(error?.status === 403 ? "Terkunci" : "Gagal","warning");
      return null;
    }
  }

  async function resetTelemetry() {
    badge("Memproses…");
    try {
      const label=scopeLabel();
      if(!window.confirm(`Reset telemetry provider untuk ${label}?\n\nChat, Treasury, transaksi, dan policy provider TIDAK dihapus.`)){badge("Dibatalkan","neutral");return false;}
      const body={scope:scope(),target_user_id:scope()==="target"?targetUserId():""};
      const response=await bridge()?.requestAIMaintainer?.(RESET_PATH,{method:"POST",body});
      const data=await response?.json?.().catch(()=>null);
      if(!response?.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Reset telemetry gagal."),{status:response?.status});
      current=null;
      output(`RESET TELEMETRY SELESAI\nCakupan: ${data.scope === "general" ? "GENERAL — semua pengguna" : data.target_label || "Per pengguna"}\nRecord dihapus: ${Number(data.deleted||0)}\nAudit: ${data.audit_logged?"TERCATAT":"TIDAK TERKONFIRMASI"}\n\nData aplikasi pengguna tidak dihapus.`);
      badge("Direset","success");
      return data;
    } catch(error) {
      output(`Reset telemetry TIDAK dilakukan: ${String(error?.message||error)}`);
      badge(error?.status===403?"Ditolak":"Gagal","warning");
      return null;
    }
  }

  function bind() {
    $("loadSystemMaintainerProviderObservabilityButton")?.addEventListener("click",() => void load());
    $("resetSystemMaintainerProviderObservabilityButton")?.addEventListener("click",() => void resetTelemetry());
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded",bind,{once:true}); else bind();
  window.ACMSSystemMaintainerProviderObservability = Object.freeze({version:VERSION,load,resetTelemetry,getState:() => current});
})();
