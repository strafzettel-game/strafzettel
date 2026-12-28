// The road of one drive and everything standing beside it.
// Every place is given as (s, d): s metres along the route, d metres right of the centre line.
// Junctions also have a frame: off metres ahead of the crossing point, r metres to the right, seen from where you arrive.
const World = (() => {
  const T = THREE, STEP = 1, S0 = -80, TURN = 14, RING = 13;
  let L, pts = [], S1 = 0;
  const ringEnd = 10 + RING * 100 * Math.PI / 180 + 10;

  function use(level) {
    L = level; S1 = L.len + 300; pts = [];
    const cv = [...L.curves];
    for (const j of L.junctions) { if (j.turn) cv.push([j.s, j.s + TURN, j.turn, 1]); if (j.ring) { const m = ringEnd - 20; cv.push([j.s, j.s + 10, 50, 1], [j.s + 10, j.s + 10 + m, -100, 1], [j.s + 10 + m, j.s + ringEnd, 50, 1]); } }
    let x = 0, z = 0, h = 0;
    for (let s = S0; s <= S1; s += STEP) {
      pts.push([x, z, h]); let dh = 0;
      for (const [a, b, deg, even] of cv) { const u = Math.max(0, Math.min(1, (s + STEP - a) / (b - a))) , w = Math.max(0, Math.min(1, (s - a) / (b - a))), F = even ? q => q : q => q - Math.sin(2 * Math.PI * q) / (2 * Math.PI); dh += deg * Math.PI / 180 * (F(u) - F(w)); }
      x += Math.sin(h + dh / 2) * STEP; z -= Math.cos(h + dh / 2) * STEP; h += dh;
    }
    for (const j of L.junctions) { const a = at(j.s), r = TURN / (Math.PI / 2); let C = [a.x, a.z]; if (j.turn) C = [a.x + Math.sin(a.h) * r, a.z - Math.cos(a.h) * r]; if (j.ring) { const m = at(j.s + ringEnd / 2, -RING); C = [m.x, m.z]; } j.C = C; j.h = a.h; j.a = j.s - (j.turn || j.ring ? 2 : 6); j.b = j.ring ? j.s + ringEnd + 2 : j.turn ? j.s + TURN + 2 : j.s + 6; }
  }
  const at = (s, d = 0) => {
    const f = Math.max(0, Math.min(pts.length - 1.001, (s - S0) / STEP)), i = f | 0, u = f - i, a = pts[i], b = pts[i + 1];
    const h = a[2] + (b[2] - a[2]) * u;
    return { x: a[0] + (b[0] - a[0]) * u + Math.cos(h) * d, z: a[1] + (b[1] - a[1]) * u + Math.sin(h) * d, h };
  };
  const frame = (j, off, r) => ({ x: j.C[0] + Math.sin(j.h) * off + Math.cos(j.h) * r, z: j.C[1] - Math.cos(j.h) * off + Math.sin(j.h) * r, h: j.h });
  const area = s => { let k = L.areas[0][1]; for (const [a, n] of L.areas) if (s >= a) k = n; return k; };

  let seed = 7;
  const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
  const pick = a => a[rnd() * a.length | 0];
  const mats = {};
  const M = (c, o) => { const k = c + JSON.stringify(o || ''); return mats[k] || (mats[k] = new T.MeshLambertMaterial({ color: c, flatShading: true, ...o })); };
  const mesh = (g, m, x = 0, y = 0, z = 0, sh = true) => { const o = new T.Mesh(g, m); o.position.set(x, y, z); o.castShadow = sh; o.receiveShadow = true; return o; };
  const boxG = (w, h, d) => new T.BoxGeometry(w, h, d);
  const lay = (o, p, turn = 0) => { o.position.x = p.x; o.position.z = p.z; o.rotation.y = -p.h + turn; return o; };
  const put = (o, s, d, turn = 0) => lay(o, at(s, d), turn);

  function ribbon(s0, s1, d0, d1, y, color) {
    const v = [], ix = [], n = Math.max(1, Math.ceil((s1 - s0) / 1.5)), f0 = typeof d0 === 'function' ? d0 : () => d0, f1 = typeof d1 === 'function' ? d1 : () => d1;
    for (let i = 0; i <= n; i++) { const s = s0 + (s1 - s0) * i / n, a = at(s, f0(s)), b = at(s, f1(s)); v.push(a.x, y, a.z, b.x, y, b.z); if (i) { const k = i * 2; ix.push(k - 2, k - 1, k, k, k - 1, k + 1); } }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(v, 3)); g.setIndex(ix); g.computeVertexNormals();
    const m = new T.Mesh(g, M(color, { side: T.DoubleSide, flatShading: false })); m.receiveShadow = true; return m;
  }

  // ---------- vehicles and people ----------
  const profile = (p, w) => { const s = new T.Shape(); p.forEach(([a, b], i) => i ? s.lineTo(a, b) : s.moveTo(a, b)); const g = new T.ExtrudeGeometry(s, { depth: w, bevelEnabled: true, bevelSize: .06, bevelThickness: .08, bevelSegments: 1 }); g.translate(0, 0, -w / 2); g.rotateY(Math.PI / 2); return g; };
  const bodyG = profile([[-2.05, .35], [2.05, .35], [2.1, .75], [1.95, .92], [.95, 1.0], [-2, 1.02], [-2.1, .8]], 1.62);
  const cabG = profile([[-1.75, 1], [.95, 1], [.25, 1.5], [-1.35, 1.52]], 1.36);
  const roofG = profile([[-1.3, 1.5], [.2, 1.5], [.1, 1.57], [-1.2, 1.58]], 1.36);
  const wheelG = new T.CylinderGeometry(.34, .34, .24, 14).rotateZ(Math.PI / 2), hubG = new T.CylinderGeometry(.17, .17, .26, 8).rotateZ(Math.PI / 2);
  function wheels(o, xs, zs) { o.wheels = []; for (const x of xs) for (const z of zs) { const w = new T.Group(); w.add(mesh(wheelG, M('#1c1d1f')), mesh(hubG, M('#b9bdc0'))); w.position.set(x, .34, z); o.add(w); o.wheels.push(w); } }
  function car(color) {
    const o = new T.Group();
    o.add(mesh(bodyG, M(color)), mesh(cabG, M('#26343d')), mesh(roofG, M(color)));
    wheels(o, [-.82, .82], [-1.3, 1.3]);
    const lamp = M('#fff6d8', { emissive: '#8a7f55' }); o.brake = new T.MeshLambertMaterial({ color: '#8e1414', emissive: '#300' });
    for (const x of [-.6, .6]) { o.add(mesh(boxG(.36, .16, .08), lamp, x, .74, -2.15, false), mesh(boxG(.36, .16, .08), o.brake, x, .82, 2.14, false)); }
    o.add(mesh(boxG(.52, .13, .04), M('#fff'), 0, .55, 2.17, false), mesh(boxG(.52, .13, .04), M('#fff'), 0, .48, -2.17, false));
    return o;
  }
  function van(color) { const o = new T.Group(); o.add(mesh(boxG(1.95, 1.7, 3.3), M(color), 0, 1.35, .75), mesh(boxG(1.9, 1.05, 1.6), M(color), 0, 1, -1.6), mesh(boxG(1.7, .6, 1.1), M('#26343d'), 0, 1.75, -1.35)); wheels(o, [-.9, .9], [-1.7, 1.5]); return o; }
  function tractor() {
    const o = new T.Group(), g = M('#3f7d2c'), big = new T.CylinderGeometry(.85, .85, .42, 16).rotateZ(Math.PI / 2), hub = new T.CylinderGeometry(.4, .4, .46, 10).rotateZ(Math.PI / 2);
    o.add(mesh(boxG(.9, .8, 1.9), g, 0, 1.15, -1), mesh(boxG(1.3, .5, 1.3), g, 0, 1.1, .6), mesh(boxG(1.25, 1.1, 1.2), M('#33454d'), 0, 1.95, .5), mesh(boxG(1.45, .1, 1.45), g, 0, 2.55, .5), mesh(boxG(.12, .9, .12), M('#333'), .3, 1.9, -1.3));
    for (const x of [-.9, .9]) { o.add(mesh(big, M('#1c1d1f'), x, .85, .8), mesh(hub, M('#e3b71c'), x, .85, .8)); const f = mesh(wheelG, M('#1c1d1f'), x * .75, .45, -1.5); f.scale.setScalar(1.3); o.add(f); }
    const tr = new T.Group(); tr.add(mesh(boxG(2.1, .25, 3.6), M('#7b4a2a'), 0, .85, 3.9)); for (const z of [2.9, 4.1, 5.1]) { const b = mesh(new T.CylinderGeometry(.62, .62, 1.8, 14).rotateZ(Math.PI / 2), M('#d8b45a'), 0, 1.55, z); tr.add(b); }
    wheelsPair(tr, 4.2); o.add(tr);
    for (const x of [-.8, .8]) o.add(mesh(boxG(.25, .2, .06), M('#c1121c', { emissive: '#500' }), x, .85, 5.74));
    return o;
  }
  function wheelsPair(o, z) { for (const x of [-1, 1]) { const w = mesh(wheelG, M('#1c1d1f'), x, .42, z); w.scale.setScalar(1.2); o.add(w); } }
  const headG = new T.SphereGeometry(.17, 10, 8), torsoG = new T.CylinderGeometry(.2, .27, .75, 8), legG = boxG(.15, .75, .17), armG = boxG(.1, .6, .12);
  function person(coat, trousers = '#2d3540', hair = '#4a2f1d', scale = 1) {
    const o = new T.Group(); o.legs = [];
    o.add(mesh(torsoG, M(coat), 0, 1.1, 0), mesh(headG, M('#e2ac85'), 0, 1.66, 0));
    const h = mesh(headG, M(hair), 0, 1.72, .04); h.scale.set(1.08, .85, 1.05); o.add(h);
    for (const x of [-.11, .11]) { const p = new T.Group(); p.position.set(x, .78, 0); p.add(mesh(legG, M(trousers), 0, -.38, 0)); o.add(p); o.legs.push(p); }
    for (const x of [-.29, .29]) { const p = new T.Group(); p.position.set(x, 1.38, 0); p.add(mesh(armG, M(coat), 0, -.28, 0)); o.add(p); o.legs.push(p); }
    o.scale.setScalar(scale);
    o.walk = (ph, a = .55) => o.legs.forEach((l, i) => l.rotation.x = Math.sin(ph) * a * (i === 0 || i === 3 ? 1 : -1));
    return o;
  }

  // ---------- canvas textures ----------
  function tex(w, h, draw) { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4; return t; }
  function facade(base, beams) {
    return new T.MeshLambertMaterial({ map: tex(256, 256, g => {
      g.fillStyle = base; g.fillRect(0, 0, 256, 256); g.fillStyle = 'rgba(0,0,0,.12)'; g.fillRect(0, 236, 256, 20);
      if (beams) { g.strokeStyle = '#5a3621'; g.lineWidth = 9; for (const y of [5, 128, 250]) { g.beginPath(); g.moveTo(0, y); g.lineTo(256, y); g.stroke(); } for (const x of [5, 88, 168, 251]) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 256); g.stroke(); } g.beginPath(); g.moveTo(88, 128); g.lineTo(5, 5); g.moveTo(168, 128); g.lineTo(251, 5); g.stroke(); }
      for (const y of [34, 158]) for (const x of [28, 109, 190]) {
        if (y > 100 && x === 109) { g.fillStyle = '#6b3c22'; g.fillRect(x - 2, 154, 42, 102); g.fillStyle = '#e7c987'; g.fillRect(x + 8, 164, 22, 20); continue; }
        g.fillStyle = '#fff'; g.fillRect(x - 4, y - 4, 46, 62); g.fillStyle = '#4d6b7a'; g.fillRect(x, y, 38, 54); g.fillStyle = '#a9c5cf'; g.fillRect(x, y, 38, 16); g.fillStyle = '#fff'; g.fillRect(x + 17, y, 4, 54);
        g.fillStyle = beams ? '#3d5a3a' : '#8a4b35'; g.fillRect(x - 13, y - 4, 9, 62); g.fillRect(x + 42, y - 4, 9, 62);
      }
    }) });
  }
  function label(txt, w, h, bg, fg) { return new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ map: tex(512, 512 * h / w | 0, g => { const H = g.canvas.height; g.fillStyle = bg; g.fillRect(0, 0, 512, H); g.fillStyle = fg; g.font = `700 ${H * .68}px "Barlow Semi Condensed",Arial,sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(txt, 256, H * .54, 480); }), side: T.DoubleSide })); }

  const stripes = (o, c, y, z0, z1, x) => { for (const k of [-1, 1]) o.add(mesh(boxG(.03, .22, z1 - z0), M(c), k * x, y, (z0 + z1) / 2, false)); };
  function bus() {
    const o = new T.Group(); o.add(mesh(boxG(2.4, 2.5, 10), M('#e9e4d4'), 0, 1.75, 0), mesh(boxG(2.44, .9, 9.2), M('#26343d'), 0, 2.15, 0), mesh(boxG(2.2, 1, .1), M('#26343d'), 0, 2.2, 5.02), mesh(boxG(2.2, 1.2, .1), M('#26343d'), 0, 2.1, -5.02)); stripes(o, '#c1121c', 1.2, -5, 5, 1.21);
    wheels(o, [-1.05, 1.05], [-3.3, 3]); o.blink = new T.MeshBasicMaterial({ color: '#7a4a00' }); for (const x of [-1, 1]) for (const z of [-5.06, 5.06]) o.add(mesh(boxG(.3, .22, .06), o.blink, x, 1, z, false)); return o;
  }
  function truck(c) { const o = new T.Group(); o.add(mesh(boxG(2.4, 2.9, 8), M(c), 0, 2.2, 1.4), mesh(boxG(2.3, 2.3, 2), M('#d8d5cb'), 0, 1.7, -4), mesh(boxG(2.1, .8, .1), M('#26343d'), 0, 2.2, -5.02), mesh(boxG(2.4, .2, .05), M('#c1121c'), 0, .75, 5.42)); wheels(o, [-1.05, 1.05], [-3.8, 2.6, 4]); o.wheels.forEach(w => w.scale.setScalar(1.3)); return o; }
  function ambulance() { const o = van('#f7f5ee'); stripes(o, '#c1121c', 1.1, -2.3, 2.4, .99); o.blue = new T.MeshBasicMaterial({ color: '#2a6bff' }); o.add(mesh(boxG(1.4, .2, .3), o.blue, 0, 2.3, -.6, false)); return o; }
  function bike(coat) {
    const o = new T.Group(), w = new T.TorusGeometry(.33, .035, 6, 16).rotateY(Math.PI / 2), k = M('#222'); o.add(mesh(w, k, 0, .35, -.52), mesh(w, k, 0, .35, .52), mesh(boxG(.05, .05, .8), M('#2f7d5a'), 0, .75, 0), mesh(boxG(.05, .5, .05), M('#2f7d5a'), 0, .6, .25), mesh(boxG(.5, .04, .04), k, 0, 1.05, -.42));
    const p = person(coat); p.position.set(0, .22, .2); p.legs[0].rotation.x = .9; p.legs[1].rotation.x = .4; p.legs[2].rotation.x = p.legs[3].rotation.x = 1; o.add(p); return o;
  }
  function officer() { const o = person('#16264a', '#16264a'); o.add(mesh(new T.CylinderGeometry(.24, .2, .12, 12), M('#fff'), 0, 1.88, 0), mesh(boxG(.48, .42, .5), M('#d8e33c'), 0, 1.18, 0)); o.legs[2].rotation.set(0, 0, -1.5); o.legs[3].rotation.set(0, 0, 1.5); return o; }

  function build(scene) {
    seed = 7;
    const add = o => (scene.add(o), o);
    const mid = at(L.len / 2);
    add(mesh(new T.PlaneGeometry(9000, 9000, 180, 180).rotateX(-Math.PI / 2), M('#8c9a4a', { flatShading: false, polygonOffset: true, polygonOffsetFactor: 2, polygonOffsetUnits: 8 }), mid.x, -.12, mid.z, false));
    const JX = L.junctions, strips = L.strips, arms = [];
    // side roads
    for (const j of JX) {
      const arm = (off, r, len, turn) => { const o = mesh(boxG(7, .04, len), M('#55575a'), 0, -.005, 0, false); const c = frame(j, off * len / 2, r * len / 2); lay(o, c, turn); add(o); const e = frame(j, off * len, r * len); arms.push([...j.C, e.x, e.z]); };
      const all = j.arms || ['left', 'right', 'ahead'], from = j.turn > 0 ? 'right' : j.turn < 0 ? 'left' : 'ahead';
      if (all.includes('left') && from !== 'left') arm(0, -1, 92, Math.PI / 2);
      if (all.includes('right') && from !== 'right') arm(0, 1, 92, Math.PI / 2);
      if (all.includes('ahead') && from !== 'ahead') arm(1, 0, 92, 0);
      if (j.ring) {
        const disc = (r, y, c) => { const o = mesh(new T.CylinderGeometry(r, r, .02, 48), M(c, { flatShading: false }), j.C[0], y, j.C[1], false); add(o); return o; };
        disc(17.2, .003, '#55575a'); disc(9.1, .1, '#dcd8cc'); disc(8.7, .13, '#8c9a4a'); add(mesh(new T.CylinderGeometry(.2, .3, 3, 7), M('#5d432d'), j.C[0], 1.5, j.C[1])); add(mesh(new T.IcosahedronGeometry(2.6, 1), M('#c9702b'), j.C[0], 4.6, j.C[1]));
      }
    }
    const segD = (x, z, [a, b, c, d]) => { const u = Math.max(0, Math.min(1, ((x - a) * (c - a) + (z - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2 || 1))); return Math.hypot(x - a - u * (c - a), z - b - u * (d - b)); };
    const offArms = (x, z, r) => arms.every(a => segD(x, z, a) > r);
    const clear = (x, z, r) => { for (let i = 0; i < pts.length; i += 6) { const a = pts[i][0] - x, b = pts[i][1] - z; if (a * a + b * b < r * r) return false; } return true; };
    const nearJ = (s, m) => JX.some(j => s > j.a + 6 - m && s < j.b - 6 + m);
    const spans = (a, b, cuts) => { let out = [[a, b]]; for (const [p, q] of cuts) out = out.flatMap(([x, y]) => q <= x || p >= y ? [[x, y]] : [[x, p], [q, y]].filter(([m, n]) => n - m > .5)); return out; };

    // road surface, pavements, markings
    const A = L.areas.map(([a, k], i) => [i ? a : S0, L.areas[i + 1]?.[0] ?? S1, k]);
    add(ribbon(S0, S1, -3.9, 3.9, 0, '#55575a'));
    const plays = L.limits.map((l, i) => [L.limits[i - 1]?.to ?? 0, l.to, l.max]).filter(l => l[2] === 7), noDash = [...JX.map(j => [j.a - 6, j.b + 6]), ...(L.noDash || []), ...plays, ...L.zebras.map(z => [z - 14, z + 6])];
    for (const [a, b] of plays) { add(ribbon(a, b, -3.9, 3.9, .012, '#a3705a')); for (let s = a; s < b; s += 2.5) add(ribbon(s, s + .22, -3.9, 3.9, .018, '#8b5c49')); }
    for (const [a, b, k] of A) {
      for (const [p, q] of spans(a, b, noDash)) for (let s = p; s < q - 2; s += k === 'motorway' ? 18 : 9) add(ribbon(s, s + (k === 'motorway' ? 6 : 4), -.07, .07, .02, '#f3f1e8'));
      if (k === 'country') { add(ribbon(a, b, -5, 5, -.03, '#a79a62')); for (const [p, q] of spans(a, b, JX.map(j => [j.a, j.b]))) for (const d of [-3.55, 3.55]) add(ribbon(p, q, d - .06, d + .06, .02, '#f3f1e8')); }
      if (k === 'motorway') {
        add(ribbon(a, b, 3.8, 6.8, -.01, '#5f6163')); add(ribbon(a, b, -5.2, -3.8, -.01, '#5f6163')); add(ribbon(a, b, -19.5, -9, -.01, '#55575a')); add(ribbon(a, b, -9, -5, -.02, '#a79a62'));
        for (const d of [-3.75, 3.75, -9.6, -17.4]) add(ribbon(a, b, d - .1, d + .1, .02, '#f3f1e8')); for (let s = a; s < b; s += 18) add(ribbon(s, s + 6, -13.6, -13.4, .02, '#f3f1e8'));
        for (const d of [-5.4, -8.6, 7.2]) { const r = ribbon(a, b, d, d + .12, .75, '#c3c7c9'); add(r); for (let s = a; s < b; s += 12) add(put(mesh(boxG(.1, .75, .1), M('#9aa0a3'), 0, .37, 0, false), s, d + .06)); }
      }
      if (k === 'town') {
        const J = side => JX.filter(j => !(j.turn && Math.sign(j.turn) === side) && (j.turn || j.ring || !j.arms || j.arms.includes(side > 0 ? 'right' : 'left'))).map(j => [j.a, j.b]);
        for (const [p, q] of spans(a, b, J(-1))) { add(ribbon(p, q, -6.6, -3.9, .1, '#b9b3a6')); add(ribbon(p, q, -4.05, -3.85, .13, '#dcd8cc')); }
        for (const [p, q] of spans(a, b, [...J(1), ...strips])) { add(ribbon(p, q, 3.9, 6.6, .1, '#b9b3a6')); add(ribbon(p, q, 3.85, 4.05, .13, '#dcd8cc')); }
      }
    }
    for (const [p, q, c] of strips) { add(ribbon(p, q, 3.9, 6.3, .005, c || '#6b6c6b')); add(ribbon(p, q, 3.72, 3.82, .025, '#f3f1e8')); add(ribbon(p, q, 6.3, 9, .1, '#b9b3a6')); add(ribbon(p, q, 6.25, 6.45, .13, '#dcd8cc')); }
    for (const z of L.zebras) for (let d = -3.5; d < 3.5; d += 1) add(ribbon(z - 2, z + 2, d, d + .5, .025, '#f7f5ee'));
    for (const s of L.lines) add(ribbon(s, s + .45, .15, 3.6, .025, '#f7f5ee'));
    for (const [txt, s, d = 1.9, w = 2.6] of L.paint || []) { const p = label(txt, w, w * .65, '#55575a', '#f3f1e8'), g = new T.Group(); p.rotation.x = -Math.PI / 2; p.position.y = .03; g.add(p); add(put(g, s, d)); }

    // houses
    const walls = [facade('#efe3c8'), facade('#d9a77c'), facade('#f4eee0', 1), facade('#c9d2c4'), facade('#ecd9a2', 1), facade('#e8c3ae')];
    const roofs = ['#a5452e', '#8f3b2a', '#b4553a', '#6d4437'].map(c => M(c));
    const cube = boxG(1, 1, 1), rs = new T.Shape(); rs.moveTo(-.5, 0); rs.lineTo(.5, 0); rs.lineTo(0, 1); rs.lineTo(-.5, 0);
    const gable = new T.ExtrudeGeometry(rs, { depth: 1, bevelEnabled: false }).translate(0, 0, -.5), built = [];
    const free = (p, r) => built.every(b => Math.hypot(b[0] - p.x, b[1] - p.z) > r);
    function house(p, w, h, l, turn = 0, wall = pick(walls)) {
      const o = new T.Group(), b = mesh(cube, wall, 0, h / 2, 0); b.scale.set(w, h, l);
      const r = mesh(gable, pick(roofs), 0, h, 0); r.scale.set(w + .7, w * .42, l + .7);
      const c = mesh(cube, M('#8d5a45'), w * .22, h + w * .3, l * .2); c.scale.set(.7, 1.7, .7);
      o.add(b, r, c); lay(o, p, turn); add(o); built.push([p.x, p.z]); return o;
    }
    for (const [a, b, k] of A) if (k === 'town') for (const side of [-1, 1]) for (let s = Math.max(a, -60) + 20; s < Math.min(b, L.len + 160) - 14;) {
      const l = 9 + rnd() * 4, w = 8.5 + rnd() * 2, h = 5.6 + rnd() * 2.2; s += l / 2;
      const inStrip = strips.some(([p, q]) => s > p - 8 && s < q + 8), d = side * ((side > 0 && inStrip ? 9.6 : 7.6) + w / 2 + rnd() * 1.5);
      const keep = (L.keep || []).some(([p, q, sd]) => sd === side && s > p && s < q), p = at(s, d);
      if (!keep && clear(p.x, p.z, Math.abs(d) - 1.5) && offArms(p.x, p.z, 10.5) && free(p, 9.5)) house(p, w, h, l);
      s += l / 2 + 1.5 + rnd() * 6;
    }
    for (const j of JX) if (area(j.s) === 'town' && !j.ring) for (const [u, v] of [[0, -1], [0, 1], [1, 0]]) for (const e of [-1, 1]) for (const m of [26, 42, 58]) { const p = frame(j, u * m + v * e * 10.5, v * m + u * e * 10.5); if (clear(p.x, p.z, 13) && offArms(p.x, p.z, 9) && arms.some(q => segD(p.x, p.z, q) < 12) && free(p, 11)) house(p, 9, 6.4, 10, v ? Math.PI / 2 : 0); }

    const MARK = {
      cafe(s) {
      const o = new T.Group(), b = mesh(cube, facade('#f1d9b0', 1), 0, 3.4, 0); b.scale.set(9, 6.8, 15); const r = mesh(gable, roofs[0], 0, 6.8, 0); r.scale.set(9.8, 4, 15.8);
      o.add(b, r); for (let i = 0; i < 9; i++) { const a = mesh(boxG(2, .08, 1.6), M(i % 2 ? '#fff' : '#b3202a'), -5.3, 2.95, -6.4 + i * 1.6); a.rotation.z = .28; o.add(a); }
      const l = label('Café Sonne', 7, 1.3, '#4a2417', '#ffe9b8'); l.position.set(-4.62, 4.1, 0); l.rotation.y = -Math.PI / 2; o.add(l);
      const l2 = label('Café', 1.8, .9, '#b3202a', '#fff'); l2.position.set(-5.7, 4.5, 7.4); o.add(l2);
      for (const z of [-4, 0, 4]) { o.add(mesh(new T.CylinderGeometry(.45, .45, .06, 12), M('#fff'), -5.6, .85, z), mesh(boxG(.08, .8, .08), M('#444'), -5.6, .45, z)); }
      put(o, s, 14.2); add(o);
      },
      station(s) {
      const o = new T.Group(), wall = facade('#d8b48c'), b = mesh(cube, wall, 0, 3.6, 0); b.scale.set(10, 7.2, 34); const r = mesh(gable, M('#5b6266'), 0, 7.2, 0); r.scale.set(11, 3.6, 35);
      const t = mesh(cube, wall, -1, 6, 0); t.scale.set(8.6, 12, 8); const tr = mesh(new T.ConeGeometry(6.2, 5, 4).rotateY(Math.PI / 4), M('#5b6266'), -1, 14.5, 0);
      const c = mesh(new T.CylinderGeometry(1.5, 1.5, .15, 24).rotateZ(Math.PI / 2), M('#fff'), -5.4, 9.6, 0); const h1 = mesh(boxG(.05, 1.1, .16), M('#111'), -5.52, 10.05, 0), h2 = mesh(boxG(.05, .16, .75), M('#111'), -5.52, 9.6, .3);
      const l = label('Bahnhof Neustadt', 11, 1.4, '#1259a8', '#fff'); l.position.set(-5.4, 6.6, 0); l.rotation.y = -Math.PI / 2;
      o.add(b, r, t, tr, c, h1, h2, l); put(o, s, 15.4); add(o);
      },
      church(s) {
      const o = new T.Group(), w = M('#efe9da'), n = mesh(boxG(9, 8, 17), w, 0, 4, 0), r = mesh(gable, roofs[1], 0, 8, 0); r.scale.set(9.8, 5.5, 17.6);
      o.add(n, r, mesh(boxG(5.5, 17, 5.5), w, 0, 8.5, 10), mesh(new T.ConeGeometry(4.4, 12, 4).rotateY(Math.PI / 4), M('#3f6b63'), 0, 23, 10)); put(o, s, -18); add(o);
      },
      block(s, txt, bg) {
        const o = new T.Group(); o.add(mesh(boxG(12, 9, 24), M('#c9c4b6'), 0, 4.5, 0)); for (const y of [2.6, 5.2, 7.8]) o.add(mesh(boxG(12.1, .7, 23), M('#4b5357'), 0, y, 0)); o.add(mesh(boxG(.3, 2.8, 5), M('#1d2124'), -6, 1.4, 0));
        const l = label(txt, 9, 1.6, bg, '#fff'); l.position.set(-6.2, 8.4, 0); l.rotation.y = -Math.PI / 2; o.add(l); put(o, s, 15.8); add(o);
      }
    };
    for (const [k, ...a] of L.marks || []) MARK[k](...a);


    // trees, hedges, fields, hills
    const N = 1200, trunk = new T.InstancedMesh(new T.CylinderGeometry(.16, .24, 2.4, 6), M('#5d432d'), N), crown = new T.InstancedMesh(new T.IcosahedronGeometry(1.75, 1), new T.MeshLambertMaterial({ flatShading: true }), N);
    const leaf = ['#c9702b', '#d88f2e', '#b8542a', '#7f8a36', '#97993f', '#dfab3f'].map(c => new T.Color(c)), mt = new T.Matrix4(), q = new T.Quaternion(); let n = 0;
    const tree = (s, d, k = .8 + rnd() * .7) => { if (n >= N) return; const p = at(s, d); if (!clear(p.x, p.z, Math.abs(d) - 1) || !offArms(p.x, p.z, 7) || !free(p, 8)) return; mt.compose(new T.Vector3(p.x, 1.2 * k, p.z), q, new T.Vector3(k, k, k)); trunk.setMatrixAt(n, mt); mt.compose(new T.Vector3(p.x, 3.5 * k, p.z), q, new T.Vector3(k, k * (1 + rnd() * .35), k)); crown.setMatrixAt(n, mt); crown.setColorAt(n, pick(leaf)); n++; };
    for (let s = -40; s < S1 - 20; s += 7) {
      const k = area(s), wide = k === 'motorway' ? 15 : 0;
      if (k !== 'town') { for (const side of [-1, 1]) { const w = side < 0 ? wide : wide / 4; if (rnd() < .5) tree(s + rnd() * 5, side * (9 + w + rnd() * 8)); if (rnd() < .75) tree(s + rnd() * 6, side * (25 + w + rnd() * 90), 1 + rnd() * .8); } }
      else for (const side of [-1, 1]) if (rnd() < .6 && !nearJ(s, 20)) tree(s, side * (30 + rnd() * 45), 1 + rnd() * .6);
    }
    trunk.count = crown.count = n; trunk.castShadow = crown.castShadow = true; trunk.frustumCulled = crown.frustumCulled = false; add(trunk); add(crown);
    for (let s = 0; s < S1 - 40; s += 62) { if (area(s - 35) === 'town' || area(s + 35) === 'town') continue; for (const side of [-1, 1]) { const D = side * (area(s) === 'motorway' && side < 0 ? 62 : 46), f = mesh(new T.PlaneGeometry(62, 52).rotateX(-Math.PI / 2), M(pick(['#c9ad55', '#a3a14a', '#b98f4a', '#7f9444', '#d3bb68'])), 0, -.08, 0, false); const p = at(s, D); if (clear(p.x, p.z, 38) && offArms(p.x, p.z, 40)) { put(f, s, D); add(f); } for (let i = 0; i < 2; i++) { const b = mesh(new T.CylinderGeometry(.9, .9, 1.5, 14).rotateZ(Math.PI / 2), M('#d8b45a'), 0, .9, 0); put(b, s + rnd() * 40, side * (28 + rnd() * 30), rnd() * 3); if (clear(b.position.x, b.position.z, 24) && offArms(b.position.x, b.position.z, 6)) add(b); } } }
    for (let s = -100; s < S1; s += 90) for (const side of [-1, 1]) for (const [k, c] of [[230, '#7d8a45'], [420, '#8b9a68']]) { const p = at(s, side * (k + rnd() * 70)), r = 70 + rnd() * 60; if (!clear(p.x, p.z, r + 25) || !offArms(p.x, p.z, r + 5)) continue; const h = mesh(new T.IcosahedronGeometry(r, 2), M(c), p.x, -r * .1, p.z, false); h.scale.y = .22 + rnd() * .14; h.receiveShadow = false; add(h); }
    for (let s = 0; s < S1 - 20; s += 50) if (area(s + 12) === 'country' && !nearJ(s + 12, 10)) for (const d of [-4.5, 4.5]) { const o = new T.Group(); o.add(mesh(boxG(.12, 1, .1), M('#fff'), 0, .5, 0), mesh(boxG(.13, .2, .11), M('#111'), 0, .82, 0)); put(o, s + 12, d); add(o); }

    // parked cars, people on the pavement
    L.parked.forEach((s, i) => add(put(car(['#31566e', '#8c2f2a', '#d8d5cb', '#c79a2b', '#3d4a41'][i % 5]), s, 5.05)));
    const people = L.people.map(([s, d], i) => { const p = person(pick(['#8e3b46', '#2f5d62', '#d9a441', '#5c4b7a', '#37506b', '#a65a2e']), pick(['#2d3540', '#4b4238', '#23272e'])); p.position.y = .1; add(put(p, s, d, rnd() * 6)); return { p, s, d, dir: i % 2 ? 1 : -1, v: i % 3 ? .9 : 0, o: s }; });

    // signs beside the road, and at the arms of a junction where you choose the way
    const post = (id, p) => {
      const S = Signs.S[id], w = /town/.test(id) ? 2.6 : id === 'oneway' ? 2 : 1.35, h = w * S.h / 100, top = Math.max(2.05, 3.4 - h) + h, o = new T.Group();
      const m = new T.MeshLambertMaterial({ transparent: true, alphaTest: .4, emissive: '#fff', emissiveIntensity: .25 }), f = mesh(new T.PlaneGeometry(w, h), m, 0, top - h / 2, .06, false); f.visible = false;
      const im = new Image(); im.onload = () => { const c = document.createElement('canvas'); c.width = 384; c.height = 384 * S.h / 100; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; m.map = t; m.emissiveMap = t; m.needsUpdate = true; f.visible = true; };
      im.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(Signs.svg(id, 384));
      const pole = new T.CylinderGeometry(.045, .045, top - .1, 8); for (const x of w > 2.2 ? [-1, 1] : [0]) o.add(mesh(pole, M('#9aa0a3'), x, top / 2 - .05, 0));
      o.add(f); add(lay(o, p));
    };
    const signs = L.signs.map(([id, s, dd]) => { const strip = strips.some(([a, b]) => s >= a && s <= b), k = area(s); const d = dd ?? (strip ? 6.9 : k === 'motorway' ? 7.8 : k === 'country' ? 5.5 : 5.1); post(id, at(s, d)); return { id, s }; });
    const ARM = { left: [5.5, -9.5], ahead: [10, 5], right: [5.5, 10.5] };
    for (const c of L.sits) if (c.t === 'choice') for (const k in c.opts) if (c.opts[k].sign && !c.opts[k].near) post(c.opts[k].sign, frame(JX[c.j], ...ARM[k]));

    // traffic lights
    const lights = {};
    for (const c of L.sits) if (c.t === 'light') {
      const j = JX[c.j], lamps = [], one = (p, back) => {
        const o = new T.Group(), Q = ['#e02b20', '#f0b323', '#2fb457'].map(x => new T.MeshBasicMaterial({ color: x })); o.add(mesh(boxG(.1, 3, .1), M('#6f7578'), 0, 1.5, 0), mesh(boxG(.42, 1.2, .3), M('#1b1f1c'), 0, 3, 0));
        Q.forEach((m, i) => o.add(mesh(new T.CircleGeometry(.15, 16), m, 0, 3.38 - i * .38, .16, false)));
        if (c.mode === 'plate' && !back) { const l = label('→', .6, .5, '#000', '#19c25a'); l.position.set(.55, 3.3, .02); o.add(l); }
        if (c.mode === 'lit' && !back) { const l = label('→', .5, .45, '#111', '#36f07e'); l.position.set(.5, 2.62, .02); o.add(l); o.lit = l; lamps.lit = [...(lamps.lit || []), l]; }
        lay(o, p, back ? Math.PI : 0); add(o); if (!back) lamps.push(Q);
      };
      one(at(c.line + 1, 4.6)); one(frame(j, 7.5, 4.8)); one(frame(j, 7.5, -4.8), 1);
      lights[c.key] = (st, arrow) => { const on = { g: [0, 0, 1], y: [0, 1, 0], r: [1, 0, 0], ry: [1, 1, 0], off: [0, 0, 0] }[st]; lamps.forEach(Q => Q.forEach((m, i) => m.color.set(on[i] ? ['#ff3a2c', '#ffc62e', '#3fe070'][i] : ['#3d1311', '#3b2f10', '#0f321c'][i]))); lamps.lit?.forEach(l => l.visible = !!arrow); };
      lights[c.key]('g');
    }

    // built into the road: narrow places, roadworks
    const fence = (s, d, w = 1.6) => { const o = new T.Group(); for (let i = 0; i < 4; i++) o.add(mesh(boxG(w / 4, .28, .06), M(i % 2 ? '#fff' : '#c1121c'), (i - 1.5) * w / 4, .95, 0)); o.add(mesh(boxG(.06, .9, .06), M('#777'), -w / 2 + .1, .45, 0), mesh(boxG(.06, .9, .06), M('#777'), w / 2 - .1, .45, 0)); add(put(o, s, d)); };
    const cone = (s, d) => add(put(mesh(boxG(.28, 1, .1), M('#e4572e'), 0, .5, 0), s, d));
    for (const c of L.sits) {
      if (c.t === 'narrow') { for (const e of [-1, 1]) { add(ribbon(c.a, c.b, e * 1.75, e * 4, .12, '#b9b3a6')); fence(c.a, e * 2.9, 2); fence(c.b, e * 2.9, 2); } }
      if (c.t === 'zip') { fence(c.at + 2, 1.9, 3); for (let s = c.at - 40; s < c.at; s += 8) cone(s, 3.7 - (s - c.at + 40) / 40 * 3.5); for (let s = c.at + 6; s < c.to; s += 9) cone(s, .3); add(put(truck('#e08a1e'), c.at + 28, 2.2)); }
      if (c.t === 'yellow') { const f = c.path; for (const e of [-1.7, 1.7]) add(ribbon(c.a, c.b, s => f(s) + e - .09, s => f(s) + e + .09, .035, '#ffc400')); for (let s = c.a; s < c.b; s += 11) { cone(s, f(s) - 2.3); cone(s, f(s) + 2.3); } }
    }

    // destination
    { const l = label('Ziel', 3.4, 1.2, '#1259a8', '#fff'), o = new T.Group(); l.position.y = 3; o.add(l, mesh(boxG(.09, 3, .09), M('#9aa0a3'), -1.5, 1.5, -.03), mesh(boxG(.09, 3, .09), M('#9aa0a3'), 1.5, 1.5, -.03)); put(o, L.len + 12, area(L.len) === 'motorway' ? 8.6 : 6.2); add(o); }
    return { signs, people, lights };
  }
  return { use, at, frame, area, lay, put, build, car, van, tractor, bus, truck, ambulance, bike, officer, person, mesh, M, ringEnd, RING };
})();
