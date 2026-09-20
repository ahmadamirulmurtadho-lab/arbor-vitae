(() => {
  "use strict";

  const VERSION = "comp-ux-006-paper-default";
  const STORAGE_KEY = "acms_companion_appearance_mode_v1";
  const MODES = Object.freeze({
    classic: Object.freeze({ id:"classic", label:"Classic Mode", short:"Classic" }),
    paper: Object.freeze({ id:"paper", label:"Paper Mode", short:"Paper" })
  });
  const el = (id) => document.getElementById(id);

  function normalizeMode(value){ const clean=String(value||"").toLowerCase(); return clean==="classic" ? "classic" : "paper"; }
  function readMode(){
    try { return normalizeMode(localStorage.getItem(STORAGE_KEY)); }
    catch (_) { return "paper"; }
  }
  function persistMode(mode){ try { localStorage.setItem(STORAGE_KEY, normalizeMode(mode)); } catch (_) {} }

  function syncUI(mode){
    const normalized=normalizeMode(mode), meta=MODES[normalized];
    document.querySelectorAll("[data-companion-appearance-mode]").forEach((button)=>{
      const active=normalizeMode(button.getAttribute("data-companion-appearance-mode"))===normalized;
      button.classList.toggle("is-active",active);
      button.setAttribute("aria-pressed",String(active));
    });
    const status=el("companionAppearanceModeStatus");
    if(status){ status.textContent=`Aktif: ${meta.label}`; status.dataset.state="ready"; }
    const appStatus=el("companionSettingsAppStatus");
    if(appStatus){ appStatus.textContent=`${meta.short} • fokus baca`; }
  }

  function applyMode(mode,{persist=true,announce=false,source="settings"}={}){
    const normalized=normalizeMode(mode), previous=normalizeMode(document.body?.dataset?.companionAppearance||readMode());
    if(document.body)document.body.dataset.companionAppearance=normalized;
    const panel=el("focusCompanionPanel"); if(panel)panel.dataset.companionAppearance=normalized;
    if(persist)persistMode(normalized);
    syncUI(normalized);
    if(previous!==normalized){
      window.dispatchEvent(new CustomEvent("acms:companion-appearance-change",{detail:{mode:normalized,source:String(source||"settings"),version:VERSION}}));
    }
    if(announce)window.ACMS_APP_BRIDGE?.notify?.(`${MODES[normalized].label} Companion aktif.`,"success",4200);
    return normalized;
  }

  const PAPER_PATTERNS=[
    /\b(?:aktifkan|gunakan|pakai|ubah(?:kan)?(?:\s+tampilan)?\s+ke|ganti(?:kan)?(?:\s+tampilan)?\s+ke)\s+(?:ke\s+)?(?:paper\s*mode|mode\s*kertas|paper)\b/i,
    /^\s*(?:paper\s*mode|mode\s*kertas)\s*[.!]?\s*$/i
  ];
  const CLASSIC_PATTERNS=[
    /\b(?:aktifkan|gunakan|pakai|kembali(?:kan)?\s+ke|ubah(?:kan)?(?:\s+tampilan)?\s+ke|ganti(?:kan)?(?:\s+tampilan)?\s+ke)\s+(?:ke\s+)?(?:classic\s*mode|mode\s*classic|mode\s*klasik|classic|klasik)\b/i,
    /^\s*(?:classic\s*mode|mode\s*classic|mode\s*klasik)\s*[.!]?\s*$/i
  ];
  const SIMPLE_CHAT_PATTERNS=[
    /\b(?:buat|jadikan|gunakan)\s+(?:tampilan\s+)?chat\s+(?:lebih\s+)?sederhana\b/i,
    /\b(?:mode\s+chat\s+penuh|full\s+chat)\s+(?:yang\s+)?sederhana\b/i
  ];
  function matchesAny(value,patterns){return patterns.some((pattern)=>pattern.test(value));}
  function handleChatCommand(text,{persona="companion"}={}){
    const clean=String(text||"").trim(); if(!clean)return Object.freeze({handled:false});
    let mode=null;
    if(matchesAny(clean,PAPER_PATTERNS))mode="paper";
    else if(matchesAny(clean,CLASSIC_PATTERNS))mode="classic";
    if(mode){
      applyMode(mode,{persist:true,announce:false,source:`chat:${String(persona||"companion")}`});
      const reply=mode==="paper"
        ? "Paper Mode aktif. Tampilan Companion sekarang lebih terang, tenang, dan fokus untuk membaca atau menulis panjang."
        : "Classic Mode aktif. Identitas tema Companion kembali dipakai dengan kontras dan keterbacaan yang sudah diperjelas.";
      return Object.freeze({handled:true,mode,reply});
    }
    if(matchesAny(clean,SIMPLE_CHAT_PATTERNS)){
      return Object.freeze({handled:true,mode:readMode(),reply:"Mode chat layar penuh memang otomatis disederhanakan: fokus pada teks, riwayat percakapan, dan kolom ketik dengan dekorasi minimum."});
    }
    return Object.freeze({handled:false});
  }

  function bindSettings(){
    document.querySelectorAll("[data-companion-appearance-mode]").forEach((button)=>{
      button.addEventListener("click",()=>applyMode(button.getAttribute("data-companion-appearance-mode"),{persist:true,announce:true,source:"settings"}));
    });
  }
  function init(){ bindSettings(); applyMode(readMode(),{persist:false,announce:false,source:"startup"}); }

  window.addEventListener("acms:companion-reset",()=>applyMode("paper",{persist:true,announce:false,source:"reset"}));
  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true}); else init();

  window.ACMSCompanionAppearance=Object.freeze({version:VERSION,modes:MODES,getMode:()=>normalizeMode(document.body?.dataset?.companionAppearance||readMode()),setMode:(mode,options={})=>applyMode(mode,options),handleChatCommand});
})();
