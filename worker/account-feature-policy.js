/* SYS-MAINT-003 — Global Feature Hard-Pause Enforcement */
export const SYS_MAINT_003_VERSION = "sys-maint-003-global-feature-ceiling";
export function resolveEffectiveAccountFeaturePolicy(globalDefault,userOverride,featureKeys){
  const globalPolicy=globalDefault&&typeof globalDefault==="object"?globalDefault:{};
  const overridePolicy=userOverride&&typeof userOverride==="object"?userOverride:null;
  const globalFeatures=globalPolicy.features&&typeof globalPolicy.features==="object"?globalPolicy.features:{};
  const overrideFeatures=overridePolicy?.features&&typeof overridePolicy.features==="object"?overridePolicy.features:{};
  const keys=Array.isArray(featureKeys)?featureKeys:Object.keys(globalFeatures);
  const features={},globalEnforcedFeatures=[];
  for(const key of keys){
    const g=String(globalFeatures[key]||"active"),u=String(overrideFeatures[key]||"active");
    if(g!=="active"){features[key]=g;globalEnforcedFeatures.push(key);}else features[key]=overridePolicy?u:g;
  }
  const updated=[globalPolicy.updated_at,overridePolicy?.updated_at].filter(v=>typeof v==="string"&&v).sort();
  return Object.freeze({policy:Object.freeze({version:String(overridePolicy?.version||globalPolicy.version||"acms.account-feature-policy.v1"),features:Object.freeze(features),clinic_citation_mode:String(overridePolicy?.clinic_citation_mode||globalPolicy.clinic_citation_mode||"generic"),updated_at:updated.length?updated[updated.length-1]:null}),source:overridePolicy?"USER_OVERRIDE":"GLOBAL_DEFAULT",has_user_override:Boolean(overridePolicy),global_enforced_features:Object.freeze(globalEnforcedFeatures)});
}
