(() => {
  'use strict';
  let initialized=false,previous=null;
  const panel=()=>document.getElementById('nsOverlay');
  const bounds=()=>({width:Math.max(1,window.visualViewport?.width||innerWidth),height:Math.max(1,window.visualViewport?.height||innerHeight)});
  function geometry(){const r=panel().getBoundingClientRect();return {left:r.left,top:r.top,width:r.width,height:r.height};}
  function place(next){
    const view=bounds(),width=Math.min(Math.max(Math.min(300,view.width-16),next.width),Math.max(1,view.width-16));
    panel().style.width=width+'px';
    const style=getComputedStyle(panel()),chrome=panel().querySelector('.ns-heading').offsetHeight+panel().querySelector('.ns-overlay-footer').offsetHeight+document.getElementById('nsOverlayStatus').offsetHeight+parseFloat(style.paddingTop)+parseFloat(style.paddingBottom)+3*parseFloat(style.gap||0);
    const height=Math.min(Math.max(Math.min(Math.max(260,chrome+100),view.height-16),next.height),Math.max(1,view.height-16));
    Object.assign(panel().style,{inset:'auto',left:Math.max(8,Math.min(view.width-width-8,next.left))+'px',top:Math.max(8,Math.min(view.height-height-8,next.top))+'px',width:width+'px',height:height+'px'});
  }
  function normal(){previous=null;document.getElementById('nsOverlayMaximize').setAttribute('aria-pressed','false');document.getElementById('nsOverlayMaximize').setAttribute('aria-label','Maksimalkan jendela catatan');}
  function resize(delta){const current=geometry();normal();place({...current,width:current.width+delta,height:current.height+delta});}
  function pointer(handle,kind){
    let start=null;
    handle.addEventListener('pointerdown',event=>{if(event.button!==0)return;event.preventDefault();normal();start={...geometry(),x:event.clientX,y:event.clientY};handle.setPointerCapture(event.pointerId);});
    handle.addEventListener('pointermove',event=>{if(!start)return;const x=event.clientX-start.x,y=event.clientY-start.y;place(kind==='move'?{...start,left:start.left+x,top:start.top+y}:{...start,width:start.width+x,height:start.height+y});});
    const stop=()=>{start=null;};handle.addEventListener('pointerup',stop);handle.addEventListener('pointercancel',stop);handle.addEventListener('lostpointercapture',stop);
    handle.addEventListener('keydown',event=>{
      const axis={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];if(!axis)return;
      event.preventDefault();normal();const r=geometry(),step=event.shiftKey?40:10;
      place(kind==='move'?{...r,left:r.left+axis[0]*step,top:r.top+axis[1]*step}:{...r,width:r.width+axis[0]*step,height:r.height+axis[1]*step});
    });
  }
  function initialize(){
    if(initialized||!panel())return;initialized=true;
    pointer(document.getElementById('nsOverlayMove'),'move');pointer(document.getElementById('nsOverlayResize'),'resize');
    document.getElementById('nsOverlaySmaller').onclick=()=>resize(-100);document.getElementById('nsOverlayLarger').onclick=()=>resize(100);
    const max=document.getElementById('nsOverlayMaximize');max.onclick=()=>{
      if(previous){const restore=previous;normal();place(restore);return;}
      previous=geometry();const v=bounds();place({left:8,top:8,width:v.width-16,height:v.height-16});max.setAttribute('aria-pressed','true');max.setAttribute('aria-label','Pulihkan ukuran jendela catatan');
    };
    const fit=()=>{if(!panel().hidden)place(geometry());};window.addEventListener('resize',fit);window.visualViewport?.addEventListener('resize',fit);
  }
  function open(){initialize();if(!panel().style.width){const v=bounds();place({left:v.width-520,top:v.height-650,width:500,height:620});}else place(geometry());}
  function reset(){if(!panel())return;panel().removeAttribute('style');previous=null;if(initialized)normal();}
  window.ArborNeuroScribeWindow=Object.freeze({open,reset});
})();
