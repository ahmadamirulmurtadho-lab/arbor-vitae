(() => {
 'use strict';
 const bootstrap=document.getElementById('exploreBootstrap');if(!bootstrap)return;
 let session;try{session=JSON.parse(bootstrap.textContent);}catch{location.replace('/');return;}
 if(!/^[0-9a-f-]{36}$/.test(session.id||'')){location.replace('/');return;}
 const prefix='av-explore:'+session.id+':',rawLocal=window.localStorage,rawSession=window.sessionStorage,rawIDB=indexedDB.open.bind(indexedDB),rawDelete=indexedDB.deleteDatabase.bind(indexedDB),rawDBs=indexedDB.databases?.bind(indexedDB),rawFetch=window.fetch.bind(window);
 const registryKey='av-explore-partitions-v1';try{const rows=JSON.parse(rawLocal.getItem(registryKey)||'[]').filter(r=>r.id!==session.id);rows.push({id:session.id,expires:session.expires_at});rawLocal.setItem(registryKey,JSON.stringify(rows));}catch{}
 function isolated(store){const target={getItem:k=>store.getItem(prefix+k),setItem:(k,v)=>store.setItem(prefix+k,String(v)),removeItem:k=>store.removeItem(prefix+k),clear:()=>{for(const k of Object.keys(store))if(k.startsWith(prefix))store.removeItem(k);},key:i=>Object.keys(store).filter(k=>k.startsWith(prefix))[i]?.slice(prefix.length)||null};Object.defineProperty(target,'length',{get:()=>Object.keys(store).filter(k=>k.startsWith(prefix)).length});return new Proxy(target,{get:(obj,key)=>key in obj?obj[key]:typeof key==='string'?obj.getItem(key):undefined,set:(obj,key,v)=>{obj.setItem(key,v);return true;},ownKeys:()=>Object.keys(store).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),getOwnPropertyDescriptor:()=>({enumerable:true,configurable:true})});}
 Object.defineProperty(window,'localStorage',{value:isolated(rawLocal)});Object.defineProperty(window,'sessionStorage',{value:isolated(rawSession)});
 indexedDB.open=(name,version)=>version===undefined?rawIDB(prefix+name):rawIDB(prefix+name,version);indexedDB.deleteDatabase=name=>rawDelete(prefix+name);if(rawDBs)indexedDB.databases=async()=> (await rawDBs()).filter(r=>r.name.startsWith(prefix)).map(r=>({...r,name:r.name.slice(prefix.length)}));
 if(window.caches){const raw=window.caches;Object.defineProperty(window,'caches',{value:{open:name=>raw.open(prefix+name),delete:name=>raw.delete(prefix+name),has:name=>raw.has(prefix+name),keys:async()=> (await raw.keys()).filter(k=>k.startsWith(prefix)).map(k=>k.slice(prefix.length)),match:async(request,options)=>{for(const key of (await raw.keys()).filter(k=>k.startsWith(prefix))){const result=await (await raw.open(key)).match(request,options);if(result)return result;}}}});}
 const rawDirectory=navigator.storage?.getDirectory?.bind(navigator.storage);
 if(rawDirectory)navigator.storage.getDirectory=async()=>{if(ended||left()<=0)throw new DOMException('Sesi demo berakhir.','AbortError');return (await rawDirectory()).getDirectoryHandle('av-explore-'+session.id,{create:true});};
 let ended=false,anchor=performance.now(),remaining=session.remaining_ms;
 const left=()=>Math.max(0,remaining-(performance.now()-anchor));
 function finish(){if(ended)return;ended=true;
  try{const body=getComputedStyle(document.body),panel=getComputedStyle(document.querySelector('.panel')||document.body);rawSession.setItem('av-explore-end-theme',JSON.stringify({theme:document.body.dataset.acmsTheme||'senja',bg:body.backgroundColor,image:body.backgroundImage,text:panel.color,panel:panel.backgroundColor,primary:body.getPropertyValue('--primary'),line:body.getPropertyValue('--line')}));}catch{}
  if(rawDirectory)void rawDirectory().then(dir=>dir.removeEntry('av-explore-'+session.id,{recursive:true})).catch(()=>{});
window.dispatchEvent(new Event('arbor:explore-expired'));rawFetch('/api/explore/end',{method:'POST',credentials:'same-origin',headers:{Authorization:'Bearer '+session.access_token},keepalive:true}).catch(()=>{});location.replace('/explore-ended?partition='+session.id);}
 window.fetch=async(input,init={})=>{
  const request=input instanceof Request?input:null,url=new URL(request?.url||input,document.baseURI);
  if(url.origin!==location.origin)return Response.json({error:{code:'DEMO_EXTERNAL_DENIED',message:'Demo hanya menggunakan ruang data yang terisolasi.'}},{status:403});
  if(ended||left()<=0){finish();throw new DOMException('Sesi demo berakhir.','AbortError');}
  const options={...init};if(url.pathname.startsWith('/api/')){options.headers=new Headers(init.headers||request?.headers);options.headers.set('Authorization','Bearer '+session.access_token);}
  const result=await rawFetch(input,options);if(result.status===410){finish();throw new DOMException('Sesi demo berakhir.','AbortError');}return result;
 };
 window.ArborExplore=Object.freeze({session,isActive:()=>!ended&&left()>0,finish,left,rawFetch,sync:async()=>{const result=await rawFetch('/api/explore/status',{credentials:'same-origin',headers:{Authorization:'Bearer '+session.access_token},cache:'no-store'});if(result.status===410||result.status===401){finish();return;}if(result.ok){const current=await result.json();remaining=current.remaining_ms;anchor=performance.now();}}});
 let warned=false;
 function tick(){if(left()<=0){finish();return;}const timer=document.getElementById('exploreTimer');if(timer){const sec=Math.ceil(left()/1000);timer.textContent='Mode Jelajah · '+(sec>=3600?String(Math.floor(sec/3600))+':'+String(Math.floor(sec/60)%60).padStart(2,'0'):String(Math.floor(sec/60)).padStart(2,'0'))+':'+String(sec%60).padStart(2,'0');}if(left()<=30000&&!warned){warned=true;window.ACMS_APP_BRIDGE?.notify?.('Mode Jelajah berakhir dalam 30 detik. Progres demo akan dihapus.','info',8000);}}
 document.addEventListener('DOMContentLoaded',()=>{const timer=document.createElement('div');timer.id='exploreTimer';timer.setAttribute('role','timer');timer.setAttribute('aria-label','Sisa waktu Mode Jelajah');document.body.append(timer);tick();});
 setInterval(tick,250);setInterval(()=>void window.ArborExplore.sync().catch(()=>{}),10000);document.addEventListener('visibilitychange',()=>{if(!document.hidden){tick();void window.ArborExplore.sync().catch(()=>{});}});
})();