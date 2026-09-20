(() => {
  'use strict';
  if (window.ACMSAnimeRotationCoreHotfix7E) return;

  const VERSION = '1.6.0-alpha5-r7-fix9-perf-launch-012';
  const HOLD_MS = 420;
  const MOVE_START_PX = 7;
  const TAP_DISTANCE = 12;
  const DEG_PER_PX = 0.76;

  const SEQUENCES = Object.freeze({
    feminina: Object.freeze({
      front: './assets/anime/feminina/founder-rc30-canonical/feminina_front-640.webp?v=perf-launch-012',
      right: './assets/anime/feminina/founder-rc30-canonical/feminina_right-640.webp?v=perf-launch-012',
      back: './assets/anime/feminina/founder-rc30-canonical/feminina_back-640.webp?v=perf-launch-012',
      left: './assets/anime/feminina/founder-rc30-canonical/feminina_left-640.webp?v=perf-launch-012'
    }),
    masculina: Object.freeze({
      front: './assets/anime/masculina/turnaround/masculina_turn_0000_front_neutral-640.webp?v=perf-launch-012',
      right: './assets/anime/masculina/turnaround/masculina_turn_0900_side_right-640.webp?v=perf-launch-012',
      back: './assets/anime/masculina/turnaround/masculina_turn_1800_back-640.webp?v=perf-launch-012',
      left: './assets/anime/masculina/turnaround/masculina_turn_2700_side_left-640.webp?v=perf-launch-012'
    })
  });

  const preloaded = new Set();

  const normalize = (angle) => {
    const value = Number(angle) || 0;
    return ((value % 360) + 360) % 360;
  };

  const shortestDelta = (from, to) => {
    const a = normalize(from);
    const b = normalize(to);
    return ((b - a + 540) % 360) - 180;
  };

  function sequence(anime) {
    return SEQUENCES[anime] || SEQUENCES.masculina;
  }

  function preload(anime) {
    Object.values(sequence(anime)).forEach((src) => {
      if (preloaded.has(src)) return;
      const image = new Image();
      image.decoding = 'async';
      image.src = src;
      preloaded.add(src);
    });
  }

  function frameFor(angle) {
    const a = normalize(angle);
    if (a < 45 || a >= 315) return { key: 'front', cardinal: a >= 315 ? 360 : 0 };
    if (a < 135) return { key: 'right', cardinal: 90 };
    if (a < 225) return { key: 'back', cardinal: 180 };
    return { key: 'left', cardinal: 270 };
  }

  function apply(wrapper, image, angle, { reason = 'manual' } = {}) {
    if (!wrapper || !image) return 0;
    const anime = wrapper.dataset.anime === 'feminina' ? 'feminina' : 'masculina';
    const normalized = normalize(angle);
    const frame = frameFor(normalized);
    const target = sequence(anime)[frame.key];

    if (image.getAttribute('src') !== target) image.setAttribute('src', target);

    let residual = normalized - frame.cardinal;
    if (frame.cardinal === 360) residual = normalized - 360;
    residual = Math.max(-45, Math.min(45, residual));

    // Residual 2D/3D turn makes the 4 canonical views feel continuously controlled.
    image.style.setProperty('--anime-rotation-residual', `${(residual * 0.72).toFixed(2)}deg`);
    wrapper.dataset.rotationAngle = normalized.toFixed(2);
    wrapper.dataset.rotationFrame = frame.key;
    wrapper.dataset.rotationReason = reason;
    return normalized;
  }

  function animate(wrapper, image, from, to, {
    duration = 520,
    reason = 'programmatic',
    onFrame = null
  } = {}) {
    if (!wrapper || !image) return Promise.resolve(normalize(to));
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      const final = apply(wrapper, image, to, { reason });
      onFrame?.(final);
      return Promise.resolve(final);
    }

    const start = performance.now();
    const delta = shortestDelta(from, to);

    return new Promise((resolve) => {
      function tick(now) {
        const progress = Math.min(1, Math.max(0, (now - start) / duration));
        // Smoothstep: gentle acceleration/deceleration, no "snap spin".
        const eased = progress * progress * (3 - 2 * progress);
        const angle = normalize(from + delta * eased);
        apply(wrapper, image, angle, { reason });
        onFrame?.(angle);
        if (progress < 1) requestAnimationFrame(tick);
        else resolve(normalize(to));
      }
      requestAnimationFrame(tick);
    });
  }

  window.ACMSAnimeRotationCoreHotfix7E = Object.freeze({
    version: VERSION,
    HOLD_MS,
    MOVE_START_PX,
    TAP_DISTANCE,
    DEG_PER_PX,
    sequences: SEQUENCES,
    normalize,
    shortestDelta,
    preload,
    apply,
    animate
  });
})();