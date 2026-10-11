import assert from 'node:assert/strict';
import {test} from 'node:test';
import community from '../worker/thalamus-sources-045.json' with {type:'json'};
import previous from '../worker/thalamus-catalog-043.json' with {type:'json'};
import {defaultThalamusCatalog,cleanThalamusCatalog,readThalamusCatalog,saveThalamusCatalog,setThalamusFavorite,readThalamusFavorites} from '../worker/thalamus.js';

test('045 lists all 25 Linktree and 2 Drive sources once without removing prior resources',()=>{
 const catalog=defaultThalamusCatalog();
 assert.equal(community.length,27);assert.equal(new Set(community.map(item=>item.id)).size,27);
 assert.equal(community.filter(item=>item.platform==='Linktree').length,25);
 assert.equal(community.filter(item=>item.platform==='Google Drive').length,2);
 assert.equal(catalog.resources.length,117);assert.equal(catalog.resources.filter(item=>item.published).length,112);
 assert.equal(new Set(catalog.resources.map(item=>item.url)).size,117);
 for(const source of community){
  const matches=catalog.resources.filter(item=>item.id===source.id);assert.equal(matches.length,1,source.id);
  const resource=matches[0];assert.equal(resource.url,source.url);assert.equal(resource.published,true);
  assert.ok(resource.name.startsWith(source.platform+' - '));assert.ok(resource.name.includes(source.name));
  assert.equal(resource.opening_mode,'smart');
  if(source.id!=='bantu-maba'){
   assert.equal(resource.verified_at,null);assert.equal(resource.verification_status,'pending');
   assert.match(resource.verification_note,/belum diverifikasi/);
   assert.equal(resource.access,source.id==='linktree-mxgic-malfoy'?'login_required':'unverified');
  }
 }
 for(const resource of previous.resources)assert.equal(catalog.resources.find(item=>item.id===resource.id)?.url,resource.url);
 const restricted=catalog.resources.find(item=>item.id==='linktree-mxgic-malfoy');assert.match(restricted.description,/akun UNEJ/);
 for(const source of community.filter(item=>item.priority&&item.id!=='bantu-maba'))assert.equal(catalog.resources.find(item=>item.id===source.id).featured,true);
 assert.equal(catalog.resources.filter(item=>item.id==='bantu-maba').length,1);
});

test('045 seeding preserves curator state and favorite identity across repeated reads/saves',async()=>{
 const records=new Map(),store={get:async key=>records.has(key)?{text:async()=>records.get(key)}:null,put:async(key,value)=>records.set(key,String(value))};
 const user='10000000-0000-4000-8000-000000000001';
 await setThalamusFavorite(store,user,'bantu-maba',true);
 const base=defaultThalamusCatalog(),edited={...base,resources:base.resources.map(item=>item.id==='google-drive-medical-a'?{...item,published:false,name:'Google Drive - Koleksi Pilihan Kurator'}:item)};
 const saved=await saveThalamusCatalog(store,edited,'');const read=await readThalamusCatalog(store);
 assert.deepEqual(read,saved);assert.deepEqual(await readThalamusCatalog(store),read);
 assert.equal(read.resources.find(item=>item.id==='google-drive-medical-a').published,false);
 assert.equal(read.resources.find(item=>item.id==='google-drive-medical-a').name,'Google Drive - Koleksi Pilihan Kurator');
 assert.deepEqual((await readThalamusFavorites(store,user)).ids,['bantu-maba']);
});

test('045 publication exception is exact and cannot authorize unrelated URLs or IDs',()=>{
 const base=defaultThalamusCatalog(),source=base.resources.find(item=>item.id==='google-drive-medical-a');
 assert.throws(()=>cleanThalamusCatalog({...base,resources:[{...source,url:'https://unapproved.org/'}]}),/INVALID_VERIFICATION/);
 assert.throws(()=>cleanThalamusCatalog({...base,resources:[{...source,id:'unapproved-directory'}]}),/INVALID_VERIFICATION/);
 const unrelated=base.resources.find(item=>item.id==='th-023');
 assert.throws(()=>cleanThalamusCatalog({...base,resources:[{...unrelated,published:true}]}),/INVALID_VERIFICATION/);
 assert.equal(base.browsing.embedded_urls.some(url=>new URL(url).hostname==='drive.google.com'),false);
});
