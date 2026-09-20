(() => {
  'use strict';
  if (window.ACMSLoginCharacterHotfix7E) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-perf-launch-012';
  const ROTATE_START_PX = 2.5;
  const CORE = () => window.ACMSAnimeRotationCoreHotfix7E;

  const STATES = Object.freeze({
    IDLE_FRONT: 'IDLE_FRONT',
    EMAIL_FOCUS_GLOW: 'EMAIL_FOCUS_GLOW',
    PASSWORD_BACK: 'PASSWORD_BACK',
    PASSWORD_VISIBLE_FRONT: 'PASSWORD_VISIBLE_FRONT'
  });

  const runtime = {
    active: null,
    state: STATES.IDLE_FRONT,
    manualAngle: 0,
    renderedAngle: 0,
    transitionToken: 0,
    transitioning: false,
    messageIndex: 0,
    lastMessageIndex: -1,
    observer: null,
    resizeQueued: false,
    lockedMobileHeight: 0,
    lockedMobileWidth: 0
  };

  const el = (id) => document.getElementById(id);
  const stage = () => el('loginAnimeStage');
  const loginView = () => el('loginView');
  const emailInput = () => el('loginEmail');
  const passwordInput = () => el('loginPassword');
  const passwordToggle = () => el('loginPasswordToggle');
  const greetingBox = () => el('loginIdentityGreeting');
  const greetingMessage = () => el('loginIdentityGreetingMessage');

  function mobileLogin() {
    return window.matchMedia?.('(max-width: 919px)')?.matches ?? false;
  }

  function loginFieldFocused() {
    const active = document.activeElement;
    return Boolean(active && active.closest?.('#loginView') && active.matches?.('input, select, textarea'));
  }

  function lockMobileLoginViewport({ force = false } = {}) {
    const view = loginView();
    if (!view) return;
    if (!mobileLogin()) {
      view.style.removeProperty('--acms-login-locked-height');
      runtime.lockedMobileHeight = 0;
      runtime.lockedMobileWidth = 0;
      return;
    }

    const width = Math.max(1, Math.round(window.innerWidth || document.documentElement.clientWidth || 0));
    const widthChanged = runtime.lockedMobileWidth && Math.abs(width - runtime.lockedMobileWidth) >= 40;
    if (!force && loginFieldFocused() && !widthChanged) return;

    const height = Math.max(320, Math.round(window.innerHeight || document.documentElement.clientHeight || 0));
    if (!force && !widthChanged && runtime.lockedMobileHeight && Math.abs(height - runtime.lockedMobileHeight) < 24) return;

    runtime.lockedMobileHeight = height;
    runtime.lockedMobileWidth = width;
    view.style.setProperty('--acms-login-locked-height', `${height}px`);
  }

  function currentCharacter() {
    const wrapper = stage()?.querySelector('.auth-anime-character[data-anime-context="login"]');
    const image = wrapper?.querySelector('.auth-anime-character-image');
    return { wrapper, image };
  }

  function animeEnabled() {
    const view = loginView();
    return Boolean(
      view
      && !view.classList.contains('hidden')
      && view.dataset.loginAnime !== 'off'
      && currentCharacter().image
    );
  }

  function nickname() {
    const raw = el('personalNickname')?.value
      || window.ACMSLoginIdentityCache?.getCurrentIdentity?.()?.nickname
      || '';
    return String(raw).replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim().slice(0, 40) || 'sahabat';
  }

  function messages() {
    const name = nickname();
    return [
      'Ada yang bisa saya bantu?',
      `Aku temenin kamu ya, ${name}.`,
      'Cerdas keuangan bikin hidup lebih tenang dan umur terasa lebih panjang.',
      'ACMS, teman cerdas keuanganmu.',
      'Jangan lupa prioritaskan makan bergizi yaa.',
      'Kesehatan dan keluarga adalah prioritas.',
      'Kalau uangmu harus habis demi sesuatu, pastikan itu memang layak.',
      'Sebelum beli sesuatu, coba tanya: ini bikin hidupku lebih baik, atau cuma bikin senang sebentar?',
      'Kalau keputusan uang ini harus kamu ceritakan ke dirimu lima tahun lagi, kira-kira kamu bakal bangga nggak?',
      'Kalau kamu sendiri masih ragu, mungkin keputusan itu memang belum waktunya.',
      'Kalau semua angka di rekeningmu bisa bicara, menurutmu mereka lagi bilang “tenang” atau “tolong berhenti dulu”?',
      'Pastikan sudah membuat budgeting.',
      'Cerdas keuangan adalah berbuat baik ke diri sendiri dan orang lain.',
      'Kalau uang ini adalah waktu hidupmu yang sudah ditukar jadi rupiah, kamu masih rela menghabiskannya untuk hal ini?',
      'Bijak finansial adalah prestasi membanggakan.'
    ];
  }

  function nextMessage(reason = 'character-tap') {
    const box = greetingBox();
    const message = greetingMessage();
    if (!box || !message || box.dataset.privacyReminder === 'visible') return false;

    const list = messages();
    let next = runtime.messageIndex % list.length;
    if (next === runtime.lastMessageIndex) next = (next + 1) % list.length;
    runtime.lastMessageIndex = next;
    runtime.messageIndex = (next + 1) % list.length;

    message.textContent = list[next];
    box.dataset.messageIndex = String(next + 1);
    box.dataset.messageReason = reason;
    box.classList.remove('hidden');
    positionBubble();
    return true;
  }

  function showCredentialReminder(show) {
    const box = greetingBox();
    const message = greetingMessage();
    if (!box || !message) return;

    if (show) {
      box.dataset.privacyReminder = 'visible';
      if (!box.dataset.identityMessageBackup) box.dataset.identityMessageBackup = message.textContent || '';
      message.textContent = 'Ingat dan jaga kredensial Anda seperti halnya uang Anda.';
      box.classList.remove('hidden');
      positionBubble();
      return;
    }

    if (box.dataset.privacyReminder === 'visible') {
      const backup = box.dataset.identityMessageBackup || '';
      if (backup) message.textContent = backup;
      box.removeAttribute('data-privacy-reminder');
    }
  }

  function applyStateClasses(wrapper, next) {
    if (!wrapper) return;
    wrapper.dataset.privacyState = next;
    wrapper.classList.toggle('anime-password-back', next === STATES.PASSWORD_BACK);
    wrapper.classList.toggle('anime-password-visible-front', next === STATES.PASSWORD_VISIBLE_FRONT);
    wrapper.classList.toggle('anime-email-focus-glow', next === STATES.EMAIL_FOCUS_GLOW);
  }

  function targetAngleForState(next) {
    if (next === STATES.PASSWORD_BACK) return 180;
    if (next === STATES.PASSWORD_VISIBLE_FRONT) return 0;
    return runtime.manualAngle;
  }

  async function transitionTo(next, reason = 'state-change') {
    const { wrapper, image } = currentCharacter();
    const core = CORE();

    runtime.state = next;
    if (!wrapper || !image || !core || !animeEnabled()) return false;

    cancelGesture();
    core.preload(wrapper.dataset.anime);
    const token = ++runtime.transitionToken;
    runtime.transitioning = true;
    wrapper.classList.add('anime-privacy-transition');
    wrapper.classList.remove('anime-email-focus-glow');

    const target = targetAngleForState(next);
    const start = runtime.renderedAngle;

    try {
      await core.animate(wrapper, image, start, target, {
        duration: next === STATES.PASSWORD_BACK ? 620 : 540,
        reason,
        onFrame: (angle) => {
          if (token === runtime.transitionToken) runtime.renderedAngle = angle;
        }
      });
      if (token !== runtime.transitionToken) return false;

      runtime.renderedAngle = core.normalize(target);
      applyStateClasses(wrapper, next);
      showCredentialReminder(next === STATES.PASSWORD_VISIBLE_FRONT);
      if (next !== STATES.PASSWORD_VISIBLE_FRONT) showCredentialReminder(false);
      positionBubble();
      return true;
    } finally {
      if (token === runtime.transitionToken) {
        wrapper.classList.remove('anime-privacy-transition');
        runtime.transitioning = false;
      }
    }
  }

  function desiredPasswordState() {
    const password = passwordInput();
    if (!password) return STATES.IDLE_FRONT;
    if (password.type === 'text') return STATES.PASSWORD_VISIBLE_FRONT;
    if (document.activeElement === password && String(password.value || '').length > 0) return STATES.PASSWORD_BACK;
    return STATES.IDLE_FRONT;
  }

  function syncPasswordState(reason) {
    void transitionTo(desiredPasswordState(), reason);
  }

  function canInteract(wrapper) {
    return Boolean(
      wrapper
      && animeEnabled()
      && !runtime.transitioning
      && (runtime.state === STATES.IDLE_FRONT || runtime.state === STATES.EMAIL_FOCUS_GLOW)
    );
  }

  function readPosition(wrapper) {
    return {
      x: Number.parseFloat(wrapper?.style?.getPropertyValue('--login-character-x') || '0') || 0,
      y: Number.parseFloat(wrapper?.style?.getPropertyValue('--login-character-y') || '0') || 0
    };
  }

  function writePosition(wrapper, x, y) {
    wrapper?.style.setProperty('--login-character-x', `${x.toFixed(1)}px`);
    wrapper?.style.setProperty('--login-character-y', `${y.toFixed(1)}px`);
  }

  function viewportClamp(rect, dx, dy) {
    const margin = 4;
    return {
      x: Math.min(window.innerWidth - margin - rect.right, Math.max(margin - rect.left, dx)),
      y: Math.min(window.innerHeight - margin - rect.bottom, Math.max(margin - rect.top, dy))
    };
  }

  function clearHold(active = runtime.active) {
    if (active?.holdTimer) {
      clearTimeout(active.holdTimer);
      active.holdTimer = 0;
    }
  }

  function cancelGesture(removeGlow = true) {
    const active = runtime.active;
    runtime.active = null;
    if (!active) return;
    clearHold(active);
    active.wrapper.classList.remove('anime-dragging', 'anime-rotating', 'anime-rotation-armed');
    if (removeGlow) active.wrapper.classList.remove('anime-interaction-glow');
    try {
      if (active.image.hasPointerCapture(active.pointerId)) active.image.releasePointerCapture(active.pointerId);
    } catch (_) {}
  }

  function armRotation(active) {
    if (!active || runtime.active !== active || active.mode !== 'pending') return;
    active.mode = 'rotate-armed';
    active.rotateStartAngle = runtime.manualAngle;
    active.rotateStartX = active.lastX;
    active.rotateStartY = active.lastY;
    CORE()?.preload(active.wrapper.dataset.anime);
  }

  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;
    const image = event.target.closest?.('#loginAnimeStage .auth-anime-character-image');
    const wrapper = image?.closest('.auth-anime-character[data-anime-context="login"]');
    if (!image || !canInteract(wrapper)) return;

    cancelGesture();
    const pos = readPosition(wrapper);
    const rect = image.getBoundingClientRect();

    const active = runtime.active = {
      image,
      wrapper,
      pointerId: event.pointerId,
      mode: 'pending',
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      baseX: pos.x,
      baseY: pos.y,
      rect,
      maxDistance: 0,
      holdTimer: 0
    };

    wrapper.classList.add('anime-interaction-glow', 'anime-rotation-armed');
    try { image.setPointerCapture(event.pointerId); } catch (_) {}

    active.holdTimer = setTimeout(() => armRotation(active), CORE()?.HOLD_MS || 420);
    event.preventDefault();
  }

  function pointerMove(event) {
    const active = runtime.active;
    const core = CORE();
    if (!active || active.pointerId !== event.pointerId || !core) return;

    active.lastX = event.clientX;
    active.lastY = event.clientY;

    const dx = event.clientX - active.startX;
    const dy = event.clientY - active.startY;
    active.maxDistance = Math.max(active.maxDistance, Math.hypot(dx, dy));

    if (active.mode === 'pending' && active.maxDistance > core.MOVE_START_PX) {
      clearHold(active);
      active.mode = 'drag';
      active.wrapper.classList.remove('anime-rotation-armed');
      active.wrapper.classList.add('anime-dragging');
    }

    if (active.mode === 'rotate-armed') {
      const rotateDx = event.clientX - active.rotateStartX;
      if (Math.abs(rotateDx) >= ROTATE_START_PX) {
        active.mode = 'rotate';
        active.wrapper.classList.remove('anime-rotation-armed');
        active.wrapper.classList.add('anime-rotating');
        window.dispatchEvent(new CustomEvent('acms:anime-rotation-start', {
          detail: { surface: 'loginAnimeStage', version: VERSION }
        }));
      }
    }

    if (active.mode === 'drag') {
      const clamped = viewportClamp(active.rect, dx, dy);
      writePosition(active.wrapper, active.baseX + clamped.x, active.baseY + clamped.y);
      positionBubble(true);
    } else if (active.mode === 'rotate') {
      const angle = core.normalize(active.rotateStartAngle + (event.clientX - active.rotateStartX) * core.DEG_PER_PX);
      runtime.manualAngle = angle;
      runtime.renderedAngle = core.apply(active.wrapper, active.image, angle, { reason: 'manual-login-rotation' });
      positionBubble(true);
    }

    event.preventDefault();
  }

  function pointerEnd(event) {
    const active = runtime.active;
    const core = CORE();
    if (!active || active.pointerId !== event.pointerId || !core) return;

    clearHold(active);
    const distance = Math.max(
      active.maxDistance,
      Math.hypot(event.clientX - active.startX, event.clientY - active.startY)
    );
    const mode = active.mode;

    runtime.active = null;
    active.wrapper.classList.remove('anime-dragging', 'anime-rotating', 'anime-rotation-armed', 'anime-interaction-glow');
    try {
      if (active.image.hasPointerCapture(event.pointerId)) active.image.releasePointerCapture(event.pointerId);
    } catch (_) {}

    if (mode === 'pending' && distance <= core.TAP_DISTANCE) nextMessage('character-tap');

    if (mode === 'rotate') {
      window.dispatchEvent(new CustomEvent('acms:anime-rotation-end', {
        detail: {
          surface: 'loginAnimeStage',
          version: VERSION,
          angle: runtime.manualAngle
        }
      }));
    }

    positionBubble(true);
  }

  function applyBubblePosition() {
    const box = greetingBox();
    const { wrapper, image } = currentCharacter();
    if (!box || !image || !animeEnabled() || box.classList.contains('hidden')) return;

    const rect = image.getBoundingClientRect();
    if (!rect.width || !rect.height) return;

    const viewportW = window.innerWidth;
    const viewportH = window.innerHeight;
    const margin = 8;
    const isFeminina = wrapper?.dataset?.anime === 'feminina';

    // Ear anchor: speech bubble follows the head, not the login card/viewport.
    const earY = rect.top + rect.height * (isFeminina ? 0.155 : 0.165);
    const rightEarX = rect.left + rect.width * (isFeminina ? 0.61 : 0.60);
    const leftEarX = rect.left + rect.width * (isFeminina ? 0.39 : 0.40);

    const measured = box.getBoundingClientRect();
    const requestedWidth = Math.min(
      viewportW - margin * 2,
      viewportW <= 919
        ? Math.max(150, Math.min(194, measured.width || viewportW * 0.44))
        : Math.max(168, Math.min(220, measured.width || viewportW * 0.16))
    );

    // Stylesheet uses !important for width; set the runtime width at the same priority.
    box.style.setProperty('width', `${requestedWidth.toFixed(1)}px`, 'important');
    box.style.setProperty('max-width', `${Math.max(120, viewportW - margin * 2).toFixed(1)}px`, 'important');

    const sized = box.getBoundingClientRect();
    const bubbleWidth = Math.min(viewportW - margin * 2, sized.width || requestedWidth);
    const bubbleHeight = Math.max(1, sized.height || 1);
    const rightSpace = viewportW - rightEarX - margin;
    const leftSpace = leftEarX - margin;

    let preferRight;
    if (rightSpace >= bubbleWidth + 4) preferRight = true;
    else if (leftSpace >= bubbleWidth + 4) preferRight = false;
    else preferRight = rightSpace >= leftSpace;

    // Keep the bubble immediately beside the selected ear. Near an edge it flips
    // sides instead of getting stranded away from the dragged character.
    let left = preferRight ? rightEarX + 4 : leftEarX - bubbleWidth - 4;
    left = Math.min(viewportW - bubbleWidth - margin, Math.max(margin, left));

    // Visually align the upper-middle of the bubble with the ear/head line.
    let top = earY - Math.min(18, bubbleHeight * 0.30);
    top = Math.max(margin, Math.min(viewportH - bubbleHeight - margin, top));

    box.style.setProperty('left', `${left.toFixed(1)}px`, 'important');
    box.style.setProperty('top', `${top.toFixed(1)}px`, 'important');
    box.dataset.bubbleSide = preferRight ? 'right' : 'left';
    box.dataset.bubbleAnchor = 'ear';
  }

  function positionBubble(immediate = false) {
    if (immediate === true) {
      applyBubblePosition();
      return;
    }
    if (runtime.resizeQueued) return;
    runtime.resizeQueued = true;

    requestAnimationFrame(() => {
      runtime.resizeQueued = false;
      applyBubblePosition();
    });
  }

  function prepareCharacter() {
    const { wrapper, image } = currentCharacter();
    const core = CORE();
    if (!wrapper || !image || !core) return;

    image.draggable = false;
    image.dataset.loginInteraction = 'hotfix7e';
    // PERF-LAUNCH-012: do not preload all four rotation frames during anonymous startup.
    // Full rotation assets are still preloaded on an actual password/rotation interaction.

    const target = targetAngleForState(runtime.state);
    runtime.renderedAngle = core.apply(wrapper, image, target, { reason: 'prepare' });
    applyStateClasses(wrapper, runtime.state);
    positionBubble();
  }

  function bindFields() {
    const email = emailInput();
    const password = passwordInput();
    const toggle = passwordToggle();

    if (email && email.dataset.hotfix7eBound !== '1') {
      email.dataset.hotfix7eBound = '1';
      email.addEventListener('focus', () => void transitionTo(STATES.EMAIL_FOCUS_GLOW, 'email-focus'));
      email.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement !== passwordInput()) void transitionTo(STATES.IDLE_FRONT, 'email-blur');
        }, 0);
      });
    }

    if (password && password.dataset.hotfix7eBound !== '1') {
      password.dataset.hotfix7eBound = '1';
      password.addEventListener('focus', () => syncPasswordState('password-focus'));
      password.addEventListener('input', () => syncPasswordState('password-input'));
      password.addEventListener('blur', () => {
        setTimeout(() => {
          if (document.activeElement === emailInput() || document.activeElement === passwordToggle()) return;
          void transitionTo(STATES.IDLE_FRONT, 'password-blur');
        }, 0);
      });
    }
  }

  function bindStage() {
    const node = stage();
    if (!node || node.dataset.hotfix7eBound === '1') return;
    node.dataset.hotfix7eBound = '1';

    node.addEventListener('pointerdown', pointerDown);
    node.addEventListener('pointermove', pointerMove);
    node.addEventListener('pointerup', pointerEnd);
    node.addEventListener('pointercancel', (event) => {
      if (runtime.active?.pointerId === event.pointerId) {
        cancelGesture();
        positionBubble();
      }
    });

    runtime.observer = new MutationObserver(() => requestAnimationFrame(prepareCharacter));
    runtime.observer.observe(node, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['src', 'data-anime', 'class']
    });
  }

  function bind() {
    bindStage();
    bindFields();
    prepareCharacter();

    lockMobileLoginViewport({ force: true });
    window.addEventListener('resize', () => {
      lockMobileLoginViewport();
      positionBubble();
    }, { passive: true });
    window.visualViewport?.addEventListener?.('resize', positionBubble, { passive: true });
    window.visualViewport?.addEventListener?.('scroll', positionBubble, { passive: true });
    window.addEventListener('orientationchange', () => {
      setTimeout(() => {
        lockMobileLoginViewport({ force: true });
        positionBubble();
      }, 180);
    }, { passive: true });

    window.addEventListener('acms:login-appearance-change', () => {
      runtime.transitionToken += 1;
      runtime.transitioning = false;
      runtime.state = STATES.IDLE_FRONT;
      runtime.manualAngle = 0;
      runtime.renderedAngle = 0;
      cancelGesture();
      requestAnimationFrame(prepareCharacter);
    });

    window.addEventListener('acms:login-identity-recognition', positionBubble);
    window.addEventListener('acms:login-identity-cache-saved', positionBubble);
    window.addEventListener('acms:password-visibility-changed', () => {
      setTimeout(() => syncPasswordState('password-visibility-hotfix8'), 0);
    });
  }

  window.ACMSLoginCharacterHotfix7E = Object.freeze({
    version: VERSION,
    states: STATES,
    getState: () => runtime.state,
    getManualAngle: () => runtime.manualAngle,
    transitionTo,
    positionBubble,
    lockMobileLoginViewport,
    showNextMessage: () => nextMessage('api')
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();