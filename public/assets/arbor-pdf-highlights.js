(()=>{
  'use strict';
  const layers=new Map();let completed=false,serial=0,popup=null,pending=null,dbPromise;
  const actor=()=>window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  function database(){
    if(!dbPromise)dbPromise=new Promise((resolve,reject)=>{
      const request=indexedDB.open('arbor-vitae-pdf-highlights',1);
      request.onupgradeneeded=()=>request.result.createObjectStore('marks',{keyPath:'id'}).createIndex('page','pageKey');
      request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error);
    }).catch(error=>{dbPromise=null;throw error;});
    return dbPromise;
  }
  async function transaction(mode,operation){
    const db=await database();
    return new Promise((resolve,reject)=>{
      const tx=db.transaction('marks',mode),request=operation(tx.objectStore('marks'));
      tx.oncomplete=()=>resolve(request?.result);tx.onerror=tx.onabort=()=>reject(tx.error||Error('HIGHLIGHT_STORAGE_FAILED'));
    });
  }
  function hide(){if(popup)popup.hidden=true;pending=null;}
  function notify(){window.ACMS_APP_BRIDGE?.notify?.('Stabilo belum dapat disimpan di browser. Coba lagi.','warning',5000);}
  async function renderLayer(layer,context){
    const generation=serial,user=actor();if(!user||!context.bookId||!context.fingerprint)return;
    const key=JSON.stringify([user,context.bookId,context.fingerprint,context.page]);
    const text=[...layer.querySelectorAll('span')].map(item=>item.textContent).join('\n');
    const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text));
    if(generation!==serial||user!==actor()||!layer.isConnected)return;
    const textHash=[...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
    const state={...context,user,pageKey:key,textHash,generation};layers.set(layer,state);
    for(const [old] of layers)if(!old.isConnected)layers.delete(old);
    try{
      const marks=await transaction('readonly',store=>store.index('page').getAll(key));
      if(generation!==serial||user!==actor()||layers.get(layer)!==state)return;
      layer.querySelectorAll('.av-pdf-highlight-box').forEach(box=>box.remove());
      if(!completed)return;
      for(const mark of marks){
        if(mark.textHash!==textHash)continue;
        for(const rect of mark.rects){
          const box=document.createElement('div');box.className='av-pdf-highlight-box';box.dataset.highlightId=mark.id;
          Object.assign(box.style,{left:rect.x*100+'%',top:rect.y*100+'%',width:rect.w*100+'%',height:rect.h*100+'%'});layer.prepend(box);
        }
      }
      if(!window.getSelection()?.isCollapsed)selectionChanged();
    }catch{notify();}
  }
  function show(action,items,rect){
    if(!popup){
      popup=document.createElement('button');popup.type='button';popup.className='av-pdf-highlight-action';popup.hidden=true;
      popup.onpointerdown=event=>event.preventDefault();
      popup.onclick=async()=>{
        const task=pending;if(!task||task.serial!==serial||task.user!==actor()||!completed)return;
        popup.disabled=true;
        try{
          const status=await window.ArborLibraryOffline?.getStatus(task.items[0].state.bookId);
          if(!status?.completed||task.serial!==serial||task.user!==actor())return;
          await transaction('readwrite',store=>{for(const item of task.items){if(task.action==='delete')store.delete(item.id);else store.put({id:crypto.randomUUID(),pageKey:item.state.pageKey,textHash:item.state.textHash,rects:item.rects});}});
          if(task.serial!==serial||task.user!==actor())return;
          hide();window.getSelection()?.removeAllRanges();
          for(const [layer,state] of layers)void renderLayer(layer,state);
        }catch{notify();}finally{popup.disabled=false;}
      };
      document.getElementById('learningDocumentReader')?.append(popup);
    }
    pending={action,items,serial,user:actor()};popup.textContent=action==='delete'?'Hapus Stabilo':'Stabilo';popup.hidden=false;
    popup.style.left=Math.max(8,Math.min(innerWidth-popup.offsetWidth-8,rect.left))+'px';
    popup.style.top=Math.max(8,Math.min(innerHeight-popup.offsetHeight-8,rect.top-popup.offsetHeight-8))+'px';
  }
  function selectionChanged(){
    if(!completed){hide();return;}
    const selection=window.getSelection();if(!selection?.rangeCount||selection.isCollapsed){if(document.activeElement!==popup&&pending?.action!=='delete')hide();return;}
    const range=selection.getRangeAt(0),items=[],deletions=[];let fullyMarked=true;
    for(const [layer,state] of layers){
      if(!layer.isConnected||state.user!==actor()||state.generation!==serial||!range.intersectsNode(layer))continue;
      const bounds=layer.getBoundingClientRect();if(!bounds.width||!bounds.height)continue;
      const clipped=range.cloneRange();
      if(!layer.contains(range.startContainer))clipped.setStart(layer,0);
      if(!layer.contains(range.endContainer))clipped.setEnd(layer,layer.childNodes.length);
      const rects=[...clipped.getClientRects()].filter(r=>r.width>0&&r.height>0&&r.width<bounds.width*.99).map(r=>({x:Math.max(0,(r.left-bounds.left)/bounds.width),y:Math.max(0,(r.top-bounds.top)/bounds.height),w:Math.min(r.width/bounds.width,1),h:Math.min(r.height/bounds.height,1)}));
      const unique=[...new Map(rects.map(rect=>[[rect.x,rect.y,rect.w,rect.h].map(value=>value.toFixed(6)).join(':'),rect])).values()];
      if(unique.length){
        items.push({state,rects:unique});
        const marks=[...layer.querySelectorAll('.av-pdf-highlight-box')].map(box=>({id:box.dataset.highlightId,x:parseFloat(box.style.left)/100,y:parseFloat(box.style.top)/100,w:parseFloat(box.style.width)/100,h:parseFloat(box.style.height)/100}));
        for(const rect of unique){
          const match=marks.find(mark=>rect.x+rect.w/2>=mark.x&&rect.x+rect.w/2<=mark.x+mark.w&&rect.y+rect.h/2>=mark.y&&rect.y+rect.h/2<=mark.y+mark.h);
          if(match)deletions.push({id:match.id,state});else fullyMarked=false;
        }
      }
    }
    if(items.length)show(fullyMarked&&deletions.length?'delete':'add',fullyMarked&&deletions.length?[...new Map(deletions.map(item=>[item.id,item])).values()]:items,range.getBoundingClientRect());else hide();
  }
  document.addEventListener('selectionchange',selectionChanged);
  document.addEventListener('pointerdown',event=>{if(popup&&!popup.contains(event.target))hide();});
  document.addEventListener('pointerup',event=>{
    if(!completed)return;
    if(!window.getSelection()?.isCollapsed){selectionChanged();return;}
    for(const [layer,state] of layers){
      if(!layer.isConnected||state.user!==actor())continue;
      const hits=[...layer.querySelectorAll('.av-pdf-highlight-box')].filter(box=>{const r=box.getBoundingClientRect();return event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;});
      if(hits.length){show('delete',[...new Set(hits.map(box=>box.dataset.highlightId))].map(id=>({id,state})),hits[0].getBoundingClientRect());return;}
    }
  });
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&popup&&!popup.hidden){event.preventDefault();event.stopImmediatePropagation();hide();}});
  document.addEventListener('scroll',hide,true);window.addEventListener('resize',hide);
  function clear(){serial++;layers.clear();completed=false;hide();document.querySelectorAll('.av-pdf-highlight-box').forEach(box=>box.remove());}
  async function getPageExcerpt(page){
    const user=actor(),generation=serial,result=[];
    for(const [layer,state] of layers){
      if(state.page!==page||state.user!==user||!layer.isConnected)continue;
      const marks=await transaction('readonly',store=>store.index('page').getAll(state.pageKey));
      if(user!==actor()||generation!==serial)return '';
      const rects=marks.filter(mark=>mark.textHash===state.textHash).flatMap(mark=>mark.rects),area=layer.getBoundingClientRect();
      if(!area.width||!area.height)continue;
      for(const span of layer.querySelectorAll('span')){
        const rect=span.getBoundingClientRect(),x=(rect.left-area.left)/area.width,y=(rect.top-area.top)/area.height,w=rect.width/area.width,h=rect.height/area.height;
        if(rects.some(mark=>x<mark.x+mark.w&&x+w>mark.x&&y<mark.y+mark.h&&y+h>mark.y))result.push(span.textContent);
      }
    }
    return result.join(' ').slice(0,3000);
  }
  window.addEventListener('acms:session-change',clear);
  window.ArborPdfHighlights=Object.freeze({renderLayer,getPageExcerpt,setOffline(value){const changed=completed!==Boolean(value);completed=Boolean(value);if(changed){hide();for(const [layer,state] of layers)void renderLayer(layer,state);}},clear});
})();
