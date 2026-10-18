import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
import {webcrypto} from 'node:crypto';
import {sharedFolderUrl,connectSharedFolder,scanSharedFolder,listSharedFolder,sharedBookSource} from '../worker/learning-shared-cloud.js';
import {registry} from '../worker/connector/registry.js';
const actor='20000000-0000-4000-8000-000000000002',other='30000000-0000-4000-8000-000000000003';
const source='https://1drv.ms/f/s!folder';
function bucket(){const rows=new Map();let revision=0;return {rows,async get(k){const v=rows.get(k);return v?{etag:v.etag,json:async()=>JSON.parse(v.value)}:null;},async put(k,value,options){const prior=rows.get(k);if(options.onlyIf.etagDoesNotMatch==='*'&&prior)return null;if(options.onlyIf.etagMatches&&options.onlyIf.etagMatches!==prior?.etag)return null;const etag=String(++revision);rows.set(k,{value,etag});return{etag};}};}
const connect=async b=>(await connectSharedFolder(b,actor,source)).connection.connection_id;
test('recognizes supported folder shapes and rejects SSRF, files, credential-bearing and spoofed URLs',()=>{
 for(const url of [source,'https://tenant.sharepoint.com/:f:/s/books/ABC','https://drive.google.com/drive/folders/abc_123','https://onedrive.live.com/?id=123'])assert.ok(sharedFolderUrl(url));
 for(const url of ['http://1drv.ms/f/abc','https://1drv.ms.evil.test/f/x','https://127.0.0.1/f/x','https://tenant.sharepoint.com/:b:/s/a/x','https://u:p@1drv.ms/f/a','https://1drv.ms/f/a?access_token=secret'])assert.throws(()=>sharedFolderUrl(url));
});
test('connections are account-bound, idempotent and return no sharing URL',async()=>{
 const b=bucket(),id=await connect(b);assert.equal(await connect(b),id);assert.equal(b.rows.size,1);
 await assert.rejects(()=>listSharedFolder(b,other,id),e=>e.code==='CLOUD_CONNECTION_NOT_FOUND');
 assert.ok(!JSON.stringify(await listSharedFolder(b,actor,id)).includes('1drv.ms'));
});
test('bounded recursive discovery strips temporary URLs, paginates and never follows provider redirects',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);const b=bucket(),id=await connect(b);let calls=0;
 globalThis.fetch=async (url,options)=>{assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,undefined);assert.equal(new URL(url).hostname,'api.onedrive.com');calls++;return Response.json({value:calls===1?[{id:'child',name:'Nested',folder:{}},{id:'pdf',name:'Medicine.pdf',file:{},size:12,webUrl:'https://tenant.sharepoint.com/books/Medicine.pdf','@microsoft.graph.downloadUrl':'https://secret.test/temp?token=secret'}]:[{id:'pdf2',name:'Anatomy.pdf',file:{},webUrl:'https://1drv.ms/b/s!file'}]});};
 assert.equal((await scanSharedFolder(b,actor,id)).connection.status,'pending');
 assert.equal((await scanSharedFolder(b,actor,id)).connection.status,'complete');
 const result=await listSharedFolder(b,actor,id);assert.equal(result.items.length,2);assert.ok(!JSON.stringify(result).includes('https://'));assert.ok(!JSON.stringify([...b.rows]).includes('secret.test'));
 assert.equal(await sharedBookSource(b,actor,id,'pdf'),'https://tenant.sharepoint.com/books/Medicine.pdf');
 await assert.rejects(()=>sharedBookSource(b,other,id,'pdf'));
});
test('invalid provider pagination is rejected without persisting or fetching the unsafe destination',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);const b=bucket(),id=await connect(b);
 globalThis.fetch=async()=>Response.json({value:[],'@odata.nextLink':'https://169.254.169.254/credentials'});
 await assert.rejects(()=>scanSharedFolder(b,actor,id),e=>e.code==='CLOUD_PAGINATION_INVALID');assert.equal((await listSharedFolder(b,actor,id)).connection.scanned_pages,0);
});
test('source failures and unsupported authenticated providers are honest and retain entries',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);const b=bucket(),id=await connect(b);
 for(const [status,expected] of [[401,'authentication_required'],[403,'authentication_required'],[404,'source_removed'],[429,'temporarily_unavailable']]){globalThis.fetch=async()=>new Response(null,{status});assert.equal((await scanSharedFolder(b,actor,id)).connection.status,expected);}
 const sp=(await connectSharedFolder(b,actor,'https://tenant.sharepoint.com/:f:/s/books/ABC')).connection.connection_id;
 globalThis.fetch=async()=>assert.fail('No anonymous fetch to a protected provider');assert.equal((await scanSharedFolder(b,actor,sp)).connection.status,'authentication_required');assert.equal((await listSharedFolder(b,actor,id)).connection.discovered,0);
});
test('native gateway applies auth, activation, consent and explicit catalog distribution rights; links use native handler',async()=>{
 let logged=true,active=true,consent=true,creates=0;
 const b=bucket(),id=await connect(b);
 b.rows.get([...b.rows.keys()][0]).value=JSON.stringify({...JSON.parse(b.rows.get([...b.rows.keys()][0]).value),items:[{id:'pdf',original_url:'https://1drv.ms/b/s!book'}]});
 const fail=(code,message,status)=>Response.json({error:{code,message}},{status});
 const context=vm.createContext({Request,URL,console,connectSharedFolder,scanSharedFolder,listSharedFolder,sharedBookSource,
  sameOriginAllowed:r=>r.headers.get('Origin')==='https://arbor.test',authenticatedRequestUser:async()=>logged?{user:{id:actor}}:{error:fail('AUTH','',401)},resolveAuthenticatedAccess:async()=>({allowed:active}),readGeneralConsentForLibrary:async()=>consent,readBoundedJson:r=>r.json(),json:(v,s,h)=>Response.json(v,{status:s,headers:h}),fail,
  handleEncephalonContribution:async r=>{creates++;const data=await r.json();assert.equal(data.source,'https://1drv.ms/b/s!book');assert.equal(data.title,'Medicine');return Response.json({ok:true,book:{id:'native-book'}},{status:201});}});
 const code=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8'),start=code.indexOf('async function handleSharedCloudFolder('),end=code.indexOf('\nasync function ',start+1);vm.runInContext(code.slice(start,end),context);
 const run=(body,origin='https://arbor.test')=>context.handleSharedCloudFolder(new Request('https://arbor.test/api/learning/library/shared-cloud-folders',{method:'POST',headers:{Origin:origin,'Content-Type':'application/json'},body:JSON.stringify(body)}),{ACMS_USER_ASSETS:b,AV_SHARED_CLOUD_ENABLED:'true'});
 logged=false;assert.equal((await run({action:'list'})).status,401);logged=true;active=false;assert.equal((await run({action:'list'})).status,403);active=true;consent=false;assert.equal((await run({action:'list'})).status,403);consent=true;assert.equal((await run({},'https://evil.test')).status,403);
 const args={action:'link',connection_id:id,item_id:'pdf',metadata:{title:'Medicine'}};assert.equal((await run(args)).status,403);assert.equal(creates,0);assert.equal((await run({...args,catalog_distribution_authorized:true})).status,201);assert.equal(creates,1);
});
test('MCP descriptors validate input, enforce scopes and do not claim unavailable managed import',()=>{
 for(const name of ['arbor_connect_shared_cloud_folder','arbor_list_shared_folder','arbor_scan_shared_folder_recursive','arbor_link_cloud_book','arbor_verify_linked_pdf','arbor_get_shared_folder_job_status']){const tool=registry.get(name);assert.ok(tool);assert.equal(tool.path,'/api/learning/library/shared-cloud-folders');assert.equal(tool.inputValidator({user_id:other}),false);}
 assert.equal(registry.get('arbor_link_cloud_book').scope,'learning:write');assert.equal(registry.has('arbor_import_cloud_book'),false);
});
test('concurrent scan state updates cannot silently overwrite one another',async t=>{
 const original=globalThis.fetch;t.after(()=>globalThis.fetch=original);const b=bucket(),id=await connect(b);let arrivals=0,release;const gate=new Promise(r=>release=r);
 globalThis.fetch=async()=>{if(++arrivals===2)release();await gate;return Response.json({value:[]});};
 const results=await Promise.allSettled([scanSharedFolder(b,actor,id),scanSharedFolder(b,actor,id)]);
 assert.equal(results.filter(x=>x.status==='fulfilled').length,1);assert.equal(results.find(x=>x.status==='rejected').reason.code,'CLOUD_SCAN_CONFLICT');assert.equal((await listSharedFolder(b,actor,id)).connection.scanned_pages,1);
});
test('new source surface is disabled by default and tools carry an explicit feature gate',async()=>{
 const code=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8'),start=code.indexOf('async function handleSharedCloudFolder('),end=code.indexOf('\nasync function ',start+1);
 const context=vm.createContext({fail:(code,message,status)=>Response.json({error:{code}},{status})});vm.runInContext(code.slice(start,end),context);
 assert.equal((await context.handleSharedCloudFolder({},{})).status,503);
 for(const tool of registry.values())if(tool.path==='/api/learning/library/shared-cloud-folders')assert.equal(tool.featureFlag,'AV_SHARED_CLOUD_ENABLED');
});
