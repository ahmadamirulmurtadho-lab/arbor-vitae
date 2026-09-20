(() => {
  'use strict';
  if (window.ACMSCharacterMessageR7E) return;

  const VERSION = '1.6.0-alpha5-r7-hotfix4-tap-message';
  const SURFACES = ['appAnimeRail', 'focusAnimeDock'];
  const state = {
    index: Math.floor(Math.random() * 15),
    lastIndex: -1,
    observers: [],
    lastVisibleSurface: '',
    tap: null,
    rotationSurface: ''
  };

  const sanitize = (value) => String(value || '')
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 40);

  const nickname = () => sanitize(
    document.getElementById('personalNickname')?.value
    || window.ACMSLoginIdentityCache?.getCurrentIdentity?.()?.nickname
  ) || 'sahabat';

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

  function nextMessage() {
    const list = messages();
    let next = state.index % list.length;
    if (next === state.lastIndex) next = (next + 1) % list.length;
    state.lastIndex = next;
    state.index = (next + 1) % list.length;
    return { index: next, text: list[next] };
  }

  function advanceHidden() {
    const list = messages();
    let next = state.index % list.length;
    if (next === state.lastIndex) next = (next + 1) % list.length;
    state.index = (next + 1) % list.length;
  }

  function visible(surface) {
    return Boolean(surface && !surface.hidden && !surface.classList.contains('hidden') && surface.firstElementChild);
  }

  function ensureBubble(surface) {
    if (!visible(surface)) return null;
    let bubble = surface.querySelector(':scope > .anime-companion-message');
    if (!bubble) {
      bubble = document.createElement('div');
      bubble.className = 'anime-companion-message';
      bubble.setAttribute('aria-live', 'polite');
      bubble.setAttribute('role', 'status');
      surface.appendChild(bubble);
    }
    return bubble;
  }

  function showOn(surface, reason = 'character-visible') {
    const bubble = ensureBubble(surface);
    if (!bubble) return false;
    const item = nextMessage();
    bubble.textContent = item.text;
    bubble.dataset.messageIndex = String(item.index + 1);
    bubble.dataset.messageReason = reason;
    bubble.classList.remove('message-enter');
    void bubble.offsetWidth;
    bubble.classList.add('message-enter');
    state.lastVisibleSurface = surface.id;
    window.dispatchEvent(new CustomEvent('acms:character-message-change', {
      detail: { version: VERSION, index: item.index + 1, text: item.text, surface: surface.id, reason }
    }));
    return true;
  }

  function activeSurface() {
    return SURFACES.map((id) => document.getElementById(id)).find(visible) || null;
  }

  function isCharacterTarget(target, surface) {
    const image = target?.closest?.(
      '.app-anime-character-image, .focus-anime-character-image'
    );
    return Boolean(image && surface.contains(image));
  }

  function bindSurface(surface) {
    if (!surface || surface.dataset.r7eMessageBound === '1') return;
    surface.dataset.r7eMessageBound = '1';

    const observer = new MutationObserver(() => {
      if (visible(surface)) ensureBubble(surface);
    });
    observer.observe(surface, { childList: true, attributes: true, attributeFilter: ['hidden', 'class'] });
    state.observers.push(observer);

    // A short tap/click changes the companion message.
    // Dragging is deliberately excluded so moving the character does not cycle text.
    surface.addEventListener('pointerdown', (event) => {
      if (!isCharacterTarget(event.target, surface)) return;
      state.tap = {
        surfaceId: surface.id,
        pointerId: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: performance.now(),
        maxDistance: 0,
        suppressed: false
      };
    });

    surface.addEventListener('pointermove', (event) => {
      const tap = state.tap;
      if (!tap || tap.pointerId !== event.pointerId || tap.surfaceId !== surface.id) return;
      tap.maxDistance = Math.max(
        tap.maxDistance,
        Math.hypot(event.clientX - tap.startX, event.clientY - tap.startY)
      );
    });

    const finishTap = (event) => {
      const tap = state.tap;
      if (!tap || tap.pointerId !== event.pointerId || tap.surfaceId !== surface.id) return;
      state.tap = null;

      const heldMs = Math.max(0, performance.now() - (tap.startTime || 0));
      if (tap.suppressed || state.rotationSurface === surface.id || heldMs >= 400) return;

      const distance = Math.max(
        tap.maxDistance,
        Math.hypot(event.clientX - tap.startX, event.clientY - tap.startY)
      );
      if (distance > 12) return;
      if (!isCharacterTarget(event.target, surface)) return;
      if (!visible(surface)) return;

      showOn(surface, 'character-tap');
    };

    surface.addEventListener('pointerup', finishTap);
    surface.addEventListener('pointercancel', () => {
      if (state.tap?.surfaceId === surface.id) state.tap = null;
    });

    if (visible(surface)) ensureBubble(surface);
  }

  function handleCompanionVisibility(event) {
    const detail = event.detail || {};
    const surface = detail.surfaceId ? document.getElementById(detail.surfaceId) : null;
    if (detail.visible && visible(surface)) {
      showOn(surface, detail.reason || 'companion-visible');
      return;
    }
    if (!detail.visible && (detail.navigationState === 'open' || detail.reason === 'sidebar-open')) {
      advanceHidden();
    }
  }

  function bind() {
    SURFACES.map((id) => document.getElementById(id)).forEach(bindSurface);

    window.addEventListener('acms:anime-companion-visibility', handleCompanionVisibility);

    window.addEventListener('acms:anime-gesture-suppress-tap', (event) => {
      const surfaceId = String(event.detail?.surface || '');
      if (state.tap?.surfaceId === surfaceId) state.tap.suppressed = true;
    });

    window.addEventListener('acms:anime-rotation-start', (event) => {
      const surfaceId = String(event.detail?.surface || '');
      state.rotationSurface = surfaceId;
      if (state.tap?.surfaceId === surfaceId) state.tap.suppressed = true;
    });

    window.addEventListener('acms:anime-rotation-end', (event) => {
      const surfaceId = String(event.detail?.surface || '');
      if (state.rotationSurface !== surfaceId) return;
      window.setTimeout(() => {
        if (state.rotationSurface === surfaceId) state.rotationSurface = '';
      }, 80);
    });

    window.addEventListener('acms:login-identity-cache-saved', () => {
      const surface = activeSurface();
      if (surface) showOn(surface, 'nickname-updated');
    });

    window.addEventListener('resize', () => {
      const surface = activeSurface();
      if (surface) ensureBubble(surface);
    }, { passive: true });
  }

  window.ACMSCharacterMessageR7E = Object.freeze({
    version: VERSION,
    showNext: (reason = 'api') => {
      const surface = activeSurface();
      return surface ? showOn(surface, reason) : false;
    },
    getMessages: () => messages().slice()
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', bind, { once: true });
  else bind();
})();
