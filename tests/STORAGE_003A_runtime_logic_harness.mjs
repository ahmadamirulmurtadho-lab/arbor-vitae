import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const worker=fs.readFileSync(path.join(root,'worker/index.js'),'utf8');
const constStart=worker.indexOf('const STORAGE_HEALTH_WORK_PACKAGE = "STORAGE-003A";');
const constEnd=worker.indexOf('const PROVIDER_ACCOUNT_POLICY_VERSION');
const fnStart=worker.indexOf('function storageHealthStatus');
const fnEnd=worker.indexOf('async function handleMaintainerStatus');
assert.ok(constStart>=0&&constEnd>constStart&&fnStart>=0&&fnEnd>fnStart,'STORAGE-003A segments found');
const constants=worker.slice(constStart,constEnd);
const segment=worker.slice(fnStart,fnEnd);

function json(data,status=200){return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});}
function fail(code,message,status=400){return json({ok:false,error:{code,message}},status);}
function cleanBaseUrl(value){const raw=String(value||'').trim().replace(/\/$/,'');return /^https:\/\/[a-z0-9-]+\.supabase\.co$/i.test(raw)?raw:'';}
const FOUNDER='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
async function authorizedMaintainerUser(request){const id=request.headers.get('X-Test-User')||'';if(id!==FOUNDER)return {error:fail('FORBIDDEN','ONLY FOR ADMINISTRATOR.',403)};return {user:{id},token:'test'};}
class FakeR2{
  constructor(items=[]){this.items=items.map((x,i)=>({key:x.key||`k${i}`,size:Number(x.size)||0}));}
  async list({prefix='',limit=1000,cursor}={}){const arr=this.items.filter(x=>x.key.startsWith(prefix));const off=cursor?Number(cursor):0;const slice=arr.slice(off,off+limit);const next=off+slice.length;return {objects:slice,truncated:next<arr.length,cursor:next<arr.length?String(next):undefined};}
}
async function fakeFetch(url){const u=String(url);if(u.includes('/auth/v1/health'))return new Response('{}',{status:200});if(u.endsWith('/api/v2/projects/small-term-68708547'))return new Response(JSON.stringify({project:{name:'allahummabarik',synthetic_storage_size:40000000,branch_logical_size_limit_bytes:536870912,owner:{branches_limit:10}}}),{status:200});if(u.endsWith('/api/v2/projects/small-term-68708547/branches'))return new Response(JSON.stringify({branches:[{name:'production',primary:true,logical_size:40000000,current_state:'ready'},{name:'qa',primary:false,logical_size:1000000,current_state:'ready'}]}),{status:200});throw new Error('unexpected fetch '+u);}
const context={Response,Request,URL,AbortController,crypto,console,setTimeout,clearTimeout,fetch:fakeFetch,json,fail,cleanBaseUrl,authorizedMaintainerUser};
vm.createContext(context);
vm.runInContext(`${constants}\n${segment}\nglobalThis.__T={storageHealthStatus,publicStorageMetric,scanR2StorageHealth,readNeonStorageHealth,readSupabaseStorageHealth,estimateNeonCustomerHeadroom,handleMaintainerStorageHealth};`,context);
const T=context.__T;
let pass=0;const check=(cond,msg)=>{assert.ok(cond,msg);pass++;console.log(`PASS — ${msg}`);};
check(T.storageHealthStatus(12)==='HEALTHY','12% is HEALTHY');
check(T.storageHealthStatus(70)==='OBSERVE','70% is OBSERVE');
check(T.storageHealthStatus(85)==='WARNING','85% is WARNING');
check(T.storageHealthStatus(95)==='CRITICAL','95% is CRITICAL');
const metric=T.publicStorageMetric({used_bytes:25,limit_bytes:100});
check(metric.percent===25&&metric.remaining_bytes===75&&metric.status==='HEALTHY','metric calculator returns percent and remaining bytes');
const bucket=new FakeR2([{key:'a',size:100},{key:'b',size:250},{key:'__access/subscription/u1.json',size:50}]);
let r2=await T.scanR2StorageHealth({ACMS_USER_ASSETS:bucket});
check(r2.used_bytes===400&&r2.object_count===3&&r2.scan_complete===true,'R2 scan sums live object metadata');
const neon=await T.readNeonStorageHealth({});
check(neon.source==='audited_snapshot'&&neon.branches.used===3&&neon.branches.limit===10,'Neon falls back to audited snapshot without management secret');
const neonLive=await T.readNeonStorageHealth({ACMS_NEON_MANAGEMENT_API_KEY:'secret-test',ACMS_NEON_PROJECT_ID:'small-term-68708547'});
check(neonLive.source==='live_neon_management_api'&&neonLive.used_bytes===40000000&&neonLive.branches.used===2&&neonLive.branches.limit===10,'Neon live adapter uses server-side management telemetry when configured');
const supa=await T.readSupabaseStorageHealth({ACMS_SUPABASE_URL:'https://example.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'pk'});
check(supa.auth_reachable===true&&supa.auth_users===17&&supa.auth_users_source==='audited_snapshot','Supabase separates live reachability from audited usage');
const h=T.estimateNeonCustomerHeadroom(neon);
check(h.status==='PRELIMINARY'&&h.safe_to_add_user_equivalents>0&&h.target_utilization_percent===70,'headroom is preliminary and uses 70% safety target');
const origin='https://acms.test';
let resp=await T.handleMaintainerStorageHealth(new Request(`${origin}/api/maintainer-storage-health`,{headers:{'X-Test-User':'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb'}}),{ACMS_USER_ASSETS:bucket});
check(resp.status===403,'non-Administrator cannot read infrastructure telemetry');
resp=await T.handleMaintainerStorageHealth(new Request(`${origin}/api/maintainer-storage-health`,{headers:{'X-Test-User':FOUNDER}}),{ACMS_USER_ASSETS:bucket,ACMS_SUPABASE_URL:'https://example.supabase.co',ACMS_SUPABASE_PUBLISHABLE_KEY:'pk'});
const data=await resp.json();
check(resp.status===200&&data.ok&&data.read_only===true&&data.automatic_deletion===false,'Administrator receives read-only controller response');
check(data.providers.r2.used_bytes===400&&data.providers.neon.status==='HEALTHY'&&data.providers.supabase.status==='HEALTHY','controller aggregates all three provider surfaces');
check(data.privacy.aggregated_metadata_only===true&&data.privacy.transaction_contents_read===false,'controller exposes metadata without reading finance contents');
console.log(`STORAGE-003A runtime logic: ${pass}/${pass} PASS`);
