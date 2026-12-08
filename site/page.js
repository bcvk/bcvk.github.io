// Small helper for static pages (project pages, project list): theme toggle and a sticky top bar.
(() => {
  'use strict';
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const btn = document.querySelector('[data-action="theme"]');
  if (btn) btn.addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    const apply = () => root.setAttribute('data-theme', next);
    if (document.startViewTransition && !reduced.matches) {
      try {
        const vt = document.startViewTransition(apply);
        ['ready', 'finished', 'updateCallbackDone'].forEach((k) => { if (vt[k] && vt[k].catch) vt[k].catch(() => {}); });
      } catch (e) { apply(); }
    } else apply();
    try { localStorage.setItem('bp-theme', next); } catch (e) { /* private mode */ }
  });
  // Until the visitor picks a theme, follow the system as it changes.
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => {
    let saved = null; try { saved = localStorage.getItem('bp-theme'); } catch (er) { /* private mode */ }
    if (!saved) root.setAttribute('data-theme', e.matches ? 'dark' : 'light');
  });
  // Project videos play only while visible and never for reduced motion.
  const v = document.querySelector('.pp__art video');
  if (v && !reduced.matches && 'IntersectionObserver' in window) {
    new IntersectionObserver(([en]) => { if (en.isIntersecting) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }, { threshold: 0.25 }).observe(v);
  }
})();
