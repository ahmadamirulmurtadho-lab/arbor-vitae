import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {microsoftFileUrl} from '../worker/learning-library-microsoft.js';
import {validateLibrarySourceInput,writeLibrarySource,readLibrarySource,proxyLibraryPdf} from '../worker/learning-library-source.js';
import {readLibraryFavorites,setLibraryFavorite} from '../worker/learning-library-favorites.js';
import {learningReview,learningTools} from '../worker/connector/learning-definitions.js';
const book='10000000-0000-4000-8000-000000000001',user='20000000-0000-4000-8000-000000000002';
const pdf=new TextEncoder().encode('%PDF-1.7\n'+('valid test bytes\n'.repeat(600)));
const url='https://1drv.ms/b/s!TestAuthorizedFile';
test('Microsoft accepts individual sharing links and rejects folders, spoofed hosts, secrets and temporary URLs',()=>{
  for(const value of [url,'https://onedrive.live.com/?id=ABC&authkey=!share','https://tenant-my.sharepoint.com/:b:/g/personal/person/Etest','https://tenant.sharepoint.com/sites/library/book.pdf'])assert.ok(microsoftFileUrl(value),value);
  for(const value of ['https://1drv.ms/f/folder','https://tenant.sharepoint.com/:f:/g/folder','https://tenant.sharepoint.com/sites/a/Forms/AllItems.aspx?id=abc','http://1drv.ms/b/test','https://onedrive.live.com.evil.test/?id=a','https://sharepoint.com.evil.test/file.pdf','https://evil@tenant.sharepoint.com/file.pdf','https://tenant.sharepoint.com:8443/file.pdf','https://tenant.sharepoint.com/file.pdf?access_token=secret','https://public.files.1drv.com/temp.pdf?sig=abc','https://127.0.0.1/file.pdf'])assert.equal(microsoftFileUrl(value),null,value);
});
test('Microsoft source import preserves original sharing link, re-resolves on read and streams real byte ranges',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});let resolves=0;
  globalThis.fetch=async(value,options)=>{
    const u=new URL(value);assert.equal(options.redirect,'manual');assert.equal(options.headers.Authorization,undefined);assert.equal(options.headers.Cookie,undefined);
    if(u.hostname==='1drv.ms'){resolves++;return new Response(null,{status:302,headers:{Location:'https://public.files.1drv.com/temp.pdf?temp=one'}});}
    const match=options.headers.Range?.match(/^bytes=(\d+)-(\d+)$/),start=match?Number(match[1]):0,end=match?Math.min(Number(match[2]),pdf.length-1):pdf.length-1;
    return new Response(pdf.slice(start,end+1),{status:match?206:200,headers:{'Content-Type':'application/pdf','Content-Length':String(end-start+1),...(match?{'Content-Range':`bytes ${start}-${end}/${pdf.length}`}:{})}});
  };
  const records=new Map(),env={ACMS_USER_ASSETS:{put:async(key,value)=>{records.set(key,value);return{etag:'v1'};},get:async key=>records.has(key)?{text:async()=>records.get(key)}:null}};
  await writeLibrarySource(env,{bookId:book,sourceInput:url,actorUserId:user});
  const source=await readLibrarySource(env,book);assert.equal(source.provider,'microsoft_drive');assert.equal(source.locator,url);
  const response=await proxyLibraryPdf(new Request('https://arbor.test/pdf',{headers:{Range:'bytes=0-1023'}}),source,env);
  assert.equal(response.status,206);assert.equal(response.headers.get('Content-Type'),'application/pdf');assert.deepEqual(new Uint8Array(await response.arrayBuffer()),pdf.slice(0,1024));assert.equal(resolves,2);
  const second=await proxyLibraryPdf(new Request('https://arbor.test/pdf',{headers:{Range:'bytes=2048-4095'}}),source,env);assert.deepEqual(new Uint8Array(await second.arrayBuffer()),pdf.slice(2048,4096));
  await assert.rejects(()=>proxyLibraryPdf(new Request('https://arbor.test/pdf',{headers:{Range:'bytes=0-1,3-4'}}),source,env),error=>error.status===416);
});
test('Microsoft rejects untrusted redirects, login HTML, false MIME/signatures and ignored ranges',async t=>{
  const original=globalThis.fetch;t.after(()=>{globalThis.fetch=original;});
  for(const target of ['https://login.live.com/login','https://169.254.169.254/secret','https://evil.test/file.pdf']){
    globalThis.fetch=async()=>new Response(null,{status:302,headers:{Location:target}});
    await assert.rejects(()=>validateLibrarySourceInput(url),error=>error.code==='LIBRARY_SOURCE_REDIRECT_INVALID');
  }
  for(const type of ['text/html','application/pdf']){
    globalThis.fetch=async()=>new Response('<html>Sign in</html>',{headers:{'Content-Type':type,'Content-Length':'20'}});
    await assert.rejects(()=>validateLibrarySourceInput(url),error=>error.code==='LIBRARY_SOURCE_TYPE_INVALID');
  }
  globalThis.fetch=async()=>new Response(pdf,{headers:{'Content-Type':'application/pdf','Content-Length':String(pdf.length)}});
  await assert.rejects(()=>proxyLibraryPdf(new Request('https://arbor.test/pdf',{headers:{Range:'bytes=1-3'}}),{provider:'microsoft_drive',locator:url,total_bytes:pdf.length},{}),error=>error.code==='LIBRARY_RANGE_UNAVAILABLE');
});
test('Favorites isolate accounts and per-book concurrent writes; duplicate edition blocks connector create',async()=>{
  const records=new Map(),bucket={put:async(k,v)=>records.set(k,v),delete:async k=>records.delete(k),list:async({prefix})=>({objects:[...records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false})};
  await Promise.all([setLibraryFavorite(bucket,user,book,true),setLibraryFavorite(bucket,user,user,true)]);
  assert.equal((await readLibraryFavorites(bucket,user)).ids.length,2);assert.deepEqual((await readLibraryFavorites(bucket,book)).ids,[]);
  await setLibraryFavorite(bucket,user,book,false);assert.deepEqual((await readLibraryFavorites(bucket,user)).ids,[user]);
  assert.throws(()=>learningReview({group:'library-create'},{metadata:{title:' Clinical  Medicine ',edition:'2'}},{books:[{title:'Clinical Medicine',edition:'2'}]}),error=>error.message==='LIBRARY_DUPLICATE_EDITION');
  assert.doesNotThrow(()=>learningReview({group:'library-create'},{metadata:{title:'Clinical Medicine',edition:'3'}},{books:[{title:'Clinical Medicine',edition:'2'}]}));
});
test('Existing contributor import tool keeps its name, scope, optional metadata and native ownership path',()=>{
  const tool=learningTools.find(tool=>tool.name==='arbor_add_book_from_drive');
  assert.equal(tool.scope,'learning:write');assert.equal(tool.path,'/api/learning/library/books');assert.deepEqual(tool.inputSchema.required,['source','request_id']);
  assert.deepEqual(tool.payload({source:url}),{title:'Buku PDF (judul belum diverifikasi)',source:url});
  assert.match(tool.description,/OneDrive/);assert.match(tool.description,/SharePoint/);assert.match(tool.description,/once per individual file/);
});
test('Native favorites endpoint enforces authentication, activation, consent, visibility and same-origin writes',async()=>{
  let actor=user,active=true,consent=true,visible=true,writes=0;
  const records=new Map(),bucket={put:async(k,v)=>{writes++;records.set(k,v);},delete:async k=>{writes++;records.delete(k);},list:async({prefix})=>({objects:[...records.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key})),truncated:false})};
  const fail=(code,message,status)=>Response.json({ok:false,error:{code,message}},{status});
  const context=vm.createContext({Response,Request,console,readLibraryFavorites,setLibraryFavorite,cleanLibraryBookId:value=>/^[0-9a-f-]{36}$/.test(value||'')?value:'',readBoundedJson:request=>request.json(),json:(value,status,headers)=>Response.json(value,{status,headers}),fail,
    authenticatedRequestUser:async()=>actor?{user:{id:actor}}:{error:fail('AUTH_REQUIRED','Login',401)},resolveAuthenticatedAccess:async()=>({allowed:active}),readGeneralConsentForLibrary:async()=>consent,
    sameOriginAllowed:request=>request.headers.get('Origin')==='https://arbor.test',requireVisibleLearningLibraryBook:async()=>visible?{user:{id:actor}}:{error:fail('LIBRARY_FORBIDDEN','Denied',403)}});
  const source=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8'),start=source.indexOf('async function handleLearningLibraryFavorites('),end=source.indexOf('\nasync function ',start+1);
  vm.runInContext(source.slice(start,end),context);
  const run=(method='GET',origin='https://arbor.test')=>context.handleLearningLibraryFavorites(new Request('https://arbor.test/api/learning/library/favorites',{method,headers:{Origin:origin,'Content-Type':'application/json'},...(method==='POST'?{body:JSON.stringify({book_id:book,favorite:true,user_id:book})}:{})}),{ACMS_USER_ASSETS:bucket});
  actor='';assert.equal((await run()).status,401);actor=user;active=false;assert.equal((await run()).status,403);active=true;consent=false;assert.equal((await run()).status,403);consent=true;
  assert.equal((await run('POST','https://evil.test')).status,403);visible=false;assert.equal((await run('POST')).status,403);assert.equal(writes,0);visible=true;
  assert.equal((await run('POST')).status,200);assert.deepEqual((await (await run()).json()).favorites.ids,[book]);actor=book;assert.deepEqual((await (await run()).json()).favorites.ids,[]);
});
