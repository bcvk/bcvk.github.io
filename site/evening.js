/* Day turns into evening over Ankara. Loaded by sky.js after the page has finished loading. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const root = document.documentElement;
  const hero = $('.hero'), track = hero.parentElement, topbar = $('.topbar'), line = $('.evening__line');
  const closing = $('.closing');
  const roomy = matchMedia('(prefers-reduced-motion:no-preference) and (min-height:540px)');
  const calm = matchMedia('(prefers-reduced-motion:reduce)');
  const dark = () => root.dataset.theme === 'dark';
  const clamp = n => Math.min(1, Math.max(0, n));
  const part = (p, a, b) => { const t = clamp((p - a) / (b - a)); return t * t * (3 - 2 * t); };

  // Every lit window in the night print: x, y, width, height in the 1914 x 822 drawing.
  const panes = '1443,730,18,20 1407,730,16,20 1370,730,17,19 1600,681,20,18 1632,681,28,15 1671,571,14,17 887,745,20,12 1635,576,25,12 1133,725,20,14 1698,591,25,10 1492,728,17,10 1906,548,8,26 732,680,17,7 1221,749,9,12 1221,723,9,11 806,671,26,8 1221,711,11,8 1663,501,3,34 1344,655,12,7 1250,710,10,9 1178,711,15,5 506,692,13,10 978,606,14,7 1138,748,14,6 1745,569,6,8 860,746,19,5 386,743,6,9 1162,725,10,7 1495,638,5,8 1679,602,6,8 1767,570,6,8 1804,537,5,8 942,745,12,6 1815,537,6,7 1043,715,6,7 699,759,7,7 922,745,6,7 1513,637,10,5 1615,502,9,8 1182,728,8,6 688,759,6,7 1784,570,5,7 1495,621,5,7 1345,641,5,6 990,699,4,8 754,657,11,5 647,686,8,4 1062,700,10,4 759,780,11,5 1531,638,5,6 1119,676,12,5 901,763,6,5 1804,556,4,8 963,610,10,4 636,659,6,4 1671,601,3,8 653,656,8,4 786,659,8,4 669,714,8,3 794,728,5,5 776,658,4,5 397,697,7,7 1805,575,4,6 1469,638,3,6 1260,729,5,4 861,762,8,5 593,715,5,5 1680,616,4,5 608,664,11,3 586,688,6,3 1822,574,4,5 1494,741,6,4 1230,627,6,3 564,728,4,5 349,742,7,3 1363,657,4,5 1333,642,4,4 822,761,4,5 442,736,17,4 433,698,5,4 1481,623,4,5 1375,656,3,5 1252,724,2,9 785,729,4,4 680,684,4,4 653,753,3,5 557,690,9,6 1135,666,3,5 1082,635,9,4 833,746,5,4 823,746,4,4 293,719,9,3 1635,525,4,4 1374,672,4,4 754,681,6,3 588,726,8,2 387,721,4,4 1770,539,3,5 1515,622,5,4 1481,638,4,3 794,716,5,3 1561,585,3,4 472,738,4,3 397,747,3,5 1786,538,2,4 1647,598,4,4 1611,515,4,4 1579,586,3,3 1301,643,3,3 1103,634,4,2 385,694,3,6 1468,623,2,4 1364,642,2,4 1198,728,2,4 848,613,2,4 779,678,7,3 395,720,4,2 374,698,2,5 1746,591,5,2 1549,590,3,2 1364,672,2,3 1230,638,2,3 1165,709,3,2 842,674,3,3 727,659,4,2 488,699,8,4 1715,574,3,2 1188,632,3,3 936,690,2,3 717,761,3,2 659,647,7,5 595,752,3,2 434,689,2,3 425,699,3,2 374,727,2,3 1726,574,2,2 1471,708,6,3 1426,613,2,3 785,717,2,2 536,693,2,2 499,675,2,2 378,742,2,3'.split(' ').map(s => s.split(',').map(Number));
  // A fixed shuffle, so the same windows come on in the same order on every visit.
  let seed = 2026;
  const turn = panes.map((_, i) => [(seed = seed * 16807 % 2147483647), i]).sort((a, b) => a[0] - b[0]).map(a => a[1]);
  const rank = []; turn.forEach((pane, i) => { rank[pane] = i; });
  const halo = document.createElement('canvas'); halo.width = halo.height = 64;
  {
    const c = halo.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, '#ffc873cc'); g.addColorStop(.35, '#ff9f4a55'); g.addColorStop(1, '#ff9f4a00');
    c.fillStyle = g; c.fillRect(0, 0, 64, 64);
  }
  // The print has its lights on. A window that is still off gets dark glass drawn over it.
  // The glow is separate, because the lights in the print already have some of their own.
  function windows(ctx, X, Y, scale, rtl, night, lit, glow = lit) {
    panes.forEach(([x, y, w, h], i) => {
      const on = lit(i), edge = 1.2 * scale;
      const left = X(rtl ? x + w : x), top = Y(y), wide = w * scale, high = h * scale;
      if (on < 1) {
        ctx.globalAlpha = (1 - on) * night; ctx.fillStyle = '#132542';
        ctx.fillRect(left - edge, top - edge, wide + 2 * edge, high + 2 * edge);
      }
      const warm = glow(i);
      if (warm <= 0) return;
      const flash = 4 * warm * (1 - warm), size = (Math.max(w, h) * 2.4 + 9) * scale * (1 + flash * .9);
      ctx.globalAlpha = night * warm * (.42 + .5 * flash);
      ctx.drawImage(halo, left + wide / 2 - size / 2, top + high / 2 - size / 2, size, size);
    });
    ctx.globalAlpha = 1;
  }

  /* ---------------------------------------------------------------- first screen */
  const plate = kind => {
    const el = document.createElement('div'), art = document.createElement('div');
    el.className = 'plate plate--' + kind; art.className = 'skyline'; el.append(art); el.setAttribute('aria-hidden', 'true');
    return el;
  };
  const day = plate('day'), nightfall = plate('night');
  const show = (el, n) => { el.style.opacity = n; el.style.visibility = n > 0 ? 'visible' : ''; };
  let lineBox = null, words = [], place = -1, goal = 0, frame = 0, before = 0, lights = 0, asleep = 0, dusk = 0;
  const scene = {
    night: 0, awake: 1, box: null,
    paint(ctx, X, Y, scale, rtl) {
      if (scene.night <= 0 || dark() && !asleep) return;
      const all = panes.length, sweep = (n, place) => clamp((n * (all + 14) - place) / 14);
      const on = i => sweep(lights, rank[i]);
      // At night the lights that come on last are the first to go out.
      const lit = dark() ? i => Math.max(on(i), 1 - sweep(asleep, all - 1 - rank[i])) : on;
      windows(ctx, X, Y, scale, rtl, scene.night, lit, on);
    }
  };
  function apply(p) {
    const leave = part(p, .02, .2);
    hero.style.setProperty('--leave', leave.toFixed(3));
    hero.classList.toggle('is-leaving', leave > 0);
    hero.classList.toggle('is-gone', leave >= 1);
    // Stars keep clear of the text that is on the sky right now.
    scene.box = leave >= 1 ? lineBox : null;
    lights = clamp((p - .5) / .36);
    if (dark()) {
      // The night theme starts at night. The city falls asleep, and then its lights come back.
      asleep = part(p, .08, .4); dusk = 1;
      scene.night = 1; scene.awake = 1 - asleep * (1 - part(lights, 0, 1));
      show(day, 0); show(nightfall, 1 - scene.awake);
    } else {
      const glow = part(p, .12, .42);
      scene.night = part(p, .38, .64); scene.awake = 1; asleep = 0; dusk = glow;
      day.style.setProperty('--glow', glow.toFixed(3)); show(day, p > 0 ? 1 : 0); show(nightfall, scene.night);
    }
    words.forEach((word, i) => {
      const t = part(p, .46 + i * .045, .6 + i * .045);
      word.style.opacity = t; word.style.translate = '0 ' + ((1 - t) * .38).toFixed(3) + 'em';
    });
    header();
  }
  function header() {
    const bar = topbar.offsetHeight / 2;
    const overHero = roomy.matches && place > 0 && hero.getBoundingClientRect().bottom > bar + 34;
    topbar.classList.toggle('over-sky', overHero);
    topbar.classList.toggle('over-night', overHero && dusk > .3 || closing.getBoundingClientRect().top < bar);
  }
  function aim() {
    lineBox = { left: line.offsetLeft - 12, right: line.offsetLeft + line.offsetWidth + 12, top: line.offsetTop - 8, bottom: line.offsetTop + line.offsetHeight + 12 };
    const held = hero.offsetHeight, pin = parseFloat(getComputedStyle(hero).top) || 0;
    goal = clamp((pin - track.getBoundingClientRect().top) / Math.max(1, track.offsetHeight - held));
  }
  function step(now) {
    const dt = Math.min(.05, (now - before) / 1000 || .016); before = now;
    // Glide after the wheel, so one notch does not jump the light.
    place += (goal - place) * (1 - Math.exp(-11 * dt));
    if (Math.abs(goal - place) < .0006) place = goal;
    apply(place);
    frame = place === goal ? 0 : requestAnimationFrame(step);
  }
  function scrolled() {
    if (!hero.scene) { header(); return; }
    aim();
    if (goal === place) header();
    else if (!frame) { before = performance.now(); frame = requestAnimationFrame(step); }
  }
  function setup() {
    if (roomy.matches) {
      if (!day.isConnected) hero.querySelector('.skyline').after(day, nightfall);
      if (!words.length) {
        const text = line.textContent.trim().split(/\s+/);
        line.textContent = '';
        words = text.map((word, i) => {
          const span = document.createElement('span'); span.textContent = word;
          line.append(...(i ? [' ', span] : [span])); return span;
        });
      }
      hero.append(line); hero.scene = scene;
      aim(); place = goal; apply(place);
    } else if (hero.scene) {
      apply(0); place = 0; hero.scene = null;
      words.forEach(word => word.removeAttribute('style')); track.append(line);
    }
  }
  setup();
  roomy.addEventListener('change', setup);
  addEventListener('scroll', scrolled, { passive: true });
  addEventListener('resize', scrolled, { passive: true });
  new MutationObserver(() => { if (hero.scene) apply(place); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });

  /* ---------------------------------------------------------------- the same city, at the end */
  const city = closing.querySelector('.closing__city'), art = city.querySelector('.skyline');
  const canvas = city.querySelector('canvas'), ctx = canvas.getContext('2d');
  const form = $('[data-composer]'), done = $('[data-composer-done]');
  const rtl = root.dir === 'rtl';
  const level = panes.map(() => 0);
  let wide = 0, high = 0, running = 0, then = 0;
  const wanted = () => {
    if (!done.hidden) return panes.length;
    const written = form.elements.name.value.length + form.elements.email.value.length + form.elements.msg.value.length;
    return Math.min(panes.length, 9 + written);
  };
  function drawCity() {
    const box = art.getBoundingClientRect();
    const scale = Math.max(box.width / 1914, box.height / 822);
    const from = (wide - scale * 1914) * parseFloat(getComputedStyle(art).backgroundPositionX) / 100, top = high - scale * 822;
    ctx.clearRect(0, 0, wide, high);
    windows(ctx, x => rtl ? wide - from - scale * x : from + scale * x, y => top + y * scale, scale, rtl, 1, i => level[i]);
  }
  function settle(now) {
    const dt = calm.matches ? 9 : Math.min(.05, (now - then) / 1000 || .016), count = wanted();
    let moving = false; then = now;
    level.forEach((n, i) => {
      const to = rank[i] < count ? 1 : 0;
      if (n === to) return;
      level[i] = to ? Math.min(1, n + dt * 2.4) : Math.max(0, n - dt * 2.4);
      moving = true;
    });
    drawCity();
    running = moving ? requestAnimationFrame(settle) : 0;
  }
  const wake = () => { if (!running && wide) { then = performance.now(); running = requestAnimationFrame(settle); } };
  const near = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    near.disconnect(); city.classList.add('is-near');
    new ResizeObserver(() => {
      const ratio = Math.min(devicePixelRatio || 1, 1.75);
      wide = art.clientWidth; high = art.clientHeight;
      canvas.width = Math.round(wide * ratio); canvas.height = Math.round(high * ratio);
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
      drawCity(); wake();
    }).observe(city);
  }, { rootMargin: '900px' });
  near.observe(closing);
  form.addEventListener('input', wake);
  form.addEventListener('reset', () => setTimeout(wake));
  new MutationObserver(wake).observe(done, { attributes: true, attributeFilter: ['hidden'] });
})();
