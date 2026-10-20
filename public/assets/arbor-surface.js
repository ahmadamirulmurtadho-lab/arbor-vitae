(()=>{
  'use strict';
  const surfaces={learningWorkspaceView:'learning',learningActivationView:'learning',launcherView:'portal',appView:'finance',loginView:'login',registrationView:'login'};
  let current='';
  const sync=()=>{
    const next=Object.entries(surfaces).find(([id])=>{const view=document.getElementById(id);return view&&!view.hidden&&!view.classList.contains('hidden');})?.[1]||'login';
    if(next===current)return;
    current=next;document.documentElement.dataset.arborSurface=next;document.body.dataset.arborSurface=next;
    window.dispatchEvent(new CustomEvent('arbor:surface-change',{detail:{surface:next}}));
  };
  const observer=new MutationObserver(sync);
  for(const id of Object.keys(surfaces)){const view=document.getElementById(id);if(view)observer.observe(view,{attributes:true,attributeFilter:['class','hidden']});}
  window.ArborSurface=Object.freeze({getCurrent:()=>current,sync});sync();
})();
