(() => {
  "use strict";
  const VERSION = "comp-ux-007-auth-character";
  const el = (id) => document.getElementById(id);
  const stage = () => el("registrationAnimeStage");
  const view = () => el("registrationView");

  function animeChoice(){
    const node=view();
    const local=String(node?.dataset?.loginAnimeEffective || node?.dataset?.loginAnime || "").toLowerCase();
    if(local === "feminina" || local === "masculina") return local;
    const root=String(document.documentElement.dataset.animeEffective || document.documentElement.dataset.loginAnime || "").toLowerCase();
    return root === "feminina" || root === "masculina" ? root : "off";
  }

  function assetFor(anime){
    return anime === "feminina"
      ? "./assets/anime/feminina/founder-rc30-canonical/feminina_front.png?v=rc32a-r2-founder-canonical"
      : "./assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral.png";
  }

  function clear(){
    const node=stage(); if(!node) return;
    node.replaceChildren();
    node.hidden=true;
    node.classList.add("hidden");
    node.setAttribute("aria-hidden","true");
  }

  function render(){
    const node=stage(), registration=view();
    if(!node || !registration || registration.classList.contains("hidden")){ clear(); return; }
    const anime=animeChoice();
    if(anime === "off"){ clear(); return; }
    let wrapper=node.firstElementChild;
    if(!wrapper || wrapper.dataset.anime !== anime){
      wrapper=document.createElement("div");
      wrapper.className="auth-anime-character";
      wrapper.dataset.anime=anime;
      wrapper.dataset.animeContext="registration";
      wrapper.setAttribute("aria-hidden","true");
      const image=document.createElement("img");
      image.className="auth-anime-character-image";
      image.alt="";
      image.setAttribute("aria-hidden","true");
      image.decoding="async";
      image.loading="eager";
      image.src=assetFor(anime);
      wrapper.appendChild(image);
      node.replaceChildren(wrapper);
    }
    node.hidden=false;
    node.classList.remove("hidden");
    node.setAttribute("aria-hidden","true");
    node.dataset.anime=anime;
  }

  function init(){
    const registration=view(); if(!registration) return;
    new MutationObserver(render).observe(registration,{attributes:true,attributeFilter:["class","data-login-anime","data-login-anime-effective","data-login-background"]});
    new MutationObserver(render).observe(document.documentElement,{attributes:true,attributeFilter:["data-anime-effective","data-login-anime","data-login-background"]});
    window.addEventListener("acms:login-appearance-change",render);
    window.addEventListener("resize",render,{passive:true});
    render();
  }

  if(document.readyState === "loading") document.addEventListener("DOMContentLoaded",init,{once:true}); else init();
  window.ACMSCompUx007AuthCharacter=Object.freeze({version:VERSION,render});
})();
