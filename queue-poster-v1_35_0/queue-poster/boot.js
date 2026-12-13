// boot.js — runs first on dashboard.html and panel.html: marks embed / popup / side-panel mode, restores the popup's
// size and re-applies the last skin straight away, so the page never flashes the wrong colours while its settings load.
(() => {
  try {
    const q = new URLSearchParams(location.search), root = document.documentElement;
    if (q.get('embed')) root.classList.add('embed');
    if (window.top === window) root.classList.add('top');
    if (q.get('side')) root.classList.add('side');
    const c = localStorage.getItem('nqp-skin');
    if (c) root.setAttribute('style', c);
    if (root.classList.contains('top') && !root.classList.contains('side') && /panel\.html$/.test(location.pathname)) {   // the toolbar popup remembers the size you gave it
      const z = JSON.parse(localStorage.getItem('nqp-psize') || 'null');
      if (z && z.w && z.h) { root.style.width = Math.min(800, Math.max(320, z.w)) + 'px'; root.style.height = Math.min(600, Math.max(360, z.h)) + 'px'; }
    }
  } catch { /* storage blocked: the page falls back to its default colours */ }
})();
