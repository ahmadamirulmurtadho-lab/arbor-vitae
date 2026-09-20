(() => {
  "use strict";
  const VERSION="pay-ux-002";
  const el=(id)=>document.getElementById(id);
  let current=1;

  function setStep(step,{focus=true}={}){
    const next=Number(step)===2?2:1;
    current=next;
    const one=el("paymentGateStep1"), two=el("paymentGateStep2");
    if(one){one.hidden=next!==1;one.setAttribute("aria-hidden",String(next!==1));}
    if(two){two.hidden=next!==2;two.setAttribute("aria-hidden",String(next!==2));}
    const card=document.querySelector("#paymentGateView .access-payment-card");
    card?.setAttribute("data-payment-current-step",String(next));
    if(focus){
      const target=next===1?el("paymentGateNextButton"):el("paymentProofName");
      requestAnimationFrame(()=>target?.focus?.({preventScroll:true}));
    }
    window.dispatchEvent(new CustomEvent("acms:payment-step-change",{detail:{step:next,version:VERSION}}));
    return next;
  }

  function init(){
    el("paymentGateNextButton")?.addEventListener("click",()=>setStep(2));
    el("paymentGateBackButton")?.addEventListener("click",()=>setStep(1));
    const view=el("paymentGateView");
    if(view){
      new MutationObserver(()=>{
        if(!view.classList.contains("hidden")) setStep(1,{focus:false});
      }).observe(view,{attributes:true,attributeFilter:["class"]});
    }
    setStep(1,{focus:false});
  }

  if(document.readyState==="loading")document.addEventListener("DOMContentLoaded",init,{once:true});else init();
  window.ACMSPaymentSteps=Object.freeze({version:VERSION,getStep:()=>current,setStep});
})();
