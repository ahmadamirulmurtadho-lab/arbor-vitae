(()=>{
  "use strict";
  const VERSION="storage-003a-r1",PATH="/api/maintainer-storage-health";
  const $=id=>document.getElementById(id);
  let busy=false;
  function bytes(value){const n=Number(value);if(!Number.isFinite(n))return "—";const units=["B","KB","MB","GB","TB"];let v=Math.max(0,n),i=0;while(v>=1000&&i<units.length-1){v/=1000;i++;}return `${v>=100||i===0?v.toFixed(0):v>=10?v.toFixed(1):v.toFixed(2)} ${units[i]}`;}
  function pct(value){const n=Number(value);return Number.isFinite(n)?`${n.toFixed(n<10?2:1)}%`:"—";}
  function badge(node,status){if(!node)return;const s=String(status||"UNKNOWN").toUpperCase();node.textContent=s;node.classList.remove("neutral","success","warning","danger");node.classList.add(s==="HEALTHY"?"success":s==="OBSERVE"||s==="WARNING"?"warning":s==="CRITICAL"?"danger":"neutral");}
  function renderMetric(prefix,metric,meta,source){badge($(`${prefix}Badge`),metric?.status);const value=$(`${prefix}Value`);if(value)value.textContent=metric?.used_bytes==null?"Tidak tersedia":`${bytes(metric.used_bytes)} / ${bytes(metric.limit_bytes)}`;const progress=$(`${prefix}Progress`);if(progress)progress.value=Math.min(100,Math.max(0,Number(metric?.percent)||0));const metaNode=$(`${prefix}Meta`);if(metaNode)metaNode.textContent=meta||`Terpakai ${pct(metric?.percent)} · Sisa ${bytes(metric?.remaining_bytes)}`;const sourceNode=$(`${prefix}Source`);if(sourceNode)sourceNode.textContent=source||`Sumber: ${String(metric?.source||"unknown")}`;}
  function render(data){
    badge($("storageHealthOverallBadge"),data?.overall_status);
    const generated=$("storageHealthGeneratedAt");if(generated)generated.textContent=`Diperbarui ${new Date(data.generated_at).toLocaleString("id-ID")} · read-only`;
    const neon=data?.providers?.neon||{};const b=neon.branches||{};
    renderMetric("storageHealthNeon",neon,`Terpakai ${pct(neon.percent)} · Sisa ${bytes(neon.remaining_bytes)} · Branch ${b.used??"—"}/${b.limit??"—"}`,`Sumber: ${neon.source||"unknown"}${neon.live_configured?" · live":" · snapshot audit"}`);
    const r2=data?.providers?.r2||{};
    renderMetric("storageHealthR2",r2,`Terpakai ${pct(r2.percent)} · ${r2.object_count??"—"} objek · Scan ${r2.scan_complete?"lengkap":"terbatas"}`,`Sumber: ${r2.source||"unknown"} · batas = referensi free allowance, bukan hard ceiling`);
    const supa=data?.providers?.supabase||{};
    renderMetric("storageHealthSupabase",supa,`DB ${pct(supa.percent)} · Auth audit ${supa.auth_users??"—"} · Auth ${supa.auth_reachable===true?"online":supa.auth_reachable===false?"tidak terjangkau":"belum dicek"}`,`Sumber usage: ${supa.source||"unknown"} · reachability: ${supa.auth_reachability_source||"unknown"}`);
    const h=data?.customer_headroom||{},head=$("storageHealthHeadroom"),note=$("storageHealthHeadroomNote");if(head)head.textContent=h.safe_to_add_user_equivalents==null?"Belum tersedia":`≈ +${Number(h.safe_to_add_user_equivalents).toLocaleString("id-ID")} user-equivalent`;if(note)note.textContent=h.warning||"Estimasi awal berdasarkan footprint Neon hingga target aman 70%.";
  }
  async function refresh(){if(busy)return;busy=true;const button=$("storageHealthRefreshButton");if(button){button.disabled=true;button.textContent="Memuat…";}badge($("storageHealthOverallBadge"),"UNKNOWN");try{const bridge=window.ACMS_APP_BRIDGE;if(!bridge?.requestAIMaintainer)throw new Error("Bridge aplikasi belum tersedia.");const response=await bridge.requestAIMaintainer(PATH,{method:"GET"});const data=await response.json().catch(()=>null);if(!response.ok||!data?.ok){const message=data?.error?.message||"Telemetry tidak dapat dimuat.";throw new Error(`${message} (HTTP ${response.status})`);}render(data);}catch(error){const node=$("storageHealthGeneratedAt");if(node)node.textContent=`Gagal memuat: ${String(error?.message||error)}`;badge($("storageHealthOverallBadge"),"UNKNOWN");}finally{busy=false;if(button){button.disabled=false;button.textContent="Perbarui Kapasitas";}}}
  document.addEventListener("DOMContentLoaded",()=>{$("storageHealthRefreshButton")?.addEventListener("click",()=>void refresh());window.addEventListener("acms:system-maintainer-card-change",event=>{if(event?.detail?.card_id==="systemMaintainerCardStorageHealth")void refresh();});});
  window.ACMSSystemMaintainerStorageHealth=Object.freeze({version:VERSION,refresh});
})();
