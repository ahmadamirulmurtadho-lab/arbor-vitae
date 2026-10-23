(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-ux-comp-003";
  const DOCK_KEY = "acms.focus.companion.dock.v1";
  const LEGACY_DOCK_KEY = "acms.focus.pomodoro.dock.v1";
  const DEVICE_BASE_WIDTH = 272;
  const DEVICE_BASE_HEIGHT = 590;
  const SAFE_MARGIN_DESKTOP = 18;
  const SAFE_MARGIN_MOBILE = 12;
  const SAFE_HEADER_GAP_DESKTOP = 24;
  const SAFE_HEADER_GAP_MOBILE = 16;
  const LONG_PRESS_MS = 720;
  const MOBILE_QUERY = window.matchMedia?.("(max-width: 980px)");
  const REDUCED_MOTION_QUERY = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  const COMPANION_CLICK_VOLUME = 0.16;
  const COMPANION_ARRIVAL_SOUND = "./assets/audio/companion-arrival-male.wav";
  const COMPANION_ARRIVAL_VOLUME = 0.42;
  const COMPANION_SOUND_KEY = "acms.focus.companion.sound.enabled.v1";
  const COMPANION_SCREEN_ZOOM_KEY = "acms.focus.companion.screen.zoom.v1";
  const SCREEN_ZOOM_LEVELS = Object.freeze([0.80,0.90,1.00,1.10,1.25,1.50]);
  const SAFE_MARGIN_MOBILE_FULLSCREEN = 4;
  const SURFACE_DRAG_THRESHOLD = 7;

  const el = (id) => document.getElementById(id);
  const featurePolicy=()=>window.ACMSAccountFeaturePolicy;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));
  const board = () => el("focusBoard");
  const panel = () => el("focusCompanionPanel");
  const chassis = () => el("focusCompanionChassis");
  const animeDock = () => el("focusAnimeDock");
  const dragHandle = () => el("companionDragHandle");
  const resizeEdges = () => Array.from(panel()?.querySelectorAll("[data-companion-edge]") || []);
  const isFullscreen = () => document.body.classList.contains("focus-background-mode");
  const isCompanionImmersive = () => document.body.classList.contains("companion-immersive-mode");

  let transitionToken = 0;
  let transitionLocked = false;
  let currentLayout = null;
  let activeGesture = null;
  let resizeFrame = 0;
  let lastAnimeAnchor = null;
  let deviceState = "hidden";
  let currentView = "home";
  let lastAwakeView = "home";
  let powerMenuOpen = false;
  let powerPressTimer = 0;
  let powerLongTriggered = false;
  let unlockGesture = null;
  let shutdownGesture = null;
  let lockClockTimer = 0;
  let arrivalAudio = null;
  let arrivalAudioPrimed = false;
  let suppressClickUntil = 0;
  let preImmersiveLayout = null;
  const runningAnimations = new WeakMap();

  function companionSoundEnabled() {
    try { return localStorage.getItem(COMPANION_SOUND_KEY) !== "0"; }
    catch (_) { return true; }
  }
  function setCompanionSoundEnabled(active) {
    try { localStorage.setItem(COMPANION_SOUND_KEY, active ? "1" : "0"); } catch (_) {}
    if (!active) stopArrivalVoice();
    syncCompanionSettingsUI();
    window.dispatchEvent(new CustomEvent("acms:companion-sound-change", { detail: { enabled: Boolean(active) } }));
  }

  function readScreenZoom() {
    try { const value=Number(localStorage.getItem(COMPANION_SCREEN_ZOOM_KEY)); return SCREEN_ZOOM_LEVELS.includes(value)?value:1; }
    catch (_) { return 1; }
  }
  function nearestScreenZoom(value) {
    const number=Number(value)||1;
    return SCREEN_ZOOM_LEVELS.reduce((best,current)=>Math.abs(current-number)<Math.abs(best-number)?current:best,1);
  }
  function applyScreenZoom(value,{persist=false}={}) {
    const zoom=nearestScreenZoom(value);
    const screen=el("focusCompanionScreen");
    if(screen){screen.dataset.screenZoom=String(zoom);screen.style.setProperty("--companion-screen-zoom",String(zoom));}
    panel()?.querySelectorAll(".companion-zoomable-surface").forEach((surface)=>{
      surface.style.inset="0 auto auto 0";
      surface.style.width=`${(100/zoom).toFixed(4)}%`;
      surface.style.height=`${(100/zoom).toFixed(4)}%`;
      surface.style.transform=`scale(${zoom})`;
      surface.style.transformOrigin="0 0";
    });
    if(persist){try{localStorage.setItem(COMPANION_SCREEN_ZOOM_KEY,String(zoom));}catch(_){}}
    const label=el("companionScreenZoomValue"); if(label)label.textContent=`${Math.round(zoom*100)}%`;
    window.dispatchEvent(new CustomEvent("acms:companion-screen-zoom-change",{detail:{zoom}}));
    return zoom;
  }
  function stepScreenZoom(direction){
    const current=readScreenZoom(),index=Math.max(0,SCREEN_ZOOM_LEVELS.indexOf(current));
    return applyScreenZoom(SCREEN_ZOOM_LEVELS[Math.max(0,Math.min(SCREEN_ZOOM_LEVELS.length-1,index+(direction>0?1:-1)))],{persist:true});
  }

  function initCompanionAudio() {
    if (arrivalAudio) return;
    try {
      arrivalAudio = new Audio(COMPANION_ARRIVAL_SOUND);
      arrivalAudio.preload = "auto";
      arrivalAudio.volume = COMPANION_ARRIVAL_VOLUME;
      arrivalAudio.load?.();
    } catch (_) { arrivalAudio = null; }
  }
  function primeArrivalVoice() {
    if (!companionSoundEnabled()) return;
    initCompanionAudio();
    if (!arrivalAudio || arrivalAudioPrimed) return;
    try {
      const previousVolume = arrivalAudio.volume;
      arrivalAudio.volume = 0;
      arrivalAudio.currentTime = 0;
      const result = arrivalAudio.play();
      result?.then?.(() => {
        try { arrivalAudio.pause(); arrivalAudio.currentTime = 0; arrivalAudio.volume = previousVolume; arrivalAudioPrimed = true; } catch (_) {}
      })?.catch?.(() => { try { arrivalAudio.volume = previousVolume; } catch (_) {} });
    } catch (_) {}
  }
  function playArrivalVoice() {
    if (!companionSoundEnabled()) return;
    initCompanionAudio();
    if (!arrivalAudio) return;
    try {
      arrivalAudio.pause();
      arrivalAudio.currentTime = 0;
      arrivalAudio.volume = COMPANION_ARRIVAL_VOLUME;
      const result = arrivalAudio.play();
      result?.catch?.(() => {});
    } catch (_) {}
  }
  function stopArrivalVoice() {
    if (!arrivalAudio) return;
    try { arrivalAudio.pause(); arrivalAudio.currentTime = 0; } catch (_) {}
  }
  function playCompanionClick(options = {}) { if (companionSoundEnabled()) window.ACMSBootExperience?.playClick?.(options); }

  function safeParse(key) {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : null; }
    catch (_) { return null; }
  }
  function safeStore(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {} }

  function setCompanionState(value) { const host = board(); if (host) host.dataset.focusCompanion = value; }
  function setTransitionLock(active) {
    transitionLocked = Boolean(active);
    const host = board();
    if (host) host.dataset.focusCompanionTransitioning = String(transitionLocked);
  }
  function setDeviceState(value) {
    deviceState = value;
    const node = panel();
    if (node) node.dataset.deviceState = value;
    syncCenterControlUI();
  }

  function setActiveScreen(name) {
    panel()?.querySelectorAll("[data-companion-screen]").forEach((surface) => {
      const active = surface.dataset.companionScreen === name;
      surface.classList.toggle("is-active", active);
      surface.setAttribute("aria-hidden", String(!active));
    });
  }

  function hasAnimeCompanion() {
    const node = animeDock();
    return Boolean(node && !node.hidden && !node.classList.contains("hidden") && node.firstElementChild);
  }
  function visibleAnimeRect() {
    const node = animeDock();
    if (!hasAnimeCompanion()) return null;
    const rect = node.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    return { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom, width: rect.width, height: rect.height };
  }
  function animeVisual() { const node = animeDock(); return node?.querySelector(".focus-anime-character") || node; }

  function contextKey() { return `${MOBILE_QUERY?.matches ? "mobile" : "desktop"}-${isFullscreen() ? "fullscreen" : "normal"}`; }
  function readDockStore() {
    const current = safeParse(DOCK_KEY);
    if (current && typeof current === "object") return current;
    const legacy = safeParse(LEGACY_DOCK_KEY);
    return legacy && typeof legacy === "object" ? legacy : {};
  }
  function defaultScale() { return MOBILE_QUERY?.matches ? 0.56 : 0.78; }
  function dimensionsFor(scale) { return { width: DEVICE_BASE_WIDTH * scale, height: DEVICE_BASE_HEIGHT * scale }; }
  function viewportSize() { return { width: Math.max(1, window.innerWidth || document.documentElement.clientWidth || 1), height: Math.max(1, window.innerHeight || document.documentElement.clientHeight || 1) }; }

  function getCompanionSafeBounds() {
    const viewport = viewportSize();
    const mobile = Boolean(MOBILE_QUERY?.matches);
    const mobileFullscreen = mobile && isFullscreen();
    const margin = mobileFullscreen ? SAFE_MARGIN_MOBILE_FULLSCREEN : mobile ? SAFE_MARGIN_MOBILE : SAFE_MARGIN_DESKTOP;
    const headerGap = mobile ? SAFE_HEADER_GAP_MOBILE : SAFE_HEADER_GAP_DESKTOP;
    let top = margin;
    if (isFullscreen()) {
      // RC33: on mobile Full Background the phone may fill almost the whole viewport.
      // The Exit control remains above the phone via z-index instead of reserving vertical space.
      if (!mobileFullscreen) {
        const exitButton = el("exitFocusBackgroundButton");
        if (exitButton && !exitButton.classList.contains("hidden")) {
          const rect = exitButton.getBoundingClientRect();
          if (rect.width && rect.height) top = Math.max(top, rect.bottom + headerGap);
        }
      }
    } else {
      const toolbar = document.querySelector("#focusBoard > .focus-toolbar");
      if (toolbar) {
        const rect = toolbar.getBoundingClientRect();
        if (rect.width && rect.height && rect.bottom > 0 && rect.top < viewport.height) top = Math.max(top, Math.min(viewport.height - margin, rect.bottom + headerGap));
      }
    }
    const left = margin;
    const right = Math.max(left + 1, viewport.width - margin);
    const bottom = Math.max(top + 1, viewport.height - margin);
    return { left, top, right, bottom, width: Math.max(1, right - left), height: Math.max(1, bottom - top) };
  }
  function globalScaleBounds(safe = getCompanionSafeBounds()) {
    const hardMin = MOBILE_QUERY?.matches ? (document.body.classList.contains('learning-companion-direct-mode')?0.50:0.42) : 0.52;
    const hardMax = MOBILE_QUERY?.matches ? (isFullscreen() ? 1.60 : 0.88) : 1.18;
    const fitMax = Math.min(hardMax, Math.max(0.30, safe.width / DEVICE_BASE_WIDTH), Math.max(0.30, safe.height / DEVICE_BASE_HEIGHT));
    const min = Math.min(hardMin, fitMax);
    return { min, max: Math.max(min, fitMax) };
  }
  function clampLayout(left, top, scale) {
    const safe = getCompanionSafeBounds();
    const bounds = globalScaleBounds(safe);
    const normalizedScale = clamp(Number(scale) || defaultScale(), bounds.min, bounds.max);
    const size = dimensionsFor(normalizedScale);
    const maxLeft = Math.max(safe.left, safe.right - size.width);
    const maxTop = Math.max(safe.top, safe.bottom - size.height);
    const numericLeft = Number(left), numericTop = Number(top);
    return { left: clamp(Number.isFinite(numericLeft) ? numericLeft : safe.left, safe.left, maxLeft), top: clamp(Number.isFinite(numericTop) ? numericTop : safe.top, safe.top, maxTop), scale: normalizedScale, width: size.width, height: size.height };
  }
  function applyLayout(layout, { persist = false } = {}) {
    const node = panel();
    if (!node) return null;
    const resolved = clampLayout(layout?.left, layout?.top, layout?.scale);
    currentLayout = resolved;
    node.style.setProperty("--companion-scale", resolved.scale.toFixed(4));
    node.style.width = `${resolved.width.toFixed(2)}px`;
    node.style.height = `${resolved.height.toFixed(2)}px`;
    node.style.left = `${resolved.left.toFixed(2)}px`;
    node.style.top = `${resolved.top.toFixed(2)}px`;
    node.style.right = "auto";
    node.style.bottom = "auto";
    node.dataset.companionScale = resolved.scale.toFixed(4);
    if (persist) saveCurrentLayout();
    return resolved;
  }
  function saveCurrentLayout() {
    if (!currentLayout) return;
    const store = readDockStore();
    const safe = getCompanionSafeBounds();
    const size = dimensionsFor(currentLayout.scale);
    const travelX = Math.max(1, safe.width - size.width), travelY = Math.max(1, safe.height - size.height);
    store[contextKey()] = { xRatio: clamp((currentLayout.left - safe.left) / travelX, 0, 1), yRatio: clamp((currentLayout.top - safe.top) / travelY, 0, 1), scale: currentLayout.scale };
    safeStore(DOCK_KEY, store);
  }
  function savedLayoutForContext() {
    const saved = readDockStore()[contextKey()];
    if (!saved || typeof saved !== "object") return null;
    const safe = getCompanionSafeBounds(), bounds = globalScaleBounds(safe);
    const scale = clamp(Number(saved.scale) || defaultScale(), bounds.min, bounds.max);
    const size = dimensionsFor(scale);
    const travelX = Math.max(1, safe.width - size.width), travelY = Math.max(1, safe.height - size.height);
    return { left: safe.left + clamp(Number(saved.xRatio) || 0, 0, 1) * travelX, top: safe.top + clamp(Number(saved.yRatio) || 0, 0, 1) * travelY, scale };
  }
  function defaultLayoutFromAnchor(anchor = null, preferredScale = null) {
    const safe = getCompanionSafeBounds(), bounds = globalScaleBounds(safe);
    const scale = clamp(Number(preferredScale) || defaultScale(), bounds.min, bounds.max);
    const size = dimensionsFor(scale);
    if (anchor) return clampLayout(anchor.left + anchor.width / 2 - size.width / 2, anchor.top + anchor.height / 2 - size.height / 2, scale);
    return clampLayout(safe.right - size.width, safe.top + Math.min(32, Math.max(0, safe.height - size.height)), scale);
  }
  function applyContextLayout(anchor = null, { preserveCurrent = false } = {}) {
    const saved = savedLayoutForContext();
    if (saved) return applyLayout(saved);
    if (preserveCurrent && currentLayout) return applyLayout(currentLayout);
    return applyLayout(defaultLayoutFromAnchor(anchor || lastAnimeAnchor));
  }

  function syncCenterControlUI() {
    const home=el("companionHomeButton");
    const launcher=el("companionCenterControlButton");
    const mobileImmersive=Boolean(MOBILE_QUERY?.matches && isCompanionImmersive());
    if(home){
      let label="Layar utama Companion";
      if(mobileImmersive){
        if(deviceState==="off" || deviceState==="sleep") label="Hidupkan Companion";
        else if(deviceState==="locked") label="Buka Companion";
        else if(deviceState==="awake" && currentView!=="home") label="Kembali ke layar utama Companion";
        else if(deviceState==="awake") label="Kembali ke Focus";
      } else if(isCompanionImmersive()) label="Keluar dari layar penuh Companion";
      home.setAttribute("aria-label",label);
      home.title=label;
    }
    if(launcher){
      launcher.setAttribute("aria-label","Hidupkan Companion");
      launcher.title="Hidupkan Companion";
    }
  }

  function setCompanionImmersive(active) {
    const enabled=Boolean(active && isFullscreen() && panel() && !panel().hidden);
    document.body.classList.toggle("companion-immersive-mode",enabled);
    const node=panel();
    if(node){
      node.classList.toggle("is-immersive",enabled);
      node.dataset.companionImmersive=String(enabled);
    }
    syncCenterControlUI();
    if(enabled){ activeGesture=null; board()?.classList.remove("companion-dragging","companion-resizing"); }
    window.dispatchEvent(new CustomEvent("acms:companion-immersive-change",{detail:Object.freeze({active:enabled})}));
    return enabled;
  }

  function requestExitCompanionImmersive() {
    if(!isCompanionImmersive()) return false;
    window.dispatchEvent(new CustomEvent("acms:focus-background-exit-request",{detail:Object.freeze({source:"companion-home"})}));
    return true;
  }

  function dismissCompanionToFocusBackground() {
    const node=panel(),host=board();
    if(!MOBILE_QUERY?.matches || !isFullscreen() || !isCompanionImmersive() || !node || node.hidden) return false;
    stopArrivalVoice();
    transitionToken += 1;
    transitionLocked=false;
    hidePowerMenu();
    node.hidden=true;
    node.setAttribute("aria-hidden","true");
    host?.classList.remove("companion-dock-active","companion-dragging","companion-resizing");
    el("openCompanionButton")?.setAttribute("aria-expanded","false");
    currentView="home";
    lastAwakeView="home";
    setDeviceState("hidden");
    setActiveScreen("off");
    setCompanionState("anime");
    preImmersiveLayout=null;
    setCompanionImmersive(false);
    el("companionCenterControlButton")?.focus({preventScroll:true});
    return true;
  }

  async function summonFromCenterControl() {
    if(!MOBILE_QUERY?.matches || !isFullscreen()) return summon();
    if(!panel()?.hidden) return goHome();
    playCompanionClick({ volume: COMPANION_CLICK_VOLUME, rate:.96 });
    lastAwakeView="home";
    currentView="home";
    await summon();
    if(deviceState==="off") await boot();
    if(deviceState==="sleep") wake();
    if(deviceState==="locked") unlock();
    if(deviceState==="awake" && currentView!=="home") showView("home",{animate:false});
    syncCenterControlUI();
  }

  function animationDuration(value) { return REDUCED_MOTION_QUERY?.matches ? 0 : value; }
  async function animateElement(node, keyframes, options, token = transitionToken) {
    if (!node || REDUCED_MOTION_QUERY?.matches || typeof node.animate !== "function") return;
    runningAnimations.get(node)?.cancel?.();
    const animation = node.animate(keyframes, { ...options, duration: animationDuration(options.duration || 0), delay: animationDuration(options.delay || 0) });
    runningAnimations.set(node, animation);
    try { await animation.finished; } catch (_) {}
    if (token !== transitionToken) animation.cancel?.();
    if (runningAnimations.get(node) === animation) runningAnimations.delete(node);
  }

  async function summon() {
    if(!window.ArborSurface?.getCompanionContext?.().allowed)return;
    const node = panel(), host = board();
    if (!node || !host || transitionLocked) return;
    if (!node.hidden) {
      el("companionPowerButton")?.focus({ preventScroll: true });
      await animateElement(chassis(), [{ filter: "brightness(1)" }, { filter: "brightness(1.16)", offset: .5 }, { filter: "brightness(1)" }], { duration: 260, easing: "ease-out" });
      return;
    }
    // R10: spoken arrival greeting intentionally removed by Founder decision.
    const token = ++transitionToken;
    setTransitionLock(true);
    lastAnimeAnchor = visibleAnimeRect();
    node.hidden = false;
    node.setAttribute("aria-hidden", "false");
    host.classList.add("companion-dock-active");
    el("openCompanionButton")?.setAttribute("aria-expanded", "true");
    setDeviceState("off");
    setActiveScreen("off");
    applyContextLayout(lastAnimeAnchor);
    if(isFullscreen()){
      preImmersiveLayout=currentLayout?{...currentLayout}:null;
      setCompanionImmersive(true);
    }

    if (hasAnimeCompanion() && !REDUCED_MOTION_QUERY?.matches) {
      setCompanionState("anime-exit");
      await animateElement(animeVisual(), [{ opacity:1, transform:"scale(1)" }, { opacity:0, transform:"scale(.95)" }], { duration:210, easing:"cubic-bezier(.32,0,.42,1)", fill:"both" }, token);
      if (token !== transitionToken) return;
    }

    setCompanionState("companion-charge");
    const core = el("companionEntryCore"), bloom = el("companionEntryBloom"), perimeter = el("companionPerimeterAura");
    await Promise.all([
      animateElement(perimeter, [
        { opacity:0, transform:"scale(.982)", filter:"brightness(.82) saturate(.9)" },
        { opacity:.18, offset:.20, transform:"scale(.988)", filter:"brightness(1.05) saturate(1.05)" },
        { opacity:.72, offset:.62, transform:"scale(.998)", filter:"brightness(1.35) saturate(1.24)" },
        { opacity:1, transform:"scale(1.006)", filter:"brightness(1.62) saturate(1.38)" }
      ], { duration:520, easing:"cubic-bezier(.16,.72,.16,1)", fill:"both" }, token),
      animateElement(core, [{ opacity:0, transform:"scale(.45)" }, { opacity:.38, offset:.64, transform:"scale(.84)" }, { opacity:.58, transform:"scale(.98)" }], { duration:500, easing:"cubic-bezier(.2,.7,.2,1)", fill:"both" }, token),
      animateElement(bloom, [{ opacity:0, transform:"scale(.46)" }, { opacity:.24, offset:.62, transform:"scale(.84)" }, { opacity:.48, transform:"scale(1.02)" }], { duration:540, easing:"cubic-bezier(.2,.72,.18,1)", fill:"both" }, token)
    ]);
    if (token !== transitionToken) return;

    setCompanionState("companion-materialize");
    await Promise.all([
      animateElement(perimeter, [
        { opacity:1, transform:"scale(1.006)", filter:"brightness(1.62) saturate(1.38)" },
        { opacity:1, offset:.22, transform:"scale(1.016)", filter:"brightness(1.9) saturate(1.5)" },
        { opacity:.72, offset:.58, transform:"scale(1.008)", filter:"brightness(1.35) saturate(1.24)" },
        { opacity:0, transform:"scale(1)", filter:"brightness(1) saturate(1)" }
      ], { duration:660, easing:"cubic-bezier(.16,.78,.18,1)", fill:"both" }, token),
      animateElement(core, [{ opacity:.58, transform:"scale(.98)" }, { opacity:.68, offset:.26, transform:"scale(1.08)" }, { opacity:0, transform:"scale(1.32)" }], { duration:590, easing:"cubic-bezier(.18,.78,.20,1)", fill:"both" }, token),
      animateElement(bloom, [{ opacity:.48, transform:"scale(1.02)" }, { opacity:.62, offset:.24, transform:"scale(1.16)" }, { opacity:0, transform:"scale(1.42)" }], { duration:640, easing:"cubic-bezier(.18,.72,.18,1)", fill:"both" }, token),
      animateElement(chassis(), [
        { opacity:0, transform:"translateY(8px) scale(.965)", filter:"brightness(.84)" },
        { opacity:.10, offset:.18, transform:"translateY(6px) scale(.972)", filter:"brightness(1.18)" },
        { opacity:.66, offset:.58, transform:"translateY(2px) scale(.992)", filter:"brightness(1.10)" },
        { opacity:1, transform:"translateY(0) scale(1)", filter:"brightness(1)" }
      ], { duration:560, delay:210, easing:"cubic-bezier(.14,.82,.16,1)", fill:"both" }, token)
    ]);
    if (token !== transitionToken) return;
    setCompanionState("companion");
    setTransitionLock(false);
    el("companionPowerButton")?.focus({ preventScroll:true });
  }

  function updateClock() {
    const now = new Date();
    const time = new Intl.DateTimeFormat("id-ID", { hour:"2-digit", minute:"2-digit", hour12:false }).format(now).replace('.', ':');
    const date = new Intl.DateTimeFormat("id-ID", { weekday:"long", day:"numeric", month:"long" }).format(now);
    ["companionLockTime","companionLockStatusTime","companionHomeTime"].forEach((id) => { const n=el(id); if(n) n.textContent=time; });
    if (el("companionLockDate")) el("companionLockDate").textContent = date.charAt(0).toUpperCase()+date.slice(1);
  }
  function scheduleLockClock() {
    if (lockClockTimer) window.clearTimeout(lockClockTimer);
    lockClockTimer = 0;
    if (deviceState !== "locked" && currentView !== "home") return;
    const delay = 60000 - (Date.now() % 60000) + 30;
    lockClockTimer = window.setTimeout(() => { updateClock(); scheduleLockClock(); }, delay);
  }
  function updatePomodoroHomeStatus() {
    const label = el("companionPomodoroAppStatus");
    const api = window.ACMSFocusPomodoro;
    if (!label || !api?.getState) return;
    const state = api.getState();
    label.textContent = state.running ? "Sedang berjalan" : "Siap fokus";
  }

  function syncCompanionSettingsUI() {
    const soundToggle=el("companionSoundToggle");
    const soundOn=companionSoundEnabled();
    if(soundToggle){soundToggle.setAttribute("aria-pressed",String(soundOn));soundToggle.textContent=soundOn?"Aktif":"Nonaktif";soundToggle.classList.toggle("is-on",soundOn);}
    const status=el("companionNotificationStatus"),button=el("companionNotificationButton");
    const state=window.ACMSReminder?.getState?.() || {trusted:false,permission:"unsupported",enabled:true,background:{subscribed:false}};
    const supported=state.permission!=="unsupported"; const effective=Boolean(state.trusted&&state.permission==="granted"&&state.enabled!==false); const background=Boolean(effective&&state.background?.subscribed);
    if(status){
      status.textContent=!supported?"Tidak didukung":!state.trusted?"Perlu simpan login":state.permission==="denied"?"Izin ditolak":background?"Background aktif":effective?"Aktif lokal":state.permission==="granted"?"Nonaktif di ACMS":"Belum diaktifkan";
      status.dataset.state=background?"background":effective?"active":state.permission;
    }
    if(button){
      button.disabled=!supported||!state.trusted||state.permission==="denied";
      button.textContent=!state.trusted?"Aktifkan simpan login dahulu":state.permission==="denied"?"Izin ditolak — atur di browser":effective&&state.background?.available&&state.background?.needsGesture?"Aktifkan background":effective?"Nonaktifkan notifikasi perangkat":"Aktifkan notifikasi perangkat";
      button.classList.toggle("primary",supported&&state.trusted&&state.permission!=="denied"&&!background);
      button.setAttribute("aria-pressed",String(effective));
    }
    applyScreenZoom(readScreenZoom());
    const appStatus=el("companionSettingsAppStatus");
    if(appStatus)appStatus.textContent=`Suara ${soundOn?"aktif":"mati"} • Layar ${Math.round(readScreenZoom()*100)}%`;
  }
  async function toggleCompanionNotification() {
    const api=window.ACMSReminder; const state=api?.getState?.() || {permission:"unsupported",enabled:true,background:{subscribed:false}};
    try {
      if(state.permission!=="granted") await api?.requestPermission?.();
      else if(state.enabled!==false&&state.background?.available&&state.background?.needsGesture) await api?.requestPermission?.();
      else if(state.enabled!==false){await api?.disableBackgroundPush?.({unsubscribeBrowser:false});api?.setEnabled?.(false);}
      else await api?.requestPermission?.();
    } catch(error){ window.ACMS_APP_BRIDGE?.notify?.(error?.message||"Notifikasi perangkat gagal diubah.","warning",7000); }
    finally { syncCompanionSettingsUI(); }
  }
  async function resetCompanion() {
    const approved=window.confirm("Reset Companion?\n\nSeluruh agenda Kalender, data Pomodoro, posisi/ukuran, serta pengaturan lokal Companion akan dihapus. Data Treasury ACMS, Simpan login, PIN, Personal Key, Privacy Vault, dan Memori Canonical tidak akan diubah.");
    if(!approved)return;
    const button=el("companionResetButton"); const previous=button?.textContent||"Reset Companion";
    if(button){button.disabled=true;button.textContent="Mereset…";}
    try {
      await window.ACMSFocusCalendar?.resetAll?.();
      window.ACMSFocusPomodoro?.resetAll?.();
      window.ACMSReminder?.resetPreference?.();
      try { localStorage.removeItem(DOCK_KEY); localStorage.removeItem(LEGACY_DOCK_KEY); localStorage.removeItem(COMPANION_SOUND_KEY); localStorage.removeItem(COMPANION_SCREEN_ZOOM_KEY); } catch (_) {}
      stopArrivalVoice(); applyScreenZoom(1); currentView="home"; lastAwakeView="home"; preImmersiveLayout=null; currentLayout=null;
      applyContextLayout(null);
      if(isFullscreen()){ preImmersiveLayout=currentLayout?{...currentLayout}:null; setCompanionImmersive(true); }
      syncCompanionSettingsUI(); updatePomodoroHomeStatus(); await window.ACMSFocusCalendar?.updateHomeStatus?.();
      showView("home",{animate:true});
      window.ACMS_APP_BRIDGE?.notify?.("Companion dikembalikan ke kondisi awal. Data utama ACMS tidak diubah.","success",6500);
      window.dispatchEvent(new CustomEvent("acms:companion-reset",{detail:{reset:true}}));
    } catch(error){ window.ACMS_APP_BRIDGE?.notify?.(error?.message||"Reset Companion gagal diselesaikan.","error",8000); }
    finally { if(button){button.disabled=false;button.textContent=previous;} }
  }
  function exitACMSFromCompanion() {
    playCompanionClick({ volume: COMPANION_CLICK_VOLUME });
    const logout=el("logoutButton");
    if(logout)logout.click(); else window.ACMS_APP_BRIDGE?.notify?.("Tombol Keluar ACMS tidak tersedia.","warning",6000);
  }

  async function boot() {
    if(!window.ArborSurface?.getCompanionContext?.().allowed)return;
    if (deviceState !== "off") return;
    // UX-COMP-001: Companion power-on is intentionally immediate.
    // The global/trusted-device ACMS boot experience remains unchanged and is
    // evaluated separately under the login performance profiling workstream.
    stopArrivalVoice();
    powerMenuOpen = false;
    el("companionPowerMenu")?.setAttribute("hidden", "");
    setDeviceState("locked");
    setActiveScreen("lock");
    updateClock();
    scheduleLockClock();
  }

  function sleep() {
    if (!["awake","locked"].includes(deviceState)) return;
    if (deviceState === "awake") lastAwakeView = currentView;
    setDeviceState("sleep");
    powerMenuOpen = false;
    el("companionPowerMenu")?.setAttribute("hidden", "");
    setActiveScreen("off");
    if (lockClockTimer) window.clearTimeout(lockClockTimer);
    lockClockTimer = 0;
  }
  function wake() {
    if(!window.ArborSurface?.getCompanionContext?.().allowed)return;
    if (deviceState !== "sleep") return;
    setDeviceState("locked");
    setActiveScreen("lock");
    updateClock();
    scheduleLockClock();
  }

  function viewFeature(view){return view==='fifi'?'fifi':view==='fafa'?'fafa':view==='ami'?'dokter_ami':null;}
  function canOpenView(view,{notify=true}={}){
    const feature=viewFeature(view);if(!feature)return true;
    if(featurePolicy()?.allows?.(feature)!==false)return true;
    if(notify)featurePolicy()?.notifyBlocked?.(feature);
    return false;
  }
  function showView(view, { animate = true } = {}) {
    if (!['home','fifi','fafa','podomoro','calendar','ami','settings'].includes(view)) view='home';
    if(!canOpenView(view))view='home';
    currentView=view;
    lastAwakeView=view;
    setActiveScreen(view);
    updateClock();
    updatePomodoroHomeStatus();
    if (view === 'fifi' || view === 'fafa') window.ACMSCompanionChat?.onOpen?.(view);
    if (view === 'podomoro') window.ACMSFocusPomodoro?.sync?.();
    if (view === 'calendar') window.ACMSFocusCalendar?.onOpen?.();
    if (view === 'ami') window.ACMSCompanionAmiUI?.onOpen?.();
    if (view === 'settings') syncCompanionSettingsUI();
    syncCenterControlUI();
    const surface = view === 'home' ? el('companionHomeScreen') : view === 'fifi' ? el('companionAppFifi') : view === 'fafa' ? el('companionAppFafa') : view === 'calendar' ? el('companionAppCalendar') : view === 'ami' ? el('companionAppAmi') : view === 'settings' ? el('companionAppSettings') : el('companionAppPomodoro');
    if (animate && surface && !REDUCED_MOTION_QUERY?.matches) {
      surface.animate([{ opacity:.35, transform:'translateY(8px) scale(.985)' }, { opacity:1, transform:'translateY(0) scale(1)' }], { duration:220, easing:'cubic-bezier(.2,.75,.2,1)' });
    }
  }
  function unlock() {
    if(!window.ArborSurface?.getCompanionContext?.().allowed)return;
    if (deviceState !== "locked") return;
    playCompanionClick({ volume: COMPANION_CLICK_VOLUME * .92, rate: 1.06 });
    setDeviceState("awake");
    if (lockClockTimer) window.clearTimeout(lockClockTimer);
    lockClockTimer=0;
    showView(lastAwakeView || "home");
  }
  function goHome() {
    // UX-COMP-003: the physical/mockup center control always owns screen recovery first.
    // Off/sleep/locked must never be interpreted as a fullscreen-exit request.
    if(deviceState==="off") { boot(); unlock(); return; }
    if(deviceState==="sleep") { wake(); unlock(); return; }
    if(deviceState==="locked") { unlock(); return; }
    if(deviceState!=="awake") return;

    // Hierarchy is state-first, not viewport-first: an open Companion app must
    // always return to Companion Home before any immersive/fullscreen exit path.
    if(currentView!=="home") { showView("home"); return; }

    // On mobile fullscreen, a second press from Companion Home dismisses only
    // the Companion surface and keeps Focus Background fullscreen active.
    if(MOBILE_QUERY?.matches && isFullscreen() && isCompanionImmersive()){
      dismissCompanionToFocusBackground();
      return;
    }

    // Desktop/other immersive surfaces retain their established exit behavior,
    // but only after the user is already on Companion Home.
    if(requestExitCompanionImmersive()) return;
    showView("home");
  }
  function openApp(name) {
    const view=String(name||"").toLowerCase();
    if(!['home','fifi','fafa','podomoro','calendar','ami','settings'].includes(view))return false;
    if(!canOpenView(view))return false;
    if(deviceState==="sleep"){wake();unlock();}
    else if(deviceState==="locked")unlock();
    if(deviceState!=="awake"){lastAwakeView=view;return false;}
    showView(view);return true;
  }
  async function summonDirect(name="fifi"){
    const context=window.ArborSurface?.getCompanionContext?.();if(!context?.allowed)return false;
    const node=panel(),host=board(),view=String(name||"fifi").toLowerCase();if(!node||!host||!['home','fifi','fafa','podomoro','calendar','ami','settings'].includes(view)||!canOpenView(view))return false;
    stopArrivalVoice();transitionToken+=1;transitionLocked=false;hidePowerMenu();node.hidden=false;node.setAttribute("aria-hidden","false");host.classList.add("companion-dock-active");el("openCompanionButton")?.setAttribute("aria-expanded","true");
    setCompanionState("companion");setDeviceState("off");setActiveScreen("off");applyContextLayout(null);if(isFullscreen()){preImmersiveLayout=currentLayout?{...currentLayout}:null;setCompanionImmersive(true);}
    await boot();if(!window.ArborSurface.getCompanionContext().allowed||context.epoch!==window.ArborSurface.getCompanionContext().epoch)return false;lastAwakeView=view;unlock();if(view!=="home")showView(view,{animate:false});return true;
  }

  function showPowerMenu() {
    if (!["awake","locked","sleep"].includes(deviceState)) return;
    if (deviceState === "sleep") {
      setDeviceState("locked");
      setActiveScreen("lock");
      updateClock();
    }
    powerMenuOpen = true;
    const menu=el("companionPowerMenu");
    menu?.removeAttribute("hidden");
    menu?.setAttribute("aria-hidden","false");
    resetShutdownSlider();
    el("companionShutdownSlider")?.focus({ preventScroll:true });
  }
  function hidePowerMenu() {
    powerMenuOpen=false;
    const menu=el("companionPowerMenu");
    menu?.setAttribute("hidden","");
    menu?.setAttribute("aria-hidden","true");
    resetShutdownSlider();
  }

  async function shutdown() {
    if (!["awake","locked","sleep"].includes(deviceState)) return;
    stopArrivalVoice();
    playCompanionClick({ volume: COMPANION_CLICK_VOLUME * 1.08, rate: .84 });
    hidePowerMenu();
    setDeviceState("shutting-down");
    setActiveScreen("shutdown");
    await Promise.all([
      animateElement(el("companionShutdownScreen"), [{ opacity:.35 }, { opacity:1, offset:.35 }, { opacity:.92 }], { duration:620, easing:"ease-out", fill:"both" }),
      animateElement(el("companionShutdownScreen")?.querySelector("img"), [{ transform:"scale(.92)", opacity:.55 }, { transform:"scale(1.04)", opacity:1, offset:.45 }, { transform:"scale(1)", opacity:.72 }], { duration:620, easing:"ease-out", fill:"both" })
    ]);
    await animateElement(el("companionShutdownScreen"), [{ opacity:.92 }, { opacity:0 }], { duration:260, easing:"ease-in", fill:"both" });
    setDeviceState("off");
    setActiveScreen("off");
    lastAwakeView="home";
    currentView="home";
    await dematerializeAfterShutdown();
  }

  async function dematerializeAfterShutdown() {
    const node=panel(), host=board();
    if (!node || node.hidden || transitionLocked) return;
    const wasImmersive=isCompanionImmersive();
    const token=++transitionToken;
    setTransitionLock(true);
    setCompanionState("companion-exit");
    await animateElement(chassis(), [{ opacity:1, transform:"translateY(0) scale(1)" }, { opacity:0, transform:"translateY(8px) scale(.95)" }], { duration:220, easing:"ease-in", fill:"both" }, token);
    if (token !== transitionToken) return;
    node.hidden=true;
    node.setAttribute("aria-hidden","true");
    host.classList.remove("companion-dock-active","companion-dragging","companion-resizing");
    el("openCompanionButton")?.setAttribute("aria-expanded","false");
    if (hasAnimeCompanion() && !REDUCED_MOTION_QUERY?.matches) {
      setCompanionState("anime-enter");
      await animateElement(animeVisual(), [{ opacity:0 }, { opacity:1 }], { duration:230, easing:"ease-out", fill:"both" }, token);
      if (token !== transitionToken) return;
    }
    setCompanionState("anime");
    setDeviceState("hidden");
    setTransitionLock(false);
    setCompanionImmersive(false);
    if(wasImmersive) window.dispatchEvent(new CustomEvent("acms:focus-background-exit-request",{detail:Object.freeze({source:"companion-shutdown"})}));
    const target=isFullscreen() ? el("exitFocusBackgroundButton") : el("openCompanionButton");
    target?.focus({ preventScroll:true });
  }

  function shortPowerAction() {
    if (transitionLocked) return;
    if (deviceState === "off") boot();
    else if (deviceState === "sleep") wake();
    else if (deviceState === "awake" || deviceState === "locked") sleep();
  }
  function clearPowerPressTimer() { if (powerPressTimer) window.clearTimeout(powerPressTimer); powerPressTimer=0; }
  function beginPowerPress(event) {
    if (transitionLocked || !["off","sleep","awake","locked"].includes(deviceState)) return;
    if (event.type === "pointerdown" && event.pointerType === "mouse" && event.button !== 0) return;
    playCompanionClick({ volume: COMPANION_CLICK_VOLUME * .88, rate: .90 });
    powerLongTriggered=false;
    clearPowerPressTimer();
    powerPressTimer=window.setTimeout(() => {
      powerPressTimer=0;
      if (["awake","locked","sleep"].includes(deviceState)) { powerLongTriggered=true; showPowerMenu(); }
    }, LONG_PRESS_MS);
  }
  function endPowerPress(event) {
    if (!powerPressTimer && !powerLongTriggered) return;
    const longTriggered=powerLongTriggered;
    clearPowerPressTimer();
    powerLongTriggered=false;
    if (!longTriggered) shortPowerAction();
    event?.preventDefault?.();
  }
  function cancelPowerPress() { clearPowerPressTimer(); powerLongTriggered=false; }

  function beginUnlockGesture(event) { if (deviceState !== "locked") return; unlockGesture={ pointerId:event.pointerId, x:event.clientX, y:event.clientY }; el("companionUnlockSurface")?.setPointerCapture?.(event.pointerId); }
  function endUnlockGesture(event) {
    if (!unlockGesture || event.pointerId !== unlockGesture.pointerId || deviceState !== "locked") return;
    const dx=event.clientX-unlockGesture.x, dy=event.clientY-unlockGesture.y;
    unlockGesture=null;
    try { el("companionUnlockSurface")?.releasePointerCapture?.(event.pointerId); } catch (_) {}
    // A drag from the lock screen moves the whole Companion; it must not also unlock.
    if (board()?.classList.contains("companion-dragging")) return;
    if (dy < -28 || Math.hypot(dx,dy) < 10) unlock();
  }

  function resetShutdownSlider() { const thumb=el("companionShutdownSlider"); if(thumb) thumb.style.transform="translateX(0px)"; shutdownGesture=null; }
  function shutdownTravel() {
    const track=el("companionShutdownTrack"), thumb=el("companionShutdownSlider");
    if (!track || !thumb) return 1;
    return Math.max(1, track.clientWidth - thumb.offsetWidth - 8);
  }
  function beginShutdownSlide(event) {
    if (!powerMenuOpen) return;
    event.preventDefault();
    el("companionShutdownSlider")?.setPointerCapture?.(event.pointerId);
    shutdownGesture={ pointerId:event.pointerId, startX:event.clientX, x:0 };
  }
  function moveShutdownSlide(event) {
    if (!shutdownGesture || event.pointerId !== shutdownGesture.pointerId) return;
    event.preventDefault();
    const travel=shutdownTravel();
    const x=clamp(event.clientX-shutdownGesture.startX,0,travel);
    shutdownGesture.x=x;
    el("companionShutdownSlider").style.transform=`translateX(${x}px)`;
  }
  function endShutdownSlide(event) {
    if (!shutdownGesture || event.pointerId !== shutdownGesture.pointerId) return;
    const travel=shutdownTravel(), ratio=shutdownGesture.x/travel;
    try { el("companionShutdownSlider")?.releasePointerCapture?.(event.pointerId); } catch (_) {}
    shutdownGesture=null;
    if (ratio >= .72) shutdown(); else resetShutdownSlider();
  }

  function gestureAllowed(event) { return !transitionLocked && !panel()?.hidden && board()?.dataset.focusCompanion === "companion" && (event.pointerType !== "mouse" || event.button === 0) && !powerMenuOpen; }
  function setGestureState(type, active) {
    const host=board(), node=panel();
    host?.classList.toggle("companion-dragging",active&&type==="drag");
    host?.classList.toggle("companion-resizing",active&&type==="resize");
    node?.classList.toggle("companion-dragging",active&&type==="drag");
    node?.classList.toggle("companion-resizing",active&&type==="resize");
  }
  function beginDrag(event) {
    if (isCompanionImmersive() || !gestureAllowed(event) || !currentLayout) return;
    event.preventDefault();
    const captureNode=event.currentTarget || dragHandle();
    captureNode?.setPointerCapture?.(event.pointerId);
    activeGesture={ type:"drag", captureNode, pointerId:event.pointerId, startX:event.clientX, startY:event.clientY, left:currentLayout.left, top:currentLayout.top, scale:currentLayout.scale };
    setGestureState("drag",true);
  }
  function moveDrag(event) {
    if (!activeGesture || activeGesture.type!=="drag" || event.pointerId!==activeGesture.pointerId) return;
    event.preventDefault(); applyLayout({ left:activeGesture.left+(event.clientX-activeGesture.startX), top:activeGesture.top+(event.clientY-activeGesture.startY), scale:activeGesture.scale });
  }
  function endDrag(event) {
    if (!activeGesture || activeGesture.type!=="drag" || event.pointerId!==activeGesture.pointerId) return;
    try { activeGesture.captureNode?.releasePointerCapture?.(event.pointerId); } catch (_) {}
    activeGesture=null; setGestureState("drag",false); saveCurrentLayout();
  }

  function isSurfaceDragExcluded(target) {
    if (!target?.closest) return false;
    if (target.closest("[data-companion-edge]")) return true;
    // R8: persona card owns its pointer stream. Touching/dragging Fifi or Fafa must never
    // bubble into the device surface drag that moves the whole iPhone mockup.
    if (target.closest(".companion-character-stage,[data-character-draggable='true']")) return true;
    if (target.closest("#companionPowerButton,#companionShutdownTrack,#companionPowerMenu")) return true;
    // The lock screen itself is a drag surface. Its unlock gesture remains available for
    // taps/swipe-up and is cancelled automatically once a Companion drag starts.
    if (target.closest("#companionUnlockSurface")) return false;
    if (target.closest("button,input,select,textarea,summary,a,label,[contenteditable='true'],[role='button']")) return true;
    return false;
  }
  function beginSurfaceDrag(event) {
    if (isCompanionImmersive() || !gestureAllowed(event) || !currentLayout || isSurfaceDragExcluded(event.target)) return;
    const captureNode=el("focusCompanionDevice") || panel();
    // RC32A-R2: blank regions inside Pomodoro/Calendar are legitimate drag surfaces.
    // Prevent native panning only for those non-interactive starts so mobile receives
    // the full pointer stream; controls, fields, agenda/day buttons and resize edges
    // are excluded above and retain their normal behavior.
    event.preventDefault();
    const startedOnUnlock=Boolean(event.target?.closest?.("#companionUnlockSurface"));
    // On app/body surfaces capture immediately so touch drag remains reliable even when
    // the inner app has scrollable content. Lock-screen capture stays with its unlock owner.
    if (!startedOnUnlock) captureNode?.setPointerCapture?.(event.pointerId);
    activeGesture={
      type:"drag-pending", captureNode, pointerId:event.pointerId, startX:event.clientX, startY:event.clientY,
      left:currentLayout.left, top:currentLayout.top, scale:currentLayout.scale,
      startedOnUnlock
    };
  }
  function moveSurfaceDrag(event) {
    if (!activeGesture || !["drag-pending","drag"].includes(activeGesture.type) || event.pointerId!==activeGesture.pointerId) return;
    const dx=event.clientX-activeGesture.startX, dy=event.clientY-activeGesture.startY;
    if (activeGesture.type==="drag-pending") {
      if (Math.hypot(dx,dy) < SURFACE_DRAG_THRESHOLD) return;
      // Preserve the existing swipe-up unlock gesture. Other directions from the lock screen
      // become a phone drag after the same small threshold.
      if (activeGesture.startedOnUnlock && dy < -10 && Math.abs(dy) > Math.abs(dx) * 1.15) return;
      activeGesture.type="drag";
      unlockGesture=null;
      activeGesture.captureNode?.setPointerCapture?.(event.pointerId);
      setGestureState("drag",true);
    }
    event.preventDefault();
    applyLayout({ left:activeGesture.left+dx, top:activeGesture.top+dy, scale:activeGesture.scale });
  }
  function endSurfaceDrag(event) {
    if (!activeGesture || !["drag-pending","drag"].includes(activeGesture.type) || event.pointerId!==activeGesture.pointerId) return;
    const wasDrag=activeGesture.type==="drag";
    try { activeGesture.captureNode?.releasePointerCapture?.(event.pointerId); } catch (_) {}
    activeGesture=null;
    if (wasDrag) {
      suppressClickUntil=performance.now()+320;
      setGestureState("drag",false);
      saveCurrentLayout();
    }
  }
  function beginEdgeResize(event) {
    if (isCompanionImmersive() || !gestureAllowed(event) || !currentLayout) return;
    const edgeNode=event.currentTarget, edge=edgeNode?.dataset?.companionEdge;
    if (!edge || !["top","right","bottom","left"].includes(edge)) return;
    event.preventDefault(); edgeNode.setPointerCapture?.(event.pointerId);
    const size=dimensionsFor(currentLayout.scale);
    activeGesture={ type:"resize", edge, captureNode:edgeNode, pointerId:event.pointerId, startX:event.clientX, startY:event.clientY, left:currentLayout.left, top:currentLayout.top, right:currentLayout.left+size.width, bottom:currentLayout.top+size.height, centerX:currentLayout.left+size.width/2, centerY:currentLayout.top+size.height/2, scale:currentLayout.scale, safe:getCompanionSafeBounds() };
    setGestureState("resize",true);
  }
  function moveEdgeResize(event) {
    if (!activeGesture || activeGesture.type!=="resize" || event.pointerId!==activeGesture.pointerId) return;
    event.preventDefault();
    const g=activeGesture, horizontal=g.edge==="left"||g.edge==="right";
    const delta=g.edge==="right"?event.clientX-g.startX:g.edge==="left"?g.startX-event.clientX:g.edge==="bottom"?event.clientY-g.startY:g.startY-event.clientY;
    const base=horizontal?DEVICE_BASE_WIDTH:DEVICE_BASE_HEIGHT, bounds=globalScaleBounds(g.safe), scale=clamp(g.scale+delta/base,bounds.min,bounds.max), size=dimensionsFor(scale);
    let left=g.left, top=g.top;
    if(g.edge==="right"){left=g.left;top=g.centerY-size.height/2;}
    else if(g.edge==="left"){left=g.right-size.width;top=g.centerY-size.height/2;}
    else if(g.edge==="bottom"){left=g.centerX-size.width/2;top=g.top;}
    else {left=g.centerX-size.width/2;top=g.bottom-size.height;}
    applyLayout({left,top,scale});
  }
  function endEdgeResize(event) {
    if (!activeGesture || activeGesture.type!=="resize" || event.pointerId!==activeGesture.pointerId) return;
    try { activeGesture.captureNode?.releasePointerCapture?.(event.pointerId); } catch (_) {}
    activeGesture=null; setGestureState("resize",false); saveCurrentLayout();
  }
  function nudgePhone(dx,dy) { if(!isCompanionImmersive()&&currentLayout) applyLayout({left:currentLayout.left+dx,top:currentLayout.top+dy,scale:currentLayout.scale},{persist:true}); }

  function handleResize() {
    if (resizeFrame) window.cancelAnimationFrame(resizeFrame);
    resizeFrame=window.requestAnimationFrame(()=>{
      resizeFrame=0;
      if(panel()?.hidden||!currentLayout||isCompanionImmersive())return;
      applyContextLayout(null,{preserveCurrent:true});
    });
  }
  function handleFocusBackgroundChange(event) {
    const active=Boolean(event?.detail?.active);
    if(panel()?.hidden||!currentLayout){
      if(!active)setCompanionImmersive(false);
      return;
    }
    if(active){
      if(!isCompanionImmersive()) preImmersiveLayout={...currentLayout};
      setCompanionImmersive(true);
      return;
    }
    setCompanionImmersive(false);
    const restore=preImmersiveLayout;
    preImmersiveLayout=null;
    if(restore) applyLayout(restore);
    else { const saved=savedLayoutForContext(); if(saved)applyLayout(saved); else applyContextLayout(); }
  }

  function bindDockInteraction() {
    const drag=dragHandle();
    drag?.addEventListener('dblclick',()=>{if(document.body.classList.contains('learning-companion-direct-mode'))window.ACMSCompanionPresence?.collapse?.();});
    drag?.addEventListener('keydown',event=>{
      if(!document.body.classList.contains('learning-companion-direct-mode')||!currentLayout)return;
      if(event.key==='Escape'){event.preventDefault();event.stopPropagation();window.ACMSCompanionPresence?.collapse?.();}
      if(['+','=','-'].includes(event.key)){event.preventDefault();applyLayout({...currentLayout,scale:currentLayout.scale+(event.key==='-'?-.08:.08)},{persist:true});}
    });
    const points=new Map();let pinch=null;
    window.addEventListener('arbor:companion-context-change',()=>{points.clear();pinch=null;});
    panel()?.addEventListener('pointerdown',event=>{
      if(event.pointerType!=='touch'||!document.body.classList.contains('learning-companion-direct-mode')||!gestureAllowed(event)||isCompanionImmersive())return;
      points.set(event.pointerId,{x:event.clientX,y:event.clientY});
      if(points.size!==2||!currentLayout)return;
      const [a,b]=[...points.values()];pinch={distance:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y)),layout:{...currentLayout},x:(a.x+b.x)/2,y:(a.y+b.y)/2};
      activeGesture=null;unlockGesture=null;setGestureState('resize',true);event.preventDefault();event.stopPropagation();
      for(const id of points.keys())panel().setPointerCapture?.(id);
    },true);
    panel()?.addEventListener('pointermove',event=>{
      if(!points.has(event.pointerId))return;points.set(event.pointerId,{x:event.clientX,y:event.clientY});if(!pinch)return;
      event.preventDefault();event.stopPropagation();const [a,b]=[...points.values()];if(!a||!b)return;
      const scale=pinch.layout.scale*Math.hypot(a.x-b.x,a.y-b.y)/pinch.distance,ratio=scale/pinch.layout.scale;
      applyLayout({left:(a.x+b.x)/2-(pinch.x-pinch.layout.left)*ratio,top:(a.y+b.y)/2-(pinch.y-pinch.layout.top)*ratio,scale});
    },true);
    const endPinch=event=>{points.delete(event.pointerId);if(!pinch)return;event.preventDefault();event.stopPropagation();pinch=null;activeGesture=null;points.clear();setGestureState('resize',false);saveCurrentLayout();suppressClickUntil=performance.now()+320;};
    panel()?.addEventListener('pointerup',endPinch,true);panel()?.addEventListener('pointercancel',endPinch,true);
    drag?.addEventListener("pointerdown",beginDrag); drag?.addEventListener("pointermove",moveDrag); drag?.addEventListener("pointerup",endDrag); drag?.addEventListener("pointercancel",endDrag);
    drag?.addEventListener("keydown",(event)=>{const step=event.shiftKey?28:12;if(event.key==="ArrowLeft"){event.preventDefault();nudgePhone(-step,0)}if(event.key==="ArrowRight"){event.preventDefault();nudgePhone(step,0)}if(event.key==="ArrowUp"){event.preventDefault();nudgePhone(0,-step)}if(event.key==="ArrowDown"){event.preventDefault();nudgePhone(0,step)}});
    const surface=el("focusCompanionDevice");
    surface?.addEventListener("pointerdown",beginSurfaceDrag);
    surface?.addEventListener("pointermove",moveSurfaceDrag);
    surface?.addEventListener("pointerup",endSurfaceDrag);
    surface?.addEventListener("pointercancel",endSurfaceDrag);
    resizeEdges().forEach((edge)=>{edge.addEventListener("pointerdown",beginEdgeResize);edge.addEventListener("pointermove",moveEdgeResize);edge.addEventListener("pointerup",endEdgeResize);edge.addEventListener("pointercancel",endEdgeResize);});
  }

  function bindPowerButton() {
    const power=el("companionPowerButton");
    power?.addEventListener("pointerdown",beginPowerPress); power?.addEventListener("pointerup",endPowerPress); power?.addEventListener("pointercancel",cancelPowerPress); power?.addEventListener("pointerleave",(event)=>{if(event.pointerType==="mouse"&&powerPressTimer)cancelPowerPress();});
    power?.addEventListener("keydown",(event)=>{if((event.key===" "||event.key==="Enter")&&!event.repeat){event.preventDefault();beginPowerPress(event)}});
    power?.addEventListener("keyup",(event)=>{if(event.key===" "||event.key==="Enter"){event.preventDefault();endPowerPress(event)}});
  }

  function bindEvents() {
    el("openCompanionButton")?.addEventListener("click",summon);
    panel()?.addEventListener("click", (event) => {
      if (performance.now() < suppressClickUntil) { event.preventDefault(); event.stopPropagation(); return; }
      const target = event.target?.closest?.("button, summary");
      if (!target) return;
      if (["companionPowerButton","companionDragHandle","companionUnlockSurface","companionShutdownSlider"].includes(target.id)) return;
      if (target.closest?.("[data-companion-edge]")) return;
      playCompanionClick({ volume: COMPANION_CLICK_VOLUME, rate: target.id === "companionHomeButton" ? .96 : 1.03 });
    });
    el("openCompanionFifiApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("fifi"); });
    el("openCompanionFafaApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("fafa"); });
    el("openCompanionPomodoroApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("podomoro"); });
    el("openCompanionCalendarApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("calendar"); });
    el("openCompanionAmiApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("ami"); });
    el("openCompanionSettingsApp")?.addEventListener("click",()=>{ if(deviceState==="awake") showView("settings"); });
    el("companionSoundToggle")?.addEventListener("click",()=>setCompanionSoundEnabled(!companionSoundEnabled()));
    el("companionScreenZoomOut")?.addEventListener("click",()=>stepScreenZoom(-1));
    el("companionScreenZoomIn")?.addEventListener("click",()=>stepScreenZoom(1));
    el("companionScreenZoomValue")?.addEventListener("click",()=>applyScreenZoom(1,{persist:true}));
    el("companionNotificationButton")?.addEventListener("click",toggleCompanionNotification);
    el("companionResetButton")?.addEventListener("click",resetCompanion);
    el("companionExitButton")?.addEventListener("click",exitACMSFromCompanion);
    el("companionHomeButton")?.addEventListener("click",goHome);
    el("companionCenterControlButton")?.addEventListener("click",summonFromCenterControl);
    el("companionPowerCancelButton")?.addEventListener("click",hidePowerMenu);
    const unlock=el("companionUnlockSurface"); unlock?.addEventListener("pointerdown",beginUnlockGesture); unlock?.addEventListener("pointerup",endUnlockGesture); unlock?.addEventListener("pointercancel",()=>{unlockGesture=null}); unlock?.addEventListener("click",(event)=>{if(event.detail===0)unlock()});
    const slider=el("companionShutdownSlider"); slider?.addEventListener("pointerdown",beginShutdownSlide); slider?.addEventListener("pointermove",moveShutdownSlide); slider?.addEventListener("pointerup",endShutdownSlide); slider?.addEventListener("pointercancel",()=>resetShutdownSlider()); slider?.addEventListener("keydown",(event)=>{if(event.key==="Enter"||event.key===" "){event.preventDefault();shutdown()}});
    document.addEventListener("keydown",(event)=>{ if(event.key==="Escape"&&powerMenuOpen){event.preventDefault();hidePowerMenu();} });
    window.addEventListener("acms:account-feature-policy",()=>{if(deviceState==="awake"&&!canOpenView(currentView,{notify:false}))showView("home",{animate:false});});
    window.addEventListener("resize",handleResize,{passive:true}); window.addEventListener("acms:focus-background-change",handleFocusBackgroundChange); MOBILE_QUERY?.addEventListener?.("change",handleResize);
    window.addEventListener("acms:pomodoro-complete",updatePomodoroHomeStatus);
    window.addEventListener("acms:calendar-change",()=>window.ACMSFocusCalendar?.updateHomeStatus?.());
    window.addEventListener("acms:session-change",syncCompanionSettingsUI);
    window.addEventListener("acms:trusted-device-change",syncCompanionSettingsUI);
    window.addEventListener("acms:notification-setting-change",syncCompanionSettingsUI);
    window.addEventListener("focus",syncCompanionSettingsUI);
    syncCompanionSettingsUI();
    bindPowerButton(); bindDockInteraction();
  }

  function emergencyDismiss() {
    const wasImmersive=isCompanionImmersive();
    stopArrivalVoice();
    transitionToken += 1; transitionLocked=false; hidePowerMenu();
    if(lockClockTimer)clearTimeout(lockClockTimer);lockClockTimer=0;
    if(panel()){if(!panel().hidden)panel().hidden=true;panel().setAttribute("aria-hidden","true");}
    board()?.classList.remove("companion-dock-active","companion-dragging","companion-resizing");
    el("openCompanionButton")?.setAttribute("aria-expanded","false");
    setDeviceState("hidden"); setCompanionState("anime");
    setCompanionImmersive(false);
    if(wasImmersive) window.dispatchEvent(new CustomEvent("acms:focus-background-exit-request",{detail:Object.freeze({source:"companion-emergency-dismiss"})}));
  }

  function init() {
    if(!el("openCompanionButton")||!panel()||!chassis())return;
    const host=board();
    if(host){host.dataset.focusCompanion="anime";host.dataset.focusCompanionTransitioning="false";host.classList.remove("companion-dock-active","companion-dragging","companion-resizing");}
    panel().setAttribute("aria-hidden","true"); setDeviceState("hidden"); setActiveScreen("off"); applyScreenZoom(readScreenZoom()); updateClock(); bindEvents(); updatePomodoroHomeStatus();
  }

  if(document.readyState==="loading") document.addEventListener("DOMContentLoaded",init,{once:true}); else init();

  window.ACMSFocusCompanion = Object.freeze({ version:VERSION, summon, summonDirect, powerOn:()=>{if(deviceState==="off")boot()}, sleep, wake, goHome, openApp, getState:()=>Object.freeze({ deviceState,currentView,lastAwakeView,powerMenuOpen,soundEnabled:companionSoundEnabled(),screenZoom:readScreenZoom() }), setSoundEnabled:setCompanionSoundEnabled, reset:resetCompanion, getDockLayout:()=>currentLayout?Object.freeze({...currentLayout}):null, emergencyDismiss });
})();
