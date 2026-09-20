(() => {
  'use strict';

  const VERSION = '1.6.0-alpha5-r7-fix9-rc25-focus-rain-parity';
  const STORAGE_KEY = 'acms.visual.rain-polish.v2';
  const MODE_KEY = 'acms.visual.rain-mode.v1';
  const DEFAULT_MODE = 'day';
  const MODE_VOLUMES = Object.freeze({ day: 0.26, night: 0.34 });
  const reducedMotionQuery = window.matchMedia?.('(prefers-reduced-motion: reduce)');
  const connection = window.navigator?.connection || window.navigator?.mozConnection || window.navigator?.webkitConnection;

  let initialized = false;
  let layer = null;
  let video = null;
  let audio = null;
  let rendererState = 'off';
  let audioState = 'off';
  let videoFailed = false;
  let audioFailed = false;
  let playAttempt = 0;
  let audioAttempt = 0;
  let observer = null;
  let interactionResumeArmed = false;

  const el = (id) => document.getElementById(id);

  function readPreference() {
    try {
      return localStorage.getItem(STORAGE_KEY) === 'on';
    } catch (_) {
      return false;
    }
  }

  function storePreference(active) {
    try {
      localStorage.setItem(STORAGE_KEY, active ? 'on' : 'off');
    } catch (_) {}
  }

  function readMode() {
    try {
      const value = localStorage.getItem(MODE_KEY);
      return value === 'night' ? 'night' : DEFAULT_MODE;
    } catch (_) {
      return DEFAULT_MODE;
    }
  }

  function storeMode(mode) {
    try {
      localStorage.setItem(MODE_KEY, mode === 'night' ? 'night' : 'day');
    } catch (_) {}
  }

  function isActive() {
    return document.documentElement.dataset.acmsRainPolish === 'on';
  }

  function currentMode() {
    return document.documentElement.dataset.acmsRainMode === 'night' ? 'night' : 'day';
  }

  function isSuppressed() {
    const app = el('appView');
    return Boolean(
      document.hidden
      || !app
      || app.classList?.contains('hidden')
      || document.body?.classList?.contains('printing-report')
    );
  }

  function shouldUseStatic() {
    return Boolean(
      reducedMotionQuery?.matches
      || connection?.saveData
      || videoFailed
      || !video
      || typeof video.play !== 'function'
      || (typeof video.canPlayType === 'function' && !video.canPlayType('video/webm'))
    );
  }

  function setRenderer(state) {
    rendererState = state;
    document.documentElement.dataset.acmsRainRenderer = state;
    if (document.body) document.body.dataset.acmsRainRenderer = state;
    syncUI();
  }

  function setAudioState(state) {
    audioState = state;
    document.documentElement.dataset.acmsRainAudio = state;
    if (document.body) document.body.dataset.acmsRainAudio = state;
    syncUI();
  }

  function syncUI() {
    const toggle = el('rainPolishToggle');
    const status = el('rainPolishStatus');
    const badge = el('rainPolishBadge');
    const audioStatus = el('rainAudioStatus');
    const day = el('rainModeDay');
    const night = el('rainModeNight');
    const active = isActive();
    const mode = currentMode();

    if (toggle) toggle.checked = active;
    if (day) day.checked = mode === 'day';
    if (night) night.checked = mode === 'night';

    if (badge) {
      badge.textContent = active ? (mode === 'night' ? 'Malam aktif' : 'Siang aktif') : 'Nonaktif';
      badge.className = active ? 'status-badge good' : 'status-badge neutral';
    }

    if (status) {
      if (!active) {
        status.textContent = 'Nonaktif — visual dan suara hujan dihentikan.';
      } else if (isSuppressed()) {
        status.textContent = 'Aktif — Rain Atmosphere dijeda sementara pada tampilan ini.';
      } else if (rendererState === 'video') {
        status.textContent = `Aktif — suasana hujan mode ${mode === 'night' ? 'malam' : 'siang'} berjalan.`;
      } else if (rendererState === 'loading') {
        status.textContent = 'Aktif — efek statis tampil sambil lapisan hujan disiapkan.';
      } else {
        status.textContent = reducedMotionQuery?.matches
          ? 'Aktif — visual statis digunakan karena Reduced Motion.'
          : connection?.saveData
            ? 'Aktif — visual statis digunakan karena Save Data.'
            : 'Aktif — visual statis digunakan pada perangkat ini.';
      }
    }

    if (audioStatus) {
      if (!active) {
        audioStatus.textContent = 'Suara: nonaktif.';
      } else if (audioFailed) {
        audioStatus.textContent = 'Suara: tidak tersedia; visual hujan tetap berjalan.';
      } else if (isSuppressed()) {
        audioStatus.textContent = 'Suara: dijeda sementara.';
      } else if (audioState === 'playing') {
        audioStatus.textContent = `Suara: hujan dan petir lembut diputar (${mode === 'night' ? 'malam' : 'siang'}).`;
      } else if (audioState === 'waiting') {
        audioStatus.textContent = 'Suara: menunggu interaksi pertama pada perangkat ini.';
      } else {
        audioStatus.textContent = 'Suara: siap diputar bersama Rain Atmosphere.';
      }
    }
  }

  function ensureElements() {
    layer = layer || el('rainPolishLayer');
    video = video || el('rainPolishVideo');
    audio = audio || el('rainAtmosphereAudio');

    if (video) {
      video.muted = true;
      video.loop = true;
      video.playsInline = true;
    }
    if (audio) {
      audio.loop = true;
      audio.volume = MODE_VOLUMES[currentMode()] || MODE_VOLUMES.day;
    }
  }

  function disarmInteractionResume() {
    if (!interactionResumeArmed) return;
    interactionResumeArmed = false;
    document.removeEventListener('pointerdown', handleInteractionResume, true);
    document.removeEventListener('keydown', handleInteractionResume, true);
    document.removeEventListener('touchstart', handleInteractionResume, true);
  }

  function armInteractionResume() {
    if (interactionResumeArmed || !isActive()) return;
    interactionResumeArmed = true;
    document.addEventListener('pointerdown', handleInteractionResume, true);
    document.addEventListener('keydown', handleInteractionResume, true);
    document.addEventListener('touchstart', handleInteractionResume, true);
  }

  function handleInteractionResume() {
    if (!isActive() || isSuppressed()) return;
    requestAudioPlayback(true);
  }

  function pauseVideo() {
    playAttempt += 1;
    if (!video) return;
    try { video.pause(); } catch (_) {}
  }

  function pauseAudio(nextState = 'paused') {
    audioAttempt += 1;
    if (audio) {
      try { audio.pause(); } catch (_) {}
    }
    disarmInteractionResume();
    setAudioState(nextState);
  }

  function startVideo() {
    if (!video || shouldUseStatic() || !isActive() || isSuppressed()) return;
    const attempt = ++playAttempt;
    setRenderer('loading');
    try {
      const result = video.play();
      if (result && typeof result.then === 'function') {
        result.then(() => {
          if (attempt !== playAttempt || !isActive() || isSuppressed() || shouldUseStatic()) return;
          setRenderer('video');
        }).catch(() => {
          if (attempt !== playAttempt || !isActive()) return;
          videoFailed = true;
          pauseVideo();
          setRenderer('static');
        });
      }
    } catch (_) {
      videoFailed = true;
      pauseVideo();
      setRenderer('static');
    }
  }

  function requestAudioPlayback(fromGesture = false) {
    ensureElements();
    if (!audio || audioFailed || !isActive() || isSuppressed()) return;

    audio.volume = MODE_VOLUMES[currentMode()] || MODE_VOLUMES.day;
    const attempt = ++audioAttempt;
    try {
      const result = audio.play();
      if (result && typeof result.then === 'function') {
        result.then(() => {
          if (attempt !== audioAttempt || !isActive() || isSuppressed()) return;
          disarmInteractionResume();
          setAudioState('playing');
        }).catch(() => {
          if (attempt !== audioAttempt || !isActive()) return;
          setAudioState('waiting');
          armInteractionResume();
        });
      } else {
        disarmInteractionResume();
        setAudioState('playing');
      }
    } catch (_) {
      if (!isActive()) return;
      setAudioState(fromGesture ? 'waiting' : 'waiting');
      armInteractionResume();
    }
  }

  function syncPlayback() {
    ensureElements();

    if (!isActive()) {
      pauseVideo();
      pauseAudio('off');
      setRenderer('off');
      return;
    }

    if (isSuppressed()) {
      pauseVideo();
      pauseAudio('paused');
      setRenderer('off');
      return;
    }

    if (shouldUseStatic()) {
      pauseVideo();
      setRenderer('static');
    } else {
      startVideo();
    }

    requestAudioPlayback(false);
  }

  function setMode(mode, { persist = false, announce = true } = {}) {
    const normalized = mode === 'night' ? 'night' : 'day';
    document.documentElement.dataset.acmsRainMode = normalized;
    if (document.body) document.body.dataset.acmsRainMode = normalized;
    if (persist) storeMode(normalized);
    if (audio) audio.volume = MODE_VOLUMES[normalized];
    syncUI();

    if (announce) {
      window.dispatchEvent(new CustomEvent('acms:rain-mode-change', {
        detail: Object.freeze({ mode: normalized, active: isActive() })
      }));
    }
    return normalized;
  }

  function apply(active, { persist = false, announce = true } = {}) {
    const value = active ? 'on' : 'off';
    document.documentElement.dataset.acmsRainPolish = value;
    if (document.body) document.body.dataset.acmsRainPolish = value;
    if (persist) storePreference(active);
    syncPlayback();

    if (announce) {
      window.dispatchEvent(new CustomEvent('acms:rain-change', {
        detail: Object.freeze({
          active,
          value,
          renderer: rendererState,
          audio: audioState,
          mode: currentMode()
        })
      }));
    }
    return active;
  }

  function handleCapabilityChange() {
    videoFailed = false;
    syncPlayback();
  }

  function handleVideoReady() {
    if (isActive() && !isSuppressed() && !shouldUseStatic()) startVideo();
  }

  function handleVideoPlaying() {
    if (isActive() && !isSuppressed() && !shouldUseStatic()) setRenderer('video');
  }

  function handleVideoWaiting() {
    if (isActive() && !isSuppressed() && rendererState === 'video') setRenderer('loading');
  }

  function handleVideoError() {
    videoFailed = true;
    pauseVideo();
    if (isActive() && !isSuppressed()) setRenderer('static');
  }

  function handleAudioError() {
    audioFailed = true;
    pauseAudio('error');
    syncUI();
  }

  function initObserver() {
    if (!window.MutationObserver || observer) return;
    const app = el('appView');
    observer = new MutationObserver(syncPlayback);
    if (app) observer.observe(app, { attributes: true, attributeFilter: ['class'] });
    if (document.body) observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  }

  function init() {
    if (initialized) return;
    initialized = true;
    ensureElements();
    setMode(readMode(), { announce: false });

    el('rainPolishToggle')?.addEventListener('change', (event) => {
      videoFailed = false;
      audioFailed = false;
      apply(Boolean(event.currentTarget.checked), { persist: true });
    });

    el('rainModeDay')?.addEventListener('change', (event) => {
      if (event.currentTarget.checked) setMode('day', { persist: true });
    });
    el('rainModeNight')?.addEventListener('change', (event) => {
      if (event.currentTarget.checked) setMode('night', { persist: true });
    });

    document.addEventListener('visibilitychange', syncPlayback);
    reducedMotionQuery?.addEventListener?.('change', handleCapabilityChange);
    connection?.addEventListener?.('change', handleCapabilityChange);

    video?.addEventListener('loadeddata', handleVideoReady);
    video?.addEventListener('canplay', handleVideoReady);
    video?.addEventListener('playing', handleVideoPlaying);
    video?.addEventListener('waiting', handleVideoWaiting);
    video?.addEventListener('stalled', handleVideoWaiting);
    video?.addEventListener('error', handleVideoError);
    audio?.addEventListener('playing', () => setAudioState('playing'));
    audio?.addEventListener('error', handleAudioError);

    initObserver();
    apply(readPreference(), { announce: false });
  }

  const startupMode = readMode();
  document.documentElement.dataset.acmsRainPolish = readPreference() ? 'on' : 'off';
  document.documentElement.dataset.acmsRainRenderer = 'off';
  document.documentElement.dataset.acmsRainAudio = 'off';
  document.documentElement.dataset.acmsRainMode = startupMode;
  if (document.body) {
    document.body.dataset.acmsRainPolish = document.documentElement.dataset.acmsRainPolish;
    document.body.dataset.acmsRainRenderer = 'off';
    document.body.dataset.acmsRainAudio = 'off';
    document.body.dataset.acmsRainMode = startupMode;
  }

  if (document.readyState === 'loading') {
    window.addEventListener('DOMContentLoaded', init, { once: true });
  } else {
    init();
  }

  window.ACMSRainPolish = Object.freeze({
    version: VERSION,
    isActive,
    mode: currentMode,
    audioState: () => audioState,
    quality: () => rendererState,
    renderer: () => rendererState,
    setActive: (active) => apply(Boolean(active), { persist: true }),
    setMode: (mode) => setMode(mode, { persist: true }),
    refresh: syncPlayback
  });
})();
