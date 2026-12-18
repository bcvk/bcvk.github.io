/* Shared by every built page: the language menu and the live App Store card. */
(() => {
  'use strict';
  const root = document.documentElement;
  const store = (k, v) => { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

  /* ------------------------------------------------------------ language menu */
  // A details element, so it works without JavaScript. This adds closing on outside click or
  // Esc, remembers the choice, and keeps the section you were on when you switch.
  const menu = document.querySelector('[data-langs]');
  if (menu) {
    document.addEventListener('click', (e) => { if (menu.open && !menu.contains(e.target)) menu.open = false; });
    menu.addEventListener('keydown', (e) => {
      if (e.key === 'Escape' && menu.open) { menu.open = false; menu.querySelector('summary').focus(); }
    });
    const links = menu.querySelectorAll('[data-lang-link]');
    links.forEach((a) => a.addEventListener('click', () => {
      store('bp-lang', a.dataset.langLink);
      if (location.hash && !a.getAttribute('href').includes('#') && document.body.classList.contains('home-page')) a.href = a.getAttribute('href').split('#')[0] + location.hash;
    }));
  }

  /* ------------------------------------------------------------ App Store card */
  const card = document.querySelector('[data-appcard]');
  if (!card) return;
  const data = (() => { try { return JSON.parse(document.getElementById('bp-data').textContent); } catch (e) { return null; } })();
  const T = data ? data.T : null;
  const hl = root.getAttribute('lang') || 'en';
  const fill = (s, v) => String(s).replace(/\{(\w+)\}/g, (m, k) => (v[k] !== undefined ? v[k] : m));
  const show = (d) => {
    if (!d || !d.ok) return;
    const icon = card.querySelector('[data-app-icon]');
    if (d.icon) { icon.src = d.icon; card.classList.add('has-icon'); }
    if (T && d.rating && d.ratings) {
      const nf = new Intl.NumberFormat(hl, { maximumFractionDigits: 1, minimumFractionDigits: 1 });
      card.querySelector('[data-app-rating]').textContent = fill(T['app.rating'], { r: nf.format(d.rating) }) + ' · ' + fill(T['app.ratings'], { n: d.ratings.toLocaleString(hl) });
      const stars = card.querySelector('[data-app-stars]');
      stars.style.setProperty('--r', d.rating / 5); stars.hidden = false;
    }
    const ver = card.querySelector('[data-app-version]');
    if (T && d.version) {
      let text = fill(T['app.version'], { v: d.version });
      const when = new Date(d.updated);
      if (!isNaN(when)) text += ' · ' + fill(T['app.updated'], { d: new Intl.DateTimeFormat(hl, { day: 'numeric', month: 'long', year: 'numeric' }).format(when) });
      ver.textContent = text; ver.hidden = false;
    }
  };
  // Apple's lookup API refuses server to server calls from the edge, so the visitor's browser
  // asks it directly (JSONP, the only cross origin form it offers). If that fails, the snapshot
  // the build saved is used, and failing that the static card stays as it is.
  const country = card.dataset.country === 'tr' ? 'tr' : 'us';
  const shape = (a) => a && ({ ok: true, rating: typeof a.averageUserRating === 'number' ? Math.round(a.averageUserRating * 10) / 10 : null,
    ratings: a.userRatingCount || 0, version: a.version || '', updated: a.currentVersionReleaseDate || '',
    icon: /^https:\/\/[a-z0-9-]+\.mzstatic\.com\//.test(a.artworkUrl512 || a.artworkUrl100 || '') ? (a.artworkUrl512 || a.artworkUrl100) : '' });
  const jsonp = () => new Promise((resolve, reject) => {
    const cb = 'bpApp' + Date.now().toString(36);
    const sc = document.createElement('script');
    const done = (fn, v) => { delete window[cb]; sc.remove(); clearTimeout(timer); fn(v); };
    const timer = setTimeout(() => done(reject), 8000);
    window[cb] = (d) => done(resolve, d && d.results && d.results[0]);
    sc.onerror = () => done(reject);
    sc.src = 'https://itunes.apple.com/lookup?id=6822743838&entity=software&country=' + country + '&callback=' + cb;
    document.head.appendChild(sc);
  });
  const snapshot = () => fetch('/app-store.json').then((r) => (r.ok ? r.json() : null)).then((d) => d && d[country]);
  const load = () => jsonp().then((a) => a || snapshot()).catch(snapshot).then((a) => show(shape(a))).catch(() => { /* the static card stays */ });
  if ('IntersectionObserver' in window) {
    const o = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { o.disconnect(); load(); } }, { rootMargin: '400px' });
    o.observe(card);
  } else load();
})();
