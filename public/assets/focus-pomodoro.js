(() => {
  "use strict";

  const VERSION = "1.6.0-alpha5-r7-fix9-rc34-companion-reset";
  const STATE_KEY = "acms.focus.pomodoro.state.v1";
  const SETTINGS_KEY = "acms.focus.pomodoro.settings.v1";
  let account=window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
  const accountKey=key=>key+':account:'+(account||'signed-out');

  const DEFAULT_SETTINGS = Object.freeze({
    focusMinutes: 25,
    shortMinutes: 5,
    longMinutes: 15,
    sessionsBeforeLong: 4
  });

  const PHASES = Object.freeze({
    focus: { label: "Fokus" },
    short: { label: "Istirahat singkat" },
    long: { label: "Istirahat panjang" }
  });

  const el = (id) => document.getElementById(id);
  const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

  let settings = readSettings();
  let state = readState();
  let tickTimer = 0;
  let companionTransitionToken = 0;
  let companionTransitionLocked = false;
  let activeGesture = null;
  let resizeFrame = 0;
  let lastAnimeAnchor = null;
  const companionAnimations = new WeakMap();

  function safeParse(key) {
    try {
      const raw = localStorage.getItem(accountKey(key));
      return raw ? JSON.parse(raw) : null;
    } catch (_) {
      return null;
    }
  }

  function safeStore(key, value) {
    try {
      localStorage.setItem(accountKey(key), JSON.stringify(value));
    } catch (_) {}
  }

  function normalizeSettings(candidate) {
    const source = candidate && typeof candidate === "object" ? candidate : {};
    return {
      focusMinutes: clamp(Math.round(Number(source.focusMinutes) || DEFAULT_SETTINGS.focusMinutes), 5, 120),
      shortMinutes: clamp(Math.round(Number(source.shortMinutes) || DEFAULT_SETTINGS.shortMinutes), 1, 30),
      longMinutes: clamp(Math.round(Number(source.longMinutes) || DEFAULT_SETTINGS.longMinutes), 5, 60),
      sessionsBeforeLong: clamp(Math.round(Number(source.sessionsBeforeLong) || DEFAULT_SETTINGS.sessionsBeforeLong), 1, 8)
    };
  }

  function readSettings() {
    return normalizeSettings(safeParse(SETTINGS_KEY));
  }

  function durationFor(phase) {
    const minutes = phase === "short"
      ? settings.shortMinutes
      : phase === "long"
        ? settings.longMinutes
        : settings.focusMinutes;
    return minutes * 60 * 1000;
  }

  function defaultState() {
    return {
      phase: "focus",
      running: false,
      remainingMs: durationFor("focus"),
      endsAt: null,
      completedFocusSessions: 0,
      history:[],
      updatedAt: Date.now()
    };
  }

  function normalizeState(candidate) {
    const source = candidate && typeof candidate === "object" ? candidate : {};
    const phase = Object.prototype.hasOwnProperty.call(PHASES, source.phase) ? source.phase : "focus";
    const running = Boolean(source.running && Number.isFinite(Number(source.endsAt)));
    const fallbackRemaining = durationFor(phase);
    const remainingMs = clamp(Number(source.remainingMs) || fallbackRemaining, 0, 120 * 60 * 1000);
    const completedFocusSessions = Math.max(0, Math.trunc(Number(source.completedFocusSessions) || 0));
    return {
      phase,
      running,
      remainingMs,
      endsAt: running ? Number(source.endsAt) : null,
      completedFocusSessions,
      history:Array.isArray(source.history)?source.history.slice(-200):[],
      updatedAt: Number(source.updatedAt) || Date.now()
    };
  }

  function readState() {
    return normalizeState(safeParse(STATE_KEY));
  }

  function saveSettings() {
    safeStore(SETTINGS_KEY, settings);
  }

  function saveState() {
    state.updatedAt = Date.now();
    safeStore(STATE_KEY, state);
  }

  function remainingNow(now = Date.now()) {
    if (!state.running || !Number.isFinite(state.endsAt)) return Math.max(0, state.remainingMs);
    return Math.max(0, state.endsAt - now);
  }

  function formatTime(milliseconds) {
    const totalSeconds = Math.max(0, Math.ceil(milliseconds / 1000));
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
  }

  function focusSessionNumber() {
    return (state.completedFocusSessions % settings.sessionsBeforeLong) + 1;
  }

  function statusText() {
    if (state.running) return `${PHASES[state.phase].label} sedang berjalan.`;
    if (remainingNow() < durationFor(state.phase) - 500) return `${PHASES[state.phase].label} dijeda.`;
    return `${PHASES[state.phase].label} siap dimulai.`;
  }

  function syncSettingsForm() {
    if (el("pomodoroFocusMinutes")) el("pomodoroFocusMinutes").value = String(settings.focusMinutes);
    if (el("pomodoroShortMinutes")) el("pomodoroShortMinutes").value = String(settings.shortMinutes);
    if (el("pomodoroLongMinutes")) el("pomodoroLongMinutes").value = String(settings.longMinutes);
    if (el("pomodoroSessionsBeforeLong")) el("pomodoroSessionsBeforeLong").value = String(settings.sessionsBeforeLong);
  }

  function syncUI({ announce = false, message = "" } = {}) {
    const remaining = remainingNow();
    const time = formatTime(remaining);
    if (el("pomodoroTime")) el("pomodoroTime").textContent = time;
    if (el("pomodoroPhaseLabel")) el("pomodoroPhaseLabel").textContent = PHASES[state.phase].label;
    if (el("pomodoroSessionLabel")) {
      el("pomodoroSessionLabel").textContent = state.phase === "focus"
        ? `Sesi ${focusSessionNumber()} dari ${settings.sessionsBeforeLong}`
        : `${state.completedFocusSessions} sesi fokus selesai`;
    }
    if (el("pomodoroStartPauseButton")) {
      el("pomodoroStartPauseButton").textContent = state.running ? "Jeda" : "Mulai";
      el("pomodoroStartPauseButton").setAttribute("aria-pressed", String(state.running));
    }
    document.querySelectorAll("[data-pomodoro-phase]").forEach((button) => {
      button.setAttribute("aria-pressed", String(button.dataset.pomodoroPhase === state.phase));
    });
    const trigger = el("openCompanionButton");
    if (trigger) {
      trigger.dataset.running = String(state.running);
      trigger.setAttribute("aria-label", state.running ? `Panggil Companion. Pomodoro berjalan, tersisa ${time}` : "Panggil ACMS Companion");
    }
    const status = el("pomodoroStatus");
    if (status) {
      status.textContent = message || statusText();
      if (announce) status.setAttribute("aria-live", "polite");
    }
  }

  function cancelTick() {
    if (tickTimer) window.clearTimeout(tickTimer);
    tickTimer = 0;
  }

  function scheduleTick() {
    cancelTick();
    if (!state.running) return;
    const remaining = remainingNow();
    const delay = clamp(remaining % 1000 || 1000, 120, 1000);
    tickTimer = window.setTimeout(tick, delay);
  }

  function nextPhaseAfterCompletion() {
    if (state.phase === "focus") {
      state.completedFocusSessions += 1;
      return state.completedFocusSessions % settings.sessionsBeforeLong === 0 ? "long" : "short";
    }
    return "focus";
  }

  function completeCurrentPhase() {
    const completedPhase = state.phase;
    state.history.push({phase:completedPhase,completed_at:new Date().toISOString(),duration_ms:durationFor(completedPhase)});state.history=state.history.slice(-200);
    const nextPhase = nextPhaseAfterCompletion();
    state.phase = nextPhase;
    state.running = false;
    state.endsAt = null;
    state.remainingMs = durationFor(nextPhase);
    saveState();
    syncUI({
      announce: true,
      message: completedPhase === "focus"
        ? `${PHASES[completedPhase].label} selesai. ${PHASES[nextPhase].label} siap dimulai.`
        : `${PHASES[completedPhase].label} selesai. Sesi fokus berikutnya siap dimulai.`
    });
    window.dispatchEvent(new CustomEvent("acms:pomodoro-complete", {
      detail: Object.freeze({ completedPhase, nextPhase, completedFocusSessions: state.completedFocusSessions })
    }));
  }

  function reconcile() {
    if (!state.running) return false;
    if (remainingNow() > 0) return false;
    completeCurrentPhase();
    return true;
  }

  function tick() {
    tickTimer = 0;
    if (reconcile()) return;
    syncUI();
    scheduleTick();
  }

  function start() {
    if (state.running) return;
    const remaining = remainingNow();
    state.remainingMs = remaining > 0 ? remaining : durationFor(state.phase);
    state.endsAt = Date.now() + state.remainingMs;
    state.running = true;
    saveState();
    syncUI();
    scheduleTick();
  }

  function pause() {
    if (!state.running) return;
    state.remainingMs = remainingNow();
    state.endsAt = null;
    state.running = false;
    saveState();
    cancelTick();
    syncUI();
  }

  function toggleRunning() {
    if (state.running) pause();
    else start();
  }

  function resetCurrent() {
    cancelTick();
    state.running = false;
    state.endsAt = null;
    state.remainingMs = durationFor(state.phase);
    saveState();
    syncUI({ announce: true, message: `${PHASES[state.phase].label} direset.` });
  }

  function setPhase(phase) {
    if (!Object.prototype.hasOwnProperty.call(PHASES, phase) || phase === state.phase) return;
    cancelTick();
    state.phase = phase;
    state.running = false;
    state.endsAt = null;
    state.remainingMs = durationFor(phase);
    saveState();
    syncUI({ announce: true });
  }

  function skipPhase() {
    cancelTick();
    const nextPhase = state.phase === "focus" ? "short" : "focus";
    state.phase = nextPhase;
    state.running = false;
    state.endsAt = null;
    state.remainingMs = durationFor(nextPhase);
    saveState();
    syncUI({ announce: true, message: `Berpindah ke ${PHASES[nextPhase].label}.` });
  }

  function applySettings() {
    settings = normalizeSettings({
      focusMinutes: el("pomodoroFocusMinutes")?.value,
      shortMinutes: el("pomodoroShortMinutes")?.value,
      longMinutes: el("pomodoroLongMinutes")?.value,
      sessionsBeforeLong: el("pomodoroSessionsBeforeLong")?.value
    });
    saveSettings();
    cancelTick();
    state.running = false;
    state.endsAt = null;
    state.completedFocusSessions = 0;
    state.remainingMs = durationFor(state.phase);
    saveState();
    syncSettingsForm();
    syncUI({ announce: true, message: "Pengaturan Pomodoro disimpan. Sesi saat ini direset." });
  }

  function resetAll() {
    cancelTick();
    try { localStorage.removeItem(accountKey(STATE_KEY)); localStorage.removeItem(accountKey(SETTINGS_KEY)); } catch (_) {}
    settings = normalizeSettings(DEFAULT_SETTINGS);
    state = defaultState();
    syncSettingsForm();
    syncUI({ announce:true, message:"Pomodoro dikembalikan ke pengaturan awal." });
    window.dispatchEvent(new CustomEvent("acms:pomodoro-reset", { detail:{ reset:true } }));
    return true;
  }

  function handleVisibility() {
    if (document.hidden) {
      cancelTick();
      return;
    }
    reconcile();
    syncUI();
    scheduleTick();
  }

  function bindEvents() {
    el("pomodoroStartPauseButton")?.addEventListener("click", toggleRunning);
    el("pomodoroResetButton")?.addEventListener("click", resetCurrent);
    el("pomodoroSkipButton")?.addEventListener("click", skipPhase);
    el("pomodoroApplySettingsButton")?.addEventListener("click", applySettings);
    document.querySelectorAll("[data-pomodoro-phase]").forEach((button) => {
      button.addEventListener("click", () => setPhase(button.dataset.pomodoroPhase));
    });
    document.addEventListener("visibilitychange", handleVisibility);
  }

  function init() {
    if (!el("pomodoroTime") || !el("pomodoroStartPauseButton")) return;
    settings = readSettings();
    state = readState();
    if (reconcile()) state = readState();
    syncSettingsForm();
    syncUI();
    bindEvents();
    scheduleTick();
  }

  function ensureAccount(){
    const next=window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id||'';
    if(next===account)return;
    cancelTick();account=next;settings=readSettings();state=readState();reconcile();syncSettingsForm();syncUI();scheduleTick();
  }
  window.addEventListener('acms:session-change',ensureAccount);
  function configure(input={}){
    ensureAccount();const limits={focusMinutes:[5,120],shortMinutes:[1,30],longMinutes:[5,60],sessionsBeforeLong:[1,8]};
    for(const [key,value]of Object.entries(input)){if(!limits[key]||!Number.isInteger(value)||value<limits[key][0]||value>limits[key][1])throw Error('Pengaturan durasi fokus tidak valid.');}
    pause();settings={...settings,...input};saveSettings();state.remainingMs=durationFor(state.phase);saveState();syncSettingsForm();syncUI();return {...settings};
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init, { once: true });
  } else {
    init();
  }

  window.ACMSFocusPomodoro = Object.freeze({
    version: VERSION,
    getState: () => {ensureAccount();return Object.freeze({ ...state, remainingMs: remainingNow() });},
    getSettings: () => {ensureAccount();return Object.freeze({ ...settings });},
    getHistory:()=>{ensureAccount();return state.history.map(row=>({...row}));},
    configure,
    start:()=>{ensureAccount();return start();},
    pause:()=>{ensureAccount();return pause();},
    reset:()=>{ensureAccount();return resetCurrent();},
    resetAll,
    sync: () => { reconcile(); syncUI(); scheduleTick(); }
  });
})();
