(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-rc30-unified-boot";
  const FULLSCREEN_PREF_KEY = "acms.display.fullscreen.preferred.v1";
  const BOOT_SOUND = "./assets/audio/companion-boot.wav";
  const CLICK_SOUND = "./assets/audio/companion-click.wav";
  const BOOT_VOLUME = 0.28;
  const CLICK_VOLUME = 0.16;
  const REDUCED_MOTION = window.matchMedia?.("(prefers-reduced-motion: reduce)");
  let bootAudio = null;
  let clickAudio = null;
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  function initAudio() {
    if (bootAudio || clickAudio) return;
    try {
      bootAudio = new Audio(BOOT_SOUND);
      bootAudio.preload = "auto";
      bootAudio.volume = BOOT_VOLUME;
      clickAudio = new Audio(CLICK_SOUND);
      clickAudio.preload = "auto";
      clickAudio.volume = CLICK_VOLUME;
      bootAudio.load?.();
      clickAudio.load?.();
    } catch (_) {
      bootAudio = null;
      clickAudio = null;
    }
  }

  function playBootChime() {
    initAudio();
    if (!bootAudio) return;
    try {
      bootAudio.pause();
      bootAudio.currentTime = 0;
      bootAudio.volume = BOOT_VOLUME;
      const result = bootAudio.play();
      result?.catch?.(() => {});
    } catch (_) {}
  }

  function playClick({ volume = CLICK_VOLUME, rate = 1 } = {}) {
    initAudio();
    if (!clickAudio) return;
    try {
      const sound = clickAudio.cloneNode(true);
      sound.volume = clamp(Number(volume) || CLICK_VOLUME, 0, 1);
      sound.playbackRate = clamp(Number(rate) || 1, .72, 1.35);
      const result = sound.play();
      result?.catch?.(() => {});
    } catch (_) {}
  }

  function fullscreenPreferred() {
    try { return localStorage.getItem(FULLSCREEN_PREF_KEY) === "1"; }
    catch (_) { return false; }
  }

  function setFullscreenPreferred(active) {
    try {
      if (active) localStorage.setItem(FULLSCREEN_PREF_KEY, "1");
      else localStorage.removeItem(FULLSCREEN_PREF_KEY);
    } catch (_) {}
    window.dispatchEvent(new CustomEvent("acms:fullscreen-preference-change", { detail: { preferred: Boolean(active) } }));
  }

  function requestPreferredFullscreen() {
    if (!fullscreenPreferred() || document.fullscreenElement) return null;
    if (!document.fullscreenEnabled || !document.documentElement?.requestFullscreen) return null;
    try {
      const result = document.documentElement.requestFullscreen({ navigationUI: "hide" });
      result?.catch?.(() => {});
      return result || null;
    } catch (_) { return null; }
  }

  async function animate(node, keyframes, options = {}) {
    if (!node) return;
    const duration = REDUCED_MOTION?.matches ? 0 : Number(options.duration || 0);
    if (!duration || !node.animate) {
      const last = keyframes?.[keyframes.length - 1] || {};
      Object.entries(last).forEach(([key, value]) => {
        if (!["offset", "easing", "composite"].includes(key) && value !== undefined) node.style[key] = String(value);
      });
      return;
    }
    const animation = node.animate(keyframes, { ...options, duration });
    try { await animation.finished; } catch (_) {}
  }

  async function runBootSequence({ screen, logo, halo, progress, finalFade = true, playSound = false } = {}) {
    if (!screen) return;
    screen.hidden = false;
    screen.removeAttribute("hidden");
    await animate(screen, [{ opacity: 0, filter: "brightness(.45)" }, { opacity: 1, filter: "brightness(.82)" }], { duration: 170, easing: "ease-out", fill: "both" });
    if (playSound) playBootChime();
    await Promise.all([
      animate(halo, [{ opacity: 0, transform: "scale(.62)" }, { opacity: .76, offset: .42, transform: "scale(1.02)" }, { opacity: .24, transform: "scale(1.18)" }], { duration: 1180, easing: "cubic-bezier(.2,.72,.18,1)", fill: "both" }),
      animate(logo, [
        { opacity: 0, transform: "scale(.86)", filter: "brightness(.7) drop-shadow(0 0 0 rgba(255,255,255,0))" },
        { opacity: 1, offset: .32, transform: "scale(1.015)", filter: "brightness(1.18) drop-shadow(0 0 16px rgba(255,255,255,.32))" },
        { opacity: 1, offset: .74, transform: "scale(1)", filter: "brightness(1) drop-shadow(0 0 5px rgba(255,255,255,.22))" },
        { opacity: .92, transform: "scale(.995)", filter: "brightness(.96) drop-shadow(0 0 3px rgba(255,255,255,.16))" }
      ], { duration: 1540, easing: "cubic-bezier(.2,.72,.16,1)", fill: "both" }),
      animate(progress, [{ width: "0%", opacity: .4 }, { width: "34%", opacity: .75, offset: .34 }, { width: "76%", opacity: .9, offset: .72 }, { width: "100%", opacity: 1 }], { duration: 1380, delay: 340, easing: "cubic-bezier(.16,.74,.18,1)", fill: "both" })
    ]);
    if (finalFade) await finishBootScreen(screen);
  }

  async function finishBootScreen(screen) {
    if (!screen) return;
    await animate(screen, [{ opacity: 1 }, { opacity: .96, offset: .35 }, { opacity: 0 }], { duration: 300, easing: "ease-in", fill: "both" });
  }

  window.ACMSBootExperience = Object.freeze({
    version: VERSION,
    fullscreenPreferenceKey: FULLSCREEN_PREF_KEY,
    fullscreenPreferred,
    setFullscreenPreferred,
    requestPreferredFullscreen,
    playBootChime,
    playClick,
    runBootSequence,
    finishBootScreen
  });
})();
