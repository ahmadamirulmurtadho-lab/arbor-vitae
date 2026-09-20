"use strict";

export const AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE = "AI_PROVIDER_OBSERVABILITY_001E_R1";
export const AI_PROVIDER_OBSERVABILITY_SCHEMA = "hcms.ai-provider-observability.v1";
export const AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT = 24;
export const AI_PROVIDER_OBSERVABILITY_PRE_ROUTER_RECENT_LIMIT = 24;

const cleanText=(value,max=120)=>String(value??"").trim().slice(0,max);
const finiteOrNull=(value)=>Number.isFinite(Number(value))?Number(value):null;
const clampCount=(value)=>Math.max(0,Math.floor(Number(value)||0));

function cleanAttempt(value={}){
  return Object.freeze({
    provider_id:cleanText(value?.provider_id,80),
    ok:Boolean(value?.ok),
    model:cleanText(value?.model,160)||null,
    latency_ms:finiteOrNull(value?.latency_ms),
    error_code:cleanText(value?.error_code,80)||null,
    upstream_status:finiteOrNull(value?.upstream_status)
  });
}

export function sanitizeProviderRuntimeEvent(payload={}, {appId="", recordedAt=null}={}){
  const route=Array.isArray(payload?.route)?payload.route.slice(0,8).map((value)=>cleanText(value,80)).filter(Boolean):[];
  const attempts=Array.isArray(payload?.attempts)?payload.attempts.slice(0,8).map(cleanAttempt).filter((value)=>value.provider_id):[];
  return Object.freeze({
    recorded_at:cleanText(recordedAt||payload?.recorded_at||new Date().toISOString(),40),
    app_id:cleanText(appId||payload?.app_id,20),
    policy_default:cleanText(payload?.policy_default,80)||null,
    route:Object.freeze(route),
    attempts:Object.freeze(attempts),
    final_provider:cleanText(payload?.final_provider,80)||null,
    fallback_used:Boolean(payload?.fallback_used),
    local_fallback_required:Boolean(payload?.local_fallback_required),
    ok:Boolean(payload?.ok),
    error_code:cleanText(payload?.error_code,80)||null,
    requires_tools:Boolean(payload?.requires_tools),
    requires_external_search:Boolean(payload?.requires_external_search)
  });
}

function cleanPreRouter(value={}){
  const errors=value?.error_counts&&typeof value.error_counts==="object"&&!Array.isArray(value.error_counts)?value.error_counts:{};
  const errorCounts={};
  for(const [code,count] of Object.entries(errors)){const id=cleanText(code,80);if(id)errorCounts[id]=clampCount(count);}
  const recent=Array.isArray(value?.recent_rejections)?value.recent_rejections:[];
  return {
    rejections:clampCount(value?.rejections),
    started_at:cleanText(value?.started_at,40)||null,
    updated_at:cleanText(value?.updated_at,40)||null,
    error_counts:errorCounts,
    recent_rejections:recent.slice(-AI_PROVIDER_OBSERVABILITY_PRE_ROUTER_RECENT_LIMIT).map((event)=>Object.freeze({
      recorded_at:cleanText(event?.recorded_at,40),error_code:cleanText(event?.error_code,80)||null,http_status:finiteOrNull(event?.http_status),request_chars:finiteOrNull(event?.request_chars),limit_chars:finiteOrNull(event?.limit_chars)
    }))
  };
}

export function applyPreRouterRejectionEvent(current,eventInput,{appId=""}={}){
  const recordedAt=cleanText(eventInput?.recorded_at||new Date().toISOString(),40);
  const errorCode=cleanText(eventInput?.error_code||"PRE_ROUTER_REJECTED",80)||"PRE_ROUTER_REJECTED";
  const next=cleanProviderObservability(current,appId||current?.app_id);
  const pre=cleanPreRouter(next.pre_router);
  pre.rejections+=1;if(!pre.started_at)pre.started_at=recordedAt;pre.updated_at=recordedAt;
  pre.error_counts[errorCode]=clampCount(pre.error_counts[errorCode])+1;
  pre.recent_rejections=[...pre.recent_rejections,Object.freeze({recorded_at:recordedAt,error_code:errorCode,http_status:finiteOrNull(eventInput?.http_status),request_chars:finiteOrNull(eventInput?.request_chars),limit_chars:finiteOrNull(eventInput?.limit_chars)})].slice(-AI_PROVIDER_OBSERVABILITY_PRE_ROUTER_RECENT_LIMIT);
  next.pre_router=pre;return next;
}

function cleanProviderStats(value={}){
  return {
    attempts:clampCount(value?.attempts),
    successes:clampCount(value?.successes),
    failures:clampCount(value?.failures),
    measured_latency_count:clampCount(value?.measured_latency_count),
    total_latency_ms:Math.max(0,Number(value?.total_latency_ms)||0),
    last_latency_ms:finiteOrNull(value?.last_latency_ms),
    last_error_code:cleanText(value?.last_error_code,80)||null,
    last_seen_at:cleanText(value?.last_seen_at,40)||null
  };
}

function cleanTotals(value={}){
  return {
    executions:clampCount(value?.executions),
    successes:clampCount(value?.successes),
    failures:clampCount(value?.failures),
    fallbacks:clampCount(value?.fallbacks),
    local_terminal:clampCount(value?.local_terminal),
    tool_required:clampCount(value?.tool_required),
    external_search_required:clampCount(value?.external_search_required)
  };
}

export function emptyProviderObservability(appId,{startedAt=null}={}){
  const now=startedAt?cleanText(startedAt,40):null;
  return {
    schema_version:AI_PROVIDER_OBSERVABILITY_SCHEMA,
    work_package:AI_PROVIDER_OBSERVABILITY_WORK_PACKAGE,
    app_id:cleanText(appId,20),
    started_at:now,
    updated_at:null,
    totals:cleanTotals(),
    providers:{},
    error_counts:{},
    recent_events:[],
    pre_router:cleanPreRouter()
  };
}

export function cleanProviderObservability(value,appId=""){
  const base=emptyProviderObservability(appId,{startedAt:value?.started_at||null});
  if(!value||typeof value!=="object"||Array.isArray(value))return base;
  base.updated_at=cleanText(value.updated_at,40)||null;
  base.totals=cleanTotals(value.totals);
  base.pre_router=cleanPreRouter(value.pre_router);
  const providers=value.providers&&typeof value.providers==="object"&&!Array.isArray(value.providers)?value.providers:{};
  for(const [providerId,stats] of Object.entries(providers)){
    const id=cleanText(providerId,80);if(id)base.providers[id]=cleanProviderStats(stats);
  }
  const errors=value.error_counts&&typeof value.error_counts==="object"&&!Array.isArray(value.error_counts)?value.error_counts:{};
  for(const [code,count] of Object.entries(errors)){
    const id=cleanText(code,80);if(id)base.error_counts[id]=clampCount(count);
  }
  const recent=Array.isArray(value.recent_events)?value.recent_events:[];
  base.recent_events=recent.slice(-AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT).map((event)=>sanitizeProviderRuntimeEvent(event,{appId:base.app_id,recordedAt:event?.recorded_at}));
  return base;
}

export function applyProviderRuntimeEvent(current, eventInput, {appId=""}={}){
  const event=sanitizeProviderRuntimeEvent(eventInput,{appId:appId||current?.app_id,recordedAt:eventInput?.recorded_at});
  const next=cleanProviderObservability(current,event.app_id);
  if(!next.started_at)next.started_at=event.recorded_at;
  next.updated_at=event.recorded_at;
  next.totals.executions+=1;
  if(event.ok)next.totals.successes+=1;else next.totals.failures+=1;
  if(event.fallback_used)next.totals.fallbacks+=1;
  if(event.local_fallback_required)next.totals.local_terminal+=1;
  if(event.requires_tools)next.totals.tool_required+=1;
  if(event.requires_external_search)next.totals.external_search_required+=1;
  if(event.error_code)next.error_counts[event.error_code]=clampCount(next.error_counts[event.error_code])+1;

  for(const attempt of event.attempts){
    const id=attempt.provider_id;if(!id)continue;
    const stats=cleanProviderStats(next.providers[id]);
    stats.attempts+=1;
    if(attempt.ok)stats.successes+=1;else stats.failures+=1;
    if(attempt.latency_ms!==null){stats.measured_latency_count+=1;stats.total_latency_ms+=Math.max(0,attempt.latency_ms);stats.last_latency_ms=attempt.latency_ms;}
    stats.last_error_code=attempt.error_code||null;
    stats.last_seen_at=event.recorded_at;
    next.providers[id]=stats;
  }
  next.recent_events=[...(next.recent_events||[]),event].slice(-AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT);
  return next;
}

function pct(numerator,denominator){return denominator>0?Math.round((numerator/denominator)*1000)/10:null;}
function avgLatency(stats){return stats.measured_latency_count>0?Math.round((stats.total_latency_ms/stats.measured_latency_count)*10)/10:null;}
function sampleState(stats){
  if(!stats?.attempts)return "NO_DATA";
  if(stats.attempts<3)return "INSUFFICIENT_SAMPLE";
  const rate=stats.successes/stats.attempts;
  if(rate>=0.8)return "HEALTHY_SAMPLE";
  if(rate>=0.5)return "DEGRADED_SAMPLE";
  return "UNSTABLE_SAMPLE";
}

export function publicProviderObservabilityView(value,appId=""){
  const safe=cleanProviderObservability(value,appId);
  const providers={};
  for(const [id,stats] of Object.entries(safe.providers)){
    providers[id]=Object.freeze({
      attempts:stats.attempts,
      successes:stats.successes,
      failures:stats.failures,
      success_rate_pct:pct(stats.successes,stats.attempts),
      average_latency_ms:avgLatency(stats),
      last_latency_ms:stats.last_latency_ms,
      last_error_code:stats.last_error_code,
      last_seen_at:stats.last_seen_at,
      sample_state:sampleState(stats)
    });
  }
  return Object.freeze({
    schema_version:safe.schema_version,
    work_package:safe.work_package,
    app_id:safe.app_id,
    started_at:safe.started_at,
    updated_at:safe.updated_at,
    totals:Object.freeze({
      ...safe.totals,
      success_rate_pct:pct(safe.totals.successes,safe.totals.executions),
      fallback_rate_pct:pct(safe.totals.fallbacks,safe.totals.executions),
      failure_rate_pct:pct(safe.totals.failures,safe.totals.executions)
    }),
    providers:Object.freeze(providers),
    error_counts:Object.freeze({...safe.error_counts}),
    pre_router:Object.freeze({
      rejections:safe.pre_router.rejections,started_at:safe.pre_router.started_at,updated_at:safe.pre_router.updated_at,error_counts:Object.freeze({...safe.pre_router.error_counts}),
      recent_rejections:Object.freeze(safe.pre_router.recent_rejections.slice(-10).map((event)=>Object.freeze({...event})))
    }),
    recent_events:Object.freeze(safe.recent_events.slice(-10).map((event)=>Object.freeze({
      recorded_at:event.recorded_at,
      policy_default:event.policy_default,
      route:event.route,
      attempts:event.attempts,
      final_provider:event.final_provider,
      fallback_used:event.fallback_used,
      local_fallback_required:event.local_fallback_required,
      ok:event.ok,
      error_code:event.error_code,
      requires_tools:event.requires_tools,
      requires_external_search:event.requires_external_search
    })))
  });
}


export function mergeProviderObservabilityRecords(records=[],appId=""){
  const merged=emptyProviderObservability(appId),recent=[],preRecent=[];
  for(const value of Array.isArray(records)?records:[]){
    const safe=cleanProviderObservability(value,appId);
    if(safe.started_at&&(!merged.started_at||safe.started_at<merged.started_at))merged.started_at=safe.started_at;
    if(safe.updated_at&&(!merged.updated_at||safe.updated_at>merged.updated_at))merged.updated_at=safe.updated_at;
    for(const key of ["executions","successes","failures","fallbacks","local_terminal","tool_required","external_search_required"])merged.totals[key]+=Number(safe.totals?.[key]||0);
    for(const [code,count] of Object.entries(safe.error_counts||{}))merged.error_counts[code]=Number(merged.error_counts[code]||0)+Number(count||0);
    for(const [providerId,stats] of Object.entries(safe.providers||{})){
      const target=merged.providers[providerId]||{attempts:0,successes:0,failures:0,measured_latency_count:0,total_latency_ms:0,last_latency_ms:null,last_error_code:null,last_seen_at:null};
      for(const key of ["attempts","successes","failures","measured_latency_count","total_latency_ms"])target[key]=Number(target[key]||0)+Number(stats?.[key]||0);
      if(stats?.last_seen_at&&(!target.last_seen_at||stats.last_seen_at>target.last_seen_at)){target.last_seen_at=stats.last_seen_at;target.last_latency_ms=stats.last_latency_ms??null;target.last_error_code=stats.last_error_code||null;}
      merged.providers[providerId]=target;
    }
    merged.pre_router.rejections+=Number(safe.pre_router?.rejections||0);
    if(safe.pre_router?.started_at&&(!merged.pre_router.started_at||safe.pre_router.started_at<merged.pre_router.started_at))merged.pre_router.started_at=safe.pre_router.started_at;
    if(safe.pre_router?.updated_at&&(!merged.pre_router.updated_at||safe.pre_router.updated_at>merged.pre_router.updated_at))merged.pre_router.updated_at=safe.pre_router.updated_at;
    for(const [code,count] of Object.entries(safe.pre_router?.error_counts||{}))merged.pre_router.error_counts[code]=Number(merged.pre_router.error_counts[code]||0)+Number(count||0);
    recent.push(...(safe.recent_events||[]));preRecent.push(...(safe.pre_router?.recent_rejections||[]));
  }
  const byTime=(a,b)=>String(a?.recorded_at||"").localeCompare(String(b?.recorded_at||""));
  merged.recent_events=recent.sort(byTime).slice(-AI_PROVIDER_OBSERVABILITY_RECENT_LIMIT);
  merged.pre_router.recent_rejections=preRecent.sort(byTime).slice(-AI_PROVIDER_OBSERVABILITY_PRE_ROUTER_RECENT_LIMIT);
  return publicProviderObservabilityView(merged,appId);
}
