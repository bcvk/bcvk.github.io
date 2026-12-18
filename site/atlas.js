// Created once, after the authenticated visits request succeeds.
function createVisitorAtlas(panel) {
  'use strict';
  const $ = (s) => panel.querySelector(s);
  const $$ = (s) => Array.from(panel.querySelectorAll(s));
  const root = document.documentElement;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const hl = 'tr-TR';
  const esc = (s) => String(s).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  const norm = (s) => s.toLocaleLowerCase(hl).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i');
  /* ----------------------------------------------------------- visitor globe */
  const vm = { data: null, selected: null };
  const regionName = (cc) => { try { return new Intl.DisplayNames([hl], { type: 'region' }).of(cc); } catch (e) { return cc; } };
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
      const label = 'Ankara';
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
    if (!r.width || !r.height) return;
    gl.dpr = Math.min(2, devicePixelRatio || 1); gl.w = r.width; gl.h = r.height;
    gl.canvas.width = Math.round(r.width * gl.dpr); gl.canvas.height = Math.round(r.height * gl.dpr);
    paintGlobe(performance.now());
  }

  async function loadMap() {
    const canvas = $('[data-globe]'); if (!canvas) return;
    const raw = await (await fetch('/assets/world-110m-v1.json')).json();
    gl.shapes = Object.entries(raw).map(([cc, rings]) => ({ cc, rings: rings.map(prepRing) }));
    gl.shapes.forEach((s) => { gl.byCC[s.cc] = s; s.c = centre(s.rings); });
    gl.canvas = canvas; gl.ctx = canvas.getContext('2d');
    readColors();
    new MutationObserver(() => { readColors(); paintGlobe(performance.now()); }).observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    new ResizeObserver(sizeGlobe).observe($('[data-map]'));
    sizeGlobe();
    new IntersectionObserver((en) => { gl.visible = en.some((x) => x.isIntersecting); if (gl.visible) wakeGlobe(); }).observe(canvas);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeGlobe(); });
    bindGlobe(canvas);
    renderMap();
  }

  function bindGlobe(canvas) {
    const tip = $('[data-map-tip]');
    const local = (e) => { const r = canvas.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const showTip = (e, cc) => {
      if (!cc) { tip.hidden = true; return; }
      const n = gl.counts[cc] || 0;
      tip.innerHTML = `${esc(regionName(cc))}<small>${n ? n.toLocaleString(hl) + ' ziyaret' : 'Henüz ziyaret yok'}</small>`;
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
    const d = vm.data, list = d.countries;
    const i = list.findIndex((c) => c.country === cc), n = i >= 0 ? list[i].count : 0;
    $('[data-map-count]').textContent = n ? `${n.toLocaleString(hl)} ziyaret` : '';
    $('[data-map-meta]').textContent = n
      ? `${list.length} ülke içinde ${i + 1}. sırada · ${(n / d.total).toLocaleString(hl, { style: 'percent', maximumFractionDigits: 1 })}`
      : 'Bu ülkeden henüz ziyaret yok.';
  }
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && vm.selected && !panel.hidden) selectCountry(null); });

  const lookup = $('[data-atlas-query]'), expandCountries = $('[data-all-countries]');
  lookup.placeholder="Ülke ara";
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
    expandCountries.hidden = d.countries.length <= 5 && !q;
    const all = expandCountries.getAttribute('aria-pressed')==='true';
    let rows = d.countries.slice(0,all ? undefined : 5);
    if (q) {
      const codes = new Set([...d.countries.map(c=>c.country),...Object.keys(gl.byCC),...Object.keys(DOTS)]);
      rows = [...codes].filter(cc=>norm(regionName(cc)).includes(q)||norm(cc)===q).map(country=>({country,count:gl.counts[country]||0}));
    }
    const before = document.activeElement?.dataset.cc;
    list.innerHTML = rows.map(({country,count}) =>
      '<li><button type="button" data-cc="'+esc(country)+'" aria-pressed="'+(country===vm.selected)+'"><b>'+esc(regionName(country))+
      '</b><span>'+count.toLocaleString(hl)+' ziyaret</span><i style="width:'+(count ? Math.max(2,count/gl.max*100) : 0)+'%"></i></button></li>').join('') ||
      '<li class="no-results">'+(q?'Sonuç bulunamadı':'Henüz ziyaret yok')+'</li>';
    if(before) list.querySelector('[data-cc="'+before+'"]')?.focus({preventScroll:true});
    if(!before && document.activeElement===lookup) list.scrollTop=0;
  }


  function renderMap() {
    const d = vm.data;
    gl.max = Math.max(1, ...d.countries.map((c) => c.count));
    gl.counts = Object.fromEntries(d.countries.map((c) => [c.country, c.count]));
    gl.fills = {};
    paintGlobe(performance.now());
    $('[data-visit-stats]').hidden = false; $('[data-visit-scale]').hidden = false;
    $('[data-visit-total]').textContent = d.total.toLocaleString(hl);
    $('[data-visit-countries]').textContent = d.countries.length.toLocaleString(hl);
    listCountries();
    fillCard();
  }
  $('[data-visit-top]').addEventListener('click', (e) => {
    const b = e.target.closest('button[data-cc]'); if (!b) return;
    selectCountry(b.dataset.cc === vm.selected ? null : b.dataset.cc);
    if (matchMedia('(max-width:880px)').matches) $('.map').scrollIntoView({ behavior: reduced.matches ? 'auto' : 'smooth', block: 'center' });
  });
  $('[data-map-reset]').addEventListener('click', () => selectCountry(null));

  let loading;
  return async (countries, total) => {
    vm.data = { countries, total };
    if (gl.ctx) return renderMap();
    if (!loading) {
      loading = loadMap().then(() => { $('.atlas').hidden = false; })
        .catch((error) => { loading = null; throw error; });
    }
    await loading;
  };
}
