/* burak.pm app script. No dependencies. */
(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } }
  };
  const EMAIL = 'hello@burak.pm';

  /* The build writes this page's copy and project data (in its language) into #bp-data. */
  const DATA = JSON.parse(document.getElementById('bp-data').textContent);
  const T = DATA.T, P = DATA.P;
  const project = (i) => P[i];
  const projectUrl = (p) => p.url;

  /* ------------------------------------------------------------- language */
  // Every language has its own pages, so the language never changes in place.
  const lang = DATA.lang, hl = DATA.hl;
  const t = (k) => T[k];

  function applyLang() {
    $('[data-palette-input]').placeholder = t('palette.ph');
    renderProjects();
    renderStep(activeStep, false);
    syncPauseLabel();
  }


  // The command menu's language entry opens the language menu in the top bar.
  function openLangs() {
    const d = $('[data-langs]'); if (!d) return;
    d.open = true; const cur = d.querySelector('[aria-current]') || d.querySelector('a'); if (cur) cur.focus();
  }

  /* ---------------------------------------------------------------- theme */
  // Only a click on the theme button is remembered; a system change is applied, never saved.
  function setTheme(next, save) {
    root.setAttribute('data-theme', next);
    if (save) store.set('bp-theme', next);
    if (queue) queue.readColors();
  }
  // A view transition that gets skipped (a second click mid way) rejects its promises: ignore that.
  function transition(fn) {
    if (!document.startViewTransition || reduced.matches) { fn(); return; }
    try {
      const vt = document.startViewTransition(fn);
      ['ready', 'finished', 'updateCallbackDone'].forEach((k) => { if (vt[k] && vt[k].catch) vt[k].catch(() => {}); });
      return vt;
    } catch (e) { fn(); }
  }
  let switching = false;
  const toggleTheme = async () => {
    if (switching) return;
    const next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    if (reduced.matches || !document.startViewTransition) { setTheme(next, true); return; }
    switching = true;
    try {
      const sun = $('.orb').getBoundingClientRect();
      const center = sun.bottom > 0 && sun.width ? sun : $('.tool[data-action="theme"]').getBoundingClientRect();
      const x = center.left + center.width / 2, y = center.top + center.height / 2;
      const radius = Math.hypot(Math.max(x, innerWidth - x), Math.max(y, innerHeight - y));
      const img = new Image();
      img.src = '/assets/art/ankara-' + (next === 'dark' ? 'night' : 'day') + '.webp';
      await Promise.race([img.decode().catch(() => {}), new Promise(resolve => setTimeout(resolve, 550))]);
      root.style.setProperty('--origin', x+'px '+y+'px');
      root.style.setProperty('--radius', Math.ceil(radius)+'px');
      root.classList.add('eclipse');
      const vt = transition(() => setTheme(next, true));
      if (vt) await vt.finished.catch(() => {});
    } finally {
      root.classList.remove('eclipse');
      switching = false;
    }
  };

  /* ---------------------------------------------------------------- toast */
  let toastTimer;
  function toast(msg) {
    const el = $('[data-toast]');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2200);
  }

  async function copyEmail() {
    try { await navigator.clipboard.writeText(EMAIL); }
    catch (e) {
      const ta = document.createElement('textarea'); ta.value = EMAIL; document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (er) { /* ignore */ }
      ta.remove();
    }
    toast(t('toast.copied'));
  }

  function downloadVcard() {
    const v = ['BEGIN:VCARD', 'VERSION:3.0', 'N:Çevik;Burak;;;', 'FN:Burak Çevik', 'ORG:ModSquad', 'TITLE:Assistant Project Manager',
      'EMAIL;TYPE=INTERNET:' + EMAIL, 'URL:https://burak.pm' + DATA.home.replace(/^\/$/, ''), 'ADR;TYPE=WORK:;;;Ankara;;;Türkiye', 'END:VCARD'].join('\r\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([v], { type: 'text/vcard;charset=utf-8' }));
    a.download = 'burak-cevik.vcf'; document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    toast(t('toast.vcard'));
  }

  /* ---------------------------------------------------------------- clock */
  const clockFmt = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Istanbul', hour: '2-digit', minute: '2-digit', hour12: false });
  function tick() {
    const s = clockFmt.format(new Date());
    $('[data-clock]').textContent = s;
    const h = parseInt(s, 10);
    $('.clock').classList.toggle('is-night', h < 7 || h >= 19);
  }

  /* ---------------------------------------------------------- live queue */
  // l: language, i: topic lane, c: channel, p: priority, s: original, en/tr: translations
  const MESSAGES = [
    { l: 'tr', i: 0, c: 'chat', p: 1, s: 'Hesabım kilitlendi', en: 'My account is locked', tr: '' },
    { l: 'tr', i: 0, c: 'mail', p: 2, s: 'Şifremi sıfırlayamıyorum', en: "I can't reset my password", tr: '' },
    { l: 'tr', i: 1, c: 'chat', p: 1, s: 'Faturamda iki kez ücret var', en: 'I was charged twice on my bill', tr: '' },
    { l: 'tr', i: 1, c: 'social', p: 2, s: 'Aboneliğimi iptal etmek istiyorum', en: 'I want to cancel my subscription', tr: '' },
    { l: 'tr', i: 2, c: 'chat', p: 2, s: 'Uygulama sürekli kapanıyor', en: 'The app keeps crashing', tr: '' },
    { l: 'tr', i: 2, c: 'mail', p: 3, s: 'İndirmeler tamamlanmıyor', en: "Downloads won't finish", tr: '' },
    { l: 'tr', i: 3, c: 'chat', p: 3, s: 'Planımı nasıl değiştirebilirim?', en: 'How can I change my plan?', tr: '' },
    { l: 'tr', i: 3, c: 'social', p: 3, s: 'Çok teşekkürler, çözüldü!', en: "Thanks a lot, it's solved!", tr: '' },
    { l: 'en', i: 0, c: 'chat', p: 1, s: "I can't log in", en: '', tr: 'Giriş yapamıyorum' },
    { l: 'en', i: 0, c: 'mail', p: 1, s: 'Someone else is using my account', en: '', tr: 'Hesabımı başka biri kullanıyor' },
    { l: 'en', i: 1, c: 'chat', p: 2, s: 'Was I charged twice?', en: '', tr: 'İki kez mi ücret alındı?' },
    { l: 'en', i: 1, c: 'mail', p: 2, s: 'My card keeps getting declined', en: '', tr: 'Kartım sürekli reddediliyor' },
    { l: 'en', i: 2, c: 'chat', p: 2, s: 'The app is really slow today', en: '', tr: 'Uygulama bugün çok yavaş' },
    { l: 'en', i: 3, c: 'social', p: 3, s: 'Can I share my plan with family?', en: '', tr: 'Planımı ailemle paylaşabilir miyim?' },
    { l: 'en', i: 3, c: 'chat', p: 3, s: 'Thanks, that worked!', en: '', tr: 'Teşekkürler, işe yaradı!' },
    { l: 'id', i: 0, c: 'chat', p: 1, s: 'Akun saya terkunci', en: 'My account is locked', tr: 'Hesabım kilitlendi' },
    { l: 'id', i: 1, c: 'mail', p: 2, s: 'Pembayaran saya gagal', en: 'My payment failed', tr: 'Ödemem başarısız oldu' },
    { l: 'id', i: 2, c: 'social', p: 2, s: 'Data saya hilang semua', en: 'All my data is gone', tr: 'Bütün verilerim kayboldu' },
    { l: 'es', i: 1, c: 'chat', p: 1, s: '¿Por qué me cobraron dos veces?', en: 'Why was I charged twice?', tr: 'Neden iki kez ücret alındı?' },
    { l: 'es', i: 0, c: 'mail', p: 2, s: 'No puedo iniciar sesión', en: "I can't sign in", tr: 'Oturum açamıyorum' },
    { l: 'de', i: 2, c: 'chat', p: 2, s: 'Die App stürzt ständig ab', en: 'The app keeps crashing', tr: 'Uygulama sürekli çöküyor' },
    { l: 'de', i: 1, c: 'mail', p: 3, s: 'Ich möchte mein Abo kündigen', en: 'I want to cancel my subscription', tr: 'Aboneliğimi iptal etmek istiyorum' },
    { l: 'fr', i: 0, c: 'chat', p: 2, s: "Je n'arrive pas à me connecter", en: "I can't log in", tr: 'Giriş yapamıyorum' },
    { l: 'fr', i: 3, c: 'social', p: 3, s: 'Merci beaucoup !', en: 'Thank you very much!', tr: 'Çok teşekkürler!' },
    { l: 'pt', i: 1, c: 'chat', p: 2, s: 'Meu pagamento não foi aprovado', en: "My payment wasn't approved", tr: 'Ödemem onaylanmadı' },
    { l: 'pt', i: 3, c: 'mail', p: 3, s: 'Como mudo meu plano?', en: 'How do I change my plan?', tr: 'Planımı nasıl değiştiririm?' },
    { l: 'it', i: 2, c: 'chat', p: 3, s: 'Non riesco a scaricare i file', en: "I can't download my files", tr: 'Dosyalarımı indiremiyorum' },
    { l: 'nl', i: 0, c: 'mail', p: 2, s: 'Mijn wachtwoord werkt niet', en: "My password doesn't work", tr: 'Şifrem çalışmıyor' },
    { l: 'pl', i: 1, c: 'chat', p: 1, s: 'Zostałem obciążony dwa razy', en: 'I was charged twice', tr: 'İki kez ücretlendirildim' },
    { l: 'ru', i: 2, c: 'chat', p: 2, s: 'Приложение не открывается', en: "The app won't open", tr: 'Uygulama açılmıyor' },
    { l: 'ar', i: 0, c: 'chat', p: 1, s: 'لا أستطيع تسجيل الدخول', en: "I can't log in", tr: 'Giriş yapamıyorum' },
    { l: 'ja', i: 3, c: 'mail', p: 3, s: 'プランを変更したいです', en: "I'd like to change my plan", tr: 'Planımı değiştirmek istiyorum' },
    { l: 'ko', i: 1, c: 'chat', p: 1, s: '결제가 두 번 됐어요', en: 'I was charged twice', tr: 'İki kez ödeme alındı' },
    { l: 'sv', i: 3, c: 'social', p: 3, s: 'Tack för hjälpen!', en: 'Thanks for the help!', tr: 'Yardımın için teşekkürler!' },
    { l: 'hi', i: 0, c: 'chat', p: 2, s: 'मैं लॉग इन नहीं कर पा रहा हूँ', en: "I can't log in", tr: 'Giriş yapamıyorum' },
    { l: 'vi', i: 1, c: 'mail', p: 2, s: 'Tôi bị trừ tiền hai lần', en: 'I was charged twice', tr: 'İki kez ücret alındı' },
    { l: 'th', i: 3, c: 'social', p: 3, s: 'ขอบคุณมากครับ', en: 'Thank you very much', tr: 'Çok teşekkürler' },
    { l: 'uk', i: 2, c: 'chat', p: 2, s: 'Застосунок не запускається', en: "The app won't start", tr: 'Uygulama başlamıyor' },
    { l: 'el', i: 1, c: 'chat', p: 1, s: 'Η πληρωμή μου απέτυχε', en: 'My payment failed', tr: 'Ödemem başarısız oldu' },
    { l: 'he', i: 0, c: 'mail', p: 2, s: 'שכחתי את הסיסמה שלי', en: 'I forgot my password', tr: 'Şifremi unuttum' },
    { l: 'cs', i: 3, c: 'chat', p: 3, s: 'Jak změním tarif?', en: 'How do I change my plan?', tr: 'Planımı nasıl değiştiririm?' },
    { l: 'ro', i: 2, c: 'social', p: 2, s: 'Aplicația se blochează mereu', en: 'The app keeps freezing', tr: 'Uygulama sürekli donuyor' },
    { l: 'hu', i: 1, c: 'mail', p: 3, s: 'Szeretném lemondani az előfizetést', en: 'I want to cancel my subscription', tr: 'Aboneliğimi iptal etmek istiyorum' },
    { l: 'fi', i: 0, c: 'chat', p: 2, s: 'En pääse kirjautumaan', en: "I can't log in", tr: 'Giriş yapamıyorum' },
    { l: 'da', i: 3, c: 'social', p: 3, s: 'Tusind tak for hjælpen!', en: 'Thanks so much for the help!', tr: 'Yardımın için çok teşekkürler!' },
    { l: 'ms', i: 2, c: 'chat', p: 2, s: 'Aplikasi tidak boleh dibuka', en: "The app won't open", tr: 'Uygulama açılmıyor' },
    { l: 'zh', i: 2, c: 'chat', p: 2, s: '应用总是卡顿', en: 'The app keeps freezing', tr: 'Uygulama sürekli donuyor' }
  ];
  // Turkish and English carry most of the volume, the rest share what's left
  const LANG_WEIGHT = { tr: 30, en: 30 };
  const BY_LANG = MESSAGES.reduce((m, x) => ((m[x.l] = m[x.l] || []).push(x), m), {});
  const LANGS = Object.keys(BY_LANG);
  const pickMessage = () => {
    const w = LANGS.map((l) => LANG_WEIGHT[l] || 40 / (LANGS.length - 2));
    let r = Math.random() * w.reduce((a, b) => a + b, 0), k = 0;
    while ((r -= w[k]) > 0) k++;
    const pool = BY_LANG[LANGS[Math.min(k, LANGS.length - 1)]];
    return pool[(Math.random() * pool.length) | 0];
  };
  const SLA = { 1: 15, 2: 30, 3: 60 };              // simulated minutes
  const TRAFFIC = { calm: [2.4, 3.6], normal: [1.25, 1.9], busy: [0.45, 0.8] };
  const PR_COLOR = { 1: '#E0533D' };
  const MIX_COLORS = ['--ink', '--blue', '--saffron', '#2FB88A', '#9B7BE0', '--sky', '#8A8FA8'];
  let langNames;
  const langName = (code) => { try { return langNames ? langNames.of(code) : code.toUpperCase(); } catch (e) { return code.toUpperCase(); } };

  // The selected request is reserved while the visitor reads it.
  let current = null, flowMode = false, advance = 0, serial = 0;
  const tickets = $('.tickets'), response = $('.ticket-body'), verdict = $('.verdict');
  const laneButtons = $$('[data-lane]');
  laneButtons.forEach((b, i) => {
    $('span', b).textContent = t('board.lanes')[i];
    b.addEventListener('click', () => {
      if (!current || current.state !== 'open' || flowMode) return;
      if (current.m.i !== i) {
        b.classList.add('miss');
        verdict.textContent = t('studio.retry');
        return;
      }
      queue.resolve(current, 'you');
      b.classList.add('hit');
      if (!reduced.matches) {
        const from=b.getBoundingClientRect(), to=$('[data-stat="you"]').getBoundingClientRect();
        const marker=document.createElement('span');
        marker.className='score-plus'; marker.textContent='+1'; marker.setAttribute('aria-hidden','true');
        document.body.append(marker);
        const x=from.x+from.width*.7, y=from.y;
        marker.style.left=x+'px'; marker.style.top=y+'px';
        marker.animate([{transform:'scale(.6)'},{offset:.24,transform:'translateY(-26px) scale(1.2)'},
          {transform:'translate('+(to.right-x)+'px,'+(to.y-y)+'px) scale(.75)',opacity:0}],{duration:850,easing:'ease-in-out'}).finished.then(()=>marker.remove());
      }
      verdict.textContent = '✓ ' + t('studio.right');
      advance = setTimeout(() => {
        current = null;
        if (!flowMode) refreshDesk(queue);
      }, 1150);
    });
  });
  function readTicket(item) {
    clearTimeout(advance);
    current = item;
    verdict.textContent = '';
    laneButtons.forEach(b => b.classList.remove('hit','miss'));
    const m = item.m, translation = lang === m.l ? '' : lang === 'tr' ? m.tr : m.en;
    response.innerHTML = '<div class="ticket-meta"><span dir="ltr">#' + (1000+item.id) + '</span><span>' +
      esc(t('ch.'+m.c)) + ' · ' + esc(langName(m.l)) + '</span><b class="level level-'+m.p+'">'+esc(t('legend.p'+m.p))+'</b><small class="sla-clock"></small></div>' +
      '<h3 aria-live="polite" lang="'+m.l+'" dir="auto">'+esc(m.s)+'</h3><p dir="auto">'+esc(translation || '')+'</p>';
    if (!reduced.matches) response.animate([{opacity:0,transform:'translateY(8px)'},{opacity:1,transform:'none'}],{duration:320});
  }
  function refreshDesk(q) {
    const open = q.items.filter(it => it.state === 'open');
    if (!open.length && !current) { q.spawn(); open.push(q.items.at(-1)); }
    if (!current) readTicket(open[0]);
    const clock=$('.sla-clock');
    if (clock) {
      const w=Math.floor(q.wait(current)), goal=SLA[current.m.p];
      const label='SLA '+w+' / '+goal+' '+t('unit.min');
      if(clock.textContent!==label) clock.textContent=label;
      clock.classList.toggle('late',w>goal);
    }
    stat('waiting',open.length);
    const remaining = new Set(open.map(it => String(it.id)));
    for (const b of Array.from(tickets.children)) if (!remaining.has(b.dataset.ticket)) b.remove();
    for (const it of open) {
      let b = tickets.querySelector('[data-ticket="'+it.id+'"]');
      if (!b) {
        b = document.createElement('button');
        b.type = 'button'; b.dataset.ticket = it.id;
        const m = it.m;
        b.innerHTML = '<i class="lang-disc disc-'+it.id%5+'">'+esc(m.l.toUpperCase())+'</i><span><b>'+esc(langName(m.l))+
          '</b><small dir="auto">'+esc(m.s)+'</small></span><i class="pr pr--'+m.p+'"></i>';
        b.addEventListener('click', () => { if (it.state==='open') { readTicket(it); refreshDesk(q); } });
        tickets.append(b);
      }
      const on = it === current;
      if (b.getAttribute('aria-pressed') !== String(on)) {
        b.setAttribute('aria-pressed',String(on));
        if (on && !b.matches(':focus')) {
          if(tickets.scrollWidth > tickets.clientWidth) tickets.scrollLeft = b.offsetLeft - tickets.clientWidth/2 + b.offsetWidth/2;
          else tickets.scrollTop = b.offsetTop - tickets.clientHeight/2 + b.offsetHeight/2;
        }
      }
    }
  }
  $$('[data-mode]').forEach(button => button.addEventListener('click', () => {
    flowMode = button.dataset.mode === 'flow';
    $('.board').classList.toggle('flow-mode',flowMode);
    $$('[data-mode]').forEach(b => b.setAttribute('aria-pressed',String(b===button)));
    if (flowMode) { clearTimeout(advance); current=null; }
    else if (queue) refreshDesk(queue);
  }));


  const opening = [BY_LANG.es[0], BY_LANG.tr[4], BY_LANG.en[1], BY_LANG.fr[0], BY_LANG.tr[6]];
  class Queue {
    constructor(canvas) {
      this.c = canvas; this.x = canvas.getContext('2d');
      this.items = []; this.bursts = []; this.floats = []; this.laneCount = [0, 0, 0, 0]; this.mouse = { x: -999, y: -999 };
      this.stats = { you: 0, team: 0, waitSum: 0, done: 0, inSla: 0, csat: 0 };
      this.seen = {}; this.spawnT = 0; this.paused = false; this.visible = true; this.traffic = 'normal';
      this.agents = [0, 1, 2, 3].map(() => ({ busy: null, until: 0, start: 0, pulse: 0 }));
      this.last = performance.now(); this.hover = null; this.clock = 0;
      this.tip = $('[data-tip]');
      this.readColors(); this.resize();
      new ResizeObserver(() => this.resize()).observe(canvas);
      canvas.addEventListener('pointermove', (e) => { const r = canvas.getBoundingClientRect(); this.mouse.x = e.clientX - r.left; this.mouse.y = e.clientY - r.top; this.mouseType = e.pointerType; });
      canvas.addEventListener('pointerleave', () => { this.mouse.x = this.mouse.y = -999; this.showTip(null); });
      canvas.addEventListener('pointerdown', (e) => {
        const r = canvas.getBoundingClientRect();
        const hit = this.hit(e.clientX - r.left, e.clientY - r.top, e.pointerType === 'touch' ? 14 : 3);
        if (hit) this.resolve(hit, 'you');
      });
      new IntersectionObserver(([en]) => { this.visible = en.isIntersecting; }, { threshold: 0 }).observe($('.board'));
      const seed = this.w < 480 ? 4 : 7;
      for (let i = 0; i < seed; i++) this.spawn(-60 + this.w * 0.62 * (i / seed), true);
      this.loop = this.loop.bind(this); requestAnimationFrame(this.loop);
      this.mixTimer = setInterval(() => this.renderMix(), 1500);
    }
    readColors() {
      const cs = getComputedStyle(root);
      const v = (n) => cs.getPropertyValue(n).trim();
      this.col = { ink: v('--ink'), ink2: v('--ink-2'), line: v('--line'), bubble: v('--bubble'), blue: v('--blue'), blueInk: v('--blue-ink'), sky: v('--sky'), saffron: v('--saffron'), sink: v('--saffron-ink'), paper: v('--paper-2'), dark: root.getAttribute('data-theme') === 'dark' };
      this.renderMix();
    }
    relabel() { this.lanes = t('board.lanes'); try { langNames = new Intl.DisplayNames([hl], { type: 'language' }); } catch (e) { langNames = null; } this.renderMix(); }
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const r = this.c.getBoundingClientRect();
      this.w = r.width; this.h = r.height;
      this.c.width = Math.round(r.width * dpr); this.c.height = Math.round(r.height * dpr);
      this.x.setTransform(dpr, 0, 0, dpr, 0, 0);
      this.relabel();
      this.compact = this.w < 720;
      this.tiny = this.w < 480;
      this.split = this.w * (this.tiny ? 0.24 : 0.3);
      this.font = this.tiny ? 11.5 : this.compact ? 12 : 13.5;
      this.maxText = this.tiny ? 58 : this.compact ? 84 : 128;
      this.agentX = this.w - (this.compact ? 26 : 34);
      for (const it of this.items) this.measure(it);
    }
    laneTop() { return this.tiny ? 30 : 34; }
    laneH() { return (this.h - this.laneTop() - 12) / 4; }
    laneY(i) { return this.laneTop() + this.laneH() * i + this.laneH() / 2 + (this.compact ? 9 : 6); }
    measure(it) {
      const c = this.x; c.font = `500 ${this.font}px Schibsted, system-ui, sans-serif`;
      let txt = it.m.s;
      if (c.measureText(txt).width > this.maxText) {
        while (txt.length > 1 && c.measureText(txt + '…').width > this.maxText) txt = txt.slice(0, -1);
        txt = txt.trimEnd() + '…';
      }
      it.txt = txt; it.h = this.tiny ? 24 : this.compact ? 28 : 32;
      it.w = Math.ceil(c.measureText(txt).width) + (this.tiny ? 44 : this.compact ? 50 : 62);
    }
    spawn(x0, warm) {
      let m = opening[serial] || pickMessage();
      for (let j=0; j<6 && this.items.some(it=>it.m===m && it.state==='open'); j++) m=pickMessage();
      const it = { id: ++serial, m, x: x0 !== undefined ? x0 : -220, y: 0, vy: 0, lane: null, state: 'open', a: warm ? 1 : 0, s: 1,
        born: this.clock - (warm ? Math.random() * 6 : 0), wob: Math.random() * 6.28, speed: 34 + Math.random() * 16 };
      this.measure(it);
      if (x0 === undefined) it.x = -it.w - 6;
      // pick the freest row in the incoming zone
      let best = this.laneTop() + 20, bestGap = -1;
      for (let k = 0; k < 10; k++) {
        const rows = Math.max(3, Math.floor((this.h - this.laneTop() - 20) / (it.h + 10))); const cand = this.laneTop() + 10 + it.h / 2 + ((Math.random() * rows) | 0) * (it.h + 10);
        const near = this.items.filter((o) => o.lane === null && o.state === 'open' && Math.abs(o.x - it.x) < o.w + it.w);
        const gap = near.length ? Math.min(...near.map((o) => Math.abs(o.y - cand))) : 999;
        if (gap > bestGap) { bestGap = gap; best = cand; }
      }
      it.y = best;
      if (bestGap < it.h && x0 === undefined) { const row = this.items.filter((o) => o.lane === null && Math.abs(o.y - best) < it.h); if (row.length) it.x = Math.min(it.x, Math.min(...row.map((o) => o.x)) - it.w - 8); }
      this.seen[m.l] = (this.seen[m.l] || 0) + 1;
      this.items.push(it);
    }
    wait(it) { return (it.doneAt !== undefined ? it.doneAt : this.clock) - it.born; }
    hit(px, py, pad) {
      for (let i = this.items.length - 1; i >= 0; i--) {
        const it = this.items[i];
        if (it.state !== 'open') continue;
        if (px > it.x - pad && px < it.x + it.w + pad && py > it.y - it.h / 2 - pad && py < it.y + it.h / 2 + pad) return it;
      }
      return null;
    }
    resolve(it, who) {
      if (it.state !== 'open') return;
      it.state = who === 'you' ? 'done' : 'team'; it.doneAt = this.clock; it.doneReal = performance.now();
      this.agents.forEach((a) => { if (a.busy === it) a.busy = null; });
      const w = this.wait(it), sla = SLA[it.m.p];
      const st = this.stats;
      st[who]++; st.done++; st.waitSum += w;
      if (w <= sla) st.inSla++;
      st.csat += w <= sla * 0.5 ? 5 : w <= sla ? 4.6 : w <= sla * 1.5 ? 3.6 : 2.4;
      stat(who, st[who], true);
      stat('frt', (st.waitSum / st.done).toFixed(1));
      stat('sla', Math.round((st.inSla / st.done) * 100));
      stat('csat', (st.csat / st.done).toFixed(1));
      if (who === 'you') {
        this.floats.push({ x: it.x + it.w / 2, y: it.y - it.h / 2 - 4, life: 1 });
        for (let i = 0; i < 16; i++) {
          const a = (Math.PI * 2 * i) / 16;
          this.bursts.push({ x: it.x + it.w / 2, y: it.y, vx: Math.cos(a) * (60 + Math.random() * 90), vy: Math.sin(a) * (60 + Math.random() * 90), life: 1 });
        }
      }
      if (this.hover === it) this.showTip(null);
    }
    toggle(force) { this.paused = force !== undefined ? force : !this.paused; return this.paused; }
    setTraffic(k) { this.traffic = k; this.spawnT = Math.min(this.spawnT, 0.3); }
    loop(now) {
      const dt = Math.min(0.05, (now - this.last) / 1000); this.last = now;
      if (this.visible && !document.hidden) {
        if (!this.paused) this.update(dt, now);
        if (flowMode) this.draw(now);
        else if (!this.refreshAt || now >= this.refreshAt) { refreshDesk(this); this.refreshAt=now+250; }
      }
      requestAnimationFrame(this.loop);
    }
    update(dt, now) {
      const slow = reduced.matches ? 0.4 : 1;
      this.clock += dt * slow;
      this.spawnT -= dt * slow;
      const open = this.items.filter((i) => i.state === 'open');
      const cap = this.tiny ? 7 : this.compact ? 11 : 22;
      if (this.spawnT <= 0 && open.length < cap) { this.spawn(); const [a, b] = TRAFFIC[this.traffic]; this.spawnT = a + Math.random() * (b - a); }

      // agents pick the head of their lane and work it for a few minutes
      this.agents.forEach((ag, li) => {
        if (ag.busy && ag.busy !== current && this.clock >= ag.until) { const it = ag.busy; ag.busy = null; ag.pulse = 1; this.resolve(it, 'team'); }
        ag.pulse = Math.max(0, ag.pulse - dt * 2);
      });
      // lane queues: order by arrival at the router, head sits next to its agent
      this.tails = [];
      for (let li = 0; li < 4; li++) {
        const lane = open.filter((it) => it.lane === li).sort((a, b) => a.routedAt - b.routedAt);
        let edge = this.agentX - 22;
        this.tails[li] = () => edge;
        lane.forEach((it, k) => {
          it.targetX = edge - it.w;
          edge = it.targetX - 8;
          this.tails[li] = ((e) => () => e)(edge);
          if (k === 0) {
            const ag = this.agents[li];
            if (!ag.busy && it.x >= it.targetX - 2) { ag.busy = it; ag.start = this.clock; ag.until = this.clock + (1.4 + Math.random() * 1.8) * (it.m.p === 3 ? 1.25 : 1) * (this.traffic === 'busy' ? 1.15 : 1); }
          }
        });
      }
      this.laneCount = [0, 1, 2, 3].map((li) => open.filter((it) => it.lane === li).length);
      this.trendT = (this.trendT || 0) - dt;
      if (this.trendT <= 0 && this.stats.done) { this.trendT = 1.5; pushTrend(Math.round((this.stats.inSla / this.stats.done) * 100)); }
      for (const f of this.floats) { f.y -= dt * 34; f.life -= dt * 1.2; }
      this.floats = this.floats.filter((f) => f.life > 0);
      this.hover = this.hit(this.mouse.x, this.mouse.y, 3);
      for (const it of this.items) {
        if (it.state === 'open') {
          const near = it === this.hover;
          it.a = Math.min(1, it.a + dt * 3);
          it.s += ((near ? 1.05 : 1) - it.s) * Math.min(1, dt * 10);
          if (it.lane === null) {
            it.x += it.speed * dt * slow * (near ? 0.12 : 1);
            // queue behind whoever is ahead on the same row instead of overlapping
            for (const o of this.items) {
              if (o === it || o.state !== 'open' || o.lane !== null || o.x <= it.x) continue;
              if (Math.abs(o.y - it.y) < it.h + 4 && it.x + it.w + 8 > o.x) it.x = Math.min(it.x, o.x - it.w - 8);
            }
            if (it.x + it.w * 0.5 >= this.split) {
              const room = this.tails[it.m.i]() - it.w > this.split + 14;
              if (room) { it.lane = it.m.i; it.routedAt = this.clock; this.tails[it.m.i] = ((e) => () => e)(this.tails[it.m.i]() - it.w - 8); }
              else it.x = this.split - it.w * 0.5 - 2;
            }
          } else {
            const tx = it.targetX !== undefined ? it.targetX : it.x;
            const dx = tx - it.x;
            it.x += Math.sign(dx) * Math.min(Math.abs(dx), (dx > 0 ? 190 : 160) * dt * slow) * (near ? 0.15 : 1);
            const ty = this.laneY(it.lane);
            it.vy += (ty - it.y) * dt * 6; it.vy *= 0.82; it.y += it.vy * slow;
          }
        } else {
          const k = (now - it.doneReal) / (it.state === 'done' ? 900 : 650);
          if (it.state === 'done') { it.s = 1 + Math.sin(Math.min(k, 1) * Math.PI) * 0.08; it.y -= dt * 16; }
          else { it.x += dt * 60; it.s = Math.max(0.2, 1 - k * 0.8); }
          if (k > 0.5) it.a = Math.max(0, 1 - (k - 0.5) / 0.5);
          if (k >= 1) it.state = 'gone';
        }
      }
      this.items = this.items.filter((i) => i.state !== 'gone');
      for (const b of this.bursts) { b.x += b.vx * dt; b.y += b.vy * dt; b.vx *= 0.93; b.vy *= 0.93; b.life -= dt * 1.6; }
      this.bursts = this.bursts.filter((b) => b.life > 0);
      stat('waiting', open.length);
      this.c.style.cursor = this.hover ? 'pointer' : 'default';
      if (this.mouseType !== 'touch') this.showTip(this.hover);
    }
    showTip(it) {
      const tip = this.tip; if (!tip) return;
      if (!it) { if (!tip.hidden) { tip.hidden = true; this.tipFor = null; } return; }
      if (this.tipFor !== it) {
        this.tipFor = it;
        const m = it.m, tr = lang === 'tr' ? m.tr : m.en;
        const prio = t('legend.p' + m.p);
        tip.innerHTML = `<div class="tip__top"><span class="tip__chip">${esc(langName(m.l))}</span><span class="tip__chip">${esc(t('ch.' + m.c))}</span><span class="tip__chip">${esc(prio)}</span><span class="tip__chip">${esc(this.lanes[m.i])}</span></div>
          <p class="tip__msg" dir="auto">${esc(m.s)}</p>${tr ? `<p class="tip__tr">${esc(tr)}</p>` : ''}<p class="tip__sla" data-tip-sla></p>`;
        tip.hidden = false;
      }
      const w = this.wait(it), sla = SLA[it.m.p];
      const slaEl = tip.querySelector('[data-tip-sla]');
      const line = `${t('tip.wait')} ${w.toFixed(0)} ${t('unit.min')}, ${t('tip.target')} ${sla} ${t('unit.min')}. ${w > sla ? t('tip.breach') : t('tip.click')}`;
      if (slaEl.textContent !== line) slaEl.textContent = line;
      const tw = tip.offsetWidth, th = tip.offsetHeight;
      let left = it.x + it.w / 2 - tw / 2, top = it.y - it.h / 2 - th - 10;
      if (top < 6) top = it.y + it.h / 2 + 10;
      left = Math.max(8, Math.min(this.w - tw - 8, left));
      tip.style.transform = `translate(${left}px, ${top}px)`;
    }
    renderMix() {
      const bar = $('[data-mix]'), leg = $('[data-mix-legend]'); if (!bar || !this.col) return;
      const total = Object.values(this.seen).reduce((a, b) => a + b, 0) || 1;
      const sorted = Object.entries(this.seen).sort((a, b) => b[1] - a[1]);
      const top = sorted.slice(0, 5), rest = sorted.slice(5).reduce((a, [, n]) => a + n, 0);
      const parts = top.map(([l, n]) => [langName(l), n]);
      if (rest) parts.push([t('mix.other'), rest]);
      const color = (i) => { const c = MIX_COLORS[i]; return c.startsWith('--') ? `var(${c})` : c; };
      bar.innerHTML = parts.map(([, n], i) => `<i style="flex:${n} 1 0;background:${color(i)}"></i>`).join('');
      leg.innerHTML = parts.map(([name, n], i) => `<li><i style="background:${color(i)}"></i>${esc(name)} ${Math.round((n / total) * 100)}%</li>`).join('');
      stat('langs', sorted.length);
    }
    rr(x, y, w, h, r) {
      const c = this.x; c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
    }
    channel(kind, x, y, color) {
      const c = this.x; c.save(); c.strokeStyle = color; c.lineWidth = 1.4; c.lineJoin = 'round'; c.lineCap = 'round';
      c.beginPath();
      if (kind === 'chat') { this.rr(x - 5.5, y - 4.5, 11, 8, 2.5); c.stroke(); c.beginPath(); c.moveTo(x - 2, y + 3.5); c.lineTo(x - 4, y + 6); c.lineTo(x + 0.5, y + 3.5); c.stroke(); }
      else if (kind === 'mail') { c.rect(x - 5.5, y - 4, 11, 8); c.stroke(); c.beginPath(); c.moveTo(x - 5.5, y - 4); c.lineTo(x, y + 0.5); c.lineTo(x + 5.5, y - 4); c.stroke(); }
      else { c.arc(x, y, 5, 0, 6.29); c.stroke(); c.beginPath(); c.arc(x, y, 1.8, 0, 6.29); c.stroke(); c.beginPath(); c.moveTo(x + 1.8, y - 1); c.lineTo(x + 1.8, y + 1.5); c.quadraticCurveTo(x + 2, y + 3, x + 3.6, y + 2.2); c.stroke(); }
      c.restore();
    }
    draw(now) {
      const c = this.x, C = this.col; c.clearRect(0, 0, this.w, this.h);
      const split = this.split, top = this.laneTop(), lh = this.laneH();
      // zone headers
      c.font = `600 11.5px Schibsted, system-ui, sans-serif`; c.textBaseline = 'middle'; c.fillStyle = C.ink2;
      if (!this.tiny) { c.textAlign = 'left'; c.fillText(t('board.incoming'), 18, 16); }
      c.textAlign = 'center'; c.fillText(t('board.router'), split, 16);
      // lanes
      for (let l = 0; l < 4; l++) {
        const y0 = top + lh * l + 4, cy = this.laneY(l);
        c.fillStyle = C.sky; c.globalAlpha = C.dark ? 0.22 : 0.2; this.rr(split + 10, y0, this.w - split - 18, lh - 6, 14); c.fill(); c.globalAlpha = 1;
        // Lane names sit at the agent's end, away from tickets waiting at the router.
        c.fillStyle = C.ink2; c.textAlign = 'right'; c.font = `600 ${this.tiny ? 10 : 11}px Schibsted, system-ui, sans-serif`;
        c.fillText(this.lanes[l], this.agentX - (this.compact ? 18 : 22), y0 + (this.tiny ? 10 : 12));
        const waiting = this.laneCount[l] || 0;
        if (waiting && !this.tiny) {
          const label = t('board.lanewait').replace('{n}', waiting);
          const lw = c.measureText(this.lanes[l]).width;
          c.font = `700 10.5px Schibsted, system-ui, sans-serif`;
          const bw = c.measureText(label).width + 14, bx = this.agentX - (this.compact ? 18 : 22) - lw - 10 - bw, by = y0 + (this.tiny ? 10 : 12) - 8;
          c.fillStyle = waiting > 3 ? PR_COLOR[1] : C.blue; c.globalAlpha = 0.14; this.rr(bx, by, bw, 16, 8); c.fill(); c.globalAlpha = 1;
          c.fillStyle = waiting > 3 ? PR_COLOR[1] : C.blue; c.textAlign = 'left'; c.fillText(label, bx + 7, by + 8.5);
        }
        // connector from router to lane
        c.strokeStyle = C.blue; c.globalAlpha = 0.35; c.lineWidth = 1.2; c.beginPath();
        c.moveTo(split, top + 4 + (this.h - top - 16) * ((l + 0.5) / 4)); c.lineTo(split + 10, cy); c.stroke(); c.globalAlpha = 1;
        // agent seat
        const ag = this.agents[l], ax = this.agentX, r = this.compact ? 10 : 12;
        c.fillStyle = C.paper; c.strokeStyle = C.line; c.lineWidth = 1.5; c.beginPath(); c.arc(ax, cy, r, 0, 6.29); c.fill(); c.stroke();
        if (ag.busy) {
          const k = Math.min(1, (this.clock - ag.start) / Math.max(0.1, ag.until - ag.start));
          c.strokeStyle = C.blue; c.lineWidth = 3; c.beginPath(); c.arc(ax, cy, r, -Math.PI / 2, -Math.PI / 2 + k * 6.283); c.stroke();
        }
        if (ag.pulse > 0) { c.strokeStyle = C.blue; c.globalAlpha = ag.pulse; c.lineWidth = 2; c.beginPath(); c.arc(ax, cy, r + (1 - ag.pulse) * 12, 0, 6.29); c.stroke(); c.globalAlpha = 1; }
        // a tiny headset person
        c.strokeStyle = C.ink; c.fillStyle = C.ink; c.lineWidth = 1.4;
        c.beginPath(); c.arc(ax, cy - 2.5, 2.8, 0, 6.29); c.fill();
        c.beginPath(); c.arc(ax, cy + 6.5, 5, Math.PI * 1.15, Math.PI * 1.85); c.stroke();
        c.beginPath(); c.arc(ax, cy - 2.5, 5, Math.PI * 1.05, Math.PI * 1.95); c.stroke();
      }
      // router spine
      c.strokeStyle = C.blue; c.globalAlpha = 0.55; c.lineWidth = 2;
      c.beginPath(); c.moveTo(split, top); c.lineTo(split, this.h - 12); c.stroke(); c.globalAlpha = 1;
      // tickets
      for (const it of this.items) {
        c.save(); c.globalAlpha = it.a;
        const cx = it.x + it.w / 2; c.translate(cx, it.y); c.scale(it.s, it.s); c.translate(-cx, -it.y);
        const x = it.x, y = it.y - it.h / 2, done = it.state === 'done', team = it.state === 'team', hov = it === this.hover;
        const w = this.wait(it), sla = SLA[it.m.p], late = w > sla;
        c.shadowColor = C.dark ? 'rgba(0,0,0,.45)' : 'rgba(20,24,48,.16)'; c.shadowBlur = hov ? 18 : 7; c.shadowOffsetY = hov ? 6 : 2;
        c.fillStyle = done ? C.saffron : team ? C.blue : C.bubble; this.rr(x, y, it.w, it.h, 10); c.fill();
        c.shadowColor = 'transparent';
        if (!done && !team) {
          // priority strip
          c.fillStyle = it.m.p === 1 ? PR_COLOR[1] : it.m.p === 2 ? C.blue : C.ink2;
          c.globalAlpha = it.a * (it.m.p === 3 ? 0.45 : 1); this.rr(x + 3, y + 5, 3, it.h - 10, 1.5); c.fill(); c.globalAlpha = it.a;
          // SLA bar
          const k = Math.min(1, w / sla);
          c.fillStyle = C.line; c.fillRect(x + 12, y + it.h - 4, it.w - 24, 2);
          c.fillStyle = late ? PR_COLOR[1] : k > 0.7 ? C.saffron : C.blue; c.fillRect(x + 12, y + it.h - 4, (it.w - 24) * k, 2);
          if (late) { c.strokeStyle = PR_COLOR[1]; c.lineWidth = 1.5; c.globalAlpha = it.a * (0.5 + 0.5 * Math.sin(now / 180)); this.rr(x, y, it.w, it.h, 10); c.stroke(); c.globalAlpha = it.a; }
          if (hov) { c.strokeStyle = C.blue; c.lineWidth = 2; this.rr(x, y, it.w, it.h, 10); c.stroke(); }
        }
        const ink = done ? C.sink : team ? C.blueInk : C.ink;
        // language pill
        const px = x + 11, ph = 16, pw = 22, py = it.y - ph / 2 - 1;
        c.fillStyle = done || team ? 'rgba(255,255,255,.22)' : C.sky; this.rr(px, py, pw, ph, 5); c.fill();
        c.fillStyle = ink; c.font = `700 9.5px Schibsted, system-ui, sans-serif`; c.textAlign = 'center';
        c.fillText(it.m.l.toUpperCase(), px + pw / 2, it.y - 0.5);
        this.channel(it.m.c, px + pw + 11, it.y - 1, ink);
        c.textAlign = 'left'; c.font = `500 ${this.font}px Schibsted, system-ui, sans-serif`; c.fillStyle = ink;
        c.fillText(done || team ? '✓ ' + t('board.done') : it.txt, px + pw + 22, it.y - 0.5);
        c.restore();
      }
      for (const b of this.bursts) { c.globalAlpha = Math.max(0, b.life); c.fillStyle = C.saffron; c.beginPath(); c.arc(b.x, b.y, 3 * b.life + 1, 0, 6.29); c.fill(); }
      c.font = `800 18px Bricolage, Schibsted, system-ui, sans-serif`; c.textAlign = 'center';
      for (const f of this.floats) { c.globalAlpha = Math.max(0, f.life); c.fillStyle = C.dark ? C.saffron : '#B57A10'; c.fillText('+1', f.x, f.y); }
      c.globalAlpha = 1;
    }
  }
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  function stat(name, val, bump) {
    const el = $(`[data-stat="${name}"]`); if (!el) return;
    const v = String(val);
    if (el.textContent !== v) { el.textContent = v; if (bump) { el.classList.remove('bump'); void el.offsetWidth; el.classList.add('bump'); } }
  }
  // SLA over the last minute or so, drawn as a small line under the numbers.
  const trend = [];
  function pushTrend(v) {
    trend.push(v); if (trend.length > 40) trend.shift();
    const path = $('[data-trend]'), area = $('[data-trend-area]'); if (!path || trend.length < 2) return;
    const pts = trend.map((y, i) => [(i / 39) * 200, 38 - (Math.max(0, y - 20) / 80) * 34]);
    const d = pts.map((p, i) => (i ? 'L' : 'M') + p[0].toFixed(1) + ' ' + p[1].toFixed(1)).join('');
    path.setAttribute('d', d);
    area.setAttribute('d', d + `L${pts[pts.length - 1][0].toFixed(1)} 40L0 40Z`);
    $('.trend').classList.toggle('is-low', v < 80);
  }
  let queue = null;
  function syncPauseLabel() {
    const b = $('[data-action="queue-pause"]'); if (!b) return;
    const p = queue && queue.paused;
    b.setAttribute('aria-pressed', String(!!p));
    b.querySelector('span').textContent = t(p ? 'board.play' : 'board.pause');
    $('.board').classList.toggle('is-paused', !!p);
  }
  const toggleQueue = () => { if (!queue) return; queue.toggle(); syncPauseLabel(); };

  /* ---------------------------------------------------------------- path */
  let activeStep = 2;
  function renderStep(i, animate = true) {
    activeStep = i;
    const steps = $$('.step');
    steps.forEach((s, k) => { s.setAttribute('aria-selected', String(k === i)); s.tabIndex = k === i ? 0 : -1; s.classList.toggle('is-done', k < i); });
    const data = t('path.steps')[i];
    const panel = $('.path__panel');
    $('[data-path-when]').textContent = data[0]; $('[data-path-text]').textContent = data[1];
    panel.dataset.scene = i;
    $('.career-role').textContent = t('path.s'+(i+1)+'.role');
    $('.career-nav b').textContent = '0'+(i+1);
    if(animate && !reduced.matches) $('.career-frame').animate([
      {clipPath:'inset(0 0 0 30%)',opacity:.3},{clipPath:'inset(0)',opacity:1}
    ],{duration:510,easing:'cubic-bezier(.17,.78,.18,1)'});
    if (animate) { panel.classList.remove('swap'); void panel.offsetWidth; panel.classList.add('swap'); }
    const rail = $('.path__rail span');
    if (rail) rail.style.setProperty('--p', (i / (steps.length - 1)) * 100 + '%');
  }

  /* ------------------------------------------------------------- projects */
  let filter = 'all';
  function renderProjects() {
    const wrap = $('[data-projects]');
    const appCard = wrap.querySelector('[data-appcard]'); // built in, kept under Minik Kalp
    wrap.innerHTML = '';
    P.forEach((_, i) => {
      const p = project(i);
      const playable = p.id === 'chip' || p.id === 'dash';
      const b = document.createElement(playable ? 'article' : 'a');
      if (!playable) b.href = projectUrl(p);
      b.className = `card card--${p.size}${p.tone ? ' card--' + p.tone : ''}`;
      b.dataset.cats = p.cats.join(' ');
      b.dataset.ev = 'project-' + p.id;
      b.style.setProperty('--d', i);
      b.style.viewTransitionName = 'card-' + p.id;
      b.innerHTML = `<span class="card__spot"></span>
        ${p.metric ? `<span class="card__metric" aria-hidden="true">${p.metric}</span>` : ''}
        <span class="card__art" aria-hidden="true">${p.video
          ? `<video class="card__video" muted loop playsinline preload="none" poster="/assets/art/${p.id}-poster.jpg"><source src="/assets/art/${p.id}.webm" type="video/webm"><source src="/assets/art/${p.id}.mp4" type="video/mp4"></video>`
          : `<img src="/assets/art/${p.art || p.id}.webp" alt="" loading="lazy" decoding="async">`}</span>
        <span class="card__text"><h3>${esc(p.title)}</h3><p>${esc(p.blurb)}</p>
        <span class="card__foot"><span class="card__more">${t('card.more')}</span>${p.noai ? `<span class="noai">${t('card.noai')}</span>` : ''}</span></span>`;
      let details = b;
      if (playable) {
        details = document.createElement('a');
        details.href = projectUrl(p);
        details.className = 'read-project';
        details.textContent = p.title;
        b.querySelector('h3').replaceChildren(details);
        const play = document.createElement('button');
        play.type = 'button';
        play.className = 'play-project';
        play.textContent = t(p.id === 'chip' ? 'print.try' : 'board.title');
        play.addEventListener('click', () => {
          if (p.id === 'dash') goTo('#demo');
          else { openSheet(i); $('[data-printer-toggle]').click(); }
        });
        b.append(play);
      }
      // A plain click opens the quick view; new tab, middle click and crawlers follow the link.
      details.addEventListener('click', (e) => { if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || e.button !== 0 || !sheet.showModal) return; e.preventDefault(); openSheet(i); });
      b.addEventListener('pointermove', (e) => {
        if (reduced.matches || e.pointerType !== 'mouse') return;
        const r = b.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
        b.style.setProperty('--mx', x + 'px'); b.style.setProperty('--my', y + 'px');
        b.style.setProperty('--tilt', (x / r.width - .5) * 13 + 'deg');
        b.style.setProperty('--pitch', (.5 - y / r.height) * 10 + 'deg');
      });
      wrap.appendChild(b);
      if (p.id === 'minik' && appCard) wrap.appendChild(appCard);
    });
    applyFilter(filter, false);
    $$('.card__video', wrap).forEach((v) => {
      if (reduced.matches) return;
      new IntersectionObserver(([en]) => { if (en.isIntersecting) { const p = v.play(); if (p && p.catch) p.catch(() => {}); } else v.pause(); }, { threshold: 0.25 }).observe(v);
    });
    if (wrap.classList.contains('in')) animateSpark();
  }
  function applyFilter(f, animate = true) {
    filter = f;
    $$('[data-filter]').forEach((c) => c.setAttribute('aria-pressed', String(c.dataset.filter === f)));
    const run = () => {
      $$('[data-projects] .card').forEach((c) => { c.hidden = !(f === 'all' || c.dataset.cats.split(' ').includes(f)); });
      const app = $('[data-projects] [data-appcard]'), minik = $('[data-projects] [data-ev="project-minik"]');
      if (app && minik) app.hidden = minik.hidden;
    };
    if (animate) transition(run); else run();
  }
  function animateSpark() {
    const bars = $$('.spark i'); if (!bars.length) return;
    const vals = [38, 52, 47, 61, 58, 66, 63, 72, 70, 78, 74, 83, 86, 91];
    bars.forEach((b, i) => { setTimeout(() => { b.style.height = vals[i] + '%'; if (i >= 11) b.classList.add('hi'); }, i * 45); });
  }

  const sheet = $('[data-project-sheet]');
  let sheetId = null;
  function openSheet(i, fromHash) {
    const p = project(i);
    sheetId = p.id;
    sheet.dataset.current = p.id;
    sheet.scrollTop = 0;
    $('[data-sheet-demo]').hidden = p.id !== 'dash';
    $('[data-sheet-glyph]').innerHTML = `<img src="/assets/art/${p.art || p.id}.webp" alt="">`;
    $('[data-sheet-title]').textContent = p.title;
    $('[data-sheet-lede]').textContent = p.lede;
    $('[data-sheet-problem]').textContent = p.problem;
    $('[data-sheet-result]').textContent = p.result;
    $('[data-sheet-points]').innerHTML = p.points.map((x) => `<li>${esc(x)}</li>`).join('');
    $('[data-sheet-tags]').innerHTML = p.tags.map((x) => `<li>${esc(x)}</li>`).join('');
    const link = $('[data-sheet-link]');
    if (p.link) { link.hidden = false; link.href = p.link; link.textContent = t('card.visit'); } else link.hidden = true;
    const full = $('[data-sheet-page]'); full.href = projectUrl(p); full.textContent = t('sheet.page');
    if (!fromHash) history.replaceState(null, '', location.pathname + location.search + '#' + p.id);
    if (!sheet.open) sheet.showModal();
  }
  sheet.addEventListener('click', (e) => { if (e.target === sheet || e.target.closest('[data-close], [data-sheet-demo]')) sheet.close(); });
  sheet.addEventListener('close', () => {
    sheetId = null;
    if (P.some((x) => '#' + x.id === location.hash)) history.replaceState(null, '', location.pathname + location.search);
  });
  $('[data-sheet-copy]').addEventListener('click', () => {
    if (!sheetId) return;
    const p = P.find((x) => x.id === sheetId);
    const url = 'https://burak.pm' + projectUrl(p);
    const done = () => toast(t('toast.link'));
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(done, done); else done();
  });
  function sheetFromHash() {
    const i = P.findIndex((x) => '#' + x.id === location.hash);
    if (i >= 0) openSheet(i, true);
  }
  addEventListener('hashchange', sheetFromHash);
  sheetFromHash();

  /* --------------------------------------------------------- lanes (work) */

  /* ------------------------------------------------------- greetings card */
  let greetI = 0;
  setInterval(() => {
    if (reduced.matches) return;
    const el = $('[data-greet]'); const list = t('greet');
    el.classList.add('out');
    setTimeout(() => { greetI = (greetI + 1) % list.length; el.textContent = list[greetI]; el.classList.remove('out'); }, 350);
  }, 2600);


  /* --------------------------------------------------------- now playing */
  const np = { data: null, el: $('[data-np]') };
  const mmss = (ms) => { const s = Math.max(0, Math.floor(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
  function ago(iso) {
    const m = Math.round((Date.now() - new Date(iso).getTime()) / 60000), a = t('np.ago');
    if (m < 2) return a[0];
    if (m < 60) return a[1].replace('{n}', m);
    if (m < 1440) return a[2].replace('{n}', Math.round(m / 60));
    return a[3].replace('{n}', Math.round(m / 1440));
  }
  function renderNp() {
    const d = np.data, el = np.el; if (!el || !d) return;
    el.hidden = false; el.href = d.url;
    el.classList.toggle('is-playing', !!d.playing);
    const art = $('[data-np-art]'); if (d.art && art.src !== d.art) art.src = d.art;
    $('[data-np-title]').textContent = d.title;
    $('[data-np-artist]').textContent = d.artist;
    if (d.playing) {
      const pos = Math.min(d.duration_ms, d.progress_ms + (Date.now() - d.localAt));
      $('[data-np-status]').textContent = t('np.now');
      $('[data-np-bar]').style.width = (pos / d.duration_ms) * 100 + '%';
      $('[data-np-time]').textContent = mmss(pos) + ' / ' + mmss(d.duration_ms);
      if (pos >= d.duration_ms) loadNp();
    } else {
      $('[data-np-status]').textContent = t('np.last') + ', ' + ago(d.played_at);
    }
    el.setAttribute('aria-label', `${$('[data-np-status]').textContent}: ${d.title}, ${d.artist}`);
  }
  async function loadNp() {
    if (document.hidden) return;
    try {
      const r = await fetch('/api/now-playing', { headers: { Accept: 'application/json' } });
      if (!r.ok || !(r.headers.get('content-type') || '').includes('json')) return;
      const d = await r.json();
      if (!d.ok) return;
      d.localAt = Date.now(); np.data = d; renderNp();
    } catch (e) { /* the card simply stays hidden */ }
  }
  loadNp(); setInterval(loadNp, 30000); setInterval(renderNp, 1000);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loadNp(); });



  /* ------------------------------------------------------ suggest a song */
  // Visitors search Spotify (through /api/songs/search), pick a track and send it.
  // Nothing from the API is written as HTML: rows are built with textContent.
  const tune = { picked: null, widget: null, timer: 0, seq: 0 };
  const tuneSheet = $('[data-tune-sheet]'), tuneForm = $('[data-tune-form]');
  const tq = (k) => $(`[data-tune-${k}]`);

  function songRow(s, onPick) {
    const li = document.createElement('li');
    const el = document.createElement(onPick ? 'button' : 'a');
    el.className = 'song';
    if (onPick) { el.type = 'button'; el.setAttribute('role', 'option'); el.addEventListener('click', () => onPick(s)); }
    else { el.href = s.url; el.target = '_blank'; el.rel = 'noopener'; }
    const art = document.createElement('span'); art.className = 'song__art';
    if (s.art && /^https:\/\/i\.scdn\.co\//.test(s.art)) { const img = new Image(48, 48); img.alt = ''; img.loading = 'lazy'; img.decoding = 'async'; img.src = s.art; art.appendChild(img); }
    const text = document.createElement('span'); text.className = 'song__text';
    const ti = document.createElement('b'); ti.textContent = s.title;
    const ar = document.createElement('small'); ar.textContent = s.artist;
    text.append(ti, ar);
    el.append(art, text);
    if (onPick) { const c = document.createElement('span'); c.className = 'song__pick'; c.textContent = t('tune.pick'); el.appendChild(c); }
    li.appendChild(el);
    return li;
  }

  async function loadSongs() {
    try {
      const r = await fetch('/api/songs', { headers: { Accept: 'application/json' } });
      const d = await r.json();
      if (!d.ok) return;
      const pl = tq('playlist');
      if (d.playlist && /^https:\/\/open\.spotify\.com\//.test(d.playlist)) { pl.href = d.playlist; pl.hidden = false; }
      const list = tq('list'); list.textContent = '';
      (d.recent || []).slice(0, 4).forEach((s) => list.appendChild(songRow(s)));
      tq('recent').hidden = !list.children.length;
    } catch (e) { /* the box works without the list */ }
  }

  function tuneStep(name) {
    $$('[data-tune-step]').forEach((el) => { el.hidden = el.dataset.tuneStep !== name; });
  }
  function tuneErr(key) { const e = tq('error'); e.textContent = key ? t(key) : ''; e.hidden = !key; }
  function tuneReset() {
    tune.picked = null; tuneForm.reset(); tuneErr(null);
    tq('results').textContent = ''; tq('status').textContent = '';
    tq('done').hidden = true; tuneForm.hidden = false; tuneStep('search');
  }
  function openTune() {
    if (!tuneSheet.showModal) return;
    if (!tq('done').hidden) tuneReset();
    tuneSheet.showModal();
    setTimeout(() => (tune.picked ? tuneForm.name : tq('q')).focus(), 60);
    if (contactCfg.sitekey) loadTurnstile().catch(() => {});
  }
  tuneSheet.addEventListener('click', (e) => { if (e.target === tuneSheet || e.target.closest('[data-close]')) tuneSheet.close(); });

  async function tuneSearch(q) {
    const seq = ++tune.seq, status = tq('status'), list = tq('results');
    if (q.length < 2) { list.textContent = ''; status.textContent = ''; return; }
    status.textContent = t('tune.searching');
    try {
      const r = await fetch('/api/songs/search?q=' + encodeURIComponent(q), { headers: { Accept: 'application/json' } });
      const d = await r.json();
      if (seq !== tune.seq) return;
      list.textContent = '';
      if (!d.ok) { status.textContent = t('tune.errSend'); return; }
      status.textContent = d.items.length ? '' : t('tune.none');
      d.items.forEach((s) => list.appendChild(songRow(s, tunePick)));
    } catch (e) { if (seq === tune.seq) status.textContent = t('tune.errSend'); }
  }
  tq('q').addEventListener('input', (e) => {
    clearTimeout(tune.timer);
    const q = e.target.value.trim();
    tune.timer = setTimeout(() => tuneSearch(q), 320);
  });
  tq('q').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); clearTimeout(tune.timer); tuneSearch(e.target.value.trim()); } });

  function tunePick(s) {
    tune.picked = s;
    const box = tq('picked'); box.textContent = '';
    const row = songRow(s).firstElementChild; box.appendChild(row);
    const change = document.createElement('button'); change.type = 'button'; change.className = 'link'; change.textContent = t('tune.change');
    change.addEventListener('click', () => { tune.picked = null; tuneStep('search'); tq('q').focus(); });
    box.appendChild(change);
    tuneErr(null); tuneStep('details');
    tuneForm.name.focus();
    if (contactCfg.sitekey) {
      loadTurnstile().then(() => {
        if (tune.widget == null) tune.widget = renderTurnstile(tq('turnstile'), 'song');
      }).catch(() => {});
    }
  }

  let tuneAt = 0;
  tuneForm.addEventListener('focusin', () => { if (!tuneAt) tuneAt = Date.now(); });
  tuneForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!tune.picked) { tuneErr('tune.errPick'); return; }
    if (!contactCfg.sitekey) { tuneErr('tune.errSend'); return; }
    const token = window.turnstile && tune.widget != null ? window.turnstile.getResponse(tune.widget) : '';
    if (!token) { tuneErr('tune.errCaptcha'); return; }
    const btn = tq('send'); btn.setAttribute('aria-busy', 'true'); tuneErr(null);
    try {
      const r = await fetch('/api/songs', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ track: tune.picked.id, name: tuneForm.name.value, note: tuneForm.note.value, website: tuneForm.website.value, token, lang, ft: tuneAt ? Date.now() - tuneAt : 0 })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        tuneErr(d.error === 'rate' ? 'tune.errRate' : d.error === 'captcha' ? 'tune.errCaptcha' : 'tune.errSend');
      } else {
        tq('done-title').textContent = t(d.already ? 'tune.already' : 'tune.done');
        tuneForm.hidden = true; tq('done').hidden = false; tq('done').focus();
      }
    } catch (err) {
      tuneErr('tune.errSend');
    } finally {
      btn.removeAttribute('aria-busy');
      if (window.turnstile && tune.widget != null) window.turnstile.reset(tune.widget);
    }
  });
  tq('again').addEventListener('click', () => { tuneReset(); tq('q').focus(); });

  /* -------------------------------------------------------------- weather */
  const WX_ICON = {
    sun: '<svg viewBox="0 0 24 24"><g class="sun"><circle cx="12" cy="12" r="4"/><path d="M12 3v2M12 19v2M3 12h2M19 12h2M5.6 5.6l1.4 1.4M17 17l1.4 1.4M5.6 18.4 7 17M17 7l1.4-1.4"/></g></svg>',
    moon: '<svg viewBox="0 0 24 24"><path d="M19 14.5A7.5 7.5 0 0 1 9.5 5a7.5 7.5 0 1 0 9.5 9.5Z"/></svg>',
    part: '<svg viewBox="0 0 24 24"><g class="sun"><path d="M8 3v1.5M3.5 8H5M4.8 4.8l1 1M11.2 4.8l-1 1"/><path d="M5.6 10.4A3.2 3.2 0 0 1 10.9 7"/></g><path d="M7 19h10a3.5 3.5 0 0 0 0-7 5 5 0 0 0-9.6 1.4A2.8 2.8 0 0 0 7 19Z"/></svg>',
    cloud: '<svg viewBox="0 0 24 24"><path d="M6.5 18.5h11a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6 3.2 3.2 0 0 0-.4 6.4Z"/></svg>',
    fog: '<svg viewBox="0 0 24 24"><path d="M4 9h16M6 13h12M4 17h16"/></svg>',
    rain: '<svg viewBox="0 0 24 24"><path d="M6.5 14.5h11a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6 3.2 3.2 0 0 0-.4 6.4Z"/><path class="drop" d="M8 17.5l-1 2.5M12 17.5l-1 2.5M16 17.5l-1 2.5"/></svg>',
    snow: '<svg viewBox="0 0 24 24"><path d="M6.5 14.5h11a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6 3.2 3.2 0 0 0-.4 6.4Z"/><path d="M8 18.5h.01M12 20h.01M16 18.5h.01"/></svg>',
    storm: '<svg viewBox="0 0 24 24"><path d="M6.5 14.5h11a4 4 0 0 0 0-8 5.5 5.5 0 0 0-10.6 1.6 3.2 3.2 0 0 0-.4 6.4Z"/><path class="sun" d="m12.5 14.5-2 3.5h3l-2 3.5"/></svg>'
  };
  const wx = { data: null };
  const wxKind = (code, day) => code <= 1 ? (day ? 'sun' : 'moon') : code === 2 ? (day ? 'part' : 'cloud') : code === 3 ? 'cloud' : code < 50 ? 'fog' : code < 70 || (code >= 80 && code < 85) ? 'rain' : code < 90 ? 'snow' : 'storm';
  function renderWx() {
    const d = wx.data, el = $('[data-wx]'); if (!d || !el) return;
    const temp = Math.round(d.temperature_2m), desc = (t('wx')[d.weather_code] || '');
    $('[data-wx-icon]').innerHTML = WX_ICON[wxKind(d.weather_code, d.is_day)];
    $('[data-wx-temp]').textContent = temp + '°';
    el.title = t('wx.title').replace('{d}', desc).replace('{t}', temp);
    el.setAttribute('aria-label', el.title);
    el.hidden = false;
  }
  async function loadWx() {
    try {
      const r = await fetch('https://api.open-meteo.com/v1/forecast?latitude=39.93&longitude=32.86&current=temperature_2m,weather_code,is_day&timezone=Europe%2FIstanbul');
      if (!r.ok) return;
      const j = await r.json(); wx.data = j.current; renderWx();
    } catch (e) { /* the weather simply stays hidden */ }
  }
  loadWx(); setInterval(loadWx, 15 * 60 * 1000);

  /* -------------------------------------------------------------- counting */
  // Nothing is counted until a real interaction (scroll, tap, key), so scripts that only load
  // the page stay out of the visitor map and the section tally. The tally is anonymous: one
  // daily number per section seen or button pressed, with no cookie, address or identifier.
  const human = new Promise((resolve) => {
    const kinds = ['pointerdown', 'keydown', 'scroll', 'touchstart', 'wheel'];
    const go = () => { kinds.forEach((k) => removeEventListener(k, go, true)); resolve(); };
    kinds.forEach((k) => addEventListener(k, go, { capture: true, passive: true }));
  });
  const tally = { seen: new Set(), queue: [] };
  function track(name) { if (tally.seen.has(name)) return; tally.seen.add(name); tally.queue.push(name); }
  function flushTally() {
    if (!tally.queue.length || !navigator.sendBeacon) return;
    const body = JSON.stringify({ e: tally.queue.splice(0, 20), l: lang });
    try { navigator.sendBeacon('/api/event', new Blob([body], { type: 'application/json' })); } catch (e) { /* counting is best effort */ }
  }
  human.then(() => {
    track('load');
    // A section counts as seen when it crosses the middle of the screen.
    const so = new IntersectionObserver((entries) => entries.forEach((en) => {
      if (en.isIntersecting) { track('view-' + en.target.id); so.unobserve(en.target); }
    }), { rootMargin: '-45% 0px -45% 0px' });
    $$('main > section[id]').forEach((s) => { if (s.id !== 'top') so.observe(s); });
    setInterval(flushTally, 15000);
  });
  document.addEventListener('click', (e) => { const el = e.target.closest && e.target.closest('[data-ev]'); if (el) track('click-' + el.dataset.ev); }, true);
  addEventListener('pagehide', flushTally);
  document.addEventListener('visibilitychange', () => { if (document.hidden) flushTally(); });

  /* ----------------------------------------------------------- visitor globe */
  const vm = { data: null, ready: false, selected: null };
  const regionName = (cc) => { try { return new Intl.DisplayNames([hl], { type: 'region' }).of(cc); } catch (e) { return cc; } };
  // The visit is counted after the first real interaction, the map data only loads when the section gets close.
  const previewHost = ['localhost','127.0.0.1','[::1]'].includes(location.hostname);
  const visitReq = previewHost ? null : human.then(() => fetch('/api/visits', { method: 'POST', headers: { Accept: 'application/json' } })).catch(() => null);

  // Places too small for the coarse outlines are drawn as dots when someone visits from there.
  const DOTS = { HK: [114.17, 22.32], SG: [103.82, 1.35], MT: [14.44, 35.9], BH: [50.56, 26.07], MO: [113.55, 22.19], LU: [6.13, 49.61], AD: [1.52, 42.51], MC: [7.42, 43.74], LI: [9.55, 47.16], SM: [12.46, 43.94], VA: [12.45, 41.9], MV: [73.5, 4.17], MU: [57.55, -20.2], BB: [-59.6, 13.1], BM: [-64.78, 32.3], GI: [-5.35, 36.14], JE: [-2.13, 49.21], GG: [-2.58, 49.45], IM: [-4.5, 54.2], FO: [-6.9, 62], AW: [-69.97, 12.52], CW: [-68.93, 12.17], SC: [55.45, -4.62], KM: [43.3, -11.7], CV: [-23.6, 15.1], ST: [6.6, 0.3], WS: [-172, -13.8], TO: [-175.2, -21.2], RE: [55.5, -21.1], GP: [-61.5, 16.2], MQ: [-61, 14.6], PF: [-149.5, -17.6], GU: [144.8, 13.4], AG: [-61.8, 17.1], LC: [-61, 13.9], GD: [-61.7, 12.1], KN: [-62.7, 17.3], VC: [-61.2, 13.2], DM: [-61.35, 15.4] };
  const HOME = [32.85, 39.93];
  const RAD = Math.PI / 180;
  const gl = {
    canvas: null, ctx: null, w: 0, h: 0, dpr: 1,
    lam: 22, phi: 24, k: 1,                // view: centre longitude, centre latitude, zoom
    shapes: [], byCC: {}, counts: {}, max: 1, colors: null,
    hover: null, tween: null, vel: [0, 0], drag: null, pointers: new Map(),
    engaged: false, visible: false, running: false, last: 0, idleAt: 0
  };

  function hex(c) { c = c.trim().replace('#', ''); if (c.length === 3) c = c.replace(/./g, '$&$&'); const n = parseInt(c, 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  const mixRGB = (a, b, k) => `rgb(${a.map((v, i) => Math.round(v * k + b[i] * (1 - k))).join(',')})`;
  function readColors() {
    const style = getComputedStyle(gl.canvas);
    const dark = root.dataset.theme === 'dark';
    gl.colors = dark ? {
      ink:'#fff9df', halo:'#10243b', sun:'#fff6c2', route:'rgba(255,218,157,.63)', dot:'#fff2c4',
      land:'#346084', edge:'#132e4b', grid:'#2c5374', oceanIn:'#214768', oceanOut:'#0e233d', rim:'#78b9db'
    } : {
      ink:'#10243b', halo:'#fffdf7', sun:'#a53510', route:'rgba(35,77,109,.65)', dot:'#153e62',
      land:'#fff5df', edge:'#7998ae', grid:'#87b3cd', oceanIn:'#d4edf8', oceanOut:'#91c2e1', rim:'#679ab9'
    };
    gl.colors.low = hex(style.getPropertyValue('--atlas-low'));
    gl.colors.high = hex(style.getPropertyValue('--atlas-high'));
    gl.fills = {};
  }
  function fillFor(n) {
    const k = Math.round(Math.sqrt(n / gl.max) * 40) / 40;
    return gl.fills[k] || (gl.fills[k] = mixRGB(gl.colors.high, gl.colors.low, k));
  }

  // Each ring keeps its points in radians with the latitude's sine and cosine worked out once.
  function prepRing(flat) {
    const n = flat.length / 2, lon = new Float32Array(n), sl = new Float32Array(n), cl = new Float32Array(n);
    let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
    for (let i = 0; i < n; i++) {
      const lo = flat[2 * i] / 10, la = flat[2 * i + 1] / 10;
      lon[i] = lo * RAD; sl[i] = Math.sin(la * RAD); cl[i] = Math.cos(la * RAD);
      if (lo < x0) x0 = lo; if (lo > x1) x1 = lo; if (la < y0) y0 = la; if (la > y1) y1 = la;
    }
    return { flat, n, lon, sl, cl, box: [x0, y0, x1, y1] };
  }
  function centre(rings) {
    // Weighted by points so the biggest landmass wins (France sits on France, not between it and Guiana).
    let big = rings[0]; rings.forEach((r) => { if (r.n > big.n) big = r; });
    let X = 0, Y = 0, Z = 0;
    for (let i = 0; i < big.n; i++) { X += big.cl[i] * Math.cos(big.lon[i]); Y += big.cl[i] * Math.sin(big.lon[i]); Z += big.sl[i]; }
    const lon = Math.atan2(Y, X), lat = Math.atan2(Z, Math.hypot(X, Y));
    let ext = 0;
    for (let i = 0; i < big.n; i++) {
      const c = Math.sin(lat) * big.sl[i] + Math.cos(lat) * big.cl[i] * Math.cos(big.lon[i] - lon);
      ext = Math.max(ext, Math.acos(Math.min(1, Math.max(-1, c))));
    }
    return { lon: lon / RAD, lat: lat / RAD, ext };
  }

  const radius = () => Math.min(gl.w, gl.h) * 0.44 * gl.k;
  // Orthographic projection. Points behind the globe are pulled onto its edge so shapes close cleanly.
  function globeFrame() {
    const R = radius(), cx = gl.w / 2, cy = gl.h / 2, l0 = gl.lam * RAD, p0 = gl.phi * RAD;
    return { R, cx, cy, l0, sp: Math.sin(p0), cp: Math.cos(p0) };
  }
  function orth(f, lon, sl, cl) {
    const d = lon - f.l0, cd = Math.cos(d);
    let x = cl * Math.sin(d), y = f.cp * sl - f.sp * cl * cd;
    const z = f.sp * sl + f.cp * cl * cd;
    if (z < 0) { const m = Math.hypot(x, y) || 1; x /= m; y /= m; }
    return [f.cx + f.R * x, f.cy - f.R * y, z];
  }
  function tracePath(f, r, path) {
    let front = false;
    for (let i = 0; i < r.n; i++) {
      const p = orth(f, r.lon[i], r.sl[i], r.cl[i]);
      if (p[2] > 0) front = true;
      if (i) path.lineTo(p[0], p[1]); else path.moveTo(p[0], p[1]);
    }
    path.closePath();
    return front;
  }
  function unproj(px, py) {
    const f = globeFrame(), x = (px - f.cx) / f.R, y = (f.cy - py) / f.R, rho = Math.hypot(x, y);
    if (rho > 1) return null;
    const cosc = Math.sqrt(1 - rho * rho);
    const lat = Math.asin(Math.max(-1, Math.min(1, cosc * f.sp + y * f.cp)));
    let lon = f.l0 + Math.atan2(x, cosc * f.cp - y * f.sp);
    lon = ((lon / RAD + 540) % 360) - 180;
    return [lon, lat / RAD];
  }
  function inRing(flat, x, y) {
    let inside = false;
    for (let i = 0, j = flat.length - 2; i < flat.length; j = i, i += 2) {
      const xi = flat[i] / 10, yi = flat[i + 1] / 10, xj = flat[j] / 10, yj = flat[j + 1] / 10;
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
    }
    return inside;
  }
  function hitTest(px, py) {
    const f = globeFrame();
    // Visited small places first: they are dots, easy to miss otherwise.
    for (const cc of Object.keys(gl.counts)) {
      if (gl.byCC[cc] || !DOTS[cc]) continue;
      const [lo, la] = DOTS[cc], p = orth(f, lo * RAD, Math.sin(la * RAD), Math.cos(la * RAD));
      if (p[2] > 0 && Math.hypot(p[0] - px, p[1] - py) < 12) return cc;
    }
    const ll = unproj(px, py); if (!ll) return null;
    const [x, y] = ll;
    for (const s of gl.shapes) {
      let inside = false;
      for (const r of s.rings) { const b = r.box; if (x >= b[0] && x <= b[2] && y >= b[1] && y <= b[3] && inRing(r.flat, x, y)) inside = !inside; }
      if (inside) return s.cc;
    }
    return null;
  }

  function paintGlobe(now) {
    const c = gl.ctx; if (!c || !gl.colors) return;
    const C = gl.colors, f = globeFrame();
    c.setTransform(gl.dpr, 0, 0, gl.dpr, 0, 0);
    c.clearRect(0, 0, gl.w, gl.h);
    // Sea with a soft light from the upper left.
    const sea = c.createRadialGradient(f.cx - f.R * 0.35, f.cy - f.R * 0.4, f.R * 0.1, f.cx, f.cy, f.R);
    sea.addColorStop(0, C.oceanIn); sea.addColorStop(1, C.oceanOut);
    c.beginPath(); c.arc(f.cx, f.cy, f.R, 0, Math.PI * 2); c.fillStyle = sea; c.fill();
    c.save(); c.beginPath(); c.arc(f.cx, f.cy, f.R, 0, Math.PI * 2); c.clip();
    // Graticule every 30 degrees, front half only.
    c.beginPath();
    const seg = (pts) => { let on = false; pts.forEach(([lo, la]) => { const p = orth(f, lo * RAD, Math.sin(la * RAD), Math.cos(la * RAD)); if (p[2] > 0) { if (on) c.lineTo(p[0], p[1]); else c.moveTo(p[0], p[1]); on = true; } else on = false; }); };
    for (let lo = -180; lo < 180; lo += 30) { const pts = []; for (let la = -80; la <= 80; la += 4) pts.push([lo, la]); seg(pts); }
    for (let la = -60; la <= 60; la += 30) { const pts = []; for (let lo = -180; lo <= 180; lo += 4) pts.push([lo, la]); seg(pts); }
    c.strokeStyle = C.grid; c.lineWidth = 0.7; c.stroke();
    // Countries.
    c.lineJoin = 'round';
    let sel = null, you = null, hov = null;
    for (const s of gl.shapes) {
      const path = new Path2D(); let front = false;
      for (const r of s.rings) if (tracePath(f, r, path)) front = true;
      if (!front) { s.path = null; continue; }
      s.path = path;
      const n = gl.counts[s.cc] || 0;
      c.fillStyle = n ? fillFor(n) : C.land; c.fill(path, 'evenodd');
      c.strokeStyle = C.edge; c.lineWidth = 0.6; c.stroke(path);
      if (s.cc === vm.selected) sel = s; if (vm.data && s.cc === vm.data.you) you = s; if (s.cc === gl.hover) hov = s;
    }
    if (you && you !== sel) { c.strokeStyle = C.sun; c.lineWidth = 1.6; c.stroke(you.path); }
    if (hov && hov !== sel) { c.strokeStyle = C.ink; c.lineWidth = 1; c.stroke(hov.path); }
    if (sel) { c.strokeStyle = C.ink; c.lineWidth = 2; c.stroke(sel.path); }
    // Small places with visits.
    for (const cc of Object.keys(gl.counts)) {
      if (gl.byCC[cc] || !DOTS[cc]) continue;
      const [lo, la] = DOTS[cc], p = orth(f, lo * RAD, Math.sin(la * RAD), Math.cos(la * RAD));
      if (p[2] <= 0) continue;
      c.beginPath(); c.arc(p[0], p[1], cc === vm.selected || cc === gl.hover ? 6 : 4.5, 0, Math.PI * 2);
      c.fillStyle = fillFor(gl.counts[cc]); c.fill(); c.strokeStyle = cc === vm.selected ? C.ink : C.edge; c.lineWidth = 1.4; c.stroke();
    }
    // "I am here": Ankara.
    const hp = orth(f, HOME[0] * RAD, Math.sin(HOME[1] * RAD), Math.cos(HOME[1] * RAD));
    if (hp[2] > 0) {
      if (gl.k < 1.8 && vm.data) {
        c.save();
        for (const [i,entry] of vm.data.countries.slice(0,16).entries()) {
          const loc = gl.byCC[entry.country]?.c;
          if (!loc || entry.country === 'TR') continue;
          const [x,y,z] = orth(f,loc.lon*RAD,Math.sin(loc.lat*RAD),Math.cos(loc.lat*RAD));
          if (z<0.05) continue;
          const dx = hp[0]-x, dy = hp[1]-y, length = Math.hypot(dx,dy);
          if (length<10) continue;
          const midX=x+dx/2+dy*.25, midY=y+dy/2-Math.abs(dx)*.39;
          c.globalAlpha = Math.min(1,z*4,(1.8-gl.k)*2);
          c.beginPath(); c.moveTo(x,y); c.quadraticCurveTo(midX,midY,hp[0],hp[1]);
          c.strokeStyle=C.route; c.lineWidth=1; c.stroke();
          c.fillStyle=C.dot;
          c.beginPath(); c.arc(x,y,2.3,0,2*Math.PI); c.fill();
          if(!reduced.matches) {
            const u=((now||0)/3100+i*.37)%1, v=1-u;
            c.beginPath(); c.arc(v*v*x+2*u*v*midX+u*u*hp[0],v*v*y+2*u*v*midY+u*u*hp[1],1.8,0,2*Math.PI); c.fill();
          }
        }
        c.restore();
      }

      const ph = reduced.matches ? 0.4 : ((now || 0) % 2400) / 2400;
      c.beginPath(); c.arc(hp[0], hp[1], 5 + ph * 12, 0, Math.PI * 2);
      c.strokeStyle = C.sun; c.globalAlpha = 1 - ph; c.lineWidth = 2; c.stroke(); c.globalAlpha = 1;
      c.beginPath(); c.arc(hp[0], hp[1], 4.5, 0, Math.PI * 2); c.fillStyle = C.sun; c.fill();
      if (root.dataset.theme === 'light') { c.strokeStyle=C.halo; c.lineWidth=1.5; c.stroke(); }
      c.font = `650 13px ${getComputedStyle(gl.canvas).fontFamily}`;
      c.lineWidth = 4; c.strokeStyle = C.halo; c.fillStyle = C.ink;
      const label = t('visits.home');
      c.direction = 'ltr'; c.textAlign = 'left';
      c.strokeText(label, hp[0] + 10, hp[1] - 6); c.fillText(label, hp[0] + 10, hp[1] - 6);
    }
    c.restore();
    // Shading on the edge so it reads as a ball.
    const sh = c.createRadialGradient(f.cx, f.cy, f.R * 0.7, f.cx, f.cy, f.R);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, root.dataset.theme === 'dark' ? 'rgba(0,0,0,.35)' : 'rgba(20,24,60,.12)');
    c.beginPath(); c.arc(f.cx, f.cy, f.R, 0, Math.PI * 2); c.fillStyle = sh; c.fill();
    c.strokeStyle = C.rim; c.lineWidth = 1; c.stroke();
  }

  // One animation loop that only runs while something moves and the globe is on screen.
  const easeOut3 = (x) => 1 - Math.pow(1 - x, 3);
  function globeLoop(now) {
    const dt = Math.min(64, now - (gl.last || now)); gl.last = now;
    let moving = false;
    if (gl.tween) {
      // A frame timestamp can precede a click dispatched in that same frame.
      const tw = gl.tween, x = reduced.matches ? 1 : Math.max(0, Math.min(1, (now - tw.t0) / tw.dur)), e = easeOut3(x);
      gl.lam = tw.from[0] + tw.dl * e; gl.phi = tw.from[1] + (tw.to[1] - tw.from[1]) * e; gl.k = tw.from[2] + (tw.to[2] - tw.from[2]) * e;
      if (x >= 1) gl.tween = null; moving = true;
    } else if (!gl.drag && (Math.abs(gl.vel[0]) > 0.002 || Math.abs(gl.vel[1]) > 0.002)) {
      gl.lam -= gl.vel[0] * dt; gl.phi = Math.max(-80, Math.min(80, gl.phi + gl.vel[1] * dt));
      gl.vel = gl.vel.map((v) => v * Math.pow(0.94, dt / 16)); moving = true;
    } else if (!gl.drag && !vm.selected && !gl.hover && !reduced.matches && now > gl.idleAt) {
      gl.lam -= dt * 0.0017; moving = true;   // slow drift west to east
    }
    if (!reduced.matches && gl.visible) moving = true; // keep the home pulse alive
    paintGlobe(now);
    touchMode();
    if (moving && gl.visible && !document.hidden) requestAnimationFrame(globeLoop); else gl.running = false;
  }
  function wakeGlobe() { if (!gl.running && gl.ctx) { gl.running = true; gl.last = 0; requestAnimationFrame(globeLoop); } }
  const holdSpin = (ms = 5000) => { gl.idleAt = performance.now() + ms; };
  function spinTo(lon, lat, k, dur = 900) {
    let dl = ((lon - gl.lam + 540) % 360) - 180;   // shortest way round
    gl.vel = [0, 0];
    gl.tween = { t0: performance.now(), dur, from: [gl.lam, gl.phi, gl.k], to: [lon, lat, k], dl };
    wakeGlobe();
  }
  function zoomBy(m) { holdSpin(); spinTo(gl.lam, gl.phi, Math.max(1, Math.min(9, gl.k * m)), 350); }
  // When zoomed in, a finger on the globe moves the globe; at full size it still scrolls the page up and down.
  function touchMode() { if (gl.canvas) gl.canvas.style.touchAction = gl.k > 1.05 ? 'none' : 'pan-y'; }

  function sizeGlobe() {
    const box = $('[data-map]'), r = box.getBoundingClientRect();
    gl.dpr = Math.min(2, devicePixelRatio || 1); gl.w = r.width; gl.h = r.height;
    gl.canvas.width = Math.round(r.width * gl.dpr); gl.canvas.height = Math.round(r.height * gl.dpr);
    paintGlobe(performance.now());
  }

  async function loadMap() {
    const canvas = $('[data-globe]'); if (!canvas) return;
    let raw;
    try { raw = await (await fetch('/assets/world-110m-v1.json')).json(); } catch (e) { return; }
    gl.shapes = Object.entries(raw).map(([cc, rings]) => ({ cc, rings: rings.map(prepRing) }));
    gl.shapes.forEach((s) => { gl.byCC[s.cc] = s; s.c = centre(s.rings); });
    gl.canvas = canvas; gl.ctx = canvas.getContext('2d');
    readColors();
    new MutationObserver(() => { readColors(); paintGlobe(performance.now()); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    new ResizeObserver(sizeGlobe).observe($('[data-map]'));
    sizeGlobe();
    new IntersectionObserver((en) => { gl.visible = en.some((x) => x.isIntersecting); if (gl.visible) wakeGlobe(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeGlobe(); });
    vm.ready = true;
    bindGlobe(canvas);
    renderMap();
    try {
      if (previewHost) {
        vm.data = await (await fetch('/assets/visits-20261218.json')).json();
        const badge = $('[data-snapshot]');
        badge.hidden = false;
        badge.textContent = t('studio.preview')+' · '+new Date(2026,11,18).toLocaleDateString(hl);
        renderMap(); return;
      }
      // Direct links to the globe should show totals before the first interaction.
      const updateVisits = async response => {
        if (!response?.ok || !(response.headers.get('content-type') || '').includes('json')) return;
        const data = await response.json();
        if (!data.ok || (vm.data && data.total < vm.data.total)) return;
        vm.data = data;
        renderMap();
      };
      visitReq.then(updateVisits).catch(() => {});
      if (!vm.data) fetch('/api/visits').then(updateVisits).catch(() => {});
      setInterval(async () => {
        if (document.hidden) return;
        try { await updateVisits(await fetch('/api/visits')); } catch (e) { /* keep last */ }
      }, 60000);
    } catch (e) { /* counter not available here, the globe still shows home */ }
  }

  function bindGlobe(canvas) {
    const tip = $('[data-map-tip]');
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const showTip = (e, cc) => {
      if (!cc) { tip.hidden = true; return; }
      const n = gl.counts[cc] || 0;
      tip.innerHTML = `${esc(regionName(cc))}<small>${n ? n + ' ' + t(n === 1 ? 'visits.one' : 'visits.many') : t('visits.none')}</small>`;
      tip.hidden = false;
      const r = $('.map').getBoundingClientRect();
      const x = Math.min(r.width - tip.offsetWidth - 8, Math.max(8, e.clientX - r.left + 14));
      tip.style.transform = `translate(${x}px, ${e.clientY - r.top - tip.offsetHeight - 12}px)`;
    };
    canvas.addEventListener('pointerdown', (e) => {
      if (e.button) return;
      canvas.setPointerCapture(e.pointerId);
      gl.pointers.set(e.pointerId, local(e));
      gl.engaged = true; gl.tween = null; gl.vel = [0, 0]; holdSpin(6000);
      if (gl.pointers.size === 1) gl.drag = { start: local(e), last: local(e), t: performance.now(), moved: false };
      else { gl.drag = Object.assign(gl.drag || {}, { moved: true }); gl.pinch = null; }
      wakeGlobe();
    });
    canvas.addEventListener('pointermove', (e) => {
      const p = local(e);
      if (!gl.pointers.has(e.pointerId)) {
        if (e.pointerType === 'mouse') { const cc = hitTest(p[0], p[1]); if (cc !== gl.hover) { gl.hover = cc; canvas.style.cursor = cc ? 'pointer' : 'grab'; wakeGlobe(); paintGlobe(performance.now()); } showTip(e, cc); }
        return;
      }
      gl.pointers.set(e.pointerId, p);
      if (gl.pointers.size >= 2) {
        const [a, b] = [...gl.pointers.values()], dist = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (gl.pinch) gl.k = Math.max(1, Math.min(9, gl.k * dist / gl.pinch));
        gl.pinch = dist; paintGlobe(performance.now()); return;
      }
      const d = gl.drag; if (!d) return;
      if (!d.moved && Math.hypot(p[0] - d.start[0], p[1] - d.start[1]) > 5) { d.moved = true; tip.hidden = true; canvas.style.cursor = 'grabbing'; }
      if (!d.moved) return;
      const now = performance.now(), dt = Math.max(1, now - d.t), deg = 1 / (radius() * RAD);
      const dx = (p[0] - d.last[0]) * deg, dy = (p[1] - d.last[1]) * deg;
      gl.lam -= dx; gl.phi = Math.max(-80, Math.min(80, gl.phi + dy));
      gl.vel = [dx / dt, dy / dt]; d.last = p; d.t = now;
      paintGlobe(now);
    });
    const end = (e) => {
      if (!gl.pointers.has(e.pointerId)) return;
      gl.pointers.delete(e.pointerId); gl.pinch = null;
      if (gl.pointers.size) return;
      const d = gl.drag; gl.drag = null; canvas.style.cursor = 'grab';
      if (performance.now() - (d ? d.t : 0) > 80) gl.vel = [0, 0];
      if (d && !d.moved && e.type === 'pointerup') {
        const p = local(e), cc = hitTest(p[0], p[1]);
        selectCountry(cc && cc !== vm.selected ? cc : null);
      }
      holdSpin(); wakeGlobe();
    };
    canvas.addEventListener('pointerup', end);
    canvas.addEventListener('pointercancel', end);
    canvas.addEventListener('pointerleave', () => { gl.engaged = false; tip.hidden = true; if (gl.hover) { gl.hover = null; wakeGlobe(); } });
    // Trackpad pinches always zoom; the mouse wheel only zooms after the globe was clicked, so the page still scrolls past it.
    canvas.addEventListener('wheel', (e) => {
      if (!e.ctrlKey && !gl.engaged) return;
      e.preventDefault(); holdSpin();
      gl.tween = null; gl.k = Math.max(1, Math.min(9, gl.k * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.0018))));
      wakeGlobe();
    }, { passive: false });
    canvas.addEventListener('keydown', (e) => {
      const step = 12 / gl.k, keys = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] };
      if (keys[e.key]) { e.preventDefault(); holdSpin(); spinTo(gl.lam + keys[e.key][0], Math.max(-80, Math.min(80, gl.phi + keys[e.key][1])), gl.k, 300); }
      else if (e.key === '+' || e.key === '=') { e.preventDefault(); zoomBy(1.5); }
      else if (e.key === '-' || e.key === '_') { e.preventDefault(); zoomBy(1 / 1.5); }
    });
    $$('[data-zoom]').forEach((b) => b.addEventListener('click', () => zoomBy(b.dataset.zoom === '1' ? 1.6 : 1 / 1.6)));
  }

  // Choosing a country turns the globe to it, zooms to fit and pins a card with its numbers.
  function selectCountry(cc) {
    vm.selected = cc;
    $$('[data-visit-top] button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.cc === cc)));
    const card = $('[data-map-card]'), reset = $('[data-map-reset]');
    if (!cc) { card.hidden = true; reset.hidden = true; spinTo(gl.lam, 24, 1); return; }
    const s = gl.byCC[cc];
    if (s) spinTo(s.c.lon, Math.max(-70, Math.min(70, s.c.lat)), Math.max(1.2, Math.min(7, 0.62 / Math.sin(Math.min(1.3, Math.max(0.05, s.c.ext))))));
    else if (DOTS[cc]) spinTo(DOTS[cc][0], DOTS[cc][1], 5);
    fillCard();
    card.hidden = false; reset.hidden = false;
  }
  function fillCard() {
    const cc = vm.selected; if (!cc) return;
    $('[data-map-name]').textContent = regionName(cc);
    const d = vm.data, list = d ? d.countries : [];
    const i = list.findIndex((c) => c.country === cc), n = i >= 0 ? list[i].count : 0;
    $('[data-map-count]').textContent = n ? `${n.toLocaleString(hl)} ${t(n === 1 ? 'visits.one' : 'visits.many')}` : '';
    $('[data-map-meta]').textContent = n
      ? `${t('map.rank').replace('{n}', i + 1).replace('{t}', list.length)} · ${t('map.share').replace('{p}', Math.max(1, Math.round((n / Math.max(1, d.total)) * 100)))}`
      : d ? t('map.none') : '…';
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && vm.selected) selectCountry(null); });

  const lookup = $('[data-atlas-query]'), expandCountries = $('[data-all-countries]');
  lookup.placeholder=t('studio.search');
  lookup.addEventListener('input',listCountries);
  lookup.addEventListener('keydown', e => {
    if(e.key==='Enter') $('[data-visit-top] button')?.click();
  });
  expandCountries.addEventListener('click', () => {
    const open = expandCountries.getAttribute('aria-pressed')==='true';
    expandCountries.setAttribute('aria-pressed',String(!open));
    lookup.value=''; listCountries();
  });
  function listCountries() {
    const q = norm(lookup.value.trim()), d=vm.data, list=$('[data-visit-top]');
    if (!d && !q) {
      list.innerHTML = '';
      expandCountries.hidden=true;
      return;
    }
    expandCountries.hidden=!d;
    const all = expandCountries.getAttribute('aria-pressed')==='true';
    let rows = (d?.countries || []).slice(0,all ? undefined : 5);
    if (q) {
      const codes = new Set([...(d?.countries||[]).map(c=>c.country),...Object.keys(gl.byCC),...Object.keys(DOTS)]);
      rows = [...codes].filter(cc=>norm(regionName(cc)).includes(q)||norm(cc)===q).map(country=>({country,count:gl.counts[country]||0}));
    }
    const before = document.activeElement?.dataset.cc;
    list.innerHTML = rows.map(({country,count}) =>
      '<li><button type="button" data-cc="'+esc(country)+'" aria-pressed="'+(country===vm.selected)+'"><b>'+esc(regionName(country))+
      '</b><span>'+(d ? count.toLocaleString(hl)+' '+t(count===1?'visits.one':'visits.many') : '')+'</span><i style="width:'+(count ? Math.max(2,count/gl.max*100) : 0)+'%"></i></button></li>').join('') ||
      '<li class="no-results">'+esc(q?t('studio.empty'):'…')+'</li>';
    if(before) list.querySelector('[data-cc="'+before+'"]')?.focus({preventScroll:true});
    if(!before && document.activeElement===lookup) list.scrollTop=0;
  }


  function renderMap() {
    if (!vm.ready) return;
    const d = vm.data;
    if (!d) { listCountries(); paintGlobe(performance.now()); return; }
    gl.max = Math.max(1, ...d.countries.map((c) => c.count));
    gl.counts = Object.fromEntries(d.countries.map((c) => [c.country, c.count]));
    gl.fills = {};
    paintGlobe(performance.now());
    $('[data-visit-stats]').hidden = false; $('[data-visit-scale]').hidden = false;
    $('[data-visit-total]').textContent = d.total.toLocaleString(hl);
    $('[data-visit-countries]').textContent = d.countries.length.toLocaleString(hl);
    const you = $('[data-visit-you]');
    if (d.you) { you.textContent = t('visits.you').replace('{c}', regionName(d.you)); you.hidden = false; } else you.hidden = true;
    listCountries();
    fillCard();
  }
  $('[data-visit-top]').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cc]'); if (!b) return;
    selectCountry(b.dataset.cc === vm.selected ? null : b.dataset.cc);
    if (matchMedia('(max-width:880px)').matches) $('.map').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
  });
  $('[data-map-reset]').addEventListener('click', () => selectCountry(null));
  const lazyWhenNear = (el, fn, margin = '600px') => {
    if (!el) return;
    if (!('IntersectionObserver' in window)) { fn(); return; }
    const o = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { o.disconnect(); fn(); } }, { rootMargin: margin });
    o.observe(el);
  };
  lazyWhenNear($('#visits'), loadMap);
  lazyWhenNear($('#now'), loadSongs);


  const io = new IntersectionObserver((entries) => {
    entries.forEach((en) => {
      if (!en.isIntersecting) return;
      const el = en.target; el.classList.add('in'); io.unobserve(el);
      if (el.matches('[data-projects]')) animateSpark();
    });
  }, { threshold: 0.15 });
  $$('[data-projects], .work__list').forEach((el) => io.observe(el));

  const turnPage = delta => renderStep((activeStep + delta + 4) % 4);
  $$('[data-turn]').forEach(b => b.addEventListener('click', () => turnPage(+b.dataset.turn)));
  const frame = $('.career-frame');
  let startX;
  frame.addEventListener('pointerdown', e => { frame.setPointerCapture(e.pointerId); startX=e.clientX; });
  frame.addEventListener('pointerup', e => {
    if (Math.abs(e.clientX-startX)>38) turnPage((root.dir==='rtl' ? 1 : -1)*Math.sign(e.clientX-startX));
  });
  frame.addEventListener('pointermove', e => {
    if (reduced.matches || e.pointerType !== 'mouse') return;
    const r = frame.getBoundingClientRect();
    frame.style.setProperty('--pan',((.5-(e.clientX-r.left)/r.width)*3)+'%');
    frame.style.setProperty('--tilt',((.5-(e.clientY-r.top)/r.height)*3)+'%');
  });
  frame.addEventListener('pointerleave', () => { frame.style.removeProperty('--pan'); frame.style.removeProperty('--tilt'); });


  $$('.fact').forEach((f, i) => f.style.setProperty('--d', i));

  /* -------------------------------------------- scroll: bar, nav, header */
  const bar = $('.progress span'), topbar = $('.topbar');
  const navLinks = $$('.nav a');
  const sections = navLinks.map((a) => $(a.getAttribute('href')));
  let ticking = false;
  function onScroll() {
    ticking = false;
    const y = scrollY, max = document.documentElement.scrollHeight - innerHeight;
    bar.style.transform = `scaleX(${max > 0 ? y / max : 0})`;
    topbar.classList.toggle('is-stuck', y > 8);
    let current = -1;
    sections.forEach((s, i) => { if (s && s.getBoundingClientRect().top < innerHeight * 0.4) current = i; });
    navLinks.forEach((a, i) => a.classList.toggle('is-active', i === current));
  }
  addEventListener('scroll', () => { if (!ticking) { ticking = true; requestAnimationFrame(onScroll); } }, { passive: true });

  // Sections below can still grow while a smooth scroll runs (the map, the song list, fonts),
  // which used to leave mobile jumps short. Scroll, then correct once the page has settled.
  function goTo(hash) {
    const el = $(hash); if (!el) return;
    const smooth = !reduced.matches;
    el.scrollIntoView({ behavior: smooth ? 'smooth' : 'auto', block: 'start' });
    if (history.replaceState && location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
    let last = -1, still = 0;
    const check = () => {
      const top = Math.round(el.getBoundingClientRect().top);
      const want = parseInt(getComputedStyle(root).scrollPaddingTop, 10) || 0;
      if (Math.abs(top - want) > 6 && top === last) { el.scrollIntoView({ behavior: 'auto', block: 'start' }); return; }
      still = top === last ? still + 1 : 0; last = top;
      if (still < 3) setTimeout(check, 120);
    };
    setTimeout(check, smooth ? 350 : 60);
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    const hash = a.getAttribute('href');
    if (hash.length < 2 || P.some((x) => '#' + x.id === hash) || !$(hash)) return;
    e.preventDefault(); goTo(hash);
  });

  /* ------------------------------------------------------------ composer */
  // Two modes. With the contact API configured, messages are sent from the page
  // (Turnstile protected). Without it, the form falls back to opening a mail app.
  const composer = $('[data-composer]'), composerErr = $('[data-composer-error]');
  const sendBtn = $('[data-composer-send]'), doneBox = $('[data-composer-done]');
  const contactCfg = { api: false, sitekey: null, widget: null };

  const viewBtn = $('[data-preview]'), note = $('.letter');
  function updateStamp() {
    const stamp = $('.postage input:checked');
    const hints = {
      tr: ['Aklımda birlikte yapabileceğimiz bir proje var…','Her gün tekrarladığımız bir iş var…','Merhaba Burak, sitene şöyle denk geldim…'],
      en: ['I have a project in mind for us…','There’s a task we repeat every day…','Hi Burak, I found your site through…']
    };
    composer.msg.placeholder = hints[lang]?.[$$('.postage input').indexOf(stamp)] || t('reason.'+stamp.value)+'…';
    if(!reduced.matches && !note.hidden) $('.letter-head div').animate([{opacity:0,transform:'scale(1.8) rotate(-12deg)'},{opacity:1,transform:'rotate(7deg)'}],{duration:380,easing:'ease-out'});
    $('.letter-head div').replaceChildren(stamp.nextElementSibling.cloneNode(true));
    $('.letter-head b').textContent = t('subject.'+stamp.value);
  }
  function showNote(on) {
    note.hidden = !on; $('.draft-fields').hidden = on;
    viewBtn.setAttribute('aria-pressed',String(on));
    $('span',viewBtn).textContent=t(on?'studio.edit':'studio.preview');
    $('.letter p').textContent = composer.msg.value.trim() || t('contact.msg')+'…';
    $('.letter em').textContent = composer.name.value.trim() || t('contact.name');
  }
  function countNote() { $('[data-count]').textContent = composer.msg.value.length+' / '+composer.msg.maxLength; }
  updateStamp(); countNote();
  viewBtn.addEventListener('click', () => showNote(note.hidden));
  composer.msg.addEventListener('input',countNote);
  composer.addEventListener('change', e => { if(e.target.name==='reason') updateStamp(); });
  composer.addEventListener('reset', () => setTimeout(() => { showNote(false); countNote(); updateStamp(); },0));
  composer.addEventListener('submit',() => { if(!note.hidden) showNote(false); },true);


  function composerMode() {
    const api = contactCfg.api;
    $$('[data-api-only]').forEach((el) => { el.hidden = !api; });
    composer.email.required = api;
    sendBtn.firstElementChild.textContent = t(api ? 'contact.sendApi' : 'contact.send');
    $('[data-i18n="contact.lede"]').textContent = t(api ? 'contact.ledeApi' : 'contact.lede');
  }
    function showErr(key) { composerErr.textContent = t(key); composerErr.hidden = false; }

  // Turnstile is loaded once, on demand, and shared by the contact form and the song box.
  let tsPromise = null;
  function loadTurnstile() {
    if (window.turnstile) return Promise.resolve(window.turnstile);
    if (!tsPromise) {
      tsPromise = new Promise((resolve, reject) => {
        window.onTurnstileReady = () => resolve(window.turnstile);
        const sc = document.createElement('script');
        sc.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=onTurnstileReady';
        sc.async = true; sc.defer = true; sc.onerror = reject;
        document.head.appendChild(sc);
      });
    }
    return tsPromise;
  }
  const TS_LANG = { pt: 'pt-br', zh: 'zh-cn' };
  function renderTurnstile(box, action) {
    box.hidden = false;
    return window.turnstile.render(box, {
      sitekey: contactCfg.sitekey, action,
      theme: document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light',
      language: TS_LANG[lang] || lang,
      appearance: 'interaction-only',
      'refresh-expired': 'auto'
    });
  }
  function mountTurnstile() {
    const box = $('[data-turnstile]');
    if (!window.turnstile || !box || contactCfg.widget != null) return;
    contactCfg.widget = renderTurnstile(box, 'contact');
  }

  fetch('/api/contact').then((r) => (r.ok ? r.json() : null)).then((cfg) => {
    if (!cfg || !cfg.ok) return;
    if (cfg.booking && /^https:\/\//.test(cfg.booking)) {
      const b = $('[data-booking]'); b.href = cfg.booking; b.hidden = false;
      $('[data-book-out]').href = cfg.booking;
      if (cfg.bookingEmbed && /^https:\/\/calendar\.google\.com\//.test(cfg.bookingEmbed)) {
        const dlg = $('[data-book]'), frame = $('[data-book-frame]');
        b.addEventListener('click', (e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey || e.button === 1 || !dlg.showModal) return;
          e.preventDefault();
          // Google Calendar follows the hl parameter, so the booking UI matches the site language.
          const want = cfg.bookingEmbed + (cfg.bookingEmbed.includes('?') ? '&' : '?') + 'hl=' + encodeURIComponent(hl);
          if (frame.getAttribute('src') !== want) frame.setAttribute('src', want);
          dlg.showModal();
        });
        dlg.addEventListener('click', (e) => { if (e.target === dlg || e.target.closest('[data-close]')) dlg.close(); });
      }
    }
    if (cfg.turnstile) {
      contactCfg.api = true; contactCfg.sitekey = cfg.turnstile;
      composerMode();
      const loadTs = () => { loadTurnstile().then(mountTurnstile).catch(() => {}); };
      // Only fetch the spam check when someone is near the form or starts typing.
      composer.addEventListener('focusin', loadTs, { once: true });
      if ('IntersectionObserver' in window) {
        const o = new IntersectionObserver((en) => { if (en.some((x) => x.isIntersecting)) { o.disconnect(); loadTs(); } }, { rootMargin: '400px' });
        o.observe(composer);
      } else loadTs();
    }
  }).catch(() => {});

  // How long the form was open goes along with it: people take seconds, form-filling bots take none.
  let composerAt = 0;
  composer.addEventListener('focusin', () => { if (!composerAt) composerAt = Date.now(); });
  composer.addEventListener('submit', async (e) => {
    e.preventDefault();
    const f = composer;
    const name = f.name.value.trim(), msg = f.msg.value.trim(), reason = f.reason.value, email = f.email.value.trim();
    if (!name || !msg) { showErr('contact.err'); (name ? f.msg : f.name).focus(); return; }
    composerErr.hidden = true;

    if (!contactCfg.api) {
      const subject = `${t('subject.' + reason)} | ${name}`;
      location.href = `mailto:${EMAIL}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(msg + '\n\n' + name)}`;
      toast(t('contact.opened'));
      return;
    }
    if (!f.email.checkValidity() || !email) { showErr('contact.errEmail'); f.email.focus(); return; }
    const token = window.turnstile && contactCfg.widget != null ? window.turnstile.getResponse(contactCfg.widget) : '';
    if (!token) { showErr('contact.errCaptcha'); return; }

    sendBtn.setAttribute('aria-busy', 'true');
    try {
      const r = await fetch('/api/contact', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, email, msg, reason, token, website: f.website.value, lang, ft: composerAt ? Date.now() - composerAt : 0 })
      });
      const d = await r.json().catch(() => ({}));
      if (!r.ok || !d.ok) {
        showErr(d.error === 'rate' ? 'contact.errRate' : d.error === 'captcha' ? 'contact.errCaptcha' : d.error === 'invalid' ? 'contact.errEmail' : 'contact.errSend');
        if (window.turnstile) window.turnstile.reset(contactCfg.widget);
        return;
      }
      f.reset(); composerAt = 0; f.hidden = true; doneBox.hidden = false; doneBox.focus();
      if (window.turnstile) window.turnstile.reset(contactCfg.widget);
    } catch {
      showErr('contact.errSend');
    } finally {
      sendBtn.removeAttribute('aria-busy');
    }
  });
  $('[data-composer-again]').addEventListener('click', () => { doneBox.hidden = true; composer.hidden = false; composer.name.focus(); });

  /* --------------------------------------------------------------- biko */
  let bikoBusy = false;
  function biko() {
    if (bikoBusy) return; bikoBusy = true;
    const el = $('[data-biko]'); const lines = t('biko');
    $('[data-biko-say]').textContent = lines[(Math.random() * lines.length) | 0];
    el.classList.remove('walk'); void el.offsetWidth; el.classList.add('walk');
    setTimeout(() => { el.classList.remove('walk'); bikoBusy = false; }, 7200);
  }

  /* ------------------------------------------------------------ palette */
  const pal = $('[data-palette]'), palIn = $('[data-palette-input]'), palList = $('[data-palette-list]');
  let palItems = [], palSel = 0;
  function commands() {
    const go = [['#projects', 'nav.projects'], ['#work', 'nav.work'], ['#demo', 'board.title'], ['#path', 'nav.path'], ['#now', 'nav.now'], ['#visits', 'nav.visits'], ['#contact', 'nav.contact']]
      .map(([h, k]) => ({ label: t(k), hint: t('cmd.go'), run: () => goTo(h) }));
    const projects = P.map((p, i) => ({ label: p.title, hint: t('nav.projects'), run: () => openSheet(i) }));
    return [
      ...go,
      { label: t('post.create'), hint: 'Ankara', run: () => $('.post-open').click() },
      { label: t('print.try'), hint: 'Çipik', run: () => { openSheet(P.findIndex(p => p.id === 'chip')); $('[data-printer-toggle]').click(); } },
      { label: t('cmd.theme'), hint: 'T', run: () => { toggleTheme(); toast(t('toast.theme')); } },
      { label: t('cmd.lang'), hint: lang.toUpperCase(), run: openLangs },
      { label: t('cmd.copy'), hint: EMAIL, run: copyEmail },
      { label: t('cmd.vcard'), hint: '.vcf', run: downloadVcard },
      { label: t('cmd.pause'), hint: 'P', run: toggleQueue },
      { label: t('cmd.tune'), hint: 'Spotify', run: openTune },
      ...projects,
      { label: 'LinkedIn', hint: 'linkedin.com/in/bcvk', run: () => window.open('https://linkedin.com/in/bcvk', '_blank', 'noopener') },
      { label: 'GitHub', hint: 'github.com/bcvk', run: () => window.open('https://github.com/bcvk', '_blank', 'noopener') },
      { label: t('cmd.biko'), hint: '🐐', run: biko },
      { label: t('cmd.top'), hint: '', run: () => scrollTo({ top: 0, behavior: reduced.matches ? 'auto' : 'smooth' }) }
    ];
  }
  const norm = (s) => s.toLocaleLowerCase(hl).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  function renderPalette() {
    const q = norm(palIn.value.trim());
    palItems = commands().filter((c) => !q || norm(c.label + ' ' + c.hint).includes(q));
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    if (!palItems.length) { palList.innerHTML = `<li class="empty">${t('palette.none')}</li>`; return; }
    palList.innerHTML = palItems.map((c, i) => `<li role="option" id="cmd-${i}" aria-selected="${i === palSel}" data-i="${i}"><span>${esc(c.label)}</span><small>${esc(c.hint)}</small></li>`).join('');
    palIn.setAttribute('aria-activedescendant', 'cmd-' + palSel);
    const sel = palList.children[palSel]; if (sel && sel.scrollIntoView) sel.scrollIntoView({ block: 'nearest' });
  }
  function openPalette() { if (pal.open) return; palIn.value = ''; palSel = 0; renderPalette(); pal.showModal(); palIn.focus(); }
  function runPalette(i) { const c = palItems[i]; if (!c) return; pal.close(); setTimeout(c.run, 30); }
  palIn.addEventListener('input', () => { palSel = 0; renderPalette(); });
  palIn.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); palSel = (palSel + 1) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); palSel = (palSel - 1 + palItems.length) % Math.max(1, palItems.length); renderPalette(); }
    else if (e.key === 'Enter') { e.preventDefault(); runPalette(palSel); }
  });
  palList.addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) runPalette(+li.dataset.i); });
  pal.addEventListener('click', (e) => { if (e.target === pal) pal.close(); });

  /* ------------------------------------------------------------ keyboard */
  let typed = '';
  addEventListener('keydown', (e) => {
    if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); pal.open ? pal.close() : openPalette(); return; }
    const tag = (e.target.tagName || '').toLowerCase();
    if (tag === 'input' || tag === 'textarea' || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '/') { e.preventDefault(); openPalette(); return; }
    if (e.key.length === 1) {
      typed = (typed + e.key.toLowerCase()).slice(-4);
      if (typed === 'biko') { biko(); typed = ''; }
    }
  });

  /* ---------------------------------------------------------- path keys */
  $$('.step').forEach((s, i, all) => {
    s.addEventListener('click', () => renderStep(i));
    s.addEventListener('keydown', (e) => {
      let n = null;
      if (e.key === 'ArrowRight' || e.key === 'ArrowDown') n = (i + 1) % all.length;
      if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') n = (i - 1 + all.length) % all.length;
      if (n !== null) { e.preventDefault(); renderStep(n); all[n].focus(); }
    });
  });

  /* --------------------------------------------------------------- wire */
  document.addEventListener('click', (e) => {
    const a = e.target.closest('[data-action]'); if (!a) return;
    const act = a.dataset.action;
    if (act === 'theme') toggleTheme();
    else if (act === 'palette') openPalette();
    else if (act === 'copy-email') copyEmail();
    else if (act === 'vcard') downloadVcard();
    else if (act === 'queue-pause') toggleQueue();
    else if (act === 'tune') openTune();
  });
  $$('[data-filter]').forEach((c) => c.addEventListener('click', () => applyFilter(c.dataset.filter)));
  $$('[data-traffic]').forEach((b) => b.addEventListener('click', () => {
    $$('[data-traffic]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    if (queue) queue.setTraffic(b.dataset.traffic);
  }));
  const mac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
  $$('[data-modkey]').forEach((k) => { k.textContent = mac ? '⌘' : 'Ctrl'; });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => { if (!store.get('bp-theme')) setTheme(e.matches ? 'dark' : 'light', false); });

  applyLang();
  tick(); setInterval(tick, 15000);
  onScroll();
  const start = () => {
    queue = new Queue($('.board__canvas'));
    syncPauseLabel();
    requestAnimationFrame(() => $('.hero').classList.add('is-ready'));
  };
  if (document.fonts && document.fonts.ready) Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 900))]).then(start); else start();
})();
