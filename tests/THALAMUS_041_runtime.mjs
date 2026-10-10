import assert from "node:assert/strict";
import {test} from "node:test";
import {
  defaultThalamusCatalog,cleanThalamusCatalog,validateThalamusUrl,readThalamusCatalog,
  saveThalamusCatalog,readThalamusFavorites,setThalamusFavorite,auditThalamusCatalog
} from "../worker/thalamus.js";

function bucket(){
  const items=new Map();
  return {items,async get(key){const value=items.get(key);return value===undefined?null:{text:async()=>value};},async put(key,value){items.set(key,String(value));}};
}
const USER_A="10000000-0000-4000-8000-000000000001";
const USER_B="20000000-0000-4000-8000-000000000002";

test("the four approved official resources are published once with stable IDs and access labels",async()=>{
  const store=bucket(),first=await readThalamusCatalog(store),second=await readThalamusCatalog(store);
  assert.deepEqual(first,second);
  assert.deepEqual(first.resources.map(item=>item.id),["esc-chat","asco-guidelines-assistant","eano-guidelines","ean-guidelines"]);
  assert.equal(first.resources.every(item=>item.published&&item.opening_mode==="smart"&&item.verified_at==="2026-10-10"),true);
  assert.equal(first.resources[0].access,"login_required");
  assert.equal(first.resources[1].access,"membership_required");
  assert.equal(first.resources[2].access,"access_varies");
  assert.equal(first.resources[3].access,"access_varies");
  assert.deepEqual(first.resources.map(item=>new URL(item.url).hostname),["www.escardio.org","www.asco.org","www.eano.eu","www.ean.org"]);
});

test("catalog updates retain seed identity and do not touch favorites",async()=>{
  const store=bucket(),base=defaultThalamusCatalog();
  const saved=await saveThalamusCatalog(store,{categories:base.categories,resources:base.resources},"");
  await setThalamusFavorite(store,USER_A,"esc-chat",true);
  assert.equal(saved.resources.length,4);
  const edited={...saved,resources:saved.resources.map(item=>item.id==="esc-chat"?{...item,published:false}:item)};
  const updated=await saveThalamusCatalog(store,edited,saved.revision);
  assert.equal(updated.resources.find(item=>item.id==="esc-chat").published,false);
  assert.equal((await readThalamusCatalog(store)).resources.length,4);
  assert.deepEqual((await readThalamusFavorites(store,USER_A)).ids,["esc-chat"]);
  await assert.rejects(()=>saveThalamusCatalog(store,edited,saved.revision),/CATALOG_CONFLICT/);
});

test("catalog categories are configurable while duplicate or unsafe records fail",()=>{
  const base=defaultThalamusCatalog();
  const categories=[...base.categories,{id:"infectious-disease",name:"Infectious Disease",order:50}];
  const resources=[...base.resources,{...base.resources[0],id:"new-reference",category_id:"infectious-disease",name:"New reference",order:50}];
  assert.equal(cleanThalamusCatalog({categories,resources}).resources.length,5);
  assert.throws(()=>cleanThalamusCatalog({categories,resources:[...resources,resources[0]]}),/DUPLICATE_RESOURCE/);
  assert.throws(()=>cleanThalamusCatalog({categories:base.categories,resources}),/INVALID_CATEGORY/);
});

test("URL validation rejects credentials, non-HTTPS, private hosts, IPs and fragments",()=>{
  for(const value of ["http://www.ean.org/","javascript:alert(1)","https://user:pass@www.ean.org/","https://localhost/","https://127.0.0.1/","https://example.local/","https://www.ean.org/#fragment"])
    assert.throws(()=>validateThalamusUrl(value),/INVALID_URL/);
  assert.equal(validateThalamusUrl("https://www.ean.org/research/ean-guidelines"),"https://www.ean.org/research/ean-guidelines");
});

test("server favorites remain isolated by authenticated user and can be removed",async()=>{
  const store=bucket();
  await setThalamusFavorite(store,USER_A,"eano-guidelines",true);
  assert.deepEqual((await readThalamusFavorites(store,USER_A)).ids,["eano-guidelines"]);
  assert.deepEqual((await readThalamusFavorites(store,USER_B)).ids,[]);
  await setThalamusFavorite(store,USER_A,"eano-guidelines",false);
  assert.deepEqual((await readThalamusFavorites(store,USER_A)).ids,[]);
  await assert.rejects(()=>setThalamusFavorite(store,"../other","esc-chat",true),/INVALID_USER/);
});

test("audit record omits raw actor ID and source URL",async()=>{
  const store=bucket();
  await auditThalamusCatalog(store,{actorId:USER_A,action:"SAVE_CATALOG"});
  const audit=[...store.items.values()][0];
  assert.equal(audit.includes(USER_A),false);
  assert.equal(audit.includes("https://"),false);
  assert.equal(JSON.parse(audit).action,"SAVE_CATALOG");
});
