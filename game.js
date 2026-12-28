// Driving, rules, the booklet and the final report. The drives themselves are in levels.js.
{
  const $ = id => document.getElementById(id), T = THREE, W = World, KMH = 3.6, { LIST, SPEED, BOOK, where, hm } = Levels;
  const calm = matchMedia('(prefers-reduced-motion:reduce)').matches, clamp = (x, a, b) => Math.max(a, Math.min(b, x));

  // ---------- speeding fines (checked December 2026) ----------
  // [up to km/h over, euros, points, months of driving ban]
  const TOWN = [[10, 30, 0, 0], [15, 50, 0, 0], [20, 70, 0, 0], [25, 115, 1, 0], [30, 180, 1, 0], [40, 260, 2, 1], [50, 400, 2, 1], [60, 560, 2, 2], [70, 700, 2, 3], [999, 800, 2, 3]];
  const COUNTRY = [[10, 20, 0, 0], [15, 40, 0, 0], [20, 60, 0, 0], [25, 100, 1, 0], [30, 150, 1, 0], [40, 200, 1, 0], [50, 320, 2, 1], [60, 480, 2, 1], [70, 600, 2, 2], [999, 700, 2, 3]];

  // ---------- scene ----------
  const ren = new T.WebGLRenderer({ canvas: $('c'), antialias: true, powerPreference: 'high-performance' });
  ren.setPixelRatio(Math.min(devicePixelRatio || 1, 1.75)); ren.shadowMap.enabled = true; ren.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 1, .3, 1400);
  const sky = (top, mid, low) => { const c = document.createElement('canvas'); c.width = 4; c.height = 256; const g = c.getContext('2d'), l = g.createLinearGradient(0, 0, 0, 256); l.addColorStop(0, top); l.addColorStop(.3, mid); l.addColorStop(.52, low); g.fillStyle = l; g.fillRect(0, 0, 4, 256); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; return t; };
  const WX = { sun: { sky: sky('#7fb0c9', '#cfd9c4', '#f3dcae'), fog: '#f3dcae', near: 130, far: 760, hemi: 1.7, sun: 2.6 }, rain: { sky: sky('#6d7f88', '#9aa6a6', '#b9bdb2'), fog: '#b9bdb2', near: 60, far: 480, hemi: 1.9, sun: .8 }, fog: { sky: sky('#c9cbc4', '#c9cbc4', '#c9cbc4'), fog: '#c9cbc4', near: 4, far: 58, hemi: 2.2, sun: .3 } };
  scene.fog = new T.Fog('#f3dcae', 130, 760); scene.background = WX.sun.sky;
  const hemi = new T.HemisphereLight('#fff3d6', '#8a7f4d', 1.7); scene.add(hemi);
  const sun = new T.DirectionalLight('#ffe2ab', 2.6); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .04;
  Object.assign(sun.shadow.camera, { left: -55, right: 55, top: 55, bottom: -55, far: 220 }); scene.add(sun, sun.target);
  const size = () => { const w = innerWidth, h = innerHeight; ren.setSize(w, h, false); cam.aspect = w / h; cam.fov = w < h ? 70 : 58; cam.updateProjectionMatrix(); };
  addEventListener('resize', size); size();
  const me = W.car('#f4f1e6'); scene.add(me);
  const rain = new T.LineSegments(new T.BufferGeometry(), new T.LineBasicMaterial({ color: '#dfe6e6', transparent: true, opacity: .5 }));
  { const v = []; for (let i = 0; i < 700; i++) { const x = Math.random() * 40 - 20, y = Math.random() * 16, z = Math.random() * 40 - 20; v.push(x, y, z, x + .05, y + .7, z); } rain.geometry.setAttribute('position', new T.Float32BufferAttribute(v, 3)); rain.frustumCulled = false; rain.visible = false; scene.add(rain); }

  // ---------- state ----------
  let G, L = null, town = null, stage = null, acts = [], traffic = [], keys = {}, camMode = 0, sound = false, paused = false, camPos = null, camH = 0, mode = 'learn', wx = '';
  function load(level) {
    if (stage) { scene.remove(stage); stage.traverse(x => { x.geometry?.dispose(); }); }
    L = level; W.use(L); stage = new T.Group(); scene.add(stage); town = W.build(stage);
    traffic = (L.oncoming.length || L.opposite ? ['#3f6f8a', '#a43a30', '#d5a63a', '#5a6157'] : []).map((c, i) => { const o = W.car(c); stage.add(o); return { o, s: -999, i }; });
  }
  function reset(level, on) {
    if (L !== level) load(level); else { acts.forEach(a => a.drop?.()); }
    G = { on, s: L.start, d: 1.85, v: 0, yaw: 0, steer: 0, ind: 0, indT: 0, t: 0, res: {}, peak: {}, warned: {}, seen: {}, clk: L.clock, clkS: L.start, day: L.day, revHold: 0, busy: 0, over: 0, phone: 0, cards: [], known: {}, used: 0, blocks: [], lo: -2.4, hi: 2.4, crawl: 0 };
    acts = L.sits.map(c => { const a = KIND[c.t](c); a.c = c; return a; });
    traffic.forEach(t => t.s = -999); camPos = null; wx = '';
  }
  const keep = o => (stage.add(o), o);
  const limitAt = s => L.limits.find(l => s < l.to);
  const clock = () => G.clk + (G.s - G.clkS) * L.rate, setClock = m => { G.clk = m; G.clkS = G.s; };
  const learn = () => mode === 'learn';
  const front = () => G.s + 2.1;

  // ---------- usage stats (see stats.js) ----------
  const about = () => ({ drive: `${LIST.indexOf(L) + 1} ${L.name}`, mode }), minutes = () => Math.round(G.used / 6) / 10;
  const left = () => { if (G.on) Stats.track('Drive quit', { ...about(), minutes: minutes() }); };
  addEventListener('pagehide', left);

  // ---------- messages and results ----------
  let toastT = 0;
  // Marks the details that decide things: speeds, times, days, distances and amounts. Text that already has tags stays as it is.
  const DAY = '(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day', NUM = '\\d+(?:[:.]\\d+)?', UNIT = 'km/h|minutes?|hours?|metres|tonnes|lanes|points?|months?|October';
  const FACT = new RegExp(`${DAY}(?: to ${DAY})?|€\\d[\\d,.]*\\d|€\\d|\\b${NUM}(?: (?:to|and) ${NUM})?(?:(?: free)? (?:${UNIT})\\b)?|\\b(?:half an|an|one|two|three) hours?(?: and a half)?\\b|\\bzero\\b|\\bwalking pace\\b`, 'gi');
  const facts = t => t.includes('<') ? t : t.replace(FACT, '<mark>$&</mark>');
  function toast(kind, title, txt, sec = 5) { const t = $('toast'); t.className = kind; t.innerHTML = `<b>${title}</b>${txt || ''}`; t.hidden = false; toastT = sec; }
  function flash() { const f = $('flash'); f.classList.remove('on'); f.offsetWidth; f.classList.add('on'); beep(900, .09, .05); }
  // Added to every mistake that comes from the indicator.
  const indicate = () => document.body.classList.contains('touch') ? 'Tap <kbd>◄</kbd> beside the speed to indicate left, <kbd>►</kbd> to indicate right.' : 'Press <kbd>Q</kbd> to indicate left, <kbd>E</kbd> to indicate right.';
  // st: ok, bad (a rule broken), note (no fine, worth knowing), miss (errand skipped)
  function result(st, c, [t, what, rule, fine = 0, pts = 0, ban = 0], how = '', pick) {
    if (G.res[c.key]) return;
    G.res[c.key] = { st, sign: c.sign, t, what, rule, fine, pts, ban, how, pick, s: G.s };
    if (st === 'bad') flash(); if (st === 'ok') cheer();
    if (learn() && st !== 'ok') card({ sign: c.sign, title: t, txt: `${what} ${rule || ''}`, how, pick, cls: st, cost: st === 'bad' ? `${euro(fine)}${pts ? `, ${pts} point${pts > 1 ? 's' : ''}` : ''}${ban ? `, ${ban}-month driving ban` : ''}` : '' });
    else if (learn() || st === 'miss') toast(st, t, what, 3.5);
  }

  // The answer to a question. A wrong one says what was picked, why it is wrong, and what was right.
  // A reason can bring its own title, state and fine: [reason, title, state, fine].
  function answer(c, q, i, opts, why, ok, bad) {
    if (i === q.right) return result('ok', c, ok);
    const [txt, title = bad[0], st = q.soft ? 'note' : 'bad', fine = bad[1], pts = bad[2]] = [].concat(why[i]);
    result(st, c, st === 'note' ? [title, txt] : [title, txt, '', fine, pts], '', { you: opts[i], right: opts[q.right] });
  }
  const picked = (p, why) => `<div class="pick"><p class="no"><b>You picked</b>${p.you}</p><p>${why}</p><p class="yes"><b>Right answer</b>${p.right}</p></div>`;

  // Learn mode stops the game for every new sign and instruction. Cards wait in a queue and open one by one.
  // Held keys stay held, so the car carries on at the same speed.
  let cardAt = 0;
  function card(c) { if (learn() && G.on) G.cards.push(c); }
  function signSeen(id) { if (!learn() || G.known[id]) return; G.known[id] = 1; const S = Signs.S[id]; card({ sign: id, title: S.en, de: S.de, txt: S.txt }); }
  function openCard() {
    const c = G.cards.shift(), k = $('card'), touch = document.body.classList.contains('touch'); G.busy = 1; cardAt = performance.now();
    k.innerHTML = `<div class="${c.cls || ''}" tabindex="-1" role="dialog" aria-modal="true" aria-label="${c.title}">${c.html || (c.sign ? Signs.svg(c.sign) : '')}<div><h2>${c.title}</h2>${c.de ? `<i lang="de">${c.de}</i>` : ''}${c.pick ? picked(c.pick, facts(c.txt)) : `<p>${facts(c.txt)}</p>`}${c.how ? `<p class="how">${c.how}</p>` : ''}${c.cost ? `<strong>${c.cost}</strong>` : ''}${c.cls === 'bad' ? `<small>Fines so far: ${euro(fines())}</small>` : ''}</div><button class="go" id="cok">OK${touch ? '' : ', drive on <kbd>Space</kbd>'}</button></div>`;
    k.hidden = false; k.firstChild.focus({ preventScroll: true }); $('cok').onclick = closeCard;
  }
  function closeCard() { if ($('card').hidden) return; $('card').hidden = true; G.busy = 0; if (G.cards.length) openCard(); }
  function ask(title, html, opts, sign) {
    return new Promise(done => {
      G.busy = 1; keys = {}; const a = $('ask');
      a.innerHTML = `<div tabindex="-1" role="dialog" aria-modal="true" aria-label="${title}"><div class="q">${sign ? Signs.svg(sign) : ''}<div><h2>${title}</h2><p>${facts(html)}</p></div></div><div class="opts">${opts.map((o, i) => `<button data-i="${i}">${o}</button>`).join('')}</div></div>`; a.hidden = false;
      a.firstChild.focus({ preventScroll: true });
      a.onclick = e => { const b = e.target.closest('button'); if (!b) return; a.hidden = true; G.busy = 0; done(+b.dataset.i); };
    });
  }
  const wait = ms => new Promise(r => setTimeout(r, Game.fast ? 0 : ms));
  async function black(txt, ms = 1500) { G.busy = 1; $('black').textContent = txt; $('black').classList.add('on'); await wait(ms); $('black').classList.remove('on'); G.busy = 0; }

  // ---------- phone ----------
  function phone(on) { $('phone').hidden = !on; if (on) { G.phone = 7; beep(210, .25, .06); } }
  const PH = { key: 'phone', sign: 'phone' };
  function readPhone() { if ($('phone').hidden) return; phone(0); G.phone = -1; result('bad', PH, ['Phone at the wheel', 'You read Mia’s message at the wheel. She sent a cat picture from the seat next to you.', 'Red lights are no excuse while the engine is on. Put the phone in a holder.', 100, 1], '', { you: 'Read it', right: 'Not now' }); }
  function noPhone() { if ($('phone').hidden) return; phone(0); G.phone = -1; result('ok', PH, ['The phone can wait', 'You left the message alone, even at the lights.']); }

  // ---------- what can happen on the road ----------
  // Each kind returns { step(dt), pose(dt), lims() } for one entry in levels.js.
  const actor = who => who[0] === 'car' ? W.car(who[1]) : who[0] === 'child' ? W.person('#e0a21f', '#31566e', '#6b3c1f', .68) : W.person(who[1], '#2d3540', '#c9c4b8');
  const crossPose = (o, c, d, dir) => {
    if (c.j == null) return W.put(o, c.at, d, dir > 0 ? -Math.PI / 2 : Math.PI / 2);
    const j = L.junctions[c.j];
    if (c.ring) { const f = Math.min(d, 90) * Math.PI / 180, R = W.RING + 1.85, r = Math.sin(f) * R + Math.max(0, d - 90) * .26 + Math.min(0, d + 180) * -.0; o.visible = d > -200 && d < 100; const p = W.frame(j, -Math.cos(f) * R, r); return W.lay(o, p, -(Math.PI / 2 - f)); }
    W.lay(o, W.frame(j, c.off, d), dir > 0 ? -Math.PI / 2 : Math.PI / 2);
  };
  const dropper = (...o) => () => o.forEach(x => stage.remove(x));
  const passedFull = (a, gap) => { if (Math.abs(G.v) < .12 && gap > -.8 && gap < 6) a.full = 1; };

  const KIND = {
    tip: c => ({ step() { if (learn() && G.s > c.s && !this.x) { this.x = 1; card({ sign: c.sign, title: c.title, txt: c.txt }); } } }),

    // Someone with the right of way. They wait until you give way, then cross.
    yield(c) {
      const o = keep(actor(c.who)), foot = c.who[0] !== 'car', dir = Math.sign(c.to - c.from), ball = c.who[0] === 'child' && keep(W.mesh(new T.IcosahedronGeometry(.17, 1), W.M('#e23b2e'), 0, .17, 0));
      const a = { d: c.from, w: 0, drop: dropper(o, ball), step(dt) {
        const gap = c.line - front(), slow = Math.abs(G.v) < 3.5; a.gap = gap;
        if (c.always) { if (gap < 17) a.go = 1; } else {
          if (!a.go && gap < 65 && Math.abs(a.d - c.hold) > .1) a.d += dir * Math.min(c.v * dt, Math.abs(c.hold - a.d));
          if (gap < 24 && gap > -2 && slow || gap < -22) a.go = 1;
        }
        if (a.go && !a.done && (a.judged !== 2 || gap < -14)) { a.d += dir * c.v * dt; if ((a.d - c.to) * dir > 0) a.done = 1; }
        passedFull(a, gap); a.free = (a.d - c.clear) * dir > 0;
        if (!a.judged && gap < -.9) { a.judged = a.free ? 1 : 2; if (!a.free) { beep(330, .5, .09); result('bad', c, c.bad); } else if (c.full && !a.full) result('bad', c, c.roll); else result('ok', c, c.ok); }
      }, pose(dt) {
        a.w += dt * 8; crossPose(o, c, a.d, dir); if (!c.ring) o.visible = foot || !a.done;
        if (foot) { o.position.y = Math.abs(a.d) > 3.9 ? .1 : 0; o.walk(a.w * (ball ? 1.6 : 1), a.go && !a.done ? .55 : 0); }
        if (ball) { W.put(ball, c.at - 1, a.go ? clamp(a.d - 2.4, -7, 5) : 5); ball.position.y = .17 + (a.go && !a.done ? Math.abs(Math.sin(a.w * .9)) * .35 : 0); }
      } }; return a;
    },

    // A side road that has to wait for you.
    mine(c) {
      const o = keep(actor(c.who)), dir = Math.sign(c.to - c.from); const a = { d: c.from, min: 99, drop: dropper(o), step(dt) {
        const gap = c.line - front(); if (gap < 60 && !a.go) a.d += dir * Math.min(8 * dt, Math.abs(c.hold - a.d)); if (gap < 20 && gap > 0) a.min = Math.min(a.min, G.v); if (gap < -12) a.go = 1; if (a.go && Math.abs(a.d - c.to) > .2) a.d += dir * 7 * dt;
        if (c.key !== 'side' && gap < -4 && !a.j) { a.j = 1; result('ok', c, a.min < 1 && c.slow ? [c.ok[0], c.slow] : c.ok); }
      }, pose() { crossPose(o, c, a.d, dir); o.visible = Math.abs(a.d - c.to) > .3 || c.key === 'side'; } }; return a;
    },

    light(c) {
      const set = (st, ar) => town.lights[c.key](st, ar), j = L.junctions[c.j], cars = c.mode === 'cop' ? [] : ['#6d7276', '#97672d'].map((x, i) => ({ o: keep(W.car(x)), dir: i ? 1 : -1, x: (i ? -1 : 1) * 75 })), cop = c.mode === 'cop' && keep(W.officer());
      const a = { st: 'g', t: 0, drop: dropper(...cars.map(x => x.o), cop), step(dt) {
        const gap = c.line - front(); a.t += dt; a.gap = gap; passedFull(a, gap); const go = (st, ar) => { a.st = st; a.t = 0; set(st, ar); };
        if (c.mode === 'flash') { a.st = 'off'; set(a.t % 1 < .5 ? 'y' : 'off'); return; }
        if (c.mode === 'cop') { if (gap < 40 && !a.near) { a.near = 1; a.t = 0; } a.open = a.near && a.t > 9; if (gap < -.9 && !a.x) { a.x = 1; result(a.open ? 'ok' : 'bad', c, a.open ? c.ok : c.bad); } return; }
        if (c.mode === 'normal') { if (a.st === 'g' && !a.used && gap < 62) { a.used = 1; go('y'); } else if (a.st === 'y' && a.t > 3) go('r'); else if (a.st === 'r' && a.t > c.red) go('ry'); else if (a.st === 'ry' && a.t > 1) go('g'); }
        else if (!a.used) { a.used = 1; go('r'); }
        if (c.mode === 'lit' && !a.lit && gap < 30) { a.near = (a.near || 0) + dt; if (a.near > 3.5) { a.lit = 1; set('r', 1); } }
        if (c.phone && a.st === 'r' && a.t > 1.2 && !G.phone) phone(1);
        if (gap < -.9 && !a.x) { a.x = 1; const red = a.st === 'r' || a.st === 'ry';
          if (c.mode === 'plate') result(a.full ? 'ok' : 'bad', c, a.full ? c.ok : c.bad);
          else if (c.mode === 'lit') result(a.lit ? 'ok' : 'bad', c, a.lit ? c.ok : c.bad);
          else if (red && (a.st === 'ry' || a.t > 1)) result('bad', c, c.long || ['You ran a red light', 'It had been red for more than a second.', 'Red means you wait, even if nobody is coming.', 200, 2, 1]);
          else if (red) result('bad', c, ['You ran a red light', 'It had just turned red.', 'If you can still stop at yellow, stop.', 90, 1]);
          else result('ok', c, a.st === 'y' ? ['Traffic light', 'You crossed on yellow, just in time.'] : c.ok || ['Traffic light', 'You waited for green.']); }
        cars.forEach(q => { const run = a.st === 'r' && a.t > 1.3 && a.t < 8 && gap < 60 && gap > 0; if (run && !q.on) q.on = 1; if (q.on) { q.x += q.dir * 11 * dt; if (q.x * q.dir > 80) { q.on = 0; q.x = -q.dir * 75; } } });
      }, pose(dt) { cars.forEach(q => { W.lay(q.o, W.frame(j, -q.dir * 1.8, q.x), q.dir > 0 ? -Math.PI / 2 : Math.PI / 2); q.o.visible = !!q.on; }); if (cop) W.lay(cop, W.frame(j, 0, 0), a.open ? Math.PI / 2 : Math.PI); } }; set('g'); return a;
    },

    // You choose the way with the indicator. The route goes on along c.go.
    choice: c => ({ step() {
      const gap = c.line - front(); this.gap = gap; G.nav = gap < 75 && gap > -2 ? c : G.nav === c ? null : G.nav;
      if (gap < -.9 && !this.x) { this.x = 1; const k = G.ind < 0 ? 'left' : G.ind > 0 ? 'right' : 'ahead', o = c.opts[k], say = { left: 'Turn left', ahead: 'Straight on, no indicator', right: 'Turn right' }, pick = { you: say[k], right: say[c.go] };
        if (k === c.go) result('ok', c, c.ok);
        else { if (o?.bad) result('bad', c, o.bad, k === 'ahead' ? indicate() : '', pick); else if (o?.note) result('note', c, o.note, '', pick); else result('bad', c, ['No indicator', `You turned ${c.go} without indicating.`, 'Indicate in good time every time you turn.', 10], indicate(), pick);
          if (o) { G.v = Math.min(G.v, 5); black({ left: 'You turn left…', right: 'You turn right…', ahead: 'You drive straight on…' }[k] + ' and have to come back.', 1900); } } }
    } }),

    blink: c => ({ step() { const f = G.s; if (c.not && f > c.not[0] && f < c.not[1] && G.ind) this.early = 1; if (f > c.a && f < c.b && G.ind === c.dir) this.yes = 1; if (f > c.b && !this.x) { this.x = 1; const y = this.yes && !this.early; result(y ? 'ok' : 'bad', c, y ? c.ok : c.bad, y ? '' : indicate()); } } }),

    narrow(c) {
      const o = keep(W.car('#5c4b7a')), far = c.b + (c.first ? 7 : 62); const a = { x: far, min: 99, drop: dropper(o), step(dt) {
        const gap = c.a - front(); a.gap = gap; if (gap < 30 && gap > 0) a.min = Math.min(a.min, G.v);
        if (c.first) { if (G.s > c.b + 5) a.go = 1; } else if (gap < 62) a.go = 1;
        if (a.go && !a.stop) a.x -= 8 * dt; a.free = a.x < c.a - 3;
        if (gap < -.9 && !a.j) { a.j = 1; if (c.first) result('ok', c, a.min < 1 ? [c.ok[0], c.slow] : c.ok); else if (a.free) result('ok', c, c.ok); else { a.stop = 1; G.v = 0; result('bad', c, c.bad); beep(330, .5, .09); black('You both stop. The other car reverses.', 1700); a.x = -999; } }
      }, lims() { const q = Math.max(c.a - 1 - front(), G.s - 2 - c.b, 0); return q < 16 ? [-.75 - q * .18, .75 + q * .18] : null; },
      pose() { const q = Math.max(c.a - 3 - a.x, a.x - c.b - 3, 0); W.put(o, a.x, -Math.min(1.85, q * .22), Math.PI); o.visible = a.x > c.a - 90; } }; return a;
    },

    tractor(c) {
      const o = keep(W.tractor()); const a = { s: c.s, d: 1.8, drop: dropper(o), step(dt) {
        if (G.s > a.s - 55) a.go = 1; if (a.go) { a.s += 8.3 * dt; if (a.s > c.off) a.d += 2.6 * dt; } if (a.d < 60) G.blocks.push([a.s + 1.9, a.d, 4.2, 8.3]);
        if (a.d < 5 && G.s > a.s + 1) result(G.s < c.b ? 'bad' : 'ok', c, G.s < c.b ? c.bad : c.ok); else if (a.d >= 5) result('ok', c, [c.ok[0], 'You stayed behind it through the whole overtaking ban.']);
      }, pose() { W.put(o, a.s, a.d, a.d > 2 ? -.3 : 0); o.visible = a.d < 60; } }; return a;
    },

    buslane(c) {
      const q = ['#3f6f8a', '#d8d5cb', '#8c2f2a'].map((x, i) => ({ o: keep(W.car(x)), s: c.a + 26 + i * 8 })), bus = keep(W.bus()); let bs = -999; const a = { out: 0, drop: dropper(...q.map(x => x.o), bus), step(dt) {
        if (G.s > c.a - 60) q.forEach(x => { x.s += (x.s < c.b + 4 ? 4.2 : 13) * dt; G.blocks.push([x.s, 1.85, 2.2, 4.2]); });
        if (G.s > c.a && G.s < c.b && G.d > 3.7) { a.out += dt; if (a.out > .8) result('bad', c, c.bad); } if (G.s > c.b + 2) result('ok', c, c.ok);
      }, lims: () => G.s > c.a + 3 && G.s < c.b - 3 ? [-2.4, 5.05] : null, pose() { q.forEach(x => { W.put(x.o, x.s, 1.85); x.o.visible = x.s < G.s + 200; }); W.put(bus, bs, 5.05); bus.visible = bs > 0; } }; return a;
    },

    bikes(c) {
      const q = [['#c1392b', 1.1], ['#2f5d62', 2.4]].map(([x, d]) => ({ o: keep(W.bike(x)), d })); const a = { s: c.a + 24, off: 0, drop: dropper(...q.map(x => x.o)), step(dt) {
        if (G.s > c.a - 25) a.s += 5 * dt; if (a.s > c.b - 24) a.off += 2 * dt; if (a.off < 5) q.forEach(x => G.blocks.push([a.s, x.d + a.off, 1.2, 5]));
      }, pose() { q.forEach((x, i) => { W.put(x.o, a.s + i * .4, x.d + a.off); x.o.visible = a.off < 9; }); } }; return a;
    },

    bus(c) {
      const o = keep(W.bus()); const a = { s: c.s, d: 2, peak: 0, drop: dropper(o), step(dt) {
        if (G.s > c.s - 48) a.go = 1; const left = c.stop - a.s; if (a.go && left > 0) a.s += Math.min(7, .6 + left * .5) * dt; a.d = 2 + clamp(1 - left / 14, 0, 1) * .75; a.stands = left < .4;
        G.blocks.push([a.s, a.d, 5.2, a.stands ? 0 : 6.5]);
        if (!a.stands && G.s > a.s + 2) result('bad', c, c.over); if (a.stands && Math.abs(G.s - a.s) < 7) a.peak = Math.max(a.peak, G.v * KMH);
        if (a.stands && G.s > a.s + 9) result(a.peak > 13 ? 'bad' : 'ok', c, a.peak > 13 ? c.bad : c.ok);
      }, pose() { W.put(o, a.s, a.d); o.blink.color.set(G.t % .9 < .45 ? '#ffb020' : '#7a4a00'); } }; return a;
    },

    slowleft(c) {
      const o = keep(W.car('#7a3f6b')); const a = { s: c.s, d: -1.85, t: 0, drop: dropper(o), step(dt) {
        if (G.s > a.s - 90) a.go = 1; if (!a.go || a.end) return; a.s += 24 * dt; if (a.s - G.s < 60) a.t += dt; if (a.t > 7) a.d = Math.min(1.85, a.d + 1.2 * dt); if (a.s > 1120) a.end = 1;
        G.blocks.push([a.s, a.d, 2.2, 24]);
        if (G.s > a.s + 3) { const w = a.d < 0 && G.d > a.d + 1; result(w ? 'bad' : 'ok', c, w ? c.bad : c.ok); } if (a.end) result('ok', c, c.ok);
      }, pose() { W.put(o, a.s, a.d); o.visible = !a.end || a.s < G.s + 400; } }; return a;
    },

    adv: c => ({ atEnd() { const p = G.free || 0; if (p <= 135) result('ok', c, c.ok); else result('note', c, [c.note[0], `You did ${Math.round(p)} where there was no limit. ${c.note[1]}`]); } }),

    jam(c) {
      const col = ['#d8d5cb', '#a43a30', '#3f6f8a', '#5a6157', '#c79a2b', '#8c2f2a', '#31566e', '#e9e4d4'], q = []; for (let i = 0; i < 18; i++) q.push({ o: keep(i % 7 === 3 && i % 2 ? W.truck('#4d6b7a') : W.car(col[i % 8])), s: c.s + (i >> 1) * 12 + (i % 2) * 2, d: i % 2 ? 1.85 : -1.85, v: 0 });
      const am = keep(W.ambulance()), mine = q.slice(0, 2); const a = { am: -999, t: 0, drop: dropper(am, ...q.map(x => x.o)), step(dt) {
        const near = c.s - G.s; if (near < 260 && !a.free) q.forEach(x => { const w = Math.sign(x.d) * 2.95; x.d += clamp(w - x.d, -.8 * dt, .8 * dt); });
        if (a.free) q.forEach(x => { x.v = Math.min(26, x.v + 3 * dt); x.s += x.v * dt; });
        q.forEach(x => { if (x.s < G.s + 300) G.blocks.push([x.s, x.d, x.o.wheels.length > 4 ? 5.5 : 2.2, x.v, 1.9]); });
        G.crawl = near < 90 && !a.free;
        if (!a.free && near < 26 && G.v < 1.5) a.t += dt;
        if (a.t > 7 && a.am < 0 && !a.free) { a.am = G.s - 75; }
        if (a.am > 0) { const ok = Math.abs(G.d) > 2.45, gap = G.s - a.am; if (gap < 9 && gap > 0 && !a.j) { a.j = 1; result(ok ? 'ok' : 'bad', c, ok ? c.ok : c.bad); a.hold = ok ? 0 : 3; } if (a.hold > 0) { a.hold -= dt; if (a.hold <= 0) G.d = G.d < 0 ? -2.95 : 2.95; } else a.am += 13 * dt; if (a.am > c.s + 90) a.free = 1; if (a.am > c.s + 500) a.am = -999; }
      }, lims: () => G.s > c.s - 260 && G.s < c.s + 60 ? [-3.1, 3.1] : null, pose() { q.forEach(x => { W.put(x.o, x.s, x.d); x.o.visible = Math.abs(x.s - G.s) < 500; }); W.put(am, a.am, 0); am.visible = a.am > 0; am.blue.color.set(G.t % .4 < .2 ? '#fff' : '#1d5cff'); } }; return a;
    },

    zip(c) {
      const col = ['#3f6f8a', '#d8d5cb', '#8c2f2a', '#3d4a41', '#c79a2b'], q = []; for (let i = 0; i < 16; i++) q.push({ o: keep(W.car(col[i % 5])), s: c.at - 205 + i * 13 }); const end = c.to + 190; const a = { drop: dropper(...q.map(x => x.o)), step(dt) {
        if (G.s > c.at - 330) for (const x of q) { const letIn = G.s > c.at - 45 && G.s < c.at + 4 && G.d > -1.2 && x.s < G.s + 3 && x.s > G.s - 40; let v = x.s > end ? 24 : 6.5; const f = q.find(y => y !== x && y.s > x.s && y.s - x.s < 8.5); if (letIn || f) v = f && !letIn ? Math.min(v, 5) : 1; if (G.d < -.4 && G.s > x.s && G.s - x.s < 8) v = Math.min(v, G.v * .9); x.s += v * dt; }
        q.forEach(x => { if (x.s < end + 150) G.blocks.push([x.s, a.lane(x.s), 2.2, 6.5]); }); if (G.s < c.at + 4 && G.d > -.9) G.blocks.push([c.at + 3, 1.9, .5, 0, 2.7]);
        if (!a.j && G.d < -.7 && G.s > c.at - 240) { a.j = 1; const early = G.s < c.at - 75; result(early ? 'note' : 'ok', c, early ? c.note : c.ok); } if (G.s > c.at + 8 && !a.j) { a.j = 1; result('ok', c, c.ok); }
      }, lane: s => s < c.to ? -1.85 : L.sits.find(x => x.t === 'yellow').path(s), lims: () => G.s > c.at && G.s < c.to ? [-3, -1.2] : null, pose() { q.forEach(x => { W.put(x.o, x.s, a.lane(x.s)); x.o.visible = x.s < end + 150; }); } }; return a;
    },

    yellow: c => ({ out: 0, step(dt) { if (G.s > c.a + 8 && G.s < c.b && Math.abs(G.d - c.path(G.s)) > 1.25) { this.out += dt; if (this.out > .7) result('bad', c, c.bad); } if (G.s > c.b) result('ok', c, c.ok); } }),

    ask: c => ({ async step() { if (G.s < c.s || this.x) return; this.x = 1; const i = await ask(c.title, c.txt, c.opts, c.sign); answer(c, c, i, c.opts, c.why, c.ok, c.bad); } }),

    // An errand at the kerb. Which zone you stop in decides what happens.
    park(c) {
      const a = { zone: () => c.zones.filter(z => G.s >= z.a).pop() || c.zones[0], step() {
        if (c.set && !a.set && G.s > c.a - 62) { a.set = 1; G.day = c.set[0]; setClock(c.set[1]); keys = {}; G.v = Math.min(G.v, 12); black(c.set[0] + ', ' + hm(c.set[1]), 1300); }
        if (!a.told && G.s > c.a - 60) { a.told = 1; card({ title: c.task[0], txt: `${c.task[1]} Steer to the kerb on the right, stop, and ${document.body.classList.contains('touch') ? 'tap the yellow button' : 'press Enter'}. Read the signs first. ${G.intro || ''}` }); G.intro = ''; }
        G.park = !a.x && G.s > c.a - 62 && G.s < c.b + 6 ? a : G.park === a ? null : G.park;
        if (!a.x && G.s > c.b + 6) { a.x = 1; result('miss', c, c.miss); }
      }, lims: () => G.s > c.a + 3 && G.s < c.b - 2 && !L.parked.some(p => Math.abs(p - G.s) < 4.7) ? [-2.4, 5.05] : null,
      act: () => a.x || Math.abs(G.v) > .3 || G.d < 4.2 || G.s < c.a || G.s > c.b || G.busy ? null : [a.zone().label || c.label, async () => {
        a.x = 1; G.park = null; const z = a.zone(), t = Math.floor(clock()), q = z.ask; let i = -1; if (q) i = await ask(q.title, q.txt(t), q.opts(t), z.sign);
        await black(c.black); setClock(clock() + c.mins);
        const cc = { key: c.key, sign: z.sign }; if (q) answer(cc, q, i, q.opts(t), q.why(t), q.ok(t), q.bad(t)); else result(z.ok ? 'ok' : 'bad', cc, z.ok || z.bad);
        if (!learn()) toast('', 'Done', 'Drive on when you are ready.', 3);
      }] }; return a;
    }
  };

  // Which cards are due: signs coming up, things without a post of their own, and junctions where you choose.
  function teach() {
    const g = G, reach = Math.max(34, g.v * 2.4);
    for (const x of town.signs) if (x.s > g.s - 1 && x.s - g.s < reach) signSeen(x.id);
    for (const [id, s] of L.cards || []) if (g.s > s && g.s < s + 60) signSeen(id);
    const n = g.nav; if (n && !g.known['nav' + n.key]) {
      g.known['nav' + n.key] = 1; const way = { left: 'Left', ahead: 'Ahead', right: 'Right' };
      card({ title: 'Which way?', html: `<div class="ways">${['left', 'ahead', 'right'].filter(k => n.opts[k]).map(k => { const id = n.opts[k].sign; if (id) g.known[id] = 1; return `<figure>${id ? Signs.svg(id) : '<u>No sign</u>'}<figcaption>${way[k]}</figcaption>${id ? `<b>${Signs.S[id].en}</b><p>${facts(Signs.S[id].txt)}</p>` : ''}</figure>`; }).join('')}</div>`,
        txt: `The sat-nav says ${{ left: 'turn left', ahead: 'straight on', right: 'turn right' }[n.nav]}. Is that allowed? ${document.body.classList.contains('touch') ? 'Choose with the arrows beside the speed' : 'Choose with the indicator: Q for left, E for right'}, or neither to go straight on.` });
    }
  }

  // ---------- simulation ----------
  function step(dt) {
    const g = G; g.t += dt;
    for (let i = 0; i < acts.length; i++) { if (!i) g.blocks = []; acts[i].step?.(dt); if (g.busy) return; }
    if (learn()) teach();
    const gas = keys.up, brk = keys.down;
    if (gas) g.v += (g.v < 0 ? 7 : 5.2 * (1 - Math.max(0, g.v) / 56)) * dt;
    else if (!brk) g.v -= Math.sign(g.v) * Math.min(Math.abs(g.v), (g.v > 2.2 ? .9 : .25) * dt);
    if (brk) { if (g.v > 0) { g.v = Math.max(0, g.v - 8.5 * dt); g.revHold = 0; } else { g.revHold += dt; if (g.revHold > .45) g.v = Math.max(-2, g.v - 2 * dt); } }
    // tight corners: nobody takes them faster than this
    for (const j of L.junctions) if (j.turn || j.ring) { const b = j.s - g.s, end = j.ring ? W.ringEnd : 14; if (b < 30 && g.s < j.s + end) { const cap = Math.sqrt(64 + 14 * Math.max(0, b)); if (g.v > cap) g.v = Math.max(cap, g.v - 16 * dt); } }
    // steering: the road bends by itself, you choose your place on it
    g.steer += ((keys.right ? 1 : 0) - (keys.left ? 1 : 0) - g.steer) * Math.min(1, dt * 7);
    let lo = L.areas.length > 1 && W.area(g.s) === 'motorway' ? -3 : -2.4, hi = -lo; for (const a of acts) { const q = a.lims?.(); if (q) { lo = q[0]; hi = q[1]; } }
    const before = g.d, dv = g.steer * (g.crawl ? 1.1 : Math.min(Math.abs(g.v) * .42, 3.6)), back = Math.max(1.4, Math.abs(g.v) * .5) * dt * (Math.abs(g.v) > .05 ? 1 : 0);
    g.d += dv * dt; if (g.d > hi) g.d = Math.max(hi, Math.min(g.d, before - back)); if (g.d < lo) g.d = Math.min(lo, Math.max(g.d, before + back));
    // other vehicles: no driving into them, from behind or from the side
    const s0 = g.s; g.s = Math.max(5, g.s + g.v * dt);
    for (const [s, d, half, v, w = 1.85] of g.blocks) { const gap = s - g.s, need = half + 2.4; if (Math.abs(gap) < need && Math.abs(d - g.d) < w) { if (Math.abs(d - before) >= w) g.d = before; else if (gap > 0 && s0 <= s) { g.s = Math.max(s - need, Math.min(s0, g.s)); g.v = Math.min(g.v, v); } } }
    const drift = (g.d - before) / dt, wantYaw = Math.atan2(drift, Math.max(3, Math.abs(g.v))) * (g.v < 0 ? -1 : 1); g.yaw += (wantYaw - g.yaw) * Math.min(1, dt * 8);
    // the indicator goes out after a corner, or after a while
    if (g.ind) { g.indT += dt; const past = L.junctions.some(j => { const e = j.ring ? j.s + W.ringEnd : j.turn ? j.s + 14 : j.s + 6; return s0 < e + 2 && g.s >= e + 2; }); if (past || g.indT > 25) g.ind = 0; }

    // speed limits
    const kmh = Math.abs(g.v) * KMH, lim = limitAt(g.s), prev = limitAt(g.s - 10), S = SPEED[lim.key]; g.seen[lim.key] = 1;
    if (lim.max > 900) g.free = Math.max(g.free || 0, kmh);
    else if (lim === prev) {
      const net = Math.floor(kmh - (lim.max > 97 ? Math.max(3, kmh * .03) : 3) - lim.max + 1e-6);
      if (net >= 1) { if (!g.peak[lim.key] || net > g.peak[lim.key].net) g.peak[lim.key] = { net, kmh: Math.round(kmh), s: g.s, max: lim.max, town: lim.town }; g.over += dt; if (!g.warned[lim.key] && g.over > .5) { g.warned[lim.key] = 1; flash(); card({ sign: S.sign, title: `Too fast: ${Math.round(kmh)} km/h`, txt: S.rule, cls: 'bad' }); } } else g.over = 0;
    }

    // oncoming traffic
    const zones = L.opposite ? [...L.oncoming, L.opposite] : L.oncoming, inZ = s => zones.some(([a, b]) => s > a && s < b);
    for (const c of traffic) {
      c.s -= (L.opposite && c.s > L.opposite[0] ? 34 : 22) * dt; if (c.s < g.s - 40 || !inZ(c.s)) { const n = g.s + 230 + c.i * 110 + (c.i * 37 % 50); c.s = inZ(n) ? n : -999; }
      c.d = L.opposite && c.s > L.opposite[0] ? (c.i % 2 ? -11.6 : -15.4) : -1.85;
      if (Math.abs(c.s - g.s) < 4.3 && Math.abs(g.d - c.d) < 1.75) { result('bad', { key: 'crash', sign: 'noover' }, ['Head-on with oncoming traffic', 'You were on the left side with a car coming towards you.', 'Keep right when anything comes the other way. In real life this one is not about the fine.', 80, 1]); g.v = 0; g.d = 1.85; g.s -= 6; c.s = -999; beep(120, .4, .12); }
    }
    if (g.phone > 0) { g.phone -= dt; if (g.phone <= 0) noPhone(); }
    if (g.s > L.len) finish();
  }

  // ---------- drawing ----------
  let walkT = 0;
  function weather() {
    const k = L.fog && G.s > L.fog[0] && G.s < L.fog[1] ? 'fog' : L.rain && G.s > L.rain[0] && G.s < L.rain[1] ? 'rain' : 'sun', w = WX[k], f = scene.fog;
    if (wx !== k) { if (!wx) { f.near = w.near; f.far = w.far; } wx = k; }
    f.near += (w.near - f.near) * .04; f.far += (w.far - f.far) * .04; f.color.lerp(new T.Color(w.fog), .06); scene.background = k === 'fog' ? f.far < 130 ? f.color : scene.background : w.sky; hemi.intensity = w.hemi; sun.intensity = w.sun; rain.visible = k === 'rain';
    if (rain.visible) { rain.position.set(me.position.x, -(walkT * 3 % 8), me.position.z); }
  }
  function pose(dt) {
    const g = G; walkT += dt * 8; weather();
    W.put(me, g.s, g.d, -g.yaw); me.wheels.forEach(w => { w.rotation.x -= g.v * dt / .34; });
    me.brake.emissive.set(keys.down && g.v > 0 || g.on && g.v === 0 ? '#ff2a1a' : '#300');
    traffic.forEach(c => { c.o.visible = c.s > 0; W.put(c.o, c.s, c.d || -1.85, Math.PI); });
    acts.forEach(a => a.pose?.(dt));
    town.people.forEach(q => { if (q.v) { q.s += q.dir * q.v * dt; if (Math.abs(q.s - q.o) > 11) q.dir *= -1; W.put(q.p, q.s, q.d, q.dir > 0 ? 0 : Math.PI); q.p.walk(walkT * .8, .4); } });
    // the camera swings round behind the car
    const h = W.at(g.s + 3).h, turn = Math.atan2(Math.sin(h - camH), Math.cos(h - camH)); camH = camPos ? camH + turn * (1 - Math.exp(-dt * (camMode ? 14 : 5))) : h;
    const a = W.at(g.s, g.d * (camMode ? 1 : .8) + (camMode ? -.32 : 0)), back = camMode ? .1 : -7.8, fx = Math.sin(camH), fz = -Math.cos(camH);
    if (!camPos) camPos = new T.Vector3(); camPos.set(a.x + fx * back, camMode ? 1.36 : 3.1, a.z + fz * back); cam.position.copy(camPos); cam.lookAt(a.x + fx * 14, 1.2, a.z + fz * 14);
    me.children.forEach((c, i) => c.visible = !camMode || i === 0);
    const m = me.position; sun.position.set(m.x - 42, 78, m.z + 34); sun.target.position.set(m.x, 0, m.z);
  }

  let shown = '', shownTask = '', shownFines = -1;
  const signCard = id => { const S = Signs.S[id]; return Signs.svg(id) + (learn() ? `<div><b>${S.en}</b><i lang="de">${S.de}</i></div>` : ''); };
  function hud() {
    const g = G, l = limitAt(g.s), P = g.park; $('speed').textContent = Math.round(Math.abs(g.v) * KMH); $('gear').textContent = g.v < -.05 ? 'R' : 'D'; $('clock').textContent = hm(clock()); $('day').textContent = g.day;
    const li = $('lim'); li.hidden = !learn(); if (li.dataset.m != l.max) { li.dataset.m = l.max; li.innerHTML = l.max === 7 ? Signs.svg('play') : l.max > 900 ? Signs.svg('eall') : Signs.svg('l70').replace('>70<', `>${l.max}<`).replace('font-size="50"', `font-size="${l.max > 99 ? 38 : 50}"`).replace('Speed limit 70', `Limit ${l.max}`); }
    const on = g.ind && g.t % .7 < .4; $('il').classList.toggle('on', on && g.ind < 0); $('ir').classList.toggle('on', on && g.ind > 0);
    const near = P ? P.c.a - g.s : 0, tk = P ? [P.c.task[0], P.c.task[1] + (near > 0 ? ` ${Math.ceil(near)} m to go.` : '')] : (([, a, b]) => [a, b])(L.tasks.find(t => g.s < t[0]));
    const nav = g.nav, th = `<b>${tk[0]}</b><span>${tk[1]}</span>${nav ? `<em>Sat-nav: ${{ left: '← turn left', right: 'turn right →', ahead: '↑ straight on' }[nav.nav]}</em><span>Choose your way with the indicator: Q left, E right, neither for straight on.</span>` : ''}`;
    if (shownTask !== th) { shownTask = th; $('task').innerHTML = th; }
    const sum = fines(); if (sum !== shownFines) {
      const f = $('fines'), up = shownFines < 0 ? 0 : sum - shownFines; f.innerHTML = `<span>Fines</span><b>${euro(sum)}</b>${up > 0 ? `<i>+${euro(up)}</i>` : ''}`; f.classList.toggle('some', sum > 0);
      f.classList.remove('up'); if (up > 0) { f.offsetWidth; f.classList.add('up'); cash(); }
      shownFines = sum;
    }
    // the sign that matters now: the arms of a junction, the kerb zone you are in, or the next sign ahead
    let id = '', html = '';
    if (nav) { id = 'nav' + nav.key; html = `<div class="arms">${['left', 'ahead', 'right'].filter(k => nav.opts[k]).map(k => `<figure>${nav.opts[k].sign ? Signs.svg(nav.opts[k].sign) : '<u>no sign</u>'}<figcaption>${k === 'ahead' ? 'Ahead' : k[0].toUpperCase() + k.slice(1)}</figcaption></figure>`).join('')}</div>${learn() && nav.opts[nav.go] ? `<div>${['left', 'ahead', 'right'].map(k => nav.opts[k]?.sign).filter(Boolean).map(k => `<b>${Signs.S[k].en}</b>`).join('')}</div>` : ''}`; }
    else {
      if (P && near < 0 && (g.d > 2.5 || Math.abs(g.v) < 1)) { const z = P.zone(); id = z.hidden ? 'none' : z.sign; html = z.hidden ? '<div>No sign on this street.</div>' : z.name ? signCard(id) + `<div><b>${z.name}</b></div>` : signCard(id); if (z.name) id += z.name; }
      if (!id) { id = town.signs.find(x => x.s > g.s - 1 && x.s - g.s < Math.max(38, g.v * 2.6))?.id || ''; if (id) html = signCard(id); }
    }
    if (id !== shown) { shown = id; $('close').hidden = !id; $('close').innerHTML = html; }
    const a = P?.act(), b = $('act'); b.hidden = !a; if (a) { b.textContent = a[0] + (document.body.classList.contains('touch') ? '' : ' (Enter)'); b.onclick = a[1]; }
  }

  // ---------- report ----------
  const store = { get() { try { return JSON.parse(localStorage.getItem('strafzettel') || '{}'); } catch { return {}; } }, set(v) { try { localStorage.setItem('strafzettel', JSON.stringify(v)); } catch { } } };
  const euro = n => '€' + n.toLocaleString('en-GB', { minimumFractionDigits: n % 1 ? 2 : 0 });
  function speedFine(k, p) { let [, fine, pts, ban] = (p.town ? TOWN : COUNTRY).find(r => p.net <= r[0]); if (SPEED[k].fog) { fine = Math.max(80, fine); pts = Math.max(1, pts); } return [fine, pts, ban]; }
  // What the drive has cost so far, counted the same way as in the report.
  function fines() { let n = 0; for (const k in G.res) if (G.res[k].st === 'bad') n += G.res[k].fine; for (const k in G.peak) if (SPEED[k]) n += speedFine(k, G.peak[k])[0]; return n; }
  function finish() {
    if (!G.on) return; phone(0); acts.forEach(a => a.atEnd?.()); G.on = 0; G.cards = []; $('toast').hidden = true;
    for (const k in G.seen) { const S = SPEED[k], p = G.peak[k]; if (!S) continue;
      if (!p) { G.res['v' + k] = { st: 'ok', sign: S.sign, t: S.t, what: S.ok, s: 0 }; continue; }
      const [fine, pts, ban] = speedFine(k, p);
      G.res['v' + k] = { st: 'bad', sign: S.sign, t: S.t, what: `You were doing ${p.kmh} where ${p.max === 7 ? 'walking pace, about 7,' : p.max} was allowed. After tolerance that is ${p.net} km/h too fast.`, rule: S.rule, fine, pts, ban, s: p.s }; }
    const all = Object.values(G.res), of = st => all.filter(r => r.st === st).sort((a, b) => a.s - b.s), B = of('bad'), ok = of('ok'), nt = [...of('miss'), ...of('note')];
    const sum = k => B.reduce((a, r) => a + r[k], 0), eur = sum('fine'), pts = sum('pts'), ban = Math.max(0, ...B.map(r => r.ban)), big = B.filter(r => r.fine >= 60).length;
    Stats.track('Drive finished', { ...about(), minutes: minutes(), fine: eur }); B.forEach(r => Stats.track('Rule broken', { rule: r.t }));
    const sv = store.get(), old = sv[L.id]; if (!old || eur < old.eur) sv[L.id] = { eur, bad: B.length }; store.set(sv);
    const title = !B.length ? 'Gute Fahrt, really' : ban ? 'You are walking home' : pts ? 'Points in Flensburg' : 'A few small tickets';
    const text = !B.length ? 'No rule broken from start to finish.' : ban ? 'At least one of these takes your licence away for a while.' : pts ? 'You arrived, but some of these go on your record.' : 'Cheap mistakes, and easy to fix on the next run.';
    // route map
    const P = []; for (let s = 0; s <= L.len; s += 8) { const a = W.at(s); P.push([a.x, a.z]); }
    const [p0, p1] = [P[0], P[P.length - 1]], an = -Math.atan2(p1[1] - p0[1], p1[0] - p0[0]), rot = ([x, z]) => [x * Math.cos(an) - z * Math.sin(an), x * Math.sin(an) + z * Math.cos(an)], Q = P.map(rot);
    const xs = Q.map(p => p[0]), ys = Q.map(p => p[1]), x0 = Math.min(...xs), y0 = Math.min(...ys), k = Math.min(940 / (Math.max(...xs) - x0), 330 / Math.max(1, Math.max(...ys) - y0)), H = Math.max(90, (Math.max(...ys) - y0) * k) + 80;
    const sc = p => [(1000 - (Math.max(...xs) - x0) * k) / 2 + (p[0] - x0) * k, 45 + (p[1] - y0) * k], line = Q.map((p, i) => (i ? 'L' : 'M') + sc(p).map(v => v.toFixed(1)).join(' ')).join(''), used = [];
    const spot = s => { const a = W.at(s); return sc(rot([a.x, a.z])); };
    const marks = B.map((r, i) => { let [x, y] = spot(r.s); while (used.some(u => Math.hypot(u[0] - x, u[1] - y) < 33)) y += 33; used.push([x, y]); return `<g transform="translate(${x.toFixed(1)} ${y.toFixed(1)})"><circle r="17" fill="#c1121c" stroke="#fffdf6" stroke-width="3"/><text y="7" text-anchor="middle" font-size="20" font-weight="700" fill="#fff" font-family="Barlow Semi Condensed,Arial">${i + 1}</text></g>`; }).join(''), hh = Math.max(H, ...used.map(u => u[1] + 25));
    const place = (s, n) => { const [x, y] = spot(s); return `<text x="${clamp(x, 40, 960).toFixed(0)}" y="${(y - 20).toFixed(0)}" text-anchor="middle" font-size="19" font-family="Barlow Semi Condensed,Arial" font-weight="600">${n}</text>`; };
    const map = `<svg id="map" viewBox="0 0 1000 ${hh.toFixed(0)}" role="img" aria-label="Your route with each mistake marked"><path d="${line}" fill="none" stroke="#55575a" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/><path d="${line}" fill="none" stroke="#fff" stroke-width="2" stroke-dasharray="9 9"/>${place(L.start, 'Start')}${place(L.len, 'Ziel')}${marks}</svg>`;
    const ev = (r, i) => `<div class="ev">${Signs.svg(r.sign)}<h3>${i === undefined ? '' : `<span class="n">${i + 1}</span>`}${r.t}</h3>${r.st === 'bad' ? `<strong>${euro(r.fine)}<small>${[r.pts && `${r.pts} point${r.pts > 1 ? 's' : ''}`, r.ban && `${r.ban}-month ban`].filter(Boolean).join(', ') || 'no points'}</small></strong>` : ''}${r.pick ? picked(r.pick, facts(`${r.what} ${r.rule || ''}`)) : `<p>${facts(`${r.what} ${r.rule || ''}`)}</p>`}${r.how ? `<p class="how">${r.how}</p>` : ''}</div>`;
    const nx = LIST[LIST.indexOf(L) + 1];
    $('report').innerHTML = `<div class="head"><div class="in"><h1>${title}</h1><p>Drive ${LIST.indexOf(L) + 1}, “${L.name}”: ${text}</p><div class="nums"><div><b>${euro(eur)}</b><span>in fines</span></div><div><b>${B.length}</b><span>${B.length === 1 ? 'rule' : 'rules'} broken</span></div><div><b>${pts}</b><span>${pts === 1 ? 'point' : 'points'} in Flensburg</span></div><div><b>${ban ? ban + (ban > 1 ? ' months' : ' month') : 'None'}</b><span>driving ban</span></div></div></div></div>
      <div class="in">${map}${B.length ? `<h2>What it cost you</h2>${B.map(ev).join('')}` : ''}${nt.length ? `<h2>Worth knowing, no fine</h2>${nt.map(r => ev(r)).join('')}` : ''}${ok.length ? `<h2>What you got right</h2><div class="good">${ok.map(r => ev(r)).join('')}</div>` : ''}</div>
      <div class="foot"><div class="in"><div>${nx ? `<button id="next">Next drive: ${nx.name}</button>` : ''}<button id="again">Drive this again</button><button id="menu2">All drives</button><button id="book2">Open the booklet</button></div>
      <p>This assumes you were caught every single time.${big ? ` Each fine of €60 or more also brings €28.50 in fees, so add ${euro(big * 28.5)}.` : ''}${pts ? ' In your probation period, an offence with a point usually also means a seminar and two more years of probation.' : ''}</p>
      <p>The fines are as of December 2026. The signs are drawn in a simple style. This game is for practice and does not replace legal advice.</p></div></div>`;
    $('hud').hidden = true; $('report').hidden = false; $('report').scrollTop = 0; hum(0); Game.last = { eur, pts, ban, res: G.res };
    if (nx) $('next').onclick = () => begin(LIST.indexOf(nx)); $('again').onclick = () => begin(LIST.indexOf(L)); $('menu2').onclick = menu; $('book2').onclick = () => { mode = 'learn'; booklet(); };
  }

  // ---------- sound ----------
  let ac, osc, og;
  function audio() { if (ac) return; try { ac = new (window.AudioContext || webkitAudioContext)(); osc = ac.createOscillator(); osc.type = 'sawtooth'; const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; og = ac.createGain(); og.gain.value = 0; osc.connect(f).connect(og).connect(ac.destination); osc.start(); } catch { ac = null; } }
  function hum(on) { if (ac && og) { const v = Math.abs(G.v); osc.frequency.setTargetAtTime(38 + v % 9 * 5 + v * 1.6, ac.currentTime, .08); og.gain.setTargetAtTime(on && sound ? .05 + (keys.up ? .03 : 0) : 0, ac.currentTime, .1); } }
  function tone(f, at, len, vol) { const o = ac.createOscillator(), g = ac.createGain(), t = ac.currentTime + at; o.type = 'triangle'; o.frequency.value = f; g.gain.setValueAtTime(0, ac.currentTime); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(.0008, t + len); o.connect(g).connect(ac.destination); o.start(t); o.stop(t + len); }
  // A till: two short clicks of the drawer, then the bell. It waits for the mistake sound to end.
  let rang = -9;
  function cash() { if (!ac || !sound || ac.currentTime - rang < 1.2) return; rang = ac.currentTime; for (const [f, at, len, vol] of [[240, .4, .05, .16], [330, .47, .05, .16], [1976, .55, .5, .1], [2637, .62, .8, .1]]) tone(f, at, len, vol); }
  let cheered = -9;
  function cheer() { if (!ac || !sound || ac.currentTime - cheered < .6) return; cheered = ac.currentTime; [523, 659, 784, 1047].forEach((f, i) => tone(f, i * .09, i === 3 ? .5 : .2, .11)); }
  function beep(f, len, vol) { if (!ac || !sound) return; const o = ac.createOscillator(), g = ac.createGain(); o.type = 'square'; o.frequency.value = f; g.gain.setValueAtTime(vol, ac.currentTime); g.gain.linearRampToValueAtTime(0, ac.currentTime + len); o.connect(g).connect(ac.destination); o.start(); o.stop(ac.currentTime + len); }

  // ---------- booklet and menu ----------
  const show = id => { for (const k of ['start', 'book', 'menu', 'report', 'hud']) $(k).hidden = k !== id; };
  const RULES = [
    ['What shape and colour tell you', [['right', 'Triangle', 'Warning: something risky is coming.'], ['closed', 'Red border', 'A ban.'], ['must', 'Blue circle', 'An order you have to follow.'], ['auto', 'Blue square', 'Something useful to know.'], ['prio', 'Yellow diamond', 'Others have to wait for you.'], ['town', 'Yellow town sign', 'A place name. The speed limit changes with it.']]],
    ['Which rule counts first?', [['cop', 'First, a police officer', 'Overrules all the rest.'], ['light', 'Second, traffic lights', 'They overrule signs, unless they are out or only blink yellow.'], ['give', 'Third, signs', 'They overrule the default rule.'], ['right', 'Last, the default rule', 'With nothing posted, cars from the right have priority.']]]];
  const WORDS = [['werktags', 'Monday to Saturday'], ['frei', 'exempt from the rule'], ['Anlieger frei', 'open to people who live or visit here'], ['Bewohner', 'people who live here, with a permit'], ['Parkschein', 'paid parking ticket'], ['Parkscheibe', 'blue parking disc, no charge'], ['Lieferverkehr', 'deliveries'], ['ausgenommen', 'except'], ['nur', 'only'], ['bei Nässe', 'on a wet road'], ['Anfang / Ende', 'start / end'], ['Std. / h', 'hours / o’clock']];
  function booklet() {
    Stats.track('Booklet opened');
    const page = (t, body, cls = '') => `<section class="${cls}" aria-label="${t}"><h2>${t}</h2>${body}</section>`, item = (id, t, de, x, dr) => `<li>${Signs.svg(id)}<div><b>${t}</b>${de ? `<i lang="de">${de}</i>` : ''}<p>${facts(x)}</p>${dr ? `<small>${dr}</small>` : ''}</div></li>`;
    const pages = [page('Your sign booklet', `<p class="lead">These are the signs and rules you need, with what they mean. Leaf through them first.</p><p class="lead"><strong>You don’t have to learn them by heart.</strong> You will meet every one of them on the road and learn it by driving. Each sign says in which drive you will come across it.</p><div class="fan">${['prio', 'stop', 'z30', 'no2', 'auto'].map(k => Signs.svg(k)).join('')}</div>`, 'cover'),
      ...RULES.map(([t, r]) => page(t, `<ul>${r.map(([id, a, b]) => item(id, a, '', b)).join('')}</ul>`)),
      ...BOOK.map(([t, ids]) => page(t, `<ul>${ids.map(id => { const S = Signs.S[id], w = where(id); return item(id, S.en, S.de, S.txt, `You’ll meet it in ${w.length > 1 ? 'drives' : 'drive'} ${w.join(' and ')}`); }).join('')}</ul>`)),
      page('Words you see on the extra plates', `<dl>${WORDS.map(([a, b]) => `<div><dt lang="de">${a}</dt><dd>${b}</dd></div>`).join('')}</dl><p class="lead"><strong>Parking disc:</strong> round your arrival up to the next half hour. If you come at 14:10, set 14:30. With a 2-hour limit you can then stay until 16:30.</p>`)];
    $('book').innerHTML = `<div class="pages" id="pages" tabindex="0">${pages.join('')}</div><nav><button id="bp" aria-label="Previous page">Back</button><span id="bn"></span><button id="bx">Next page</button><button id="bgo" class="go">Choose a drive</button></nav>`;
    show('book'); const pg = $('pages'), n = pages.length; let at = 0;
    const go = i => { at = clamp(i, 0, n - 1); pg.scrollTo({ left: at * pg.clientWidth, behavior: calm ? 'auto' : 'smooth' }); mark(); }, mark = () => { $('bn').textContent = `${at + 1} of ${n}`; $('bp').disabled = !at; $('bx').disabled = at === n - 1; };
    pg.onscroll = () => { const i = Math.round(pg.scrollLeft / pg.clientWidth); if (i !== at) { clearTimeout(pg.t); pg.t = setTimeout(() => { at = Math.round(pg.scrollLeft / pg.clientWidth); mark(); }, 120); } };
    pg.onkeydown = e => { if (e.key === 'ArrowRight') { go(at + 1); e.preventDefault(); } if (e.key === 'ArrowLeft') { go(at - 1); e.preventDefault(); } };
    $('bp').onclick = () => go(at - 1); $('bx').onclick = () => go(at + 1); $('bgo').onclick = menu; mark(); pg.focus({ preventScroll: true });
  }
  function menu() {
    const sv = store.get(), S = l => [...new Set([...l.signs.map(x => x[0]), ...l.sits.map(c => c.sign)].filter(Boolean))].length;
    $('menu').innerHTML = `<div class="in"><h1>Choose a drive</h1><p>${learn() ? 'Learn mode: signs are explained on the way.' : 'Test mode: no explanations until the report.'} Together the five drives cover the whole booklet.</p><ol>${LIST.map((l, i) => `<li><button data-i="${i}"><span class="no">${i + 1}</span><span><b>${l.name}</b><small>${l.about}</small></span><span class="best">${sv[l.id] ? `Best: ${euro(sv[l.id].eur)}` : `${S(l)} signs`}</span></button></li>`).join('')}</ol><p><button id="mb">${learn() ? 'Back to the booklet' : 'Back'}</button></p></div>`;
    show('menu'); $('menu').scrollTop = 0; $('menu').querySelector('ol').onclick = e => { const b = e.target.closest('button'); if (b) begin(+b.dataset.i); }; $('mb').onclick = () => learn() ? booklet() : show('start');
  }

  // ---------- input ----------
  const MAP = { ArrowUp: 'up', KeyW: 'up', ArrowDown: 'down', KeyS: 'down', Space: 'down', ArrowLeft: 'left', KeyA: 'left', ArrowRight: 'right', KeyD: 'right' };
  const pause = p => { paused = p; $('bpause').textContent = p ? 'Go on' : 'Pause'; if (p) toast('', 'Paused', 'Press P or the button to go on.', 1e9); else $('toast').hidden = true; };
  const blink = d => { if (!G.on) return; G.ind = G.ind === d ? 0 : d; G.indT = 0; beep(1200, .03, .03); };
  addEventListener('keydown', e => {
    if (!$('card').hidden) {
      if (['Space', 'Enter', 'Escape'].includes(e.code)) { e.preventDefault(); if (!e.repeat && performance.now() - cardAt > 250) closeCard(); }
      else if (MAP[e.code]) { keys[MAP[e.code]] = 1; e.preventDefault(); }
      return;
    }
    if (!G.on || G.busy) return; const k = MAP[e.code]; if (k) { keys[k] = 1; e.preventDefault(); return; } if (e.repeat) return;
    if (e.code === 'Enter') { const a = G.park?.act(); if (a) { e.preventDefault(); a[1](); } } if (e.code === 'KeyF') readPhone(); if (e.code === 'KeyC') $('bcam').click(); if (e.code === 'KeyP') pause(!paused); if (e.code === 'KeyQ') blink(-1); if (e.code === 'KeyE') blink(1);
  });
  addEventListener('keyup', e => { const k = MAP[e.code]; if (k) keys[k] = 0; });
  addEventListener('blur', () => keys = {});
  const useTouch = () => document.body.classList.add('touch'); if (matchMedia('(pointer:coarse)').matches) useTouch(); addEventListener('touchstart', useTouch, { once: true, passive: true });
  for (const [id, k] of [['tl', 'left'], ['tr', 'right'], ['tb', 'down'], ['tg', 'up']]) { const b = $(id); b.onpointerdown = e => { e.preventDefault(); b.setPointerCapture?.(e.pointerId); keys[k] = 1; }; b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => keys[k] = 0; b.oncontextmenu = e => e.preventDefault(); }
  const tool = (id, f) => $(id).onclick = () => { f(); $(id).blur(); };
  tool('bcam', () => { camMode ^= 1; camPos = null; }); tool('bsnd', () => { sound = !sound; audio(); ac?.resume?.(); $('bsnd').textContent = sound ? 'Sound on' : 'Sound off'; }); tool('bpause', () => pause(!paused)); tool('bquit', () => { left(); G.on = 0; phone(0); menu(); }); tool('il', () => blink(-1)); tool('ir', () => blink(1));
  $('pr').onclick = readPhone; $('pn').onclick = noPhone;

  function begin(i, m) { if (m) mode = m; reset(LIST[i], 1); Stats.track('Drive started', about()); keys = {}; pause(false); shown = '-'; shownTask = ''; shownFines = -1; $('fines').className = ''; phone(0); $('card').hidden = true; show('hud'); document.activeElement?.blur?.();
    const t = L.tasks[0], how = `${document.body.classList.contains('touch') ? 'Use the round buttons to drive.' : 'Drive with the arrow keys.'} The game stops at every new sign so you can read it.`;
    if (t[0] < 9999) card({ title: t[1], txt: `${t[2]} ${how}` }); else G.intro = how; } // a drive without a first task says it on its first parking card
  $('mlearn').onclick = () => { mode = 'learn'; booklet(); }; $('mtest').onclick = () => { mode = 'test'; menu(); };

  // ---------- loop ----------
  function tick(dt) {
    if (G.on && !paused) G.used += dt;
    if (G.on && !G.busy && !paused) { for (let r = dt; r > 1e-6 && G.on && !G.busy && !G.cards.length; r -= 1 / 60) step(Math.min(r, 1 / 60)); if ((toastT -= dt) < 0) $('toast').hidden = true; }
    if (G.on) hud();
    if (G.on && G.cards.length && !G.busy && !paused) openCard();
  }
  let then = 0, idle = 0;
  function frame(now) {
    requestAnimationFrame(frame); const dt = Math.min(.1, (now - then) / 1000 || 0); then = now;
    if (Game.manual || !$('report').hidden || !$('book').hidden || !$('menu').hidden) return;
    tick(dt); if (!G.on) { idle += calm ? 0 : dt; G.s = 820 + Math.sin(idle * .08) * 26; }
    pose(paused || G.busy ? 0 : dt); hum(G.on && !paused && !G.busy); ren.render(scene, cam);
  }
  var Game = window.Game = { get G() { return G; }, get L() { return L; }, get acts() { return acts; }, get keys() { return keys; }, tick, pose, begin, finish, booklet, menu, draw() { pose(0); ren.render(scene, cam); }, info: () => ren.info.render };
  reset(LIST[0], 0); G.s = 820; pose(0); ren.render(scene, cam);
  $('load').hidden = true; $('mlearn').disabled = $('mtest').disabled = false;
  requestAnimationFrame(frame);
}
