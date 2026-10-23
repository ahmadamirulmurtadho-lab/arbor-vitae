"use strict";

export const AI_PROVIDER_CONTRACT_VERSION = "hcms.ai-provider-contract.v1";
export const AI_PROVIDER_REGISTRY_VERSION = "hcms.ai-provider-registry.v1.3";

export const AI_PROVIDER_IDS = Object.freeze([
  "gemini",
  "gemini_premium",
  "openai_premium",
  "cloudflare_workers_ai",
  "mistral",
  "nvidia",
  "grok",
  "local_deterministic"
]);

export const AI_PROVIDER_CAPABILITY_STATES = Object.freeze({
  SUPPORTED_CURRENT: "supported_current",
  PARTIAL_CURRENT: "partial_current",
  PLANNED_UNVERIFIED: "planned_unverified",
  SUPPORTED_ADAPTER_UNVERIFIED_LIVE: "supported_adapter_unverified_live",
  UNSUPPORTED: "unsupported"
});

const CAP = AI_PROVIDER_CAPABILITY_STATES;

const PROVIDER_DEFINITIONS = Object.freeze({
  nvidia:Object.freeze({id:"nvidia",label:"NVIDIA",transport:"nvidia_nim",adapter_state:"implemented_route_enabled_001d",routing_state:"policy_routable",capabilities:Object.freeze({chat:CAP.SUPPORTED_ADAPTER_UNVERIFIED_LIVE,tool_call:CAP.SUPPORTED_ADAPTER_UNVERIFIED_LIVE,evidence_context:CAP.SUPPORTED_CURRENT,external_search:CAP.UNSUPPORTED,vision:CAP.PLANNED_UNVERIFIED})}),
  grok:Object.freeze({id:"grok",label:"Grok",transport:"xai",adapter_state:"implemented_route_enabled_001d",routing_state:"policy_routable",capabilities:Object.freeze({chat:CAP.SUPPORTED_ADAPTER_UNVERIFIED_LIVE,tool_call:CAP.SUPPORTED_ADAPTER_UNVERIFIED_LIVE,evidence_context:CAP.SUPPORTED_CURRENT,external_search:CAP.UNSUPPORTED,vision:CAP.PLANNED_UNVERIFIED})}),
  gemini:Object.freeze({
    id:"gemini",
    label:"Gemini",
    transport:"google_interactions_direct",
    adapter_state:"legacy_active",
    routing_state:"current_primary_only",
    capabilities:Object.freeze({
      chat:CAP.SUPPORTED_CURRENT,
      tool_call:CAP.SUPPORTED_CURRENT,
      evidence_context:CAP.SUPPORTED_CURRENT,
      external_search:CAP.SUPPORTED_CURRENT,
      structured_output:CAP.PLANNED_UNVERIFIED,
      vision:CAP.PLANNED_UNVERIFIED,
      long_context:CAP.PLANNED_UNVERIFIED
    })
  }),
  gemini_premium:Object.freeze({
    id:"gemini_premium",
    label:"Gemini Premium",
    provider_family:"google_gemini",
    service_profile:"paid_api_slot",
    transport:"google_interactions_direct",
    adapter_state:"planned_profile_not_implemented",
    routing_state:"not_routable_001a_r1",
    billing_scope:"developer_api_paid_tier_separate_from_consumer_subscription",
    subscription_note:"Placeholder for a paid Gemini API profile. A consumer Gemini/Google AI subscription is not treated as API entitlement.",
    capabilities:Object.freeze({
      chat:CAP.PLANNED_UNVERIFIED,
      tool_call:CAP.PLANNED_UNVERIFIED,
      evidence_context:CAP.PLANNED_UNVERIFIED,
      external_search:CAP.PLANNED_UNVERIFIED,
      structured_output:CAP.PLANNED_UNVERIFIED,
      vision:CAP.PLANNED_UNVERIFIED,
      long_context:CAP.PLANNED_UNVERIFIED
    })
  }),
  openai_premium:Object.freeze({
    id:"openai_premium",
    label:"OpenAI Premium",
    provider_family:"openai",
    service_profile:"paid_api_slot",
    transport:"openai_api_direct_or_gateway_later",
    adapter_state:"planned_not_implemented",
    routing_state:"not_routable_001a_r1",
    billing_scope:"developer_api_paid_usage_separate_from_chatgpt_subscription",
    subscription_note:"Placeholder for paid OpenAI API usage. ChatGPT Plus/Pro/Business subscription is not treated as API entitlement.",
    capabilities:Object.freeze({
      chat:CAP.PLANNED_UNVERIFIED,
      tool_call:CAP.PLANNED_UNVERIFIED,
      evidence_context:CAP.PLANNED_UNVERIFIED,
      external_search:CAP.PLANNED_UNVERIFIED,
      structured_output:CAP.PLANNED_UNVERIFIED,
      vision:CAP.PLANNED_UNVERIFIED,
      long_context:CAP.PLANNED_UNVERIFIED
    })
  }),
  cloudflare_workers_ai:Object.freeze({
    id:"cloudflare_workers_ai",
    label:"Cloudflare Workers AI",
    transport:"workers_ai_binding",
    adapter_state:"implemented_route_enabled_001d",
    routing_state:"policy_routable_001d",
    capabilities:Object.freeze({
      chat:CAP.SUPPORTED_CURRENT,
      tool_call:CAP.UNSUPPORTED,
      evidence_context:CAP.SUPPORTED_CURRENT,
      external_search:CAP.UNSUPPORTED,
      structured_output:CAP.PLANNED_UNVERIFIED,
      vision:CAP.PLANNED_UNVERIFIED,
      long_context:CAP.PLANNED_UNVERIFIED
    })
  }),
  mistral:Object.freeze({
    id:"mistral",
    label:"Mistral",
    transport:"mistral_api_direct",
    adapter_state:"implemented_route_enabled_001d",
    routing_state:"policy_routable_001d",
    capabilities:Object.freeze({
      chat:CAP.SUPPORTED_CURRENT,
      tool_call:CAP.UNSUPPORTED,
      evidence_context:CAP.SUPPORTED_CURRENT,
      external_search:CAP.UNSUPPORTED,
      structured_output:CAP.PLANNED_UNVERIFIED,
      vision:CAP.PLANNED_UNVERIFIED,
      long_context:CAP.PLANNED_UNVERIFIED
    })
  }),
  local_deterministic:Object.freeze({
    id:"local_deterministic",
    label:"Local deterministic engine",
    transport:"browser_local_runtime",
    adapter_state:"existing_partial_outside_router",
    routing_state:"not_routable_001a",
    capabilities:Object.freeze({
      chat:CAP.PARTIAL_CURRENT,
      tool_call:CAP.UNSUPPORTED,
      evidence_context:CAP.PARTIAL_CURRENT,
      external_search:CAP.UNSUPPORTED,
      structured_output:CAP.UNSUPPORTED,
      vision:CAP.UNSUPPORTED,
      long_context:CAP.UNSUPPORTED
    })
  })
});

export const AI_PROVIDER_APP_REQUIREMENTS = Object.freeze({
  fifi:Object.freeze({
    persona_id:"fifi",
    required:Object.freeze(["chat","tool_call"]),
    optional:Object.freeze(["long_context"]),
    mutation_owner:"browser_authorized_acms_tools",
    current_route:"gemini"
  }),
  fafa:Object.freeze({
    persona_id:"fafa",
    required:Object.freeze(["chat","tool_call"]),
    optional:Object.freeze(["long_context"]),
    mutation_owner:"browser_authorized_acms_tools",
    current_route:"gemini"
  }),
  ami:Object.freeze({
    persona_id:"ami",
    required:Object.freeze(["chat","evidence_context"]),
    optional:Object.freeze(["external_search","long_context"]),
    mutation_owner:"none_read_only_companion",
    current_route:"gemini"
  })
});

export const AI_PROVIDER_FAILOVER_POLICY = Object.freeze({
  version:"hcms.ai-provider-failover-policy.v1",
  active:true,
  reason:"AI_PROVIDER_ROUTER_001D enables server-authoritative default routing and ordered failover for eligible provider availability/capability failures.",
  eligible_codes:Object.freeze([
    "PROVIDER_RATE_LIMIT",
    "PROVIDER_TIMEOUT",
    "PROVIDER_NETWORK",
    "PROVIDER_UNAVAILABLE",
    "PROVIDER_NOT_CONFIGURED",
    "PROVIDER_DISABLED",
    "PROVIDER_UPSTREAM_5XX",
    "PROVIDER_MALFORMED_RESPONSE",
    "PROVIDER_CAPABILITY_MISMATCH",
    "PROVIDER_CREDENTIAL_INVALID"
  ]),
  blocked_codes:Object.freeze([
    "SAFETY_REFUSAL",
    "POLICY_REFUSAL",
    "CONSENT_REQUIRED",
    "AUTH_REQUIRED",
    "AUTH_UNAVAILABLE",
    "FORBIDDEN",
    "FEATURE_UNAVAILABLE",
    "ACCOUNT_POLICY_UNAVAILABLE",
    "INVALID_ARGUMENT",
    "CONTRACT_MISMATCH",
    "STRONG_CONFIRMATION_REQUIRED",
    "STEP_UP_REQUIRED",
    "ACTION_NOT_ALLOWED"
  ]),
  invariant:"Fallback may address provider availability/capability failure only. It must never bypass safety, consent, authentication, entitlement, validation, step-up, strong-confirmation, or mutation gates."
});

function cleanText(value,max=160){return String(value??"").trim().slice(0,max);}
function cleanNumber(value,{min=0,max=Number.MAX_SAFE_INTEGER,fallback=null}={}){const n=Number(value);return Number.isFinite(n)?Math.min(max,Math.max(min,n)):fallback;}
function cleanArray(value,max=120){return Object.freeze((Array.isArray(value)?value:[]).slice(0,max).map((item)=>item&&typeof item==="object"?Object.freeze({...item}):item));}

function providerConfigured(providerId,env={}){
  if(providerId==="nvidia")return Boolean(env.NVIDIA_API_KEY);
  if(providerId==="grok")return Boolean(env.XAI_API_KEY);
  if(providerId==="gemini")return Boolean(cleanText(env.GEMINI_API_KEY,120));
  // Premium slots are registry placeholders only in 001A-R1. Do not infer paid entitlement from consumer subscriptions or an API key alone.
  if(providerId==="gemini_premium"||providerId==="openai_premium")return false;
  if(providerId==="cloudflare_workers_ai")return Boolean(env&&env.AI&&typeof env.AI.run==="function");
  if(providerId==="mistral")return Boolean(cleanText(env.MISTRAL_API_KEY,120));
  if(providerId==="local_deterministic")return true;
  return false;
}

export function getProviderRegistry(env={}){
  const providers=AI_PROVIDER_IDS.map((id)=>{
    const definition=PROVIDER_DEFINITIONS[id];
    const configured=providerConfigured(id,env);
    const adapterImplemented=["legacy_active","implemented_shadow_only","implemented_route_enabled_001d"].includes(definition.adapter_state);
    const routeEnabled=["gemini","cloudflare_workers_ai","mistral","nvidia","grok"].includes(id)&&adapterImplemented&&configured;
    return Object.freeze({
      ...definition,
      configured,
      adapter_implemented:adapterImplemented,
      route_enabled:routeEnabled,
      selectable_now:routeEnabled&&configured
    });
  });
  return Object.freeze({
    version:AI_PROVIDER_REGISTRY_VERSION,
    contract_version:AI_PROVIDER_CONTRACT_VERSION,
    routing_mode:"policy_default_plus_ordered_failover",
    failover_active:true,
    providers:Object.freeze(providers)
  });
}

export function publicProviderRegistry(env={}){
  const registry=getProviderRegistry(env);
  return Object.freeze({
    version:registry.version,
    contract_version:registry.contract_version,
    routing_mode:registry.routing_mode,
    failover_active:registry.failover_active,
    providers:Object.freeze(registry.providers.map((provider)=>Object.freeze({
      id:provider.id,
      label:provider.label,
      transport:provider.transport,
      adapter_state:provider.adapter_state,
      routing_state:provider.routing_state,
      configured:Boolean(provider.configured),
      adapter_implemented:Boolean(provider.adapter_implemented),
      route_enabled:Boolean(provider.route_enabled),
      selectable_now:Boolean(provider.selectable_now),
      provider_family:provider.provider_family||provider.id,
      service_profile:provider.service_profile||"default",
      billing_scope:provider.billing_scope||"existing_runtime",
      subscription_note:provider.subscription_note||null,
      capabilities:provider.capabilities
    })))
  });
}

export function providerCompatibility(providerId,personaId,env={}){
  const registry=getProviderRegistry(env);
  const provider=registry.providers.find((item)=>item.id===String(providerId||""));
  const requirements=AI_PROVIDER_APP_REQUIREMENTS[String(personaId||"")];
  if(!provider||!requirements)return Object.freeze({compatible:false,reason:"unknown_provider_or_persona",missing:Object.freeze([])});
  const missing=requirements.required.filter((capability)=>provider.capabilities?.[capability]!==CAP.SUPPORTED_CURRENT);
  if(!provider.adapter_implemented)return Object.freeze({compatible:false,reason:"adapter_not_implemented",missing:Object.freeze(missing)});
  if(!provider.configured)return Object.freeze({compatible:false,reason:"provider_not_configured",missing:Object.freeze(missing)});
  if(missing.length)return Object.freeze({compatible:false,reason:"capability_mismatch",missing:Object.freeze(missing)});
  return Object.freeze({compatible:true,reason:"compatible_current",missing:Object.freeze([])});
}

export function classifyProviderFailure(code){
  const normalized=cleanText(code,80).toUpperCase();
  if(AI_PROVIDER_FAILOVER_POLICY.eligible_codes.includes(normalized)){
    return Object.freeze({code:normalized,failover_eligible:true,class:"provider_availability_or_capability"});
  }
  if(AI_PROVIDER_FAILOVER_POLICY.blocked_codes.includes(normalized)){
    const safety=normalized==="SAFETY_REFUSAL"||normalized==="POLICY_REFUSAL";
    const auth=["CONSENT_REQUIRED","AUTH_REQUIRED","AUTH_UNAVAILABLE","FORBIDDEN","FEATURE_UNAVAILABLE","ACCOUNT_POLICY_UNAVAILABLE"].includes(normalized);
    const execution=["STRONG_CONFIRMATION_REQUIRED","STEP_UP_REQUIRED","ACTION_NOT_ALLOWED"].includes(normalized);
    return Object.freeze({code:normalized,failover_eligible:false,class:safety?"safety_or_policy_gate":auth?"authorization_or_entitlement_gate":execution?"execution_gate":"validation_or_contract_gate"});
  }
  return Object.freeze({code:normalized||"UNKNOWN",failover_eligible:false,class:"unknown_non_failover"});
}

export function createCanonicalProviderRequest({
  persona_id,
  input,
  system_instruction="",
  evidence=[],
  tools=[],
  task_type="general",
  max_output_tokens=900,
  privacy_class="account_private",
  intent_hint="general",
  metadata={}
}={}){
  const persona=AI_PROVIDER_APP_REQUIREMENTS[String(persona_id||"")]?String(persona_id):"fifi";
  return Object.freeze({
    schema_version:AI_PROVIDER_CONTRACT_VERSION,
    persona_id:persona,
    task_type:cleanText(task_type,80)||"general",
    intent_hint:cleanText(intent_hint,80)||"general",
    input:cleanArray(input,110),
    system_instruction:cleanText(system_instruction,40000),
    evidence:cleanArray(evidence,48),
    tools:cleanArray(tools,96),
    max_output_tokens:cleanNumber(max_output_tokens,{min:1,max:8192,fallback:900}),
    privacy_class:cleanText(privacy_class,80)||"account_private",
    metadata:Object.freeze(metadata&&typeof metadata==="object"?{...metadata}:{})
  });
}

export function createCanonicalProviderResult({
  ok=false,
  provider_id="",
  model="",
  output_text="",
  tool_calls=[],
  usage=null,
  latency_ms=null,
  finish_reason="",
  error_code="",
  upstream_status=null,
  metadata={}
}={}){
  const providerId=AI_PROVIDER_IDS.includes(String(provider_id||""))?String(provider_id):"unknown";
  const normalizedError=cleanText(error_code,80).toUpperCase();
  return Object.freeze({
    schema_version:AI_PROVIDER_CONTRACT_VERSION,
    ok:Boolean(ok),
    provider_id:providerId,
    model:cleanText(model,160),
    output_text:String(output_text??"").slice(0,120000),
    tool_calls:cleanArray(tool_calls,64),
    usage:usage&&typeof usage==="object"?Object.freeze({...usage}):null,
    latency_ms:cleanNumber(latency_ms,{min:0,max:600000,fallback:null}),
    finish_reason:cleanText(finish_reason,80),
    error_code:normalizedError||null,
    error_policy:normalizedError?classifyProviderFailure(normalizedError):null,
    upstream_status:cleanNumber(upstream_status,{min:100,max:599,fallback:null}),
    metadata:Object.freeze(metadata&&typeof metadata==="object"?{...metadata}:{})
  });
}

export function providerContractSummary(env={}){
  const registry=getProviderRegistry(env);
  return Object.freeze({
    contract_version:AI_PROVIDER_CONTRACT_VERSION,
    registry_version:AI_PROVIDER_REGISTRY_VERSION,
    routing_mode:registry.routing_mode,
    failover_active:true,
    current_primary_provider:"policy_defined_per_account",
    current_primary_configured:Boolean(registry.providers.some((item)=>item.route_enabled&&item.configured)),
    provider_count:registry.providers.length,
    phase:"AI_PROVIDER_ROUTER_001D",
    scope:"server_authoritative_default_provider_plus_ordered_failover"
  });
}
