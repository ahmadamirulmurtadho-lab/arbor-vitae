import assert from 'node:assert/strict';
import {fetchLibraryFirstPageThumbnail} from '../worker/learning-library-source.js';

const source={provider:'google_drive',locator:'fixtureDriveLocator123',total_bytes:100};
const png=new Uint8Array([0x89,0x50,0x4e,0x47,0x0d,0x0a,0x1a,0x0a,1,2,3]);
let cancelled=0,requested='',passed=0;
const check=(actual,expected)=>{assert.deepEqual(actual,expected);passed++;};

globalThis.fetch=async url=>{requested=String(url);return new Response(png,{status:200,headers:{'Content-Type':'image/png','Content-Length':String(png.length)}});};
const result=await fetchLibraryFirstPageThumbnail(source);check(result.contentType,'image/png');check(Array.from(result.bytes),Array.from(png));check(new URL(requested).hostname,'drive.google.com');check(new URL(requested).searchParams.get('sz'),'w600');

globalThis.fetch=async()=>new Response('missing',{status:404,headers:{'Content-Type':'text/html'}});
await assert.rejects(fetchLibraryFirstPageThumbnail(source),error=>error?.status===404&&error?.code==='LIBRARY_THUMBNAIL_UNAVAILABLE');passed++;

globalThis.fetch=async()=>({ok:true,status:200,headers:new Headers({'Content-Type':'text/html'}),body:{cancel:async()=>{cancelled++;}}});
await assert.rejects(fetchLibraryFirstPageThumbnail(source),error=>error?.status===404);passed++;check(cancelled,1);

globalThis.fetch=async()=>({ok:true,status:200,headers:new Headers({'Content-Type':'image/png','Content-Length':String(2*1024*1024+1)}),body:{cancel:async()=>{cancelled++;}}});
await assert.rejects(fetchLibraryFirstPageThumbnail(source),error=>error?.status===404);passed++;check(cancelled,2);

globalThis.fetch=async()=>new Response(new Uint8Array([1,2,3,4]),{status:200,headers:{'Content-Type':'image/png'}});
await assert.rejects(fetchLibraryFirstPageThumbnail(source),error=>error?.status===404);passed++;
await assert.rejects(fetchLibraryFirstPageThumbnail({provider:'r2_object',locator:'private'}),error=>error?.status===404);passed++;

console.log(JSON.stringify({passed,failed:0,scope:'Bounded server-side Google Drive page-one thumbnail transport, MIME/signature validation, and unavailable fallback.'}));
