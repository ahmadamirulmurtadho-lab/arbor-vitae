import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {webcrypto} from 'node:crypto';
import {validateCatalogMetadata} from '../worker/learning-library-direct-admin.js';
import {readLibraryBookForm,writeLibraryCover,deleteLibraryCoverForRollback} from '../worker/learning-library-cover.js';
import {cleanupDeletedLibraryBooks,queueLibraryBookCleanup} from '../worker/learning-library-catalog-admin.js';
import {neonConfig} from '@neondatabase/serverless';

const catalog=readFileSync(new URL('../public/assets/arbor-library-catalog.js',import.meta.url),'utf8');
const catalogCss=readFileSync(new URL('../public/assets/arbor-library-catalog.css',import.meta.url),'utf8');
const libraryHtml=readFileSync(new URL('../public/index.html',import.meta.url),'utf8');
const libraryAnime=readFileSync(new URL('../public/assets/anime/encephalon/library-anime-senja-sidebar.webp',import.meta.url));
const context=vm.createContext({window:{addEventListener(){}},document:{addEventListener(){}},Map,Set,Array,String,Object});
vm.runInContext(catalog,context);
const select=context.window.ArborLibraryCatalog.selectBooks;
const books=[
  {id:'b',title:'Beta',author_text:'Ada',created_at:'2026-01-02',updated_at:'2026-02-03',labels:[{id:'atlas',name:'Atlas'}]},
  {id:'a',title:'Anatomi',author_text:'Zed',created_at:'2026-01-03',updated_at:'2026-02-02',labels:[{id:'anatomy',name:'Neurology'}]},
  {id:'c',title:'Gamma',author_text:'Sam',created_at:'2026-01-01',updated_at:'2026-02-01',labels:[{id:'atlas',name:'Atlas'},{id:'anatomy',name:'Neurology'}]}
];
const ids=result=>Array.from(result,book=>book.id).join(',');
assert.equal(ids(select(books,{query:'anatomi'})),'a');
assert.equal(ids(select(books,{query:'ADA'})),'b');
assert.equal(ids(select(books,{query:'Neurology'})),'a,c');
assert.equal(ids(select(books,{selected:['atlas','anatomy']})),'c');
assert.equal(ids(select(books,{category:'atlas'})),'b,c');
assert.equal(ids(select(books,{sort:'az'})),'a,b,c');
assert.equal(ids(select(books,{sort:'za'})),'c,b,a');
assert.equal(ids(select(books,{sort:'new'})),'a,b,c');
assert.equal(ids(select(books,{sort:'updated'})),'b,a,c');
assert.equal(ids(select(books,{sort:'author'})),'b,c,a');
assert.equal(ids(select(books,{offlineOnly:true,offlineStates:new Map([['b',{completed:true}]])})),'b');
assert.equal(select(books,{query:'missing'}).length,0);
assert.doesNotMatch(catalog,/selectedBlock|learningBlockId/);
assert.match(libraryHtml,/arbor-library-catalog\.css\?v=arbor-library-catalog-033/);
assert.match(catalogCss,/LEARNING-DESKTOP-SIDEBAR-005/);
assert.match(catalogCss,/ENCEPHALON-DESKTOP-CLEAN-002/);
assert.match(catalogCss,/ENCEPHALON-DESKTOP-TITLE-004/);
assert.doesNotMatch(catalogCss,/ENCEPHALON-DESKTOP-CLEAN-003/);
assert.doesNotMatch(catalogCss,/clip-path:inset\(50%\)!important/);
assert.match(catalogCss,/#learningWorkspaceView \.learning-bottom-nav::after/);
assert.doesNotMatch(catalogCss,/data-learning-section="encephalon"\] \.learning-bottom-nav/);
assert.match(catalogCss,/data-learning-section="encephalon"\] \.learning-rg-hero/);
assert.match(catalogCss,/display:none!important/);
assert.match(catalogCss,/library-anime-senja-sidebar\.webp/);
assert.match(catalogCss,/min-height:calc\(100dvh - 36px\)/);
assert.ok(libraryAnime.length>10000,'approved anime senja sidebar asset must be a real optimized image');
assert.equal(libraryAnime.subarray(0,4).toString('ascii'),'RIFF','sidebar asset must have a valid WebP RIFF signature');
assert.equal(libraryAnime.subarray(8,12).toString('ascii'),'WEBP','sidebar asset must decode as WebP rather than opaque bytes');
console.log('PASS shared desktop Learning sidebar uses Anime Senja while Encephalon keeps its local title and hidden global hero');
console.log('PASS title/author/labels search, combined filters, all stable sorts, offline filter and empty results');

for(const draft of [{title:'x'.repeat(241)},{publisher:42},{labels:['']},{labels:Array(21).fill('a')},{labels:[{}]},{publication_year:999},{publication_year:'2026'}])assert.throws(()=>validateCatalogMetadata(draft),{status:400});
assert.deepEqual(validateCatalogMetadata({title:' Example ',labels:['Atlas','Atlas']}),{title:'Example',subtitle:'',author_text:'',edition:'',publisher:'',description:'',labels:['Atlas'],publication_year:null});
assert.equal(validateCatalogMetadata({labels:['Atlas','atlas']}).labels.length,1,'label identity is case-insensitive in the existing schema');
console.log('PASS metadata types, lengths, years and bounded label validation');

const worker=readFileSync(new URL('../worker/index.js',import.meta.url),'utf8');
const handler=worker.slice(worker.indexOf('async function handleLearningLibraryBookMutation('),worker.indexOf('async function handleLearningLibraryBooks('));
const id='11111111-1111-4111-8111-111111111111',actor='22222222-2222-4222-8222-222222222222';
const expected='2026-10-02T00:00:00Z';
const images=JSON.parse(readFileSync(new URL('fixtures/library-cover-images.json',import.meta.url),'utf8'));
async function run({method='PATCH',allowed=true,origin=true,draft={title:'Edited',labels:['Atlas'],expected_updated_at:expected},cover=null,conflict=false,priorCleanup=false,unavailable=false}={}){
  const calls=[],objects=new Map([['old-cover','owned old cover']]),pending=[];
  if(priorCleanup)objects.set(`__learning/library/deletion-queue/${id}.json`,'previous committed cleanup');
  const env={ACMS_USER_ASSETS:{put:async(key,value)=>objects.set(key,value),delete:async key=>objects.delete(key)}};
  const ctx=vm.createContext({crypto:webcrypto,Uint32Array,Number,String,Object,Array,console,
    authorizeEncephalon:async(_request,_env,bookId,action)=>{assert.equal(bookId,id);assert.equal(action,method==='DELETE'?'delete':'edit');return allowed?{user:{id:actor},token:'fixture-token',capability:{isAdmin:false}}:{error:Response.json({code:'FORBIDDEN'},{status:403})};},
    encephalonVisibleMetadata:async()=>({id,updated_at:expected,cover_version:1}),
    sameOriginAllowed:()=>origin,readLibraryBookForm,readBoundedJson:request=>request.json(),validateCatalogMetadata,writeLibraryCover,deleteLibraryCoverForRollback,
    queueLibraryBookCleanup,
    cleanupDeletedLibraryBooks:async()=>pending.push('cleanup'),
    mutateEncephalonBook:async(_env,args)=>{calls.push(args);assert.equal(args.isAdmin,false);if(conflict)throw Object.assign(Error('private SQL details'),{code:'LIBRARY_BOOK_CONFLICT',status:409});if(unavailable)throw Object.assign(Error('connection acknowledgement lost'),{code:'LIBRARY_DB_WRITE_FAILED',status:503});return {id,title:args.metadata.title,cover_version:args.coverVersion};},
    json:(body,status,headers)=>Response.json(body,{status,headers}),fail:(code,message,status)=>Response.json({code,message},{status})
  });
  vm.runInContext(handler,ctx);
  let body=JSON.stringify(draft),headers={'Content-Type':'application/json'};
  if(cover){body=new FormData();body.append('metadata',JSON.stringify(draft));body.append('cover',new File([Buffer.from(images.webp,'base64')],'cover.webp',{type:'image/webp'}));headers={};}
  const response=await ctx.handleLearningLibraryBookMutation(new Request('https://fixture.test/api/learning/library/books/'+id,{method,headers,body}),env,id,{waitUntil:promise=>pending.push(promise)});
  return {response,data:await response.json(),calls,objects,pending};
}
let result=await run({allowed:false});assert.equal(result.response.status,403);assert.equal(result.calls.length,0);
result=await run({origin:false});assert.equal(result.response.status,403);assert.equal(result.calls.length,0);
result=await run({draft:{title:'x'.repeat(241)}});assert.equal(result.response.status,400);assert.equal(result.calls.length,0);
result=await run();assert.equal(result.response.status,200);assert.equal(result.calls[0].action,'edit');assert.equal(result.calls[0].actorUserId,actor);
result=await run({cover:true});assert.equal(result.response.status,200);assert.ok(result.calls[0].coverVersion>0);assert.ok(result.objects.has('old-cover'));
result=await run({cover:true,conflict:true});assert.equal(result.response.status,409);assert.ok(result.objects.has('old-cover'));assert.equal([...result.objects.keys()].filter(key=>/\.(webp|avif)$/.test(key)||key.endsWith('.claim.json')).length,0);assert.ok([...result.objects.keys()].some(key=>key.endsWith('/version-counter.json')));assert.doesNotMatch(JSON.stringify(result.data),/private SQL/);
result=await run({draft:{title:'Edited',labels:[],remove_cover:true,expected_updated_at:expected}});assert.equal(result.calls[0].coverVersion,0);
result=await run({method:'DELETE',draft:{confirm_book_id:'wrong',expected_updated_at:expected}});assert.equal(result.response.status,400);assert.equal(result.calls.length,0);
result=await run({method:'DELETE',draft:{confirm_book_id:id,expected_updated_at:expected}});assert.equal(result.response.status,200);assert.equal(result.calls[0].action,'delete');assert.ok(result.pending.length);
result=await run({method:'DELETE',draft:{confirm_book_id:id,expected_updated_at:expected},conflict:true});assert.equal(result.response.status,409);assert.equal(result.objects.size,1);
result=await run({method:'DELETE',draft:{confirm_book_id:id,expected_updated_at:expected},conflict:true,priorCleanup:true});assert.equal(result.response.status,409);assert.equal(result.objects.size,2);assert.ok(result.objects.has(`__learning/library/deletion-queue/${id}.json`),'a failed delete must not erase an earlier committed cleanup job');
result=await run({method:'DELETE',draft:{confirm_book_id:id,expected_updated_at:expected},unavailable:true});assert.equal(result.response.status,503);assert.equal(result.objects.size,2,'an uncertain database acknowledgement must retain its cleanup job');assert.ok(result.pending.length);
console.log('PASS permission/origin enforcement, committed edit, cover replacement/removal/rollback, confirmed delete and stale-write protection');

const reader=readFileSync(new URL('../public/assets/arbor-document-reader.js',import.meta.url),'utf8');
assert.match(reader,/open\(\{\.\.\.metadata,id:bookId\}\)/);
assert.match(reader,/shellBackground/);
assert.match(reader,/arbor-library-reader-close/);
assert.match(reader,/PAGE_RENDER_CACHE_TARGET_ENTRIES=10/);
assert.match(reader,/scheduleInitialPagePreRender/);
assert.match(reader,/const staging=document.createElement\("canvas"\)/);
assert.match(reader,/paintPageRenderEntry/);
const offlineIndex=reader.indexOf('offlineStore.openDocument'),networkIndex=reader.indexOf('requestLearningLibraryContentInfo',reader.indexOf('async function openLibraryBook'));
assert.ok(offlineIndex>0&&offlineIndex<networkIndex);
console.log('PASS canonical Reader shell preserves double buffering, bounded ten-page cache, staged rendering and offline priority');

const originalNeonFetch=neonConfig.fetchFunction;
let present=true;
const owned=new Map([
  [`__learning/library/covers/${id}/v1.webp`,'cover'],
  [`__learning/library/books/${id}/v1.pdf`,'pdf'],
  [`__learning/library/sources/${id}.json`,'source'],
  [`__learning/library/uploads/${id}.json`,'session'],
  ['unrelated/file.pdf','preserved']
]);
const cleanupEnv={ACMS_LIBRARY_DB_URL:'postgresql://acms_recovery_bridge_login:fixture-only@ep-fixture.neon.tech/neondb',ACMS_USER_ASSETS:{
  put:async(key,value)=>owned.set(key,value),
  list:async({prefix})=>({objects:[...owned.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key})),truncated:false}),
  delete:async keys=>{for(const key of Array.isArray(keys)?keys:[keys])owned.delete(key);}
}};
try{
  neonConfig.fetchFunction=async()=>Response.json({fields:[{name:'present',dataTypeID:16}],rows:[[present?'t':'f']]});
  const firstJob=await queueLibraryBookCleanup(cleanupEnv,id);
  const secondJob=await queueLibraryBookCleanup(cleanupEnv,id);
  assert.notEqual(firstJob,secondJob,'each delete attempt owns a unique rollback target');
  owned.set(`__learning/library/deletion-queue/${id}.json`,'legacy queued cleanup');
  await cleanupDeletedLibraryBooks(cleanupEnv);
  assert.equal(owned.size,8,'queued cleanup must not delete a book before the canonical transaction commits');
  present=false;
  await cleanupDeletedLibraryBooks(cleanupEnv,firstJob);
  assert.equal(owned.size,3,'the current deletion can clean up independently of earlier queued attempts');
  await cleanupDeletedLibraryBooks(cleanupEnv);
  assert.deepEqual([...owned.keys()],['unrelated/file.pdf'],'cleanup removes only deleted book-owned objects and its completed job');
  console.log('PASS cleanup verifies canonical absence before deleting exclusive book objects');
}finally{neonConfig.fetchFunction=originalNeonFetch;}
