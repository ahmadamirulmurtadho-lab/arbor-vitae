import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=path.resolve(fileURLToPath(new URL('..',import.meta.url)));
const source=fs.readFileSync(path.join(root,'public/assets/system-maintainer-storage-health.js'),'utf8');
const ids=['storageHealthRefreshButton','storageHealthOverallBadge','storageHealthGeneratedAt','storageHealthNeonBadge','storageHealthNeonValue','storageHealthNeonProgress','storageHealthNeonMeta','storageHealthNeonSource','storageHealthR2Badge','storageHealthR2Value','storageHealthR2Progress','storageHealthR2Meta','storageHealthR2Source','storageHealthSupabaseBadge','storageHealthSupabaseValue','storageHealthSupabaseProgress','storageHealthSupabaseMeta','storageHealthSupabaseSource','storageHealthHeadroom','storageHealthHeadroomNote'];
function node(){return {textContent:'',disabled:false,value:0,classList:{values:new Set(),remove(...v){v.forEach(x=>this.values.delete(x));},add(...v){v.forEach(x=>this.values.add(x));}}};}
const nodes=Object.fromEntries(ids.map(id=>[id,node()]));
const document={getElementById:id=>nodes[id]||null,addEventListener(){}};
const payload={ok:true,generated_at:'2026-08-27T00:00:00.000Z',overall_status:'HEALTHY',providers:{neon:{used_bytes:33865728,limit_bytes:536870912,remaining_bytes:503005184,percent:6.31,status:'HEALTHY',source:'audited_snapshot',live_configured:false,branches:{used:3,limit:10}},r2:{used_bytes:1000,limit_bytes:10000000000,remaining_bytes:9999999000,percent:0.01,status:'HEALTHY',source:'live_r2_bucket_scan',object_count:4,scan_complete:true},supabase:{used_bytes:10890387,limit_bytes:500000000,remaining_bytes:489109613,percent:2.18,status:'HEALTHY',source:'audited_snapshot',auth_users:17,auth_reachable:true,auth_reachability_source:'live_health_probe'}},customer_headroom:{safe_to_add_user_equivalents:323}};
let calls=0;
const window={addEventListener(){},ACMS_APP_BRIDGE:{async requestAIMaintainer(path,options){calls++;assert.equal(path,'/api/maintainer-storage-health');assert.equal(options.method,'GET');return new Response(JSON.stringify(payload),{status:200,headers:{'Content-Type':'application/json'}});}}};
const context={window,document,Response,console,Date,Number,String,Math,Object,Intl,setTimeout,clearTimeout};
vm.createContext(context);
vm.runInContext(source,context);
await context.window.ACMSSystemMaintainerStorageHealth.refresh();
let pass=0; const check=(c,m)=>{assert.ok(c,m);pass++;console.log(`PASS — ${m}`)};
check(calls===1,'refresh reaches canonical ACMS_APP_BRIDGE exactly once');
check(nodes.storageHealthOverallBadge.textContent==='HEALTHY','overall status renders from endpoint response');
check(nodes.storageHealthNeonValue.textContent.includes('33.9 MB')&&nodes.storageHealthNeonValue.textContent.includes('537 MB'),'Neon values render instead of dash placeholders');
check(nodes.storageHealthR2Meta.textContent.includes('4 objek'),'R2 object count renders');
check(nodes.storageHealthSupabaseMeta.textContent.includes('Auth audit 17')&&nodes.storageHealthSupabaseMeta.textContent.includes('online'),'Supabase telemetry renders');
check(nodes.storageHealthHeadroom.textContent.includes('+323'),'customer headroom renders');
check(!nodes.storageHealthGeneratedAt.textContent.startsWith('Gagal memuat'),'successful refresh does not show failure state');
console.log(`STORAGE-003A-R1 frontend runtime: ${pass}/${pass} PASS`);
