(() => {
  'use strict';
  const $=id=>document.getElementById(id),path='/api/maintainer-explore';
  let revision=null,busy=false,generation=0;
  const owner=()=>window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  const controls=()=>[$('maintainerExploreValue'),$('maintainerExploreUnit'),$('maintainerExploreSave')];
  function status(text){$('maintainerExploreStatus').textContent=text;}
  function locked(){controls().forEach(n=>n.disabled=busy||!revision);$('maintainerExploreLoad').disabled=busy;}
  function fill(data){
    const minutes=data.settings.duration_minutes,hours=minutes%60===0;
    revision=data.settings.revision;$('maintainerExploreUnit').value=hours?'hours':'minutes';$('maintainerExploreValue').value=hours?minutes/60:minutes;
    $('maintainerExploreValue').max=hours?24:1440;$('maintainerExploreValue').min=hours?1/60:1;
    $('maintainerExploreCurrent').textContent='Durasi tersimpan: '+minutes+' menit'+(minutes>=60?' ('+(minutes/60).toLocaleString('id-ID')+' jam)':'')+'. Berlaku untuk semua sesi demo baru.';
  }
  async function request(method,body){
    const account=owner(),serial=++generation;busy=true;locked();status(method==='GET'?'Memuat durasi demo…':'Menyimpan durasi demo…');
    try{
      const response=await window.ACMS_APP_BRIDGE.requestAIMaintainer(path,{method,body,expectedUserId:account}),data=await response.json();
      if(serial!==generation||account!==owner())return;
      if(!response.ok||!data.ok)throw Error(data.error?.message||'Durasi demo belum dapat diproses.');
      fill(data);status(method==='GET'?'Durasi siap diubah.':'Durasi demo global tersimpan. Sesi yang sudah berjalan tetap memakai waktu selesai sebelumnya.');
      if(method==='POST')void window.ArborExploreDuration?.refresh();
    }catch(error){if(serial===generation&&account===owner()){revision=null;status(error.message||'Durasi demo belum dapat diproses.');}}
    finally{if(serial===generation){busy=false;locked();}}
  }
  function save(){
    const number=Number($('maintainerExploreValue').value),raw=number*($('maintainerExploreUnit').value==='hours'?60:1),minutes=Math.round(raw);
    if(!Number.isFinite(raw)||minutes<1||minutes>1440||Math.abs(raw-minutes)>1e-6){status('Isi durasi 1 menit sampai 24 jam, dalam kelipatan satu menit.');return;}
    void request('POST',{duration_minutes:minutes,expected_revision:revision});
  }
  function init(){
    if(!$('maintainerExploreLoad'))return;
    $('maintainerExploreLoad').onclick=()=>void request('GET');$('maintainerExploreSave').onclick=save;
    $('maintainerExploreUnit').onchange=()=>{const hours=$('maintainerExploreUnit').value==='hours';$('maintainerExploreValue').max=hours?24:1440;$('maintainerExploreValue').min=hours?1/60:1;};
    window.addEventListener('acms:system-maintainer-card-change',event=>{if(event.detail?.card_id==='systemMaintainerCardExplore'&&!busy)void request('GET');});
    window.addEventListener('acms:session-change',()=>{generation++;revision=null;busy=false;$('maintainerExploreCurrent').textContent='Durasi belum dimuat.';status('Muat ulang dengan sesi Administrator Utama.');locked();});
    locked();
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',init,{once:true});else init();
})();
