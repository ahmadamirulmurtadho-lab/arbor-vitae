(() => {
  "use strict";

  const VERSION = "provider-router-001d-medical-source-links-001";
  const CONTRACT_VERSION = "rc35ab.v2";
  const API_PATH = "/api/companion-chat";
  const STATUS_PATH = "/api/companion-status";
  const TIMEOUT_MS = 30000;

  function providerError(code, message, status = null) {
    const error = new Error(message); error.code = code; error.status = status; return error;
  }

  async function post(body) {
    const accountId=window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id;
    const query=(body.input||[]).filter(s=>s.type==='user_input').at(-1)?.content?.map(p=>p.text||'').join(' ')||'';
    const noteContext=await window.ArborNeuroScribe?.noteContext?.(query);
    if(noteContext)body={...body,neuroscribe_context:noteContext};
    if(accountId!==window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id)throw providerError('AUTH_REQUIRED','Sesi akun berubah.');
    const consent = window.ACMSCompanionConsent?.getState?.();
    if (!consent?.allowed) throw providerError("CONSENT_REQUIRED", "Persetujuan layanan AI eksternal belum diberikan.");
    const request = window.ACMS_APP_BRIDGE?.requestCompanionChat;
    if (typeof request !== "function") throw providerError("AUTH_REQUIRED", "Jalur sesi Companion tidak tersedia.");
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await request({ ...body, client_contract_version:CONTRACT_VERSION, consent_version:consent.consent_version, consent_scope:consent.consent_scope, consent_provider_ids:Array.isArray(consent.provider_ids)?[...consent.provider_ids]:[] }, { contractVersion:CONTRACT_VERSION, signal:controller.signal });
      const text = await response.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch (_) {}
      if (!response.ok || !data?.ok) {
        const code = data?.error?.code || (response.status === 401 ? "AUTH_REQUIRED" : "PROVIDER_ERROR");
        if(code==='CONSENT_REQUIRED'){
          window.ACMSCompanionConsent?.requireReview?.(data?.error?.message);
          window.dispatchEvent(new CustomEvent('acms:request-companion-consent',{detail:{persona:body.persona_id,source:'server_consent_rejected'}}));
        }
        throw providerError(code, data?.error?.message || "Provider tidak dapat memproses permintaan saat ini.", response.status);
      }
      return data;
    } catch (error) {
      if (error?.name === "AbortError") throw providerError("PROVIDER_TIMEOUT", "Provider melewati batas waktu respons.");
      throw error;
    } finally { window.clearTimeout(timer); }
  }


  async function checkStatus() {
    try {
      const response = await fetch(STATUS_PATH, { method:"GET", credentials:"same-origin", cache:"no-store", headers:{"Accept":"application/json"} });
      const text = await response.text();
      let data = null; try { data = text ? JSON.parse(text) : null; } catch (_) {}
      if (!response.ok || !data?.ok) return Object.freeze({ state:"unavailable", configured:false, code:data?.error?.code || "PROVIDER_UNAVAILABLE" });
      if (!data.auth_configured) return Object.freeze({ state:"server_auth_not_configured", configured:false, auth_configured:false, service_mode:data.service_mode || "unknown", router_enabled:Boolean(data.router_enabled) });
      if (!data.configured || !Array.isArray(data.routable_provider_ids) || !data.routable_provider_ids.length) return Object.freeze({ state:"not_configured", configured:false, auth_configured:true, service_mode:data.service_mode || "unknown", router_enabled:Boolean(data.router_enabled), routable_provider_ids:Object.freeze([]) });
      return Object.freeze({ state:"ready", configured:true, auth_configured:true, service_mode:data.service_mode || "unknown", router_enabled:Boolean(data.router_enabled), automatic_failover_active:Boolean(data.automatic_failover_active), routable_provider_ids:Object.freeze([...data.routable_provider_ids]) });
    } catch (_) {
      return Object.freeze({ state:"unavailable", configured:false, code:"PROVIDER_UNAVAILABLE" });
    }
  }

  function userInput(text) { return { type:"user_input", content:[{ type:"text", text:String(text || "").trim() }] }; }
  function functionResult(result) {
    return { type:"function_result", name:result.provider_name, call_id:result.call_id, result:[{ type:"text", text:JSON.stringify(result.result) }] };
  }

  function normalizedResponse(data,inputHistory) {
    const steps=Array.isArray(data.steps)?data.steps:[];
    const functionCalls=steps.filter((step)=>step?.type === "function_call" && step?.name && step?.id).map((step)=>Object.freeze({ kind:"tool_call", call_id:String(step.id), tool:String(step.name), args:step.arguments && typeof step.arguments === "object" ? step.arguments : {} }));
    return Object.freeze({ output_text:String(data.output_text || ""), steps, function_calls:Object.freeze(functionCalls), history:Object.freeze([...inputHistory,...steps]), service_mode:data.service_mode || "unknown", provider_runtime:data.provider_runtime&&typeof data.provider_runtime==="object"?Object.freeze({...data.provider_runtime}):null, ami_knowledge_context:data.ami_knowledge_context&&typeof data.ami_knowledge_context==="object"?data.ami_knowledge_context:null, ami_verified_source_links:Array.isArray(data.ami_verified_source_links)?Object.freeze(data.ami_verified_source_links.map((item)=>Object.freeze({...item}))):Object.freeze([]), ami_provenance:data.ami_provenance&&typeof data.ami_provenance==="object"?data.ami_provenance:null });
  }

  async function sendTurn({ persona_id, message, history = [], intent_hint = "general", memory_context = null }) {
    const input=[...(Array.isArray(history)?history:[]),userInput(message)];
    const data=await post({ persona_id,input,intent_hint,memory_context });
    return normalizedResponse(data,input);
  }

  async function continueWithToolResults({ persona_id, history = [], tool_results = [], memory_context = null }) {
    const results=tool_results.map(functionResult);
    const input=[...(Array.isArray(history)?history:[]),...results];
    const data=await post({ persona_id,input,intent_hint:"tool_continuation",memory_context });
    return normalizedResponse(data,input);
  }

  window.ACMSCompanionGeminiProvider = Object.freeze({ version:VERSION, contractVersion:CONTRACT_VERSION, checkStatus, sendTurn, continueWithToolResults });
})();
