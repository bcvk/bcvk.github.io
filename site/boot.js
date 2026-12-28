// Runs before first paint so theme and language never flash.
(function () {
  // The old GitHub Pages copy forwards to the real site.
  if (location.hostname === 'bcvk.github.io') {
    location.replace('https://burak.pm' + location.pathname + location.search + location.hash);
    return;
  }
  var root = document.documentElement;
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }
  // A theme is saved only when the visitor picks one; otherwise the page follows the system.
  var theme = read('bp-theme');
  if (theme !== 'light' && theme !== 'dark') {
    theme = window.matchMedia && matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }
  root.setAttribute('data-theme', theme);

  // Every language has its own pages (/, /tr, /de, ...). The English home page sends a first
  // time visitor to their language: the saved choice, then the visitor's country, then the browser.
  var LANGS = ['en', 'tr', 'de', 'es', 'fr', 'pt', 'it', 'nl', 'pl', 'ru', 'uk', 'ar', 'hi', 'id', 'zh', 'ja', 'ko'];
  var BY_COUNTRY = {
    TR: 'tr', DE: 'de', AT: 'de', CH: 'de', LI: 'de', ES: 'es', MX: 'es', AR: 'es', CO: 'es', CL: 'es', PE: 'es', VE: 'es',
    EC: 'es', UY: 'es', PY: 'es', BO: 'es', CR: 'es', PA: 'es', DO: 'es', GT: 'es', HN: 'es', SV: 'es', NI: 'es', CU: 'es',
    FR: 'fr', BE: 'fr', LU: 'fr', MC: 'fr', SN: 'fr', CI: 'fr', BR: 'pt', PT: 'pt', AO: 'pt', MZ: 'pt', IT: 'it', SM: 'it',
    NL: 'nl', PL: 'pl', RU: 'ru', BY: 'ru', KZ: 'ru', KG: 'ru', UA: 'uk', SA: 'ar', AE: 'ar', EG: 'ar', QA: 'ar', KW: 'ar',
    BH: 'ar', OM: 'ar', JO: 'ar', LB: 'ar', IQ: 'ar', MA: 'ar', DZ: 'ar', TN: 'ar', LY: 'ar', ID: 'id', CN: 'zh',
    JP: 'ja', KR: 'ko'
  };
  function country() {
    try {
      var st = (performance.getEntriesByType('navigation')[0] || {}).serverTiming || [];
      for (var i = 0; i < st.length; i++) if (st[i].name === 'cc' && /^[A-Z]{2}$/.test(st[i].description)) return st[i].description;
    } catch (e) { /* older browsers: fall through to the browser language */ }
    return '';
  }
  function browserLang() {
    var list = navigator.languages && navigator.languages.length ? navigator.languages : [navigator.language || ''];
    for (var i = 0; i < list.length; i++) {
      var code = String(list[i]).toLowerCase().split('-')[0];
      if (LANGS.indexOf(code) > -1) return code;
    }
    return '';
  }
  var fixed = root.hasAttribute('data-lang-fixed');
  var lang;
  if (fixed) {
    lang = root.getAttribute('data-lang') || 'en';
    // Any English page (the x-default) sends the visitor to the same page in their language,
    // using the alternate links in the head. Pages in other languages are never redirected,
    // so a shared /de link always opens in German.
    if (lang === 'en') {
      var q = new URLSearchParams(location.search).get('lang');
      var want = LANGS.indexOf(q) > -1 ? q : read('bp-lang');
      if (LANGS.indexOf(want) < 0) {
        var cc = country();
        want = (cc && BY_COUNTRY[cc]) || browserLang() || 'en';
      }
      if (want && want !== 'en') {
        var HL = { pt: 'pt-BR', zh: 'zh-Hans' };
        var alt = document.querySelector('link[rel="alternate"][hreflang="' + (HL[want] || want) + '"]');
        if (alt) { location.replace(alt.getAttribute('href').replace(/^https:\/\/burak\.pm/, '') + location.hash); return; }
      }
    }
  } else {
    // Pages that ship both English and Turkish (privacy, 404) pick one of the two.
    var p = new URLSearchParams(location.search).get('lang') || read('bp-lang') || browserLang();
    lang = p === 'tr' ? 'tr' : 'en';
    root.setAttribute('lang', lang);
  }
  // Choose a language before starting large downloads for the landing page.
  var fonts = [];
  if (document.currentScript && document.currentScript.hasAttribute('data-home')) {
    var art = document.createElement('link');
    art.rel = 'preload'; art.as = 'image'; art.type = 'image/avif'; art.fetchPriority = 'high';
    var size = matchMedia('(max-width:760px)').matches ? 'mobile' : 'wide';
    art.href = '/assets/art/ankara-' + (theme === 'dark' ? 'night' : 'day') + '-' + size + '.avif';
    document.head.appendChild(art);
    fonts.push('schibsted-grotesk-core', 'newsreader-core', 'bricolage-grotesque-core');
    // New Year snow, 15 December to 7 January. Set before the first paint so nothing shifts.
    var today = new Date(), day = (today.getMonth() + 1) * 100 + today.getDate();
    if (day >= 1215 || day <= 107) root.classList.add('winter');
    // A plain visit starts at the top, so the lower sections can be laid out later (studio.css, app.js).
    // A link to a section, a reload or a step back needs their exact place from the start.
    var visit = performance.getEntriesByType('navigation')[0];
    if (visit && visit.type === 'navigate') {
      root.classList.add(location.hash ? 'linked' : 'later');
      // app.js keeps the linked section in place while the page fills in, unless the visitor has already moved.
      if (location.hash) ['wheel', 'touchstart', 'pointerdown', 'keydown'].forEach(function (type) {
        addEventListener(type, function () { root.classList.remove('linked'); }, { once: true, passive: true });
      });
    }
  }
  // Keep less common extended characters available via the CSS fallback.
  if (lang === 'tr' || lang === 'pl') {
    fonts.push('bricolage-grotesque-tr-pl', 'schibsted-grotesk-tr-pl');
  }
  fonts.forEach(function (f) {
    var l = document.createElement('link');
    l.rel = 'preload'; l.as = 'font'; l.type = 'font/woff2'; l.crossOrigin = 'anonymous';
    l.href = '/assets/fonts/' + f + '.woff2';
    document.head.appendChild(l);
  });
  root.classList.add('js');
})();
