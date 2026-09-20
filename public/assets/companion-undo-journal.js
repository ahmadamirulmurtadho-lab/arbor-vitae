(() => {
  "use strict";
  const VERSION="rc35l-r3c6";
  const MAX_ENTRIES=10, TTL_MS=5*60*1000;
  const entries=[];
  function bridge(){return window.ACMS_APP_BRIDGE;}
  function owner(){const u=bridge()?.getCurrentUser?.();return u?.id?String(u.id):"";}
  function demo(){return Boolean(bridge()?.isDemoMode?.());}
  function now(){return Date.now();}
  function clone(v){try{return JSON.parse(JSON.stringify(v));}catch(_){return v;}}
  function purge(){const t=now();for(let i=entries.length-1;i>=0;i--){if(entries[i].expiresAt<=t)entries.splice(i,1);}while(entries.length>MAX_ENTRIES)entries.shift();}
  function record(input={}){
    const userId=owner();if(!userId)return null;purge();
    const entry={
      id:String(input.id||`undo-${tHex()}-${Math.random().toString(36).slice(2,8)}`),userId,demo:demo(),
      capabilityId:String(input.capabilityId||""),entityType:String(input.entityType||""),entityId:String(input.entityId||""),
      label:String(input.label||"Perubahan terakhir").slice(0,220),before:clone(input.before??null),after:clone(input.after??null),
      meta:clone(input.meta||{}),createdAt:now(),expiresAt:now()+TTL_MS,reversible:input.reversible!==false
    };
    entries.push(entry);purge();return clone(entry);
  }
  function tHex(){return now().toString(16);}
  function compatible(entry){return Boolean(entry&&entry.userId===owner()&&entry.demo===demo()&&entry.reversible&&entry.expiresAt>now());}
  function latest(filter={}){purge();for(let i=entries.length-1;i>=0;i--){const e=entries[i];if(!compatible(e))continue;if(filter.entityType&&e.entityType!==filter.entityType)continue;if(filter.capabilityId&&e.capabilityId!==filter.capabilityId)continue;return clone(e);}return null;}
  function get(id){purge();const e=entries.find(x=>x.id===String(id||""));return compatible(e)?clone(e):null;}
  function consume(id){purge();const idx=entries.findIndex(x=>x.id===String(id||""));if(idx<0||!compatible(entries[idx]))return null;return clone(entries.splice(idx,1)[0]);}
  function remove(id){const idx=entries.findIndex(x=>x.id===String(id||""));if(idx>=0)entries.splice(idx,1);}
  function clear(){entries.splice(0,entries.length);}
  function list(){purge();return entries.filter(compatible).map(clone).reverse();}
  window.addEventListener("acms:session-change",clear);
  window.addEventListener("acms:demo-mode-change",clear);
  window.ACMSCompanionUndoJournal=Object.freeze({version:VERSION,record,latest,get,consume,remove,clear,list,ttl_ms:TTL_MS,max_entries:MAX_ENTRIES});
})();
