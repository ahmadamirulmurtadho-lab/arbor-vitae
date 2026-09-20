import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=(p)=>fs.readFileSync(path.join(root,p),'utf8');
const html=read('public/index.html');
const css=read('public/assets/styles.css');
const nav=read('public/assets/system-maintainer-navigation.js');
const defaults=read('public/assets/system-maintainer-defaults.js');
const account=read('public/assets/system-maintainer-account-policy.js');
const provider=read('public/assets/system-maintainer-provider-policy.js');
const worker=read('worker/index.js');

let pass=0;
const check=(cond,msg)=>{assert.ok(cond,msg);pass+=1;};
const has=(text,needle,msg=needle)=>check(text.includes(needle),`missing ${msg}`);
const count=(text,needle)=>(text.match(new RegExp(needle.replace(/[.*+?^${}()|[\]\\]/g,'\\$&'),'g'))||[]).length;

// On-demand card navigation + persistent navigation dock.
const cards=['Audit','Account','Defaults','Payment','Provider','Observability'].map(x=>`systemMaintainerCard${x}`);
check(count(html,'class="system-maintainer-card-nav-link"')===6,'exactly six System Maintainer navigation cards');
for(const id of cards){
  check(count(html,`id="${id}"`)===1,`${id} exists exactly once`);
  has(html,`data-system-maintainer-card-target="${id}"`,`navigation target ${id}`);
  has(html,`id="${id}" hidden`,`card ${id} hidden initially`);
}
has(html,'class="system-maintainer-nav-dock"','sticky navigation dock');
has(css,'.system-maintainer-nav-dock{position:sticky','sticky navigation CSS');
has(css,'.system-maintainer-card[hidden]{display:none!important}','hidden card CSS');
has(css,'.system-maintainer-card-nav-link.is-active','active navigation state CSS');
has(nav,'hideAllCards();','navigation hides all cards on initialization');
has(nav,'for (const card of cardNodes()) card.hidden = card !== target;','single-card visibility contract');
has(nav,'aria-expanded','navigation aria state');
has(nav,'event.preventDefault();','navigation prevents default anchor jump');
has(nav,'acms:system-maintainer-card-change','navigation emits card change event');

// Shared target user remains always reachable from the navigation dock.
check(count(html,'id="systemMaintainerTargetUserId"')===1,'target user input remains unique');
const dockStart=html.indexOf('class="system-maintainer-nav-dock"');
const dockEnd=html.indexOf('</div>\n<section class="system-maintainer-card" id="systemMaintainerCardAudit"',dockStart);
const targetPos=html.indexOf('id="systemMaintainerTargetUserId"');
check(dockStart>=0 && dockEnd>dockStart && targetPos>dockStart && targetPos<dockEnd,'target user input lives in persistent navigation dock');

// Global Default card and controls.
has(html,'<strong>Pengaturan Default</strong>','Default navigation label');
has(html,'id="systemMaintainerDefaultsBadge"','Default status badge');
for(const id of ['systemMaintainerDefaultFeatureFifi','systemMaintainerDefaultFeatureFafa','systemMaintainerDefaultFeatureAmi','systemMaintainerDefaultFeatureClinic','systemMaintainerDefaultFeatureMusic','systemMaintainerDefaultClinicCitationMode','systemMaintainerDefaultProviderPolicyEditor','systemMaintainerDefaultsPassword','systemMaintainerDefaultsAcc','loadSystemMaintainerDefaultsButton','previewSystemMaintainerDefaultsButton','applySystemMaintainerDefaultsButton','systemMaintainerDefaultsOutput']){
  check(count(html,`id="${id}"`)===1,`${id} exists exactly once`);
}
has(html,'Ketik ACC GLOBAL DEFAULTS','global defaults ACC guidance');
has(html,'Pengaturan Default → Override User → Kebijakan Efektif','inheritance explanation visible');
has(defaults,'const PATH = "/api/maintainer-global-defaults"','Default client endpoint');
has(defaults,'stepUpSystemMaintainer','Default client step-up');
has(defaults,'ACC GLOBAL DEFAULTS','Default client exact ACC');
has(defaults,'data-global-provider-default','global provider default editor');
has(defaults,'data-global-provider-fallback','global provider fallback editor');
has(defaults,'data-global-provider-allow','global provider allow editor');
has(defaults,'User dengan override per-user tetap memakai override.','global apply preserves per-user override UX message');

// Worker-side global defaults and inheritance.
has(worker,'const MAINTAINER_GLOBAL_DEFAULTS_ACC_PHRASE = "ACC GLOBAL DEFAULTS";','server global defaults ACC');
has(worker,'__system_maintainer/defaults/account-policy.json','global account policy R2 namespace');
has(worker,'__system_maintainer/defaults/provider-policy.json','global provider policy R2 namespace');
has(worker,'__system_maintainer/audit/global-defaults/','global defaults audit namespace');
has(worker,'async function handleMaintainerGlobalDefaults','global defaults server handler');
has(worker,'/api/maintainer-global-defaults','global defaults route');
has(worker,'readAccountPolicyOverride','account override reader');
has(worker,'readGlobalAccountPolicy','global account reader');
has(worker,'return readGlobalAccountPolicy(env,{strict});','account global fallback when no override');
has(worker,'readProviderPolicyOverride','provider override reader');
has(worker,'readGlobalProviderPolicy','global provider reader');
has(worker,'return readGlobalProviderPolicy(env,{strict});','provider global fallback when no override');
has(worker,'source:override?"USER_OVERRIDE":"GLOBAL_DEFAULT"','explicit policy source');
has(worker,'validateProviderPolicyAgainstRuntime(requestedProvider,env)','global provider runtime validation');
has(worker,'recentMaintainerStepUp(auth.token)','server step-up remains required');
has(worker,'policy_scope:"global-default"','global-default storage metadata');
has(worker,'GLOBAL_DEFAULTS_WRITE_FAILED','global write failure is explicit');
has(worker,'global-default-rollback','best-effort rollback metadata');

// Per-user override and return-to-default controls.
has(html,'id="useSystemMaintainerAccountPolicyDefaultButton"','account use-default button');
has(html,'id="useSystemMaintainerProviderPolicyDefaultButton"','provider use-default button');
has(account,'mode:"use_default"','account client use_default mode');
has(provider,'mode:"use_default"','provider client use_default mode');
has(worker,'action:"USE_GLOBAL_DEFAULT"','server use-default audit action');
has(worker,'await env.ACMS_USER_ASSETS.delete(accountPolicyKey(target));','account override deletion');
has(worker,'await env.ACMS_USER_ASSETS.delete(providerPolicyKey(target));','provider override deletion');
has(worker,'action:"APPLY_USER_OVERRIDE"','override apply audit action');
has(html,'id="systemMaintainerAccountPolicySource"','account source indicator');
has(html,'id="systemMaintainerProviderPolicySource"','provider source indicator');
has(account,'policy_source','account client displays policy source');
has(provider,'policy_source','provider client displays policy source');

// Cache/versioning and protected boundaries.
has(html,'styles.css?v=1.6.0-alpha5-ux-maint-001&amp;ux=maint-002','styles cache marker updated compatibly');
has(html,'system-maintainer-navigation.js?v=ux-maint-002','navigation script loaded');
has(html,'system-maintainer-defaults.js?v=ux-maint-002-global-defaults','global defaults script loaded');
has(html,'system-maintainer-account-policy.js?v=account-policy-p1-clinic-citation&amp;ux=maint-002','account inheritance cache marker');
has(html,'system-maintainer-provider-policy.js?v=provider-control-001a&amp;router=001d&amp;obs=001e&amp;ux=maint-002','provider inheritance cache marker');
check(!worker.includes('service_role'), 'worker patch does not introduce service_role literal');
check(!defaults.includes('GEMINI_API_KEY') && !defaults.includes('MISTRAL_API_KEY') && !defaults.includes('OPENAI_API_KEY'),'Default UI does not expose provider secrets');
check(!html.includes('Default semua user = bypass pembayaran'),'Default card does not expose payment bypass');
has(html,'tidak mengubah Auth, RLS, Privacy Vault, owner-blind','Default card states protected boundary');

console.log(`UX-MAINT-002: ${pass}/${pass} PASS`);
