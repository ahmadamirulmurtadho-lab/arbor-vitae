(() => {
  'use strict';
  if (window.ACMSAnimeCompanionInteractionHotfix7EF) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-rc25-focus-free-drag';
  const ROTATE_START_PX = 2.5;
  const CORE = () => window.ACMSAnimeRotationCoreHotfix7E;
  const DESKTOP_LIKE = window.matchMedia('(min-width: 900px)');
  const DESKTOP_FEMININA_GUARD = window.matchMedia('(min-width: 981px)');
  const FOCUS_STATIC = window.matchMedia('(max-width: 980px)');
  const APP_PREFIX = 'acms:r7d:anime-position:';
  const FOCUS_PREFIX = 'acms:r7g:focus-mobile-position:';
  const ROT_PREFIX = 'acms:r7e:anime-rotation:';
  const EDGE = 8;

  let active = null;
  let currentTab = 'dashboard';
  let restoreFrame = 0;

  const el = (id) => document.getElementById(id);
  const app = () => el('appView');
  const board = () => el('focusBoard');
  const userId = () => String(window.ACMS_APP_BRIDGE?.getCurrentUser?.()?.id || 'guest');
  const anime = () => String(
    document.body?.dataset?.animePackageActive
    || document.documentElement?.dataset?.animePackageActive
    || window.ACMSLoginAppearance?.getCurrent?.()?.anime
    || 'masculina'
  );

  function visible(node) {
    return Boolean(node && !node.hidden && !node.classList.contains('hidden') && node.firstElementChild);
  }

  function activePanelTab() {
    return document.querySelector('.tab-panel.active[id^="tab-"]')?.id?.replace(/^tab-/, '') || currentTab || 'dashboard';
  }

  function surfaceInfo(node) {
    if (!node) return null;
    if (node.id === 'appAnimeRail') {
      return {
        kind: 'app',
        node,
        wrapper: node.querySelector('.app-anime-character'),
        image: node.querySelector('.app-anime-character-image')
      };
    }
    if (node.id === 'focusAnimeDock') {
      return {
        kind: 'focus',
        node,
        wrapper: node.querySelector('.focus-anime-character'),
        image: node.querySelector('.focus-anime-character-image')
      };
    }
    return null;
  }

  function usable(info) {
    if (!info?.image || !visible(info.node)) return false;
    if (info.kind === 'app') {
      return Boolean(
        DESKTOP_LIKE.matches
        && app()?.classList.contains('sidebar-collapsed')
        && document.body?.dataset?.animePackageActive
      );
    }
    return Boolean(
      el('tab-focus')?.classList.contains('active')
      && document.body?.dataset?.animePackageActive
    );
  }

  function positionKey(info) {
    if (info.kind === 'app') return `${anime()}:${currentTab || 'dashboard'}`;
    return `${userId()}:${anime()}`;
  }

  function readJSON(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || 'null');
      return value && typeof value === 'object' ? value : null;
    } catch (_) {
      return null;
    }
  }

  function writeJSON(key, value) {
    try { localStorage.setItem(key, JSON.stringify(value)); } catch (_) {}
  }

  function readPosition(info) {
    const xName = info.kind === 'app' ? '--app-anime-position-x' : '--focus-anime-position-x';
    const yName = info.kind === 'app' ? '--app-anime-position-y' : '--focus-anime-position-y';
    return {
      x: Number.parseFloat(info.node.style.getPropertyValue(xName) || '0') || 0,
      y: Number.parseFloat(info.node.style.getPropertyValue(yName) || '0') || 0
    };
  }

  function applyPosition(info, pos) {
    const xName = info.kind === 'app' ? '--app-anime-position-x' : '--focus-anime-position-x';
    const yName = info.kind === 'app' ? '--app-anime-position-y' : '--focus-anime-position-y';
    info.node.dataset.positionX = String(pos.x);
    info.node.dataset.positionY = String(pos.y);
    info.node.style.setProperty(xName, `${pos.x}px`);
    info.node.style.setProperty(yName, `${pos.y}px`);
  }

  function savedPosition(info) {
    if (info.kind === 'app') {
      const store = readJSON(`${APP_PREFIX}${userId()}`) || {};
      const v = store[positionKey(info)];
      return v && Number.isFinite(+v.x) && Number.isFinite(+v.y)
        ? { x: +v.x, y: +v.y, exists: true }
        : { x: 0, y: 0, exists: false };
    }

    const v = readJSON(`${FOCUS_PREFIX}${positionKey(info)}`);
    return v && Number.isFinite(+v.x) && Number.isFinite(+v.y)
      ? { x: +v.x, y: +v.y, exists: true }
      : { x: 0, y: 0, exists: false };
  }

  function savePosition(info, pos) {
    if (info.kind === 'app') {
      const key = `${APP_PREFIX}${userId()}`;
      const store = readJSON(key) || {};
      store[positionKey(info)] = { x: Math.round(pos.x), y: Math.round(pos.y), updatedAt: Date.now() };
      writeJSON(key, store);
      return;
    }

    writeJSON(`${FOCUS_PREFIX}${positionKey(info)}`, {
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      updatedAt: Date.now()
    });
  }

  function rotationStorageKey(info) {
    return `${ROT_PREFIX}${userId()}:${anime()}:${info.kind}:${info.kind === 'app' ? currentTab : 'focus'}`;
  }

  function savedAngle(info) {
    const value = Number.parseFloat(localStorage.getItem(rotationStorageKey(info)) || '0');
    return Number.isFinite(value) ? value : 0;
  }

  function saveAngle(info, angle) {
    try { localStorage.setItem(rotationStorageKey(info), String((Number(angle) || 0).toFixed(2))); } catch (_) {}
  }

  function baseRect(info, pos) {
    const rect = info.node.getBoundingClientRect();
    return {
      left: rect.left - pos.x,
      top: rect.top - pos.y,
      right: rect.right - pos.x,
      bottom: rect.bottom - pos.y,
      width: rect.width,
      height: rect.height
    };
  }

  function clampToViewport(info, desired, base) {
    const margin = info.kind === 'app' ? 10 : EDGE;
    const minX = margin - base.left;
    const maxX = window.innerWidth - margin - base.right;
    const minY = margin - base.top;
    const maxY = window.innerHeight - margin - base.bottom;
    return {
      x: Math.min(Math.max(desired.x, Math.min(minX, maxX)), Math.max(minX, maxX)),
      y: Math.min(Math.max(desired.y, Math.min(minY, maxY)), Math.max(minY, maxY))
    };
  }

  function clampToFocusBoard(info, desired, base) {
    const host = board();
    if (info.kind !== 'focus' || !host || !FOCUS_STATIC.matches) return clampToViewport(info, desired, base);
    const boardRect = host.getBoundingClientRect();
    const margin = 8;
    const minX = boardRect.left + margin - base.left;
    const maxX = boardRect.right - margin - base.right;
    const minY = boardRect.top + margin - base.top;
    const maxY = boardRect.bottom - margin - base.bottom;
    return {
      x: Math.min(Math.max(desired.x, Math.min(minX,maxX)), Math.max(minX,maxX)),
      y: Math.min(Math.max(desired.y, Math.min(minY,maxY)), Math.max(minY,maxY))
    };
  }

  function rectIntersectsViewport(rect, margin = EDGE) {
    return Boolean(
      rect
      && rect.width > 1
      && rect.height > 1
      && rect.right > margin
      && rect.bottom > margin
      && rect.left < window.innerWidth - margin
      && rect.top < window.innerHeight - margin
    );
  }

  function selfHealDesktopFemininaPosition(info, pos) {
    // RC31R1: mobile Feminina is confirmed healthy. Only heal desktop surfaces,
    // and only when the currently selected Anime is Feminina and a rendered
    // surface still lands outside the viewport after the normal clamp.
    if (!DESKTOP_FEMININA_GUARD.matches || anime() !== 'feminina' || !usable(info)) return pos;
    const rect = info.node.getBoundingClientRect();
    if (rectIntersectsViewport(rect)) return pos;

    const safe = { x: 0, y: 0 };
    applyPosition(info, safe);
    savePosition(info, safe);
    info.node.dataset.femininaDesktopPositionRecovered = 'true';
    return safe;
  }

  function focusProtectedOverlap(info) {
    if (info.kind !== 'focus') return false;
    if (document.body?.classList?.contains('focus-background-mode')) return false;
    const rect = info.node.getBoundingClientRect();
    const nodes = document.querySelectorAll('#focusBoard .focus-note-card, #focusBoard .focus-toolbar, #focusBoard .focus-load-state, #focusBoard .focus-empty-state');
    return [...nodes].some((node) => {
      if (node.offsetParent === null) return false;
      const b = node.getBoundingClientRect();
      return rect.left < b.right && rect.right > b.left && rect.top < b.bottom && rect.bottom > b.top;
    });
  }

  function updateBubbleSide(info) {
    if (!info?.node || !visible(info.node)) return;
    const rect = info.image?.getBoundingClientRect();
    if (!rect?.width || !rect?.height) return;

    const bubble = info.node.querySelector(':scope > .anime-companion-message');
    if (!bubble) return;

    const anime = String(info.wrapper?.dataset?.anime || '');
    const isFeminina = anime === 'feminina';
    const rightEarX = rect.left + rect.width * (isFeminina ? 0.60 : 0.595);
    const leftEarX = rect.left + rect.width * (isFeminina ? 0.40 : 0.405);
    const headY = rect.top + rect.height * (isFeminina ? 0.095 : 0.108);

    const margin = 8;
    const measured = bubble.getBoundingClientRect();
    const bubbleWidth = Math.max(
      150,
      Math.min(220, measured.width || bubble.offsetWidth || 190)
    );

    const rightSpace = window.innerWidth - rightEarX - margin;
    const leftSpace = leftEarX - margin;

    let preferRight;
    if (rightSpace >= bubbleWidth + 4) preferRight = true;
    else if (leftSpace >= bubbleWidth + 4) preferRight = false;
    else preferRight = rightSpace >= leftSpace;

    info.node.dataset.bubbleSide = preferRight ? 'right' : 'left';

    // App desktop and Focus mobile both use exact head anchors. This replaces
    // percentage placement that drifted badly on narrow phone viewports.
    const exactAnchor = (info.kind === 'app' && DESKTOP_LIKE.matches)
      || (info.kind === 'focus' && !DESKTOP_LIKE.matches);

    if (exactAnchor) {
      const nodeRect = info.node.getBoundingClientRect();
      let globalLeft = preferRight
        ? rightEarX + 3
        : leftEarX - bubbleWidth - 3;

      globalLeft = Math.max(
        margin,
        Math.min(window.innerWidth - bubbleWidth - margin, globalLeft)
      );

      const localLeft = globalLeft - nodeRect.left;
      const localTop = Math.max(
        margin - nodeRect.top,
        headY - nodeRect.top - 2
      );

      info.node.style.setProperty('--anime-bubble-left', `${localLeft.toFixed(1)}px`);
      info.node.style.setProperty('--anime-bubble-top', `${localTop.toFixed(1)}px`);
      info.node.style.setProperty('--anime-bubble-max-width', `${bubbleWidth.toFixed(1)}px`);
    } else {
      info.node.style.removeProperty('--anime-bubble-left');
      info.node.style.removeProperty('--anime-bubble-top');
      info.node.style.removeProperty('--anime-bubble-max-width');
    }
  }

  function restore(info, { persistClamp = true } = {}) {
    if (active && active.node === info?.node) return;
    const core = CORE();
    if (!usable(info) || !core) return;

    info.image.draggable = false;
    core.preload(info.wrapper.dataset.anime);

    const saved = savedPosition(info);
    applyPosition(info, { x: saved.x, y: saved.y });
    const base = baseRect(info, { x: saved.x, y: saved.y });
    let pos = info.kind === 'focus' ? clampToFocusBoard(info, { x: saved.x, y: saved.y }, base) : clampToViewport(info, { x: saved.x, y: saved.y }, base);

    // Focus mobile's CSS base is top-left below toolbar; x=0/y=0 is the safe home.
    if (info.kind === 'focus' && !saved.exists) pos = { x: 0, y: 0 };

    applyPosition(info, pos);
    if (info.kind === 'focus' && focusProtectedOverlap(info)) {
      pos = { x: 0, y: 0 };
      applyPosition(info, pos);
    }

    pos = selfHealDesktopFemininaPosition(info, pos);
    if (persistClamp && (pos.x !== saved.x || pos.y !== saved.y)) savePosition(info, pos);

    const angle = savedAngle(info);
    core.apply(info.wrapper, info.image, angle, { reason: 'restore-surface-angle' });
    info.wrapper.dataset.manualRotationAngle = String(angle);
    updateBubbleSide(info);
  }

  function scheduleRestore() {
    cancelAnimationFrame(restoreFrame);
    restoreFrame = requestAnimationFrame(() => {
      restoreFrame = 0;
      currentTab = activePanelTab();
      ['appAnimeRail', 'focusAnimeDock'].forEach((id) => {
        const info = surfaceInfo(el(id));
        if (info) restore(info);
      });
    });
  }

  function clearHold(item = active) {
    if (item?.holdTimer) {
      clearTimeout(item.holdTimer);
      item.holdTimer = 0;
    }
  }

  function cancel() {
    const item = active;
    active = null;
    if (!item) return;
    clearHold(item);
    item.node.classList.remove(
      'app-anime-dragging','app-anime-rotating',
      'focus-anime-dragging','focus-anime-rotating'
    );
    item.wrapper?.classList.remove(
      'app-anime-dragging','app-anime-rotating',
      'focus-anime-dragging','focus-anime-rotating',
      'anime-rotation-armed','anime-rotating'
    );
    try {
      if (item.image.hasPointerCapture(item.pointerId)) item.image.releasePointerCapture(item.pointerId);
    } catch (_) {}
  }

  function armRotation(item) {
    const core = CORE();
    if (!core || !item || active !== item || item.mode !== 'pending') return;

    // Long-hold only ARMS rotation. Rotation itself starts after a deliberate
    // post-hold horizontal move. This prevents a stationary hold becoming both
    // a rotation and a tap-message.
    item.mode = 'rotate-armed';
    item.rotateStartX = item.lastX;
    item.rotateStartY = item.lastY;
    item.rotateStartAngle = Number.parseFloat(item.wrapper.dataset.manualRotationAngle || String(savedAngle(item))) || 0;
    core.preload(item.wrapper.dataset.anime);

    window.dispatchEvent(new CustomEvent('acms:anime-gesture-suppress-tap', {
      detail: { version: VERSION, surface: item.node.id, reason: 'long-hold-armed' }
    }));
  }

  function pointerDown(event) {
    if (event.button !== undefined && event.button !== 0) return;

    const image = event.target.closest?.('.app-anime-character-image, .focus-anime-character-image');
    const node = image?.closest?.('#appAnimeRail, #focusAnimeDock');
    const info = surfaceInfo(node);
    const core = CORE();
    if (!image || !info || !core || !usable(info)) return;

    cancel();
    const position = readPosition(info);
    const rect = info.node.getBoundingClientRect();

    const item = active = {
      ...info,
      pointerId: event.pointerId,
      mode: 'pending',
      startX: event.clientX,
      startY: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      maxDistance: 0,
      startPosition: position,
      base: {
        left: rect.left - position.x,
        top: rect.top - position.y,
        right: rect.right - position.x,
        bottom: rect.bottom - position.y,
        width: rect.width,
        height: rect.height
      },
      holdTimer: 0
    };

    item.wrapper.classList.add('anime-rotation-armed');
    try { image.setPointerCapture(event.pointerId); } catch (_) {}
    if (!(item.kind === 'focus' && FOCUS_STATIC.matches)) item.holdTimer = setTimeout(() => armRotation(item), core.HOLD_MS);
    event.preventDefault();
  }

  function pointerMove(event) {
    const item = active;
    const core = CORE();
    if (!item || item.pointerId !== event.pointerId || !core) return;

    item.lastX = event.clientX;
    item.lastY = event.clientY;

    const dx = event.clientX - item.startX;
    const dy = event.clientY - item.startY;
    item.maxDistance = Math.max(item.maxDistance, Math.hypot(dx, dy));

    if (item.mode === 'pending' && item.maxDistance > core.MOVE_START_PX) {
      clearHold(item);
      item.mode = 'drag';
      item.wrapper.classList.remove('anime-rotation-armed');
      item.node.classList.add(item.kind === 'app' ? 'app-anime-dragging' : 'focus-anime-dragging');
      item.wrapper.classList.add(item.kind === 'app' ? 'app-anime-dragging' : 'focus-anime-dragging');

      window.dispatchEvent(new CustomEvent('acms:anime-gesture-suppress-tap', {
        detail: { version: VERSION, surface: item.node.id, reason: 'drag-start' }
      }));
    }

    if (item.mode === 'rotate-armed' && !(item.kind === 'focus' && FOCUS_STATIC.matches)) {
      const rotateDx = event.clientX - item.rotateStartX;
      if (Math.abs(rotateDx) >= ROTATE_START_PX) {
        item.mode = 'rotate';
        item.wrapper.classList.remove('anime-rotation-armed');
        item.wrapper.classList.add('anime-rotating');
        item.node.classList.add(item.kind === 'app' ? 'app-anime-rotating' : 'focus-anime-rotating');

        window.dispatchEvent(new CustomEvent('acms:anime-rotation-start', {
          detail: { version: VERSION, surface: item.node.id }
        }));
      }
    }

    if (item.mode === 'drag') {
      const desired = {
        x: item.startPosition.x + dx,
        y: item.startPosition.y + dy
      };
      applyPosition(item, item.kind === 'focus' ? clampToFocusBoard(item, desired, item.base) : clampToViewport(item, desired, item.base));
      updateBubbleSide(item);
    } else if (item.mode === 'rotate') {
      const start = item.rotateStartAngle;
      const angle = core.normalize(start + (event.clientX - item.rotateStartX) * core.DEG_PER_PX);
      core.apply(item.wrapper, item.image, angle, { reason: `manual-${item.kind}-rotation` });
      item.wrapper.dataset.manualRotationAngle = String(angle);
      updateBubbleSide(item);
    }

    event.preventDefault();
  }

  function pointerEnd(event) {
    const item = active;
    if (!item || item.pointerId !== event.pointerId) return;

    clearHold(item);
    const mode = item.mode;
    active = null;

    item.node.classList.remove(
      'app-anime-dragging','app-anime-rotating',
      'focus-anime-dragging','focus-anime-rotating'
    );
    item.wrapper.classList.remove(
      'app-anime-dragging','app-anime-rotating',
      'focus-anime-dragging','focus-anime-rotating',
      'anime-rotation-armed','anime-rotating'
    );

    try {
      if (item.image.hasPointerCapture(event.pointerId)) item.image.releasePointerCapture(event.pointerId);
    } catch (_) {}

    if (mode === 'drag') {
      let pos = readPosition(item);
      if (item.kind === 'focus') pos = clampToFocusBoard(item, pos, item.base);
      if (item.kind === 'focus' && focusProtectedOverlap(item)) {
        pos = { x: 0, y: 0 };
      }
      applyPosition(item, pos);
      savePosition(item, pos);
      window.dispatchEvent(new CustomEvent('acms:anime-position-saved', {
        detail: { version: VERSION, surface: item.node.id, x: pos.x, y: pos.y }
      }));
    } else if (mode === 'rotate') {
      const angle = Number.parseFloat(item.wrapper.dataset.manualRotationAngle || '0') || 0;
      saveAngle(item, angle);
      window.dispatchEvent(new CustomEvent('acms:anime-rotation-end', {
        detail: { version: VERSION, surface: item.node.id, angle }
      }));
    }

    updateBubbleSide(item);
  }

  function bindSurface(node) {
    if (!node || node.dataset.hotfix7efBound === '1') return;
    node.dataset.hotfix7efBound = '1';

    node.addEventListener('pointerdown', pointerDown);
    node.addEventListener('pointermove', pointerMove);
    node.addEventListener('pointerup', pointerEnd);
    node.addEventListener('pointercancel', (event) => {
      if (active?.pointerId === event.pointerId) {
        cancel();
        scheduleRestore();
      }
    });

    new MutationObserver(scheduleRestore).observe(node, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ['hidden','class']
    });
  }

  function bind() {
    bindSurface(el('appAnimeRail'));
    bindSurface(el('focusAnimeDock'));

    ['acms:tab-change','acms:app-render','acms:anime-package-applied','acms:login-appearance-change']
      .forEach((name) => window.addEventListener(name, scheduleRestore));

    window.addEventListener('acms:character-message-change', (event) => {
      const info = surfaceInfo(el(event.detail?.surface));
      if (info) updateBubbleSide(info);
    });

    window.addEventListener('resize', scheduleRestore, { passive: true });
    window.visualViewport?.addEventListener?.('resize', scheduleRestore, { passive: true });
    [DESKTOP_LIKE, FOCUS_STATIC].forEach((media) => media.addEventListener?.('change', () => {
      cancel();
      scheduleRestore();
    }));

    scheduleRestore();
  }

  window.ACMSAnimeCompanionInteractionHotfix7EF = Object.freeze({
    version: VERSION,
    restore: scheduleRestore,
    getDesktopLike: () => DESKTOP_LIKE.matches
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();