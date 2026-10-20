"use strict";
const VERSION="ARBOR-PDF-OFFLINE-RUNTIME-054-RC1";
self.addEventListener("install",()=>self.skipWaiting());
self.addEventListener("activate",(event)=>event.waitUntil(self.clients.claim()));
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

const PDF_RUNTIME_CACHE='arbor-pdf-runtime-5.6.205-054';
const PDF_RUNTIME_PINS=Object.freeze({
 '/assets/vendor/pdfjs/pdf.min.mjs':'IiECDqUIR53MEiHzbycxZWM5IwCXxpuh94gCgywK1oU=',
 '/assets/vendor/pdfjs/pdf.worker.min.mjs':'UaL9HqR/GpsIFOZeDDNsc5xUlXeV7ndOj5PLgegCjdE=',
 '/assets/vendor/pdfjs/wasm/openjpeg_nowasm_fallback.js':'B8PDNhgnMIdBvDHFYbWecF67TR6O+4Tk0kiE4jDbuJQ='
});
async function pinnedRuntime(request){
 const path=new URL(request.url).pathname,cache=await caches.open(PDF_RUNTIME_CACHE),cached=await cache.match(path);
 if(cached)return cached;
 const response=await fetch(request);
 if(!response.ok||!/(?:java|ecma)script/i.test(response.headers.get('Content-Type')||''))throw Error('PDF_RUNTIME_UNAVAILABLE');
 const bytes=await response.clone().arrayBuffer(),digest=new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
 if(btoa(String.fromCharCode(...digest))!==PDF_RUNTIME_PINS[path])throw Error('PDF_RUNTIME_INTEGRITY_FAILED');
 await cache.put(path,response.clone());return response;
}
self.addEventListener('fetch',event=>{
 const url=new URL(event.request.url);
 if(event.request.method==='GET'&&url.origin===self.location.origin&&Object.hasOwn(PDF_RUNTIME_PINS,url.pathname))event.respondWith(pinnedRuntime(event.request));
});
self.addEventListener('message',event=>{
 if(event.data?.type!=='ARBOR_CACHE_PDF_RUNTIME_054'||!event.ports[0])return;
 event.waitUntil((async()=>{
  try{for(const path of Object.keys(PDF_RUNTIME_PINS))await pinnedRuntime(new Request(new URL(path,self.location.origin)));event.ports[0].postMessage({ok:true});}
  catch{event.ports[0].postMessage({ok:false});}
 })());
});
