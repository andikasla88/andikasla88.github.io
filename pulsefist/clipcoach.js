/* clipcoach.js — boxers who move by recorded clips instead of by the poses in coach.js. The clips are Yuki's (moves_yuki.js): her guard, six punches and four body
   punches, played as they are in her own file, a touch slower (SPEED) and with a calmer bounce (BOUNCE). The beat only decides when each one starts. Her file has no
   duck, block or step, so for those (and only those) her guard is carried down, across or back with the feet kept where they stand.
   Two kinds of boxer use them: Yuki, on her own body, and any boxer whose line in cast.js says moves: "yuki". Those keep their body, face, gloves and drawing from
   coach.js, and every joint is turned the way hers turns; the legs are then set to their own length so both feet stay planted. coach.js itself is not changed:
   a boxer without that line (Hana), and everyone when holding pads, still moves by it. Exposes window.PFClipCoach = { create(opts), MOVES }. */
(function (root) {
'use strict';
const THREE = root.THREE; if (!THREE || !root.PFCoach) { root.PFClipCoach = null; return; }
const V3 = THREE.Vector3, QT = THREE.Quaternion, v = (x, y, z) => new V3(x || 0, y || 0, z || 0), clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const PUNCH = /^(jab|cross|lhook|rhook|lupper|rupper)/, SIZE = 1.06;
const SPEED = 0.95, BOUNCE = 0.45;      // how fast the punches run and how high the guard bounces, against her own file (1 = as recorded)

/* ---- the moves her file does not have: [dx, dy, dz, bend forward, tip sideways, turn, chin, left hand up, right hand up, front foot, back foot]. +x is her front-hand side, metres and radians ---- */
const Z = o => { const a = new Float32Array(41); if (o) Object.keys(o).forEach(k => { a[{ x: 0, y: 1, z: 2, bend: 3, tip: 4, turn: 5, chin: 6, L: 7, R: 8, ff: 9, bf: 10 }[k]] = o[k]; }); return a; };
const mk = (t, hit, load, follow) => ({ pre: t[0], snap: t[1], fol: t[2], post: t[3], load: Z(load || hit), hit: Z(hit), follow: Z(follow || hit) });
const MOVES = {
  duck: mk([0.30, 0.02, 0.12, 0.36], { y: -0.21, bend: 0.20, chin: -0.16 }), duckF: mk([0.32, 0.02, 0.12, 0.38], { x: 0.17, y: -0.19, z: 0.03, bend: 0.16, tip: 0.36, chin: -0.10 }), duckB: mk([0.32, 0.02, 0.12, 0.38], { x: -0.17, y: -0.19, z: -0.02, bend: 0.16, tip: -0.34, chin: -0.10 }),
  weave: mk([0.30, 0.17, 0.19, 0.30], { y: -0.27, z: 0.02, bend: 0.32, chin: -0.20 }, { x: 0.12, y: -0.14, bend: 0.18, tip: 0.18 }, { x: -0.13, y: -0.14, bend: 0.18, tip: -0.18 }),
  block: mk([0.24, 0.02, 0.16, 0.30], { y: -0.05, bend: 0.06, chin: 0.10, L: 1, R: 1 }), blockF: mk([0.26, 0.02, 0.18, 0.30], { y: -0.04, turn: -0.10, chin: 0.06, L: 1 }), blockB: mk([0.26, 0.02, 0.18, 0.30], { y: -0.04, turn: 0.12, chin: 0.06, R: 1 }),
  sway: mk([0.26, 0.02, 0.14, 0.34], { x: -0.02, y: -0.02, z: -0.10, bend: -0.34, chin: 0.22 }),
  stepIn: mk([0.30, 0.15, 0.22, 0.42], { z: 0.25, ff: 0.27, bf: 0.25 }, { z: 0.13, ff: 0.27 }), stepBack: mk([0.30, 0.15, 0.22, 0.42], { z: -0.27, ff: -0.25, bf: -0.27 }, { z: -0.14, bf: -0.27 })
};
for (const n of ['jab', 'cross', 'lhook', 'rhook', 'lupper', 'rupper']) { MOVES[n] = { post: 0.48 }; MOVES[n + '_low'] = { post: 0.48 }; }
const LOW = [-0.105, 0.30];      // a body shot she has no clip for (an uppercut) is the same punch from bent knees: hips down, trunk forward

/* ---- drawn like the others: two flat tones, a thin rim in the world's colours, an ink line ---- */
const VS = ['#include <common>', '#include <skinning_pars_vertex>', 'attribute vec4 _rgbk; varying vec3 vN; varying vec3 vV; varying vec4 vC; varying vec2 vT;',
  'void main(){ vC = _rgbk; vT = uv;', '#include <beginnormal_vertex>', '#include <skinbase_vertex>', '#include <skinnormal_vertex>', '#include <defaultnormal_vertex>', '#include <begin_vertex>', '#include <skinning_vertex>', '#include <project_vertex>', 'vN = normalize(transformedNormal); vV = normalize(-mvPosition.xyz);',
  '#ifdef INK', 'float k = floor(_rgbk.w * 12.75 + 0.5), iw = clamp(-mvPosition.z * 0.00072, 0.0010, 0.0046) * (k == 6.0 ? 0.0 : k == 2.0 ? 0.55 : k == 1.0 ? 0.8 : 1.0); mvPosition.xyz -= vN * iw;', '#endif', 'gl_Position = projectionMatrix * mvPosition; }'].join('\n');
const FS = ['uniform vec3 uKey, uAcc, uGL, uGR; uniform float uLit, uBeat, uHL, uHR; uniform sampler2D uTex; varying vec3 vN; varying vec3 vV; varying vec4 vC; varying vec2 vT; float ss(float a, float b, float x){ return smoothstep(a, b, x); }',
  'void main(){ vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 V = normalize(vV); const vec3 L1 = vec3(0.4210, 0.6215, 0.6616); float d = dot(n, L1), nv = clamp(dot(n, V), 0.0, 1.0), g = max(dot(n, normalize(L1 + V)), 0.0); vec3 rim = mix(uKey, uAcc, ss(-0.55, 0.55, n.x)), c;',
  '#ifdef FACE', ' c = texture2D(uTex, vT).rgb; c *= mix(vec3(0.900, 0.735, 0.735), vec3(1.0), ss(-0.20, -0.13, d)); c += rim * ss(0.78, 0.84, 1.0 - nv) * 0.06;',
  '#else', ' float k = floor(vC.w * 12.75 + 0.5); vec3 alb = vC.rgb, sh = vec3(0.68, 0.60, 0.76); float gl = 0.0, hit = 0.0;',
  '  if (k == 1.0) sh = vec3(0.900, 0.735, 0.735); else if (k == 2.0) { sh = vec3(0.62, 0.56, 0.70); alb *= 1.12; gl = 0.10; } else if (k == 3.0) { alb = alb * 1.15 + 0.03; gl = 0.10; } else if (k == 4.0 || k == 5.0) { alb = k == 4.0 ? uGL : uGR; hit = k == 4.0 ? uHL : uHR; gl = 0.35; } else alb = alb * 1.04 + 0.015;',
  '  float t = ss(0.02, 0.075, d); c = mix(alb * sh, alb, t); c += ss(0.955, 0.970, g) * gl * (0.25 + alb) * t; float rm = ss(0.76, 0.82, 1.0 - nv) * ss(0.15, 0.35, n.y * 0.6 + abs(n.x) * 0.6); c += rim * (0.13 + 0.12 * uBeat) * rm * (vec3(1.0) - c * 0.75); c = mix(c, c * 1.30 + alb * 0.22 + 0.10, hit * 0.6);', '#endif', ' gl_FragColor = vec4(c * uLit, 1.0); }'].join('\n');
const INK_FS = 'uniform float uLit; varying vec4 vC; void main(){ vec3 c = vC.rgb; float k = floor(vC.w * 12.75 + 0.5); vec3 i = k == 1.0 ? vec3(0.42, 0.20, 0.19) : c * 0.28 + vec3(0.02, 0.015, 0.04); gl_FragColor = vec4(i * uLit, 1.0); }';

const bytes = s => { const b = atob(s), u = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) u[i] = b.charCodeAt(i); return u.buffer; };
const _q = new QT(), _q2 = new QT(), _q3 = new QT(), _a = v(), _b = v(), _c = v(), _d = v(), _e = v(), _f = v(), _o = new Float32Array(41), _sum = new Float32Array(41), AX = v(1, 0, 0), AY = v(0, 1, 0), AZ = v(0, 0, 1);

/* ================================================================== her movement, on her own skeleton: numbers only, nothing drawn */
const DATA = {};
function decode(key) {      // the clips are unpacked once and shared by every boxer who uses them
  if (DATA[key]) return DATA[key]; const m = (root.PF_MOVES || {})[key]; if (!m) throw new Error('moves missing: ' + key); const s = new Int16Array(bytes(m.q)), KQ = new Float32Array(s.length); for (let i = 0; i < s.length; i++) KQ[i] = s[i] / 32767;
  const KP = new Float32Array(bytes(m.p)), B = m.bones.length, c = m.clips.idle, mq = new Float32Array(B * 4), mp = v();      // the middle of the guard: the bounce is measured from here
  for (let f = 0; f < c.n - 1; f++) { const a = (c.at + f) * B * 4; for (let k = 0; k < B; k++) { const x = k * 4; let d = 0; for (let e = 0; e < 4; e++) d += KQ[a + x + e] * KQ[c.at * B * 4 + x + e]; for (let e = 0; e < 4; e++) mq[x + e] += KQ[a + x + e] * (d < 0 ? -1 : 1); } mp.x += KP[(c.at + f) * 3]; mp.y += KP[(c.at + f) * 3 + 1]; mp.z += KP[(c.at + f) * 3 + 2]; }
  for (let k = 0; k < B; k++) { const x = k * 4, l = Math.hypot(mq[x], mq[x + 1], mq[x + 2], mq[x + 3]); for (let e = 0; e < 4; e++) mq[x + e] /= l; } mp.multiplyScalar(1 / (c.n - 1));
  return DATA[key] = { B, names: m.bones, par: m.par, clips: m.clips, KQ, KP, mq, mp, restT: m.restT.map(a => v(a[0], a[1], a[2])), restQ: m.restQ.map(a => new QT(a[0], a[1], a[2], a[3])), sole: m.sole, trainer: m.trainer };
}
function motion(key) {
  const D = decode(key), B = D.B, names = D.names, par = D.par, clips = D.clips, KQ = D.KQ, KP = D.KP, restT = D.restT, ix = {}; names.forEach((n, i) => { ix[n] = i; });
  const LQ = new Float32Array(B * 4), WQ = names.map(() => new QT()), WP = names.map(() => v()), cq = new Float32Array(B * 4), iq = new Float32Array(B * 4), cp = v(), pp = v(), ip = v(), foot = { L: v(), R: v() }, tgt = v(), fq = { L: [new QT(), new QT()], R: [new QT(), new QT()] };
  const M = { D, ix, LQ, WQ, WP, pp, restT, ring: { L: 0, R: 0 }, act: { L: 0, R: 0 }, landed: null };
  function sample(name, sec, q, p) {      // one clip at a moment, between its two nearest pictures
    const c = clips[name], f = clamp(sec * 60, 0, c.n - 1), i = Math.min(f | 0, c.n - 2), u = f - i, a = (c.at + i) * B * 4, b = a + B * 4;
    for (let k = 0; k < B; k++) { const x = k * 4, d = KQ[a + x] * KQ[b + x] + KQ[a + x + 1] * KQ[b + x + 1] + KQ[a + x + 2] * KQ[b + x + 2] + KQ[a + x + 3] * KQ[b + x + 3], s = d < 0 ? -u : u; let l = 0; for (let m = 0; m < 4; m++) { const z = KQ[a + x + m] * (1 - u) + KQ[b + x + m] * s; q[x + m] = z; l += z * z; } l = 1 / Math.sqrt(l); for (let m = 0; m < 4; m++) q[x + m] *= l; }
    const m = (c.at + i) * 3; p.set(KP[m] + (KP[m + 3] - KP[m]) * u, KP[m + 1] + (KP[m + 4] - KP[m + 1]) * u, KP[m + 2] + (KP[m + 5] - KP[m + 2]) * u);
  }
  function mix(q, r, w) { for (let k = 0; k < B; k++) { const x = k * 4, d = q[x] * r[x] + q[x + 1] * r[x + 1] + q[x + 2] * r[x + 2] + q[x + 3] * r[x + 3], s = d < 0 ? -w : w; let l = 0; for (let m = 0; m < 4; m++) { const z = q[x + m] * (1 - w) + r[x + m] * s; q[x + m] = z; l += z * z; } l = 1 / Math.sqrt(l); for (let m = 0; m < 4; m++) q[x + m] *= l; } }
  function fk() { for (let k = 0; k < B; k++) { const p = par[k], x = k * 4; _q.set(LQ[x], LQ[x + 1], LQ[x + 2], LQ[x + 3]); if (p < 0) { WQ[k].copy(_q); WP[k].copy(pp); } else { WQ[k].copy(WQ[p]).multiply(_q); WP[k].copy(restT[k]).applyQuaternion(WQ[p]).add(WP[p]); } } }
  function setW(k, q) { const p = par[k]; if (p < 0) _q3.copy(q); else _q3.copy(WQ[p]).invert().multiply(q); WQ[k].copy(q); const x = k * 4; LQ[x] = _q3.x; LQ[x + 1] = _q3.y; LQ[x + 2] = _q3.z; LQ[x + 3] = _q3.w; }
  function turn(n, q) { const k = ix[n]; setW(k, _q2.copy(q).multiply(WQ[k])); }
  // bend one limb so its end sits at T; the joint keeps bending the way it already does. rot: keep the end turned as it was
  function limb(na, nb, nc, T, rot, pole, pw) {
    const a = ix[na], b = ix[nb], c = ix[nc], A = WP[a], K = WP[b], E = WP[c], la = A.distanceTo(K), lb = K.distanceTo(E), end = WQ[c].clone(), q0 = WQ[b].clone(); _a.subVectors(T, A); let L = _a.length(); const M = clamp(L, Math.abs(la - lb) + 0.02, (la + lb) * 0.997); _a.multiplyScalar(1 / Math.max(L, 1e-5)); L = M;
    _b.subVectors(K, A); _c.copy(_b).addScaledVector(_a, -_b.dot(_a)); if (pole) { _c.normalize(); _d.copy(pole).addScaledVector(_a, -pole.dot(_a)).normalize(); _c.lerp(_d, pw); } if (_c.lengthSq() < 1e-6) _c.set(0, 0, 1); _c.normalize(); const cs = clamp((la * la + L * L - lb * lb) / (2 * la * L), -1, 1); _d.copy(_a).multiplyScalar(la * cs).addScaledVector(_c, la * Math.sqrt(1 - cs * cs));      // the new knee or elbow, from the hip or shoulder
    const r1 = new QT().setFromUnitVectors(_b.normalize(), _e.copy(_d).normalize()); _e.subVectors(E, K).normalize().applyQuaternion(r1); _f.copy(_a).multiplyScalar(L).sub(_d).normalize(); const r2 = new QT().setFromUnitVectors(_e, _f);
    setW(a, _q2.copy(r1).multiply(WQ[a])); setW(b, _q2.copy(r2).multiply(r1).multiply(q0)); if (rot) setW(c, end); fk();
  }
  function carry(P) {      // P: how far the guard is carried, in the terms of MOVES
    fk(); for (const s of ['L', 'R']) foot[s].copy(WP[ix['foot.' + s]]); const tq_ = { L: WQ[ix['toe.L']].clone(), R: WQ[ix['toe.R']].clone() };
    pp.x += P[0]; pp.y += P[1]; pp.z += P[2]; fk(); const share = (n, k) => { _q.setFromAxisAngle(AZ, -P[4] * k).multiply(new QT().setFromAxisAngle(AY, P[5] * k)).multiply(new QT().setFromAxisAngle(AX, P[3] * k)); turn(n, _q.clone()); fk(); };
    if (P[3] || P[4] || P[5]) { share('hips', 0.25); share('spine', 0.35); share('chest', 0.40); turn('head', new QT().setFromAxisAngle(AZ, P[4] * 0.55).multiply(new QT().setFromAxisAngle(AX, P[6] - P[3] * 0.35))); fk(); } else if (P[6]) { turn('head', new QT().setFromAxisAngle(AX, P[6])); fk(); }
    const lift = (s, d) => { tgt.copy(foot[s]); tgt.z += d; tgt.y += Math.sin(Math.PI * clamp(Math.abs(d) / 0.27, 0, 1)) * 0.035; return tgt; }; limb('thigh.L', 'shin.L', 'foot.L', lift('L', P[9]), true); limb('thigh.R', 'shin.R', 'foot.R', lift('R', P[10]), true); setW(ix['toe.L'], tq_.L); setW(ix['toe.R'], tq_.R); fk();
    // a guarding hand goes up beside the temple, elbow down in front of the ribs
    for (const [s, w, sg] of [['L', P[7], 1], ['R', P[8], -1]]) if (w > 0.01) { const H = WP[ix.head]; _e.copy(WP[ix['hand.' + s]]); tgt.set(H.x + sg * 0.085, H.y - 0.008, H.z + 0.225); tgt.lerpVectors(_e, tgt, w); limb('upper_arm.' + s, 'forearm.' + s, 'hand.' + s, tgt.clone(), false, new V3(sg * 0.25, -1, 0), w); }
  }
  // one moment of it. ctx is what coach.js is given; moveName says what an event is called. Afterwards LQ and pp hold the pose, WQ and WP the same in space
  M.step = function (ctx, moveName) {
    const spb = ctx.spb || 0.5, bn = ctx.beatNow || 0, map = ctx.map || [];
    // the guard clip bounces in time: one round of it every beat, or every two when the song is quick. Part of the bounce is taken out, and the feet stay where they were
    { const n = Math.max(1, Math.round(clips.idle.n / 60 / spb)), ph = ((bn / n) % 1 + 1) % 1, a = BOUNCE * (ctx.bounce === undefined ? 1 : ctx.bounce) * (ctx.beats === false ? 0.2 : 1); sample('idle', ph * (clips.idle.n - 1) / 60, LQ, pp); fk();
      for (const s of ['L', 'R']) { foot[s].copy(WP[ix['foot.' + s]]); fq[s][0].copy(WQ[ix['foot.' + s]]); fq[s][1].copy(WQ[ix['toe.' + s]]); } iq.set(LQ); ip.copy(pp); LQ.set(D.mq); mix(LQ, iq, a); pp.lerpVectors(D.mp, ip, a); fk();
      for (const s of ['L', 'R']) { limb('thigh.' + s, 'shin.' + s, 'foot.' + s, tgt.copy(foot[s]), false); setW(ix['foot.' + s], fq[s][0]); setW(ix['toe.' + s], fq[s][1]); } }
    let lo = 0, hi = map.length; const from = bn - 1.4 / spb; while (lo < hi) { const m = (lo + hi) >> 1; if (map[m].beatAbs < from) lo = m + 1; else hi = m; } _sum.fill(0); let any = false, prev = 0; const ring = M.ring, act = M.act; ring.L = ring.R = act.L = act.R = 0; M.landed = null;
    for (let i = lo; i < map.length; i++) {
      const e = map[i]; let t = (bn - e.beatAbs) * spb; if (t < -1.0) break; const lead = e.lead || ctx.lead || 'L', name = moveName(e, lead); if (!name || !MOVES[name]) continue; const pun = PUNCH.test(name); if (pun || /^block/.test(name)) t += ctx.early || 0;
      let gp = i > 0 ? (e.beatAbs - map[i - 1].beatAbs) * spb : 9, gn = i < map.length - 1 ? (map[i + 1].beatAbs - e.beatAbs) * spb : 9; if (gp < 1e-3) gp = 9; if (gn < 1e-3) gn = 9;
      if (pun) {
        const own = !!clips[name], low = !own && /_low$/.test(name), k = low ? name.slice(0, -4) : name, c = clips[k], th = c.hit / 60, tail = (c.n - 1) / 60 - th, P = Math.min(th / SPEED, 0.68 * gp), Q = tail / SPEED; if (t <= -P || t >= Q) continue;      // her own speed; only the way out is hurried, when the last punch was a moment ago
        sample(k, t < 0 ? th + t * th / P : th + t * tail / Q, cq, cp); const w = smooth((t + P) / (Math.min(0.08, P * 0.6) * (1 - prev) + P * 0.92 * prev)) * (1 - smooth((t - Q + 0.13) / 0.13)); prev = Math.max(prev * (1 - w), w); mix(LQ, cq, w); pp.lerp(cp, w);      // straight out of the guard she is on her clip at once; out of another punch the two run into each other
        if (low) { const lw = smooth((t + P) / (P * 0.8)) * (1 - smooth((t - Q * 0.25) / (Q * 0.7))); _sum[1] += LOW[0] * lw * (/^r|cross/.test(k) ? 0.75 : 1); _sum[3] += LOW[1] * lw; _sum[6] -= 0.18 * lw; any = true; }
        const h = /^(jab|lhook|lupper)/.test(k) ? 'L' : 'R', o = h === 'L' ? 'R' : 'L'; act[o] *= 1 - w; act[h] = Math.max(act[h], w); if (t >= 0 && t < 0.12) { ring[h] = 1; M.landed = e.hand; }
      } else {
        const ahead = /duck|weave|sway/.test(name) ? Math.min(ctx.passT || 0, 0.5) : 0, m = MOVES[name], mm = ahead ? Object.assign({}, m, { fol: m.fol + ahead, post: m.post + ahead }) : m, w = root.PFCoach.evalMove(mm, t + ahead, Math.max(0.05, gp - ahead), gn + ahead, _o); if (w <= 0) continue;
        if (name === 'weave' && (i & 1)) { _o[0] = -_o[0]; _o[4] = -_o[4]; } for (let k = 0; k < 11; k++) _sum[k] += _o[k] * w; any = true;
      }
    }
    if (any) carry(_sum); else fk();
  };
  return M;
}

/* ================================================================== the same movement on another boxer's body */
const PARENT = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck' }, FROM = { Hips: ['hips'], Spine: ['spine'], Spine1: ['spine', 'chest', 0.5], Spine2: ['chest'], Neck: ['neck'], Head: ['head'] };
for (const [S, s] of [['Left', 'L'], ['Right', 'R']]) {
  Object.assign(PARENT, { [S + 'Shoulder']: 'Spine2', [S + 'Arm']: S + 'Shoulder', [S + 'ForeArm']: S + 'Arm', [S + 'Hand']: S + 'ForeArm', [S + 'UpLeg']: 'Hips', [S + 'Leg']: S + 'UpLeg', [S + 'Foot']: S + 'Leg', [S + 'ToeBase']: S + 'Foot' });
  Object.assign(FROM, { [S + 'Shoulder']: ['shoulder.' + s], [S + 'Arm']: ['upper_arm.' + s], [S + 'ForeArm']: ['forearm.' + s, 'forearm_twist.' + s, 0.5], [S + 'Hand']: ['hand.' + s], [S + 'UpLeg']: ['thigh.' + s], [S + 'Leg']: ['shin.' + s], [S + 'Foot']: ['foot.' + s], [S + 'ToeBase']: ['toe.' + s] });
}
const NAMES = Object.keys(FROM), other = n => /Left/.test(n) ? n.replace('Left', 'Right') : n.replace('Right', 'Left'), over2 = n => n.endsWith('.L') ? n.slice(0, -1) + 'R' : n.endsWith('.R') ? n.slice(0, -1) + 'L' : n;
function wear(C, key) {      // C: a loaded coach.js coach. From here on its pose comes from the clips; its body, face, gloves, trails and floor stay coach.js's
  const M = motion(key), D = M.D, S = C.S, ix = M.ix, build0 = C.build, solve0 = S.solve, book0 = C.book, inv = D.restQ.map(q => q.clone().invert()), base = {}, T = S.restP, legF = S.len.th + S.len.sh;
  const yl = n => D.restT[ix[n]].length(), r = legF / (yl('shin.L') + yl('foot.L')), kS = legF / D.trainer.leg, yHip = (() => { let y = 0; for (let k = ix.hips; k >= 0; k = D.par[k]) y += D.restT[k].y; return y; })();
  // the other rig rests with its arms straight out, hers with the arms half down: this is the turn between the two, so that afterwards both skeletons turn alike
  const frame = d => { const y = d.clone().normalize(), x = v(0, 0, 1).addScaledVector(y, -y.z).normalize(); return new QT().setFromRotationMatrix(new THREE.Matrix4().makeBasis(y, v().crossVectors(x, y), x)); };
  for (const n of NAMES) base[n] = S.restQ[n].clone();
  for (const [L, s] of [['Left', 'L'], ['Right', 'R']]) { const t = (a, b, y) => frame(v(0, 1, 0).applyQuaternion(D.restQ[ix[y + '.' + s]])).multiply(frame(v().subVectors(T[L + b], T[L + a])).invert()), A = t('Arm', 'ForeArm', 'upper_arm'), F = t('ForeArm', 'Hand', 'forearm'); base[L + 'Arm'].premultiply(A); base[L + 'ForeArm'].premultiply(F); base[L + 'Hand'].premultiply(F); }
  const hipJ = v().addVectors(T.LeftUpLeg, T.RightUpLeg).multiplyScalar(0.5); hipJ.y += 0.03 * r; const hipO = v().subVectors(T.Hips, hipJ);
  const mk1 = () => { const o = { hip: v(), q: {}, an: { L: v(), R: v() }, kn: { L: v(), R: v() } }; for (const n of NAMES) o.q[n] = new QT(); return o; }, P1 = mk1(), P2 = mk1(), dq = new QT(), dq2 = new QT(), w1 = v(), w2 = v(), w3 = v(), w4 = v(), tq = new QT(), RIG = { Left: 'L', Right: 'R' };
  const turnOf = (b, flip, out) => { out.copy(M.WQ[ix[b]]).multiply(inv[ix[b]]); if (flip < 0) { out.y = -out.y; out.z = -out.z; } return out; };      // how far one of her bones has turned from rest, or its mirror image
  function lowest(pts, qf, qt, toe, k) { let m = 9; for (const p of pts) { w4.set(p[0] * k, p[1] * k, p[2] * k).applyQuaternion(p[3] ? qt : qf); m = Math.min(m, w4.y + (p[3] ? toe.y : 0)); } return m; }
  function pose(flip, o) {      // her pose, or its mirror image, as turns of the other skeleton; the feet as places for the ankles
    for (const n of NAMES) { const f = FROM[n], a = flip < 0 ? over2(f[0]) : f[0]; turnOf(a, flip, dq); if (f[1]) dq.slerp(turnOf(flip < 0 ? over2(f[1]) : f[1], flip, dq2), f[2]); o.q[n].copy(dq).multiply(base[n]); }
    o.hip.set(M.pp.x * flip, M.pp.y - yHip, M.pp.z).multiplyScalar(r); o.hip.y += hipJ.y; o.hip.add(w1.copy(hipO).applyQuaternion(turnOf('hips', flip, dq)));
    for (const L of ['Left', 'Right']) { const s = RIG[L], y = flip < 0 ? (s === 'L' ? 'R' : 'L') : s, fi = ix['foot.' + y], ti = ix['toe.' + y], A = M.WP[fi];
      // her sole is this far off the floor, so the trainer is too; the ankle follows from the shape of the shoe
      dq.copy(M.WQ[fi]).multiply(inv[fi]); dq2.copy(M.WQ[ti]).multiply(inv[ti]); w1.copy(D.restT[ti]).applyQuaternion(M.WQ[fi]); const hers = A.y + lowest(D.sole[y], dq, dq2, w1, 1);
      turnOf('foot.' + y, flip, dq); turnOf('toe.' + y, flip, dq2); w1.subVectors(T[L + 'ToeBase'], T[L + 'Foot']).applyQuaternion(dq); const mine = lowest(D.trainer[s], dq, dq2, w1, kS);
      o.an[s].set(A.x * flip * r, hers * r - mine, A.z * r); w1.subVectors(M.WP[ix['shin.' + y]], M.WP[ix['thigh.' + y]]); w1.x *= flip; o.kn[s].copy(w1); }
  }
  const mr = new QT(), bend = (up, lo, end, K, E, cur) => {      // turn a limb's two bones so the middle joint is at K and the end at E
    w2.subVectors(K, S.pos[up]).normalize(); w3.copy(S.lp[lo]).applyQuaternion(S.figQ[up]).normalize(); S.figQ[up].premultiply(mr.setFromUnitVectors(w3, w2)); S.pos[lo].copy(K);
    if (cur) S.figQ[lo].premultiply(mr); w2.subVectors(E, K).normalize(); w3.copy(S.lp[end]).applyQuaternion(S.figQ[lo]).normalize(); S.figQ[lo].premultiply(tq.setFromUnitVectors(w3, w2)); S.pos[end].copy(E); };
  const reach = (A, E, a, b, pole, max, K) => { w2.subVectors(E, A); let L = w2.length(); const M1 = Math.min(L, (a + b) * max); w2.multiplyScalar(1 / Math.max(L, 1e-5)); if (L > M1) E.copy(A).addScaledVector(w2, M1); L = M1; w3.copy(pole).addScaledVector(w2, -w2.dot(pole)).normalize(); const c = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1); return K.copy(A).addScaledVector(w2, a * c).addScaledVector(w3, a * Math.sqrt(1 - c * c)); };
  // a boxing glove is far bigger than her wraps: the hand on guard gives way when the other glove passes
  const GL = 0.150, GR = 0.062, ga = v(), gb = v(), gc = v(), gd = v(), gk = v(), ge = v(), sep = v(), mid = { L: v(), R: v() }; for (const L of ['Left', 'Right']) mid[RIG[L]].copy(S.bone[L + 'HandMiddle1'].position).normalize();
  const glove = (s, a, b) => { const n = (s === 'L' ? 'Left' : 'Right') + 'Hand'; w4.copy(mid[s]).applyQuaternion(S.figQ[n]); a.copy(S.pos[n]).addScaledVector(w4, 0.035); b.copy(S.pos[n]).addScaledVector(w4, GL); };
  function between(a, b, c, d, out) {      // shortest way from the line c–d to the line a–b
    const u = w1.subVectors(b, a), q = w2.subVectors(d, c), o = w3.subVectors(a, c), A = u.dot(u), E = q.dot(q), F = q.dot(o), Cc = u.dot(o), Bb = u.dot(q), den = A * E - Bb * Bb; let s = den > 1e-8 ? clamp((Bb * F - Cc * E) / den, 0, 1) : 0.5, t = (Bb * s + F) / E; if (t < 0) { t = 0; s = clamp(-Cc / A, 0, 1); } else if (t > 1) { t = 1; s = clamp((Bb - Cc) / A, 0, 1); }
    return out.copy(o).addScaledVector(u, s).addScaledVector(q, -t); }
  function apart() {
    glove('L', ga, gb); glove('R', gc, gd); const l = between(ga, gb, gc, gd, sep).length(), need = GR * 2 - l; if (need <= 0) return; sep.multiplyScalar(1 / Math.max(l, 1e-4)); const a = M.act, fl = C._flip || 1, bl = fl < 0 ? a.R : a.L, br = fl < 0 ? a.L : a.R, kL = (br + 0.02) / (bl + br + 0.04);      // the busier hand has the right of way
    for (const [L, sg, k] of [['Left', 1, kL], ['Right', -1, 1 - kL]]) { if (k < 0.01) continue; const s = RIG[L], E = ge.copy(S.pos[L + 'Hand']).addScaledVector(sep, sg * need * k), A = S.pos[L + 'Arm']; w1.subVectors(S.pos[L + 'ForeArm'], A); reach(A, E, S.len.ua, S.len.fa, gk.copy(w1), 0.997, gk); bend(L + 'Arm', L + 'ForeArm', L + 'Hand', gk, E, true); }
  }
  let sx = 1, fresh = true; const kn = v(), an = v();
  C.build = function (ctx, out) {
    if (ctx.stretch || C.wStretch > 0.01) { C.book = book0; C._own = true; return build0(ctx, out); }      // a stretch is not a boxing move: coach.js knows those
    C._own = false; C.book = book; M.step(ctx, C.moveName); C.hitNow = M.landed; const want = (C.mirror ? -1 : 1) * (ctx.lead === 'R' ? -1 : 1), dt = ctx.dt || 0.016; if (fresh || ctx.instant) { sx = want; fresh = false; } else sx += Math.sign(want - sx) * Math.min(Math.abs(want - sx), dt * 6.5); return out;      // changing the front foot is a quick switch step
  };
  S.solve = function (P, dt) {
    if (C._own) return solve0.call(S, P, dt); const u = smooth((sx + 1) / 2), flip = u > 0.5 ? 1 : -1, sw = u > 0.001 && u < 0.999; C._flip = flip; pose(flip, P1); let o = P1;
    if (sw) { pose(-flip, P2); const k = flip > 0 ? 1 - u : u; o.hip.lerp(P2.hip, k); for (const n of NAMES) o.q[n].slerp(P2.q[n], k); for (const s of ['L', 'R']) { o.an[s].lerp(P2.an[s], k); o.kn[s].lerp(P2.kn[s], k); o.an[s].y += 0.05 * Math.sin(Math.PI * u) * (1 - 0.35 * (s === 'L' ? u : 1 - u)); } }
    for (const n of NAMES) S.figQ[n].copy(o.q[n]); S.pos.Hips.copy(o.hip); for (const n of NAMES) if (PARENT[n] && !/Leg|Foot|Toe/.test(n)) S.fk(n);
    let drop = 0; for (const L of ['Left', 'Right']) { S.fk(L + 'UpLeg'); drop = Math.max(drop, o.an[RIG[L]].distanceTo(S.pos[L + 'UpLeg']) - legF * 0.9985); } if (drop > 0) { S.pos.Hips.y -= drop * 1.1; for (const n of NAMES) if (PARENT[n] && !/Leg$|Foot|Toe/.test(n)) S.fk(n); for (const L of ['Left', 'Right']) S.fk(L + 'UpLeg'); }
    for (const L of ['Left', 'Right']) { const s = RIG[L], ft = S.figQ[L + 'Foot'], A = S.pos[L + 'UpLeg']; an.copy(o.an[s]); reach(A, an, S.len.th, S.len.sh, o.kn[s], 0.9985, kn); bend(L + 'UpLeg', L + 'Leg', L + 'Foot', kn, an, false); S.pos[L + 'ToeBase'].copy(S.lp[L + 'ToeBase']).applyQuaternion(ft).add(S.pos[L + 'Foot']); S.knee[s].copy(kn); }
    apart(); for (const L of ['Left', 'Right']) { S.wrist[RIG[L]].copy(S.pos[L + 'Hand']); S.elbow[RIG[L]].copy(S.pos[L + 'ForeArm']); }
    const hb = S.bone.Hips; hb.position.copy(S.pos.Hips).applyMatrix4(S.hipsParentInv); hb.quaternion.copy(S.hipsParentQInv).multiply(S.figQ.Hips); for (const n of NAMES) if (PARENT[n]) S.bone[n].quaternion.copy(S.figQ[PARENT[n]]).invert().multiply(S.figQ[n]);
  };
  const book = { moves: MOVES }; C.book = book; C.moves = key; C.motion = M; C.setPose = () => {}; C.build({ now: 0, dt: 0.016, beatNow: 0, spb: 0.5, map: [], lead: 'L' }, C.pose); S.solve(C.pose, 0); fresh = true;
}

/* ================================================================== */
function create(opts) {
  opts = opts || {}; const C = root.PFCoach.create(opts), grp = C.group, holder = grp.children[0], load0 = C.load;      // the pad, its shadow and the light trails come from the shared stage; for Yuki the body is her own as well
  const shadow = grp.children.find(o => o.isMesh && o.renderOrder === 1), trails = grp.children.filter(o => o.isMesh && o.geometry.attributes.aA), pal = C.pal, col = { L: new THREE.Color(opts.left === undefined ? 0xe8f4ff : opts.left), R: new THREE.Color(opts.right === undefined ? 0xff9b3d : opts.right) };
  const U = { uKey: pal.key, uAcc: pal.acc, uLit: pal.lit, uBeat: pal.beat, uGL: { value: new THREE.Color() }, uGR: { value: new THREE.Color() }, uHL: { value: 0 }, uHR: { value: 0 }, uTex: { value: null } };
  let M = null, B = 0, ix, bone, WP, pp, LQ; const fig = new THREE.Group(); let flip = C.mirror ? -1 : 1, sx = flip; holder.add(fig);
  const proxy = {}; for (const n of ['LeftHand', 'RightHand', 'LeftFoot', 'RightFoot', 'LeftToeBase', 'RightToeBase', 'Head']) { const o = new THREE.Object3D(); grp.add(o); proxy[n] = o; }
  // her own left and right hand, whichever side of the screen each is on now
  const side = own => (flip < 0) === (own === 'L') ? 'R' : 'L';      // own hand → the side of the stage it is on, named as coach.js names it (L = +x)
  const shown = sd => col[C.mirror ? (sd === 'L' ? 'R' : 'L') : sd];
  function paint() { U.uGL.value.copy(shown(side('L'))); U.uGR.value.copy(shown(side('R'))); }
  const over = (n, f) => { const o = C[n]; C[n] = (...a) => { o(...a); f(...a); }; };

  C.load = function (done, D) {
    if (!D || !D.clips) return load0((err, n) => { if (!err) try { wear(C, opts.moves || 'yuki'); } catch (e) { err = e; } if (done) done(err, C); }, D);      // another boxer: coach.js builds the body, the clips move it
    C.clips = true; C.S = { bone: proxy, pos: { Hips: v(0, 0.8, 0), Head: v(0, 1.4, 0) } }; C.book = { moves: MOVES }; C.setPose = () => {};
    C.update = frame; over('setMirror', paint); over('setColors', (l, r) => { col.L.set(l); col.R.set(r); paint(); });
    try { M = motion(opts.moves || 'yuki'); B = M.D.B; ix = M.ix; WP = M.WP; pp = M.pp; LQ = M.LQ; const names = D.bones;
      new THREE.GLTFLoader().parse(bytes(D.glb), '', g => {
        try {
          const by = {}; g.scene.traverse(o => { if (o.isBone) by[o.name.replace(/^j_/, '')] = o; }); bone = names.map(n => by[n] || by[THREE.PropertyBinding.sanitizeNodeName(n)] || g.scene.getObjectByName('j_' + THREE.PropertyBinding.sanitizeNodeName(n)));
          const im = new Image(), tx = new THREE.Texture(im); tx.flipY = false; tx.anisotropy = 4; im.onload = () => { tx.needsUpdate = true; }; im.src = D.tex; U.uTex.value = tx;
          const parts = []; g.scene.traverse(o => { if (o.isSkinnedMesh) parts.push(o); });
          for (const o of parts) { const face = o.material.name === 'face', mat = (ink) => new THREE.ShaderMaterial({ defines: Object.assign(face ? { FACE: 1 } : {}, ink ? { INK: 1 } : {}), uniforms: U, vertexShader: VS, fragmentShader: ink ? INK_FS : FS, skinning: true, side: ink ? THREE.BackSide : THREE.DoubleSide });
            if (face) o.geometry.setAttribute('_rgbk', new THREE.BufferAttribute(new Uint8Array(o.geometry.attributes.position.count * 4).map((x, i) => i % 4 === 3 ? 20 : 200), 4, true));
            o.material = mat(false); o.frustumCulled = false; const k = new THREE.SkinnedMesh(o.geometry, mat(true)); k.frustumCulled = false; k.name = 'ink'; o.parent.add(k); k.position.copy(o.position); k.quaternion.copy(o.quaternion); k.scale.copy(o.scale); k.bind(o.skeleton, o.bindMatrix); }
          fig.add(g.scene); fig.scale.set(SIZE * sx, SIZE, SIZE); for (const n of ['LeftHand', 'RightHand']) { const q = new THREE.BufferGeometry(); q.setAttribute('aPart', new THREE.Float32BufferAttribute([0], 1)); q.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0], 3)); const m = new THREE.Mesh(q, new THREE.MeshBasicMaterial()); m.visible = false; proxy[n].add(m); } paint();      // the small stand-ins say where her fists are, for the comic flash
          C.ready = true; grp.visible = C.visible; C.update({ now: 0, dt: 0.016, beatNow: 0, spb: 0.5, map: [], lead: 'L' }); if (done) done(null, C);
        } catch (e) { if (done) done(e); }
      }, e => { if (done) done(e); });
    } catch (e) { if (done) done(e); } return C;
  };

  /* ---- every frame ---- */
  const hit = { L: 0, R: 0 }, pts = { L: [], R: [] }, last = {}, TN = trails[0] ? trails[0].geometry.attributes.aA.count / 2 : 0, _w = v(), _cam = v(), _dir = v(), _tc = v(), _sd = v();
  function frame(ctx) {
    if (!C.ready) return; grp.visible = C.visible; if (!C.visible) return; const dt = ctx.dt || 0.016, bn = ctx.beatNow || 0;
    // which way round she stands. Swapping the front foot turns her over like a card, quickly, and only between punches
    const want = (C.mirror ? -1 : 1) * (ctx.lead === 'R' ? -1 : 1); if (sx !== want) { sx += Math.sign(want - sx) * Math.min(Math.abs(want - sx), ctx.instant ? 9 : dt * 11); if (Math.sign(sx) !== flip && Math.abs(sx) > 1e-3) { flip = Math.sign(sx); paint(); } fig.scale.x = SIZE * flip * Math.max(0.06, Math.abs(sx)); }
    M.step(ctx, C.moveName); const ring = M.ring;
    for (let k = 0; k < B; k++) { const x = k * 4; bone[k].quaternion.set(LQ[x], LQ[x + 1], LQ[x + 2], LQ[x + 3]); } bone[ix.hips].position.copy(pp);
    // the pad, the flash of a landed glove, the shadow
    const beat = bn - Math.floor(bn), pulse = Math.pow(1 - beat, 3); pal.time.value = ctx.now || 0; pal.beat.value = ctx.rest ? pulse * 0.35 : pulse; C.ring.scale.setScalar(1 + 0.55 * beat); C.ring.material.opacity = (ctx.rest ? 0.25 : 0.6) * Math.pow(1 - beat, 2);
    for (const s of ['L', 'R']) { hit[s] = ring[s] ? 1 : Math.max(0, hit[s] - dt * 5); } U.uHL.value = hit.L; U.uHR.value = hit.R;
    const put = (o, p) => o.position.set(p.x * fig.scale.x, p.y * SIZE, p.z * SIZE); C.S.pos.Hips.set(WP[ix.hips].x * fig.scale.x, WP[ix.hips].y * SIZE, WP[ix.hips].z * SIZE); if (shadow) { shadow.position.x = C.S.pos.Hips.x; shadow.position.z = C.S.pos.Hips.z; }
    for (const s of ['L', 'R']) { const S = side(s) === 'L' ? 'Left' : 'Right'; _w.lerpVectors(WP[ix['hand.' + s]], WP[ix['middle1.' + s]], 0.75); put(proxy[S + 'Hand'], _w); put(proxy[S + 'Foot'], WP[ix['foot.' + s]]); put(proxy[S + 'ToeBase'], WP[ix['toe.' + s]]); } put(proxy.Head, WP[ix.head]);
    grp.updateMatrixWorld(true); if (ctx.camPos) { _cam.copy(ctx.camPos); grp.worldToLocal(_cam); } else _cam.set(0, 1.4, 6);
    // light trails behind quick hands
    ['L', 'R'].forEach((s, q) => { const T = trails[q]; if (!T) return; const g = proxy[(s === 'L' ? 'Left' : 'Right') + 'Hand'].position, l = pts[s], sp = last[s] ? g.distanceTo(last[s]) / Math.max(dt, 1e-3) : 0; (last[s] = last[s] || v()).copy(g); l.unshift([g.x, g.y, g.z, clamp((sp - 1.1) / 2.2, 0, 1)]); if (l.length > TN) l.length = TN; const P = T.geometry.attributes.position.array, A = T.geometry.attributes.aA.array, n = l.length;
      for (let i = 0; i < TN; i++) { const a = l[Math.min(i, n - 1)], b = l[Math.min(i + 1, n - 1)], k = i / (TN - 1); _dir.set(a[0] - b[0], a[1] - b[1], a[2] - b[2]); if (_dir.lengthSq() < 1e-8) _dir.set(0, 1, 0); _tc.set(_cam.x - a[0], _cam.y - a[1], _cam.z - a[2]); _sd.crossVectors(_dir, _tc).normalize(); const w = 0.045 * (1 - k) * (0.4 + 0.6 * a[3]); P[i * 6] = a[0] + _sd.x * w; P[i * 6 + 1] = a[1] + _sd.y * w; P[i * 6 + 2] = a[2] + _sd.z * w; P[i * 6 + 3] = a[0] - _sd.x * w; P[i * 6 + 4] = a[1] - _sd.y * w; P[i * 6 + 5] = a[2] - _sd.z * w; A[i * 2] = A[i * 2 + 1] = (i < n ? a[3] : 0) * Math.pow(1 - k, 1.6) * 0.75; }
      T.geometry.attributes.position.needsUpdate = T.geometry.attributes.aA.needsUpdate = true; T.visible = C.trails; });
  };
  return C;
}
root.PFClipCoach = { create, MOVES, SPEED, BOUNCE };
})(typeof window !== 'undefined' ? window : globalThis);
