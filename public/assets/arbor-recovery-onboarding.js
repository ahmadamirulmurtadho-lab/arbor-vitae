(() => {
  'use strict';
  let active=null,issuedKey='',owner='',activeOptions=null,resumeOptions=null;
  const node=(tag,text)=>{const el=document.createElement(tag);if(text!==undefined)el.textContent=text;return el;};
  function signOut(){clear();document.getElementById('launcherLogoutButton')?.click();}
  function clear(){issuedKey='';active?.remove();active=null;owner='';activeOptions=null;}
  async function ensure({request,userId,hide,complete,force=false}){
    const sameAccount=()=>!window.ACMS_APP_BRIDGE?.getCurrentUser||window.ACMS_APP_BRIDGE.getCurrentUser()?.id===userId;
    if(!sameAccount())return false;
    let current;
    try{current=await request();}catch(error){
      if(!sameAccount())return false;
      clear();hide();owner=userId;activeOptions={request,userId,hide,complete,force};const root=node('dialog');root.id='arborRecoveryOnboarding';root.className='recovery-onboarding';const card=node('div');card.append(node('h1','Recovery Key belum dapat diperiksa'),node('p',error.status===403?'Akun sedang dibatasi. Gunakan prosedur dukungan resmi Arbor Vitae.':'Akun Anda tetap tersimpan. Sambungkan kembali untuk melanjutkan sebelum pembayaran.'));const retry=node('button','Coba lagi');retry.type='button';retry.onclick=()=>{clear();void ensure({request,userId,hide,complete,force});};const exit=node('button','Keluar akun');exit.type='button';exit.onclick=signOut;card.append(retry,exit);root.append(card);document.body.append(root);active=root;root.addEventListener('cancel',event=>event.preventDefault());root.showModal();retry.focus();return false;
    }
    if(!sameAccount())return false;
    if(!current.required&&!current.issued&&!force){clear();return true;}
    if(!force&&current.acknowledged&&current.state==='ISSUED'){clear();return true;}
    if(active&&owner===userId){hide();return false;}
    clear();owner=userId;activeOptions={request,userId,hide,complete,force};hide();
    const root=node('dialog');root.id='arborRecoveryOnboarding';root.className='recovery-onboarding';root.setAttribute('aria-labelledby','recoveryOnboardingTitle');root.setAttribute('data-private','true');root.setAttribute('data-sentry-mask','true');
    const card=node('div'),heading=node('h1','Simpan Recovery Key Anda');heading.id='recoveryOnboardingTitle';heading.tabIndex=-1;
    card.append(heading,node('p','Recovery Key merupakan kunci pemulihan akun yang digunakan apabila Anda kehilangan akses ke metode autentikasi utama. Simpan kunci ini di tempat yang aman dan jangan membagikannya kepada siapa pun.'));
    const message=node('p');message.setAttribute('role','status');let revision=current.revision;
    const secret=node('output');secret.className='recovery-key-output';secret.hidden=true;
    const controls=node('div'),copy=node('button','Salin Recovery Key'),download=node('button','Unduh Recovery Key');copy.type=download.type='button';controls.append(copy,download);controls.hidden=true;
    const warning=node('p','Kunci hanya ditampilkan satu kali. Jika halaman ditutup atau dimuat ulang, kunci lama tidak dapat ditampilkan kembali.');
    const label=node('label'),check=node('input');check.type='checkbox';label.append(check,node('span','Saya telah menyimpan Recovery Key di tempat yang aman'));label.hidden=true;
    const next=node('button',force?'Selesai':'Lanjutkan ke Pembayaran');next.type='button';next.disabled=true;next.hidden=true;
    const retry=node('button',current.issued?'Buat kunci pengganti':'Terbitkan Recovery Key');retry.type='button';
    const reauthenticate=current.issued||!current.required;
    const password=node('input');password.type='password';password.autocomplete='current-password';password.maxLength=128;password.setAttribute('aria-label','Kata sandi saat ini');password.placeholder='Kata sandi saat ini';password.hidden=!reauthenticate;
    if(!current.required&&!current.issued)message.textContent='Masukkan kata sandi saat ini untuk menerbitkan Recovery Key akun. Catatan lama yang masih terenkripsi tetap memerlukan kunci lamanya untuk dipulihkan.';
    if(current.issued)message.textContent=current.state==='RECOVERING'?'Pemulihan sebelumnya belum memiliki hasil pasti. Hubungi dukungan melalui prosedur resmi; kunci tidak akan diganti selama operasi tersebut berlangsung.':'Kunci sebelumnya tidak dapat ditampilkan kembali. Masukkan kata sandi saat ini untuk menggantinya; kunci lama akan dinonaktifkan.';
    if(force){const cancel=node('button','Tutup');cancel.type='button';cancel.onclick=()=>{clear();};card.append(cancel);}
    retry.disabled=current.state==='RECOVERING';
    const exit=node('button','Keluar akun');exit.type='button';exit.onclick=signOut;
    card.append(message,secret,controls,warning,password,retry,label,next,exit);root.append(card);document.body.append(root);active=root;root.addEventListener('cancel',event=>event.preventDefault());root.showModal();heading.focus();
    const live=()=>active===root&&owner===userId&&sameAccount();
    async function issue(){
      if(!live())return;
      retry.disabled=true;message.textContent='Menyiapkan kunci pemulihan…';
      try{
        const result=await request({action:revision?'regenerate':'issue',...(revision?{revision}:{}),...(revision||reauthenticate?{current_password:password.value}:{})});password.value='';
        if(!live())return;issuedKey=result.recovery_key;revision=result.revision;if(!issuedKey)throw Error('RECOVERY_KEY_NOT_RETURNED');
        secret.textContent=issuedKey;secret.hidden=false;controls.hidden=false;label.hidden=false;next.hidden=false;retry.hidden=true;password.hidden=true;message.textContent='Simpan kunci sebelum melanjutkan. Kunci ini tidak mengaktifkan layanan berbayar.';
      }catch(error){password.value='';if(!live())return;message.textContent=error.code==='RECOVERY_ALREADY_ISSUED'?'Kunci sudah diterbitkan, tetapi tanggapan terputus. Muat ulang halaman untuk menggantinya dengan kata sandi.':error.code==='RATE_LIMITED'?'Terlalu banyak percobaan. Tunggu 15 menit sebelum mencoba kembali.':'Kunci belum dapat diterbitkan. Periksa koneksi dan kata sandi. Akun yang sama tetap tersimpan.';retry.disabled=false;
        try{const stored=await request();if(live()&&stored.issued&&!issuedKey){revision=stored.revision;password.hidden=false;retry.textContent='Buat kunci pengganti';retry.disabled=stored.state==='RECOVERING';message.textContent=stored.state==='RECOVERING'?'Pemulihan sebelumnya belum memiliki hasil pasti. Gunakan prosedur dukungan resmi.':'Kunci sudah diterbitkan, tetapi tampilannya terputus. Masukkan kata sandi untuk menggantinya; kunci lama akan dinonaktifkan.';}}catch{}
      }
    }
    retry.onclick=()=>void issue();check.onchange=()=>{next.disabled=!check.checked||!issuedKey;};
    copy.onclick=async()=>{if(!live())return;try{await navigator.clipboard.writeText(issuedKey);message.textContent='Recovery Key disalin.';}catch{message.textContent='Penyalinan otomatis tidak tersedia. Pilih dan salin kunci dari kotak di atas.';const selection=getSelection(),range=document.createRange();range.selectNodeContents(secret);selection.removeAllRanges();selection.addRange(range);}};
    download.onclick=()=>{
      if(!live())return;
      const text='ARBOR VITAE — ACCOUNT RECOVERY KEY\n\nRecovery Key:\n'+issuedKey+'\n\nSimpan file ini secara aman.\nJangan membagikan Recovery Key kepada siapa pun, termasuk pihak yang mengaku sebagai administrator.\nRecovery Key hanya digunakan melalui prosedur pemulihan akun resmi Arbor Vitae.\n';
      const url=URL.createObjectURL(new Blob([text],{type:'text/plain;charset=utf-8'})),link=node('a');link.href=url;link.download='Arbor-Vitae-Recovery-Key.txt';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);message.textContent='Unduhan Recovery Key disiapkan di perangkat ini.';
    };
    next.onclick=async()=>{if(!live()||!check.checked||!issuedKey)return;next.disabled=true;try{await request({action:'acknowledge',revision,saved:true});if(!live())return;clear();await complete();}catch{message.textContent='Konfirmasi belum tersimpan. Coba lagi; simpan salinan kunci Anda.';next.disabled=false;}};
    if(!current.issued&&current.required)await issue();return false;
  }
  window.addEventListener('pagehide',()=>{resumeOptions=activeOptions;clear();});
  window.addEventListener('pageshow',event=>{const options=resumeOptions;resumeOptions=null;if(event.persisted&&options&&window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id===options.userId)void ensure(options);});
  window.addEventListener('acms:session-change',event=>{if(!event.detail?.authenticated||owner&&owner!==event.detail.userId)clear();});
  window.ArborRecoveryOnboarding=Object.freeze({ensure,clear});
})();
