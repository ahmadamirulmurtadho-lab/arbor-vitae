import test from 'node:test';
import assert from 'node:assert/strict';
import { encode } from 'fast-png';
import { PDFDocument,rgb } from 'pdf-lib';
import { PDFiumLibrary } from '@hyzyla/pdfium';
import { renderFirstPage } from '../worker/learning-library-cover-render.js';
import { inspectCoverImage } from '../worker/learning-library-cover-image.js';
import { auditLibraryCover,repairLibraryCover } from '../worker/learning-library-cover-manager.js';
import { safeExternalCoverUrl,verifyExternalCoverIdentity,approvedExternalCover,recordExternalCoverRights } from '../worker/learning-library-cover-external.js';
import { resolveAdministratorActor,administratorHasPermission,createAdministratorInvite,acceptAdministratorInvite } from '../worker/administrator.js';
import { resolveEncephalonCapabilities } from '../worker/learning-library-ownership.js';
import { librarySourceIdentity,syncLibrarySourceIndex,findIndexedLibrarySource } from '../worker/learning-library-source-index.js';
import { librarySourceRevision } from '../worker/learning-library-source.js';
import { USER_A,USER_B } from './AI_CONNECTOR_001_helpers.mjs';

import {memoryBucket} from './AI_CONNECTOR_014_storage.mjs';
const png=()=>encode({width:120,height:180,channels:3,depth:8,data:Uint8Array.from({length:120*180*3},(_,i)=>i%255)});
const book=()=>({id:USER_A,status:'published',title:'Fixture',cover_version:0,updated_at:'2026-10-01T00:00:00Z'});

test('lifetime authorization remains independent of subscriptions and scoped delegates never inherit wildcard',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket,ACMS_FOUNDER_USER_ID:USER_A};
 const founder=await resolveAdministratorActor(env,{id:USER_A}),regular=await resolveAdministratorActor(env,{id:USER_B});
 assert.equal(administratorHasPermission(founder,'learning.manage'),true);
 assert.equal(resolveEncephalonCapabilities({user:{id:USER_A},hasLearningAccess:false,isAdministrator:true}).isAdmin,true);
 assert.throws(()=>resolveEncephalonCapabilities({user:{id:USER_B},hasLearningAccess:false}),/ACCESS_REQUIRED/);
 assert.equal(administratorHasPermission(regular,'learning.manage'),false);
 for(const permissions of [['learning.manage'],[],['*']]){
  await bucket.put(`__administrator/role/${USER_B}.json`,JSON.stringify({user_id:USER_B,status:'ACTIVE',permissions}));
  const actor=await resolveAdministratorActor(env,{id:USER_B});
  assert.equal(administratorHasPermission(actor,'learning.manage'),permissions[0]==='learning.manage');
  assert.equal(administratorHasPermission(actor,'payment.action'),false);
 }
 const invite=await createAdministratorInvite(env,{email:'scoped@fixture.test',referral_reward_bps:0,actor_user_id:USER_A,permissions:['learning.manage']});assert.deepEqual(invite.permissions,['learning.manage']);
 await acceptAdministratorInvite(env,{id:USER_B,email:'scoped@fixture.test'});assert.equal(administratorHasPermission(await resolveAdministratorActor(env,{id:USER_B}),'payment.action'),false);
 await assert.rejects(createAdministratorInvite(env,{email:'invalid@fixture.test',referral_reward_bps:0,actor_user_id:USER_A,permissions:['*']}),/ADMIN_PERMISSIONS_INVALID/);
 await bucket.put(`__administrator/role/${USER_B}.json`,JSON.stringify({user_id:USER_B,status:'REVOKED',permissions:['learning.manage']}));
 assert.equal((await resolveAdministratorActor(env,{id:USER_B})).authorized,false);
});

test('source identity recognizes alternate Drive links, preserves legacy books and does not use normalized titles as uniqueness',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},id='source_fixture_12345';
 const a=await librarySourceIdentity(`https://drive.google.com/file/d/${id}/view`),b=await librarySourceIdentity(`https://drive.google.com/open?id=${id}`);
 assert.deepEqual(a,b);assert.notEqual((await librarySourceIdentity('https://drive.google.com/file/d/another_fixture_id/view')).bookId,a.bookId);
 await bucket.put(`__learning/library/sources/${USER_B}.json`,JSON.stringify({version:'arbor-vitae.library-source.v1',book_id:USER_B,provider:'google_drive',locator:id,total_bytes:100,updated_at:'2026-10-01'}));
 const books=[{id:USER_B,title:'SOAL 1'}],revisions=new Map([[USER_B,null]]),entries=await syncLibrarySourceIndex(env,books,revisions);
 assert.equal((await findIndexedLibrarySource(env,a,books,revisions,entries))?.id,USER_B);
});

test('image audit distinguishes missing, zero-byte, false MIME, corrupt, stale and unverified legacy AVIF',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},current={...book(),cover_version:1},source={provider:'google_drive',locator:'fixture_source',total_bytes:100};
 assert.equal((await auditLibraryCover(env,current,{source})).status,'COVER_MISSING');
 const key=`__learning/library/covers/${USER_A}/v1.png`,options={httpMetadata:{contentType:'image/png'},customMetadata:{record_type:'learning_library_cover',book_id:USER_A,cover_version:'1',content_type:'image/png',origin:'AUTO',source_revision:await librarySourceRevision(source)}};
 await bucket.put(key,new Uint8Array(),options);assert.equal((await auditLibraryCover(env,current,{source})).status,'COVER_CORRUPTED');
 await bucket.put(key,png(),options);assert.equal((await auditLibraryCover(env,current,{source})).status,'COVER_READY');
 assert.equal((await auditLibraryCover(env,current,{source,metadataOnly:true})).code,'COVER_DECODE_NOT_REQUESTED');
 assert.equal((await auditLibraryCover(env,current,{source:{...source,total_bytes:101}})).code,'COVER_SOURCE_REVISION_CHANGED');
 await bucket.put(key,new Uint8Array(40),options);assert.equal((await auditLibraryCover(env,current,{source})).status,'COVER_CORRUPTED');
 const blank=encode({width:120,height:180,channels:4,depth:8,data:new Uint8Array(120*180*4)});
 await assert.rejects(inspectCoverImage(blank,'image/png'),/BLANK/);
 await assert.rejects(inspectCoverImage(png(),'image/jpeg'),/HEADER_INVALID/);
 assert.equal((await inspectCoverImage(new Uint8Array(40),'image/avif')).verified,false);
});

test('real PDF first-page repair validates storage and catalog readback, keeps old cover and separates one corrupt PDF from nine successes',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},library=await PDFiumLibrary.init();
 const pdf=await PDFDocument.create(),page=pdf.addPage();page.drawRectangle({x:0,y:0,width:300,height:500,color:rgb(.2,.5,.7)});const bytes=await pdf.save();
 let renders=0;const outcomes=[];
 try{
  for(let i=0;i<10;i++){
   const id=i===0?USER_A:`aaaaaaaa-aaaa-4aaa-8aaa-${String(i).padStart(12,'0')}`;let current={...book(),id};
   const locator=`__learning/library/books/${id}/v1.pdf`,input=i===3?new TextEncoder().encode('%PDF-corrupt'):bytes;
   await bucket.put(locator,input,{customMetadata:{record_type:'learning_library_pdf',book_id:id}});
   const source={provider:'r2_object',book_id:id,locator,total_bytes:input.length,updated_at:'2026-10-01'};
   const context={actorUserId:USER_A,isAdmin:true,source,sourceRevision:null,requestId:'fixture_batch',readSourceRevision:async()=>null,readBook:async()=>current,mutate:async args=>{assert.equal(args.expectedCoverVersion,current.cover_version);current={...current,cover_version:args.coverVersion,updated_at:'2026-10-02'};},renderPdf:async bytes=>{renders++;return renderFirstPage(bytes,library);}};
   const result=await repairLibraryCover(env,current,context);outcomes.push(result);
   if(i===3){assert.equal(result.phase,'FAILED');assert.equal(result.code,'COVER_PDF_RENDER_FAILED');continue;}
   assert.equal(result.status,'COVER_READY',JSON.stringify(result));
   const before=renders;assert.equal((await repairLibraryCover(env,current,context)).kept,true);assert.equal(renders,before);
   assert.ok(bucket.records.has(locator));
  }
  assert.equal(outcomes.filter(item=>item.status==='COVER_READY').length,9);
  assert.equal([...bucket.records.keys()].filter(key=>/\/v\d+\.png$/.test(key)).length,9);
 }finally{library.destroy();}
});

test('external image fetch rejects arbitrary targets and fails closed on edition, approval and reuse rights',async()=>{
 for(const url of ['http://localhost/','https://127.0.0.1/','https://169.254.169.254/','https://books.google.com.evil.test/books/content','https://books.google.com/books/content?url=https://localhost/','https://covers.openlibrary.org/b/isbn/123-L.jpg?token=secret'])assert.throws(()=>safeExternalCoverUrl(url));
 assert.equal(safeExternalCoverUrl('https://covers.openlibrary.org/b/isbn/123-L.jpg').hostname,'covers.openlibrary.org');
 const current={...book(),author_text:'Author',publisher:'Publisher',publication_year:2020,edition:'2'},candidate={metadata:{title:'Fixture',author:'Author',publisher:'Publisher',year:'2020',edition:'3',language:'en'}};
 assert.equal(verifyExternalCoverIdentity(current,candidate),false);candidate.metadata.edition='2';assert.equal(verifyExternalCoverIdentity(current,candidate),true);
 assert.equal(verifyExternalCoverIdentity({...current,subtitle:'Different subtitle'},candidate),false);assert.equal(verifyExternalCoverIdentity({...current,language:'id'},candidate),false);assert.equal(verifyExternalCoverIdentity({...current,isbn:'9780000000001'},candidate),false);
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},id=USER_B;
 const saved={...candidate,id,book_id:USER_A,book_fingerprint:JSON.stringify(['title','author_text','edition','publisher','publication_year','updated_at'].map(key=>current[key]??null)),expires_at:Date.now()+60000,source_url:'https://covers.openlibrary.org/b/isbn/123-L.jpg'};
 await bucket.put(`__learning/library/cover-candidates/${id}.json`,JSON.stringify(saved));
 await assert.rejects(approvedExternalCover(env,current,{candidate_id:id},USER_A),/COPY_RIGHTS_REQUIRED/);
 const original=globalThis.fetch;globalThis.fetch=async()=>new Response(png(),{headers:{'Content-Type':'image/png'}});
 try{
  await assert.rejects(approvedExternalCover(env,current,{candidate_id:id,approval:{approved:true,copy_to_storage_authorized:true,identity_verified:true,language_confirmed:true,license:'Claim from AI',rights_reference:'https://publisher.example.test/fixture-license'}},USER_A),/COPY_RIGHTS_REQUIRED/);
  await recordExternalCoverRights(env,current,{candidate_id:id,evidence:{basis:'rights_holder_authorization',license:'Fixture-owned image',reference:'https://publisher.example.test/fixture-license',text:'Controlled test evidence: fixture owner permits copying this exact generated test image to the fixture catalog storage. This is not a real external license.',permits_storage_copy:true}},USER_A);
  const image=await approvedExternalCover(env,current,{candidate_id:id,approval:{approved:true,copy_to_storage_authorized:true,identity_verified:true,language_confirmed:true,license:'Fixture-owned image; no real external license asserted',rights_reference:'https://publisher.example.test/fixture-license'}},USER_A);
  assert.equal(image.provenance.approved_by,USER_A);assert.equal((await inspectCoverImage(image.bytes,image.contentType)).verified,true);
  globalThis.fetch=async()=>new Response(encode({width:120,height:180,channels:3,depth:8,data:Uint8Array.from({length:120*180*3},(_,i)=>(i+40)%255)}),{headers:{'Content-Type':'image/png'}});
  await assert.rejects(approvedExternalCover(env,current,{candidate_id:id},USER_A),/RIGHTS_UNVERIFIED/);
 }finally{globalThis.fetch=original;}
});

test('storage failure before catalog publication cannot report a repaired cover or mutate the book',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},current=book(),source={provider:'google_drive',locator:'fixture_drive_12345',total_bytes:100},original=globalThis.fetch,put=bucket.put;let writes=0;
 bucket.put=async(key,value,options)=>{if(/\/covers\/.*\.png$/.test(key))throw Error('fixture storage failed');return put(key,value,options);};
 globalThis.fetch=async()=>new Response(png(),{headers:{'Content-Type':'image/png'}});
 try{const result=await repairLibraryCover(env,current,{actorUserId:USER_A,isAdmin:true,source,sourceRevision:null,readSourceRevision:async()=>null,readBook:async()=>current,mutate:async()=>{writes++;}});assert.equal(result.phase,'FAILED');assert.equal(result.code,'COVER_STORAGE_FAILED');assert.equal(writes,0);assert.equal(current.cover_version,0);}finally{globalThis.fetch=original;}
});

test('a proven catalog revision conflict fails cleanly and removes only its uncommitted cover version',async()=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},current=book(),source={provider:'google_drive',locator:'fixture_drive_12345',total_bytes:100},original=globalThis.fetch;
 globalThis.fetch=async()=>new Response(png(),{headers:{'Content-Type':'image/png'}});
 try{
  const result=await repairLibraryCover(env,current,{actorUserId:USER_A,isAdmin:true,source,sourceRevision:null,readBook:async()=>current,readSourceRevision:async()=>null,mutate:async()=>{throw Object.assign(Error('LIBRARY_BOOK_CONFLICT'),{code:'LIBRARY_BOOK_CONFLICT',status:409});}});
  assert.equal(result.phase,'FAILED');assert.equal(result.code,'LIBRARY_BOOK_CONFLICT');
  assert.equal([...bucket.records.keys()].filter(key=>/\/v[0-9]+\.png$/.test(key)).length,0);
  const job=JSON.parse(await(await bucket.get(`__learning/library/cover-operations/${USER_A}.json`)).text());assert.equal(job.phase,'FAILED');
 }finally{globalThis.fetch=original;}
});

test('expired cover validation can recover and a late old renderer cannot overwrite the replacement owner',async t=>{
 const bucket=memoryBucket(),env={ACMS_USER_ASSETS:bucket},source={provider:'google_drive',locator:'fixture_drive_12345',total_bytes:100},original=globalThis.fetch;let current=book(),fetches=0,writes=0,release,started;
 const waiting=new Promise(resolve=>started=resolve);
 globalThis.fetch=async()=>{fetches++;if(fetches===1){started();return new Promise(resolve=>release=()=>resolve(new Response(png(),{headers:{'Content-Type':'image/png'}})));}return new Response(png(),{headers:{'Content-Type':'image/png'}});};
 const context={actorUserId:USER_A,isAdmin:true,source,sourceRevision:null,readBook:async()=>current,readSourceRevision:async()=>null,mutate:async args=>{writes++;current={...current,cover_version:args.coverVersion,updated_at:'2026-10-19'};}};
 try{
  const interrupted=repairLibraryCover(env,current,context);await waiting;
  const now=Date.now();t.mock.method(Date,'now',()=>now+120001);
  const replacement=await repairLibraryCover(env,current,context);assert.equal(replacement.status,'COVER_READY');
  release();assert.equal((await interrupted).code,'COVER_OWNER_CHANGED');assert.equal(writes,1);
  assert.equal([...bucket.records.keys()].filter(key=>/\/v[0-9]+\.png$/.test(key)).length,1);
 }finally{globalThis.fetch=original;}
});
