/* yourmove.js — YOUR MOVE: pick a boxer, press a move and they do it. No camera and no clock. A mode of its own: its own stage, camera and boxers; nothing
   here touches the other modes. index.html lends it the renderer, the sound and the character files. Exposes window.PFYourMove. */
(function (root) {
'use strict';
const THREE = root.THREE; if (!THREE || !root.PFCoach) { root.PFYourMove = null; return; }
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, v = (x, y, z) => new THREE.Vector3(x || 0, y || 0, z || 0);

/* ------------------------------------------------------------------ the moves
   side: which hand (or which way) as you see it on the screen, like a mirror. cut: how soon the next move may start after this one lands (seconds). */
const MOVES = {
  jL: { t: 'straight', side: 'L', key: 'a' }, hL: { t: 'hook', side: 'L', key: 's' }, uL: { t: 'upper', side: 'L', key: 'd' },
  jR: { t: 'straight', side: 'R', key: 'l' }, hR: { t: 'hook', side: 'R', key: 'k' }, uR: { t: 'upper', side: 'R', key: 'j' },
  bL: { t: 'block', side: 'L', key: 'w', name: 'Block', sub: 'left', cut: 0.16, wind: 0.24 }, bR: { t: 'block', side: 'R', key: 'i', name: 'Block', sub: 'right', cut: 0.16, wind: 0.24 }, bb: { t: 'block', side: 'C', key: 'arrowup', name: 'Cover', sub: 'both', cut: 0.18, wind: 0.24 },
  dL: { t: 'duck', side: 'L', key: 'arrowleft', name: 'Duck', sub: 'left', cut: 0.13, wind: 0.28 }, dR: { t: 'duck', side: 'R', key: 'arrowright', name: 'Duck', sub: 'right', cut: 0.13, wind: 0.28 }, dd: { t: 'duck', side: 'C', key: 'arrowdown', name: 'Duck', sub: 'down', cut: 0.13, wind: 0.28 },
  wv: { t: 'duck', tag: 'weave', side: 'C', key: 'v', name: 'Weave', sub: 'under', cut: 0.20, wind: 0.30 }, ln: { t: 'stepBack', tag: 'sway', side: 'C', key: 't', name: 'Lean', sub: 'back', cut: 0.13, wind: 0.26 },
  si: { t: 'stepIn', side: 'C', key: 'e', name: 'Step in', cut: 0.20, wind: 0.30 }, sb: { t: 'stepBack', side: 'C', key: 'r', name: 'Step back', cut: 0.20, wind: 0.30 }
};
const PUNCH = /^[jhu][LR]$/, LAYOUT = { l: ['jL', 'hL', 'uL', 'si'], m: ['bL', 'bR', 'dL', 'dR', 'dd', 'wv', 'bb', 'ln'], r: ['jR', 'hR', 'uR', 'sb'] };
// combinations to watch and copy. F = the front hand, B = the back hand; +b = to the body
const SHOW = ['jF jB', 'jF jB hF', 'jF jF jB', 'jF uB hF', 'jF jB uF jB', 'jF jB+b hF', 'dd jB hF', 'jF jB wv hF', 'bF jB hF jB', 'jF hF+b hF', 'ln jB hF jB', 'si jF jB sb', 'jF jB dF hF jB', 'uB hF jB'];
const RATE = { slow: 0.36, normal: 1, fast: 1.28 };
// a stage in each boxer's own colours: sky, band, floor, rim light
const LOOK = { hana: [0xffd6e4, 0x9fb4ff, 0xf3486f], akane: [0xffcf9e, 0xff8a4a, 0xd92638], zuri: [0xffe08a, 0xffb830, 0x7a35b5], ren: [0xb9f1ea, 0x45cdc4, 0x0c7f88], kai: [0xbfe2ff, 0x62aef5, 0x2559c9], yuki: [0xf1ecfb, 0xc2b8ee, 0xd42a48] };

const SKY_FS = ['uniform vec3 uA, uB, uC; uniform float uAsp, uYaw, uT, uHit; varying vec2 vUv;',
  'float st(float a, float b, float x){ return smoothstep(a, b, x); }',
  'void main(){ vec2 p = (vUv - 0.5) * vec2(uAsp, 1.0); float w = 0.0022; vec3 c = mix(uA, vec3(1.0), 0.30 + 0.35 * st(-0.5, 0.5, p.y));',
  // slanting poster bands that slide round as you turn the boxer
  ' vec2 q = mat2(0.940, -0.342, 0.342, 0.940) * p; float x = q.x + uYaw * 0.42 + uT * 0.006; float band = abs(fract(x * 0.62) - 0.5); c = mix(c, uA, st(0.30 + w, 0.30 - w, band) * 0.85); c = mix(c, uB, st(0.13 + w, 0.13 - w, band)); c = mix(c, vec3(1.0), st(0.150 + w, 0.150 - w, band) * st(0.135 - w, 0.135 + w, band));',
  // print dots, bigger toward the bottom
  ' vec2 g = mat2(0.7071, -0.7071, 0.7071, 0.7071) * p * 34.0; float r = 0.40 * st(0.30, -0.55, p.y); float d = length(fract(g) - 0.5); float aa = 0.06; c = mix(c, uC, st(r + aa, r - aa, d) * step(0.02, r) * 0.20);',
  ' float v = length(p / vec2(max(uAsp, 0.8), 1.0)); c *= 1.0 - 0.16 * st(0.35, 0.95, v); c = mix(c, vec3(1.0), uHit * 0.16); gl_FragColor = vec4(c, 1.0); }'].join('\n');
const FLOOR_FS = ['uniform vec3 uA, uB, uC; uniform vec2 uF1, uF2, uHp; uniform float uL1, uL2, uHit; varying vec2 vP;',
  'float ln(float d, float w){ float a = fwidth(d) * 0.8; return 1.0 - smoothstep(w - a, w + a, abs(d)); }',
  'void main(){ float r = length(vP), a = fwidth(r) * 0.8; vec3 paper = vec3(0.970, 0.980, 1.0), ink = vec3(0.063, 0.078, 0.227); vec3 c = mix(paper, uA, 0.22); c = mix(c, uB, smoothstep(0.80 - a, 0.80 + a, r)); c = mix(c, ink, ln(r - 0.80, 0.008)); c = mix(c, vec3(1.0), ln(r - 0.90, 0.007));',
  ' float an = atan(vP.x, vP.y) / 6.2831853 * 40.0, tk = abs(fract(an) - 0.5); c = mix(c, vec3(1.0), smoothstep(0.90 - a, 0.90 + a, r) * step(r, 0.965) * smoothstep(0.30, 0.34, tk)); c = mix(c, uB, ln(r - 0.46 - 0.05 * uHit, 0.010) * 0.75);',
  // soft body shadow and two foot shadows, all in one flat blue
  ' float s = 0.24 * smoothstep(0.62, 0.05, length((vP - uHp) * vec2(1.0, 1.15))); s = max(s, uL1 * smoothstep(0.175, 0.055, length((vP - uF1) * vec2(1.25, 0.9)))); s = max(s, uL2 * smoothstep(0.175, 0.055, length((vP - uF2) * vec2(1.25, 0.9)))); c = mix(c, c * vec3(0.42, 0.40, 0.66), s); gl_FragColor = vec4(c, 1.0); }'].join('\n');
const SIDE_FS = 'uniform vec3 uC; varying vec3 vN; varying vec2 vUv; void main(){ vec3 ink = vec3(0.063, 0.078, 0.227); float t = smoothstep(0.02, 0.06, normalize(vN).x * 0.6 + normalize(vN).z * 0.5); vec3 c = mix(uC * 0.62, uC, t); c = mix(c, ink, step(vUv.y, 0.10)); c = mix(c, vec3(1.0), step(0.80, vUv.y) * step(vUv.y, 0.90)); gl_FragColor = vec4(c, 1.0); }';

function create(host) {
  const $ = host.$, G = {}, S = 0.58, parts = root.PFMitts ? root.PFMitts.parts : null;
  const st = G.st = { on: false, now: 100, id: '', body: false, rate: 'normal', lead: 'L', queue: [], seq: [], line: [], lit: -1, loop: false, idleAt: 0, show: 0, busy: '' };
  let scene = null, cam = null, sky = null, floor = null, side = null, star = null, C = null, map = [], runs = [], U = null, hits = 0, looks = null;
  const bodies = {}, gloves = { L: null, R: null }, view = { yaw: 0.52, to: 0.52, zoom: 1, zoomTo: 1, pitch: 0.06, safe: null, kick: 0, dir: v() }, _a = v(), _b = v();
  const name = id => { const m = MOVES[id]; return m.name || (m.t === 'straight' ? (m.side === st.lead ? 'Jab' : 'Cross') : m.t === 'hook' ? 'Hook' : 'Uppercut'); };

  function stage() {
    if (scene) return; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(34, 1, 0.1, 40); scene.add(cam);
    U = { uA: { value: new THREE.Color() }, uB: { value: new THREE.Color() }, uC: { value: new THREE.Color() }, uAsp: { value: 1 }, uYaw: { value: 0 }, uT: { value: 0 }, uHit: { value: 0 }, uF1: { value: new THREE.Vector2() }, uF2: { value: new THREE.Vector2() }, uHp: { value: new THREE.Vector2() }, uL1: { value: 0 }, uL2: { value: 0 } };
    sky = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 1.0, 1.0); }', fragmentShader: SKY_FS, depthWrite: false, depthTest: false })); sky.frustumCulled = false; sky.renderOrder = -10; scene.add(sky);
    floor = new THREE.Mesh(new THREE.CircleGeometry(1.0, 72), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec2 vP; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vP = w.xz; gl_Position = projectionMatrix * viewMatrix * w; }', fragmentShader: FLOOR_FS, extensions: { derivatives: true } })); floor.rotation.x = -Math.PI / 2; scene.add(floor);
    side = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.04, 0.13, 72, 1, true), new THREE.ShaderMaterial({ uniforms: U, vertexShader: 'varying vec3 vN; varying vec2 vUv; void main(){ vN = normalMatrix * normal; vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: SIDE_FS })); side.position.y = -0.065; scene.add(side);
    if (parts) { star = []; for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial({ uniforms: { uK: { value: 1 }, uRot: { value: 0 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color(0xffd23a) } }, vertexShader: parts.UV_VS, fragmentShader: parts.STAR_FS, transparent: true, depthWrite: false, extensions: { derivatives: true } })); q.visible = false; q.renderOrder = 6; q.t = 9; scene.add(q); star.push(q); } star.i = 0; }
  }
  function paint(id) { looks = LOOK[id] || LOOK.hana; U.uA.value.setHex(looks[0]); U.uB.value.setHex(looks[1]); U.uC.value.setHex(looks[2]); }

  /* ---- the boxers: each is loaded the first time it is picked and then kept, so switching back is instant ---- */
  function pick(id, done) {
    if (st.busy === id) return; if (id === st.id && C) { if (done) done(); return; } st.busy = id; cast();
    const use = n => { if (st.busy !== id) return; st.busy = ''; if (C) scene.remove(C.group); stop(); C = n; st.id = id; scene.add(C.group); C.group.visible = true; for (const sd of ['L', 'R']) { gloves[sd] = null; C.S.bone[(sd === 'L' ? 'Left' : 'Right') + 'Hand'].children.forEach(o => { if (o.isMesh && o.geometry.attributes.aPart) gloves[sd] = o; }); } C.southW = st.lead === 'R' ? 1 : 0; paint(id); cast(); view.kick = 1; if (done) done(); };
    const fail = () => { if (st.busy === id) { st.busy = ''; cast(); } host.toast('This boxer could not be loaded.'); if (done && !C) done(true); };
    if (bodies[id]) return use(bodies[id]);
    host.body(id, D => { const n = host.coach(id, { left: host.col.L, right: host.col.R, accent: 0xff7eb6, key: 0x9fe0ff }); n.load(err => { if (err) return fail(); n.floor(false); n.trails = true; bodies[id] = n; const old = Object.keys(bodies); if (host.lite() && old.length > 2) { const k = old.find(x => x !== id && x !== st.id); if (k) { bodies[k].group.traverse(o => { if (o.geometry) o.geometry.dispose(); if (o.material && o.material.dispose) o.material.dispose(); }); delete bodies[k]; } } use(n); }, D); }, fail);
  }

  /* ---- playing the moves ----
     Every press goes into a line and each move starts as soon as the one before has done its work. coach.js draws a move from an event and the gaps on either
     side of it; here each event sits between two silent ones, and moving those makes the way back to guard hurry up, without a jump, when something is waiting. */
  function press(id) {
    if (!st.on || !C) return; if (st.loop) loop(false); const fresh = !runs.length && !st.queue.length && st.now - st.idleAt > 1.5; if (fresh || !st.seq.length || st.watch) { st.seq = []; st.line = []; st.watch = false; }
    if (st.queue.length >= 6) return; const q = { id, low: st.body && PUNCH.test(id) }; st.seq.push(q); if (st.seq.length > 10) { st.seq.shift(); for (const r of runs) r.i--; for (const p of st.queue) p.i--; st.lit--; } st.queue.push({ q, i: st.seq.length - 1 }); strip();
  }
  function play(seq, at) { st.queue = seq.map((q, i) => ({ q, i })); if (at) st.waitTo = st.now + at; }
  function stop() { map = []; runs = []; st.queue = []; st.lit = -1; st.waitTo = 0; }
  function again() { if (!st.seq.length) return showOne(); stop0(); play(st.seq); }
  function stop0() { st.queue = []; if (st.loop) loop(false); }
  function loop(on) { st.loop = on && st.seq.length > 0; $('ymLoop').classList.toggle('on', st.loop); $('ymLoop').setAttribute('aria-pressed', st.loop); if (st.loop && !st.queue.length && !runs.some(r => r.t < 0)) play(st.seq); }
  function showOne() { stop0(); const F = st.lead, B = F === 'L' ? 'R' : 'L'; st.seq = SHOW[st.show++ % SHOW.length].split(' ').map(x => { const [m, b] = x.split('+'); return { id: m.replace('F', F).replace('B', B), low: !!b }; }); st.watch = true; strip(); play(st.seq, 0.15); }
  function start(p) {
    const m = MOVES[p.q.id], pun = PUNCH.test(p.q.id), prev = runs[runs.length - 1], live = prev && !prev.done, same = live && prev.m.side === m.side && pun && prev.pun, W = pun ? (live ? (same ? 0.31 : 0.265) : m.side === st.lead ? 0.25 : 0.28) : m.wind, T = st.now + W;
    const e = { type: m.t, hand: m.side, low: p.q.low, tag: m.tag, lead: st.lead, beatAbs: T / S }, nil = () => ({ type: 'none', hand: 'C', beatAbs: T / S }), a = nil(), b = nil(), pad = nil(), r = { e, a, b, m, pun, T, W, i: p.i, q: p.q, t: -W, ph: 0, rate: 1, done: false, hit: false };
    a.beatAbs = (T - (pun ? clamp(W * 3.125, 0.35, 1) * 0.40 / 0.85 : W / 0.62)) / S; b.beatAbs = (T + 0.9) / S;      // never more than a second ahead: coach.js stops reading the list there
    st.flip = !st.flip; if (st.flip) map.push(a, e, b, pad); else map.push(pad, a, e, b);      // coach.js sends every other weave the other way, by its place in the list
    if (live) prev.rate = clamp(prev.left / Math.max(0.05, W - 0.02), 1, 3.2);      // the last one hurries home in time
    runs.push(r); st.lit = p.i; strip(true); if (pun) host.music.sfxWhoosh(0.7, m.side);
  }
  function advance(dt) {
    st.now += dt; const prev = runs[runs.length - 1];
    for (const r of runs) { r.t = st.now - r.T; if (r.t < 0) { r.left = 1; continue; } if (!r.hit) { r.hit = true; land(r); }
      // ph runs 0..1 from the landing to back on guard, at the move's own speed or faster; the silent event behind it is placed to match
      const own = r.pun ? 0.48 : ownPost(r); r.ph += (r.t - (r.lt || 0)) / own * r.rate; r.lt = r.t; r.left = Math.max(0, (1 - r.ph) * own); if (r.ph >= 1) r.done = true;
      const full = r.t > 0.004 ? r.t / Math.max(r.ph, 1e-4) : own; r.b.beatAbs = (r.T + (r.pun ? clamp(full / 0.48, 0.3, 1) * 0.60 / 0.85 : Math.min(full, own) / 0.62)) / S; }
    if (st.queue.length && st.now >= (st.waitTo || 0) && (!prev || prev.done || (prev.t >= (prev.pun ? 0.055 : prev.m.cut)))) start(st.queue.shift());
    if (runs.length && !st.queue.length && runs[runs.length - 1].done) { st.idleAt = st.now; if (st.lit !== -1) { st.lit = -1; strip(true); } if (st.loop) play(st.seq, 0.42); if (runs.length > 1) runs = runs.slice(-1); else if (!st.loop) runs = []; }
    while (runs.length > 6) runs.shift(); while (map.length > 48) map.splice(0, 8);
  }
  function ownPost(r) { const nm = C.moveName(r.e, r.e.lead), m = C.book.moves[nm]; return m ? m.post : 0.36; }
  function land(r) {
    if (r.pun) { host.music.sfxMitt('GREAT', { hand: r.m.side, type: r.m.t }); hits++; view.kick = Math.max(view.kick, 0.55); U.uHit.value = 1; const sd = C.mirror ? (r.m.side === 'L' ? 'R' : 'L') : r.m.side, g = gloves[sd];
      if (g && star && !host.calm()) { const q = star[star.i = (star.i + 1) % star.length]; g.getWorldPosition(_a); q.position.copy(_a); q.t = 0; q.g = g; q.material.uniforms.uRot.value = Math.random() * 6; q.material.uniforms.uSeed.value = Math.random() * 9; q.material.uniforms.uCol.value.set(host.col[r.m.side]).lerp(new THREE.Color(0xffd23a), 0.55); } host.buzz(12); }
    else host.music.sfxWhoosh(r.m.t === 'block' ? 1.2 : 2.2, null);
  }

  /* ---- the screen ---- */
  const cast = () => { $('ymCast').innerHTML = host.cast.map(c => '<button role="option" data-c="' + c.id + '" aria-selected="' + (c.id === (st.busy || st.id)) + '" class="' + (c.id === (st.busy || st.id) ? 'on' : '') + (c.id === st.busy ? ' busy' : '') + '"><img alt="" src="' + c.img + '"><b>' + c.name + '</b></button>').join(''); };
  function strip(litOnly) {
    const el = $('ymSeq'); if (!litOnly) { el.innerHTML = st.seq.length ? st.seq.map(q => { const m = MOVES[q.id]; return '<i class="' + (PUNCH.test(q.id) ? m.side : 'mv') + '">' + (/^[hu]/.test(q.id) ? '<s>' + (m.side === 'L' ? 'Left' : 'Right') + '</s>' : '') + name(q.id) + (m.sub && m.sub !== 'both' ? ' ' + m.sub : '') + (q.low ? ' <s>body</s>' : '') + '</i>'; }).join('') : '<em>Press a move, or a few in a row</em>'; }
    [...el.children].forEach((c, i) => c.classList.toggle('cur', i === st.lit)); const c = el.children[st.lit < 0 ? (st.queue.length ? 0 : st.seq.length - 1) : st.lit]; if (c && c.offsetLeft !== undefined) el.scrollLeft = c.offsetLeft - el.clientWidth / 2 + c.offsetWidth / 2;
    $('ymAgain').disabled = $('ymLoop').disabled = !st.seq.length;
  }
  function pads() {
    for (const k of ['l', 'm', 'r']) $('ym' + k.toUpperCase()).innerHTML = LAYOUT[k].map(id => { const m = MOVES[id], pun = PUNCH.test(id), kk = { arrowup: '↑', arrowdown: '↓', arrowleft: '←', arrowright: '→' }[m.key] || m.key; return '<button data-m="' + id + '" class="' + (pun ? m.side : /^s[ib]$/.test(id) ? 'ft' : 'mv') + '">' + host.glyph(pun ? m.t : m.t === 'block' ? 'guard' : 'duck', id) + '<span><b>' + name(id) + '</b>' + (pun ? '<s>' + (m.side === 'L' ? 'left' : 'right') + (st.body ? ' body' : '') + '</s>' : m.sub ? '<s>' + m.sub + '</s>' : '') + '</span><kbd>' + kk + '</kbd></button>'; }).join('');
  }
  const segs = () => { $('ymBody').querySelectorAll('button').forEach(b => b.classList.toggle('on', (b.dataset.v === '1') === st.body)); $('ymRate').querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.v === st.rate)); };
  const flash = id => { const b = document.querySelector('#ymPad [data-m="' + id + '"]'); if (b) { b.classList.remove('dn'); void b.offsetWidth; b.classList.add('dn'); clearTimeout(b._t); b._t = setTimeout(() => b.classList.remove('dn'), 130); } };
  let wired = false;
  function wire() {
    if (wired) return; wired = true;
    // pointerdown, so the boxer starts the moment a finger lands, and two thumbs can work at once; click stays for keyboards and screen readers
    $('ymPad').addEventListener('pointerdown', e => { const b = e.target.closest('[data-m]'); if (!b) return; e.preventDefault(); host.wake(); flash(b.dataset.m); press(b.dataset.m); });
    $('ymPad').addEventListener('click', e => { const b = e.target.closest('[data-m]'); if (b && e.detail === 0) { host.wake(); flash(b.dataset.m); press(b.dataset.m); } }); $('ymPad').addEventListener('contextmenu', e => e.preventDefault());
    $('ymCast').addEventListener('click', e => { const b = e.target.closest('[data-c]'); if (b) { host.wake(); const id = b.dataset.c; pick(id, () => host.chose(id)); } });
    $('ymBody').addEventListener('click', e => { const b = e.target.closest('button'); if (b) body(b.dataset.v === '1'); }); $('ymRate').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { st.rate = b.dataset.v; segs(); } });
    $('ymSwap').addEventListener('click', swap); $('ymAgain').addEventListener('click', again); $('ymLoop').addEventListener('click', () => loop(!st.loop)); $('ymShow').addEventListener('click', showOne); $('ymBack').addEventListener('click', () => G.close());
    // drag to turn the boxer, pinch or scroll to come closer, double tap to face front again
    const el = $('ymView'), P = new Map(); let gap = 0, last = 0, moved = 0;
    el.addEventListener('pointerdown', e => { P.set(e.pointerId, [e.clientX, e.clientY]); try { el.setPointerCapture(e.pointerId); } catch (x) { /* ignore */ } gap = 0; moved = 0; $('ymHint').classList.add('gone'); });
    el.addEventListener('pointermove', e => { const p = P.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); if (P.size === 1) { view.to -= dx * 0.0085; view.pitch = clamp(view.pitch + dy * 0.003, -0.03, 0.55); } else { const q = [...P.values()], g = Math.hypot(q[0][0] - q[1][0], q[0][1] - q[1][1]); if (gap) view.zoomTo = clamp(view.zoomTo * g / gap, 0.9, 2.2); gap = g; } });
    const up = e => { if (!P.delete(e.pointerId)) return; gap = 0; const t = performance.now(); if (moved < 8) { if (t - last < 320) { view.to = Math.round((view.to - 0.52) / (Math.PI * 2)) * Math.PI * 2 + 0.52; view.pitch = 0.06; view.zoomTo = 1; } last = t; } }; el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    for (const t of ['touchstart', 'touchmove']) el.addEventListener(t, e => e.preventDefault(), { passive: false });      // a drag is not a scroll: otherwise the browser swallows the next tap
    el.addEventListener('wheel', e => { e.preventDefault(); view.zoomTo = clamp(view.zoomTo * Math.exp(-e.deltaY * 0.0012), 0.9, 2.2); }, { passive: false }); root.addEventListener('resize', () => { view.safe = null; });
  }
  function body(on) { st.body = on; segs(); pads(); }
  function swap() { st.lead = st.lead === 'L' ? 'R' : 'L'; pads(); strip(); }
  G.key = (k, e) => { if (!st.on) return false; const id = Object.keys(MOVES).find(x => MOVES[x].key === k); if (id) { e.preventDefault(); if (!e.repeat) { flash(id); press(id); } return true; } if (e.repeat) return false; if (k === 'b') body(!st.body); else if (k === ' ' && !(e.target && e.target.tagName === 'BUTTON')) { e.preventDefault(); again(); } else if (/^[1-9]$/.test(k) && host.cast[k - 1]) { const c = host.cast[k - 1].id; pick(c, () => host.chose(c)); } else return false; return true; };
  // the space left between the boxer picker and the buttons: the camera frames the figure inside it, whatever the screen
  function safe(h) { const a = $('ymCast').getBoundingClientRect().bottom, b = $('ymBar').getBoundingClientRect().top; return { a: a + 6, b: Math.max(a + 120, b - (h < 560 ? 12 : 26)), h }; }

  G.open = function (id, lead) { stage(); wire(); st.lead = lead; st.body = false; st.seq = []; st.loop = false; Object.assign(view, { yaw: 0.52, to: 0.52, zoom: 1, zoomTo: 1, pitch: 0.06, safe: null }); pads(); segs(); strip(); loop(false); host.fade(() => pick(id, err => { if (err) return host.quit(); st.on = true; $('ymHint').classList.remove('gone'); host.enter(); })); };
  G.close = function () { if (!st.on) return; st.on = false; stop(); st.loop = false; host.quit(); };
  G.press = press; G.pick = pick; G.again = again; G.showOne = showOne; G.swap = swap; G.body = body; G.loop = loop; G.rate = r => { st.rate = r; segs(); }; G.MOVES = MOVES;
  G.frame = function (dt, tp) {
    if (!scene || !C) return; const w = root.innerWidth || 1280, h = root.innerHeight || 720, k = RATE[st.rate], sdt = dt * k; if (!G.hold) advance(sdt);
    C.visible = true; C.update({ now: st.now, dt: Math.max(sdt, 0.0005), beatNow: st.now / S, spb: S, map, lead: st.lead, early: 0, passT: 0, rest: false, bounce: st.rate === 'slow' ? 0.8 : 1, camPos: cam.position });
    if (!view.safe || view.safe.h !== h) view.safe = safe(h); const s = view.safe, e = 1 - Math.exp(-dt * 9); view.yaw += (view.to - view.yaw) * e; view.zoom += (view.zoomTo - view.zoom) * e; view.kick *= Math.exp(-dt * 9);
    // far enough back that arms keep a natural length on the screen; the lens does the rest
    const D = 3.7, tall = 1.86 / view.zoom, room = (s.b - s.a) / h, fov = Math.atan(tall / (2 * D * room)) * 360 / Math.PI, cy = 0.86 + (view.zoom - 1) * 0.36; if (cam.fov !== fov || cam.aspect !== w / h) { cam.fov = fov; cam.aspect = w / h; }
    const kick = host.calm() ? 0 : view.kick; cam.position.set(Math.sin(view.yaw) * Math.cos(view.pitch) * D, cy + Math.sin(view.pitch) * D, Math.cos(view.yaw) * Math.cos(view.pitch) * D); cam.position.multiplyScalar(1); cam.lookAt(_b.set(0, cy, 0)); cam.translateZ(-0.05 * kick); cam.setViewOffset(w, h, 0, h / 2 - (s.a + s.b) / 2, w, h); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
    { const P = C.S.pos; U.uHp.value.set(P.Hips.x, P.Hips.z); [['Left', U.uF1, U.uL1], ['Right', U.uF2, U.uL2]].forEach(([n, f, l]) => { const b = C.S.bone[n + 'ToeBase'].getWorldPosition(_a), q = C.S.bone[n + 'Foot'].getWorldPosition(_b); f.value.set(q.x * 0.45 + b.x * 0.55, q.z * 0.45 + b.z * 0.55); l.value = 0.62 * (1 - 0.65 * clamp((b.y - 0.02) / 0.10, 0, 1)); }); }
    U.uAsp.value = w / h; U.uYaw.value = view.yaw; U.uT.value = host.calm() ? 0 : tp; U.uHit.value *= Math.exp(-dt * 8);
    if (star) for (const q of star) { q.t += sdt; const u = q.t / 0.17; q.visible = u < 1 && !!q.g; if (!q.visible) continue; q.material.uniforms.uK.value = u; q.scale.setScalar(0.46); q.quaternion.copy(cam.quaternion); if (u < 0.35) q.g.getWorldPosition(q.position); _a.subVectors(cam.position, q.position).normalize(); q.renderOrder = 6; }
    if (!G.noDraw) host.renderer().render(scene, cam);      // noDraw: the motion checks step it without a picture
  };
  Object.defineProperty(G, 'C', { get: () => C }); Object.defineProperty(G, 'cam', { get: () => cam }); Object.defineProperty(G, 'runs', { get: () => runs }); Object.defineProperty(G, 'hits', { get: () => hits }); G.view = view;
  return G;
}
root.PFYourMove = { create, MOVES, SHOW, RATE };
})(typeof window !== 'undefined' ? window : globalThis);
