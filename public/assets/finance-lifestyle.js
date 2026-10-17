(() => {
  'use strict';
  // Old pairing links now enter the ordinary account flow without a device dialog.
  if (/^#ai-device=/.test(location.hash)) history.replaceState(history.state, '', location.pathname + location.search);
  document.addEventListener('DOMContentLoaded', () => {
    const header = document.querySelector('#appView .workspace-header'), main = header?.parentElement;
    if (!header || !main) return;
    const spacer = document.createElement('div'); spacer.className = 'finance-header-spacer'; spacer.setAttribute('aria-hidden', 'true');
    header.before(spacer);
    let scheduled = false;
    const layout = () => {
      scheduled = false;
      if (!main.getClientRects().length || getComputedStyle(header).display === 'none') { spacer.style.height = '0px'; document.documentElement.style.setProperty('--finance-fixed-header-height', '0px'); return; }
      const rect = main.getBoundingClientRect(), css = getComputedStyle(main);
      const left = rect.left + parseFloat(css.paddingLeft), right = parseFloat(css.paddingRight);
      header.classList.add('finance-fixed-header');
      header.style.setProperty('--finance-header-left', left + 'px');
      header.style.setProperty('--finance-header-width', (rect.width - parseFloat(css.paddingLeft) - right) + 'px');
      const height = header.getBoundingClientRect().height + 16;
      spacer.style.height = height + 'px';
      document.documentElement.style.setProperty('--finance-fixed-header-height', height + 'px');
    };
    const schedule = () => { if (!scheduled) { scheduled = true; requestAnimationFrame(layout); } };
    const observer = new ResizeObserver(schedule); observer.observe(main); observer.observe(header);
    new MutationObserver(schedule).observe(document.body, { attributes: true, attributeFilter: ['class', 'data-finance-style', 'data-workspace-header-visible'] });
    window.addEventListener('resize', schedule);
    window.visualViewport?.addEventListener('resize', schedule);
    window.addEventListener('acms:app-render', schedule);
    schedule();
  });
})();
