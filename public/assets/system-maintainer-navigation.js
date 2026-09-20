(() => {
  "use strict";

  const VERSION = "ux-maint-002-on-demand-card-navigation";
  const $ = (id) => document.getElementById(id);

  function cardNodes() {
    return [...document.querySelectorAll("#systemMaintainerContent .system-maintainer-card")];
  }

  function navNodes() {
    return [...document.querySelectorAll("#systemMaintainerContent [data-system-maintainer-card-target]")];
  }

  function setActiveNavigation(cardId) {
    for (const link of navNodes()) {
      const active = link.dataset.systemMaintainerCardTarget === cardId;
      link.classList.toggle("is-active", active);
      link.setAttribute("aria-expanded", String(active));
      if (active) link.setAttribute("aria-current", "true");
      else link.removeAttribute("aria-current");
    }
  }

  function hideAllCards() {
    for (const card of cardNodes()) card.hidden = true;
    setActiveNavigation("");
  }

  function showCard(cardId, { scroll = true } = {}) {
    const target = $(cardId);
    if (!target || !target.classList.contains("system-maintainer-card")) return false;
    for (const card of cardNodes()) card.hidden = card !== target;
    setActiveNavigation(cardId);
    if (scroll) {
      requestAnimationFrame(() => {
        try { target.scrollIntoView({ behavior:"smooth", block:"start" }); }
        catch { target.scrollIntoView(); }
      });
    }
    window.dispatchEvent(new CustomEvent("acms:system-maintainer-card-change", { detail:{ card_id:cardId } }));
    return true;
  }

  function bind() {
    hideAllCards();
    for (const link of navNodes()) {
      link.addEventListener("click", (event) => {
        event.preventDefault();
        const cardId = String(link.dataset.systemMaintainerCardTarget || "");
        if (!showCard(cardId)) return;
        try { history.replaceState(history.state, "", `#${cardId}`); } catch {}
      });
    }
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind, { once:true });
  else bind();

  window.ACMSSystemMaintainerNavigation = Object.freeze({ version:VERSION, showCard, hideAllCards });
})();
