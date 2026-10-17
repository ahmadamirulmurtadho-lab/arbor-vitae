import assert from "node:assert/strict";
import {test} from "node:test";
import worker from "../worker/index.js";
import {acceptLearningConsent,learningConsentDocument} from '../worker/learning-consent.js';
import community from '../worker/thalamus-sources-045.json' with {type:'json'};

const FOUNDER="10000000-0000-4000-8000-000000000001";
const USER="20000000-0000-4000-8000-000000000002";
const OTHER="30000000-0000-4000-8000-000000000003";
function bucket(){
  const records=new Map();
  return {records,async get(key){const value=records.get(key);return value===undefined?null:{text:async()=>value};},async put(key,value){records.set(key,String(value));}};
}
const store=bucket();
const env={ACMS_SUPABASE_URL:"https://auth-fixture.supabase.co",ACMS_SUPABASE_PUBLISHABLE_KEY:"fixture",ACMS_FOUNDER_USER_ID:FOUNDER,ACMS_USER_ASSETS:store};
const consentDocument=await learningConsentDocument();
for(const actor of [FOUNDER,USER,OTHER])await acceptLearningConsent(store,actor,{version:consentDocument.version,content_hash:consentDocument.content_hash,entry_point:'thalamus',affirmations:{C1:true,C2:true,C3:true,C4:true}});
const originalFetch=globalThis.fetch;
globalThis.fetch=async(url,options)=>{
  if(!String(url).endsWith("/auth/v1/user"))throw new Error("unexpected upstream");
  const token=String(options?.headers?.Authorization||"").replace(/^Bearer /,"");
  const id=token==="founder"?FOUNDER:token==="user"?USER:token==="other"?OTHER:"";
  return id?Response.json({id,email:"fixture@example.org",created_at:"2020-01-01T00:00:00Z"}):new Response("",{status:401});
};
function call(path,token,{method="GET",body=null,origin="https://reader.test"}={}){
  const headers={Origin:origin};if(token)headers.Authorization=`Bearer ${token}`;
  if(body!==null)headers["Content-Type"]="application/json";
  const request=new Request("https://reader.test"+path,{method,headers,body:body===null?undefined:JSON.stringify(body)});
  return worker.fetch(request,env,{});
}

test("anonymous access is rejected; published catalog retains verification disclosures",async()=>{
  assert.equal((await call("/api/learning/thalamus/catalog",null)).status,401);
  const response=await call("/api/learning/thalamus/catalog","user");
  assert.equal(response.status,200);
  const data=await response.json();
  assert.equal(data.can_manage,false);
  assert.equal(data.catalog.resources.length,112);
  assert.equal(data.catalog.resources.every(x=>x.published&&(x.verification_status==="verified"||x.verification_status==="pending"&&(x.id==="libgen"&&x.access==="unverified"||community.some(source=>source.id===x.id&&source.url===x.url)&&["unverified","login_required"].includes(x.access)))),true);
  assert.match(data.catalog.resources.find(x=>x.id==="libgen").verification_note,/Shadow library/);
  assert.equal(data.catalog.resources.some(x=>x.id==="th-023"),false);
});

test("ordinary users cannot curate, and cross-origin mutation is rejected",async()=>{
  const catalog=(await (await call("/api/learning/thalamus/catalog","founder")).json()).catalog;
  assert.equal((await call("/api/learning/thalamus/catalog","user",{method:"POST",body:{catalog,expected_revision:""}})).status,403);
  assert.equal((await call("/api/learning/thalamus/favorites","user",{method:"POST",body:{id:"esc-chat",favorite:true},origin:"https://foreign.test"})).status,403);
});

test("favorites are scoped to the authenticated user and hidden across accounts",async()=>{
  const saved=await call("/api/learning/thalamus/favorites","user",{method:"POST",body:{id:"esc-chat",favorite:true}});
  assert.equal(saved.status,200);
  const mine=await (await call("/api/learning/thalamus/favorites","user")).json();
  const other=await (await call("/api/learning/thalamus/favorites","other")).json();
  assert.deepEqual(mine.favorites.ids,["esc-chat"]);
  assert.deepEqual(other.favorites.ids,[]);
  assert.equal(JSON.stringify(other).includes(USER),false);
});

test("founder can curate with an audit entry while unpublished resources disappear from user catalog",async()=>{
  const before=(await (await call("/api/learning/thalamus/catalog","founder")).json()).catalog;
  const next={...before,resources:before.resources.map(item=>item.id==="esc-chat"?{...item,published:false}:item)};
  const saved=await call("/api/learning/thalamus/catalog","founder",{method:"POST",body:{catalog:next,expected_revision:before.revision||""}});
  assert.equal(saved.status,200);
  const publicCatalog=(await (await call("/api/learning/thalamus/catalog","user")).json()).catalog;
  assert.equal(publicCatalog.resources.some(item=>item.id==="esc-chat"),false);
  assert.equal([...store.records.keys()].some(key=>key.startsWith("__system_maintainer/audit/thalamus/")),true);
});

process.on("exit",()=>{globalThis.fetch=originalFetch;});

test("043 internal viewer only accepts exact approved destinations with an isolated strict policy",async()=>{
  const {defaultThalamusCatalog}=await import("../worker/thalamus.js");
  const approved=defaultThalamusCatalog().browsing.embedded_urls;
  assert.ok(approved.length>0);
  const url=approved.find(x=>x==='https://cvphysiology.com/');assert.ok(url);
  const response=await call('/api/learning/thalamus/viewer?url='+encodeURIComponent(url),null);
  assert.equal(response.status,200);
  const csp=response.headers.get('Content-Security-Policy');
  assert.ok(csp.includes("script-src 'none'"));assert.ok(csp.includes("frame-src https://cvphysiology.com;"));
  assert.ok(csp.includes("frame-ancestors 'self'"));assert.ok(!/unsafe-eval|unsafe-inline|\*/.test(csp));
  assert.equal(response.headers.get('Referrer-Policy'),'no-referrer');
  assert.ok((await response.text()).includes('sandbox="allow-scripts allow-same-origin allow-forms"'));
  for(const unsafe of ['javascript:alert(1)','https://127.0.0.1/','https://user:pass@cvphysiology.com/','https://cvphysiology.com/?redirect=https://foreign.test/','https://unapproved.org/'])
    assert.equal((await call('/api/learning/thalamus/viewer?url='+encodeURIComponent(unsafe),null)).status,400);
});

test("server publishes a pending link without inventing verification",async()=>{
 const current=(await (await call("/api/learning/thalamus/catalog","founder")).json()).catalog;
 const next={...current,resources:current.resources.map(x=>x.id==="th-023"?{...x,published:true}:x)};
 const response=await call("/api/learning/thalamus/catalog","founder",{method:"POST",body:{catalog:next,expected_revision:current.revision||""}});assert.equal(response.status,200);
 const item=(await response.json()).catalog.resources.find(x=>x.id==="th-023");assert.equal(item.published,true);assert.equal(item.verification_status,"pending");assert.equal(item.verified_at,null);
});
