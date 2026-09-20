"use strict";
const VERSION="ACMS-MEDIA-PICKER-SIMPLIFY-014B-RC1-20260910";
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
