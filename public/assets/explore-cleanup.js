(() => {
 'use strict';
 const requested=new URL(location.href).searchParams.get('partition'),key='av-explore-partitions-v1';
 let entries=[];try{entries=JSON.parse(localStorage.getItem(key)||'[]');}catch{}
 async function clear(entry){if(!/^[0-9a-f-]{36}$/.test(entry.id||''))return;const prefix='av-explore:'+entry.id+':';for(const store of [localStorage,sessionStorage])for(const k of Object.keys(store))if(k.startsWith(prefix))store.removeItem(k);if(indexedDB.databases)for(const db of await indexedDB.databases())if(db.name?.startsWith(prefix))indexedDB.deleteDatabase(db.name);if(window.caches)for(const name of await caches.keys())if(name.startsWith(prefix))await caches.delete(name);}
 const expired=entries.filter(e=>e.expires<=Date.now()||e.id===requested);
 Promise.allSettled(expired.map(clear)).then(()=>{try{localStorage.setItem(key,JSON.stringify(entries.filter(e=>!expired.includes(e))));}catch{}});
})();