"use strict";
const VERSION="ARBOR-STABILIZATION-060-RC3";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",event=>event.waitUntil(migratePdfRuntime().catch(()=>{}).then(()=>self.clients.claim())));
self.addEventListener("push",(event)=>{
  event.waitUntil(self.registration.showNotification("Alarm / Pengingat ACMS",{
    body:"Jadwal ACMS telah tiba. Buka ACMS untuk melihat detail privat.",
    tag:`acms-background-reminder-${Date.now()}`,
    icon:"./assets/favicon-192.png",
    badge:"./assets/favicon-32.png",
    renotify:true,
    requireInteraction:true,
    silent:true,
    data:{url:"./"}
  }));
});
self.addEventListener("notificationclick",(event)=>{
  event.notification?.close?.();
  const target=event.notification?.data?.url||"./";
  event.waitUntil((async()=>{
    const clients=await self.clients.matchAll({type:"window",includeUncontrolled:true});
    for(const client of clients){if("focus" in client){try{await client.focus();return;}catch(_){}}}
    if(self.clients.openWindow)await self.clients.openWindow(target);
  })());
});
self.ACMS_SERVICE_WORKER_VERSION=VERSION;

const PDF_RUNTIME_CACHE='arbor-pdf-runtime-5.6.205-060';
const PDF_RUNTIME_LEGACY=['arbor-pdf-runtime-5.6.205-054','arbor-pdf-runtime-5.6.205-056'];
const PDF_WORKER_CSP="default-src 'none'; script-src 'self' 'wasm-unsafe-eval'; connect-src 'self'";
function workerRuntimeResponse(response,path){if(!path.endsWith('/pdf.worker.min.mjs'))return response;const headers=new Headers(response.headers);headers.set('Content-Security-Policy',PDF_WORKER_CSP);return new Response(response.body,{status:response.status,statusText:response.statusText,headers});}
let repairedRuntimeEntries=0;
let lastRuntimeFailure='';
const PDF_RUNTIME_PINS=Object.freeze({
 '/assets/vendor/pdfjs/pdf.min.mjs':'IiECDqUIR53MEiHzbycxZWM5IwCXxpuh94gCgywK1oU=',
 '/assets/vendor/pdfjs/pdf.worker.min.mjs':'UaL9HqR/GpsIFOZeDDNsc5xUlXeV7ndOj5PLgegCjdE=',
 '/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js':'B8PDNhgnMIdBvDHFYbWecF67TR6O+4Tk0kiE4jDbuJQ=',
 '/assets/vendor/pdfjs/wasm/openjpeg.wasm':'Z7jisWLaRy6Yy0jT0y4+OP/0gbmzL/SBjni7JIr4irI='
});
async function validRuntime(response,path){
 try{
 if(!response?.ok||!(path.endsWith('.wasm')?/^application\/wasm\b/i:/(?:java|ecma)script/i).test(response.headers.get('Content-Type')||''))return false;
 const bytes=await response.clone().arrayBuffer(),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 return btoa(String.fromCharCode(...digest))===PDF_RUNTIME_PINS[path];
 }catch{return false;}
}
async function migratePdfRuntime(){
 const names=await caches.keys(),current=await caches.open(PDF_RUNTIME_CACHE);
 for(const name of PDF_RUNTIME_LEGACY){
  if(!names.includes(name))continue;
  const old=await caches.open(name);
  for(const key of await old.keys()){
   const url=new URL(key.url);if(url.origin!==self.location.origin||!Object.hasOwn(PDF_RUNTIME_PINS,url.pathname))continue;
   const response=await old.match(key);
   if(await validRuntime(response,url.pathname)){
    try{await current.put(url.pathname,response.clone());}catch{continue;}
   }else repairedRuntimeEntries++;
   await old.delete(key);
  }
  if(!(await old.keys()).length)await caches.delete(name);
 }
}
const runtimeRequests=new Map();
async function pinnedRuntime(request,{refresh=false}={}){
 const path=new URL(request.url).pathname;
 if(runtimeRequests.has(path))return (await runtimeRequests.get(path)).clone();
 const pending=(async()=>{
  const cache=await caches.open(PDF_RUNTIME_CACHE).catch(()=>null),cached=await cache?.match(path).catch(()=>null);
  const valid=await validRuntime(cached,path);
  if(valid&&!refresh)return workerRuntimeResponse(cached,path);
  if(cached&&!valid){try{await cache.delete(path);}catch{}repairedRuntimeEntries++;}
  let response;
  try{response=await fetch(new Request(request,{cache:'no-store'}));}
  catch(error){if(valid)return workerRuntimeResponse(cached,path);lastRuntimeFailure='PDF_RUNTIME_NETWORK_FAILURE';throw error;}
  if(!await validRuntime(response,path)){
   if(valid)return workerRuntimeResponse(cached,path);
   lastRuntimeFailure=!response.ok?'PDF_RUNTIME_NETWORK_FAILURE':!(path.endsWith('.wasm')?/^application\/wasm\b/i:/(?:java|ecma)script/i).test(response.headers.get('Content-Type')||'')?'PDF_RUNTIME_MIME_MISMATCH':'PDF_RUNTIME_CACHE_MISMATCH';
   throw Error('PDF_RUNTIME_INTEGRITY_FAILED');
  }
  lastRuntimeFailure='';
  response=workerRuntimeResponse(response,path);
  try{await cache?.put(path,response.clone());}catch{}
  return response;
 })();runtimeRequests.set(path,pending);
 try{return (await pending).clone();}finally{if(runtimeRequests.get(path)===pending)runtimeRequests.delete(path);}
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method==='GET'&&url.origin===self.location.origin&&Object.hasOwn(PDF_RUNTIME_PINS,url.pathname))event.respondWith(pinnedRuntime(event.request));
});
self.addEventListener('message',event=>{
 const type=event.data?.type;
 if(!['ARBOR_CACHE_PDF_RUNTIME_054','ARBOR_CACHE_PDF_RUNTIME_056','ARBOR_PDF_RUNTIME_STATUS_056','ARBOR_REPAIR_PDF_RUNTIME_056'].includes(type)||!event.ports[0])return;
 event.waitUntil((async()=>{
  try{
   if(type!=='ARBOR_PDF_RUNTIME_STATUS_056'){
    for(const path of Object.keys(PDF_RUNTIME_PINS))await pinnedRuntime(new Request(new URL(path,self.location.origin)),{refresh:type==='ARBOR_REPAIR_PDF_RUNTIME_056'});
    const cache=await caches.open(PDF_RUNTIME_CACHE);
    for(const path of Object.keys(PDF_RUNTIME_PINS))if(!await validRuntime(await cache.match(path),path))throw Error('PDF_RUNTIME_CACHE_WRITE_FAILED');
   }
   event.ports[0].postMessage({ok:true,build:VERSION,cache:PDF_RUNTIME_CACHE,repaired:repairedRuntimeEntries,asset_failure:lastRuntimeFailure});
  }catch(error){event.ports[0].postMessage({ok:false,build:VERSION,code:error.message==='PDF_RUNTIME_CACHE_WRITE_FAILED'?error.message:'PDF_RUNTIME_UNAVAILABLE'});}
 })());
});
