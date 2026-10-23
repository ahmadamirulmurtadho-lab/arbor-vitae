(() => {
  'use strict';
  async function read({persona,offset=0,limit=5}){
    const bridge=window.ACMS_APP_BRIDGE,owner=bridge?.getCurrentUser?.()?.id;
    if(!owner||bridge.isDemoMode?.())throw Error('Masuk dengan akun aktif.');
    let rows;
    if(persona==='ami')rows=await window.ACMSCompanionAmiChat.readMessages();
    else {
      if(!['fifi','fafa'].includes(persona))throw Error('Persona tidak valid.');
      if(persona==='fifi')await window.ACMSCompanionChatStore.restoreRecent();
      rows=window.ACMSCompanionChatStore.getMessages(persona);
    }
    if(owner!==bridge.getCurrentUser()?.id)throw Error('Sesi akun berubah.');
    const start=Math.max(0,Math.floor(offset)),size=Math.max(1,Math.min(20,Math.floor(limit)));
    return {persona,scope:persona==='fafa'?'current_session':'available_history',records:rows.slice(start,start+size).map(row=>({role:row.role,text:String(row.text||row.content||'').slice(0,20000),created_at:row.created_at||row.createdAt||null})),next_offset:start+size<rows.length?start+size:null};
  }
  window.ArborConsultations=Object.freeze({read});
})();
