/* New Year snow on the two hero buttons. boot.js adds .winter from 15 December to 7 January,
   and the rest of the year this file does nothing.
   A tap adds a snowball and a drag rolls one. Three make a snowman, a fourth brings it down. */
(() => {
  'use strict';
  const root = document.documentElement;
  const row = document.querySelector('.hero__actions');
  if (!root.classList.contains('winter') || !row) return;

  const { T } = JSON.parse(document.getElementById('bp-data').textContent);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const facing = root.dir === 'rtl' ? -1 : 1;     // towards the sun in the artwork
  const FULL = 3, SIZES = [13, 10, 7.8, 7], TAU = Math.PI * 2;
  const clamp = (n, a = 0, b = 1) => Math.min(b, Math.max(a, n));
  const rand = (a, b) => a + Math.random() * (b - a);
  const easeOut = (t) => 1 - (1 - t) ** 3;
  const popIn = (t) => t <= 0 ? 0 : t >= 1 ? 1 : 1 + 2.6 * (t - 1) ** 3 + 1.6 * (t - 1) ** 2;

  const DAY = { snow: '#ffffff', shade: '#c6d9ea', line: '#7d9cb8', twig: '#6b452c', coal: '#10243b', cap: '#2f6ea5', spark: '#f08a1c' };
  const NIGHT = { snow: '#f7fbff', shade: '#a6c0de', line: '#5c7ca3', twig: '#c99a6b', coal: '#10243b', cap: '#4f93cf', spark: '#ffd98a' };
  const RED = '#e4432a', CARROT = '#ff8b2c';
  const ink = () => root.dataset.theme === 'dark' ? NIGHT : DAY;

  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d');
  canvas.className = 'snow-canvas';
  canvas.setAttribute('aria-hidden', 'true');

  let width = 0, height = 0, ox = 0, oy = 0, frame = 0, last = 0, now = 1;
  let held = null, press = null, dragged = false;
  let bodies = [], flights = [], motes = [];

  /* ------------------------------------------------------------- ledges */
  // One ledge per button: the snow lying on it and the snowballs stacked there.
  const ledges = [...row.querySelectorAll('.btn')].map((btn, i) => {
    const zone = document.createElement('button');
    zone.type = 'button'; zone.className = 'snow-zone';
    zone.setAttribute('aria-label', T['snow.add'] + ': ' + btn.textContent.trim());
    return { btn, zone, i, seed: i * 2.7 + 1.3, fill: [], at: i ? .62 : .7, balls: [], n: 0,
      phase: 'idle', since: 0, dir: 1, hit: -9, dressed: 0, landAt: 0 };
  });

  // The buttons are pills: how far their top edge drops at x.
  function pill(L, x) {
    const R = L.h / 2, d = x < R ? R - x : x > L.w - R ? x - L.w + R : 0;
    return R - Math.sqrt(Math.max(0, R * R - d * d));
  }
  const inset = (L) => 6 * L.s;
  function edge(L, x) {
    const t = clamp(Math.min(x, L.w - x) - inset(L), 0, 17 * L.s) / (17 * L.s);
    return Math.sqrt(t * (2 - t));
  }
  function depth(L, x) {
    const cell = clamp(Math.round(x / 2), 0, L.fill.length - 1);
    const bumps = 1 + .2 * Math.sin(x * .071 + L.seed) + .14 * Math.sin(x * .163 + L.seed * 2.3);
    return 8.5 * L.s * bumps * edge(L, x) * (.3 + .7 * L.fill[cell]);
  }
  const surface = (L, x) => L.y + pill(L, x) - depth(L, x);
  const onLedge = (L, x) => x > inset(L) && x < L.w - inset(L);
  const lip = (L, x) => (1.6 + 3.6 * Math.max(0, Math.sin(x * .19 / L.s + L.seed * 3)) ** 2
    + 1.6 * Math.max(0, Math.sin(x * .083 + L.seed))) * edge(L, x) * L.s;
  // Scoop snow out around x (amount < 0) or let it settle back (amount > 0).
  function pack(L, x, reach, amount) {
    for (let i = Math.floor((x - reach) / 2); i <= (x + reach) / 2; i++) {
      if (i < 0 || i >= L.fill.length) continue;
      const near = 1 - ((i * 2 - x) / reach) ** 2;
      if (near > 0) L.fill[i] = clamp(L.fill[i] + amount * near);
    }
  }
  const safeX = (L, x) => { const m = Math.min(L.w / 2, L.h * .42 + 6 * L.s); return clamp(x, m, L.w - m); };
  const stackX = (L) => safeX(L, L.at * L.w);
  // Centre of the k-th ball, measured in the button's own space.
  function rest(L, k) {
    let y = L.y + pill(L, stackX(L)) - 5 * L.s - SIZES[0] * L.s;
    for (let j = 1; j <= k; j++) y -= (SIZES[j - 1] + SIZES[j]) * .84 * L.s;
    return { x: stackX(L) + [0, .9, -.5, 1.6][k] * L.s, y };
  }
  function lean(L) {
    if (L.phase !== 'wobble') return 0;
    const t = now - L.since;
    return Math.sin(t * 17) * .075 * Math.min(1, t * 4) + L.dir * .6 * clamp((t - .4) / .5) ** 2;
  }
  // The same centre once the whole stack leans over its foot.
  function place(L, k) {
    const p = rest(L, k), a = lean(L), fx = stackX(L), fy = rest(L, 0).y + SIZES[0] * L.s;
    const dx = p.x - fx, dy = p.y - fy;
    return { x: fx + dx * Math.cos(a) - dy * Math.sin(a), y: fy + dx * Math.sin(a) + dy * Math.cos(a) };
  }

  /* ------------------------------------------------------------ building */
  function puff(x, y, count, force = 1) {
    if (reduced.matches) return;
    for (let i = 0; i < count; i++) {
      const a = rand(0, TAU), v = rand(14, 62) * force;
      motes.push({ x, y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 26 * force, r: rand(.7, 2.1), age: 0, life: rand(.45, .95) });
    }
  }
  function knockHat(L) {
    const p = place(L, FULL - 1);
    bodies.push({ kind: 'hat', L, x: p.x + L.x, y: p.y - 7 * L.s, vx: L.dir * -52, vy: -185, r: 4, a: lean(L), age: 0, life: 1.6 });
  }
  function settle(L, k, r) {
    L.balls[k] = { r, grown: now, a: rand(0, TAU) };
    L.hit = now; L.zone.dataset.balls = L.balls.length;
    if (k === FULL - 1) L.dressed = now;
    if (k === FULL) {
      L.phase = 'wobble'; L.since = now; L.dir = Math.random() < .5 ? -1 : 1;
      if (!reduced.matches) knockHat(L); // the fourth ball lands on it
    }
  }
  // x is where the snow comes from; r > 0 means a ball that was already rolled there.
  function add(L, x, r = 0) {
    if (L.phase !== 'idle' || L.n > FULL) return false;
    const k = L.n++;
    if (reduced.matches) {
      if (!k) L.at = x / L.w;
      settle(L, k, SIZES[k] * L.s);
      if (k === FULL) clear(L);
      return true;
    }
    if (!k) L.at = safeX(L, x) / L.w;
    const foot = stackX(L), near = SIZES[0] * L.s + 9;
    if (Math.abs(x - foot) < near) x = foot + (x === foot ? (foot > L.w / 2 ? -1 : 1) : Math.sign(x - foot)) * near;
    if (!onLedge(L, x)) x = foot - Math.sign(x - foot) * near;
    x = clamp(x, inset(L) + 4, L.w - inset(L) - 4);
    const wait = Math.max(0, L.landAt - .3 - now), time = k ? .52 : .4;
    L.landAt = now + wait + time;
    flights.push({ L, k, x, r, from: now + wait, time, scooped: false });
    wake();
    return true;
  }
  function clear(L) {
    L.balls = []; L.n = 0; L.dressed = 0; L.phase = 'idle'; L.fill.fill(1); L.zone.dataset.balls = 0;
  }
  function crumble(x, y, r, vx = 0) {
    puff(x, y, 7 + r | 0, .8 + r / 16);
    for (let i = 0; i < 2 + r / 5; i++) {
      bodies.push({ kind: 'crumb', x: x + rand(-r, r) * .5, y: y - rand(0, r) * .5, vx: vx * .4 + rand(-70, 70),
        vy: rand(-120, -40), r: rand(1.8, 2.6 + r * .12), a: 0, age: 0, life: rand(.9, 1.7) });
    }
  }
  function fall(L, push = 1) {
    const whole = L.balls.length >= FULL && L.dressed;
    L.balls.forEach((ball, k) => {
      const p = place(L, k), x = p.x + L.x, vx = L.dir * (18 + 34 * k) * push + rand(-14, 14);
      if (!k) { crumble(x, p.y, ball.r, vx); return; }
      bodies.push({ kind: whole && k === FULL - 1 ? 'head' : 'ball', L, x, y: p.y, vx, vy: rand(-90, -40) - 12 * k,
        r: ball.r, a: lean(L), age: 0, life: 4 });
    });
    if (whole) {
      const p = place(L, FULL - 1);
      if (L.balls.length === FULL) knockHat(L);
      bodies.push({ kind: 'toy', L, x: p.x + L.x + facing * 20 * L.s, y: p.y + 6, vx: facing * 40, vy: -120, r: 3, a: 0, age: 0, life: 1.2 });
      for (const side of [-1, 1]) bodies.push({ kind: 'twig', L, x: p.x + L.x + side * 12, y: p.y + 12, vx: side * rand(30, 70), vy: rand(-130, -70), r: 3, a: side, age: 0, life: 1.1 });
    }
    // Any ball still on its way lands on nothing and breaks up too.
    flights = flights.filter((f) => f.L !== L);
    L.balls = []; L.n = 0; L.dressed = 0; L.phase = 'down'; L.since = now; L.zone.dataset.balls = 0;
    wake();
  }

  /* ------------------------------------------------------------- physics */
  function flightAt(f) {
    const { L, k } = f, u = clamp((now - f.from) / f.time), size = SIZES[k] * L.s;
    const r = f.r ? f.r + (size - f.r) * u : 2.5 + (size - 2.5) * easeOut(clamp(u * 1.7));
    const to = place(L, k), x0 = f.x, y0 = surface(L, x0) - r + 2;
    if (!k) { const x = x0 + (to.x - x0) * easeOut(u); return { x, y: surface(L, x) - r + 2 + (to.y - surface(L, to.x) + size - 2) * u, r, a: (x - x0) / r }; }
    const g = clamp((u - .22) / .78), top = Math.min(y0, to.y) - 15 * L.s;
    const cy = 2 * top - (y0 + to.y) / 2;
    return { x: x0 + (to.x - x0) * g, y: (1 - g) ** 2 * y0 + 2 * g * (1 - g) * cy + g * g * to.y, r, a: g * 5 * Math.sign(to.x - x0) };
  }
  function ledgeUnder(b) {
    return ledges.find((L) => onLedge(L, b.x - L.x) && b.y < L.y + L.h * .5 + pill(L, b.x - L.x) && b.y + b.r > surface(L, b.x - L.x));
  }
  function thrown(b) {
    for (const L of ledges) {
      const x = b.x - L.x;
      if (L.phase === 'idle' && L.balls.length && L.n === L.balls.length) {
        const top = place(L, L.n - 1), r = L.balls[L.n - 1].r;
        if (b.vy > 0 && Math.abs(x - top.x) < r + 5 && b.y > top.y - r - b.r && b.y < top.y) {
          settle(L, L.n++, b.r); puff(b.x, b.y + b.r, 5, .6); return true;
        }
        const struck = L.balls.some((ball, k) => { const p = place(L, k); return Math.hypot(p.x - x, p.y - b.y) < ball.r + b.r; });
        if (struck && Math.hypot(b.vx, b.vy) > 330) { L.dir = Math.sign(b.vx) || 1; fall(L, 2.2); crumble(b.x, b.y, b.r, b.vx); return true; }
      }
    }
    const L = ledgeUnder(b);
    if (!L) return false;
    const x = b.x - L.x;
    if (!L.n && L.phase === 'idle' && Math.abs(b.vx) < 420) { L.at = safeX(L, x) / L.w; L.n = 1; settle(L, 0, b.r); puff(b.x, b.y + b.r, 6, .6); }
    else { crumble(b.x, b.y, b.r, b.vx); pack(L, x, 24, .8); }
    return true;
  }
  function step(b, dt) {
    b.age += dt;
    const light = b.kind === 'hat' || b.kind === 'toy' || b.kind === 'twig';
    b.vy += (light ? 520 : 900) * dt;
    if (light) { b.vx *= 1 - dt; b.a += (b.vx > 0 ? 3.4 : -3.4) * dt; }
    b.x += b.vx * dt; b.y += b.vy * dt;
    if (b.kind === 'throw') return !thrown(b) && b.y < height + 20;
    if (!light) {
      const L = b.vy > -20 && ledgeUnder(b);
      if (L) {
        const x = b.x - L.x;
        if (b.kind === 'ball') { crumble(b.x, b.y, b.r, b.vx); pack(L, x, 26, .7); return false; }
        const slope = (surface(L, x + 3) - surface(L, x - 3)) / 6, s = Math.hypot(1, slope);
        const along = (b.vx + b.vy * slope) / s, away = (b.vx * slope - b.vy) / s;
        const keep = Math.max(0, -away) * .28;
        const roll = along * (1 - (b.kind === 'head' ? .1 : 2) * dt) + (b.kind === 'head' ? Math.sign(b.vx || 1) * 150 * dt : 0);
        b.vx = (roll + keep * slope) / s; b.vy = (roll * slope - keep) / s;
        b.y = surface(L, x) - b.r;
      }
      b.a += b.vx / b.r * dt;
    }
    return b.age < b.life && b.y < height + 20;
  }
  function update(dt) {
    let busy = Boolean(held);
    for (const L of ledges) {
      for (let i = 0; i < L.fill.length; i++) if (L.fill[i] < 1) { L.fill[i] = Math.min(1, L.fill[i] + dt * .16); busy = true; }
      if (L.phase === 'wobble') { busy = true; if (now - L.since > .92) fall(L); }
      if (L.phase === 'down') { busy = true; if (now - L.since > .55) L.phase = 'idle'; }
      if (now - L.hit < .7 || (L.dressed && now - L.dressed < 3.4)) busy = true;
    }
    for (const f of flights.slice()) {
      const { L, k } = f;
      if (now < f.from) continue;
      if (!f.scooped) { f.scooped = true; if (!f.r) pack(L, f.x, 17 * L.s, -.85); }
      if (now < f.from + f.time || L.balls.length < k) continue;
      flights.splice(flights.indexOf(f), 1);
      settle(L, k, SIZES[k] * L.s);
      const p = place(L, k); puff(p.x + L.x, p.y + SIZES[k] * L.s, k ? 5 : 7, .55);
    }
    const loose = bodies; bodies = [];
    bodies.push(...loose.filter((b) => step(b, dt)));
    motes = motes.filter((m) => {
      m.age += dt; m.vy += 190 * dt; m.vx *= 1 - 1.6 * dt; m.x += m.vx * dt; m.y += m.vy * dt;
      return m.age < m.life;
    });
    return busy || flights.length > 0 || bodies.length > 0 || motes.length > 0;
  }

  /* ------------------------------------------------------------- drawing */
  function ball(x, y, r, a, q = 0) {
    const c = ink();
    ctx.save(); ctx.translate(x, y + r * q); ctx.scale(1 + q, 1 - q);
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.fillStyle = c.shade; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.beginPath(); ctx.arc(facing * r * .2, -r * .24, r * .98, 0, TAU); ctx.fillStyle = c.snow; ctx.fill();
    // Dimples show the ball turning as it rolls.
    ctx.rotate(a); ctx.fillStyle = c.shade; ctx.globalAlpha = .75;
    if (r > 5) for (const [dx, dy, s] of [[.45, .1, .1], [-.3, -.42, .08], [-.2, .5, .12]]) {
      ctx.beginPath(); ctx.ellipse(dx * r, dy * r, s * r * 1.5, s * r, .4, 0, TAU); ctx.fill();
    }
    ctx.restore();
    ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.lineWidth = .9; ctx.strokeStyle = c.line; ctx.stroke();
    ctx.restore();
  }
  function face(r, wide, grow = 1) {
    const c = ink(), u = r / 7.8;
    ctx.fillStyle = c.coal;
    for (const side of [-1, 1]) { ctx.beginPath(); ctx.arc(side * 2.7 * u + facing * .9 * u, -1.5 * u, (wide ? 1.55 : 1.15) * u * grow, 0, TAU); ctx.fill(); }
    ctx.lineWidth = .95 * u; ctx.lineCap = 'round'; ctx.strokeStyle = c.coal; ctx.beginPath();
    if (wide) ctx.arc(facing * .6 * u, 4.3 * u, 1.25 * u, 0, TAU);
    else ctx.arc(facing * .6 * u, 1.9 * u, 3 * u * grow, .5, Math.PI - .5);
    ctx.stroke();
    ctx.beginPath(); ctx.moveTo(facing * .4 * u, -.5 * u); ctx.lineTo(facing * (.4 + 7.4 * grow) * u, 1.3 * u); ctx.lineTo(facing * .4 * u, 2 * u); ctx.closePath();
    ctx.fillStyle = CARROT; ctx.fill(); ctx.lineWidth = .6 * u; ctx.strokeStyle = '#b9500f'; ctx.stroke();
  }
  // Origin: the crown of the head. Projects wears a New Year hat, the contact button a postman's cap.
  function hat(L, u) {
    const c = ink(); ctx.lineJoin = 'round';
    if (L.i === 0) {
      ctx.beginPath(); ctx.moveTo(-6 * u, 1 * u); ctx.quadraticCurveTo(-4.5 * u, -8 * u, facing * -1 * u, -9.5 * u);
      ctx.quadraticCurveTo(facing * -8 * u, -8 * u, facing * -9.5 * u, -2.2 * u); ctx.quadraticCurveTo(facing * -5 * u, -5 * u, 0, -4.6 * u);
      ctx.quadraticCurveTo(5 * u, -5 * u, 6 * u, 1 * u); ctx.closePath();
      ctx.fillStyle = RED; ctx.fill();
      ctx.fillStyle = c.snow; ctx.strokeStyle = c.line; ctx.lineWidth = .7 * u;
      ctx.beginPath(); ctx.ellipse(0, 1.1 * u, 7.2 * u, 1.9 * u, 0, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(facing * -9.6 * u, -1.6 * u, 2.1 * u, 0, TAU); ctx.fill(); ctx.stroke();
    } else {
      ctx.fillStyle = c.cap; ctx.beginPath();
      ctx.moveTo(-6 * u, 1.6 * u); ctx.lineTo(-7.2 * u, -3.6 * u); ctx.quadraticCurveTo(0, -7.6 * u, 7.2 * u, -3.6 * u); ctx.lineTo(6 * u, 1.6 * u); ctx.closePath(); ctx.fill();
      ctx.fillStyle = c.coal; ctx.beginPath(); ctx.ellipse(facing * 3.4 * u, 2 * u, 6 * u, 1.5 * u, facing * .12, 0, TAU); ctx.fill();
      ctx.fillStyle = '#ffcf6b'; ctx.beginPath(); ctx.arc(facing * .8 * u, -2 * u, 1.35 * u, 0, TAU); ctx.fill();
    }
  }
  // Origin: the hand. A sparkler for the projects, a letter for the contact button.
  function toy(L, u, lit) {
    const c = ink();
    if (L.i === 0) {
      ctx.lineWidth = .9 * u; ctx.strokeStyle = c.line; ctx.beginPath(); ctx.moveTo(0, 1.5 * u); ctx.lineTo(facing * 1.8 * u, -8 * u); ctx.stroke();
      ctx.save(); ctx.translate(facing * 2 * u, -9 * u); ctx.strokeStyle = c.spark; ctx.lineWidth = 1 * u; ctx.beginPath();
      const rays = lit ? 9 : 6;
      for (let i = 0; i < rays; i++) {
        const a = i / rays * TAU + (lit ? rand(-.3, .3) : .26), out = lit ? rand(3.5, 7.5) : 3.6;
        ctx.moveTo(Math.cos(a) * 1.3 * u, Math.sin(a) * 1.3 * u); ctx.lineTo(Math.cos(a) * out * u, Math.sin(a) * out * u);
      }
      ctx.stroke(); ctx.fillStyle = '#fff6d8'; ctx.beginPath(); ctx.arc(0, 0, 1.3 * u, 0, TAU); ctx.fill(); ctx.restore();
    } else {
      ctx.save(); ctx.rotate(facing * -.16); ctx.fillStyle = '#fffaf0'; ctx.strokeStyle = c.coal; ctx.lineWidth = .8 * u;
      ctx.beginPath(); ctx.rect(-4.6 * u, -6.4 * u, 9.2 * u, 6.6 * u); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-4.6 * u, -6.4 * u); ctx.lineTo(0, -2.8 * u); ctx.lineTo(4.6 * u, -6.4 * u); ctx.stroke();
      ctx.fillStyle = RED; ctx.beginPath(); ctx.arc(0, -2.7 * u, 1.2 * u, 0, TAU); ctx.fill(); ctx.restore();
    }
  }
  function drawStack(L) {
    if (!L.balls.length) return;
    const t = now - L.hit, q = reduced.matches || t > .7 ? 0 : .15 * Math.exp(-7 * t) * Math.cos(24 * t);
    const c = ink(), wide = L.phase === 'wobble', since = L.dressed ? (reduced.matches ? 9 : now - L.dressed) : 0;
    ctx.save(); ctx.translate(L.x, 0);
    ctx.save();
    const foot = { x: stackX(L), y: rest(L, 0).y + SIZES[0] * L.s };
    ctx.translate(foot.x, foot.y); ctx.rotate(lean(L)); ctx.translate(-foot.x, -foot.y);
    const mid = L.dressed && rest(L, 1), arm = clamp(popIn((since - .1) / .35), 0, 1.2), u = L.s;
    if (mid) {
      ctx.strokeStyle = c.twig; ctx.lineWidth = 1.5 * u; ctx.lineCap = 'round'; ctx.beginPath();
      for (const side of [-1, 1]) {
        const lift = side === facing ? -5 : 3.5, x = (n) => mid.x + side * (8 + n * arm) * u, y = (n) => mid.y - 2 * u + lift * n / 10 * arm * u;
        ctx.moveTo(x(0), y(0)); ctx.lineTo(x(10), y(10));
        ctx.moveTo(x(6.5), y(6.5)); ctx.lineTo(x(9), y(6.5) - 3 * arm * u);
      }
      ctx.stroke();
      ctx.save(); ctx.translate(mid.x + facing * 18 * u, mid.y - 7 * u); const g = popIn((since - .3) / .35); ctx.scale(g, g); toy(L, u, !reduced.matches && since < 3.3); ctx.restore();
    }
    L.balls.forEach((b, k) => {
      const p = rest(L, k), size = SIZES[k] * L.s, r = b.r + (size - b.r) * (reduced.matches ? 1 : clamp((now - b.grown) / .25));
      ball(p.x, p.y, r, b.a, q * (1 - k * .16));
    });
    if (mid) {
      const head = rest(L, 2), neck = (mid.y - SIZES[1] * u + head.y + SIZES[2] * u) / 2, g = clamp(popIn(since / .3), 0, 1.15);
      ctx.fillStyle = c.coal;
      for (const dy of [-1.5, 3.5]) { ctx.beginPath(); ctx.arc(mid.x + facing * 1.6 * u, mid.y + dy * u, 1.15 * u * g, 0, TAU); ctx.fill(); }
      const wool = L.i === 0 ? c.cap : RED;
      ctx.strokeStyle = wool; ctx.lineCap = 'round'; ctx.lineWidth = 3.1 * u * g; ctx.beginPath();
      ctx.moveTo(mid.x - 6.2 * u, neck - .8 * u); ctx.quadraticCurveTo(mid.x, neck + 3.4 * u, mid.x + 6.2 * u, neck - .8 * u);
      ctx.moveTo(mid.x - facing * 4 * u, neck + 1.4 * u); ctx.lineTo(mid.x - facing * 5.4 * u, neck + 1.4 * u + 7 * u * g); ctx.stroke();
      ctx.save(); ctx.translate(head.x, head.y + SIZES[2] * u * q * .6); face(SIZES[2] * u, wide, g);
      if (L.balls.length <= FULL) {
        const drop = easeOut(clamp((since - .25) / .3));
        ctx.globalAlpha = clamp((since - .25) / .12); ctx.translate(0, -5.6 * u - 14 * (1 - drop) * u); ctx.rotate(facing * -.07); hat(L, u);
      }
      ctx.restore();
    }
    ctx.restore(); ctx.restore();
  }
  function drawDrift(L) {
    const c = ink(), a = inset(L), b = L.w - a, shape = new Path2D();
    shape.moveTo(a, L.y + pill(L, a));
    for (let x = a; x < b; x += 2) shape.lineTo(x, surface(L, x));
    shape.lineTo(b, L.y + pill(L, b));
    for (let x = b; x > a; x -= 1.5) shape.lineTo(x, L.y + pill(L, x) + lip(L, x));
    shape.closePath();
    ctx.save(); ctx.translate(L.x, 0);
    ctx.fillStyle = c.shade; ctx.fill(shape);
    ctx.save(); ctx.clip(shape); ctx.translate(facing * .8, -2.7 * L.s); ctx.fillStyle = c.snow; ctx.fill(shape); ctx.restore();
    ctx.lineWidth = .9; ctx.lineJoin = 'round'; ctx.strokeStyle = c.line; ctx.stroke(shape);
    ctx.restore();
  }
  function draw() {
    ctx.clearRect(0, 0, width, height);
    for (const L of ledges) { drawStack(L); drawDrift(L); }
    for (const f of flights) if (now >= f.from) { const p = flightAt(f); ball(p.x + f.L.x, p.y, p.r, p.a); }
    for (const b of bodies) {
      const u = b.L ? b.L.s : 1;
      ctx.save(); ctx.globalAlpha = clamp((b.life - b.age) * 3) * clamp((height - b.y) / 34);
      if (b.kind === 'hat' || b.kind === 'toy' || b.kind === 'twig') {
        ctx.translate(b.x, b.y); ctx.rotate(b.a);
        if (b.kind === 'hat') hat(b.L, u); else if (b.kind === 'toy') toy(b.L, u, false);
        else { ctx.strokeStyle = ink().twig; ctx.lineWidth = 1.5 * u; ctx.lineCap = 'round'; ctx.beginPath(); ctx.moveTo(-5 * u, 0); ctx.lineTo(5 * u, 0); ctx.moveTo(2 * u, 0); ctx.lineTo(4 * u, -3 * u); ctx.stroke(); }
      } else {
        ball(b.x, b.y, b.r, b.a);
        if (b.kind === 'head') { ctx.translate(b.x, b.y); ctx.rotate(b.a); face(b.r, true); }
      }
      ctx.restore();
    }
    if (held) ball(held.x, held.y, held.r, held.a);
    const c = ink();
    for (const m of motes) {
      ctx.globalAlpha = clamp((1 - m.age / m.life) * 1.6); ctx.fillStyle = c.snow; ctx.strokeStyle = c.line; ctx.lineWidth = .5;
      ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, TAU); ctx.fill(); ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }
  function tick(time) {
    // Slow devices draw fewer frames, but the snow still falls at the same speed.
    let left = Math.min(.25, Math.max(0, time - last) / 1000), busy = true; last = time;
    do { const dt = Math.min(.02, left); left -= dt; now += dt; busy = update(dt); } while (left > .001);
    draw();
    frame = busy ? requestAnimationFrame(tick) : 0;
  }
  function wake() {
    if (reduced.matches) { draw(); return; }
    if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); }
  }

  /* -------------------------------------------------------------- layout */
  function fit() {
    const room = parseFloat(getComputedStyle(row).getPropertyValue('--snow-room')) || 60, side = 20;
    const boxes = ledges.map(({ btn }) => ({ x: btn.offsetLeft, y: btn.offsetTop, w: btn.offsetWidth, h: btn.offsetHeight }));
    ox = Math.min(...boxes.map((b) => b.x)) - side; oy = -room - 34;
    width = Math.max(...boxes.map((b) => b.x + b.w)) + side - ox;
    height = Math.max(...boxes.map((b) => b.y + b.h)) + 74 - oy;
    boxes.forEach((b, i) => {
      const L = ledges[i];
      L.x = b.x - ox; L.y = b.y - oy; L.w = b.w; L.h = b.h; L.s = b.h < 49 ? .86 : 1;
      const cells = Math.ceil(b.w / 2) + 1;
      if (L.fill.length !== cells) L.fill = new Array(cells).fill(1);
      Object.assign(L.zone.style, { left: b.x + 'px', top: b.y - room + 'px', width: b.w + 'px', height: room + 4 + 'px' });
      L.balls.forEach((ball, k) => { ball.r = SIZES[k] * L.s; });
    });
    const ratio = Math.min(devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    Object.assign(canvas.style, { left: ox + 'px', top: oy + 'px', width: width + 'px', height: height + 'px' });
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    draw();
  }

  /* --------------------------------------------------------------- input */
  function local(e) { const b = canvas.getBoundingClientRect(); return { x: e.clientX - b.left, y: e.clientY - b.top }; }
  function drag(e) {
    const p = local(e), time = e.timeStamp;
    if (!held) {
      const dx = Math.abs(e.clientX - press.x), dy = Math.abs(e.clientY - press.y);
      if (Math.hypot(dx, dy) < 6 || (e.pointerType === 'touch' && dy > dx)) return; // a finger going up or down scrolls
      dragged = true;
      const x = clamp(p.x - press.L.x, inset(press.L) + 4, press.L.w - inset(press.L) - 4) + press.L.x;
      held = { x, y: p.y, r: 4, a: 0, vx: 0, vy: 0, time, rolling: press.L };
      wake();
    }
    const h = held, L = ledges.find((l) => onLedge(l, p.x - l.x) && p.y > surface(l, p.x - l.x) - 24 && p.y < l.y + l.h);
    let x = clamp(p.x, h.r, width - h.r), y = clamp(p.y, h.r, height - h.r);
    if (L) {
      // Close to a button the ball stays on its snow, and gathers it.
      const foot = stackX(L) + L.x, gap = SIZES[0] * L.s + h.r;
      if (L.n && Math.abs(x - foot) < gap) x = foot + (Math.sign(h.x - foot) || 1) * gap;
      const way = Math.abs(x - h.x);
      h.r = Math.min(SIZES[0] * L.s, h.r + way * .1);
      pack(L, x - L.x, h.r + 5, -Math.min(.5, way * .06));
      if (way > 3) puff(x, surface(L, x - L.x), 1, .4);
      y = surface(L, x - L.x) - h.r + 2;
    }
    const dt = Math.max(8, time - h.time) / 1000;
    h.vx = h.vx * .4 + (x - h.x) / dt * .6; h.vy = h.vy * .4 + (y - h.y) / dt * .6;
    h.a += (x - h.x) / Math.max(4, h.r); h.x = x; h.y = y; h.time = time; h.rolling = L;
  }
  function drop(e) {
    if (!press || press.id !== e.pointerId) return;
    press = null;
    if (!held) return;
    const h = held, L = h.rolling; held = null;
    if (e.type === 'pointercancel') { wake(); return; } // the browser took over to scroll
    if (L && add(L, h.x - L.x, h.r)) return;
    const still = e.type !== 'pointerup' || e.timeStamp - h.time > 90;
    if (L) crumble(h.x, h.y, h.r);
    else bodies.push({ kind: 'throw', x: h.x, y: h.y, vx: still ? 0 : clamp(h.vx, -900, 900), vy: still ? 0 : clamp(h.vy, -900, 900), r: Math.max(5, h.r), a: h.a, age: 0, life: 9 });
    wake();
  }
  for (const L of ledges) {
    const { zone, btn } = L;
    zone.addEventListener('pointerdown', (e) => {
      if (e.button || press) return;
      dragged = false; press = { id: e.pointerId, x: e.clientX, y: e.clientY, L };
      if (!reduced.matches) zone.setPointerCapture(e.pointerId);
    });
    zone.addEventListener('pointermove', (e) => { if (press && press.id === e.pointerId && !reduced.matches) drag(e); });
    zone.addEventListener('pointerup', drop); zone.addEventListener('pointercancel', drop);
    // Taps, Enter, Space and screen readers all arrive as a click.
    zone.addEventListener('click', (e) => {
      if (dragged && e.detail) { dragged = false; return; }
      add(L, e.detail ? local(e).x - L.x : L.w / 2); wake();
    });
    // The snow would hide the usual lift, so hovering shakes a little powder loose instead.
    btn.addEventListener('pointerenter', (e) => {
      if (e.pointerType !== 'mouse' || reduced.matches) return;
      for (let i = 0; i < 6; i++) { const x = rand(.12, .88) * L.w; motes.push({ x: x + L.x, y: L.y + pill(L, x) + 4, vx: rand(-8, 8), vy: rand(0, 20), r: rand(.7, 1.5), age: 0, life: rand(.4, .75) }); }
      wake();
    });
  }

  row.append(canvas); ledges.forEach((L) => L.btn.after(L.zone));
  fit();
  // A finished snowman shows the idea, and a first snowball invites the visitor to build another.
  ledges.forEach((L) => { for (let k = 0; k < (L.i ? FULL : 1); k++) { L.n++; settle(L, k, SIZES[k] * L.s); } L.hit = -9; if (L.dressed) L.dressed = -9; });
  draw();
  const watch = new ResizeObserver(fit);
  watch.observe(row); ledges.forEach((L) => watch.observe(L.btn));
  new MutationObserver(draw).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
  reduced.addEventListener('change', () => {
    cancelAnimationFrame(frame); frame = 0; held = press = null; bodies = []; flights = []; motes = [];
    ledges.forEach((L) => { if (L.phase !== 'idle' || L.n !== L.balls.length) clear(L); }); draw();
  });
})();
