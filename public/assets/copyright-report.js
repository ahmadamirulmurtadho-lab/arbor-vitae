(() => {
  'use strict';
  const form=document.getElementById('copyrightReportForm'),status=document.getElementById('copyrightReportStatus'),button=form.querySelector('button[type="submit"]');
  form.addEventListener('submit',async event=>{
    event.preventDefault();if(button.disabled||!form.reportValidity())return;
    const body=Object.fromEntries(new FormData(form));body.truthful=form.elements.truthful.checked;
    button.disabled=true;status.textContent='Menyimpan laporan…';
    const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),20000);
    try{
      const response=await fetch('/api/learning/copyright-report',{method:'POST',credentials:'omit',cache:'no-store',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
      const data=await response.json();
      if(!response.ok||!data.ok)throw Error(data?.error?.message||'Laporan belum tersimpan. Silakan coba lagi.');
      status.textContent=`Laporan tersimpan. Referensi: ${data.reference}. Simpan referensi ini untuk tindak lanjut.`;form.reset();
    }catch(error){status.textContent=error.name==='AbortError'?'Laporan belum dapat dikonfirmasi. Coba kirim kembali; laporan yang sama tidak digandakan dalam jam yang sama.':error.message;}
    finally{clearTimeout(timer);button.disabled=false;}
  });
})();
