/* burak.pm admin panel. Talks only to /api/admin/*. Everything is built with textContent. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;

  function h(tag, attrs, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v == null || v === false) continue;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    kids.flat().forEach((c) => { if (c != null && c !== false) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }

  let toastTimer;
  function toast(msg) {
    const el = $('[data-toast]'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2600);
  }

  const fmt = new Intl.DateTimeFormat('tr-TR', { timeZone: 'Europe/Istanbul', dateStyle: 'medium', timeStyle: 'short' });
  const when = (ms) => (ms ? fmt.format(new Date(ms)) : 'hiç');
  const region = (cc) => { try { return new Intl.DisplayNames(['tr'], { type: 'region' }).of(cc); } catch (e) { return cc; } };

  async function get(path) {
    const r = await fetch('/api/admin/' + path, { headers: { Accept: 'application/json' }, credentials: 'same-origin' });
    if (r.status === 401) { show('login'); throw new Error('auth'); }
    return r.json();
  }
  async function post(path, body = {}) {
    const r = await fetch('/api/admin/' + path, { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify(body) });
    if (r.status === 401) { show('login'); throw new Error('auth'); }
    return r.json().catch(() => ({ ok: false }));
  }

  /* -------------------------------------------------------------- theme */
  $('[data-theme-toggle]').addEventListener('click', () => {
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    try { localStorage.setItem('bp-theme', next); } catch (e) { /* ignore */ }
  });

  /* -------------------------------------------------------------- views */
  function show(view) { $$('[data-view]').forEach((v) => { v.hidden = v.dataset.view !== view; }); if (view === 'login') initLogin(); }

  let ts = { widget: null, loading: null, sitekey: null };
  async function initLogin() {
    if (ts.loading) return;
    ts.loading = (async () => {
      const cfg = await fetch('/api/contact').then((r) => r.json()).catch(() => ({}));
      if (!cfg.turnstile) { $('[data-login-msg]').textContent = 'Spam kontrolü yapılandırılmamış.'; return; }
      ts.sitekey = cfg.turnstile;
      await new Promise((resolve, reject) => {
        window.onTs = resolve;
        const sc = document.createElement('script');
        sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTs';
        sc.async = true; sc.onerror = reject; document.head.appendChild(sc);
      });
      const box = $('[data-ts]'); box.hidden = false;
      ts.widget = window.turnstile.render(box, { sitekey: ts.sitekey, action: 'admin', language: 'tr', theme: root.dataset.theme === 'dark' ? 'dark' : 'light', appearance: 'interaction-only' });
    })();
  }
  $('[data-login]').addEventListener('click', async (e) => {
    const msg = $('[data-login-msg]');
    const token = window.turnstile && ts.widget != null ? window.turnstile.getResponse(ts.widget) : '';
    if (!token) { msg.textContent = 'Spam kontrolü bitmedi, bir saniye sonra tekrar dene.'; return; }
    const btn = e.currentTarget; btn.setAttribute('aria-busy', 'true');
    const r = await fetch('/api/admin/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }).then((x) => x.json()).catch(() => ({}));
    btn.removeAttribute('aria-busy');
    window.turnstile.reset(ts.widget);
    msg.textContent = r.ok ? 'Bağlantıyı gönderdim. Mailini kontrol et; bağlantı 15 dakika geçerli.'
      : r.error === 'rate' ? 'Son bir saatte üç bağlantı istendi. Biraz sonra tekrar dene.'
      : r.error === 'pending' ? 'Kutunda hâlâ geçerli giriş bağlantıları var. Onlardan en yenisini kullan.'
      : r.error === 'captcha' ? 'Spam kontrolü geçmedi. Tekrar dene.' : 'Mail gönderilemedi. Ayarları kontrol et.';
  });

  /* -------------------------------------------------------------- tabs */
  const loaders = {};
  function openTab(name) {
    if ($('[data-view=app]').hidden) return;
    if (!Object.hasOwn(loaders, name)) name = 'overview';
    $$('[data-tab]').forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === name)));
    $$('[data-panel]').forEach((p) => { p.hidden = p.dataset.panel !== name; });
    if (location.hash !== '#' + name) history.replaceState(null, '', '#' + name);
    loaders[name]($(`[data-panel="${name}"]`)).catch((e) => { if (e.message !== 'auth') toast('Yüklenemedi: ' + e.message); });
  }
  $$('[data-tab]').forEach((b) => b.addEventListener('click', () => openTab(b.dataset.tab)));
  addEventListener('hashchange', () => openTab(location.hash.slice(1)));

  function badges(counts) {
    $('[data-badge="messages"]').textContent = counts && counts.unread ? `(${counts.unread})` : '';
    $('[data-badge="songs"]').textContent = counts && counts.pending ? `(${counts.pending})` : '';
  }

  /* -------------------------------------------------------------- overview */
  const CHECK_NAMES = { database: 'Veritabanı', spotify: 'Spotify (dinlediğim)', spotifySearch: 'Spotify arama', email: 'Mail gönderimi', spamCheck: 'Spam kontrolü', privacyKeys: 'Gizlilik anahtarları', delivery: 'Mesaj teslimi' };
  const EVENT_LABELS = { load: 'Etkileşimli ziyaret', 'view-work': 'Ne yapıyorum görüldü', 'view-path': 'Yol görüldü', 'view-projects': 'Projeler görüldü', 'view-now': 'Şu sıralar görüldü', 'view-visits': 'Ziyaretçi haritası görüldü', 'view-contact': 'İletişim görüldü',
    'click-cta-work': 'Üstteki ana düğme', 'click-cta-contact': 'Üstteki "Bana yaz"', 'click-project-dash': 'Ekip araçları kartı', 'click-project-chip': 'Çipik kartı', 'click-project-minik': 'Minik Kalp kartı', 'click-project-tamga': 'Tamga kartı',
    'click-tune': 'Şarkı öner düğmesi', 'click-tune-send': 'Şarkı önerisi gönder', 'click-booking': 'Görüşme ayarla', 'click-linkedin': 'LinkedIn', 'click-github': 'GitHub', 'click-claude': 'Claude Explore', 'click-contact-send': 'Mesaj gönder' };
  loaders.overview = async (panel) => {
    const [d, st, sec] = await Promise.all([get('overview'), get('stats?days=30').catch(() => null), get('security').catch(() => null)]);
    if (sec) { const n = sec.day.filter((r) => BAD.has(r.kind)).reduce((a, r) => a + r.n, 0); $('[data-badge="security"]').textContent = n ? `(${n})` : ''; }
    badges(d.counts);
    const total = d.visits.reduce((a, v) => a + v.count, 0);
    panel.replaceChildren(
      st ? h('div', { class: 'acard' }, h('h2', { text: 'Son 30 gün' }), lineChart([{ label: 'Ziyaret', data: series(st.from, st.days, st.visitsDaily) }, { label: 'Etkileşimli', data: series(st.from, st.days, st.eventsDaily) }], { height: 170 })) : null,
      h('div', { class: 'admin__grid' },
        h('div', { class: 'acard' }, h('h2', { text: 'Durum' }),
          h('p', { class: d.health.ok ? 'ok' : 'bad', text: d.health.ok ? 'Her şey çalışıyor' : 'Dikkat gereken bir şey var' }),
          h('ul', { class: 'checks' }, Object.entries(d.health.checks).map(([k, v]) => h('li', {}, h('span', { text: CHECK_NAMES[k] || k }), h('span', { class: v ? 'ok' : 'bad', text: v ? 'tamam' : 'sorun' })))),
          d.health.unsent ? h('p', { class: 'bad', text: `${d.health.unsent} mesaj maile ulaşmadı, Mesajlar sekmesinde duruyor.` }) : null),
        h('div', { class: 'acard' }, h('h2', { text: 'Mesajlar' }), h('span', { class: 'big', text: d.counts.messages }), h('p', { text: `${d.counts.unread} okunmamış` }),
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Mesajlara git', onclick: () => openTab('messages') })),
        h('div', { class: 'acard' }, h('h2', { text: 'Şarkı önerileri' }), h('span', { class: 'big', text: d.counts.pending }), h('p', { text: `bekliyor, ${d.counts.approved} tanesi listede` }),
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Önerilere git', onclick: () => openTab('songs') })),
        h('div', { class: 'acard' }, h('h2', { text: 'Ziyaretler' }), h('span', { class: 'big', text: total.toLocaleString('tr-TR') }), h('p', { text: `${d.visits.length} ülkeden` }),
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Analitiğe git', onclick: () => openTab('analytics') })),
        sec ? h('div', { class: 'acard' }, h('h2', { text: 'Güvenlik (24 saat)' }), h('span', { class: 'big', text: sec.day.filter((r) => BAD.has(r.kind)).reduce((a, r) => a + r.n, 0) }), h('p', { text: 'engellenen deneme' }),
          h('button', { class: 'btn btn--ghost', type: 'button', text: 'Kayda git', onclick: () => openTab('security') })) : null,
        h('div', { class: 'acard' }, h('h2', { text: 'Spotify' }),
          h('p', { text: d.spotify.connected ? `Bağlı${d.spotify.user ? ': ' + d.spotify.user.name : ''}` : 'Bağlı değil' }),
          h('p', { text: d.spotify.panelToken ? 'Çalma listesi yetkisi var.' : 'Öneri eklemek için Ayarlar sekmesinden yeniden bağla.' })),
        h('div', { class: 'acard' }, h('h2', { text: 'Bakım' }),
          h('p', { text: `Son temizlik: ${when(d.lastMaintain)}` }),
          h('p', { text: `Arama motorlarına son bildirim: ${d.lastIndexnow ? when(d.lastIndexnow.at) + ' (' + d.lastIndexnow.urls + ' adres)' : 'hiç'}` })))
    );
  };

  /* -------------------------------------------------------------- charts */
  const SVGNS = 'http://www.w3.org/2000/svg';
  function sv(tag, attrs, ...kids) {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) if (v != null) el.setAttribute(k, v);
    kids.flat().forEach((c) => { if (c != null) el.append(c.nodeType ? c : document.createTextNode(String(c))); });
    return el;
  }
  const num = (n) => Number(n || 0).toLocaleString('tr-TR');
  const flag = (cc) => (/^[A-Z]{2}$/.test(cc || '') ? String.fromCodePoint(...[...cc].map((c) => 127397 + c.charCodeAt(0))) : '');
  const dayFmt = new Intl.DateTimeFormat('tr-TR', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  // Every day in the range, so quiet days show as zero instead of disappearing.
  function series(from, days, rows, key = 'n') {
    const m = Object.fromEntries((rows || []).map((r) => [r.day, Number(r[key] || 0)]));
    const start = Date.parse(from + 'T00:00:00Z');
    return Array.from({ length: days }, (_, i) => { const d = new Date(start + i * 86_400_000).toISOString().slice(0, 10); return { day: d, n: m[d] || 0 }; });
  }
  // Area chart with up to two lines and a hover readout.
  function lineChart(lines, { height = 220 } = {}) {
    const W = innerWidth < 640 ? 420 : 760, H = innerWidth < 640 ? Math.round(height * 0.8) : height, P = { l: 36, r: 12, t: 14, b: 26 };
    const n = lines[0].data.length, max = Math.max(1, ...lines.flatMap((l) => l.data.map((d) => d.n)));
    const nice = Math.pow(10, Math.floor(Math.log10(max))), top = Math.ceil(max / nice) * nice || 1;
    const x = (i) => P.l + (n === 1 ? 0 : (i / (n - 1)) * (W - P.l - P.r)), y = (v) => P.t + (1 - v / top) * (H - P.t - P.b);
    const svg = sv('svg', { viewBox: `0 0 ${W} ${H}`, class: 'chart', role: 'img', 'aria-label': lines.map((l) => l.label).join(', ') });
    [0, 0.5, 1].forEach((k) => { const v = Math.round(top * k); svg.append(sv('line', { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: 'chart__grid' }), sv('text', { x: P.l - 6, y: y(v) + 4, class: 'chart__axis', 'text-anchor': 'end' }, num(v))); });
    const ticks = Math.min(6, n);
    for (let k = 0; k < ticks; k++) { const i = Math.round((k / Math.max(1, ticks - 1)) * (n - 1)); svg.append(sv('text', { x: x(i), y: H - 6, class: 'chart__axis', 'text-anchor': k === 0 ? 'start' : k === ticks - 1 ? 'end' : 'middle' }, dayFmt.format(new Date(lines[0].data[i].day + 'T00:00:00Z')))); }
    lines.forEach((l, li) => {
      const pts = l.data.map((d, i) => [x(i), y(d.n)]);
      const path = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
      if (li === 0) svg.append(sv('path', { d: `${path}L${x(n - 1)} ${y(0)}L${x(0)} ${y(0)}Z`, class: 'chart__area' }));
      svg.append(sv('path', { d: path, class: 'chart__line chart__line--' + li }));
    });
    const guide = sv('line', { y1: P.t, y2: H - P.b, class: 'chart__guide', visibility: 'hidden' });
    svg.append(guide);
    const wrap = h('div', { class: 'chart-wrap' }, svg), tip = h('div', { class: 'chart__tip', hidden: true });
    wrap.append(tip);
    svg.addEventListener('pointermove', (e) => {
      const r = svg.getBoundingClientRect(), px = ((e.clientX - r.left) / r.width) * W;
      const i = Math.max(0, Math.min(n - 1, Math.round(((px - P.l) / (W - P.l - P.r)) * (n - 1))));
      guide.setAttribute('x1', x(i)); guide.setAttribute('x2', x(i)); guide.setAttribute('visibility', 'visible');
      tip.replaceChildren(h('b', { text: dayFmt.format(new Date(lines[0].data[i].day + 'T00:00:00Z')) }), ...lines.map((l, li) => h('span', { class: 'chart__key chart__key--' + li, text: `${l.label}: ${num(l.data[i].n)}` })));
      tip.hidden = false; tip.style.left = Math.min(r.width - 170, Math.max(0, (x(i) / W) * r.width + 10)) + 'px';
    });
    svg.addEventListener('pointerleave', () => { tip.hidden = true; guide.setAttribute('visibility', 'hidden'); });
    return h('div', {}, wrap, h('div', { class: 'chart__legend' }, lines.map((l, li) => h('span', { class: 'chart__key chart__key--' + li, text: l.label }))));
  }
  // Horizontal bars, biggest first.
  function bars(rows, label, { pctOf } = {}) {
    const max = Math.max(1, ...rows.map((r) => r.n));
    if (!rows.length) return h('p', { class: 'admin__note', text: 'Bu aralıkta veri yok.' });
    return h('ul', { class: 'bars' }, rows.map((r) => h('li', {},
      h('span', { class: 'bars__label', text: label(r) }),
      h('span', { class: 'bars__track' }, h('i', { style: `width:${Math.max(2, (r.n / max) * 100)}%` })),
      h('span', { class: 'bars__n', text: num(r.n) + (pctOf ? ` · %${Math.round((r.n / Math.max(1, pctOf)) * 100)}` : '') }))));
  }
  function kpi(title, value, sub, tone) {
    return h('div', { class: 'acard kpi-card' }, h('h2', { text: title }), h('span', { class: 'big', text: value }), sub ? h('p', { class: tone || '', text: sub }) : null);
  }
  function download(name, rows) {
    const csv = rows.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = h('a', { href: URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv' })), download: name });
    document.body.append(a); a.click(); a.remove();
  }

  /* -------------------------------------------------------------- analytics */
  let period = 30;
  const LANG_NAMES = { en: 'İngilizce', tr: 'Türkçe', de: 'Almanca', es: 'İspanyolca', fr: 'Fransızca', it: 'İtalyanca', nl: 'Felemenkçe', pl: 'Lehçe', pt: 'Portekizce', ru: 'Rusça', uk: 'Ukraynaca', ar: 'Arapça', hi: 'Hintçe', id: 'Endonezce', ja: 'Japonca', ko: 'Korece', zh: 'Çince' };
  loaders.analytics = async (panel) => {
    const d = await get('stats?days=' + period);
    const visits = series(d.from, d.days, d.visitsDaily), loads = series(d.from, d.days, d.eventsDaily);
    const total = visits.reduce((a, v) => a + v.n, 0), inter = loads.reduce((a, v) => a + v.n, 0);
    const change = d.prevVisits ? Math.round(((total - d.prevVisits) / d.prevVisits) * 100) : null;
    const msgs = (d.msgDaily || []).reduce((a, r) => a + Number(r.n || 0), 0), spamN = (d.msgDaily || []).reduce((a, r) => a + Number(r.spam || 0), 0);
    const songsN = (d.songDaily || []).reduce((a, r) => a + Number(r.n || 0), 0);
    const blocked = (d.security || []).filter((r) => !/^log/.test(r.kind)).reduce((a, r) => a + r.n, 0);
    const ev = Object.fromEntries((d.eventNames || []).map((r) => [r.name, r.n]));
    const views = ['work', 'path', 'projects', 'now', 'contact'].map((k) => ({ name: 'view-' + k, n: ev['view-' + k] || 0 }));
    const clicks = (d.eventNames || []).filter((r) => r.name.startsWith('click-'));
    const sendRate = ev['view-contact'] ? Math.round(((ev['click-contact-send'] || 0) / ev['view-contact']) * 100) : 0;
    const chips = h('div', { class: 'admin__tabs' }, [7, 30, 90, 365].map((n) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(n === period), text: n === 365 ? '1 yıl' : `${n} gün`, onclick: () => { period = n; loaders.analytics(panel); } })),
      h('button', { class: 'chip', type: 'button', text: 'CSV indir', onclick: () => download(`burak-pm-analitik-${d.from}.csv`, [['gün', 'ziyaret', 'etkileşimli ziyaret'], ...visits.map((v, i) => [v.day, v.n, loads[i].n]), [], ['ülke', 'ziyaret'], ...d.countries.map((c) => [c.country, c.n])]) }));
    panel.replaceChildren(chips,
      h('div', { class: 'admin__grid' },
        kpi('Ziyaret', num(total), change === null ? 'önceki dönemle kıyas yok' : `önceki ${d.days} güne göre ${change >= 0 ? '+' : ''}%${change}`, change === null ? '' : change >= 0 ? 'ok' : 'bad'),
        kpi('Etkileşimli ziyaret', num(inter), total ? `ziyaretlerin %${Math.min(100, Math.round((inter / total) * 100))} kadarı sayfayla etkileşti` : ''),
        kpi('Ülke', num(d.countries.length), d.countries[0] ? `en çok ${flag(d.countries[0].country)} ${region(d.countries[0].country)}` : ''),
        kpi('Mesaj', num(msgs), spamN ? `${num(spamN)} tanesi spam klasöründe` : 'spam yok'),
        kpi('Şarkı önerisi', num(songsN), ''),
        kpi('Engellenen deneme', num(blocked), 'spam, bot ve hatalı istekler', blocked ? '' : 'ok')),
      h('div', { class: 'acard' }, h('h2', { text: 'Günlük ziyaret' }), lineChart([{ label: 'Ziyaret', data: visits }, { label: 'Etkileşimli', data: loads }])),
      h('div', { class: 'admin__cols' },
        h('div', { class: 'acard' }, h('h2', { text: 'Ülkeler' }), bars(d.countries.slice(0, 12), (r) => `${flag(r.country)} ${region(r.country)}`, { pctOf: total })),
        h('div', { class: 'acard' }, h('h2', { text: 'Site dili' }), bars((d.langs || []).map((r) => ({ ...r, n: r.n })), (r) => LANG_NAMES[r.lang] || r.lang, { pctOf: inter }))),
      h('div', { class: 'admin__cols' },
        h('div', { class: 'acard' }, h('h2', { text: 'Görülen bölümler' }), h('p', { text: 'Etkileşimli ziyaretlerin ne kadarı bölüme kadar indi.' }), bars(views, (r) => EVENT_LABELS[r.name] || r.name, { pctOf: inter })),
        h('div', { class: 'acard' }, h('h2', { text: 'Basılan düğmeler' }), h('p', { text: `İletişim bölümünü görenlerin %${sendRate} kadarı mesaj gönderdi.` }), bars(clicks, (r) => EVENT_LABELS[r.name] || r.name))));
  };

  /* -------------------------------------------------------------- security */
  const KIND = {
    honeypot: 'Gizli tuzak alanı dolduruldu', too_fast: 'Form insan hızının üstünde gönderildi', captcha: 'Spam kontrolü geçilemedi', rate: 'Hız sınırına takıldı',
    origin: 'Başka siteden gelen istek', spam: 'Spam içerik ayıklandı', login_request: 'Giriş bağlantısı istendi', login_ok: 'Panele giriş yapıldı',
    login_bad_link: 'Geçersiz ya da kullanılmış giriş bağlantısı', login_denied: 'Giriş isteği reddedildi', logout: 'Çıkış yapıldı'
  };
  const KIND_SHORT = { honeypot: 'Bot tuzağı', too_fast: 'Çok hızlı form', captcha: 'Spam kontrolü', rate: 'Hız sınırı', origin: 'Yabancı site', spam: 'Spam içerik', login_request: 'Giriş isteği', login_ok: 'Giriş', login_bad_link: 'Geçersiz bağlantı', login_denied: 'Reddedilen giriş', logout: 'Çıkış' };
  const ROUTE = { contact: 'İletişim formu', songs: 'Şarkı önerisi', admin: 'Yönetim paneli' };
  const BAD = new Set(['honeypot', 'too_fast', 'captcha', 'rate', 'origin', 'spam', 'login_bad_link', 'login_denied']);
  let secKind = '';
  loaders.security = async (panel) => {
    const d = await get('security' + (secKind ? '?kind=' + secKind : ''));
    const dayBad = d.day.filter((r) => BAD.has(r.kind)).reduce((a, r) => a + r.n, 0);
    $('[data-badge="security"]').textContent = dayBad ? `(${dayBad})` : '';
    const CHECK = { turnstile: 'Turnstile spam kontrolü', sessionKey: 'Oturum imza anahtarı', ipKey: 'IP karma anahtarı', settingsKey: 'Ayar şifreleme anahtarı', mail: 'Mail gönderimi' };
    const filters = h('div', { class: 'admin__tabs' }, h('button', { class: 'chip', type: 'button', 'aria-pressed': String(!secKind), text: 'Hepsi', onclick: () => { secKind = ''; loaders.security(panel); } }),
      Object.entries(KIND).map(([k, v]) => h('button', { class: 'chip', type: 'button', 'aria-pressed': String(secKind === k), text: KIND_SHORT[k] || k, title: v, onclick: () => { secKind = k; loaders.security(panel); } })));
    panel.replaceChildren(
      h('div', { class: 'admin__grid' },
        h('div', { class: 'acard' }, h('h2', { text: 'Son 24 saat' }), h('span', { class: 'big', text: num(dayBad) }), h('p', { text: 'engellenen ya da ayıklanan deneme' }),
          d.day.length ? h('ul', { class: 'checks' }, d.day.map((r) => h('li', {}, h('span', { text: KIND[r.kind] || r.kind }), h('span', { class: BAD.has(r.kind) ? 'bad' : '', text: num(r.n) })))) : null),
        h('div', { class: 'acard' }, h('h2', { text: 'Korumalar' }),
          h('ul', { class: 'checks' },
            Object.entries(d.checks).map(([k, v]) => h('li', {}, h('span', { text: CHECK[k] || k }), h('span', { class: v ? 'ok' : 'bad', text: v ? 'açık' : 'eksik' }))),
            h('li', {}, h('span', { text: 'Bot tuzağı ve süre kontrolü' }), h('span', { class: 'ok', text: 'açık' })),
            h('li', {}, h('span', { text: 'İçerik spam filtresi' }), h('span', { class: 'ok', text: 'açık' })),
            h('li', {}, h('span', { text: 'Bekleyen giriş bağlantısı' }), h('span', { text: num(d.liveLinks) })))),
        h('div', { class: 'acard' }, h('h2', { text: 'Son girişler' }),
          d.logins.length ? h('ul', { class: 'checks' }, d.logins.map((l) => h('li', {}, h('span', { text: `${flag(l.country)} ${l.detail || ''}` }), h('span', { text: when(l.at) })))) : h('p', { text: 'Kayıtlı giriş yok.' }),
          h('p', { text: 'Tanımadığın bir giriş görürsen Ayarlar’dan çıkış yap; bütün oturumlar kapanır.' }))),
      h('div', { class: 'acard' }, h('h2', { text: 'Güvenlik kaydı' }), h('p', { text: 'Son 90 gün. Yalnızca ülke tutulur, IP adresi tutulmaz.' }), filters,
        d.items.length ? h('table', { class: 'vtable vtable--log' },
          h('thead', {}, h('tr', {}, h('th', { text: 'Zaman' }), h('th', { text: 'Olay' }), h('th', { text: 'Nerede' }), h('th', { text: 'Ülke' }), h('th', { text: 'Ayrıntı' }))),
          h('tbody', {}, d.items.map((r) => h('tr', { class: BAD.has(r.kind) ? 'is-bad' : '' }, h('td', { text: when(r.at) }), h('td', { text: KIND[r.kind] || r.kind }), h('td', { text: ROUTE[r.route] || r.route || '' }), h('td', { text: r.country ? `${flag(r.country)} ${r.country}` : '' }), h('td', { text: r.detail || '' })))))
          : h('p', { text: 'Kayıt yok.' })));
  };

  /* -------------------------------------------------------------- messages */
  const REASON = { collab: 'Birlikte çalışmak', role: 'Pozisyon ya da fırsat', automation: 'Otomasyon fikri', hello: 'Merhaba', call: 'Görüşme' };
  let box = 'inbox';
  loaders.messages = async (panel) => {
    const d = await get('messages' + (box === 'spam' ? '?box=spam' : ''));
    if (box === 'inbox') { const unread = d.items.filter((m) => !m.read_at).length; $('[data-badge="messages"]').textContent = unread ? `(${unread})` : ''; }
    const tabs = h('div', { class: 'admin__tabs' },
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(box === 'inbox'), text: 'Gelen kutusu', onclick: () => { box = 'inbox'; loaders.messages(panel); } }),
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(box === 'spam'), text: `Spam (${d.spamCount || 0})`, onclick: () => { box = 'spam'; loaders.messages(panel); } }));
    const act = (label, path, m, cls = 'btn btn--ghost', done = 'Tamam') => h('button', { class: cls, type: 'button', text: label, onclick: async () => { const r = await post(path, { id: m.id }); toast(r.ok ? done : 'Olmadı'); loaders.messages(panel); } });
    if (!d.items.length) { panel.replaceChildren(tabs, h('p', { text: box === 'spam' ? 'Spam klasörü boş. Şüpheli mesajlar 30 gün burada durur, sonra silinir.' : 'Henüz mesaj yok.' })); return; }
    panel.replaceChildren(tabs, box === 'spam' ? h('p', { class: 'admin__note', text: 'Bu mesajlar sana mail olarak gelmedi. 30 gün sonra kendiliğinden silinir.' }) : null, h('ul', { class: 'alist' }, d.items.map((m) => h('li', { class: 'aitem' + (m.read_at || m.spam ? '' : ' is-unread') + (m.spam ? ' is-spam' : '') },
      h('div', { class: 'aitem__meta' },
        h('b', { text: m.name }), h('span', { text: m.email }), h('span', { text: REASON[m.reason] || m.reason || '' }),
        m.country ? h('span', { text: flag(m.country) + ' ' + region(m.country) }) : null, h('span', { text: when(m.created_at) }),
        m.spam ? h('span', { class: 'bad', text: 'Spam nedeni: ' + m.spam }) : m.notified ? null : h('span', { class: 'bad', text: 'maile gitmedi' })),
      h('p', { class: 'aitem__body', text: m.body }),
      h('div', { class: 'aitem__actions' },
        m.spam ? null : h('a', { class: 'btn btn--solid', href: `mailto:${encodeURIComponent(m.email).replace(/%40/g, '@')}?subject=${encodeURIComponent('Re: burak.pm')}`, text: 'Yanıtla' }),
        m.spam ? act('Spam değil', 'messages/notspam', m, 'btn btn--solid', 'Gelen kutusuna taşındı') : null,
        !m.spam && !m.read_at ? act('Okundu', 'messages/read', m) : null,
        m.spam ? null : act('Spam olarak işaretle', 'messages/spam', m, 'btn btn--ghost', 'Spam klasörüne taşındı'),
        h('button', { class: 'btn btn--ghost btn--danger', type: 'button', text: 'Sil', onclick: async () => {
          if (!confirm(`${m.name} adlı kişinin mesajı kalıcı olarak silinsin mi?`)) return;
          const r = await post('messages/delete', { id: m.id }); toast(r.ok ? 'Silindi' : 'Silinemedi'); loaders.messages(panel);
        } }))))));
  };

  /* -------------------------------------------------------------- songs */
  let songStatus = 'pending';
  const STATUS = { pending: 'Bekleyen', approved: 'Listeye eklenen', rejected: 'Reddedilen' };
  loaders.songs = async (panel) => {
    const d = await get('songs?status=' + songStatus);
    const filter = h('div', { class: 'admin__tabs' }, Object.entries(STATUS).map(([k, v]) =>
      h('button', { class: 'chip', type: 'button', 'aria-pressed': String(k === songStatus), text: v, onclick: () => { songStatus = k; loaders.songs(panel); } })));
    const art = (s) => { const span = h('span', { class: 'song__art' }); if (s.art && /^https:\/\/i\.scdn\.co\//.test(s.art)) span.append(h('img', { src: s.art, alt: '', width: 48, height: 48 })); return span; };
    const act = (label, path, s, cls = 'btn btn--ghost') => h('button', { class: cls, type: 'button', text: label, onclick: async (e) => {
      const btn = e.currentTarget; btn.setAttribute('aria-busy', 'true');
      const r = await post(path, { id: s.id }); btn.removeAttribute('aria-busy');
      if (r.ok) toast('Tamam'); else toast(r.error === 'spotify_not_connected' || r.error === 'spotify_scope' ? 'Önce Ayarlar sekmesinden Spotify’ı bağla.' : 'Olmadı: ' + (r.error || 'hata'));
      loaders.songs(panel);
    } });
    panel.replaceChildren(filter, d.items.length ? h('ul', { class: 'alist' }, d.items.map((s) => h('li', { class: 'aitem' },
      h('a', { class: 'song', href: s.url, target: '_blank', rel: 'noopener' }, art(s), h('span', { class: 'song__text' }, h('b', { text: s.title }), h('small', { text: s.artist + (s.album ? ' · ' + s.album : '') }))),
      h('div', { class: 'aitem__meta' }, h('span', { text: when(s.created_at) }), s.name ? h('span', { text: 'Öneren: ' + s.name }) : null, s.country ? h('span', { text: region(s.country) }) : null),
      s.note ? h('p', { class: 'aitem__body', text: s.note }) : null,
      h('div', { class: 'aitem__actions' },
        s.status !== 'approved' ? act('Çalma listesine ekle', 'songs/approve', s, 'btn btn--solid') : null,
        s.status === 'pending' ? act('Reddet', 'songs/reject', s) : null,
        act('Sil', 'songs/delete', s, 'btn btn--ghost btn--danger'))))) : h('p', { text: 'Bu listede şarkı yok.' }));
  };

  /* -------------------------------------------------------------- visits */
  let updateAtlas;
  loaders.visits = async (panel) => {
    const d = await get('visits');
    if (panel.hidden || $('[data-view=app]').hidden) return;
    const total = d.visits.reduce((a, v) => a + v.count, 0);
    $('[data-visit-table]', panel).replaceChildren(h('div', { class: 'acard' },
      h('h2', { text: 'Ülkelere göre son ziyaretler' }),
      h('table', { class: 'vtable' }, h('thead', {}, h('tr', {}, h('th', { text: 'Ülke' }), h('th', { text: 'Son ziyaret' }), h('th', { text: 'Ziyaret' }))),
        h('tbody', {}, d.visits.map((v) => h('tr', {}, h('td', { text: flag(v.country) + ' ' + region(v.country) }), h('td', { text: when(v.last_seen) }), h('td', { text: v.count.toLocaleString('tr-TR') })))))));
    updateAtlas ||= createVisitorAtlas(panel);
    await updateAtlas(d.visits, total);
  };
  // Refresh only while the signed-in visitor tab is on screen.
  setInterval(() => {
    const panel = $('[data-panel="visits"]');
    if (!document.hidden && !panel.hidden && !$('[data-view=app]').hidden) {
      loaders.visits(panel).catch(() => { /* retain the last successful view */ });
    }
  }, 60000);

  /* -------------------------------------------------------------- settings */
  loaders.settings = async (panel) => {
    const d = await get('overview');
    const run = (label, path, done, cls = 'btn btn--ghost', ask) => h('button', { class: cls, type: 'button', text: label, onclick: async (e) => {
      if (ask && !confirm(ask)) return;
      const btn = e.currentTarget; btn.setAttribute('aria-busy', 'true');
      const r = await post(path); btn.removeAttribute('aria-busy');
      toast(r.ok ? done(r) : 'Olmadı: ' + (r.error || r.status || 'hata'));
      if (path.startsWith('logout')) { show('login'); return; }
      loaders.settings(panel);
    } });
    panel.replaceChildren(h('div', { class: 'admin__grid' },
      h('div', { class: 'acard' }, h('h2', { text: 'Spotify' }),
        h('p', { text: d.spotify.connected ? `Bağlı${d.spotify.user ? ': ' + d.spotify.user.name : ' (eski anahtarla)'}` : 'Bağlı değil' }),
        h('p', { text: 'Şarkı önerilerini çalma listesine eklemek için hesabını bu panelden bağla. Spotify geliştirici panelinde yönlendirme adresi olarak https://burak.pm/api/admin/spotify/callback kayıtlı olmalı.' }),
        h('div', { class: 'aitem__actions' },
          h('a', { class: 'btn btn--solid', href: '/api/admin/spotify/connect', text: d.spotify.panelToken ? 'Yeniden bağla' : 'Spotify’ı bağla' }),
          d.spotify.panelToken ? run('Bağlantıyı kaldır', 'spotify/disconnect', () => 'Kaldırıldı', 'btn btn--ghost btn--danger', 'Spotify bağlantısı kaldırılsın mı?') : null)),
      h('div', { class: 'acard' }, h('h2', { text: 'Çalma listesi' }),
        d.spotify.playlist ? h('a', { class: 'link', href: d.spotify.playlist, target: '_blank', rel: 'noopener', text: 'Listeyi Spotify’da aç' }) : h('p', { text: 'İlk öneriyi onayladığında otomatik oluşturulur.' }),
        d.spotify.playlist ? run('Yeni liste başlat', 'playlist/reset', () => 'Bir sonraki onayda yeni liste açılacak', 'btn btn--ghost', 'Bir sonraki onayda yeni bir çalma listesi oluşturulsun mu?') : null),
      h('div', { class: 'acard' }, h('h2', { text: 'Arama motorları' }),
        h('p', { text: 'Site haritasındaki bütün sayfaları Bing, Yandex, Seznam, Naver ve Yep’e IndexNow ile bildirir. İçerik değiştiğinde kullan.' }),
        run('Şimdi bildir', 'indexnow', (r) => `${r.urls} adres bildirildi`, 'btn btn--solid')),
      h('div', { class: 'acard' }, h('h2', { text: 'Bakım' }),
        h('p', { text: '12 aydan eski mesajları, 24 saati geçen hız sınırı kodlarını ve eski giriş bağlantılarını temizler. Normalde kendiliğinden çalışır.' }),
        run('Şimdi temizle', 'maintenance', () => 'Temizlendi')),
      h('div', { class: 'acard' }, h('h2', { text: 'Oturum' }),
        h('p', { text: 'Oturum 7 gün açık kalır. Çıkış yapınca bütün cihazlardaki oturumlar kapanır.' }),
        h('div', { class: 'aitem__actions' },
          run('Çıkış yap', 'logout', () => 'Çıkış yapıldı')))));
  };

  /* -------------------------------------------------------------- start */
  fetch('/api/admin/me', { credentials: 'same-origin' }).then((r) => {
    if (!r.ok) { show('login'); return; }
    show('app'); openTab(location.hash.slice(1) || 'overview');
  }).catch(() => show('login'));
})();
