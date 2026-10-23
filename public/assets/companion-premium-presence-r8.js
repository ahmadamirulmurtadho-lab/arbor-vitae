(() => {
  "use strict";

  const VERSION = "companion-r8-character-drag-isolation-v1";
  const ORB_POSITION_KEY = "acms.companion.premium.orb.position.v1";
  const CHARACTER_POSITION_PREFIX = "acms.companion.character.position.";
  const $ = (id) => document.getElementById(id);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const panel = () => $("focusCompanionPanel");
  const board = () => $("focusBoard");
  const openButton = () => $("openCompanionButton");

  let orb = null;
  let sessionActive = false;
  let presentation = "hidden";
  let internalMutation = false;
  let suppressOrbClickUntil = 0;
  let orbGesture = null;
  let characterGesture = null;
  const allowed=()=>window.ArborSurface?.getCompanionContext?.().allowed===true;
  function dismissPresence(){
    sessionActive=false;presentation='hidden';hideOrb();orbGesture=null;
    if(characterGesture){cancelAnimationFrame(characterGesture.rafId);characterGesture.stage.classList.remove('is-character-active','is-character-dragging');characterGesture=null;}
    const phone=panel();if(phone){if(!phone.hidden)phone.hidden=true;phone.setAttribute('aria-hidden','true');phone.dataset.presentation='hidden';}
  }

  function safeRead(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (_) { return null; }
  }
  function safeWrite(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  function setBoardState(value) {
    const host = board();
    if (!host) return;
    host.dataset.focusCompanion = value;
    host.dataset.focusCompanionTransitioning = "false";
  }

  function createOrb() {
    if (orb) return orb;
    const button = document.createElement("button");
    button.type = "button";
    button.id = "acmsCompanionOrb";
    button.className = "acms-companion-orb";
    button.hidden = true;
    button.setAttribute("aria-label", "Buka ACMS Companion");
    button.setAttribute("title", "ACMS Companion — ketuk untuk membuka, tarik untuk memindahkan");
    button.dataset.busy = "false";
    const icon = document.createElement("img");
    icon.src = "./assets/logos/acms-founder-finance-tree-20260917-640.webp";
    icon.alt = "";
    icon.setAttribute("aria-hidden", "true");
    button.appendChild(icon);
    const reader=document.getElementById('learningDocumentReader');
    (reader&&!reader.classList.contains('hidden')?reader:document.body).appendChild(button);
    orb = button;
    restoreOrbPosition();
    bindOrbDrag(button);
    button.addEventListener("click", (event) => {
      if (performance.now() < suppressOrbClickUntil) { event.preventDefault(); return; }
      expandFromOrb();
    });
    return button;
  }

  function restoreOrbPosition() {
    if (!orb) return;
    const saved = safeRead(ORB_POSITION_KEY);
    if (!saved || !Number.isFinite(saved.left) || !Number.isFinite(saved.top)) return;
    const size = orb.getBoundingClientRect();
    const margin = 10;
    const left = clamp(saved.left, margin, Math.max(margin, innerWidth - size.width - margin));
    const top = clamp(saved.top, margin, Math.max(margin, innerHeight - size.height - margin));
    orb.style.left = `${left}px`;
    orb.style.top = `${top}px`;
    orb.style.right = "auto";
    orb.style.bottom = "auto";
  }

  function bindOrbDrag(node) {
    node.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      const rect = node.getBoundingClientRect();
      orbGesture = { pointerId:event.pointerId, startX:event.clientX, startY:event.clientY, left:rect.left, top:rect.top, moved:false };
      node.classList.add("is-touched");
      node.setPointerCapture?.(event.pointerId);
    });
    node.addEventListener("pointermove", (event) => {
      if (!orbGesture || event.pointerId !== orbGesture.pointerId) return;
      const dx = event.clientX - orbGesture.startX;
      const dy = event.clientY - orbGesture.startY;
      if (!orbGesture.moved && Math.hypot(dx,dy) < 5) return;
      orbGesture.moved = true;
      event.preventDefault();
      node.classList.add("is-dragging");
      const rect = node.getBoundingClientRect();
      const margin = 8;
      const left = clamp(orbGesture.left + dx, margin, Math.max(margin, innerWidth - rect.width - margin));
      const top = clamp(orbGesture.top + dy, margin, Math.max(margin, innerHeight - rect.height - margin));
      node.style.left = `${left}px`;
      node.style.top = `${top}px`;
      node.style.right = "auto";
      node.style.bottom = "auto";
    });
    const finish = (event) => {
      if (!orbGesture || event.pointerId !== orbGesture.pointerId) return;
      const moved = orbGesture.moved;
      try { node.releasePointerCapture?.(event.pointerId); } catch (_) {}
      orbGesture = null;
      node.classList.remove("is-dragging");
      window.setTimeout(() => node.classList.remove("is-touched"), 150);
      if (moved) {
        const rect = node.getBoundingClientRect();
        safeWrite(ORB_POSITION_KEY, { left:rect.left, top:rect.top });
        suppressOrbClickUntil = performance.now() + 320;
      }
    };
    node.addEventListener("pointerup", finish);
    node.addEventListener("pointercancel", finish);
  }

  function showOrb(reason = "collapse") {
    if (!allowed() || !sessionActive) return;
    const node = createOrb();
    node.hidden = false;
    restoreOrbPosition();
    node.dataset.reason = reason;
    presentation = "orb";
    const phone = panel();
    if (phone) phone.dataset.presentation = "orb";
    openButton()?.setAttribute("aria-expanded", "false");
  }

  function hideOrb() {
    if (orb) orb.hidden = true;
  }

  function collapseToOrb(reason = "manual") {
    const phone = panel();
    if (!allowed() || !phone || !sessionActive) return false;
    internalMutation = true;
    phone.hidden = true;
    phone.setAttribute("aria-hidden", "true");
    phone.dataset.presentation = "orb";
    board()?.classList.remove("companion-dock-active","companion-dragging","companion-resizing");
    setBoardState("orb");
    internalMutation = false;
    showOrb(reason);
    window.dispatchEvent(new CustomEvent("acms:companion-presentation-change", { detail:{ presentation:"orb", reason } }));
    return true;
  }

  function revealPhonePreservingState(reason = "orb") {
    const phone = panel();
    if (!allowed() || !phone) return false;
    internalMutation = true;
    phone.hidden = false;
    phone.setAttribute("aria-hidden", "false");
    phone.dataset.presentation = "phone";
    phone.dataset.premiumPortal = "true";
    board()?.classList.add("companion-dock-active");
    setBoardState("companion");
    openButton()?.setAttribute("aria-expanded", "true");
    internalMutation = false;
    hideOrb();
    presentation = "phone";
    window.dispatchEvent(new CustomEvent("acms:companion-presentation-change", { detail:{ presentation:"phone", reason } }));
    return true;
  }

  function expandFromOrb() {
    if (!allowed() || !sessionActive) return;
    if(window.ArborSurface?.getCurrent?.()==='learning'&&window.ACMS_APP_BRIDGE?.openReaderCompanion){void window.ACMS_APP_BRIDGE.openReaderCompanion('home').catch(error=>window.ACMS_APP_BRIDGE?.notify?.(error.message,'warning'));return;}
    const phone = panel();
    if (!phone) return;
    const state = phone.dataset.deviceState || "hidden";
    if (state === "hidden") {
      hideOrb();
      presentation = "phone";
      window.ACMSFocusCompanion?.summon?.();
      return;
    }
    revealPhonePreservingState("orb");
    if (state === "sleep") window.ACMSFocusCompanion?.wake?.();
  }

  function observePhone() {
    const phone = panel();
    if (!phone) return;
    const observer = new MutationObserver((records) => {
      if (internalMutation) return;
      if(!allowed()){dismissPresence();return;}
      let hiddenChanged = false;
      let stateChanged = false;
      for (const record of records) {
        if (record.attributeName === "hidden") hiddenChanged = true;
        if (record.attributeName === "data-device-state") stateChanged = true;
      }
      if (hiddenChanged && !phone.hidden) {
        sessionActive = true;
        phone.dataset.presentation = "phone";
        phone.dataset.premiumPortal = "true";
        presentation = "phone";
        hideOrb();
      }
      if (hiddenChanged && phone.hidden && sessionActive && presentation !== "orb") showOrb("phone-hidden");
      if (stateChanged && phone.dataset.deviceState === "sleep" && sessionActive && !phone.hidden) {
        // Power/screen-off becomes premium orb while the Companion session remains alive.
        const context=window.ArborSurface.getCompanionContext();
        window.setTimeout(() => {if(context.epoch===window.ArborSurface.getCompanionContext().epoch)collapseToOrb("screen-off");}, 0);
      }
    });
    observer.observe(phone, { attributes:true, attributeFilter:["hidden","data-device-state"] });
  }

  function portalPhone() {
    const phone = panel();
    if (!phone) return;
    if (phone.parentElement !== document.body) document.body.appendChild(phone);
    phone.dataset.premiumPortal = "true";
    phone.dataset.presentation = phone.hidden ? "hidden" : "phone";
  }

  function personaForStage(stage) {
    return stage?.closest?.(".companion-chat-shell")?.dataset?.chatPersona === "fafa" ? "fafa" : "fifi";
  }
  function positionKey(persona) { return `${CHARACTER_POSITION_PREFIX}${persona}.v1`; }
  function clampCharacterPosition(stage, x, y) {
    const image = stage?.querySelector?.(".companion-character-image");
    if (!stage || !image) return { x:0, y:0 };
    const baseLeft = image.offsetLeft;
    const baseTop = image.offsetTop;
    // R8: maximize usable room while keeping the full character inside its own stage.
    const inset = 1;
    return {
      x: clamp(Number(x)||0, inset - baseLeft, stage.clientWidth - image.offsetWidth - inset - baseLeft),
      y: clamp(Number(y)||0, inset - baseTop, stage.clientHeight - image.offsetHeight - inset - baseTop)
    };
  }
  function applyCharacterPosition(stage, x, y, { persist=false } = {}) {
    if (!stage) return { x:0, y:0 };
    const safe = clampCharacterPosition(stage, x, y);
    stage.dataset.characterX = String(safe.x);
    stage.dataset.characterY = String(safe.y);
    stage.style.setProperty("--companion-character-x", `${safe.x}px`);
    stage.style.setProperty("--companion-character-y", `${safe.y}px`);
    if (persist) safeWrite(positionKey(personaForStage(stage)), safe);
    return safe;
  }
  function renderCharacterGesture() {
    if (!characterGesture) return;
    const gesture = characterGesture;
    gesture.rafId = 0;
    const ease = .62;
    gesture.renderX += (gesture.targetX - gesture.renderX) * ease;
    gesture.renderY += (gesture.targetY - gesture.renderY) * ease;
    if (Math.abs(gesture.targetX - gesture.renderX) < .12) gesture.renderX = gesture.targetX;
    if (Math.abs(gesture.targetY - gesture.renderY) < .12) gesture.renderY = gesture.targetY;
    applyCharacterPosition(gesture.stage, gesture.renderX, gesture.renderY);
    if (gesture === characterGesture && (gesture.renderX !== gesture.targetX || gesture.renderY !== gesture.targetY)) {
      gesture.rafId = requestAnimationFrame(renderCharacterGesture);
    }
  }
  function scheduleCharacterGesture() {
    if (characterGesture && !characterGesture.rafId) characterGesture.rafId = requestAnimationFrame(renderCharacterGesture);
  }
  function restoreCharacter(stage) {
    const saved = safeRead(positionKey(personaForStage(stage)));
    requestAnimationFrame(() => applyCharacterPosition(stage, Number(saved?.x||0), Number(saved?.y||0)));
  }
  function bindCharacterStage(stage) {
    const image = stage.querySelector(".companion-character-image");
    if (!image) return;
    stage.dataset.characterDraggable = "true";
    restoreCharacter(stage);

    // R8: the complete character card is an isolated gesture zone. A drag that begins
    // here can move only the persona artwork, never the outer iPhone mockup.
    stage.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button !== 0) return;
      event.preventDefault();
      event.stopPropagation();
      const start = applyCharacterPosition(stage, Number(stage.dataset.characterX||0), Number(stage.dataset.characterY||0));
      const stageRect = stage.getBoundingClientRect();
      const scale = stage.clientWidth > 0 ? Math.max(.01, stageRect.width / stage.clientWidth) : 1;
      characterGesture = {
        stage, pointerId:event.pointerId, startClientX:event.clientX, startClientY:event.clientY,
        startX:start.x, startY:start.y, targetX:start.x, targetY:start.y,
        renderX:start.x, renderY:start.y, scale, rafId:0
      };
      stage.classList.add("is-character-active","is-character-dragging");
      stage.setPointerCapture?.(event.pointerId);
    });
    stage.addEventListener("pointermove", (event) => {
      if (!characterGesture || characterGesture.stage !== stage || event.pointerId !== characterGesture.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      const samples = typeof event.getCoalescedEvents === "function" ? event.getCoalescedEvents() : null;
      const sample = samples?.length ? samples[samples.length - 1] : event;
      const next = clampCharacterPosition(
        stage,
        characterGesture.startX + (sample.clientX-characterGesture.startClientX)/characterGesture.scale,
        characterGesture.startY + (sample.clientY-characterGesture.startClientY)/characterGesture.scale
      );
      characterGesture.targetX = next.x;
      characterGesture.targetY = next.y;
      scheduleCharacterGesture();
    });
    const finish = (event) => {
      if (!characterGesture || characterGesture.stage !== stage || event.pointerId !== characterGesture.pointerId) return;
      event.preventDefault();
      event.stopPropagation();
      const gesture = characterGesture;
      if (gesture.rafId) cancelAnimationFrame(gesture.rafId);
      try { stage.releasePointerCapture?.(event.pointerId); } catch (_) {}
      characterGesture = null;
      applyCharacterPosition(stage, gesture.targetX, gesture.targetY, { persist:true });
      stage.classList.remove("is-character-dragging");
      window.setTimeout(() => stage.classList.remove("is-character-active"), 190);
    };
    stage.addEventListener("pointerup", finish);
    stage.addEventListener("pointercancel", finish);
  }

  function bindNavigationCollapse() {
    window.addEventListener("acms:tab-change", (event) => {
      const tab = String(event.detail?.tab || "");
      if (!sessionActive || presentation !== "phone" || tab === "focus") return;
      collapseToOrb("tab-change");
    });
    // If the old Focus-only trigger is clicked while an active Companion is orb-collapsed,
    // reveal the same live device state instead of re-summoning a fresh phone state.
    openButton()?.addEventListener("click", (event) => {
      if (!sessionActive || presentation !== "orb") return;
      event.preventDefault();
      event.stopImmediatePropagation();
      expandFromOrb();
    }, true);
  }

  function bindBusyGlow() {
    window.addEventListener("acms:companion-busy-change", (event) => {
      if(allowed())createOrb().dataset.busy = String(Boolean(event.detail?.busy));
    });
  }

  function handleResize() {
    restoreOrbPosition();
    document.querySelectorAll(".companion-character-stage[data-character-draggable='true']").forEach((stage) => {
      applyCharacterPosition(stage, Number(stage.dataset.characterX||0), Number(stage.dataset.characterY||0));
    });
  }

  function init() {
    if (!panel()) return;
    createOrb();
    portalPhone();
    observePhone();
    document.querySelectorAll(".companion-character-stage").forEach(bindCharacterStage);
    bindNavigationCollapse();
    bindBusyGlow();
    let owner=window.ArborSurface?.getCompanionContext?.().owner||'';
    window.addEventListener('arbor:companion-context-change',event=>{
      if(!event.detail?.allowed||owner!==event.detail.owner)dismissPresence();
      owner=event.detail.owner;
    });
    if(!allowed())dismissPresence();
    window.addEventListener("resize", () => requestAnimationFrame(handleResize), { passive:true });
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", init, { once:true });
  else init();

  window.ACMSCompanionPresence = Object.freeze({
    version: VERSION,
    collapse: collapseToOrb,
    expand: expandFromOrb,
    restore:()=>revealPhonePreservingState('restore'),
    getState: () => Object.freeze({ sessionActive, presentation, orbVisible:Boolean(orb && !orb.hidden) })
  });
})();
