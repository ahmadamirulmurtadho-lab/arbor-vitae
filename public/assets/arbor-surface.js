(()=>{
  'use strict';
  const surfaces={learningWorkspaceView:'learning',learningActivationView:'learning',launcherView:'portal',appView:'finance',loginView:'login',registrationView:'login'};
  let current='';
  const themes=new Map();
  const setFocusMode=mode=>{
    if(document.documentElement.dataset.arborFocusMode!==mode)document.documentElement.dataset.arborFocusMode=mode;
  };
  setFocusMode('keyboard');
  document.addEventListener('pointerdown',()=>setFocusMode('pointer'),{capture:true,passive:true});
  document.addEventListener('keydown',event=>{if(event.key==='Tab')setFocusMode('keyboard');},{capture:true});
  const isolateTheme=()=>{
    const isolated=current==='learning'||current==='portal';
    for(const node of [document.documentElement,document.body]){
      const theme=node.getAttribute('data-acms-theme');
      if(isolated&&theme){
        themes.set(node,theme);node.removeAttribute('data-acms-theme');
      }else if(!isolated&&!theme&&themes.has(node)){
        node.setAttribute('data-acms-theme',themes.get(node));themes.delete(node);
      }else if(!isolated&&theme)themes.delete(node);
    }
  };
  const sync=()=>{
    const next=Object.entries(surfaces).find(([id])=>{const view=document.getElementById(id);return view&&!view.hidden&&!view.classList.contains('hidden');})?.[1]||'login';
    if(next===current){isolateTheme();return;}
    current=next;document.documentElement.dataset.arborSurface=next;document.body.dataset.arborSurface=next;
    if(next==='learning')for(const image of document.querySelectorAll('img[data-learning-src]')){image.src=image.dataset.learningSrc;delete image.dataset.learningSrc;}
    isolateTheme();window.dispatchEvent(new CustomEvent('arbor:surface-change',{detail:{surface:next}}));
  };
  const observer=new MutationObserver(sync);
  for(const id of Object.keys(surfaces)){const view=document.getElementById(id);if(view)observer.observe(view,{attributes:true,attributeFilter:['class','hidden']});}
  for(const node of [document.documentElement,document.body])observer.observe(node,{attributes:true,attributeFilter:['data-acms-theme']});
  window.ArborSurface=Object.freeze({getCurrent:()=>current,sync});sync();
})();
