import {productivityCapabilities,executeProductivityOperation} from './ai-connector-productivity-contract.js';

const match=/^#ai-study-(device|operation)=([A-Za-z0-9_-]{43})$/.exec(location.hash);
if(match){
 const [,,id]=match,pairing=match[1]==='device',bridge=()=>window.ACMS_APP_BRIDGE,user=()=>bridge()?.getCurrentUser?.()?.id;
 const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
 const dialog=node('dialog');dialog.className='ai-admin-dialog';dialog.setAttribute('aria-label','Kalender, catatan dan fokus melalui GPT');
 const title=node('h2','Tinjau permintaan GPT'),notice=node('p','Kalender dan kunci enkripsinya tetap di perangkat ini. Periksa akun dan tindakan sebelum menyetujui. Hasil baca hanya dibagikan jika Anda memilih Bagikan hasil.'),details=node('pre'),output=node('pre'),status=node('p','Masuk dengan akun yang terhubung, lalu muat permintaan.');status.setAttribute('role','status');
 const read=node('input'),write=node('input');read.type=write.type='checkbox';const readLabel=node('label'),writeLabel=node('label');readLabel.append(read,' Izinkan pembacaan pada perangkat ini');writeLabel.append(write,' Izinkan perubahan dengan peninjauan setiap operasi');readLabel.hidden=writeLabel.hidden=!pairing;
 const phrase=node('input');phrase.autocomplete='off';phrase.maxLength=6;phrase.setAttribute('aria-label','Ketik SETUJU untuk menyetujui permintaan');
 const load=node('button','Muat permintaan'),approve=node('button','Setujui permintaan ini'),share=node('button','Bagikan hasil ini ke GPT'),close=node('button','Tutup'),revoke=node('button','Cabut akses perangkat'),reconciled=node('button','Hasil sudah tersimpan'),notApplied=node('button','Hasil belum tersimpan');approve.disabled=true;share.hidden=reconciled.hidden=notApplied.hidden=true;
 for(const button of [load,approve,share,close,revoke,reconciled,notApplied]){button.type='button';button.className='button';}
 dialog.append(title,notice,status,details,readLabel,writeLabel,node('label','Ketik SETUJU untuk tindakan yang ditampilkan'),phrase,load,approve,output,share,reconciled,notApplied,revoke,close);document.body.append(dialog);dialog.showModal();
 const pairKey=()=> 'arbor-productivity-pair:'+user(),receiptKey=(owner=user())=> 'arbor-productivity-receipt:'+owner+':'+id;
 const localPair=()=>{try{return JSON.parse(localStorage.getItem(pairKey())||'null');}catch{return null;}};
 const call=(action,body)=>bridge().requestThalamus('/oauth/device/'+action,{method:'POST',body});
 const digest=async value=>btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(value)))))).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
 let review=null,busy=false,result=null,recovery=null;
 const ready=()=>{if(!user()||bridge().isDemoMode?.())throw Error('Masuk dengan akun Arbor Vitae yang terhubung.');if(!navigator.onLine)throw Error('Perangkat offline. Permintaan belum dijalankan.');};
 async function snapshot(op){
  const owner=user(),cap=productivityCapabilities.find(cap=>cap.id===op.capability);if(!cap)throw Error('Fungsi tidak dikenali. Muat ulang aplikasi.');
  let before=null;
  if(cap.write&&op.input.note_id)before=(await window.ACMSFocusBoard.listNotes()).find(row=>row.id===op.input.note_id)||null;
  else if(cap.write&&op.input.event_id)before=await window.ACMSFocusCalendar.getEventById(op.input.event_id);
  else if(op.capability.startsWith('focus_')){const state=window.ACMSFocusPomodoro.getState();before={phase:state.phase,running:state.running,endsAt:state.endsAt,completedFocusSessions:state.completedFocusSessions,settings:window.ACMSFocusPomodoro.getSettings()};}
  else if(cap.write&&op.input.date)before=await window.ACMSFocusCalendar.getEventsForDate(op.input.date);
  if(owner!==user())throw Error('Akun berubah. Muat ulang permintaan.');
  return {owner,capability:op.capability,input:op.input,before};
 }
 load.onclick=async()=>{
  if(busy)return;review=null;result=null;recovery=null;share.hidden=reconciled.hidden=notApplied.hidden=true;approve.disabled=true;output.textContent='';phrase.value='';status.textContent='Memeriksa permintaan…';
  try{
   ready();const owner=user();
   if(pairing){const pair=await call('pair-load',{id});if(owner!==user())throw Error('Akun berubah.');details.textContent=JSON.stringify(pair,null,2);write.disabled=!pair.requested_write;read.checked=write.checked=false;if(pair.state!=='prepared'){status.textContent='Status perangkat: '+pair.state;return;}review={owner,pair};}
   else{
    const pair=localPair();if(!pair||pair.user_id!==owner)throw Error('Pasangkan tab ini melalui tool arbor_pair_productivity_device terlebih dahulu.');
    const operation=await call('load',{id,device_token:pair.device_token});if(operation.device_id!==pair.device_id||operation.user_id!==owner)throw Error('Permintaan ditujukan ke perangkat lain.');
    const prior=JSON.parse(sessionStorage.getItem(receiptKey())||'null');
    if(prior){if(prior.reconciled){status.textContent='Status '+operation.state+' sudah direkonsiliasi. Tindakan tidak diulang.';return;}if(prior.outcome)await call('finish',{id,device_token:pair.device_token,receipt:prior.receipt,state:prior.outcome});status.textContent='Operasi sudah pernah dimulai. Periksa data native; tindakan tidak diulang.';if(operation.state==='uncertain'){const current=await snapshot(operation);if(owner!==user())throw Error('Akun berubah.');details.textContent=JSON.stringify(current,null,2);recovery={owner,pair,operation,receipt:prior.receipt};reconciled.hidden=notApplied.hidden=false;status.textContent='Periksa keadaan terbaru di atas dan di aplikasi. Ketik SETUJU, lalu nyatakan apakah hasil tindakan sebelumnya sudah tersimpan. Ini mencatat pemeriksaan Anda dan tidak menjalankan tindakan ulang.';}return;}
    if(operation.state!=='pending'){status.textContent='Status operasi: '+operation.state;return;}
    const before=await snapshot(operation),hash=await digest(before),reviewed=await call('review',{id,device_token:pair.device_token,snapshot:hash});
    if(owner!==user())throw Error('Akun berubah.');details.textContent=JSON.stringify(before,null,2);review={owner,pair,operation,snapshot:hash,nonce:reviewed.nonce};
   }
   status.textContent='Periksa tindakan dan akun. Ketik SETUJU untuk melanjutkan.';
  }catch(error){status.textContent=error.message;}
 };
 phrase.oninput=()=>{approve.disabled=busy||!review||phrase.value!=='SETUJU';};
 approve.onclick=async()=>{
  if(busy||!review||phrase.value!=='SETUJU')return;busy=true;approve.disabled=true;const captured=review;
  try{
   ready();if(captured.owner!==user())throw Error('Akun berubah.');
   if(pairing){const pair=await call('pair-approve',{id,read:read.checked,write:write.checked});if(captured.owner!==user())throw Error('Akun berubah.');localStorage.setItem(pairKey(),JSON.stringify(pair));status.textContent='Perangkat terhubung. Device ID: '+pair.device_id;}
   else{
    if(!navigator.locks)throw Error('Browser ini belum mendukung penguncian operasi.');
    await navigator.locks.request('arbor-productivity:'+captured.owner,{ifAvailable:true},async lock=>{
     if(!lock)throw Error('Operasi perangkat lain sedang berlangsung.');
     if(captured.owner!==user()||captured.snapshot!==await digest(await snapshot(captured.operation)))throw Error('Data berubah sejak ditinjau. Muat ulang.');
     const started=await call('begin',{id,device_token:captured.pair.device_token,snapshot:captured.snapshot,nonce:captured.nonce}),receipt={receipt:started.receipt},savedReceiptKey=receiptKey(captured.owner);sessionStorage.setItem(savedReceiptKey,JSON.stringify(receipt));
     let outcome='uncertain';
     try{
      ready();if(captured.owner!==user())throw Error('Akun berubah sebelum eksekusi.');
      const data=await executeProductivityOperation(captured.operation.capability,{...captured.operation.input,mutation_id:'gpt-'+id},window);
      if(captured.owner!==user())throw Error('Akun berubah.');
      output.textContent=JSON.stringify(data,null,2);outcome='complete';status.textContent='Operasi native selesai. Hasil di bawah tetap pada perangkat.';
      if(!productivityCapabilities.find(cap=>cap.id===captured.operation.capability).write&&JSON.stringify(data).length<=2000){result={text:JSON.stringify(data),owner:captured.owner,pair:captured.pair};share.hidden=false;}
      else if(!productivityCapabilities.find(cap=>cap.id===captured.operation.capability).write)status.textContent='Hasil tersedia di perangkat. Batasi rentang/pagination agar hasil yang dipilih dapat dibagikan (maksimal 2000 karakter).';
     }finally{receipt.outcome=outcome;sessionStorage.setItem(savedReceiptKey,JSON.stringify(receipt));if(captured.owner===user())await call('finish',{id,device_token:captured.pair.device_token,receipt:started.receipt,state:outcome});}
    });
   }
  }catch(error){status.textContent='Belum terkonfirmasi: '+error.message+' Periksa aplikasi sebelum membuat permintaan baru.';}
  finally{busy=false;review=null;approve.disabled=true;phrase.value='';}
 };
 share.onclick=async()=>{if(!result||busy)return;try{ready();if(result.owner!==user())throw Error('Akun berubah.');if(!confirm('Bagikan hanya hasil yang ditampilkan ke koneksi GPT ini selama dua menit?'))return;await call('share',{id,device_token:result.pair.device_token,summary:result.text});share.hidden=true;result=null;status.textContent='Hasil tersedia selama dua menit. Minta GPT memeriksa request ID yang sama.';}catch(error){status.textContent=error.message;}};
 async function reconcile(state){if(busy||!recovery||phrase.value!=='SETUJU')return;const r=recovery;busy=true;try{ready();if(r.owner!==user())throw Error('Akun berubah.');const current=await snapshot(r.operation);if(r.owner!==user())throw Error('Akun berubah.');await call('reconcile',{id,device_token:r.pair.device_token,receipt:r.receipt,state,snapshot:await digest(current),confirmed:true});sessionStorage.setItem(receiptKey(r.owner),JSON.stringify({receipt:r.receipt,outcome:state,reconciled:true}));status.textContent='Status '+state+' dicatat berdasarkan pemeriksaan Anda. Tindakan tidak dijalankan ulang.';recovery=null;reconciled.hidden=notApplied.hidden=true;}catch(error){status.textContent=error.message;}finally{busy=false;}}
 reconciled.onclick=()=>void reconcile('complete');notApplied.onclick=()=>void reconcile('failed');
 revoke.onclick=async()=>{if(busy)return;try{await call('pair-revoke',{id:pairing?id:localPair()?.device_id});localStorage.removeItem(pairKey());review=result=recovery=null;approve.disabled=true;share.hidden=reconciled.hidden=notApplied.hidden=true;details.textContent=output.textContent='';status.textContent='Akses perangkat dicabut.';}catch(error){status.textContent=error.message;}};
 close.onclick=()=>dialog.close();
 window.addEventListener('acms:session-change',()=>{review=result=recovery=null;approve.disabled=true;share.hidden=reconciled.hidden=notApplied.hidden=true;details.textContent=output.textContent='';status.textContent='Sesi berubah. Muat ulang untuk memeriksa akun.';});
}
