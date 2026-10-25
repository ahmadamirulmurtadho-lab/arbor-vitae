(() => {
 'use strict';
 const root=document.getElementById('launcherView');if(!root)return;
 const node=(tag,text,cls)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(cls)n.className=cls;return n;};
 const learning=document.getElementById('openLearningWorkspaceButton'),finance=document.getElementById('openAcmsWorkspaceButton'),logout=document.getElementById('launcherLogoutButton'),title=document.getElementById('arborLauncherTitle');
 const pendingImages=new Map();
 const syncPortalImages=()=>{if(root.hidden||root.classList.contains('hidden'))return;for(const [image,source] of pendingImages){image.src=source;pendingImages.delete(image);}};
 function loadImage(image,path,onFailure=()=>{}){
   image.decoding='async';image.loading='eager';let retried=false;
   image.onerror=()=>{if(!retried){retried=true;image.src=path+'?portal=058&retry=1';}else{image.hidden=true;onFailure();}};
   pendingImages.set(image,path+'?portal=058');syncPortalImages();
 }
 const scene=node('div',undefined,'portal-scene'),brand=node('header',undefined,'portal-brand'),mark=node('img');loadImage(mark,'/assets/portal-057/arbor_vitae_logo.png',()=>{title.className='portal-brand-fallback';});mark.alt='Arbor Vitae';title.textContent='Arbor Vitae';title.className='sr-only';brand.append(mark,title);scene.append(brand);
 const portals=[learning,finance];portals.forEach((button,i)=>{button.className='portal-hitbox '+(i?'portal-finance':'portal-learning');button.setAttribute('aria-label',i?'Buka Arbor Vitae Finance':'Buka Arbor Vitae Learning');for(const child of button.children)child.hidden=true;scene.append(button);});
 const musicButtons=[1,3,7].map((variant,index)=>{const button=node('button',undefined,'portal-corner portal-music-toggle portal-music-'+index),icon=node('img');loadImage(icon,'/assets/portal-057/music_orb_0'+variant+'.png');icon.alt='';button.type='button';button.setAttribute('aria-label','Musik Universal');button.setAttribute('aria-expanded','false');button.append(icon);return button;});
 const tools=node('button',undefined,'portal-corner portal-tools-toggle'),toolsIcon=node('img'),toolsFallback=node('span','Student Tools','portal-tools-fallback');toolsFallback.hidden=true;loadImage(toolsIcon,'/assets/portal-057/student_tools_bag.png',()=>{toolsFallback.hidden=false;});toolsIcon.alt='';tools.type='button';tools.setAttribute('aria-label','Student Tools');tools.append(toolsIcon,toolsFallback);
 const hint=node('p',undefined,'portal-hint');hint.append(node('span','Tahan dan geser karakter ke portal untuk masuk.'),node('small','Portal kiri Arbor Learning dan portal kanan Arbor Finance'));
 const icons={settings:'M12 5h.01M12 12h.01M12 19h.01',previous:'M5 5v14M19 5 8 12l11 7Z',next:'M19 5v14M5 5l11 7L5 19Z',play:'m8 5 11 7-11 7Z',pause:'M8 5v14M16 5v14',chevron:'m9 5 7 7-7 7',low:'m11 5-6 4H2v6h3l6 4ZM15 9q3 3 0 6',high:'m11 5-6 4H2v6h3l6 4ZM15 8q4 4 0 8M18 5q7 7 0 14',close:'m6 6 12 12M18 6 6 18'};
 function icon(name){const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');const path=document.createElementNS(svg.namespaceURI,'path');path.setAttribute('d',icons[name]);svg.append(path);return svg;}
 function control(label,name,cls=''){const button=node('button',undefined,cls);button.type='button';button.setAttribute('aria-label',label);button.append(icon(name));return button;}
 const panel=node('section',undefined,'portal-music-panel');panel.id='arborUniversalMusicPanel';musicButtons.forEach(button=>button.setAttribute('aria-controls',panel.id));panel.hidden=true;panel.setAttribute('aria-label','Musik Universal');
 const musicHeader=node('header',undefined,'portal-music-header'),settings=control('Pengaturan musik','settings'),closeMusic=control('Tutup musik','close','portal-music-close');musicHeader.append(node('h2','Musik Universal'),settings,closeMusic);
 const track=node('span','Memuat katalog musik…'),trackButton=node('button',undefined,'portal-music-track'),art=node('img');loadImage(art,'/assets/portal-057/music_orb_01.png');art.alt='';trackButton.type='button';trackButton.setAttribute('aria-label','Pilih musik');trackButton.append(art,track,icon('chevron'));
 const choices=node('div',undefined,'portal-music-choices');choices.id='arborMusicChoices';choices.hidden=true;choices.setAttribute('role','group');choices.setAttribute('aria-label','Pilihan lagu');trackButton.setAttribute('aria-controls',choices.id);trackButton.setAttribute('aria-expanded','false');
 const options=node('div',undefined,'portal-music-options');options.id='arborMusicOptions';options.hidden=true;settings.setAttribute('aria-controls',options.id);settings.setAttribute('aria-expanded','false');
 const auto=node('input');auto.type='checkbox';auto.checked=true;const autoLabel=node('label');autoLabel.append(auto,node('span','Lanjut otomatis'));
 const shuffle=node('input');shuffle.type='checkbox';const shuffleLabel=node('label');shuffleLabel.append(shuffle,node('span','Mode acak'));options.append(autoLabel,shuffleLabel);
 const message=node('p',undefined,'portal-music-message');message.setAttribute('role','status');message.setAttribute('aria-live','polite');message.hidden=true;
 const row=node('div',undefined,'portal-music-transport'),prev=control('Sebelumnya','previous'),play=control('Putar','play','portal-music-play'),next=control('Berikutnya','next');row.append(prev,play,next);
 const volume=node('input');volume.type='range';volume.min='0';volume.max='100';volume.setAttribute('aria-label','Volume');const volumeRow=node('div',undefined,'portal-music-volume');volumeRow.append(icon('low'),volume,icon('high'));
 panel.append(musicHeader,trackButton,choices,options,row,volumeRow,message);
 logout.hidden=true;scene.append(...musicButtons,tools,panel,logout,hint);root.replaceChildren(scene);root.classList.add('portal-055');
 let busy=false,permittedClick=false,toolsView=null,navGeneration=0,requestedNavigation=0;
 const characters=['masculine','feminine'].map((gender,index)=>{
   const el=node('div',undefined,'portal-character '+gender);el.style.setProperty('--frame-x','0%');el.style.setProperty('--frame-y','0%');el.tabIndex=0;el.setAttribute('role','group');el.setAttribute('aria-label',(index?'Karakter perempuan':'Karakter laki-laki')+'. Geser singkat atau tombol panah untuk memutar. Tahan lalu seret ke portal.');scene.append(el);
   let angle=0,gesture=null,position={x:0,y:0},lastTap=0,glowTimer=0;
   const frame=()=>{const origins=[90,440,780,1130,100,460,780,1120];el.style.setProperty('--frame-x',(index?(angle%4)*100/3:origins[angle]/1152*100)+'%');el.style.setProperty('--frame-y',(angle<4?'0%':'100%'));el.dataset.angle=String(angle*45);};frame();
   const place=()=>{el.style.transform=`translate(${position.x}px,${position.y}px)`;};
   function cancel(){if(gesture)clearTimeout(gesture.timer);gesture=null;el.classList.remove('moving');place();}
   function reset(){cancel();position={x:0,y:0};place();el.style.opacity='';el.classList.remove('portal-glow');clearTimeout(glowTimer);lastTap=0;}
   function glow(){el.classList.add('portal-glow');clearTimeout(glowTimer);glowTimer=setTimeout(()=>el.classList.remove('portal-glow'),1400);}
   function down(event){if(busy||event.button&&event.button!==0)return;cancel();gesture={id:event.pointerId,x:event.clientX,y:event.clientY,moving:false,rotated:false,base:{...position},rect:el.getBoundingClientRect()};gesture.timer=setTimeout(()=>{if(gesture){gesture.moving=true;el.classList.add('moving');}},300);el.setPointerCapture(event.pointerId);event.preventDefault();}
   function move(event){if(!gesture||gesture.id!==event.pointerId)return;const dx=event.clientX-gesture.x,dy=event.clientY-gesture.y;if(gesture.moving){const r=gesture.rect;position={x:gesture.base.x+Math.max(-r.x,Math.min(innerWidth-r.right,dx)),y:gesture.base.y+Math.max(-r.y,Math.min(innerHeight-r.bottom,dy))};place();}else if(Math.abs(dx)>18){clearTimeout(gesture.timer);gesture.rotated=true;angle=(angle+(dx>0?1:7))%8;gesture.x=event.clientX;frame();}event.preventDefault();}
   function end(event){if(!gesture||event.pointerId!==gesture.id)return;const g=gesture;clearTimeout(g.timer);gesture=null;el.classList.remove('moving');if(event.type==='pointercancel'){position=g.base;place();return;}if(g.moving){const target=portals.find(button=>{const r=button.getBoundingClientRect();return !button.disabled&&event.clientX>=r.left&&event.clientX<=r.right&&event.clientY>=r.top&&event.clientY<=r.bottom;});if(target){void enter(target,el);return;}}else if(!g.rotated&&Math.hypot(event.clientX-g.x,event.clientY-g.y)<12){if(performance.now()-lastTap<360){glow();lastTap=0;}else lastTap=performance.now();}}
   el.addEventListener('pointerdown',down);el.addEventListener('pointermove',move);el.addEventListener('pointerup',end);el.addEventListener('pointercancel',end);el.addEventListener('lostpointercapture',()=>{if(gesture)cancel();});el.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();angle=(angle+(event.key==='ArrowRight'?1:7))%8;frame();}if(event.key==='Escape')cancel();if(event.key==='Enter'||event.key===' '){event.preventDefault();glow();}});return {el,reset};
 });
 async function enter(button,character=characters[0].el){
   if(busy||button.disabled||root.classList.contains('hidden'))return;busy=true;const serial=++requestedNavigation,target=button.getBoundingClientRect(),r=character.getBoundingClientRect(),start=getComputedStyle(character).transform;
   const matrix=new DOMMatrixReadOnly(start==='none'?undefined:start);
   const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
   try{
     const animation=character.animate([{transform:start==='none'?'translate(0,0)':start,opacity:1},{transform:`translate(${matrix.m41+target.x+target.width/2-r.x-r.width/2}px,${matrix.m42+target.y+target.height*.65-r.y-r.height/2}px) scale(.08)`,opacity:0}],{duration:reduced?1:520,fill:'forwards',easing:'ease-in'});
     await animation.finished;if(serial!==requestedNavigation||root.classList.contains('hidden')){animation.cancel();return;}character.style.opacity='0';animation.cancel();
     permittedClick=true;button.click();permittedClick=false;
   }finally{busy=false;}
 }
 for(const button of portals)button.addEventListener('click',event=>{if(permittedClick)return;event.preventDefault();event.stopImmediatePropagation();void enter(button);},true);
 let activeMusic=musicButtons[0];
 function subpanel(target,button,open){target.hidden=!open;button.setAttribute('aria-expanded',String(open));}
 function setMusic(open){panel.hidden=!open;musicButtons.forEach(button=>button.setAttribute('aria-expanded',String(open)));subpanel(choices,trackButton,false);subpanel(options,settings,false);if(open){renderMusic();trackButton.focus();}else activeMusic.focus();}
 document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){event.preventDefault();if(!choices.hidden){subpanel(choices,trackButton,false);trackButton.focus();}else if(!options.hidden){subpanel(options,settings,false);settings.focus();}else setMusic(false);}});
 document.addEventListener('pointerdown',event=>{if(!panel.hidden&&!panel.contains(event.target)&&!musicButtons.some(button=>button.contains(event.target)))setMusic(false);});
 trackButton.onclick=()=>{const open=choices.hidden;subpanel(options,settings,false);subpanel(choices,trackButton,open);};settings.onclick=()=>{const open=options.hidden;subpanel(choices,trackButton,false);subpanel(options,settings,open);};
 musicButtons.forEach(button=>{button.onclick=()=>{activeMusic=button;setMusic(panel.hidden);};});closeMusic.onclick=()=>setMusic(false);
 function showTools({push=true}={}){if(toolsView)return;toolsView=node('section',undefined,'portal-tools-view');if(window.ArborStudentTools)void window.ArborStudentTools.mount(toolsView);else toolsView.append(node('h1','Student Tools'),node('p','Katalog belum tersedia.')); const back=node('button','Kembali');back.onclick=()=>history.back();toolsView.append(back);root.append(toolsView);if(push)history.pushState({...history.state,arborStudentTools055:true},'');back.focus();}
 tools.onclick=()=>showTools();window.addEventListener('popstate',()=>{toolsView?.remove();toolsView=null;requestAnimationFrame(()=>{if(history.state?.arborStudentTools055&&!root.classList.contains('hidden'))showTools({push:false});});});
 let playlistKey='',musicBusy=false,musicAction=0;
 function renderMusic(){
   const state=window.ACMS_MUSIC?.getState?.();if(!state)return;
   panel.setAttribute('aria-busy',String(musicBusy||state.loadingTrack));
   track.textContent=state.currentTrack||(state.catalogState==='ERROR'?'Katalog belum tersedia':'Memuat katalog musik…');play.setAttribute('aria-label',state.playing||state.loadingTrack?'Jeda':'Putar');play.replaceChildren(icon(state.playing||state.loadingTrack?'pause':'play'));
   volume.value=String(Math.round(state.volume*100));volume.style.setProperty('--music-volume',volume.value+'%');auto.checked=state.autoNext!==false;shuffle.checked=state.repeatMode==='shuffle';
   const key=JSON.stringify(state.playlist);if(key!==playlistKey){playlistKey=key;choices.replaceChildren();for(const item of [{id:'global',title:'Ikuti default global'},...(state.playlist||[])]){const button=node('button',item.title);button.type='button';button.dataset.trackId=item.id;button.onclick=()=>{subpanel(choices,trackButton,false);void action(()=>window.ACMS_MUSIC.selectTrack(item.id));};choices.append(button);}}
   for(const button of choices.children)button.setAttribute('aria-pressed',String(button.dataset.trackId===(state.selectionExplicit?state.selectedTrackId:'global')));
   const disabled=state.featureAllowed===false||state.authenticated===false;for(const button of [prev,play,next,...choices.children])button.disabled=disabled;volume.disabled=auto.disabled=shuffle.disabled=disabled;
   message.textContent=state.featureAllowed===false?'Musik sedang dijeda oleh System Maintainer.':state.loadingTrack?'Memuat lagu. Anda dapat menjeda atau memilih lagu lain.':state.playbackError?'Musik belum dapat dimuat. Tekan Putar untuk mencoba lagi.':state.waitingForGesture?'Tekan Putar untuk memulai musik.':state.catalogState==='ERROR'?'Katalog musik belum tersedia. Coba lagi saat koneksi stabil.':'';message.hidden=!message.textContent;
 }
 async function action(fn){const serial=++musicAction;musicBusy=true;renderMusic();let failed=false;try{await fn();}catch{failed=true;}finally{if(serial===musicAction){musicBusy=false;renderMusic();}}if(failed&&serial===musicAction){message.textContent='Musik belum dapat diputar. Periksa koneksi dan izin akun.';message.hidden=false;}}
 play.onclick=()=>void action(()=>window.ACMS_MUSIC.togglePlayback());prev.onclick=()=>void action(()=>window.ACMS_MUSIC.previous());next.onclick=()=>void action(()=>window.ACMS_MUSIC.next());volume.oninput=()=>window.ACMS_MUSIC.setVolume(Number(volume.value)/100);auto.onchange=()=>{const value=auto.checked;void action(()=>window.ACMS_MUSIC.configure({autoNext:value}));};shuffle.onchange=()=>{const value=shuffle.checked;void action(()=>window.ACMS_MUSIC.configure({repeatMode:value?'shuffle':'all'}));};window.addEventListener('acms:music-state',renderMusic);
 function reset(){++navGeneration;busy=false;characters.forEach(c=>c.reset());toolsView?.remove();toolsView=null;panel.hidden=true;musicButtons.forEach(button=>button.setAttribute('aria-expanded','false'));}
 window.ArborPortal=Object.freeze({show:()=>{if(!(toolsView&&history.state?.arborStudentTools055))reset();renderMusic();},hide:reset});
 new MutationObserver(()=>{if(root.classList.contains('hidden')){++requestedNavigation;reset();}syncPortalImages();}).observe(root,{attributes:true,attributeFilter:['class','hidden']});
 syncPortalImages();
})();
