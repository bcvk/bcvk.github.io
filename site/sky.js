/* Ankara, from the air. No remote services, animation libraries or storage. */
(() => {
  'use strict';
  const $ = s => document.querySelector(s);
  const root = document.documentElement;
  const hero = $('.hero'), sky = $('.skyline'), canvas = $('.atmosphere');
  const ctx = canvas.getContext('2d'), sun = $('.orb');
  const rtl = root.dir === 'rtl';
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const {T} = JSON.parse($('#bp-data').textContent);
  const dark = () => root.dataset.theme === 'dark';
  const plane = $('.airmail'), route = $('#airpath'), mask = $('#wake use');
  const flight = $('.flight'), mailFlight = $('.post-flight');
  const nameTitle = $('.intro h1');
  const dialog = $('.stationery');
  const TAU = 2 * Math.PI;
  const clamp = n => Math.min(1, Math.max(0,n));
  let width, height, scale, x0, y0, copyBox;
  const X = x => rtl ? width - x0 - scale*x : x0 + scale*x;
  const Y = y => y0 + y*scale;
  function fit() {
    const base = hero.getBoundingClientRect(), art = sky.getBoundingClientRect();
    width = base.width; height = base.height;
    hero.parentElement.style.setProperty('--hero-h',height+'px');
    flight.style.setProperty('--title-top',nameTitle.getBoundingClientRect().top-base.top+'px');
    const hello=$('.greeting').getBoundingClientRect(), buttons=$('.hero__actions').getBoundingClientRect();
    copyBox = {left:hello.left-15,right:hello.right+15,top:hello.top-base.top-10,bottom:buttons.bottom-base.top+12};
    const ratio = Math.min(devicePixelRatio || 1, 1.75);
    canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    // Match the cover crop and percentage anchors in ankara.css.
    scale = Math.max(art.width / 1914, art.height / 822);
    const position = parseFloat(getComputedStyle(sky).backgroundPositionX) / 100;
    x0 = (width - scale*1914)*position;
    y0 = height - scale*822;
    sun.style.setProperty('--sun-x', X(1369)+'px');
    sun.style.setProperty('--sun-y', Y(409)+'px');
    sun.style.setProperty('--diameter', 285*scale+'px');
    sun.hidden = false;
  }
  fit();
  const resizer = new ResizeObserver(fit);
  resizer.observe(hero); resizer.observe(sky);
  resizer.observe(nameTitle);
  flight.hidden = mailFlight.hidden = false;

  // The header orbits a miniature Ankara. The contact plane follows the selected stamp.
  function paperFlight(button, path, trail, place, heroFlight = false, beginImpacts) {
    let total, samples, pendingScene;
    let position = 1, target = 1, frame = 0, arrival;
    let drag = null, suppressClick = false, lastPoint, lastAngle;
    function setRoute(scene) {
      if (scene) {
        button.querySelector('.current-scene')?.classList.remove('current-scene');
        scene.classList.add('current-scene');
        path.setAttribute('d',scene.dataset.route);
        pendingScene = null;
      }
      total = path.getTotalLength();
      samples = null;
      trail.style.strokeDasharray = total+' '+total;
    }
    if (heroFlight) setRoute();
    else {
      const composer = $('[data-composer]');
      const scenes = Array.from(button.querySelectorAll('[data-scene]'));
      const selected = () => scenes.find(scene => scene.dataset.scene === composer.elements.reason.value) || scenes[0];
      setRoute(selected());
      function changeScene() {
        const scene = selected();
        pendingScene = scene.classList.contains('current-scene') ? null : scene;
        if (!pendingScene || drag || button.classList.contains('loose')) return;
        if (reduced.matches) settle();
        else travel(0);
      }
      composer.addEventListener('change',e=>{ if(e.target.name==='reason') changeScene(); });
      composer.addEventListener('reset',()=>setTimeout(changeScene,0));
    }
    function heading(distance) {
      const a = path.getPointAtLength(Math.max(0, distance - 2));
      const b = path.getPointAtLength(Math.min(total, distance + 2));
      return Math.atan2(b.y-a.y,b.x-a.x)*180/Math.PI;
    }
    function drawAt(value, lift = 0) {
      position = value;
      const distance = total * value;
      lastPoint=path.getPointAtLength(distance);
      lastAngle=heading(distance);
      trail.style.strokeDashoffset = total - distance;
      place(lastPoint,lastAngle,lift,position);
    }
    function settle() {
      arrival?.disconnect();
      clearLine();
      cancelAnimationFrame(frame);
      if (pendingScene) setRoute(pendingScene);
      target=1;
      drawAt(1);
      button.style.opacity=1;
      button.classList.add('landed');
    }
    function travel(to, intro = false) {
      arrival?.disconnect();
      cancelAnimationFrame(frame);
      button.classList.remove('landed');
      button.style.opacity=1;
      target=to;
      let previous = performance.now() + (intro && heroFlight ? 380 : 0), elapsed = 0;
      const from = position;
      const forward = heroFlight ? 2660 : 2020;
      let duration = 220 + (to < from ? 900 : forward) * Math.abs(to - from);
      if (intro) duration = heroFlight ? 3800 : 2650;
      if (pendingScene) duration = 100 + 490 * from;
      function tick(now) {
        if (reduced.matches) { settle(); return; }
        // Keep the bends visible even on a slow frame while scrolling.
        elapsed += Math.min(48,Math.max(0,now-previous));
        previous = Math.max(previous,now);
        const t=clamp(elapsed/duration);
        const ease=intro ? (t<.7 ? t/.85 : 1-(1-t)**2/.51) : .5-.5*Math.cos(Math.PI*t);
        drawAt(from+(to-from)*ease, intro ? 0 : Math.sin(t*Math.PI)*(to<from ? -1 : 1));
        if (intro && heroFlight) button.style.opacity=clamp(t*7);
        if (t<1) frame=requestAnimationFrame(tick);
        else if (to<1) {
          if (pendingScene) {
            // The envelope launches further along the page than the other stamps.
            setRoute(pendingScene);
            handle.animate([{opacity:0},{opacity:1}],{duration:220});
          }
          travel(1);
        } else settle();
      }
      tick(performance.now());
    }
    function replay() {
      if(drag) return;
      clearLine();
      if (reduced.matches) {
        settle();
        button.animate([{opacity:.45},{opacity:1}],{duration:240});
        return;
      }
      // A second click while rewinding immediately sends it forward again.
      travel(pendingScene ? 0 : target<1 ? 1 : .09);
    }
    // Convert pointer positions into the plane's local SVG.
    const svg = trail.ownerSVGElement;
    const handle = button.querySelector('.post-plane') || button;
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('class','return-trail');
    if (handle===button) svg.append(line);
    else svg.insertBefore(line,handle);
    function local(e) {
      return new DOMPoint(e.clientX,e.clientY).matrixTransform(svg.getScreenCTM().inverse());
    }
    function nearest(p) {
      // Project onto short segments, so even the loop has a continuous landing point.
      const n = 160;
      samples ||= Array.from({length:n+1},(_,i)=>path.getPointAtLength(i*total/n));
      let best=Infinity, at=0;
      for(let i=0;i<n;i++) {
        const a=samples[i], b=samples[i+1], x=b.x-a.x, y=b.y-a.y;
        const f=clamp(((p.x-a.x)*x+(p.y-a.y)*y)/(x*x+y*y || 1));
        const d=(p.x-a.x-f*x)**2+(p.y-a.y-f*y)**2;
        if(d<best) {best=d; at=(i+f)/n;}
      }
      return at;
    }
    function clearLine() {
      line.removeAttribute('d');
      button.classList.remove('loose','held');
    }
    function guide(p, angle, lift) {
      const a=path.getPointAtLength(total*position);
      const bend=Math.min(65, Math.hypot(p.x-a.x,p.y-a.y)*.24);
      line.setAttribute('d','M'+a.x+' '+a.y+' Q'+((a.x+p.x)/2)+' '+((a.y+p.y)/2+bend)+' '+p.x+' '+p.y);
      place(p,angle,lift,position);
      lastPoint=p;
      lastAngle=angle;
    }
    // Estimate release velocity in CSS pixels/ms, independent of SVG size or mirroring.
    function remember(e) {
      const points=drag.history;
      points.push({x:e.clientX,y:e.clientY,t:e.timeStamp});
      while(points.length>2 && points[1].t<e.timeStamp-85) points.shift();
    }
    function momentum(e) {
      const points=drag.history, last=points.at(-1);
      if (reduced.matches || e.type!=='pointerup' || e.timeStamp-last.t>85) return null;
      const first=points.find(p=>p.t>=e.timeStamp-100 && p.t<=e.timeStamp-32) || points.at(-2);
      if (!first) return null;
      const dx=e.clientX-first.x, dy=e.clientY-first.y;
      const length=Math.hypot(dx,dy), speed=length/Math.max(16,e.timeStamp-first.t);
      if (length<10 || speed<.38) return null;
      let maxRange=Math.min(215,innerWidth*.27,innerHeight*.27);
      // Give an upward flick enough travel to cross the links below the heading.
      if (!heroFlight && dy < -length*.35) {
        const gap = e.clientY - contactTitle.getBoundingClientRect().top;
        maxRange = Math.max(maxRange, Math.min(560, (gap+55)*length/-dy));
      }
      const plan=flightPlan(dx/length,dy/length,maxRange*(1-Math.exp(-1.1*(speed-.32))));
      // A throw against the viewport edge should still replay the route.
      return plan || {tip:lastPoint,duration:0};
    }
    function flightPlan(vx,vy,rangeLimit) {
      const matrix=svg.getScreenCTM();
      const center=new DOMPoint(lastPoint.x,lastPoint.y).matrixTransform(matrix);
      const rect=handle.getBoundingClientRect();
      const margin=Math.max(rect.width,rect.height)*.54;
      const room=(c,v,low,high)=>Math.abs(v)<.001 ? Infinity : ((v>0?high:low)-c)/v;
      const range=Math.min(rangeLimit,
        room(center.x,vx,margin,root.clientWidth-margin),
        room(center.y,vy,margin,innerHeight-margin));
      if (range<8) return null;
      const tip=new DOMPoint(center.x+vx*range,center.y+vy*range).matrixTransform(matrix.inverse());
      return {tip, duration:210+Math.min(260,range*1.6)};
    }
    function deflect(vx,vy,speed,lever,hitLetters) {
      if (drag || reduced.matches) return false;
      const strength = 1-Math.exp(-speed*.95);
      // A strong hit can reach the local heading without steering towards it.
      const rect = handle.getBoundingClientRect();
      const name = (heroFlight ? $('.name-play') : contactTitle).getBoundingClientRect();
      const gap = name.top + name.height/2 - (rect.top + rect.height/2);
      // Wrapped contact links can put the plane several lines below the title.
      const reach = heroFlight ? Math.min(560,Math.abs(gap)+165) : Math.min(700,Math.abs(gap)*1.45+100);
      let range = (gap*vy > 0 ? reach : Math.min(190,innerWidth*.32))*strength;
      // Keep the incoming angle up to the contact title. The hero plane can
      // instead bank along the navigation bar when knocked away from the name.
      const roomAbove = Math.max(0,rect.top - $('.topbar').getBoundingClientRect().bottom + 8);
      if (!heroFlight && vy<0) range = Math.min(range,roomAbove/-vy);
      else if (-vy*range > roomAbove) {
        vy = -roomAbove/range;
        vx = (Math.sign(vx) || (rtl ? -1 : 1)) * Math.sqrt(1-vy*vy);
      }
      const launch = flightPlan(vx,vy,range);
      if (!launch) return false;
      cancelAnimationFrame(frame);
      button.classList.remove('landed');
      button.classList.add('loose');
      button.style.opacity=1;
      // An off-centre strike twists the wing more than a direct hit.
      const roll = (lever < 0 ? -1 : 1) * (28 + 74*Math.abs(lever));
      coast({...launch,roll:roll*strength},beginImpacts?.(performance.now(),hitLetters));
      return true;
    }
    function finishReturn() {
      clearLine();
      if (pendingScene) travel(0);
      else if(position>.998) settle();
      else travel(1);
    }
    function coast({tip,duration,roll=0}, impact) {
      const start=performance.now(), p=lastPoint, initial=position;
      // Skip the lead-in when the wing would cross the screen edge.
      const end=svg.getBoundingClientRect().left < handle.getBoundingClientRect().width/2 ? .06 : 0;
      const goal=path.getPointAtLength(end*total);
      const dx=tip.x-p.x, dy=tip.y-p.y;
      const headingOut=duration ? Math.atan2(dy,dx)*180/Math.PI : lastAngle;
      const turn=(from,to)=>to-from-360*Math.round((to-from)/360);
      const bank=lastAngle, out=bank+turn(bank,headingOut);
      const homeDistance=Math.hypot(goal.x-tip.x,goal.y-tip.y);
      // Face the start on the long leg back, then bank into the first stroke.
      const back=homeDistance>50 ? turn(out,Math.atan2(goal.y-tip.y,goal.x-tip.x)*180/Math.PI) : 0;
      const landing=turn(out+back,heading(end*total));
      const homeTime=420+Math.min(450,homeDistance*1.1);
      const smooth=t=>t*t*(3-2*t);
      // Start steering while there is still forward speed, without a stop at the tip.
      function step(now) {
        const ms=now-start;
        const t=duration ? clamp(ms/duration) : 1, u=1-(1-t)**2;
        const home=clamp((ms-duration*.66)/homeTime), v=smooth(home);
        const x=p.x+dx*u, y=p.y+dy*u;
        const lift=4*v*(1-v)*Math.min(45,Math.abs(goal.x-tip.x)*.17)*(roll ? -1 : 1);
        position=initial+(end-initial)*v;
        trail.style.strokeDashoffset=total*(1-position);
        const next = {x:x+(goal.x-x)*v,y:y+(goal.y-y)*v-lift};
        // The return curve blends into the throw. Stop checking for contact
        // as soon as the plane turns back, even if it crosses the name again.
        if (t >= 1 || (next.x-lastPoint.x)*dx + (next.y-lastPoint.y)*dy < 0) impact = null;
        const wobble = roll*Math.sin(ms/82)*Math.exp(-ms/330)*(1-v);
        const steering=back ? back*smooth(clamp(home/.36))+landing*smooth(clamp((home-.66)/.34)) : landing*v;
        guide(next,bank+(out-bank)*smooth(clamp(ms/155))+steering+wobble,1-v);
        impact?.(now);
        if(v<1) frame=requestAnimationFrame(step);
        else finishReturn();
      }
      frame=requestAnimationFrame(step);
    }
    function returnToPath() {
      if(reduced.matches) { settle(); return; }
      const p=lastPoint, bank=lastAngle;
      const goal=path.getPointAtLength(position*total);
      const angle=heading(position*total);
      const turn=((angle-bank+540)%360)-180;
      const distance=Math.hypot(goal.x-p.x,goal.y-p.y);
      const arc=Math.min(70,distance*.24);
      const start=performance.now(), duration=320+Math.min(430,distance*1.25);
      function glide(now) {
        const t=clamp((now-start)/duration), u=1-(1-t)**3;
        guide({x:p.x+(goal.x-p.x)*u,y:p.y+(goal.y-p.y)*u-4*arc*u*(1-u)},bank+turn*u,1-u);
        if(t<1) frame=requestAnimationFrame(glide);
        else finishReturn();
      }
      frame=requestAnimationFrame(glide);
    }
    button.addEventListener('pointerdown', e=>{
      if(drag || e.button!==0 || !e.isPrimary) return;
      suppressClick=false;
      if(handle!==button && !handle.contains(e.target) && e.pointerType!=='mouse') return;
      arrival?.disconnect();
      button.setPointerCapture(e.pointerId);
      cancelAnimationFrame(frame);
      const p=local(e);
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx:lastPoint.x-p.x,dy:lastPoint.y-p.y,
        angle:lastAngle, moved:false,history:[],impact:!reduced.matches ? beginImpacts?.(e.timeStamp) : null};
      remember(e);
      button.classList.add('held');
    });
    button.addEventListener('pointermove',e=>{
      if(!drag || e.pointerId!==drag.id) return;
      remember(e);
      if(!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
      drag.moved=true;
      button.classList.remove('landed');
      button.classList.add('loose');
      button.style.opacity=1;
      const p=local(e);
      p.x+=drag.dx; p.y+=drag.dy;
      const tilt=Math.max(-20,Math.min(20,(p.x-lastPoint.x)*.6+(p.y-lastPoint.y)*.45));
      drag.angle+=(-26+tilt-drag.angle)*.22;
      position=nearest(p);
      trail.style.strokeDashoffset=total*(1-position);
      guide(p,drag.angle,1);
      drag.impact?.(e.timeStamp);
    });
    function release(e) {
      if(!drag || (e.pointerId!==undefined && drag.id!==e.pointerId)) return;
      const {id,moved,impact}=drag;
      const launch=moved && momentum(e);
      drag=null;
      button.classList.remove('held');
      if(button.hasPointerCapture(id)) button.releasePointerCapture(id);
      suppressClick=moved;
      if(launch) coast(launch,impact);
      else if(moved) returnToPath();
      else if(e.type!=='pointerup') settle();
    }
    for(const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,release);
    window.addEventListener('blur',release);
    button.addEventListener('keydown',e=>{ if(e.key==='Escape' && drag) release(e); });
    button.addEventListener('click',e=>{
      if(suppressClick && e.detail!==0) {suppressClick=false;return;}
      replay();
    });


    reduced.addEventListener('change',()=>{if (!drag) settle();});
    if (reduced.matches) settle();
    else if (heroFlight) { position=0; travel(1,true); }
    else {
      // Save the first flight for when the visitor reaches the contact form.
      drawAt(0);
      arrival = new IntersectionObserver(entries => {
        if (entries.at(-1).intersectionRatio >= .55 && !drag) travel(1,true);
      },{threshold:.55});
      arrival.observe(button);
    }
    return {replay,deflect};
  }

  const limit = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

  // Joined letters stay inline so moving one doesn't reflow the word.
  function letterPose(inline,x,y,angle) {
    return inline
      ? {position:'relative',left:x+'px',top:y+'px'}
      : {transform:`translate(${x}px,${y}px) rotate(${angle}deg)`};
  }

  function letterPhysics(letters) {
    const motion = new Map();
    reduced.addEventListener('change', () => {
      for (const animation of motion.values()) animation.cancel();
      motion.clear();
    });
    function move(el, frames, duration, delay = 0) {
      motion.get(el)?.cancel();
      const animation = el.animate(frames, { duration, delay });
      motion.set(el, animation);
      animation.onfinish = () => { if (motion.get(el) === animation) motion.delete(el); };
    }
    function kick(el, x, y, angle, duration, delay = 0) {
      if (el.classList.contains('held')) return;
      const style = getComputedStyle(el);
      const inline = style.display === 'inline';
      const pose = k => letterPose(inline,k*x,k*y,k*angle);
      const start = inline ? {position:'relative',left:(parseFloat(style.left)||0)+'px',top:(parseFloat(style.top)||0)+'px'} : {transform:style.transform};
      move(el, [
        { ...start, easing:'cubic-bezier(.16,.74,.34,1)' },
        { ...pose(1), offset:.32, easing:'cubic-bezier(.54,0,.28,1)' },
        { ...pose(-.095), offset:.77, easing:'ease-out' },
        pose(0)
      ], duration, delay);
    }
    // Pad the ink by the contact radius. Empty space around each letter
    // stays passable for both the dot and the plane.
    function prepareInk(planeRadius,hitLetters,deflected = false) {
      const h = letters[0].offsetHeight, cell = Math.ceil(h * 1.5);
      const sheet = document.createElement('canvas');
      sheet.width = cell * letters.length;
      sheet.height = cell;
      const ink = sheet.getContext('2d');
      const style = getComputedStyle(letters[0]);
      ink.font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily;
      ink.textAlign = 'left';
      const period = ink.measureText('.');
      const radius = planeRadius || (period.actualBoundingBoxLeft + period.actualBoundingBoxRight) / 2 || h * .08;
      // Ignore antialiased fringes where the resting dot almost touches the k.
      ink.lineWidth = radius * 1.6;
      ink.lineJoin = 'round';
      const probe = document.createElement('b');
      probe.style.display = 'inline-block';
      letters[0].before(probe);
      const baseline = probe.offsetTop - letters[0].offsetTop;
      probe.remove();
      letters.forEach((el,i) => {
        const px = cell * (i + .5) - el.offsetWidth / 2;
        const py = (cell - h) / 2 + baseline;
        ink.strokeText(el.textContent,px,py);
        ink.fillText(el.textContent,px,py);
      });
      const mask = ink.getImageData(0,0,sheet.width,cell).data;
      // Test the whole distance between frames, including during fast throws.
      function sweep(segments,dx,dy,speed,gliderCenter) {
        const distance = Math.hypot(dx,dy);
        if (distance < .25 || (!deflected && speed < .15) || reduced.matches) return;
        const force = .35 + .65 * clamp(speed / 1.8);
        for (const [i,el] of letters.entries()) {
          if (hitLetters.has(el)) continue;
          const rect = el.getBoundingClientRect();
          const cx = rect.x + rect.width/2, cy = rect.y + rect.height/2;
          const tx = getComputedStyle(el).transform;
          const rotation = tx === 'none' ? null : new DOMMatrixReadOnly(tx);
          const cos = rotation?.a ?? 1, sin = rotation?.b ?? 0;
          const hit = segments.some(({x:x0,y:y0,dx,dy}) => {
            if (Math.abs(x0 + dx/2 - cx) > (Math.abs(dx)+cell)/2 ||
                Math.abs(y0 + dy/2 - cy) > (Math.abs(dy)+cell)/2) return false;
            const steps = Math.max(1,Math.ceil(Math.hypot(dx,dy)/2));
            for (let j=0; j<=steps; j++) {
              const x = x0 + dx*j/steps - cx, y = y0 + dy*j/steps - cy;
              const u = Math.floor(cell/2 + cos*x + sin*y);
              const v = Math.floor(cell/2 - sin*x + cos*y);
              if (u>=0 && u<cell && v>=0 && v<cell && mask[(v*sheet.width + i*cell + u)*4+3] >= 64) return true;
            }
            return false;
          });
          if (!hit) continue;
          hitLetters.add(el);
          const side = i%2 ? 1 : -1;
          let along = .55 + .12*(i%3), across = side * (.34 + .07*(i%3));
          if (gliderCenter) {
            // Fan letters out on their own side of the orange plane's flight line.
            const lateral = ((cy-gliderCenter.y)*dx - (cx-gliderCenter.x)*dy) / distance;
            across = limit(lateral / h, -.85, .85);
            along = 1.15 - .5*Math.abs(across);
          }
          const push = h*force/distance;
          const ax = (dx*along - dy*across) * push;
          const ay = (dy*along + dx*across) * push;
          const margin = rect.width/2 + radius;
          kick(el, limit(ax, margin-cx, innerWidth-margin-cx), limit(ay,-h*.82,h*.48),
            side * (18 + 32*force), 680 + 290*force + 30*(i%3));
        }
      }
      return {sweep, period, baseline, radius};
    }
    return {motion, move, kick, prepareInk};
  }

  function planeTracker(aircraft,button,prepareInk) {
    // Trace both wings in SVG coordinates, including the nose and tail.
    // getScreenCTM accounts for the plane's bank, scale and RTL mirroring.
    const wings = Array.from(aircraft.querySelectorAll('path'));
    const wing = wings[0];
    const view = aircraft === plane ? wing.ownerSVGElement.viewBox.baseVal : aircraft.getBBox();
    const pivot = new DOMPoint(view.x + view.width/2, view.y + view.height/2);
    let outline;
    function wingOutline() {
      return outline ||= wings.flatMap(path => {
        const length = path.getTotalLength(), count = Math.ceil(length / 7);
        return Array.from({length:count},(_,i) => path.getPointAtLength(length*i/count));
      });
    }
    function track(time,hitLetters = new Set(),onMove) {
      let previous = wing.getScreenCTM(), sweep;
      return now => {
        const current = wing.getScreenCTM();
        if (!current || !previous || reduced.matches) return;
        const from = pivot.matrixTransform(previous), to = pivot.matrixTransform(current);
        const dx = to.x-from.x, dy = to.y-from.y;
        const distance = Math.hypot(dx,dy), speed = distance / Math.max(5,now-time);
        const bounds = button.getBoundingClientRect();
        if (distance >= .25 && speed >= .15) onMove?.(previous,current,dx,dy,speed,bounds);
        const pad = Math.max(view.width,view.height)*Math.hypot(current.a,current.b) + bounds.height;
        if (speed >= .15 && Math.max(from.x,to.x) >= bounds.left-pad && Math.min(from.x,to.x) <= bounds.right+pad &&
            Math.max(from.y,to.y) >= bounds.top-pad && Math.min(from.y,to.y) <= bounds.bottom+pad) {
          sweep ||= prepareInk(5*Math.hypot(current.a,current.b),hitLetters).sweep;
          const segments = wingOutline().map(p => {
            const a = p.matrixTransform(previous), b = p.matrixTransform(current);
            return {x:a.x,y:a.y,dx:b.x-a.x,dy:b.y-a.y};
          });
          sweep(segments,dx,dy,speed,aircraft === plane ? null : to);
        }
        previous = current;
        time = now;
      };
    }
    return {wing, wings, pivot, view, wingOutline, track};
  }

  const world = $('.little-world');
  const rim = $('.little-world > circle'), pulse = $('.world-pulse');
  const globe = $('.globe-hit');
  let spin, ripple, grip;
  reduced.addEventListener('change', () => {
    spin?.cancel();
    ripple?.cancel();
  });

  function worldDisk() {
    const matrix = rim.getScreenCTM();
    if (!matrix) return null;
    const center = new DOMPoint(rim.cx.baseVal.value,rim.cy.baseVal.value).matrixTransform(matrix);
    return {center,radius:rim.r.baseVal.value*Math.hypot(matrix.a,matrix.b)};
  }

  function strikeWorld(x,y,dx,dy,dotRadius,speed) {
    const length = Math.hypot(dx,dy);
    if (speed < .15 || length < .01 || reduced.matches) return false;
    // Project the whole step onto the disk, even when a fast flick skips a frame.
    const disk = worldDisk();
    if (!disk) return false;
    const {center,radius} = disk, reach = dotRadius + radius;
    const rx = x-center.x, ry = y-center.y;
    const ux = dx/length, uy = dy/length;
    const along = -(rx*ux + ry*uy);
    if (along <= 0 || Math.hypot(rx,ry) < reach) return false;
    const nearest = Math.min(length,along);
    if (Math.hypot(rx+ux*nearest,ry+uy*nearest) > reach) return false;

    spinWorld(ux,uy,(rx*uy-ry*ux)/reach,speed);
    return true;
  }

  // The plane's small orbital tilt uses CSS rotate independently of the spin.
  function worldAngle() {
    const transform = getComputedStyle(world).transform;
    if (transform === 'none') return 0;
    const pose = new DOMMatrixReadOnly(transform);
    return Math.atan2(pose.b,pose.a)*180/Math.PI;
  }

  function unwind(from,to,duration,easing) {
    spin?.cancel();
    world.style.transform = '';
    if (reduced.matches || Math.abs(to-from)<.1) return;
    spin = world.animate([
      {transform:`rotate(${from}deg)`},
      {transform:`rotate(${to}deg)`}
    ],{duration,easing});
  }

  function spinWorld(ux,uy,lever,speed) {
    if (grip) return;
    // A glancing blow transfers more spin. Give a central hit a predictable direction.
    const direction = Math.sign(Math.abs(lever) > .1 ? lever : Math.abs(ux) > .1 ? -ux : uy);
    const strength = (1-Math.exp(-speed*.8))*(.82+.18*Math.abs(lever));
    const turns = 1 + Math.round(2*strength);
    unwind(worldAngle(),direction*turns*360,1250+turns*820-520*strength,'cubic-bezier(.2,.55,.38,1)');
    ripple?.cancel();
    ripple = pulse.animate([
      {transform:'scale(1)',opacity:.9},
      {transform:`scale(${1.25+strength*.35})`,opacity:0}
    ],{duration:460,easing:'ease-out'});
  }

  globe.addEventListener('pointerdown',e=>{
    if (grip || e.button!==0 || !e.isPrimary) return;
    const disk = worldDisk();
    if (!disk || !disk.radius) return;
    globe.setPointerCapture(e.pointerId);
    const angle = worldAngle();
    spin?.cancel();
    ripple?.cancel();
    world.style.transform = `rotate(${angle}deg)`;
    globe.classList.add('held');
    grip = {...disk,id:e.pointerId,angle,x:e.clientX-disk.center.x,y:e.clientY-disk.center.y,
      history:[{angle,time:e.timeStamp}],moved:false};
  });

  globe.addEventListener('pointermove',e=>{
    const g = grip;
    if (!g || e.pointerId!==g.id) return;
    const x = e.clientX-g.center.x, y = e.clientY-g.center.y;
    const dx = x-g.x, dy = y-g.y, distance = Math.hypot(dx,dy);
    if (!distance || (!g.moved && distance<4)) return;
    // Follow the rim through full turns. Near the hub, or on a straight
    // swipe through it, use a linear gesture instead of flipping by 180°.
    const cross = g.x*y-g.y*x, dot = g.x*x+g.y*y;
    if (!g.moved) {
      const start = Math.hypot(g.x,g.y);
      if (start<g.radius*.32 || Math.abs(cross)<.32*start*distance) {
        g.axis = Math.abs(dx)>=Math.abs(dy) ? 'x' : 'y';
      }
      g.moved = true;
    }
    if (g.axis) g.angle += (g.axis==='x' ? dx : dy)*55/g.radius;
    else if (Math.min(Math.hypot(g.x,g.y),Math.hypot(x,y))>g.radius*.14) {
      g.angle += Math.atan2(cross,dot)*180/Math.PI;
    }
    g.x=x; g.y=y;
    const samples = g.history;
    samples.push({angle:g.angle,time:e.timeStamp});
    while (samples.length>2 && samples[0].time<e.timeStamp-85) samples.shift();
    world.style.transform = `rotate(${g.angle}deg)`;
  });

  function releaseWorld(e) {
    const g = grip;
    if (!g || (e.pointerId!==undefined && e.pointerId!==g.id)) return;
    grip = null;
    globe.classList.remove('held');
    if (globe.hasPointerCapture(g.id)) globe.releasePointerCapture(g.id);
    const up = e.type==='pointerup';
    const first = g.history[0], last = g.history.at(-1);
    const still = e.timeStamp-last.time;
    const velocity = up && still<100
      ? limit((last.angle-first.angle)/limit(last.time-first.time,16,100),-2.4,2.4)*clamp((100-still)/65)
      : 0;
    const speed = Math.abs(velocity), angle = g.angle;
    if (speed>.28) {
      // Round the coast to an upright landing in the direction of release.
      const projected = angle+velocity*(360+140*speed);
      let target = Math.round(projected/360)*360;
      if ((target-angle)*velocity<=0) target+=360*Math.sign(velocity);
      const duration = limit(2.5*Math.abs(target-angle)/speed,500+700*speed,1450+700*speed);
      unwind(angle,target,duration,'cubic-bezier(.25,.625,.5,1)');
    } else {
      // A gentle release only drifts a few degrees before settling back.
      const drift = 95*velocity, target = Math.round((angle+drift)/360)*360;
      const duration = 290+Math.abs(target-angle)*2;
      const slope = velocity*duration/(target-angle || 1);
      const ease = Math.abs(target-angle)>10 ? limit(.3*slope,-1,1) : 0;
      unwind(angle,target,duration,`cubic-bezier(.3,${ease},.55,1)`);
    }
    if (up && !g.moved) airmail.replay();
  }
  for (const type of ['pointerup','pointercancel','lostpointercapture']) globe.addEventListener(type,releaseWorld);
  window.addEventListener('blur',releaseWorld);

  const beginNameImpacts = playName();
  const airmail = paperFlight(plane,route,mask,(point,angle,lift,progress) => {
    // Pull the far leg behind the skyline. A hand-held plane always stays in front.
    const orbit = !plane.classList.contains('loose') && !reduced.matches;
    const far = orbit && progress > .38 && progress < .63;
    const depth = orbit ? Math.sin(Math.PI*progress)**2 : 0;
    const bank = clamp(Math.min((progress-.3)/.11,(.7-progress)/.11));
    flight.classList.toggle('behind',far);
    world.style.rotate = (orbit ? -9*depth*Math.sin(TAU*progress) : 0)+'deg';
    plane.style.left=point.x/3.6+'%';
    plane.style.top=point.y/1.1+'%';
    plane.style.setProperty('--bank',(angle+21+lift*8)+'deg');
    plane.style.setProperty('--fold',1-depth*(.3+.25*bank)+lift*.1);
  },true,beginNameImpacts);
  $('.route-hit').addEventListener('click',airmail.replay);
  flight.addEventListener('pointermove',e=>{
    if (e.pointerType !== 'mouse' || reduced.matches || e.buttons) return;
    const box = flight.getBoundingClientRect();
    const x = (e.clientX-box.left)/box.width - 165/360;
    const y = (e.clientY-box.top)/box.height - 63/110;
    world.style.setProperty('--map-x',limit(x*50,-9,9)+'px');
    world.style.setProperty('--map-y',limit(y*12,-4,4)+'px');
  });

  const glider = $('.post-plane');
  const contactTitle = $('#contact-title');
  let postFlight;
  // Preparing this flight measures the contact section, so it waits until app.js has laid that section out.
  if (root.classList.contains('later')) document.addEventListener('laidout',preparePost,{once:true});
  else preparePost();
  function preparePost() {
    postFlight = paperFlight(mailFlight,$('#mailpath'),$('#mailwake use'),(point,angle,lift,progress) => {
      // Keep the smaller loops visible, then open the wings on final approach.
      const routeSize = 1 - .48*clamp((1-progress)*10);
      const size = mailFlight.classList.contains('loose') ? routeSize + lift*(1.12-routeSize) : routeSize;
      glider.setAttribute('transform','translate('+point.x+' '+point.y+') rotate('+(angle+35+lift*9)+') scale('+size+') translate(-324 -47)');
    },false,contactImpacts());
  }

  function contactImpacts() {
    if (!contactTitle.animate) return;
    const text = contactTitle.textContent;
    const letters = [];
    const punctuation = text.match(/[.。।]$/u)?.[0];
    const copy = punctuation ? text.slice(0,-1) : text;
    const graphemes = Intl.Segmenter
      ? new Intl.Segmenter(root.lang,{granularity:'grapheme'}).segment(copy)
      : Array.from(copy, segment => ({segment}));
    const parts = Array.from(graphemes, ({segment}) => {
      if (!/\p{L}/u.test(segment)) return segment;
      const el = document.createElement('span');
      el.textContent = segment;
      letters.push(el);
      return el;
    });
    if (!letters.length) return;
    contactTitle.setAttribute('aria-label',text);
    if (!punctuation) {
      contactTitle.replaceChildren(...parts);
      return planeTracker(glider,contactTitle,letterPhysics(letters).prepareInk).track;
    }
    // Keep the text inline for wrapping and joined scripts, independently of the dot.
    const words = document.createElement('span');
    words.className = 'contact-letters';
    words.append(...parts);
    function syncControl() {
      if (reduced.matches) {
        words.removeAttribute('role');
        words.removeAttribute('tabindex');
        words.removeAttribute('aria-label');
      } else {
        words.setAttribute('role','button');
        words.tabIndex = 0;
        words.setAttribute('aria-label',text + ' ' + T['contact.scatter']);
      }
    }
    syncControl();
    reduced.addEventListener('change',syncControl);
    words.addEventListener('keydown', e => {
      if (reduced.matches || (e.key !== 'Enter' && e.key !== ' ')) return;
      e.preventDefault();
      if (!e.repeat) words.click();
    });
    const dot = document.createElement('button');
    dot.type = 'button';
    dot.className = 'contact-dot';
    dot.setAttribute('aria-label',T['contact.dot']);
    const mark = document.createElement('span');
    mark.className = 'sr';
    mark.textContent = punctuation;
    dot.append(mark);
    contactTitle.replaceChildren(words,dot);
    return playTitle(contactTitle,letters,dot,glider);
  }

  // Typeset the two words once. Only the ink moves, never the surrounding text.
  function playName() {
    const button = $('.name-play'), dot = $('.name-dot');
    if (!button || !dot || !button.animate) return;
    const letters = [];
    for (const word of button.querySelectorAll('span:not(.name-dot)')) {
      const glyphs = Array.from(word.textContent, char => {
        const el = document.createElement('i');
        el.textContent = char;
        return el;
      });
      word.replaceChildren(...glyphs);
      letters.push(...glyphs);
    }

    return playTitle(button,letters,dot,plane);
  }

  function playTitle(button,letters,dot,aircraft) {
    const contact = aircraft !== plane;
    const lineHeight = () => contact ? letters[0].offsetHeight : button.offsetHeight;
    const center = el => (contact ? 0 : el.parentElement.offsetLeft) + el.offsetLeft + el.offsetWidth / 2;
    const dotCenter = () => dot.offsetLeft + dot.offsetWidth / 2;
    // Collisions follow the painted period, independently of the larger touch target.
    const contactRadius = () => parseFloat(getComputedStyle(dot, '::before').width) / 2;
    const dotY = () => contact ? dot.offsetTop + dot.offsetHeight/2 : button.offsetHeight*.73;
    const arena = () => contact
      ? {left:0,top:0,right:root.clientWidth,bottom:innerHeight}
      : hero.getBoundingClientRect();
    const {motion, move, kick, prepareInk} = letterPhysics(letters);
    let drag, lastLetter, suppressClick = false;
    function makeImpacts({hitLetters = new Set(), deflected = false} = {}) {
      const ink = prepareInk(contact ? contactRadius() : 0,hitLetters,deflected);
      const {sweep, period, baseline, radius} = ink;
      const originX = contact ? dotCenter() : dot.offsetLeft + (period.actualBoundingBoxRight - period.actualBoundingBoxLeft) / 2;
      const originY = contact ? dotY() : baseline + (period.actualBoundingBoxDescent - period.actualBoundingBoxAscent) / 2;

      // The plane can launch the dot, but that same impulse cannot launch the plane again.
      let hitWorld = contact, hitPlane = deflected, previous = deflected ? null : wing.getScreenCTM();
      return (x0,y0,x1,y1,speed) => {
        const dx = x1-x0, dy = y1-y0;
        const box = button.getBoundingClientRect();
        const x = box.left+originX+x0, y = box.top+originY+y0;
        if (!hitWorld && strikeWorld(x,y,dx,dy,radius,speed)) {
          hitWorld = true;
          return true;
        }
        if (!hitPlane && !reduced.matches) {
          const current = wing.getScreenCTM();
          if (previous && current && speed >= .15) {
            hitPlane = strikePlane(previous,current,x,y,dx,dy,radius,speed,hitLetters);
            if (hitPlane) return true;
          }
          previous = current;
        }
        if (!contact && x0 >= 0 && dx >= 0) return;
        sweep([{x,y,dx,dy}],dx,dy,speed);
      };
    }

    // Recoil the dot after transferring momentum to the plane or the world.
    function reboundDot(bounds,x,y,dx,dy,speed) {
      const scale = Math.min(42,lineHeight()*.38)*clamp(speed/1.6) / (Math.hypot(dx,dy)||1);
      const rx = limit(x-dx*scale,bounds.left,bounds.right);
      const ry = limit(y-dy*scale,bounds.top,bounds.bottom);
      move(dot,[
        {translate:`${x}px ${y}px`,easing:'ease-out'},
        {translate:`${rx}px ${ry}px`,offset:.2,easing:'cubic-bezier(.46,0,.2,1)'},
        {translate:`${-x*.045}px ${-y*.045}px`,offset:.82,easing:'ease-out'},
        {translate:'0 0'}
      ],800);
    }

    // Follow the actual eased flight up to the turn. The automatic trip home
    // is deliberately harmless, and grabbing the dot cancels the old flight.
    function followThrow(throwState,path,animation) {
      let {x:prevX,y:prevY} = throwState;
      let prevTime = 0, next = 0;
      const duration = animation.effect.getTiming().duration;
      const turn = duration * path.at(-1).offset;
      function advance(x,y,time) {
        if (time <= prevTime || motion.get(dot) !== animation) return;
        const dx=x-prevX, dy=y-prevY, speed=Math.hypot(dx,dy)/(time-prevTime);
        if (throwState.impact(prevX,prevY,x,y,speed)) reboundDot(throwState,x,y,dx,dy,speed);
        prevX = x; prevY = y; prevTime = time;
      }
      function sample() {
        if (motion.get(dot) !== animation || reduced.matches) return;
        const time = Math.min(turn, animation.currentTime || 0);
        // Keep the actual bounce path even when a frame spans a change of direction.
        while (next < path.length && path[next].offset*duration <= time) {
          const {x,y,offset} = path[next++];
          advance(x,y,offset*duration);
        }
        if (time < turn) {
          const [x,y] = getComputedStyle(dot).translate.split(' ').map(parseFloat);
          if (Number.isFinite(x) && Number.isFinite(y)) advance(x,y,time);
          requestAnimationFrame(sample);
        }
      }
      requestAnimationFrame(sample);
    }
    function scatter(x) {
      const { width:w, left } = button.getBoundingClientRect();
      const h = lineHeight();
      const greeting = contact ? null : $('.greeting span').getBoundingClientRect();
      letters.forEach((el, i) => {
        const cx = left + center(el), dx = cx - left - x, side = Math.sign(dx) || 1;
        const strength = 1 - .45 * Math.abs(dx) / w;
        const belowGreeting = greeting && (rtl ? cx > greeting.left - h*.4 : cx < greeting.right + h*.4);
        const lift = i % 2 ? (belowGreeting ? -.29 : -.67) : .25;
        const shift = side * h * strength * (.18 + Math.random() * .32);
        const margin = h * .54;
        kick(el, limit(shift,margin-cx,innerWidth-margin-cx), h * lift * (.8 + Math.random() * .37),
          side * (14 + Math.random() * 23), 860 + Math.random() * 180, 125 * Math.abs(dx) / w);
      });
      const cx = left + dotCenter();
      const hop = contact ? limit((rtl ? -.28 : .28)*h, dot.offsetWidth-cx, root.clientWidth-dot.offsetWidth-cx) : .28*h;
      move(dot, [
        { translate:'0 0', easing:'ease-out' },
        { translate:`${hop}px ${-h}px`, offset:.36, easing:'ease-in' },
        { translate:'0 0', offset:.68, easing:'ease-out' },
        { translate:`${hop*3/14}px ${-.23*h}px`, offset:.83, easing:'ease-in' },
        { translate:'0 0' }
      ], 920);
    }
    // Two hops to the first letter, then one long arc home.
    function skipDot() {
      const h = lineHeight(), start = dotCenter(), end = center(letters[0]);
      const middle = letters[Math.floor(letters.length/2)];
      const mid = contact ? center(middle) : (start+end)/2;
      const landing = el => contact ? el.offsetTop + el.offsetHeight*.7 - dotY() : 0;
      const midY = landing(middle), endY = landing(letters[0]);
      const hops = [[start,0,mid,midY,1.12,0,.32], [mid,midY,end,endY,.96,.32,.6], [end,endY,start,0,1.38,.6,1]];
      const frames = [];
      for (const [a,ay,b,by,height,t0,t1] of hops) {
        for (let j = frames.length ? 1 : 0; j <= 20; j++) {
          const t = j / 20;
          frames.push({ offset:t0 + (t1-t0)*t, translate:`${a-start+(b-a)*t}px ${ay+(by-ay)*t-4*h*height*t*(1-t)}px` });
        }
      }
      move(dot, frames, 1380);
      letters.forEach((el, i) => {
        const x = center(el), near = Math.abs(x-mid) < h && Math.abs(landing(el)-midY)<h*.5;
        const first = contact ? i < letters.length/2 : x < mid;
        const time = near ? .32 : first ? .6 : 1;
        const dx = x - (near ? mid : first ? end : start);
        kick(el, Math.sign(dx)*.065*h, -.24*h, i%2 ? 9 : -9, 480, time*1380 + Math.abs(dx)*.7);
      });
    }
    function grabLetter(letter,e) {
      // Catch a hopping or returning letter exactly where the pointer found it.
      const rect = letter.getBoundingClientRect(), bounds = arena();
      const style = getComputedStyle(letter);
      const matrix = style.transform === 'none' ? null : new DOMMatrixReadOnly(style.transform);
      const ox = matrix ? matrix.e : parseFloat(style.left) || 0;
      const oy = matrix ? matrix.f : parseFloat(style.top) || 0;
      const angle = matrix ? Math.atan2(matrix.b,matrix.a)*180/Math.PI : 0;
      drag = {letter,id:e.pointerId,sx:e.clientX,sy:e.clientY,ox,oy,angle,x:ox,y:oy,
        left:bounds.left-rect.left, right:bounds.right-rect.right,
        top:Math.max(bounds.top,$('.topbar').getBoundingClientRect().bottom)-rect.top,
        bottom:Math.min(bounds.bottom,innerHeight)-rect.bottom};
      letter.setPointerCapture(e.pointerId);
      motion.get(letter)?.cancel();
      motion.delete(letter);
      letter.classList.add('held');
      Object.assign(letter.style,letterPose(contact,ox,oy,angle));
    }
    function releaseLetter(d) {
      const {letter,x,y,angle} = d;
      letter.classList.remove('held');
      for (const prop of ['position','left','top','transform']) letter.style.removeProperty(prop);
      if (reduced.matches || !(x || y || angle)) return;
      const pose = k => letterPose(contact,k*x,k*y,k*angle);
      const distance = Math.hypot(x,y);
      const bounce = Math.min(.085,16/(distance || 1));
      move(letter,[
        {...pose(1),easing:'cubic-bezier(.25,.05,.2,1)'},
        {...pose(-bounce),offset:.64,easing:'ease-in-out'},
        {...pose(bounce*.22),offset:.87,easing:'ease-out'},
        pose(0)
      ],420 + Math.min(270,distance*.75));
    }
    button.addEventListener('pointermove', e => {
      if (drag?.letter && drag.id === e.pointerId) {
        const d = drag, dx = e.clientX-d.sx, dy = e.clientY-d.sy;
        if (!suppressClick && Math.hypot(dx,dy) < 4) return;
        suppressClick = true;
        d.x = d.ox + limit(dx,d.left,d.right);
        d.y = d.oy + limit(dy,d.top,d.bottom);
        Object.assign(d.letter.style,letterPose(contact,d.x,d.y,d.angle));
        return;
      }
      if (drag || e.pointerType !== 'mouse' || reduced.matches) return;
      const el = letters.includes(e.target) ? e.target : null;
      if (el && el !== lastLetter && !motion.has(el)) {
        kick(el, e.movementX > 0 ? 2 : -2, -lineHeight()*.13, e.movementX > 0 ? 6 : -6, 475);
      }
      lastLetter = el;
    });
    button.addEventListener('pointerleave', () => { lastLetter = null; });
    button.addEventListener('click', e => {
      if (reduced.matches || drag || (suppressClick && e.detail)) return;
      if (dot.contains(e.target)) skipDot();
      else if (!contact || e.target.closest('.contact-letters')) {
        scatter(e.detail ? e.clientX - button.getBoundingClientRect().left : button.offsetWidth / 2);
      }
    });
    button.addEventListener('pointerdown', e => {
      if (!e.isPrimary || e.button !== 0 || drag) return;
      suppressClick = false;
      if (e.pointerType === 'mouse' && letters.includes(e.target)) {
        grabLetter(e.target,e);
        return;
      }
      if (e.target !== dot) return;
      const box = button.getBoundingClientRect(), bounds = arena();
      const x = box.left + dotCenter(), y = box.top + dotY();
      const r = Math.max(10, lineHeight()*.11);
      const [ox,oy] = getComputedStyle(dot).translate.split(' ').map(parseFloat);
      motion.get(dot)?.cancel();
      motion.delete(dot);
      drag = { id:e.pointerId, sx:e.clientX, sy:e.clientY, ox:ox||0, oy:oy||0,
        left:bounds.left+r-x, right:bounds.right-r-x, top:bounds.top+r-y, bottom:bounds.bottom-r-y,
        x:ox||0, y:oy||0, vx:0, vy:0, time:e.timeStamp };
      dot.setPointerCapture(e.pointerId);
      dot.classList.add('held');
      dot.style.translate = `${drag.x}px ${drag.y}px`;
    });
    dot.addEventListener('pointermove', e => {
      if (drag?.id !== e.pointerId) return;
      const d = drag, dx = e.clientX - d.sx, dy = e.clientY - d.sy;
      if (!suppressClick && Math.hypot(dx,dy) < 4) return;
      suppressClick = true;
      const x = limit(d.ox + dx,d.left,d.right), y = limit(d.oy + dy,d.top,d.bottom);
      const dt = Math.max(5, e.timeStamp - d.time);
      // Pausing to aim clears momentum from the previous direction.
      const carry = dt < 90 ? .35 : 0;
      d.vx = carry*d.vx + (1-carry)*(x-d.x)/dt;
      d.vy = carry*d.vy + (1-carry)*(y-d.y)/dt;
      if (!reduced.matches) {
        d.impact ||= makeImpacts();
        if (d.impact(d.x,d.y,x,y,Math.hypot(x-d.x,y-d.y)/dt)) d.hitAt = e.timeStamp;
      }
      d.x = x; d.y = y; d.time = e.timeStamp;
      dot.style.translate = `${x}px ${y}px`;
    });
    function release(e) {
      if (drag?.id !== e.pointerId) return;
      const d = drag;
      drag = null;
      if (d.letter) {
        releaseLetter(d);
        return;
      }
      dot.classList.remove('held');
      dot.style.translate = '';
      if (reduced.matches || !suppressClick) return;
      if (e.type === 'pointerup' && d.hitAt != null && e.timeStamp-d.hitAt < 100) {
        reboundDot(d,d.x,d.y,d.vx,d.vy,Math.hypot(d.vx,d.vy));
        return;
      }
      // On phones the globe sits below the buttons, further from the period.
      const downToWorld = !contact && innerWidth <= 760 && d.vy > 0;
      const range = downToWorld ? Math.min(innerWidth,innerHeight*.7)
        : contact && d.vy>0 ? Math.min(460,innerHeight*.6) : lineHeight()*3.2;
      let glide = e.type === 'pointerup' && e.timeStamp-d.time < 90
        ? Math.min(downToWorld ? 205 : 146, range / Math.max(.1,Math.hypot(d.vx,d.vy))) : 0;
      // Shorten a throw at the edge without changing the direction of aim.
      if (d.vx) glide = Math.min(glide, ((d.vx>0 ? d.right : d.left)-d.x)/d.vx);
      if (d.vy) {
        const top = Math.min(d.y,d.top + $('.topbar').getBoundingClientRect().bottom);
        glide = Math.min(glide, ((d.vy>0 ? d.bottom : top)-d.y)/d.vy);
      }
      const x = limit(d.x+d.vx*glide,d.left,d.right), y = limit(d.y+d.vy*glide,d.top,d.bottom);
      const flight = Math.hypot(x-d.x,y-d.y);
      const frames = [{ translate:`${d.x}px ${d.y}px`, easing:'ease-out' }];
      if (flight > 3) frames.push({ translate:`${x}px ${y}px`, offset:.26 });
      frames.at(-1).easing = 'cubic-bezier(.48,0,.17,1)';
      frames.push({ translate:`${limit(-x*.07,-22,22)}px ${limit(-y*.07,-20,20)}px`, offset:.8, easing:'ease-out' }, { translate:'0 0' });
      move(dot, frames, 640 + Math.min(320, Math.hypot(x,y)*.38) + flight);
      if (flight > 3 && d.impact) followThrow(d,[{x,y,offset:frames[1].offset}],motion.get(dot));
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture']) button.addEventListener(type,release);
    const {wing, wings, pivot, view, wingOutline, track} = planeTracker(aircraft,button,prepareInk);
    // Use the same contact surface whichever object was thrown. Express both
    // ends of the sweep in the plane's local coordinates as it moves and banks.
    function touchesPlane(previous,current,start,end,radius) {
      const a = start.matrixTransform(previous.inverse());
      const b = end.matrixTransform(current.inverse());
      const r = radius/Math.hypot(current.a,current.b) + 1;
      if (Math.min(a.x,b.x)>view.x+view.width+r || Math.max(a.x,b.x)<view.x-r ||
          Math.min(a.y,b.y)>view.y+view.height+r || Math.max(a.y,b.y)<view.y-r) return false;
      const ux=b.x-a.x, uy=b.y-a.y, length2=ux*ux+uy*uy;
      const touches = point => {
        const t = clamp(((point.x-a.x)*ux+(point.y-a.y)*uy)/(length2 || 1));
        return Math.hypot(a.x+t*ux-point.x,a.y+t*uy-point.y) <= r;
      };
      return wingOutline().some(touches) || wings.some(path=>path.isPointInFill(b));
    }
    function strikePlane(previous,current,x,y,dx,dy,radius,speed,hitLetters) {
      const distance = Math.hypot(dx,dy);
      if (distance < .25 || !touchesPlane(previous,current,new DOMPoint(x,y),new DOMPoint(x+dx,y+dy),radius)) return false;
      const center = pivot.matrixTransform(current);
      const vx = dx/distance, vy = dy/distance;
      const width = contact ? aircraft.getBoundingClientRect().width : plane.offsetWidth;
      const offset = ((x-center.x)*vy - (y-center.y)*vx) / (width*.5);
      return (contact ? postFlight : airmail).deflect(vx,vy,speed,limit(offset,-1,1),hitLetters);
    }
    function dotPosition() {
      // The period sits near the baseline, well below the centre of its line box.
      const box = dot.getBoundingClientRect();
      if (contact) return new DOMPoint(box.left+box.width/2,box.top+box.height/2);
      return new DOMPoint(box.left + .58*box.width, box.top + .67*box.height);
    }
    function deflectDot(point,dx,dy,speed,radius,hitLetters) {
      const [startX,startY=0] = getComputedStyle(dot).translate.split(' ').map(n=>parseFloat(n) || 0);
      const bounds = arena();
      const top = Math.max(bounds.top,$('.topbar').getBoundingClientRect().bottom);
      const strength = 1-Math.exp(-1.35*speed);
      const range = Math.min(206,lineHeight()*1.95)*(.28+.72*strength);
      const length = Math.hypot(dx,dy);
      const path = [];
      // Keep the first impulse aligned with the flight. Let the dot bounce
      // off a nearby edge instead of disappearing on narrow screens.
      const bounce = (n,lo,hi) => {
        const edge = limit(n,lo,hi);
        return edge + (edge-n)*.52;
      };
      for (let i=0; i<=16; i++) {
        const t=i/16, travel=range*(1-(1-t)**3);
        const x=bounce(point.x+travel*dx/length,bounds.left+radius,bounds.right-radius);
        const y=bounce(point.y+travel*dy/length-.6*range*t*(1-t),top+radius,bounds.bottom-radius);
        path.push({x:startX+x-point.x,y:startY+y-point.y,offset:.34*t});
      }
      const frames = path.map(({x,y,offset}) => ({translate:`${x}px ${y}px`,offset}));
      const back = .09*range/length;
      frames.at(-1).easing='cubic-bezier(.46,0,.2,1)';
      frames.push({translate:`${-dx*back}px ${-dy*back}px`,offset:.78,easing:'ease-out'}, {translate:'0 0'});
      move(dot,frames,730+350*strength);
      const impact = makeImpacts({hitLetters,deflected:true});
      followThrow({x:startX,y:startY,impact},path,motion.get(dot));
    }
    return function beginPlaneThrow(time,priorHits) {
      // Share the first object's hits and never knock it back a second time.
      const hitLetters = priorHits ?? new Set();
      let lastDot = dotPosition(), hitDot = !!priorHits, hitWorld = contact;
      return track(time,hitLetters,(previous,current,dx,dy,speed,bounds) => {
        // Only the outward sweep is tracked. A wing and the nose share one impact.
        if (!hitWorld) {
          const disk = worldDisk();
          if (disk && touchesPlane(previous,current,disk.center,disk.center,disk.radius)) {
            const from = pivot.matrixTransform(previous);
            const rx = from.x-disk.center.x, ry = from.y-disk.center.y;
            if (rx*dx+ry*dy < 0) {
              const length = Math.hypot(dx,dy), ux = dx/length, uy = dy/length;
              const lever = limit((rx*uy-ry*ux)/disk.radius,-1,1);
              spinWorld(ux,uy,lever,speed);
              hitWorld = true;
            }
          }
        }
        if (!hitDot) {
          const point = dotPosition(), radius = contact ? contactRadius() : bounds.height*.08;
          if (!drag && touchesPlane(previous,current,lastDot,point,radius)) {
            hitDot = true;
            deflectDot(point,dx,dy,speed,radius,hitLetters);
          }
          lastDot = point;
        }
      });
    };
  }

  // A seeded sky stays in place through a theme change.
  let seed = 1937;
  const random = () => ((seed = seed * 16807 % 2147483647) / 2147483647);
  const stars = Array.from({length:122}, () => [random(), random(), random()*TAU, random()]);
  const lights = Array.from({length:135}, () => {
    const x = 530 + random()*1370;
    return [x, 746 - (x-530)*.135 + random()*77, random()*TAU];
  });
  // Light New Year snowfall behind the text. The snow on the buttons is in snow.js.
  const flurry = root.classList.contains('winter')
    ? Array.from({length:76}, () => [random(), random(), random(), random()*TAU]) : [];
  if(flurry.length) {
    // Loaded in season only, so the rest of the year costs nothing. The build stamps the address.
    const script = document.createElement('script');
    script.src = document.querySelector('[data-snow]').dataset.snow;
    document.head.append(script);
  }
  // The evening scene waits for the page to load, so it never competes with the first screen.
  // Someone who scrolls sooner gets it at once, because the hero is already held in place.
  // It shares this drawing loop through hero.scene = { night, awake: 0 to 1, paint(ctx, X, Y, scale, rtl) }.
  let asked = false;
  const evening = () => {
    if(asked) return;
    asked = true; removeEventListener('scroll',evening);
    const script = document.createElement('script');
    script.src = hero.parentElement.dataset.evening;
    document.head.append(script);
  };
  if(document.readyState === 'complete' || scrollY > 0) evening();
  else {
    addEventListener('scroll',evening,{passive:true});
    addEventListener('load',() => setTimeout(evening,60),{once:true});
  }
  const pointer = { x:-1000, y:-1000 };
  const track = e => {
    const b = hero.getBoundingClientRect();
    pointer.x=e.clientX-b.left; pointer.y=e.clientY-b.top;
  };
  const leave = () => { pointer.x=-1000; pointer.y=-1000; };
  hero.addEventListener('pointermove',track,{passive:true});
  hero.addEventListener('pointerdown',track,{passive:true});
  hero.addEventListener('pointerleave',leave);
  hero.addEventListener('pointercancel',leave);
  let veil = 1; // how much of the night or day sky shows while one turns into the other
  function dot(x,y,r,fill,alpha) {
    ctx.globalAlpha = clamp(alpha)*veil; ctx.fillStyle=fill; ctx.beginPath();
    ctx.arc(x,y,r,0,TAU); ctx.fill();
  }
  function twinkle(x,y,size,alpha) {
    dot(x,y,size*.42,'#fffbdc',alpha);
    ctx.beginPath(); ctx.moveTo(x-size*2.1,y); ctx.lineTo(x+size*2.1,y);
    ctx.moveTo(x,y-size*2.5); ctx.lineTo(x,y+size*2.5);
    ctx.lineWidth=.95; ctx.strokeStyle='#ffe7b0'; ctx.stroke();
  }
  const textBox = () => hero.scene?.box || copyBox;
  function night(t) {
    const words = textBox();
    const reach = Math.min(156,width*.19);
    const chain = [];
    for(const [a,b,phase,weight] of stars) {
      const x = width*a, y = b*Y(510);
      if (x>words.left && x<words.right && y>words.top && y<words.bottom) continue;
      if (Math.hypot(x-X(1369), y-Y(409))<155*scale) continue;
      const d = Math.hypot(x-pointer.x,y-pointer.y);
      const focus = clamp(1-d/reach);
      const alpha = .5+.4*Math.sin(t*1.4+phase);
      if (d<reach) chain.push([x,y,d]);
      if (weight>.86 || focus>0) twinkle(x,y,.6+weight+focus,alpha+focus);
      else dot(x,y,.5+weight,'#ffe4bc',alpha);
    }
    let px=pointer.x, py=pointer.y;
    for(const [x,y,d] of chain.sort((a,b)=>a[2]-b[2]).slice(0,5)) {
      ctx.strokeStyle='#ffdfa3'; ctx.globalAlpha=.62*(1-d/reach)*veil;
      ctx.beginPath(); ctx.moveTo(px,py); ctx.lineTo(x,y); ctx.stroke();
      px=x; py=y;
    }
    if(dark()) for(const [x,y,p] of lights) {
      const glow = Math.pow(.5+.5*Math.sin(t*1.4+p),4)*(hero.scene?.awake ?? 1);
      if(glow<.03) continue;
      dot(X(x),Y(y),3*scale,'#ffa359',glow*.32);
      dot(X(x),Y(y),Math.max(.6,scale*1.2),'#ffefa7',glow);
    }
    const pass = (t+.1)%7.4;
    if (pass<1.55) {
      const u=pass/1.55, x=X(1460-585*u), y=Y(60+204*u);
      const tx=x+(rtl?-1:1)*190*scale, ty=y-66*scale;
      const tail=ctx.createLinearGradient(tx,ty,x,y);
      tail.addColorStop(0,'#ffe8c200'); tail.addColorStop(1,'#fff6cf');
      ctx.globalAlpha=Math.sin(u*Math.PI)*veil; ctx.lineWidth=1.8;
      ctx.strokeStyle=tail; ctx.beginPath(); ctx.moveTo(tx,ty); ctx.lineTo(x,y); ctx.stroke();
      twinkle(x,y,2.3,ctx.globalAlpha);
    }
  }
  // Wing pairs have a shared shoulder and distinct, phase shifted wing tips.
  function swifts(t) {
    const u = ((t+2)%17)/12;
    if (u>1) return;
    for(let i=0;i<5;i++) {
      const x=X(1980-u*1180+42*i), y=Y(263+82*Math.sin(5*u+i*.24)+i%3*23);
      const size=scale*(.75+.27*(i%3));
      const flap=Math.sin(t*9.5+i*2)*(.6+.4*Math.cos(t*1.8+i));
      ctx.save(); ctx.globalAlpha=.9*clamp((.85-u)*8)*veil; ctx.translate(x,y);
      ctx.rotate(-.22*Math.cos(5*u)+flap*.16); ctx.scale(size,size);
      ctx.beginPath(); ctx.moveTo(-14,-4+flap*8);
      ctx.quadraticCurveTo(-6,-5+flap*4,0,0);
      ctx.quadraticCurveTo(6,-7+flap*4,13,-6+flap*8);
      ctx.quadraticCurveTo(6,-5+flap*4,1,3);
      ctx.lineTo(1,6); ctx.lineTo(-2,3);
      ctx.quadraticCurveTo(-6,-3+flap*4,-14,-4+flap*8);
      ctx.fillStyle='#183149'; ctx.fill(); ctx.restore();
    }
  }
  function snowfall(t) {
    const words = textBox();
    const count = Math.min(flurry.length, Math.round(width/13)), across = width+30, down = height+20;
    for(const [a,b,size,phase] of flurry.slice(0,count)) {
      const x = (a*across + t*(5+9*size) + 13*Math.sin(t*.6+phase)+across)%across-15;
      const y = (b*down + t*(17+25*size))%down-10;
      const text = x>words.left && x<words.right && y>words.top && y<words.bottom;
      const r = .9+1.7*size, alpha = (text?.3:.92)*clamp((height-y)/110);
      if(!dark() && !(hero.scene?.night>.5)) dot(x+.5,y+.8,r+.4,'#7d9cb8',alpha*.6); // white alone is lost on the day sky
      dot(x,y,r,'#ffffff',alpha);
    }
  }
  let visible=false, frameId=0, previous=0, elapsed=0, nightTime=0;
  function draw(now) {
    if(now-previous>=32) {
      const dt = Math.min(.08,(now-previous)/1000);
      elapsed+=dt; previous=now;
      ctx.clearRect(0,0,width,height);
      const moon = hero.scene ? hero.scene.night : +dark();
      if(moon<1) { veil=1-moon; swifts(elapsed); }
      if(moon>0) { veil=moon; nightTime+=dt; night(nightTime); }
      else nightTime=0;
      veil=1;
      hero.scene?.paint(ctx,X,Y,scale,rtl);
      snowfall(elapsed);
      const blink=Math.pow(.5+.5*Math.cos(elapsed*3.25),9);
      dot(X(1495),Y(191),Math.max(4,scale*9),'#ff582d',blink*.35);
      dot(X(1495),Y(191),Math.max(1.8,scale*2.8),'#ffde90',blink);
    }
    frameId=requestAnimationFrame(draw);
  }
  function refresh() {
    cancelAnimationFrame(frameId);
    if (visible && !document.hidden && !reduced.matches && !dialog.open) frameId=requestAnimationFrame(draw);
    else if(reduced.matches) ctx.clearRect(0,0,width,height);
  }
  new IntersectionObserver(([entry]) => { visible=entry.isIntersecting; refresh(); }).observe(hero);
  document.addEventListener('visibilitychange',refresh);
  reduced.addEventListener('change',refresh);
  const reveal = new IntersectionObserver(entries => {
    for(const {target,isIntersecting} of entries) {
      if(!isIntersecting) continue;
      reveal.unobserve(target);
      if(reduced.matches || !target.animate) continue;
      const dir = target.matches('.card--md') ? 1 : -1;
      const start = target.matches('.card') ? 'translateY(34px) rotate('+(dir*1.2)+'deg)' : 'translateY(21px)';
      target.animate([{opacity:.22,transform:start},{opacity:1,transform:'none'}], {
        duration:680, delay:dir===1?90:0, easing:'cubic-bezier(.18,.78,.22,1)',fill:'backwards'
      });
    }
  },{threshold:.05});
  document.querySelectorAll('.bento .card, .section__title, .lane, .now__photo, .contact__title, .faq__list details').forEach(el=>reveal.observe(el));

  const paper = $('.souvenir'), c = paper.getContext('2d');
  const input = $('.inscription input'), flip = $('[data-flip]'), save = $('[data-save]');
  const error = $('[data-post-error]');
  const pictures = new Map();
  let mode, picture, active=0;
  input.placeholder=T['post.greeting'];
  function printCard() {
    if(!picture) return;
    const night = mode === 'night';
    const ink = night ? '#ffeed0' : '#10243b';
    const accent = night ? '#ffac72' : '#c94117';
    const message = input.value.trim() || input.placeholder;
    paper.setAttribute('aria-label','Ankara · '+message);
    c.fillStyle='#fff6de'; c.fillRect(0,0,1800,1080);
    c.save(); c.beginPath(); c.rect(32,32,1736,1016); c.clip();
    c.drawImage(picture,0,0,1914,822,-270,32,2366,1016);
    c.fillStyle=ink;
    c.font='600 24px Schibsted, sans-serif';
    c.letterSpacing='5px';
    c.fillText('TÜRKİYE   /   06',115,164);
    c.letterSpacing='-6px';
    c.font='530 169px "Newsreader Variable", Georgia, serif';
    c.fillText('Ankara',102,365);
    const end = c.measureText('Ankara').width+113;
    c.beginPath(); c.arc(end,353,12,0,TAU); c.fillStyle=accent; c.fill();
    c.letterSpacing='0px';
    c.fillRect(116,419,104,5);
    const segments = typeof Intl.Segmenter === 'function'
      ? [...new Intl.Segmenter(undefined,{granularity:'grapheme'}).segment(message)].map(s=>s.segment)
      : [...message];
    function linesAt(size) {
      c.font='500 '+size+'px Schibsted, sans-serif';
      const lines=[]; let row='';
      for(const char of segments) {
        if(c.measureText(row+char).width>695) {
          const at = row.lastIndexOf(' ');
          const cut = at>row.length*.5 ? at+1 : row.length;
          lines.push(row.slice(0,cut).trim()); row=row.slice(cut);
        }
        row+=char;
      }
      if(row.trim()) lines.push(row.trim());
      return lines;
    }
    let size=58, rows=linesAt(size);
    while(rows.length>3 && size>21) rows=linesAt(--size);
    const fromRight = /^[^\p{L}]*[\u0590-\u08ff]/u.test(message);
    c.direction=fromRight?'rtl':'ltr'; c.textAlign=fromRight?'right':'left';
    c.fillStyle=ink;
    rows.forEach((row,i)=>c.fillText(row,fromRight?810:114,525+i*size*1.32));
    c.restore();
    // Postal cancellation engraved in the sky.
    c.save(); c.translate(1530,154); c.rotate(.17);
    c.strokeStyle=ink; c.fillStyle=ink; c.globalAlpha=.76; c.lineWidth=3;
    for(const r of [99,88]) { c.beginPath(); c.arc(0,0,r,0,TAU); c.stroke(); }
    c.textAlign='center'; c.font='700 21px Schibsted, sans-serif';
    c.fillText('ANKARA',0,-35); c.fillText('burak.pm',0,50);
    c.beginPath(); c.moveTo(-85,-22); c.lineTo(85,-22); c.moveTo(-85,24); c.lineTo(85,24); c.stroke();
    c.font='600 23px Schibsted, sans-serif';
    c.fillText(new Date().toLocaleDateString('tr-TR',{day:'2-digit',month:'2-digit',year:'numeric',timeZone:'Europe/Istanbul'}),0,9);
    for(let j=-1;j<=1;j++) {
      c.beginPath(); c.moveTo(-256,17*j); c.bezierCurveTo(-195,17*j-40,-152,17*j+38,-93,17*j); c.stroke();
    }
    c.restore();
  }
  async function changePrint(next, rotate) {
    const request = ++active;
    save.disabled=flip.disabled=true;
    error.hidden=true;
    try {
      if(!pictures.has(next)) {
        const image = new Image();
        image.src='/assets/art/ankara-'+next+'.webp';
        await image.decode();
        pictures.set(next,image);
      }
      await document.fonts.ready;
      if(request!==active) return;
      if(rotate && !reduced.matches && paper.animate) {
        await paper.animate([{transform:'rotate(-1deg)'},{transform:'rotateY(90deg)'}],{duration:210,easing:'ease-in'}).finished;
        if(request!==active) return;
        paper.animate([{transform:'rotateY(-90deg)'},{transform:'rotate(-1deg)'}],{duration:310,easing:'ease-out'});
      }
      picture=pictures.get(next); mode=next;
      flip.querySelector('span').textContent=T[mode==='night'?'post.day':'post.night'];
      flip.querySelector('svg').innerHTML=mode==='night'?$('.orb .i-sun').innerHTML:$('.orb .i-moon').innerHTML;
      printCard();
      save.disabled=false;
    } catch {
      if(request===active) { error.textContent=T['post.retry']; error.hidden=false; }
    } finally { if(request===active) flip.disabled=false; }
  }
  function openPostcard() {
    dialog.showModal(); refresh();
    changePrint(dark()?'night':'day',false);
  }
  document.querySelectorAll('[data-post]').forEach(el=>{
    el.hidden=false;
    el.addEventListener('click',openPostcard);
  });
  input.addEventListener('input', printCard);
  flip.addEventListener('click',()=>changePrint(mode==='night'?'day':'night',true));
  dialog.querySelector('.sheet__close').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('click',e=>{ if(e.target===dialog) dialog.close(); });
  dialog.addEventListener('close',()=>{ active++; refresh(); });
  save.addEventListener('click',()=>{
    const link=document.createElement('a');
    link.href=paper.toDataURL('image/png');
    link.download='Ankara-'+mode+'.png';
    link.click();
    if(!reduced.matches && paper.animate) paper.animate([
      {transform:'rotate(-1deg)'},{transform:'rotate(1deg) scale(.965)'},{transform:'rotate(-1deg)'}
    ],{duration:380});
  });

})();
