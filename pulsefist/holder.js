/* holder.js — the coach who holds the mitts. Takes one of the game's boxers (coach.js) and gives them a pad-holder's body: a squarer stance, live feet,
   and arms that show a pad, meet the punch and give with it.
   How pads are held follows common gym teaching: the player's left fist always lands on the coach's left mitt and the right fist on the right, both worked close
   to the centre line; straights are caught palm-out at chin height, hooks palm-in across the body, uppercuts palm-down, body shots at the ribs with bent knees.
   The pad travels an inch or two into the punch at the moment it lands, the shoulders turn with it, and the whole body takes the blow.
   Steps are timed from 636 small steps in the CMU motion-capture boxing takes (subjects 13, 14, 15, 17): 0.2–0.25 s in the air, 4–5 cm high, the hips
   already moving before the foot leaves and rising 3 cm over the step, the other foot following about 0.27 s later.
   Local space: origin under the coach, +Z toward the player, +X the coach's left (the right of the screen), metres. Exposes window.PFHolder. */
(function (root) {
'use strict';
const THREE = root.THREE, PFC = root.PFCoach; if (!THREE || !PFC) { root.PFHolder = null; return; }
const V3 = THREE.Vector3, QT = THREE.Quaternion, N = PFC.N, I = PFC.I, v = (x, y, z) => new V3(x, y, z);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, s3 = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); }, s5 = u => { u = clamp(u, 0, 1); return u * u * u * (10 - 15 * u + 6 * u * u); };      // s5: the bell-shaped speed of a real reach
const bump = (t, a, b) => t <= -a || t >= b ? 0 : t < 0 ? s5(1 + t / a) : s5(1 - t / b);      // rises over a seconds to 1 at t = 0, falls over b
// ---- where each pad is shown. x is written for the player's LEFT fist (coach's left mitt); the right is its mirror image. n = the way the pad faces.
const SHOW = {
  straight: { p: [-0.102, 1.415, 0.43], n: [-0.08, -0.08, 1], pole: [0.40, -1, 0.10] }, straight_low: { p: [-0.06, 1.155, 0.40], n: [-0.06, 0.12, 1], pole: [0.75, -0.8, 0] },
  hook: { p: [-0.135, 1.465, 0.420], n: [-0.86, -0.02, 0.52], pole: [0.45, -1, 0.15] }, hook_low: { p: [-0.125, 1.135, 0.40], n: [-0.84, 0.06, 0.54], pole: [0.8, -0.7, 0] },
  upper: { p: [-0.065, 1.405, 0.44], n: [-0.06, -0.78, 0.62], pole: [0.75, -0.75, -0.1] }, upper_low: { p: [-0.06, 1.05, 0.40], n: [-0.06, -0.80, 0.60], pole: [0.8, -0.6, -0.1] }
};
const HIT_DIR = { straight: [0.10, 0.02, -1], hook: [0.92, 0.02, -0.38], upper: [0.02, 0.90, -0.42] };      // the way the fist is travelling, left hand
const HOME = { ready: { p: [0.188, 0.110, 0.312], n: [-0.30, 0.10, 0.95] }, easy: { p: [0.175, 0.005, 0.300], n: [-0.55, -0.05, 0.82] }, hang: { p: [0.245, -0.44, 0.07], n: [-0.96, -0.05, 0.25] } };      // in the chest's own frame, left hand
const PALM = 0.092, THICK = 0.040;      // wrist to the middle of the pad: along the hand, and out of the palm

function Spring(w, z) { this.x = 0; this.v = 0; this.w = w; this.z = z; }
Spring.prototype.step = function (dt) { const n = Math.max(1, Math.ceil(dt / 0.006)), h = dt / n; for (let i = 0; i < n; i++) { this.v += (-this.w * this.w * this.x - 2 * this.z * this.w * this.v) * h; this.x += this.v * h; } return this.x; };

function create(C, opts) {
  opts = opts || {};
  const S = C.S, B = C.book, H = { C, cues: [], acts: [], root: { x: 0, z: 0, yaw: 0 }, mood: 'ready', energy: 1, mitt: { L: null, R: null } };
  const BASE = B.mk({ p: [0, -0.062, 0], pr: [-0.26, 0.06, 0], c: [-0.15, 0.09, 0], h: [0, -0.10], lf: [0.165, 0.190, -0.04, 0.02], rf: [-0.170, -0.190, -0.52, 0.20] }, B.guard);
  const FOOT = { L: { x: BASE[I.LF], z: BASE[I.LF + 1], yaw: BASE[I.LF + 3] }, R: { x: BASE[I.RF], z: BASE[I.RF + 1], yaw: BASE[I.RF + 3] } };
  const lead = opts.lead === 'R' ? 'R' : 'L';      // a southpaw player gets a southpaw coach: the stance is mirrored
  if (lead === 'R') { PFC.mirrorPose(BASE, BASE); FOOT.L = { x: BASE[I.LF], z: BASE[I.LF + 1], yaw: BASE[I.LF + 3] }; FOOT.R = { x: BASE[I.RF], z: BASE[I.RF + 1], yaw: BASE[I.RF + 3] }; }
  const feet = {}; for (const sd of ['L', 'R']) feet[sd] = { x: FOOT[sd].x, z: FOOT[sd].z, yaw: FOOT[sd].yaw, lift: 0, heel: 0, mv: null };
  const sp = { cyaw: new Spring(13, 0.62), pyaw: new Spring(9, 0.7), cpit: new Spring(14, 0.6), crol: new Spring(13, 0.6), px: new Spring(10, 0.7), pz: new Spring(9, 0.72), py: new Spring(12, 0.6), hpit: new Spring(17, 0.55), hyaw: new Spring(15, 0.6) };
  const arm = {}; for (const sd of ['L', 'R']) arm[sd] = { d: [new Spring(21, 0.52), new Spring(21, 0.52), new Spring(21, 0.52)], tilt: new Spring(34, 0.34), roll: new Spring(30, 0.36), lag: v(0, 0, 0), prev: null, n: v(0, 0, 1), p: v(0, 0, 0), f: v(0, 1, 0), nLoc: v(0, 0, 1), pole: v(0, -1, 0) };
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  const mir = (a, sd) => sd === 'L' ? a : [-a[0], a[1], a[2]];
  H.feet = feet; H.arm = arm;
  /* ---- what the coach is asked to do ---------------------------------------------------------- */
  // a pad to show: { t: when the punch lands, hand, type, low, power }
  H.cue = function (c) { c.room = c.wait ? Math.max(0.2, c.t - c.now - (c.late || 0)) : 9; if (c.wait) { c.up = c.t; c.nud = 0; c.rate = 1; } c.jx = (rnd() - 0.5) * 0.020; c.jy = (rnd() - 0.5) * 0.024; c.jz = (rnd() - 0.5) * 0.02; c.jl = (rnd() - 0.5) * 0.06; c.ja = 0.9 + rnd() * 0.25; H.cues.push(c); if (!c.wait) H.cues.sort((a, b) => a.t - b.t); relink(); return c; };
  // A pad that waits runs on its own clock: it comes up, eases to a stop just short of the moment of contact and stays there. When the punch is on its way that
  // clock runs on again, so the pad pops out to meet the glove and the blow lands a moment later. If the player is early, the pad hurries.
  const HOLD = 0.070, SOFT = 0.085, MEET = 0.105;
  H.strike = function (c, now, power, scatter) { if (c.goal !== undefined) return; c.x0 = now - c.t; c.r0 = c.rate; c.n0 = now; c.goal = now + MEET + 0.78 * Math.max(0, -c.x0 - HOLD - 0.01); c.blow = [power, scatter]; };
  function waiting(now, dt) { for (const c of H.cues) { if (!c.wait || c.hitAt !== undefined) continue;
      if (c.goal === undefined) { const raw = now - c.up, e = raw + HOLD + SOFT; c.rate = e < 0 ? 1 : Math.exp(-e / SOFT); c.t = now - (e < 0 ? raw : -HOLD - SOFT * c.rate); const u = raw > 2.4 ? (raw - 2.4) % 2.6 : 9, nudge = 0.007 * Math.sin(raw * 2.2) * s3(raw) + 0.034 * (bump(u - 0.18, 0.18, 0.16) + bump(u - 0.52, 0.17, 0.22)); c.nud += (nudge - c.nud) * (dt ? 1 - Math.exp(-dt * 26) : 1); }      // still alive while it waits; after a while the coach shakes the pad: "here"
      else { const D = c.goal - c.n0, u = Math.min(1, (now - c.n0) / D), u2 = u * u, u3 = u2 * u; c.t = u < 1 ? now - ((2 * u3 - 3 * u2 + 1) * c.x0 + (u3 - 2 * u2 + u) * D * c.r0 + (u3 - u2) * D) : c.goal; c.nud *= Math.exp(-dt * 24); if (u >= 1) { H.hit(c, now, c.blow[0], c.blow[1]); if (c.onHit) c.onHit(now); } } } }
  // how far each pad is from the one before it. A waiting pad is told once, when it is asked for: its neighbours' clocks shift as they are hit, and the arm must not jump to follow
  const due = c => c.goal !== undefined ? c.goal : c.t;
  function relink() { const last = {}; for (const c of H.cues) { const q = last[c.hand === 'L' ? 'R' : 'L'], p = last[c.hand], told = c.wait && c.other !== undefined; if (!told) c.other = q ? due(c) - due(q) : 9; c.after = 9; if (q) q.after = Math.min(q.after, due(c) - due(q)); if (!told) c.gap = p ? due(c) - due(p) : 9; if (p) p.next = Math.max(0.2, due(c) - due(p)); c.next = 9; last[c.hand] = c; } }
  H.act = function (kind, t, o) { const a = Object.assign({ kind, t, j: rnd() }, o); H.acts.push(a); if (kind === 'swing' || kind === 'tap') for (const c of H.cues) if (c.hand === a.hand && c.t > t) c.since = Math.min(c.since === undefined ? 9 : c.since, c.t - t); return a; };
  H.clear = function () { H.cues.length = 0; H.acts.length = 0; H.rk = null; };
  // the punch arrived: the pad, the arm, the shoulders and the hips each take their share, one after the other
  H.hit = function (c, now, power, scatter) {
    c.hitAt = now; const L = c.hand === 'L', D = HIT_DIR[c.type], k = (power || 1) * (c.power ? 1.5 : 1), sg = L ? 1 : -1, A = arm[c.hand], kd = c.type === 'straight' ? 2.9 : 2.6;
    A.d[0].v += sg * D[0] * kd * k + (scatter || 0); A.d[1].v += D[1] * kd * k; A.d[2].v += D[2] * kd * k; A.tilt.v += (c.type === 'upper' ? -7 : 7.5) * k; A.roll.v += sg * (c.type === 'hook' ? 9 : 2.5) * k;
    if (c.type === 'straight') { sp.cyaw.v += sg * 1.35 * k; sp.pyaw.v += sg * 0.42 * k; sp.pz.v -= 0.20 * k; sp.hpit.v += 0.75 * k; sp.cpit.v += (c.low ? 0.9 : -0.55) * k; }
    else if (c.type === 'hook') { sp.cyaw.v += sg * 1.9 * k; sp.pyaw.v += sg * 0.7 * k; sp.px.v += sg * 0.22 * k; sp.pz.v -= 0.06 * k; sp.crol.v -= sg * 0.75 * k; sp.hyaw.v += sg * 0.8 * k; }
    else { sp.py.v += 0.20 * k; sp.cpit.v -= 1.0 * k; sp.hpit.v -= 0.7 * k; sp.pz.v -= 0.10 * k; sp.cyaw.v += sg * 0.5 * k; }
    if (c.power) H.act('drive', now, {}); };
  // a punch that is too much: at = the moment it lands. The blow runs up through the arm, the trunk whips, the feet go a moment later to catch the weight, the knees
  // take it, a wobble, a breath, and back to work. stagger = driven back, spin = turned off balance by a hook, lift = up on the toes from an uppercut, fold = bent over a body shot
  const ROCK = { stagger: { dx: 0, dz: -0.38, at: 0.12 }, spin: { dx: 0.25, dz: -0.07, at: 0.13 }, lift: { dx: 0, dz: -0.14, at: 0.34 }, fold: { dx: 0, dz: -0.17, at: 0.15 } };
  H.rock = function (kind, hand, at, k) {
    const R = ROCK[kind], sg = hand === 'L' ? 1 : -1; H.rk = { kind, hand, sg, t: at, k: k || 1, s: rnd() < 0.5 ? -1 : 1 }; H.act('rock', at, { hand, rk: H.rk }); for (const c of H.cues) if (c.hand === hand && c.goal === at) c.gone = true; const r = H.root, far = Math.hypot(r.x, r.z) > 0.6 ? 0.5 : 1, t0 = Math.max(at + R.at, H.move ? H.move.t1 + 0.01 : 0);
    H.rk.back = [-sg * R.dx * H.rk.k * far, -R.dz * H.rk.k * far]; H.rk.step = { t0, dx: sg * R.dx * H.rk.k * far + (rnd() - 0.5) * 0.06, dz: R.dz * H.rk.k * far }; return kind === 'stagger' ? 1.75 : 1.6; };
  H.tired = 0;
  // one step of the feet, in the coach's own directions. Whichever foot is nearer the way they are going moves first.
  H.step = function (dx, dz, dyaw, t0, quick) {
    if (H.move && t0 < H.move.t1) return false; const r = H.root, T = (0.215 + 0.22 * Math.min(0.4, Math.hypot(dx, dz))) * (quick ? 0.86 : 1.06), GAP = quick ? 0.23 : 0.30;
    const front = lead, back = lead === 'L' ? 'R' : 'L', first = Math.abs(dx) > Math.abs(dz) * 0.8 ? (dx > 0 ? 'L' : 'R') : Math.abs(dz) > 0.02 ? (dz > 0 ? front : back) : back, second = first === 'L' ? 'R' : 'L';
    const c = Math.cos(r.yaw), s = Math.sin(r.yaw), to = { x: r.x + dx * c + dz * s, z: r.z - dx * s + dz * c, yaw: r.yaw + dyaw };
    H.move = { t0, t1: t0 + GAP + T + 0.10, from: { x: r.x, z: r.z, yaw: r.yaw }, to, first, second, T, GAP };
    for (const [sd, a] of [[first, t0], [second, t0 + GAP]]) { const f = FOOT[sd], c2 = Math.cos(to.yaw), s2 = Math.sin(to.yaw); feet[sd].mv = { t0: a, T, h: 0.030 + 0.055 * Math.min(0.35, Math.hypot(dx, dz)), to: { x: to.x + f.x * c2 + f.z * s2 + (rnd() - 0.5) * 0.02, z: to.z - f.x * s2 + f.z * c2 + (rnd() - 0.5) * 0.02, yaw: to.yaw + f.yaw + (rnd() - 0.5) * 0.06 }, from: null }; }
    return true; };
  /* ---- one pad's path ---------------------------------------------------------------------------- */
  const _p = v(0, 0, 0), _n = v(0, 0, 0), _o = v(0, 0, 0), _cq = new QT(), _q = new QT(), _q2 = new QT(), _t = v(0, 0, 0), _w = v(0, 0, 0), _f = v(0, 0, 0), _el = v(0, 0, 0), _ax = v(0, 0, 0);
  function lay(p, n, pole, q, m, pl, w) { p.lerp(q, w); n.lerp(m, w); pole.lerp(pl, w); }
  const _qp = v(0, 0, 0), _qn = v(0, 0, 0), _ql = v(0, 0, 0);
  // the swing the player rolls under: a slow, honest, telegraphed hook. Keys: time from the beat, x y z of the pad (coach's RIGHT hand), facing
  const SWING = [[-0.62, -0.20, 1.36, 0.34, 0.3, -0.1, 0.95], [-0.36, -0.47, 1.47, 0.06, 0.75, -0.05, 0.6], [-0.14, -0.40, 1.53, 0.44, 0.95, -0.05, 0.25], [0.0, -0.03, 1.505, 0.67, 0.92, -0.05, -0.12], [0.13, 0.21, 1.445, 0.58, 0.78, -0.15, -0.42], [0.31, 0.205, 1.400, 0.52, 0.62, -0.30, 0.05], [0.62, -0.05, 1.375, 0.45, 0.2, -0.1, 0.9]];
  function spline(K, t, out, o) { let i = 0; while (i < K.length - 2 && t > K[i + 1][0]) i++; const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(K.length - 1, i + 2)], h = c[0] - b[0], u = clamp((t - b[0]) / h, 0, 1), u2 = u * u, u3 = u2 * u, r = k => { const m0 = (c[k] - a[k]) / Math.max(1e-3, c[0] - a[0]) * h, m1 = (d[k] - b[k]) / Math.max(1e-3, d[0] - b[0]) * h; return (2 * u3 - 3 * u2 + 1) * b[k] + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * c[k] + (u3 - u2) * m1; }; out.set(r(o), r(o + 1), r(o + 2)); }
  function actHand(a, sd, t, now) {      // gestures: fills _qp _qn _ql, returns how much this gesture owns the hand
    const L = sd === 'L', sg = L ? 1 : -1, u = now - a.t;
    if (a.kind === 'clap') {      // two pats of the mitts: "ready?"
      const w = s5((u + 0.42) / 0.34) * (1 - s5((u - 0.36) / 0.36)); if (w <= 0) return 0; const gap = u < 0.13 ? Math.abs(u) / 0.26 : Math.abs(u - 0.27) / 0.28, open = 0.10 * s3(Math.min(1, gap * 1.5)); _qp.set(sg * (0.030 + open), 1.29 + 0.02 * open / 0.1, 0.36); _qn.set(-sg, -0.05, 0.10); _ql.set(sg * 0.9, -0.8, 0); return w; }
    if (a.kind === 'swing') { if (sd !== a.hand) { const w = bump(u + 0.05, 0.45, 0.75) * 0.92, low = bump(u - 0.24, 0.24, 0.42); _qp.set(sg * (0.195 + 0.020 * low), 1.365 - 0.150 * low, 0.305 - 0.035 * low); _qn.set(-sg * 0.4, 0, 0.9); _ql.set(sg * 0.4, -1, 0); return w; }      // the other hand stays home by the chin
      const w = s5((u + 0.80) / 0.28) * (1 - s5((u - 0.34) / 0.34)); if (w <= 0) return 0; spline(SWING, u, _qp, 1); spline(SWING, u, _qn, 4); if (L) { _qp.x = -_qp.x; _qn.x = -_qn.x; } _ql.set(sg * 1, -0.30 - 0.70 * s3((Math.abs(u + 0.05) - 0.12) / 0.30), -0.35); return w; }
    if (a.kind === 'tap') { if (sd !== a.hand) return 0; const out = bump(u, 0.16, 0.20), w = s5((u + 0.46) / 0.26) * (1 - s5((u - 0.16) / 0.30)); if (w <= 0) return 0; const load = bump(u + 0.24, 0.16, 0.14); _qp.set(sg * (0.11 - 0.05 * out), 1.47 + 0.035 * out, 0.345 - 0.04 * load + 0.225 * out); _qn.set(0, -0.12, 1); _ql.set(sg * 0.55, -1, 0); return w; }      // a light pat on the player's guard
    if (a.kind === 'shake') { if (sd !== a.hand) return 0; const w = s5((u - 0.10) / 0.24) * (1 - s5((u - 0.72) / 0.34)); if (w <= 0) return 0; const q = Math.sin(u * 34) * bump(u - 0.42, 0.24, 0.34); _qp.set(sg * (0.255 + 0.022 * q), 1.12 + 0.012 * q, 0.31); _qn.set(-sg * 0.75, -0.55 + 0.25 * q, 0.35); _ql.set(sg * 1, -0.7, -0.4); return w; }      // "ouch, good one"
    if (a.kind === 'come') { if (sd !== a.hand) return 0; const w = s5((u + 0.30) / 0.32) * (1 - s5((u - 0.62) / 0.36)); if (w <= 0) return 0; const q = 0.5 - 0.5 * Math.cos(clamp(u / 0.30, 0, 2) * Math.PI * 2); _qp.set(sg * 0.17, 1.30 + 0.055 * q, 0.40 - 0.07 * q); _qn.set(-sg * 0.25, 0.75 + 0.15 * q, -0.15 - 0.6 * q); _ql.set(sg * 0.8, -0.8, 0); return w; }      // waves the player in
    if (a.kind === 'rock') { const R = a.rk, mine = sd === a.hand, K = R.k, w = s5((u - 0.01) / 0.21) * (1 - s5((u - 0.66) / 0.52)); if (w <= 0) return 0; const wb = Math.sin((u - 0.30) * 9.5 + (L ? 0 : 0.9)) * bump(u - 0.62, 0.34, 0.75);      // the hit hand goes where the punch sends it, the other flies out for balance
      if (R.kind === 'stagger') { if (mine) { _qp.set(sg * 0.285, 1.33 + 0.03 * wb, 0.20); _qn.set(-sg * 0.25, 0.45, 0.85); } else { _qp.set(sg * (0.35 + 0.05 * K), 1.22 + 0.05 * wb, 0.15); _qn.set(-sg * 0.35, -0.10, 0.93); } _ql.set(sg * 1, -0.75, -0.55); }
      else if (R.kind === 'spin') { if (mine) { _qp.set(sg * 0.42, 1.33 + 0.03 * wb, 0.17); _qn.set(-sg * 0.70, 0.15, 0.70); } else { _qp.set(sg * 0.19, 1.27 + 0.04 * wb, 0.36); _qn.set(-sg * 0.45, 0, 0.89); } _ql.set(sg * 1, -0.75, -0.45); }
      else if (R.kind === 'lift') { if (mine) { _qp.set(sg * 0.19, 1.60 + 0.02 * wb, 0.27); _qn.set(-sg * 0.10, -0.15, 0.98); } else { _qp.set(sg * 0.34, 1.36 + 0.05 * wb, 0.25); _qn.set(-sg * 0.35, 0.05, 0.93); } _ql.set(sg * 1, -0.6, -0.3); }
      else { if (mine) { _qp.set(sg * 0.10, 1.09, 0.33); _qn.set(-sg * 0.10, 0.12, 0.98); } else { _qp.set(sg * 0.20, 1.24 + 0.02 * wb, 0.36); _qn.set(-sg * 0.35, 0.05, 0.93); } _ql.set(sg * 1, -0.55, -0.2); }
      return w; }
    if (a.kind === 'cheer') { const w = s5((u + 0.05) / 0.42) * (1 - s5((u - 1.25) / 0.55)); if (w <= 0) return 0; const q = Math.sin(Math.max(0, u) * 9.2 + (L ? 0 : 0.7)); _qp.set(sg * (0.30 + 0.015 * q), 1.80 + 0.035 * q, 0.10); _qn.set(-sg * 0.35, 0.1, 0.95); _ql.set(sg * 1, -0.4, 0.1); return w; }
    if (a.kind === 'point') { if (sd !== a.hand) return 0; const w = s5((u + 0.22) / 0.30) * (1 - s5((u - 0.50) / 0.40)); if (w <= 0) return 0; _qp.set(sg * 0.10, 1.38, 0.47); _qn.set(-sg * 0.8, -0.6, 0.1); _ql.set(sg * 0.7, -0.8, 0); return w; }
    return 0;
  }
  const chestP = v(0, 0, 0);
  function hand(sd, now, P, dt) {
    const A = arm[sd], sg = sd === 'L' ? 1 : -1, busy = H.wBusy, idle = H.wHang;
    // home: carried by the chest, a little below the chin; it sinks and softens when nothing is coming, and hangs in the break
    const a = HOME.easy, b = HOME.ready, h = HOME.hang; _p.set(sg * (a.p[0] + (b.p[0] - a.p[0]) * busy), a.p[1] + (b.p[1] - a.p[1]) * busy, a.p[2] + (b.p[2] - a.p[2]) * busy); _n.set(sg * (a.n[0] + (b.n[0] - a.n[0]) * busy), a.n[1] + (b.n[1] - a.n[1]) * busy, a.n[2] + (b.n[2] - a.n[2]) * busy);
    _qp.set(sg * h.p[0], h.p[1], h.p[2]); _qn.set(sg * h.n[0], h.n[1], h.n[2]); _p.lerp(_qp, idle); _n.lerp(_qn, idle);
    const k = 1 - 0.4 * busy; _p.x += k * 0.012 * Math.sin(now * 1.37 + sg); _p.y += k * 0.014 * Math.sin(now * 1.9 + 0.8 * sg) - H.bob * 0.011 * (1 + 0.5 * idle); _p.z += k * 0.012 * Math.sin(now * 1.13 + 2 * sg); _n.x += 0.05 * Math.sin(now * 0.9 + sg); _n.y += 0.05 * Math.sin(now * 1.21 + sg * 2);
    _p.applyQuaternion(_cq).add(chestP); _n.applyQuaternion(_cq); A.pole.set(sg * (0.42 + 0.25 * idle), -1, -0.12 - 0.5 * idle);
    // gestures, then the pads that are being asked for: later ones are laid over earlier ones, so a double jab flows from one into the next
    for (const g of H.acts) { const w = actHand(g, sd, 0, now); if (w > 0) lay(_p, _n, A.pole, _qp, _qn, _ql, w); }
    A.show = 0; A.cue = null;
    for (const c of H.cues) { if (c.hand !== sd) continue; const t = now - c.t; if (t < -0.9 || t > 0.9) continue;
      const D = SHOW[c.type + (c.low ? '_low' : '')], lead = Math.min(0.62 + c.jl, 0.88 * c.gap, c.since === undefined ? 9 : 0.80 * c.since, c.room), done = c.hitAt !== undefined ? (c.gone ? -0.02 : c.wait ? 0.06 : Math.max(0.09, c.hitAt - c.t + 0.09)) : c.next < 0.7 ? 0.12 : 0.24, rel = c.gone ? 0.24 : Math.min(0.40, 0.75 * c.next);
      const up = s5((t + lead) / (lead * 0.80)), w = up * (1 - s5((t - done) / rel)); if (w <= 0) continue;
      const quick = c.wait ? s3((0.46 - c.other) / 0.14) * (1 - s3((now - c.up + 0.05) / 0.45)) : s3((0.46 - Math.min(c.other, c.after)) / 0.14); _qp.set(sg * (D.p[0] + quick * (c.type === 'hook' ? c.wait ? 0.080 : 0.055 : 0.110)) + c.jx,D.p[1] + c.jy + (H.eyeY || 0) * (c.low ? 0.5 : 1), D.p[2] + c.jz); _qn.set(sg * D.n[0], D.n[1], D.n[2]).normalize(); _ql.set(sg * D.pole[0], D.pole[1], D.pole[2]);
      const draw = -0.030 * bump(t + 0.15, 0.17, 0.10), meet = (c.hitAt !== undefined && c.hitAt < c.t - 0.05 ? 0 : 0.050 * (c.power ? 1.35 : 1)) * bump(t - 0.012, 0.085, 0.17); _qp.addScaledVector(_qn, draw + meet + (c.nud || 0));      // a small draw-back, then into the punch
      const arc = Math.sin(Math.PI * clamp((t + lead) / (lead * 0.80), 0, 1)) * (t < 0 ? 1 : 0); _qp.addScaledVector(_qn, -0.045 * arc); _qp.y -= 0.02 * arc;      // the hand swings up on an arc, not along a ruler
      // the pad comes up on its own side first and only slides in to the middle once the other hand has been hit and is on its way out: the two never fight for the same spot
      const x0 = Math.min(-0.16, Math.max(-lead * 0.66, 0.03 - c.other)), wx = s5((t - x0) / (-0.045 - x0)) * (1 - s5((t - done) / (rel * (c.wait ? 0.52 : 0.62)))), px = _p.x + (_qp.x - _p.x) * wx; lay(_p, _n, A.pole, _qp, _qn, _ql, w); _p.x = px; A.show = Math.max(A.show, w); if (w > 0.35 && t < 0.3) A.cue = c; }
    // secondary motion: the arm trails quick changes of the body a touch, and the hit pushes it back
    _n.normalize(); if (A.nSm) { A.nSm.lerp(_n, 1 - Math.exp(-dt * 34)).normalize(); _n.copy(A.nSm); } else A.nSm = _n.clone();
    _p.x += A.d[0].x; _p.y += A.d[1].x; _p.z += A.d[2].x; if (A.sm) { A.sm.lerp(_p, 1 - Math.exp(-dt * 42)); _p.copy(A.sm); } else A.sm = _p.clone();
    // the two pads are solid things: they never pass through each other or through the coach's own face and chest
    { const hx = P[I.px], fz = 0.115 + 0.10 * Math.max(0, Math.min(1, (_p.y - 1.38) / 0.1)); const w = s3((0.23 - Math.abs(_p.x - hx)) / 0.08) * s3((_p.y - 0.95) / 0.08) * s3((1.85 - _p.y) / 0.08); if (w > 0 && _p.z < fz + 0.10) _p.z += (fz + 0.10 - _p.z) * w; }
    A.p.copy(_p); A.nLoc.copy(_n);
    return A;
  }
  /* ---- the whole body ------------------------------------------------------------------------------ */
  H.wBusy = 0; H.wHang = 0; H.bob = 0; H.phase = 0;
  const pose = new Float32Array(N);
  H.build = function (ctx, out) {
    const now = ctx.now, dt = ctx.dt > 0 ? ctx.dt : 0, spb = ctx.spb || 0.55, P = pose; P.set(BASE);
    waiting(now, dt); H.cues = H.cues.filter(c => now - c.t < 1.0); H.acts = H.acts.filter(a => now - a.t < 2.4);
    let near = 0; for (const c of H.cues) near = Math.max(near, bump(now - c.t + 0.25, 0.75, 0.85)); for (const a of H.acts) if (a.kind === 'swing' || a.kind === 'tap') near = Math.max(near, bump(now - a.t + 0.2, 0.7, 0.8));
    const ease = r => 1 - Math.exp(-dt * r); near = H.near = (H.near || 0) + (near - (H.near || 0)) * ease(11); H.wBusy += (Math.max(near, H.mood === 'ready' ? 0.55 : 0) - H.wBusy) * ease(9); H.wHang += ((H.mood === 'rest' ? 1 : 0) * (1 - near) - H.wHang) * ease(2.6);
    // rhythm: weight rolls from foot to foot over two beats, the knees give once a beat, and nothing repeats exactly
    const bt = ctx.beat || 0, live = H.energy * (1 - 0.45 * H.wHang), am = 0.85 + 0.25 * Math.sin(now * 0.61) + 0.12 * Math.sin(now * 1.07 + 1), ph = bt * Math.PI, side = Math.sin(ph + 0.35 * Math.sin(now * 0.43)), knee = 0.5 - 0.5 * Math.cos(2 * Math.PI * (bt - 0.10) - 0.35 * Math.sin(2 * Math.PI * bt)), still = 1 - 0.32 * near;
    H.bob += ((1 - knee) * live * am - H.bob) * (dt ? ease(16) : 1);
    P[I.px] += 0.027 * side * live * am * still; P[I.prol] += -0.030 * side * live * am * still; P[I.crol] += 0.030 * side * live * am * still; P[I.py] += (0.006 - 0.030 * (1 - knee)) * am * still * live; P[I.cyaw] += 0.045 * Math.sin(ph - 0.5) * live * still; P[I.pyaw] += 0.02 * side * live * still; P[I.cpit] += 0.012 * (1 - knee) * live;
    // breathing, and the slow drift of someone standing at ease
    H.brP = (H.brP || 0) + dt * (1.55 + 0.7 * H.wHang + 1.9 * H.tired); const br = Math.sin(H.brP); P[I.cpit] -= 0.010 * br * (1 + 1.4 * H.wHang + 2.2 * H.tired); P[I.py] += 0.004 * br * H.tired; P[I.hpit] += 0.012 * br * H.tired; P[I.px] += 0.008 * Math.sin(now * 0.53); P[I.pz] += 0.008 * Math.sin(now * 0.41 + 2); P[I.cyaw] += 0.022 * Math.sin(now * 0.47 + 1); P[I.crol] += 0.012 * Math.sin(now * 0.37);
    P[I.py] += 0.022 * H.wHang; P[I.cpit] -= 0.05 * H.wHang; P[I.ppit] -= 0.03 * H.wHang;      // standing taller in the break
    // the body behind each pad: shoulder comes forward with the hand that shows, hips a little earlier, then a short turn into the punch
    for (const c of H.cues) { const t = now - c.t, sg = c.hand === 'L' ? 1 : -1, A = c.ja * (c.power ? 1.3 : 1), w = Math.min(0.44, 0.9 * c.gap, c.room - 0.06), e = bump(t, w, 0.42) * A, eh = bump(t + 0.06, w, 0.46) * A, m = bump(t - 0.012, c.wait ? 0.15 : 0.10, 0.20) * A, load = bump(t + 0.20, Math.min(0.18, Math.max(0.06, c.room - 0.20)), 0.15) * A * Math.min(1, Math.max(0, c.room - 0.20) / 0.18);
      if (e + eh + load <= 0) continue; const y = c.type === 'hook' ? 0.30 : c.type === 'upper' ? 0.17 : 0.22;
      P[I.cyaw] -= sg * (y * e + 0.085 * m - 0.05 * load); P[I.pyaw] -= sg * (0.40 * y * eh + 0.03 * m); P[I.pz] += 0.012 * eh + 0.024 * m - 0.010 * load; P[I.px] += sg * (c.type === 'hook' ? -0.026 : 0.012) * eh; P[I.crol] += sg * (c.type === 'hook' ? 0.05 : -0.022) * e; P[I.hpit] += 0.03 * m;
      if (c.type === 'hook') { P[I.py] -= 0.016 * eh; P[I.px] -= sg * 0.014 * m; } if (c.type === 'upper') { P[I.py] -= 0.030 * eh + 0.012 * m; P[I.cpit] += 0.055 * e; }
      if (c.low) { P[I.py] -= 0.105 * eh; P[I.cpit] += 0.13 * e; P[I.ppit] += 0.07 * eh; P[I.pz] -= 0.030 * eh; } if (c.power) { P[I.py] -= 0.030 * bump(t + 0.10, Math.min(0.34, c.room - 0.10), 0.40); P[I.pz] += 0.015 * eh; } }
    let sw = 0;
    for (const a of H.acts) { const u = now - a.t, sg = a.hand === 'L' ? 1 : -1;
      if (a.kind === 'swing') { const load = bump(u + 0.36, 0.30, 0.26), thr = s5((u + 0.24) / 0.36) * (1 - s5((u - 0.20) / 0.50)), hip = s5((u + 0.32) / 0.34) * (1 - s5((u - 0.16) / 0.50)); sw = Math.max(sw, thr); P[I.cyaw] += sg * (0.46 * load - 0.62 * thr); P[I.pyaw] += sg * (0.20 * load - 0.36 * hip); P[I.py] -= 0.045 * load + 0.030 * thr; P[I.pz] += 0.13 * hip - 0.02 * load; P[I.px] += sg * (0.030 * load - 0.045 * hip); P[I.cpit] += 0.10 * thr; P[I.crol] += sg * (0.05 * load - 0.05 * thr);
        const o = a.hand === 'L' ? I.LF : I.RF; P[o + 4] += 0.34 * hip; P[o + 3] -= sg * 0.34 * hip; }
      if (a.kind === 'tap') { const e = bump(u, 0.17, 0.26), l = bump(u + 0.22, 0.18, 0.14); P[I.cyaw] -= sg * (0.30 * e - 0.07 * l); P[I.pyaw] -= sg * 0.12 * e; P[I.pz] += 0.055 * e; P[I.cpit] += 0.05 * e; }
      if (a.kind === 'clap') { const e = bump(u - 0.13, 0.30, 0.36); P[I.cpit] += 0.035 * e; P[I.hpit] += 0.10 * bump(u - 0.02, 0.10, 0.16) + 0.08 * bump(u - 0.29, 0.10, 0.18); P[I.py] -= 0.008 * e; }
      if (a.kind === 'nod') { P[I.hpit] += 0.17 * bump(u, 0.15, 0.20) + 0.10 * bump(u - 0.36, 0.14, 0.24); }
      if (a.kind === 'shake') { const e = bump(u - 0.40, 0.28, 0.46); P[I.crol] += sg * 0.07 * e; P[I.hyaw] += sg * 0.20 * e; P[I.hpit] += 0.13 * e; P[I.cyaw] += sg * 0.08 * e; }
      if (a.kind === 'cheer') { const e = s5((u + 0.05) / 0.42) * (1 - s5((u - 1.25) / 0.55)), q = Math.max(0, Math.sin(Math.max(0, u) * 9.2)); P[I.cpit] -= 0.13 * e; P[I.hpit] -= 0.10 * e; P[I.py] += (0.030 * q + 0.018) * e; P[I.LF + 4] += 0.35 * q * e; P[I.RF + 4] += 0.35 * q * e; }
      if (a.kind === 'come') { const e = bump(u - 0.15, 0.42, 0.62); P[I.cpit] += 0.05 * e; P[I.hpit] -= 0.05 * e * Math.sin(u * 10); P[I.pz] -= 0.015 * e; }
      if (a.kind === 'drive') { const e = bump(u - 0.10, 0.08, 0.50); P[I.pz] -= 0.055 * e; P[I.py] -= 0.022 * e; P[I.cpit] += 0.04 * e; } }
    if (H.rk) { const R = H.rk, u = now - R.t, K = R.k, sg = R.sg; if (R.step && now >= R.step.t0 - 0.13) { H.step(R.step.dx, R.step.dz, -R.step.dx * 0.5, Math.max(now + 0.02, R.step.t0), true); R.step = null; }
      if (R.back && u > 1.22 && !H.move) { H.step(R.back[0], R.back[1], -R.back[0] * 0.5, now + 0.24, false); R.back = null; }
      if (u > 2.4) H.rk = null; else if (u > 0) { const A = bump(u - 0.17, 0.17, 0.62), A2 = bump(u - 0.13, 0.11, 0.42), land = bump(u - 0.48, 0.18, 0.46), wob = Math.sin((u - 0.30) * 9.5) * bump(u - 0.62, 0.34, 0.80) * R.s, huff = bump(u - 1.28, 0.30, 0.62), F = bump(u - 0.84, 0.36, 0.62);
        if (R.kind === 'stagger') { P[I.cpit] -= K * (0.58 * A - 0.42 * F); P[I.ppit] -= K * (0.12 * A - 0.15 * F); P[I.pz] -= K * (0.070 * A + 0.060 * F); P[I.py] -= K * (0.080 * land + 0.012 * A + 0.040 * F); P[I.hpit] -= K * (0.36 * A2 - 0.14 * F); P[I.cyaw] += sg * K * 0.20 * A; P[I.crol] += K * 0.130 * wob; P[I.prol] -= K * 0.040 * wob; P[I.px] += K * 0.032 * wob; }
        else if (R.kind === 'spin') { const B = bump(u - 0.22, 0.21, 0.62); P[I.cyaw] += sg * K * 0.45 * A; P[I.pyaw] += sg * K * 0.22 * B; P[I.crol] -= sg * K * 0.16 * A; P[I.crol] += K * 0.080 * wob; P[I.px] += sg * K * 0.060 * A; P[I.py] -= K * (0.070 * land + 0.015 * F); P[I.hyaw] += sg * K * 0.32 * A2; P[I.hpit] += K * 0.06 * A2; P[I.cpit] += K * 0.34 * F; P[I.ppit] += K * 0.10 * F; P[I.pz] -= K * 0.040 * F; }
        else if (R.kind === 'lift') { P[I.py] += K * (0.032 * A2 - 0.092 * land - 0.018 * F); P[I.LF + 4] += K * 0.46 * A2; P[I.RF + 4] += K * 0.46 * A2; P[I.cpit] -= K * (0.34 * A - 0.36 * F); P[I.ppit] += K * 0.12 * F; P[I.hpit] -= K * 0.30 * A2; P[I.pz] -= K * 0.035 * A; P[I.crol] += K * 0.05 * wob; }
        else { const B = 0.75 * bump(u - 0.21, 0.20, 0.80) + 0.30 * bump(u - 0.75, 0.50, 0.75); P[I.cpit] += K * 0.58 * B; P[I.ppit] += K * 0.24 * B; P[I.pz] -= K * 0.135 * B; P[I.py] -= K * 0.070 * B; P[I.hpit] += K * 0.24 * bump(u - 0.24, 0.20, 0.60); P[I.crol] += K * 0.035 * wob; }
        P[I.hpit] += 0.12 * huff; P[I.cpit] += 0.06 * huff; P[I.py] -= 0.012 * huff; } }
    for (const k in sp) sp[k].step(dt); for (const sd of ['L', 'R']) { const A = arm[sd]; for (const q of A.d) q.step(dt); A.tilt.step(dt); A.roll.step(dt); }
    P[I.cyaw] += sp.cyaw.x; P[I.pyaw] += sp.pyaw.x; P[I.cpit] += sp.cpit.x; P[I.crol] += sp.crol.x; P[I.px] += sp.px.x; P[I.pz] += sp.pz.x; P[I.py] += sp.py.x;
    /* ---- feet: planted until they step ---- */
    const r = H.root, M = H.move; let air = 0, shift = 0, turn = 0, rx = r.x, rz = r.z, ry = r.yaw;
    if (M) { const u = (now - M.t0 + 0.12) / (M.t1 - M.t0 + 0.12), e = s5(u) * 0.5 + s3(u) * 0.5; rx = M.from.x + (M.to.x - M.from.x) * Math.min(1, e); rz = M.from.z + (M.to.z - M.from.z) * Math.min(1, e); ry = M.from.yaw + (M.to.yaw - M.from.yaw) * s5(u);
      if (u >= 1) { r.x = M.to.x; r.z = M.to.z; r.yaw = M.to.yaw; H.move = null; } }
    H.now = { x: rx, z: rz, yaw: ry }; const cy = Math.cos(ry), sy = Math.sin(ry);
    for (const sd of ['L', 'R']) { const f = feet[sd], m = f.mv, o = sd === 'L' ? I.LF : I.RF, sg = sd === 'L' ? 1 : -1; f.lift = 0; f.heel = 0;
      if (m) { const u = (now - m.t0) / m.T, q = bump(u - 0.45, 0.45, 0.55); if (u >= 0) { if (!m.from) m.from = { x: f.x, z: f.z, yaw: f.yaw }; const e = s5(u); f.x = m.from.x + (m.to.x - m.from.x) * e; f.z = m.from.z + (m.to.z - m.from.z) * e; f.yaw = m.from.yaw + (m.to.yaw - m.from.yaw) * e; } f.lift = m.h * q; f.heel = 0.30 * bump(u - 0.25, 0.75, 1.0); air += bump(u - 0.45, 0.85, 0.85); shift -= sg * bump(u - 0.30, 1.25, 1.1); if (u >= 1.7) f.mv = null; }
      const lx = f.x - rx, lz = f.z - rz; P[o] = lx * cy - lz * sy; P[o + 1] = lx * sy + lz * cy; P[o + 2] = f.lift; P[o + 3] = f.yaw - ry + (P[o + 3] - BASE[o + 3]);
      const light = clamp(0.5 - sg * side * 0.5, 0, 1); P[o + 4] += f.heel + (0.06 + 0.15 * light * am + 0.05 * knee) * live * (1 - 0.5 * near) * (1 - 0.6 * H.wHang); }      // the lighter foot rides up on its ball
    air = Math.min(1.2, air); P[I.py] += 0.022 * air; P[I.px] += 0.026 * shift; P[I.prol] += -0.03 * shift; H.air = air;
    // the head: eyes on the player whatever the shoulders do
    P[I.hyaw] = P[I.hyaw] + 0.18 * P[I.cyaw] + sp.hyaw.x + 0.03 * Math.sin(now * 0.7) * (1 + 3 * H.wHang) + (H.look || 0); P[I.hpit] = P[I.hpit] + 0.055 + sp.hpit.x + 0.15 * (P[I.cpit] - BASE[I.cpit]) + 0.015 * Math.sin(now * 0.9 + 1);
    /* ---- arms ---- */
    S.spine(P); chestP.copy(S.pos.Spine2); _cq.copy(S.Dc); const inv = _q2.copy(_cq).invert();
    const L = hand('L', now, P, dt), Lp = _o.copy(L.p), R = hand('R', now, P, dt);
    { let soon = null; for (const c of H.cues) if (c.hitAt === undefined && now < c.t + 0.12 && (!soon || c.t < soon.t)) soon = c; H.front = (H.front || 0) + ((soon && soon.t - now < 1 ? (soon.hand === 'L' ? 1 : -1) : H.front < 0 ? -1 : 1) - (H.front || 0)) * (dt ? 1 - Math.exp(-dt * 15) : 1);
      const dx = Lp.x - R.p.x, dy = Lp.y - R.p.y, dz = Lp.z - R.p.z, facing = s3((Math.min(L.nLoc.x * -1, R.nLoc.x) - 0.45) / 0.35) * (H.acts.some(a => a.kind === 'clap' && now - a.t > -0.45 && now - a.t < 0.75) ? 1 : 0), d = Math.hypot(dx, dy * 0.75, dz * 1.6), min = 0.255 - 0.200 * facing, over = Math.max(0, min - d); if (over > 0) { const k = over * 0.86 * (1 - facing) * H.front, m = over * 0.5 * facing; L.p.x += m; R.p.x -= m; L.p.z += k * 0.7; R.p.z -= k; L.p.y += k * 0.5; R.p.y -= k * 0.5; } }      // where the hands cross, the one about to be hit passes in front and the other slips under it
    for (const sd of ['L', 'R']) { const A = arm[sd], o = sd === 'L' ? I.LH : I.RH, side2 = sd === 'L' ? 'Left' : 'Right', sg = sd === 'L' ? 1 : -1;
      // the wobble of the pad on the wrist
      A.n.copy(A.nLoc); _ax.set(0, 1, 0).cross(A.n).normalize(); if (_ax.lengthSq() < 0.1) _ax.set(1, 0, 0); A.n.applyAxisAngle(_ax, -A.tilt.x * 0.9); A.n.applyAxisAngle(_t.set(0, 1, 0), A.roll.x * 0.6).normalize();
      // fingers carry on from the forearm as far as the way the pad faces allows, so the wrist never folds more than a wrist can
      const sh = _t.set(sg * 0.143, 0.055, -0.001).applyQuaternion(_cq).add(chestP);
      { _ax.subVectors(A.p, sh).normalize(); _el.copy(A.pole).addScaledVector(_ax, -A.pole.dot(_ax)).normalize(); if (!A.perp) A.perp = _el.clone(); _f.copy(A.perp).addScaledVector(_ax, -A.perp.dot(_ax)); if (_f.lengthSq() < 0.02) _f.copy(_el); _f.normalize(); const an = Math.atan2(_w.crossVectors(_f, _el).dot(_ax), _f.dot(_el)), st = dt ? an * (1 - Math.exp(-dt * 16)) : an, lim = dt ? dt * 11 : 9; A.pv = (A.pv || 0) + (clamp(st, -lim, lim) - (A.pv || 0)) * (dt ? 0.35 : 1); _f.applyAxisAngle(_ax, A.pv); A.perp.copy(_f); A.pole.copy(_f); }
      for (let it = 0; it < 3; it++) { _w.copy(A.p).addScaledVector(A.f, -PALM).addScaledVector(A.n, -THICK); elbow(sh, _w, A.pole, _el); _f.subVectors(_w, _el).normalize(); A.fore = A.fore || v(0, 1, 0); A.fore.copy(_f); _f.addScaledVector(A.n, -_f.dot(A.n)); const sure = s3((_f.length() - 0.12) / 0.35); _f.normalize(); A.f.lerp(_f, dt ? sure * (1 - Math.exp(-dt * 9)) : 0.7).addScaledVector(A.n, -A.f.dot(A.n)).normalize(); }
      _w.copy(A.p).addScaledVector(A.f, -PALM).addScaledVector(A.n, -THICK).sub(chestP).applyQuaternion(inv); P[o] = _w.x; P[o + 1] = _w.y; P[o + 2] = _w.z; _w.copy(A.pole).applyQuaternion(inv); P[o + 3] = _w.x; P[o + 4] = _w.y; P[o + 5] = _w.z;
      _w.copy(A.n).applyQuaternion(inv); P[o + 6] = _w.x; P[o + 7] = _w.y; P[o + 8] = _w.z; P[o + 9] = 0.12 + 0.55 * A.show * (1 - 0.6 * (A.cue && A.cue.low ? 1 : 0)) + (sw && A.pole ? 0.2 : 0); }
    // from the coach's own space out into the ring
    out.set(P); { const x = P[I.px], z = P[I.pz]; out[I.px] = rx + x * cy + z * sy; out[I.pz] = rz - x * sy + z * cy; out[I.pyaw] += ry; out[I.cyaw] += ry; out[I.hyaw] += ry; for (const o of [I.LF, I.RF]) { const a = P[o], b = P[o + 1]; out[o] = rx + a * cy + b * sy; out[o + 1] = rz - a * sy + b * cy; out[o + 3] += ry; } }
    H.rootQ = H.rootQ || new QT(); H.rootQ.setFromAxisAngle(_t.set(0, 1, 0), ry); C.hitNow = null; for (const c of H.cues) if (c.hitAt !== undefined && now - c.hitAt < 0.12) C.hitNow = c.hand; H.local = P; return out;
  };
  function elbow(sh, w, pole, out) { const a = S.len.ua, b = S.len.fa; _ax.subVectors(w, sh); const L = clamp(_ax.length(), 0.05, (a + b) * 0.992); _ax.normalize(); const cs = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sn = Math.sqrt(1 - cs * cs); out.copy(pole).addScaledVector(_ax, -pole.dot(_ax)).normalize().multiplyScalar(a * sn).addScaledVector(_ax, a * cs).add(sh); }
  /* ---- the hands themselves: the pad must face exactly where it is meant to, so the wrist is set after the body has been solved ---- */
  const solve = S.solve.bind(S), _m = new THREE.Matrix4(), _x = v(0, 0, 0), _y = v(0, 0, 0), _z = v(0, 0, 0), _hq = new QT();
  S.solve = function (P, dt) { solve(P, dt); S.lift.L = S.lift.R = 0;      // steps carry their own lift
    for (const sd of ['L', 'R']) { const A = arm[sd], side = sd === 'L' ? 'Left' : 'Right'; if (!H.rootQ) continue; _x.copy(A.f).applyQuaternion(H.rootQ); _y.copy(A.n).applyQuaternion(H.rootQ); _y.addScaledVector(_x, -_x.dot(_y)).normalize(); { _z.subVectors(S.wrist[sd], S.elbow[sd]).normalize(); const an = Math.acos(clamp(_z.dot(_x), -1, 1)), mx = 1.02, over = an > mx - 0.2 ? (an - mx + 0.2) - 0.2 * (1 - Math.exp(-Math.max(0, an - mx + 0.2) / 0.2)) : 0; if (over > 0) { _w.crossVectors(_x, _z).normalize(); _x.applyAxisAngle(_w, over); _y.applyAxisAngle(_w, over); } A.bend = an - over; } _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); S.figQ[side + 'Hand'].copy(_hq.setFromRotationMatrix(_m)).multiply(S.K[side + 'Hand']); S.bone[side + 'Hand'].quaternion.copy(S.figQ[side + 'ForeArm']).invert().multiply(S.figQ[side + 'Hand']); } };
  C.build = H.build;
  return H;
}
root.PFHolder = { create, SHOW, bump, s5, s3, clamp };
})(typeof window !== 'undefined' ? window : globalThis);
