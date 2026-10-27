(() => {
 'use strict';
 const explorer=window.ArborExplore;
 if(explorer){const help=document.getElementById('learningEncephalonBookFileHelp');if(help)help.textContent='PDF demo maksimal 20 MiB. Berkas hanya tersedia di ruang demo pribadi dan dihapus setelah sesi berakhir.';}
 class ExploreDataClient{
  constructor(session){this.session={access_token:session.access_token,expires_at:session.expires_at/1000,user:session.user};}
  async ensureFreshSession(){if(!explorer.isActive())throw Object.assign(Error('Sesi demo berakhir.'),{status:410});return this.session;}
  async withSessionRetry(action){return action(await this.ensureFreshSession());}
  async restRequest(table,options={}){
   const finance=await window.ACMS_FINANCE_SYNC?.rest(table,options);if(finance)return finance;
   const response=await fetch('/api/explore/rest',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({table,method:options.method||'GET',query:options.query||{},body:options.body})});
   const value=await response.json();if(!response.ok)throw Object.assign(Error(value.error?.message||'Data demo belum tersedia.'),{status:response.status,code:value.error?.code});return {data:value.data,response};
  }
  rawRestRequest(...args){return this.restRequest(...args);}
  async selectAll(table,query={}){return (await this.restRequest(table,{query})).data||[];}
  async selectAllMany(queries){return Promise.all(queries.map(q=>this.selectAll(q.table,q.query)));}
  async insert(table,body){return (await this.restRequest(table,{method:'POST',body,headers:{Prefer:'return=representation'}})).data;}
  async update(table,id,body){return (await this.restRequest(table,{method:'PATCH',query:{id:'eq.'+id},body})).data[0]||null;}
  async updateBy(table,column,value,body){return (await this.restRequest(table,{method:'PATCH',query:{[column]:'eq.'+value},body})).data[0]||null;}
  async delete(table,id){return (await this.restRequest(table,{method:'DELETE',query:{id:'eq.'+id}})).data;}
  async upsert(table,body,on_conflict){return (await this.restRequest(table,{method:'POST',query:{on_conflict},body})).data;}
  async rpc(name,body){return (await this.restRequest('rpc/'+name,{method:'POST',body})).data;}
  async signOut(){explorer.finish();}
  async getUser(){return this.session.user;}
  async createSignedUrl(){throw Error('Aset privat pelanggan tidak tersedia dalam demo.');}
 }
 window.ArborExploreClient=ExploreDataClient;
 const durationLabel=document.getElementById('exploreDurationLabel');
 let durationSerial=0;
 async function refreshDuration(){
  if(!durationLabel)return;const serial=++durationSerial;
  try{const r=await fetch('/api/explore/config',{cache:'no-store'}),b=await r.json();if(serial!==durationSerial)return;if(!r.ok||!Number.isSafeInteger(b.duration_minutes)||b.duration_minutes<1)throw Error('duration unavailable');const m=b.duration_minutes;durationLabel.textContent=m>=60&&m%60===0?(m/60)+' jam':m+' menit';}
  catch{if(serial===durationSerial)durationLabel.textContent='Durasi demo';}
 }
 window.ArborExploreDuration=Object.freeze({refresh:refreshDuration});void refreshDuration();
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refreshDuration();});
 const button=document.getElementById('startExploreButton');
 button?.addEventListener('click',async()=>{
  button.disabled=true;const notice=document.getElementById('loginNotice');
  try{const r=await fetch('/api/explore/start',{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:'{}'});const b=await r.json();if(!r.ok)throw Error(b.error?.message||'Demo belum tersedia.');location.assign(b.location);}
  catch(error){if(notice){notice.textContent=error.message;notice.classList.remove('hidden');}button.disabled=false;}
 });
 if(new URL(location.href).searchParams.get('register')==='1')window.addEventListener('acms:auth-ready',()=>setTimeout(()=>document.getElementById('openRegistrationButton')?.click(),100),{once:true});
})();