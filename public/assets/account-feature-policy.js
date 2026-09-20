(() => {
  "use strict";

  const VERSION="account-feature-policy-p1";
  const STATES=new Set(["active","paused","maintenance","restricted"]);
  const DEFAULT=Object.freeze({
    version:"acms.account-feature-policy.v1",
    features:Object.freeze({fifi:"active",fafa:"active",dokter_ami:"active",clinic:"active",music:"active"}),
    clinic_citation_mode:"generic",
    updated_at:null
  });
  let policy={...DEFAULT,features:{...DEFAULT.features}},loaded=false,lastError="";
  const bridge=()=>window.ACMS_APP_BRIDGE;
  const el=(id)=>document.getElementById(id);
  const clean=(value)=>{
    const next={...DEFAULT,features:{...DEFAULT.features}};
    if(value&&typeof value==="object"){
      const features=value.features&&typeof value.features==="object"?value.features:{};
      for(const key of Object.keys(next.features)){
        const candidate=String(features[key]||"").trim();
        if(STATES.has(candidate))next.features[key]=candidate;
      }
      const citation=String(value.clinic_citation_mode||"").trim();
      if(["generic","transparent","hybrid","off"].includes(citation))next.clinic_citation_mode=citation;
      if(typeof value.updated_at==="string")next.updated_at=value.updated_at.slice(0,40);
    }
    return next;
  };
  const state=(feature)=>String(policy?.features?.[feature]||"active");
  const allows=(feature)=>state(feature)==="active";
  const label=(feature)=>({fifi:"Fifi",fafa:"Fafa",dokter_ami:"Dokter Ami",clinic:"Chat Klinik",music:"Musik"}[feature]||feature);
  const stateText=(value)=>({paused:"dijeda",maintenance:"dalam pemeliharaan",restricted:"dibatasi",active:"aktif"}[value]||value);
  function notifyBlocked(feature){
    const message=`${label(feature)} sedang ${stateText(state(feature))} oleh System Maintainer.`;
    try{bridge()?.notify?.(message,"warning",6500);}catch{}
    return message;
  }
  function markButton(id,feature){
    const node=el(id);if(!node)return;
    const ok=allows(feature);
    node.disabled=!ok;
    node.setAttribute("aria-disabled",String(!ok));
    node.dataset.featurePolicyState=state(feature);
    if(!ok)node.title=`${label(feature)} ${stateText(state(feature))}.`;
    else node.removeAttribute("title");
  }
  function applyUi(){
    markButton("openCompanionFifiApp","fifi");
    markButton("openCompanionFafaApp","fafa");
    markButton("openCompanionAmiApp","dokter_ami");
    markButton("amiChatDoctorButton","clinic");
    const musicPanel=el("musicSettingsPanel");
    if(musicPanel){
      musicPanel.dataset.featurePolicyState=state("music");
      for(const node of musicPanel.querySelectorAll("input,select,button")){
        if(node.id==="musicStatusBadge")continue;
        node.disabled=!allows("music");
      }
    }
    const badge=el("musicStatusBadge");
    if(badge&&!allows("music"))badge.textContent=stateText(state("music"));
    window.dispatchEvent(new CustomEvent("acms:account-feature-policy",{detail:getState()}));
  }
  async function refresh(){
    const user=bridge()?.getCurrentUser?.();
    if(!user?.id){policy=clean(DEFAULT);loaded=false;lastError="";applyUi();return getState();}
    try{
      const response=await bridge()?.requestAccountFeaturePolicy?.();
      if(!response?.ok||!response?.policy)throw new Error("Kebijakan fitur tidak tersedia.");
      policy=clean(response.policy);loaded=true;lastError="";
    }catch(error){
      // Jangan membuka kembali fitur yang sebelumnya sudah diketahui dibatasi hanya karena kontrol-plane sedang gagal dibaca.
      // Pada bootstrap tanpa kebijakan yang pernah berhasil dimuat, UI tetap memakai default aktif; server tetap memverifikasi secara strict.
      if(!loaded)policy=clean(DEFAULT);
      lastError=String(error?.message||error||"policy_unavailable").slice(0,240);
    }
    applyUi();
    return getState();
  }
  function getState(){return Object.freeze({version:VERSION,loaded,last_error:lastError,policy:Object.freeze({...policy,features:Object.freeze({...policy.features})})});}
  function bind(){applyUi();void refresh();}
  window.addEventListener("acms:session-change",()=>void refresh());
  window.addEventListener("acms:app-render",()=>applyUi());
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",bind,{once:true});else bind();
  window.ACMSAccountFeaturePolicy=Object.freeze({version:VERSION,refresh,getState,state,allows,notifyBlocked});
})();
