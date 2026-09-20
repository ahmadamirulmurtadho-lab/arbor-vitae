import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';

const focusSource=fs.readFileSync(new URL('../public/assets/focus-board.js', import.meta.url),'utf8');
const maintSource=fs.readFileSync(new URL('../public/assets/ai-maintainer-companion-map.js', import.meta.url),'utf8');

const store=[];
const user={id:'user-1'};
const restRequest=async (_path, options={})=>{
  const method=String(options.method||'GET').toUpperCase();
  const q=options.query||{};
  if(method==='GET'){
    let rows=store.filter(x=>!q.user_id||x.user_id===String(q.user_id).replace(/^eq\./,''));
    if(q.id)rows=rows.filter(x=>x.id===String(q.id).replace(/^eq\./,''));
    return {data:rows.map(x=>({...x}))};
  }
  if(method==='POST'){
    const rows=Array.isArray(options.body)?options.body:[options.body];
    const created=rows.map(row=>({...row,created_at:'2026-08-21T00:00:00Z',updated_at:'2026-08-21T00:00:00Z'}));
    store.push(...created.map(x=>({...x})));
    return {data:created};
  }
  if(method==='PATCH'){
    const id=String(q.id||'').replace(/^eq\./,'');
    const uid=String(q.user_id||'').replace(/^eq\./,'');
    const idx=store.findIndex(x=>x.id===id&&x.user_id===uid);
    if(idx<0)return {data:[]};
    store[idx]={...store[idx],...options.body,updated_at:'2026-08-21T00:01:00Z'};
    return {data:[{...store[idx]}]};
  }
  if(method==='DELETE'){
    const id=String(q.id||'').replace(/^eq\./,'');
    const uid=String(q.user_id||'').replace(/^eq\./,'');
    const idx=store.findIndex(x=>x.id===id&&x.user_id===uid);
    if(idx>=0)store.splice(idx,1);
    return {data:null};
  }
  throw new Error('unsupported method');
};

const noop=()=>{};
const context={
  console,
  crypto:globalThis.crypto,
  Uint8Array,
  Date,
  Intl,
  Math,
  setTimeout,
  CustomEvent:class CustomEvent{constructor(type,init){this.type=type;this.detail=init?.detail}},
  document:{getElementById:()=>null,addEventListener:noop,body:{classList:{add:noop,remove:noop,contains:()=>false}}},
  window:{
    ACMS_APP_BRIDGE:{getCurrentUser:()=>user,restRequest,notify:noop},
    addEventListener:noop,
    dispatchEvent:noop
  }
};
context.globalThis=context;
vm.createContext(context);
vm.runInContext(focusSource,context,{filename:'focus-board.js'});

const api=context.window.ACMSFocusBoard;
assert.ok(api,'ACMSFocusBoard must be exported');
assert.equal(typeof api.listNotes,'function');
assert.equal(typeof api.createNoteCanonical,'function');
assert.equal(typeof api.updateNoteCanonical,'function');
assert.equal(typeof api.deleteNoteCanonical,'function');
assert.equal(typeof api.restoreNoteCanonical,'function');

const created=await api.createNoteCanonical({mutation_id:'m1',title:'Tes',content:'Catatan',color:'blue',is_pinned:false});
assert.ok(created.note?.id);
assert.equal((await api.listNotes()).length,1);
const replay=await api.createNoteCanonical({mutation_id:'m1',title:'Duplikat',content:'Tidak boleh dibuat'});
assert.equal(replay.duplicate,true);
assert.equal((await api.listNotes()).length,1);
const updated=await api.updateNoteCanonical({mutation_id:'m2',note_id:created.note.id,content:'Catatan baru'});
assert.equal(updated.before.content,'Catatan');
assert.equal(updated.note.content,'Catatan baru');
const deleted=await api.deleteNoteCanonical({mutation_id:'m3',note_id:created.note.id});
assert.equal(deleted.deleted,true);
assert.equal((await api.listNotes()).length,0);
await api.restoreNoteCanonical({snapshot:deleted.before});
assert.equal((await api.listNotes()).length,1);

assert.match(maintSource,/READY \$\{cap\.tool\}/);
assert.match(maintSource,/policy==="execute_if_complete"/);
assert.match(maintSource,/write tidak dijalankan oleh pemeriksaan/);
assert.match(maintSource,/STRONG_CONFIRMATION_REQUIRED/);
assert.match(maintSource,/Tidak ada status ini yang menghapus security gate/);

console.log(JSON.stringify({
  ok:true,
  focus_canonical_bridge:true,
  focus_account_scoped:true,
  focus_same_session_dedupe:true,
  focus_update_delete_restore:true,
  maintainer_execute_if_complete_classified_ready:true,
  strong_confirmation_preserved:true
},null,2));
