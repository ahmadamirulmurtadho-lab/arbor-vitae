(() => {
  'use strict';
  let initialized = false, frame = 0, nextFrame = null, drag = null, pinch = null, minimumHeight = 240;
  const panel = () => document.getElementById('nsOverlay');
  const bounds = () => ({left: window.visualViewport?.offsetLeft || 0, top: window.visualViewport?.offsetTop || 0, width: window.visualViewport?.width || innerWidth, height: window.visualViewport?.height || innerHeight});
  const geometry = () => {const r = panel().getBoundingClientRect(); return {left: r.left, top: r.top, width: r.width, height: r.height};};
  function measure() {const style = getComputedStyle(panel()); minimumHeight = Math.max(240, panel().querySelector('.ns-heading').offsetHeight + panel().querySelector('.ns-overlay-footer').offsetHeight + document.getElementById('nsOverlayStatus').offsetHeight + parseFloat(style.paddingTop) + parseFloat(style.paddingBottom) + 130);}
  function place(value) {
    const v = bounds(), width = Math.min(Math.max(Math.min(260, v.width - 16), value.width), v.width - 16), height = Math.min(Math.max(Math.min(minimumHeight, v.height - 16), value.height), v.height - 16);
    Object.assign(panel().style, {inset: 'auto', left: Math.max(v.left + 8, Math.min(v.left + v.width - width - 8, value.left)) + 'px', top: Math.max(v.top + 8, Math.min(v.top + v.height - height - 8, value.top)) + 'px', width: width + 'px', height: height + 'px'});
  }
  function schedule(value) {
    nextFrame = value;
    if (!frame) frame = requestAnimationFrame(() => {frame = 0; if (nextFrame && !panel().hidden) place(nextFrame); nextFrame = null;});
  }
  function clear() {cancelAnimationFrame(frame); frame = 0; nextFrame = null; drag = pinch = null;}
  function pointer(handle, edge = '') {
    handle.addEventListener('pointerdown', event => {
      if (event.button !== 0 || pinch) return;
      event.preventDefault(); event.stopPropagation(); measure();
      drag = {id: event.pointerId, ...geometry(), x: event.clientX, y: event.clientY, edge}; handle.setPointerCapture(event.pointerId);
    });
    handle.addEventListener('pointermove', event => {
      if (!drag || event.pointerId !== drag.id || pinch) return;
      const x = event.clientX - drag.x, y = event.clientY - drag.y;
      const value = {...drag};
      if (!edge) {value.left += x; value.top += y;}
      else {
        const v=bounds(),minW=Math.min(260,v.width-16),minH=Math.min(minimumHeight,v.height-16),right=drag.left+drag.width,bottom=drag.top+drag.height;
        if(edge.includes('e'))value.width=Math.max(minW,Math.min(v.left+v.width-8,right+x)-drag.left);
        if(edge.includes('s'))value.height=Math.max(minH,Math.min(v.top+v.height-8,bottom+y)-drag.top);
        if(edge.includes('w')){value.left=Math.max(v.left+8,Math.min(right-minW,drag.left+x));value.width=right-value.left;}
        if(edge.includes('n')){value.top=Math.max(v.top+8,Math.min(bottom-minH,drag.top+y));value.height=bottom-value.top;}
      }
      schedule(value);
    });
    const stop = event => {if (drag?.id === event.pointerId) drag = null;};
    for (const type of ['pointerup','pointercancel','lostpointercapture']) handle.addEventListener(type, stop);
  }
  function initialize() {
    if (initialized || !panel()) return; initialized = true;
    pointer(document.getElementById('nsOverlayMove'));
    for (const edge of ['n','ne','e','se','s','sw','w','nw']) {const handle = document.createElement('div'); handle.className = 'ns-resize-edge ns-edge-' + edge; handle.setAttribute('aria-hidden', 'true'); panel().append(handle); pointer(handle, edge);}
    document.getElementById('nsOverlayMove').addEventListener('keydown', event => {
      const direction = {ArrowLeft: [-1,0], ArrowRight: [1,0], ArrowUp: [0,-1], ArrowDown: [0,1]}[event.key]; if (!direction) return;
      event.preventDefault(); measure(); const r = geometry(), step = event.shiftKey ? 40 : 10;
      place(event.altKey ? {...r, width: r.width + direction[0] * step, height: r.height + direction[1] * step} : {...r, left: r.left + direction[0] * step, top: r.top + direction[1] * step});
    });
    const touches = event => [...event.touches].filter(touch => panel().contains(touch.target)).slice(0, 2);
    panel().addEventListener('touchstart', event => {
      const points = touches(event); if (points.length !== 2) return;
      event.preventDefault(); event.stopPropagation(); clear(); measure();
      const [a,b] = points; pinch = {distance: Math.max(1, Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)), x: (a.clientX + b.clientX) / 2, y: (a.clientY + b.clientY) / 2, layout: geometry()};
    }, {passive: false, capture: true});
    panel().addEventListener('touchmove', event => {
      if (!pinch) return; event.preventDefault(); event.stopPropagation(); const [a,b] = touches(event); if (!a || !b) return;
      const ratio = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY) / pinch.distance, r = pinch.layout;
      schedule({left: (a.clientX + b.clientX) / 2 - (pinch.x - r.left) * ratio, top: (a.clientY + b.clientY) / 2 - (pinch.y - r.top) * ratio, width: r.width * ratio, height: r.height * ratio});
    }, {passive: false, capture: true});
    const finish = event => {if (!pinch) return; event.preventDefault(); event.stopPropagation(); pinch = null; drag = null;};
    panel().addEventListener('touchend', finish, {passive: false, capture: true}); panel().addEventListener('touchcancel', finish, {passive: false, capture: true});
    panel().addEventListener('wheel', event => {
      if (!(event.ctrlKey || event.metaKey) || panel().hidden) return;
      event.preventDefault(); event.stopPropagation(); measure();
      const r = nextFrame || geometry(), ratio = Math.exp(Math.max(-.25, Math.min(.25, -event.deltaY * .01)));
      const x = Math.max(r.left, Math.min(r.left + r.width, event.clientX)), y = Math.max(r.top, Math.min(r.top + r.height, event.clientY));
      schedule({left: x - (x - r.left) * ratio, top: y - (y - r.top) * ratio, width: r.width * ratio, height: r.height * ratio});
    }, {passive: false, capture: true});
    for(const type of ['click','dblclick','pointerdown','pointermove','pointerup','pointercancel','touchstart','touchmove','touchend','touchcancel','wheel','contextmenu','keyup'])panel().addEventListener(type,event=>event.stopPropagation());
    panel().addEventListener('keydown',event=>{event.stopPropagation();if(event.key==='Escape'&&!event.defaultPrevented){event.preventDefault();document.getElementById('nsOverlayClose').click();}});
    const fit = event => {
      if (panel().hidden) return; schedule(geometry());
      if (event?.type !== 'scroll' && document.activeElement === document.getElementById('nsOverlayBody')) requestAnimationFrame(() => document.getElementById('nsOverlayBody').scrollIntoView({block: 'nearest'}));
    };
    window.addEventListener('resize', fit); window.visualViewport?.addEventListener('resize', fit); window.visualViewport?.addEventListener('scroll', fit);
    window.addEventListener('arbor-library-reader-close', () => {if (!panel().hidden && panel().closest('#learningDocumentReader')) {document.body.append(panel()); fit();}});
  }
  function open() {
    initialize(); clear();
    if(typeof panel().showPopover==='function'){panel().setAttribute('popover','manual');if(!panel().matches(':popover-open'))try{panel().showPopover();}catch{}}
    measure(); const v = bounds();
    if (!panel().style.width) place({left: v.left + v.width - 520, top: v.top + v.height - 650, width: Math.min(500, v.width - 16), height: Math.min(620, v.height - 16)});
    else place(geometry());
  }
  function close(){clear();if(typeof panel()?.hidePopover==='function')try{panel().hidePopover();}catch{}}
  function reset() {if (!panel()) return; close(); panel().removeAttribute('style');}
  window.ArborNeuroScribeWindow = Object.freeze({open,close, reset});
})();
