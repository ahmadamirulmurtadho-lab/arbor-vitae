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
  assert.equal(first.resources.length,117);
  assert.equal(first.resources.filter(x=>x.published).length,112);
  const legacy=first.resources.filter(x=>["esc-chat","asco-guidelines-assistant","eano-guidelines","ean-guidelines"].includes(x.id));
  assert.deepEqual(legacy.map(item=>item.id),["esc-chat","asco-guidelines-assistant","eano-guidelines","ean-guidelines"]);
  assert.equal(legacy.every(item=>item.published&&item.opening_mode==="smart"&&item.verified_at==="2026-10-10"),true);
  assert.equal(legacy[0].access,"login_required");
  assert.equal(legacy[1].access,"membership_required");
  assert.equal(legacy[2].access,"access_varies");
  assert.equal(legacy[3].access,"access_varies");
  assert.deepEqual(legacy.map(item=>new URL(item.url).hostname),["www.escardio.org","www.asco.org","www.eano.eu","www.ean.org"]);
});

test("catalog updates retain seed identity and do not touch favorites",async()=>{
  const store=bucket(),base=defaultThalamusCatalog();
  const saved=await saveThalamusCatalog(store,{categories:base.categories,resources:base.resources},"");
  await setThalamusFavorite(store,USER_A,"esc-chat",true);
  assert.equal(saved.resources.length,117);
  const edited={...saved,resources:saved.resources.map(item=>item.id==="esc-chat"?{...item,published:false}:item)};
  const updated=await saveThalamusCatalog(store,edited,saved.revision);
  assert.equal(updated.resources.find(item=>item.id==="esc-chat").published,false);
  assert.equal((await readThalamusCatalog(store)).resources.length,117);
  assert.deepEqual((await readThalamusFavorites(store,USER_A)).ids,["esc-chat"]);
  await assert.rejects(()=>saveThalamusCatalog(store,edited,saved.revision),/CATALOG_CONFLICT/);
});

test("Linktree title is explicit for new and existing catalogs without replacing IDs or curator edits",async()=>{
  const base=defaultThalamusCatalog(),resource=base.resources.find(item=>item.id==="bantu-maba");
  assert.equal(resource.name,"Linktree - Adam Alauddin (Bantu Maba)");
  const legacy={...base,resources:base.resources.map(item=>item.id==="bantu-maba"?{...item,name:"Bantu Maba",published:false}:item)};
  const migrated=cleanThalamusCatalog(legacy,{seedMissing:true});
  const updated=migrated.resources.find(item=>item.id==="bantu-maba");
  assert.equal(updated.name,"Linktree - Adam Alauddin (Bantu Maba)");
  assert.equal(updated.published,false);
  assert.equal(updated.url,resource.url);
  assert.equal(migrated.resources.length,base.resources.length);
  assert.deepEqual(cleanThalamusCatalog(migrated,{seedMissing:true}),migrated);
  const custom={...base,resources:base.resources.map(item=>item.id==="bantu-maba"?{...item,name:"Linktree - Materi Pilihan Kurator"}:item)};
  assert.equal(cleanThalamusCatalog(custom,{seedMissing:true}).resources.find(item=>item.id==="bantu-maba").name,"Linktree - Materi Pilihan Kurator");
  const store=bucket();await setThalamusFavorite(store,USER_A,"bantu-maba",true);
  await saveThalamusCatalog(store,legacy,"");
  assert.deepEqual((await readThalamusFavorites(store,USER_A)).ids,["bantu-maba"]);
});

test("catalog categories are configurable while duplicate or unsafe records fail",()=>{
  const base=defaultThalamusCatalog();
  const categories=[...base.categories,{id:"custom-subject",name:"Infectious Disease",order:50}];
  const resources=[...base.resources,{...base.resources[0],id:"new-reference",category_id:"custom-subject",name:"New reference",order:50}];
  assert.equal(cleanThalamusCatalog({categories,resources}).resources.length,118);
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

test("042 migration preserves edits, unpublished state, favorites and verification history, and seeds idempotently",async()=>{
  const {readFile}=await import("node:fs/promises");
  const baseline=JSON.parse(await readFile(new URL("./fixtures/thalamus-041-catalog.json",import.meta.url),"utf8"));
  baseline.resources[0].description="Administrator editorial change";baseline.resources[0].published=false;
  baseline.resources[0].verification_history=[{date:"2026-10-09",url:baseline.resources[0].url,status:"verified",method:"previous-review"}];
  const migrated=cleanThalamusCatalog(baseline,{seedMissing:true}),again=cleanThalamusCatalog(migrated,{seedMissing:true});
  assert.deepEqual(migrated,again);assert.equal(migrated.resources.length,117);
  assert.equal(migrated.resources.find(x=>x.id==="esc-chat").description,"Administrator editorial change");
  assert.equal(migrated.resources.find(x=>x.id==="esc-chat").published,false);
  assert.equal(migrated.resources.find(x=>x.id==="esc-chat").verification_history[0].method,"previous-review");
  assert.equal(migrated.resources.find(x=>x.id==="eano-guidelines").url,"https://www.eano.eu/");
  const custom={...defaultThalamusCatalog().resources.find(x=>x.id==="th-001"),id:"custom-ministry",url:"https://www.kemkes.go.id/",candidate_ids:[]};
  const deduped=cleanThalamusCatalog({categories:migrated.categories,resources:[custom]},{seedMissing:true});
  assert.equal(deduped.resources.filter(x=>x.url===custom.url).length,1);
  assert.deepEqual(deduped.resources.find(x=>x.id==="custom-ministry").candidate_ids,["th-001"]);
  assert.equal(new Set(migrated.resources.flatMap(x=>x.candidate_ids)).size,61);
});

test("Pending resources can be published while preserving honest verification status and all groups",()=>{
 const c=defaultThalamusCatalog();assert.equal(new Set(c.resources.map(x=>x.group_id)).size,12);
 assert.equal(c.resources.some(x=>x.jurisdiction==="Indonesia"),true);
 const pending=c.resources.find(x=>x.verification_status==="pending");
 const saved=cleanThalamusCatalog({...c,resources:[{...pending,published:true}]});
 const item=saved.resources.find(x=>x.id===pending.id);assert.equal(item.published,true);assert.equal(item.verification_status,"pending");assert.equal(item.verified_at,null);
});

test("existing published metadata remains readable without inventing verification",async()=>{
 const store=bucket(),c=defaultThalamusCatalog();
 const legacy={...c.resources[0],id:"legacy-custom",verification_status:"pending",verified_at:null,candidate_ids:[]};
 store.items.set("__learning/thalamus/catalog.json",JSON.stringify({...c,resources:[legacy]}));
 const read=await readThalamusCatalog(store);assert.equal(read.resources.find(x=>x.id==="legacy-custom").published,true);
 assert.equal(read.resources.find(x=>x.id==="legacy-custom").verified_at,null);
 await saveThalamusCatalog(store,read,"");
 assert.equal((await readThalamusCatalog(store)).resources.find(x=>x.id==="legacy-custom").verification_status,"pending");
});
