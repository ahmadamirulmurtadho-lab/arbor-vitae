(() => {
  "use strict";

  const VERSION = "am3-tab-memory-unlock-visible-entry-002";
  const STATUS_PATH = "/api/maintainer-status";
  const AUDIT_PATH = "/api/maintainer-audit";
  const AUTHORIZE_PATH = "/api/maintainer-action-authorize";
  const CONSUME_PATH = "/api/maintainer-action-consume";
  const MAX_CAPABILITIES = 120;
  const CONTROLLED_MUTATIONS = new Set([
    "transaction.update","treasury.update","treasury.set_active",
    "category.update","category.set_active","recurring.update",
    "calendar.update","focus.note.update","undo.last"
  ]);

  const $ = (id) => document.getElementById(id);
  const registry = () => window.ACMSCompanionCapabilityRegistry;
  const personas = () => window.ACMSCompanionPersonas;
  const bridge = () => window.ACMS_APP_BRIDGE;
  const actions = () => window.ACMSCompanionActions;
  const provider = () => window.ACMSCompanionGeminiProvider;

  function safeArray(value){ return Array.isArray(value) ? value : []; }
  function text(value,max=240){ return String(value ?? "").trim().slice(0,max); }
  function isoDate(value){ return /^\d{4}-\d{2}-\d{2}$/.test(String(value||"")) ? String(value) : ""; }
  function globalPathAvailable(path){
    const raw=text(path,180).split("+")[0].trim();
    if(!raw)return false;
    const parts=raw.split(".").map(x=>x.trim()).filter(Boolean);
    let cursor=window;
    for(const part of parts){if(cursor==null||!(part in cursor))return false;cursor=cursor[part];}
    return typeof cursor==="function" || (cursor!==null&&cursor!==undefined);
  }
  function mutationRouteReady(cap){
    const tool=text(cap?.tool,120);
    const tools=safeArray(actions()?.getAvailableTools?.());
    if(!tool||!tools.includes(tool))return{ready:false,detail:"tool tidak terdaftar pada action engine"};
    if(tool==="undo.last")return{ready:Boolean(window.ACMSCompanionUndoJournal)&&typeof actions()?.executeTool==="function",detail:"Undo Journal + typed restore router"};
    if(!globalPathAvailable(cap?.canonicalOwner))return{ready:false,detail:`canonical owner belum tersedia (${text(cap?.canonicalOwner||"unknown",120)})`};
    return{ready:true,detail:`route aktif • owner ${text(cap?.canonicalOwner,120)}`};
  }
  function badge(){
    const node=$("aiMaintainerStatusBadge"); if(!node)return;
    const active=Boolean(bridge()?.isSystemMaintainerUnlocked?.()&&!$("systemMaintainerContent")?.hidden);
    node.textContent=active?"Aktif":"Nonaktif";
    node.classList.remove("neutral","success","warning","danger","good");
    node.classList.add(active?"success":"neutral");
  }

  function capabilityRecords(){
    return safeArray(registry()?.all?.()).slice(0,MAX_CAPABILITIES).map((cap)=>Object.freeze({
      id:text(cap?.id,120), domain:text(cap?.domain,40), operation:text(cap?.operation,30),
      tool:cap?.tool ? text(cap.tool,120) : null,
      providerAlias:cap?.providerAlias ? text(cap.providerAlias,120) : null,
      riskLevel:text(cap?.riskLevel,4), confirmationPolicy:text(cap?.confirmationPolicy,40),
      demoPolicy:text(cap?.demoPolicy,40), status:text(cap?.status,40), canonicalOwner:text(cap?.canonicalOwner,180)
    }));
  }

  function countBy(items,key){
    return items.reduce((acc,item)=>{const v=text(item?.[key]||"UNKNOWN",60);acc[v]=(acc[v]||0)+1;return acc;},{});
  }

  function personaProfile(id){
    const p=personas()?.get?.(id)||{};
    if(id==="fifi"){
      const local=window.ACMSCompanionFifiGenericEngine?.getState?.()||{};
      return Object.freeze({
        id:"fifi", name:"Fifi", canonical_sources:safeArray(p.canonicalSources).map(x=>text(x,80)),
        reasoning_path:Object.freeze(["protected_identity","action_gate","hybrid_confidence_assessment","local_authoritative_or_provider_preferred","acms_generic_local_fallback"]),
        provider_first:false, hybrid_confidence_arbitration:true, routing_owner:"ACMSCompanionFifiGenericEngine.assessArbitration", local_fallback:true, provider_optional:Boolean(local.provider_optional ?? true),
        persona_core:Boolean(local.persona_core ?? true), memory_layer:text(local.memory_layer||"fifi_personal_plus_canonical",80),
        known_boundary:"Fifi local fallback survives remote provider failure; runtime reachability still requires probes."
      });
    }
    return Object.freeze({
      id:"fafa", name:"Fafa", canonical_sources:safeArray(p.canonicalSources).map(x=>text(x,80)),
      reasoning_path:Object.freeze(["protected_identity","action_gate","remote_provider_first_when_consented_and_ready"]),
      provider_first:true, local_fallback:false, provider_optional:false,
      persona_core:false, memory_layer:"fafa_isolated_canonical_context_via_retriever",
      known_boundary:text(p.memoryBoundary||"Fafa must remain isolated from Fifi memory.",240)
    });
  }

  async function providerSnapshot(){
    try{
      const s=await provider()?.checkStatus?.();
      return Object.freeze({
        state:text(s?.state||"tidak diketahui",40), configured:Boolean(s?.configured),
        auth_configured:Boolean(s?.auth_configured), service_mode:text(s?.service_mode||"tidak diketahui",40)
      });
    }catch{return Object.freeze({state:"unavailable",configured:false,auth_configured:false,service_mode:"tidak diketahui"});}
  }

  async function buildSnapshot(){
    const capabilities=capabilityRecords();
    const integrity=registry()?.integrity?.()||{ok:false,errors:["registry_unavailable"]};
    const providerState=await providerSnapshot();
    return Object.freeze({
      schema_version:"acms.maintainer.companion-map.v2",
      generated_at:new Date().toISOString(), release_hint:"ACMS M4A Companion R12 + System Maintainer AM2",
      registry:Object.freeze({
        version:text(registry()?.version||"tidak diketahui",80),
        integrity:{ok:Boolean(integrity.ok),errors:safeArray(integrity.errors).map(x=>text(x,180)),capability_count:Number(integrity.capability_count||capabilities.length),tool_count:Number(integrity.tool_count||0)},
        totals:Object.freeze({all:capabilities.length,by_status:countBy(capabilities,"status"),by_domain:countBy(capabilities,"domain"),by_operation:countBy(capabilities,"operation"),by_risk:countBy(capabilities,"riskLevel")}),
        capabilities:Object.freeze(capabilities)
      }),
      personas:Object.freeze({fifi:personaProfile("fifi"),fafa:personaProfile("fafa")}),
      provider:Object.freeze(providerState),
      evidence_policy:Object.freeze({
        declared_registry_is_not_runtime_proof:true,
        maintainer_must_not_upgrade_unverified_to_verified:true,
        active_probe_required_for_runtime_verified:true,
        controlled_mutation_requires_tab_unlock:true,
        risk_d_execution_forbidden_in_maintainer_v2:true
      })
    });
  }

  function summaryText(snapshot,serverCheck=null){
    const t=snapshot.registry.totals, fifi=snapshot.personas.fifi, fafa=snapshot.personas.fafa;
    const lines=[
      `Registry ${snapshot.registry.version}: ${t.all} kapabilitas terdaftar; ${t.by_status.active||0} aktif; ${t.by_status.ui_handoff||0} UI handoff; ${t.by_status.registered_high_risk||0} high-risk handoff.`,
      `Integritas: ${snapshot.registry.integrity.ok?"PASS":"FAIL"}${snapshot.registry.integrity.errors.length?` (${snapshot.registry.integrity.errors.join(", ")})`:""}.`,
      `Fifi: layanan utama + jalur cadangan lokal=${fifi.local_fallback?"YA":"TIDAK"}; layanan opsional=${fifi.provider_optional?"YA":"TIDAK"}.`,
      `Fafa: layanan utama; jalur cadangan lokal=${fafa.local_fallback?"YA":"TIDAK"}; layanan opsional=${fafa.provider_optional?"YA":"TIDAK"}.`,
      `Status layanan runtime: ${snapshot.provider.state||"tidak diketahui"}.`
    ];
    if(serverCheck)lines.push(`Contract drift: browser→server missing ${safeArray(serverCheck.browser_alias_missing_on_server).length}; server→browser unregistered ${safeArray(serverCheck.server_tool_unregistered_in_browser).length}.`);
    return lines.join("\n");
  }

  function setAuthorizedView(authorized,unlocked=false){
    const restricted=$("systemMaintainerRestricted"),unlockPanel=$("systemMaintainerUnlockPanel"),content=$("systemMaintainerContent");
    if(restricted)restricted.hidden=Boolean(authorized);
    if(unlockPanel)unlockPanel.hidden=!authorized||Boolean(unlocked);
    if(content)content.hidden=!authorized||!unlocked;
    for(const id of ["runAIMaintainerAuditButton","runSystemMaintainerFunctionCheckButton","executeSystemMaintainerActionButton"]){
      const b=$(id); if(!b)continue; if(authorized&&unlocked)b.removeAttribute("disabled");else b.setAttribute("disabled","");
    }
  }


  function applyAdministratorRoleView(actor){
    const delegated=Boolean(actor?.is_delegated&&!actor?.is_founder);
    const founderOnlyCards=["systemMaintainerCardAudit","systemMaintainerCardDefaults","systemMaintainerCardProvider"];
    for(const id of founderOnlyCards){const card=$(id),link=document.querySelector(`[data-system-maintainer-card-target="${id}"]`);if(card&&delegated)card.hidden=true;if(link)link.hidden=delegated;}
    document.documentElement.dataset.acmsAdministratorRole=String(actor?.role||"USER");
    window.dispatchEvent(new CustomEvent("acms:administrator-role",{detail:actor||null}));
  }
  function populateControlledTools(){
    const select=$("systemMaintainerToolSelect"); if(!select)return;
    const current=select.value;
    const caps=capabilityRecords().filter(c=>c.status==="active"&&c.riskLevel==="C"&&c.tool&&CONTROLLED_MUTATIONS.has(c.tool));
    select.innerHTML='<option value="">Pilih kapabilitas…</option>'+caps.map(c=>`<option value="${c.tool}">${c.id} — ${c.operation}</option>`).join("");
    if(caps.some(c=>c.tool===current))select.value=current;
  }

  async function refreshStatus(){
    const panel=$("aiMaintainerPanel"); if(!panel)return;
    setAuthorizedView(false,false);
    if(!bridge()?.getCurrentUser?.()?.id){badge("neutral","Terkunci");return;}
    setAuthorizedView(true,false);badge("neutral","Administrator • masukkan sandi");
    try{
      const response=await bridge()?.requestAIMaintainer?.(STATUS_PATH,{method:"GET"});
      const data=await response.json().catch(()=>null);
      if(response.ok&&data?.ok&&data?.authorized){
        applyAdministratorRoleView(data.administrator);
        const unlocked=Boolean(data.unlocked&&bridge()?.isSystemMaintainerUnlocked?.());
        setAuthorizedView(true,unlocked);if(unlocked&&data.administrator?.is_founder)populateControlledTools();
        const roleLabel=data.administrator?.is_founder?"Administrator Utama":"Administrator";
        badge(unlocked?"success":"neutral",unlocked?`${roleLabel} • terbuka`:`${roleLabel} • perlu sandi`);return;
      }
      setAuthorizedView(false,false);badge("warning","Terkunci");
    }catch{setAuthorizedView(true,false);badge("warning","Masukkan sandi");}
  }

  async function unlockMaintainer(event){
    event?.preventDefault?.();const button=$("systemMaintainerUnlockButton"),password=$("systemMaintainerUnlockPassword"),status=$("systemMaintainerUnlockStatus");
    if(button){button.disabled=true;button.textContent="Memverifikasi…";}
    try{
      const secret=String(password?.value||"");if(!secret)throw new Error("Sandi Administrator wajib diisi.");
      await bridge()?.unlockSystemMaintainer?.(secret);if(password)password.value="";
      if(status)status.textContent="System Maintainer terbuka untuk tab ini sampai logout, refresh, atau halaman ditutup.";
      await refreshStatus();
    }catch(error){if(password)password.value="";if(status)status.textContent=text(error?.message||"Sandi Administrator tidak dapat diverifikasi.",300);badge("warning","Verifikasi gagal");}
    finally{if(button){button.disabled=false;button.textContent="Buka System Maintainer";}}
  }

  async function runAudit(){
    const button=$("runAIMaintainerAuditButton"),output=$("aiMaintainerAuditOutput"),raw=$("aiMaintainerDeterministicOutput");
    if(button)button.disabled=true; badge("neutral","Memetakan…");
    try{
      const snapshot=await buildSnapshot(); if(raw)raw.value=summaryText(snapshot);
      const response=await bridge()?.requestAIMaintainer?.(AUDIT_PATH,{method:"POST",body:{snapshot}});
      const data=await response.json().catch(()=>null);
      if(!response.ok||!data?.ok)throw Object.assign(new Error(data?.error?.message||"Audit System Maintainer gagal."),{status:response.status});
      if(raw)raw.value=summaryText(snapshot,data.contract_check);
      if(output)output.value=text(data.audit_text||"Audit selesai tanpa teks keluaran.",12000);
      badge("success","Audit selesai");
    }catch(error){
      if(output)output.value=`System Maintainer belum dapat menyelesaikan audit: ${text(error?.message||error,500)}`;
      if(error?.status===403)setAuthorizedView(false); badge("warning",error?.status===403?"Terkunci":"Audit gagal");
    }finally{if(button)button.disabled=false;}
  }

  async function buildProbeSpecs(){
    const snap=bridge()?.getSnapshot?.()||{};
    const today=isoDate(bridge()?.getNetworkDateISO?.())||new Date().toISOString().slice(0,10);
    const firstAccount=safeArray(snap.accounts).find(a=>a?.id)||null;
    let firstEvent=null;
    try{firstEvent=(await window.ACMSFocusCalendar?.getUpcoming?.({from:today,limit:1}))?.[0]||null;}catch{}
    const specs=[
      ["system.get_runtime_status",{}],["finance.get_active_period",{}],["finance.list_accounts",{}],
      ["finance.get_account_balance",firstAccount?{account_id:firstAccount.id}:null],["finance.get_summary",{}],
      ["finance.search_transactions",{limit:3}],["finance.get_transaction_type_summary",{transaction_type:"expense"}],
      ["finance.get_largest_expenses",{limit:3}],["finance.get_cashflow_summary",{include_series:false}],
      ["finance.get_equity_summary",{include_series:false}],["finance.query",{text:"Berapa total pengeluaran saya pada periode aktif?"}],
      ["page.get_context",{}],["chart.get_current_context",{chart:"cashflow"}],["chart.analyze_current",{chart:"cashflow"}],
      ["chart.get_model",{chart:"cashflow"}],["chart.analyze",{chart:"cashflow"}],
      ["calendar.get_events_for_date",{date:today}],["calendar.get_events_in_range",{start:today,end:today}],
      ["calendar.get_upcoming",{from:today,limit:3}],["calendar.get_event_by_id",firstEvent?.id?{id:firstEvent.id}:null],
      ["reminder.get_state",{}],["reminder.get_pending",{limit:3}],["reminder.get_created",{limit:3}],
      ["reminder.get_for_date",{date:today}],["reminder.get_in_range",{start:today,end:today}],
      ["pomodoro.get_state",{}],["pomodoro.get_settings",{}],["category.list",{}],["recurring.list",{}],["focus.note.list",{}]
    ];
    return specs.map(([tool,args])=>({tool,args,cap:registry()?.getByTool?.(tool)||null}));
  }

  async function runPersonaReachability(personaId){
    const p=provider();
    if(typeof p?.sendTurn!=="function")return {status:"SKIP",detail:"layanan_tidak_tersedia"};
    try{
      const response=await p.sendTurn({persona_id:personaId,message:"Tampilkan daftar Treasury saya.",history:[],intent_hint:"finance",memory_context:null});
      const calls=safeArray(response?.function_calls).map(c=>c.tool);
      return calls.length?{status:"PASS",detail:`pemanggilan_fungsi=${calls.join(",")}`}:{status:"PARTIAL",detail:"layanan merespons tanpa pemanggilan fungsi"};
    }catch(error){return {status:"SKIP",detail:text(error?.code||error?.message||error,180)};}
  }

  async function runFunctionCheck(){
    const button=$("runSystemMaintainerFunctionCheckButton"),output=$("systemMaintainerProbeOutput");
    if(button)button.disabled=true; badge("neutral","Memeriksa fungsi…");
    const rows=[]; let pass=0,ready=0,fail=0,skip=0,gate=0;
    try{
      if(typeof actions()?.executeTool!=="function")throw new Error("Action engine Companion tidak tersedia.");
      const specs=await buildProbeSpecs();
      for(const spec of specs){
        if(!spec.cap||spec.cap.status!=="active"){rows.push(`SKIP  ${spec.tool} — kapabilitas tidak aktif`);skip++;continue;}
        if(spec.args===null){rows.push(`SKIP  ${spec.tool} — fixture runtime tidak tersedia`);skip++;continue;}
        try{
          const result=await actions().executeTool({call_id:`sm-probe-${Date.now()}-${rows.length}`,tool:spec.tool,args:spec.args,persona_id:"fifi"});
          if(result?.ok){rows.push(`PASS  ${spec.tool}`);pass++;}
          else {rows.push(`FAIL  ${spec.tool} — ${text(result?.error?.code||result?.error?.message||"tidak diketahui",160)}`);fail++;}
        }catch(error){rows.push(`FAIL  ${spec.tool} — ${text(error?.code||error?.message||error,160)}`);fail++;}
      }
      const mutationCaps=capabilityRecords().filter(c=>c.status==="active"&&c.tool&&registry()?.isMutation?.(registry()?.getByTool?.(c.tool)));
      for(const cap of mutationCaps){
        const policy=text(cap.confirmationPolicy,40);
        if(policy==="execute_if_complete"||policy==="explicit_command"){
          const route=mutationRouteReady(cap);
          if(route.ready){rows.push(`READY ${cap.tool} — ${route.detail}; write tidak dijalankan oleh pemeriksaan`);ready++;}
          else {rows.push(`FAIL  ${cap.tool} — ${route.detail}`);fail++;}
          continue;
        }
        try{
          const prepared=await actions().executeTool({call_id:`sm-gate-${Date.now()}-${rows.length}`,tool:cap.tool,args:{},persona_id:"fifi"});
          const code=prepared?.error?.code||"";
          actions()?.clearPendingAction?.("fifi");
          if(code==="CONFIRMATION_REQUIRED"||code==="STRONG_CONFIRMATION_REQUIRED"){rows.push(`GATE  ${cap.tool} — ${code}; write tidak dijalankan`);gate++;}
          else {rows.push(`FAIL  ${cap.tool} — confirmation policy ${policy||"unknown"} tidak terverifikasi`);fail++;}
        }catch(error){actions()?.clearPendingAction?.("fifi");rows.push(`FAIL  ${cap.tool} — ${text(error?.code||error?.message||error,160)}`);fail++;}
      }
      for(const personaId of ["fifi","fafa"]){
        const reach=await runPersonaReachability(personaId);
        rows.push(`${reach.status.padEnd(5)} persona.${personaId}.jalur_layanan — ${reach.detail}`);
        if(reach.status==="PASS")pass++; else if(reach.status==="SKIP")skip++; else fail++;
      }
      const header=`Pemeriksaan fungsi aktif — PASS ${pass} | READY ${ready} | GATE ${gate} | FAIL/PARTIAL ${fail} | SKIP ${skip}\nPASS = eksekusi baca/runtime berhasil. READY = tool mutation aktif dan canonical owner tersedia, tetapi write sengaja tidak dijalankan oleh pemeriksaan. GATE = confirmation/strong-confirmation terjangkau. Tidak ada status ini yang menghapus security gate saat aksi nyata.`;
      if(output)output.value=`${header}\n\n${rows.join("\n")}`;
      badge(fail?"warning":"success",fail?"Pemeriksaan selesai • ada gap":"Pemeriksaan fungsi PASS");
    }catch(error){if(output)output.value=`Pemeriksaan fungsi gagal: ${text(error?.message||error,500)}`;badge("warning","Pemeriksaan gagal");}
    finally{if(button)button.disabled=false;}
  }

  function parseActionArgs(){
    const raw=$("systemMaintainerActionArgs")?.value?.trim()||"{}";
    let args;try{args=raw?JSON.parse(raw):{};}catch{throw new Error("Argumen harus berupa JSON valid.");}
    if(!args||typeof args!=="object"||Array.isArray(args))throw new Error("Argumen harus berupa object JSON.");
    return args;
  }

  async function executeControlledAction(){
    const button=$("executeSystemMaintainerActionButton"),output=$("systemMaintainerActionOutput");
    if(button)button.disabled=true; badge("neutral","Memverifikasi tindakan…");
    try{
      const tool=$("systemMaintainerToolSelect")?.value||"";
      if(!CONTROLLED_MUTATIONS.has(tool))throw new Error("Kapabilitas tidak termasuk dalam Pemeliharaan terkontrol AM2.");
      const cap=registry()?.getByTool?.(tool); if(!cap||cap.riskLevel!=="C")throw new Error("Hanya kapabilitas Risk-C yang dapat dipulihkan yang diizinkan.");
      const args=parseActionArgs();
      const authResp=await bridge()?.requestAIMaintainer?.(AUTHORIZE_PATH,{method:"POST",body:{action:{tool,args}}});
      const authData=await authResp.json().catch(()=>null);
      if(!authResp.ok||!authData?.ok||!authData?.permit_id)throw Object.assign(new Error(authData?.error?.message||"Izin tindakan tidak diterbitkan."),{status:authResp.status});
      const consumeResp=await bridge()?.requestAIMaintainer?.(CONSUME_PATH,{method:"POST",body:{permit_id:authData.permit_id,action:{tool,args}}});
      const consumeData=await consumeResp.json().catch(()=>null);
      if(!consumeResp.ok||!consumeData?.ok||!consumeData?.authorized)throw Object.assign(new Error(consumeData?.error?.message||"Izin tindakan tidak valid."),{status:consumeResp.status});
      const prepared=await actions()?.executeTool?.({call_id:`sm-action-${Date.now()}`,tool,args,persona_id:"fifi"});
      let finalResult=prepared;
      if(prepared?.error?.code==="CONFIRMATION_REQUIRED")finalResult=await actions()?.continuePendingAction?.("fifi","iya");
      if(prepared?.error?.code==="STRONG_CONFIRMATION_REQUIRED")throw new Error("Risk-D/strong-confirm tidak diizinkan pada Pemeliharaan terkontrol AM2.");
      if(output)output.value=JSON.stringify({authorized:true,tool,args,result:finalResult},null,2).slice(0,12000);
      badge("success","Tindakan selesai");
    }catch(error){if(output)output.value=`Tindakan tidak dijalankan: ${text(error?.message||error,800)}`;if(error?.status===403)void refreshStatus();badge("warning",error?.status===403?"Tindakan ditolak":"Tindakan gagal");}
    finally{if(button)button.disabled=false;}
  }

  function exportSnapshot(){
    void buildSnapshot().then((snapshot)=>{
      const blob=new Blob([JSON.stringify(snapshot,null,2)],{type:"application/json"});
      const url=URL.createObjectURL(blob),a=document.createElement("a");
      a.href=url;a.download=`ACMS_COMPANION_CAPABILITY_MAP_${new Date().toISOString().slice(0,10)}.json`;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
    });
  }

  function bind(){
    $("systemMaintainerUnlockPanel")?.addEventListener("submit",event=>void unlockMaintainer(event));
    $("runAIMaintainerAuditButton")?.addEventListener("click",()=>void runAudit());
    $("runSystemMaintainerFunctionCheckButton")?.addEventListener("click",()=>void runFunctionCheck());
    $("executeSystemMaintainerActionButton")?.addEventListener("click",()=>void executeControlledAction());
    $("exportAIMaintainerSnapshotButton")?.addEventListener("click",exportSnapshot);
    populateControlledTools(); void refreshStatus();
  }

  window.addEventListener("acms:app-render",()=>void refreshStatus());
  window.addEventListener("acms:system-maintainer-unlock-change",()=>void refreshStatus());
  window.addEventListener("DOMContentLoaded",bind,{once:true});
  window.ACMSAIMaintainer=Object.freeze({version:VERSION,buildSnapshot,runAudit,runFunctionCheck,executeControlledAction,refreshStatus,unlockMaintainer});
})();
