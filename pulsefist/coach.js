/* coach.js — the shadow boxer: a human figure that throws every move of the routine in time with the music, as a guide.
   Nothing is pre-recorded. Each frame a pose is built from boxing mechanics (stance, hip and shoulder turn, foot pivot,
   weight shift, level change) and solved onto the skeleton: two-bone IK for arms and legs, feet planted on the floor,
   fists driven in the chest's own frame so a hook is "arm locked, body turns". Every move lands exactly on its beat.
   The body is coach_model.js (a rigged human, drawn as a silhouette); the gloves carry the hand colours of the targets.
   Exposes window.PFCoach = { create(opts) }. */
(function (root) {
'use strict';
const THREE = root.THREE;
if (!THREE || !THREE.Quaternion || !THREE.Matrix4 || !THREE.SkinnedMesh) { root.PFCoach = null; return; }
const V3 = THREE.Vector3, QT = THREE.Quaternion;
const v = (x, y, z) => new V3(x || 0, y || 0, z || 0);
const clamp = (x, a, b) => x < a ? a : x > b ? b : x, smooth = u => { u = clamp(u, 0, 1); return u * u * (3 - 2 * u); };
const AX = v(1, 0, 0), AY = v(0, 1, 0), AZ = v(0, 0, 1), XSP2 = v(0, 1.334, -0.002);      // the authoring figure's upper spine

/* ------------------------------------------------------------------ pose vector
   A pose is 41 numbers, in the figure's own space: +Z is forward (toward the opponent), +X the figure's left, Y up, metres.
   Hands live in the chest frame (origin at the upper spine, turning with the chest). */
const N = 41, I = { px: 0, py: 1, pz: 2, pyaw: 3, ppit: 4, prol: 5, cyaw: 6, cpit: 7, crol: 8, hyaw: 9, hpit: 10, LF: 11, RF: 16, LH: 21, RH: 31 };
// foot block: x, z, lift, yaw, heel · hand block: x y z, pole x y z, palm x y z, shoulder-forward
function lerpPose(a, b, t, out) { for (let i = 0; i < N; i++) out[i] = a[i] + (b[i] - a[i]) * t; return out; }
function mirrorPose(a, out) {
  out = out || new Float32Array(N); const t = new Float32Array(a);
  for (const k of [0, 3, 5, 6, 8, 9]) out[k] = -t[k]; for (const k of [1, 2, 4, 7, 10]) out[k] = t[k];
  for (const [d, s] of [[I.LF, I.RF], [I.RF, I.LF]]) { out[d] = -t[s]; out[d + 1] = t[s + 1]; out[d + 2] = t[s + 2]; out[d + 3] = -t[s + 3]; out[d + 4] = t[s + 4]; }
  for (const [d, s] of [[I.LH, I.RH], [I.RH, I.LH]]) { for (let k = 0; k < 9; k += 3) { out[d + k] = -t[s + k]; out[d + k + 1] = t[s + k + 1]; out[d + k + 2] = t[s + k + 2]; } out[d + 9] = t[s + 9]; }
  return out;
}

/* ------------------------------------------------------------------ skeleton + solver */
const DRIVEN = ['Hips', 'Spine', 'Spine1', 'Spine2', 'Neck', 'Head', 'LeftShoulder', 'LeftArm', 'LeftForeArm', 'LeftHand', 'RightShoulder', 'RightArm', 'RightForeArm', 'RightHand',
  'LeftUpLeg', 'LeftLeg', 'LeftFoot', 'LeftToeBase', 'RightUpLeg', 'RightLeg', 'RightFoot', 'RightToeBase'];
const PARENT = { Spine: 'Hips', Spine1: 'Spine', Spine2: 'Spine1', Neck: 'Spine2', Head: 'Neck', LeftShoulder: 'Spine2', LeftArm: 'LeftShoulder', LeftForeArm: 'LeftArm', LeftHand: 'LeftForeArm',
  RightShoulder: 'Spine2', RightArm: 'RightShoulder', RightForeArm: 'RightArm', RightHand: 'RightForeArm', LeftUpLeg: 'Hips', LeftLeg: 'LeftUpLeg', LeftFoot: 'LeftLeg', LeftToeBase: 'LeftFoot',
  RightUpLeg: 'Hips', RightLeg: 'RightUpLeg', RightFoot: 'RightLeg', RightToeBase: 'RightFoot' };

function ypr(yaw, pit, rol, out) {                       // Ry(yaw) · Rx(pitch) · Rz(roll)
  const cy = Math.cos(yaw / 2), sy = Math.sin(yaw / 2), cp = Math.cos(pit / 2), sp = Math.sin(pit / 2), cr = Math.cos(rol / 2), sr = Math.sin(rol / 2);
  return out.set(cy * sp * cr + sy * cp * sr, sy * cp * cr - cy * sp * sr, cy * cp * sr - sy * sp * cr, cy * cp * cr + sy * sp * sr);
}
const _mx = new THREE.Matrix4(), _a = v(), _b = v(), _c = v(), _hd = v();
const _qi = new QT(), _cp = v(), _ax = v(), _e0 = v();
// the chest as an ellipsoid in the chest's own frame (metres from the upper-spine joint): half-width, height, depth to the front (bust) and back, each with the arm's own thickness added
const CH = { rx: 0.142, cy: -0.07, ry: 0.25, cz: 0.012, rzf: 0.150, rzb: 0.125 };
function basisQ(prim, sec, out) {                        // rotation whose X is prim and whose Y is sec made square to it
  _a.copy(prim).normalize(); _b.copy(sec).addScaledVector(_a, -_a.dot(sec));
  if (_b.lengthSq() < 1e-8) _b.set(-_a.y, _a.x, 0).addScaledVector(_a, -_a.dot(_b)); _b.normalize(); _c.crossVectors(_a, _b);
  _mx.makeBasis(_a, _b, _c); return out.setFromRotationMatrix(_mx);
}

function Skeleton(model) {
  const S = this; S.bone = {}; S.restQ = {}; S.restP = {}; S.lp = {}; S.figQ = {}; S.pos = {}; S.K = {};
  model.updateMatrixWorld(true);
  { let l = null, r = null; model.traverse(o => { if (o.isBone && /LeftToeBase$/.test(o.name)) l = o; if (o.isBone && /LeftFoot$/.test(o.name)) r = o; });     // turn a figure that faces -Z round to face +Z
    if (l && r && l.getWorldPosition(v()).z < r.getWorldPosition(v()).z) { model.rotation.y += Math.PI; model.updateMatrixWorld(true); } }
  { let arm = null; model.traverse(o => { if (o.isBone && /LeftArm$/.test(o.name)) arm = o; });           // the moves were authored for shoulders at 1.438 m: scale the figure to that
    if (arm) { const y = arm.getWorldPosition(v()).y; if (y > 0.5 && Math.abs(y - 1.438) > 0.01) { model.scale.multiplyScalar(1.438 / y); model.updateMatrixWorld(true); } } }
  model.traverse(o => { if (o.isBone) { const n = o.name.replace(/^mixamorig:?/, ''); S.bone[n] = o; S.restQ[n] = o.getWorldQuaternion(new QT()); S.restP[n] = o.getWorldPosition(v()); } });
  for (const n of DRIVEN) { if (!S.bone[n]) throw new Error('coach: bone missing: ' + n); S.figQ[n] = new QT(); S.pos[n] = v(); }
  // rest offsets in the parent's rest frame (metres): child = parentPos + parentFigQ · K · lp, with K folding the rest rotation away
  for (const n of DRIVEN) { const p = PARENT[n]; if (p) S.lp[n] = S.restP[n].clone().sub(S.restP[p]).applyQuaternion(S.restQ[p].clone().invert()); }
  const hipsParent = S.bone.Hips.parent; S.hipsParentInv = new THREE.Matrix4().copy(hipsParent.matrixWorld).invert(); S.hipsParentQInv = hipsParent.getWorldQuaternion(new QT()).invert();
  const child = { LeftArm: 'LeftForeArm', LeftForeArm: 'LeftHand', RightArm: 'RightForeArm', RightForeArm: 'RightHand', LeftUpLeg: 'LeftLeg', LeftLeg: 'LeftFoot', RightUpLeg: 'RightLeg', RightLeg: 'RightFoot' };
  const q = new QT(), u0 = v(), n0 = v();
  for (const n in child) {                               // C = (rest basis)^-1 · restQ, so figQ = desired basis · C
    u0.copy(S.restP[child[n]]).sub(S.restP[n]).normalize(); n0.crossVectors(/Leg/.test(n) ? AZ : v(0, 0, -1), u0);
    S.K[n] = basisQ(u0, n0, q).clone().invert().multiply(S.restQ[n]);
  }
  for (const side of ['Left', 'Right']) {
    const mid = S.bone[side + 'HandMiddle1']; u0.copy(mid.getWorldPosition(v())).sub(S.restP[side + 'Hand']).normalize();
    S.K[side + 'Hand'] = basisQ(u0, v(0, -1, 0), q).clone().invert().multiply(S.restQ[side + 'Hand']);
    S['palm' + side] = v(0, -1, 0).applyQuaternion(S.restQ[side + 'ForeArm'].clone().invert());      // palm normal as the forearm carries it
    S['ank' + side] = S.restP[side + 'Foot'].clone().sub(S.restP[side + 'ToeBase']);                   // ankle relative to the ball of the foot
  }
  S.len = { ua: S.restP.LeftForeArm.distanceTo(S.restP.LeftArm), fa: S.restP.LeftHand.distanceTo(S.restP.LeftForeArm), th: S.restP.LeftLeg.distanceTo(S.restP.LeftUpLeg), sh: S.restP.LeftFoot.distanceTo(S.restP.LeftLeg) };
  S.ballY = S.restP.LeftToeBase.y; S.wrist = { L: v(), R: v() }; S.elbow = { L: v(), R: v() }; S.knee = { L: v(), R: v() };
  S.Dp = new QT(); S.Dc = new QT(); S.Dh = new QT(); S.lift = { L: 0, R: 0 }; S.prevBall = { L: null, R: null };
}
const _q = new QT(), _q2 = new QT(), _d = v(), _perp = v(), _e = v(), _w = v(), _n = v(), _f = v(), _u = v(), _t = v(), _t2 = v();
Skeleton.prototype.fk = function (n) { const p = PARENT[n]; this.pos[n].copy(this.lp[n]).applyQuaternion(this.figQ[p]).add(this.pos[p]); };
Skeleton.prototype.setD = function (n, D) { this.figQ[n].copy(D).multiply(this.restQ[n]); };
// spine only: where the chest frame sits for a pose (used when authoring hands in figure space)
Skeleton.prototype.spine = function (P) {
  const S = this; ypr(P[I.pyaw], P[I.ppit], P[I.prol], S.Dp); ypr(P[I.cyaw], P[I.cpit], P[I.crol], S.Dc);
  S.pos.Hips.copy(S.restP.Hips); S.pos.Hips.x += P[I.px]; S.pos.Hips.y += P[I.py]; S.pos.Hips.z += P[I.pz];
  S.setD('Hips', S.Dp); S.setD('Spine', _q.copy(S.Dp).slerp(S.Dc, 0.34)); S.fk('Spine'); S.setD('Spine1', _q.copy(S.Dp).slerp(S.Dc, 0.67)); S.fk('Spine1'); S.setD('Spine2', S.Dc); S.fk('Spine2');
};
function ik2(Sh, W, a, b, pole, E, maxF) {              // W is pulled in if out of reach; E gets the middle joint; _d the reach direction, _perp the bend direction
  _d.subVectors(W, Sh); let L = _d.length(); const mx = (a + b) * maxF, mn = Math.abs(a - b) + 0.02;
  if (L > mx) { W.copy(Sh).addScaledVector(_d, mx / L); L = mx; } else if (L < mn) { W.copy(Sh).addScaledVector(_d, mn / Math.max(L, 1e-5)); L = mn; }
  _d.subVectors(W, Sh).normalize(); _perp.copy(pole).addScaledVector(_d, -_d.dot(pole));
  if (_perp.lengthSq() < 1e-6) _perp.set(0, -1, 0).addScaledVector(_d, _d.y); _perp.normalize();
  const cs = clamp((a * a + L * L - b * b) / (2 * a * L), -1, 1), sn = Math.sqrt(1 - cs * cs);
  E.copy(Sh).addScaledVector(_d, a * cs).addScaledVector(_perp, a * sn);
}
Skeleton.prototype.solve = function (P, dt) {
  const S = this, L = S.len;
  for (let pass = 0; pass < 3; pass++) {                 // drop the hips a touch if a leg would over-straighten
    S.spine(P); if (pass) S.pos.Hips.y -= S._drop;
    if (pass) { S.fk('Spine'); S.fk('Spine1'); S.fk('Spine2'); }
    let over = 0;
    for (const sd of ['L', 'R']) {
      const side = sd === 'L' ? 'Left' : 'Right', o = sd === 'L' ? I.LF : I.RF, yaw = P[o + 3], heel = P[o + 4];
      S.fk(side + 'UpLeg');
      ypr(yaw, heel, 0, _q); _t.copy(S['ank' + side]).applyQuaternion(_q);
      _w.set(P[o] + _t.x, S.ballY + P[o + 2] + S.lift[sd] + _t.y, P[o + 1] + _t.z);
      over = Math.max(over, _w.distanceTo(S.pos[side + 'UpLeg']) - (L.th + L.sh) * 0.996);
      S.setD(side + 'Foot', _q); S.setD(side + 'ToeBase', ypr(yaw, 0, 0, _q2));
      const ky = yaw * 0.8 + P[I.pyaw] * 0.12, kd = clamp((heel - 1.0) * 1.4, 0, 1); _t2.set(Math.sin(ky) * (1 - kd), -kd, Math.cos(ky) * (1 - kd));      // knee follows the toes; a foot folded up behind sends it down
      ik2(S.pos[side + 'UpLeg'], _w, L.th, L.sh, _t2, _e, 0.996);
      _u.subVectors(_e, S.pos[side + 'UpLeg']).normalize(); _f.subVectors(_w, _e).normalize(); _n.crossVectors(_perp, _u);
      S.figQ[side + 'UpLeg'].copy(basisQ(_u, _n, _q)).multiply(S.K[side + 'UpLeg']); S.figQ[side + 'Leg'].copy(basisQ(_f, _n, _q)).multiply(S.K[side + 'Leg']);
      S.pos[side + 'Leg'].copy(_e); S.pos[side + 'Foot'].copy(_w); S.knee[sd].copy(_e);
    }
    if (over <= 1e-4) break; S._drop = (pass ? S._drop : 0) + over * 1.15;
  }
  ypr(P[I.hyaw], P[I.hpit], 0, S.Dh); S.setD('Neck', _q.copy(S.Dc).slerp(S.Dh, 0.5)); S.fk('Neck'); S.setD('Head', S.Dh); S.fk('Head');
  const o3 = S.pos.Spine2;
  for (const sd of ['L', 'R']) {
    const side = sd === 'L' ? 'Left' : 'Right', o = sd === 'L' ? I.LH : I.RH, sg = sd === 'L' ? -1 : 1;
    _w.set(P[o], P[o + 1], P[o + 2]).applyQuaternion(S.Dc).add(o3);
    _q.copy(S.Dc).multiply(_q2.setFromAxisAngle(AY, sg * 0.28 * P[o + 9])); S.setD(side + 'Shoulder', _q); S.fk(side + 'Shoulder'); S.fk(side + 'Arm');
    // the shoulder girdle is a joint too: it rolls forward and lifts toward the chin as the arm reaches, and sits a little high in the guard
    { const r0 = S.pos[side + 'Arm'].distanceTo(_w) / (L.ua + L.fa), ext = smooth((r0 - 0.68) / 0.3), high = smooth((_w.y - S.pos[side + 'Arm'].y + 0.14) / 0.26);
      _q.copy(S.Dc).multiply(_q2.setFromAxisAngle(AY, sg * 0.28 * (P[o + 9] + 0.55 * ext))).multiply(_q2.setFromAxisAngle(AZ, -sg * (0.09 * high + 0.15 * ext)));
      S.setD(side + 'Shoulder', _q); S.fk(side + 'Shoulder'); S.fk(side + 'Arm'); }
    const Sh = S.pos[side + 'Arm'];
    _t.set(P[o + 3], P[o + 4], P[o + 5]).applyQuaternion(S.Dc);
    ik2(Sh, _w, L.ua, L.fa, _t, _e, 0.992);
    // arms are solid: if the elbow or the arm near it would sink into the chest, swing the elbow round the shoulder–wrist line until it clears
    { _qi.copy(S.Dc).invert(); const inside = () => { let m = 9; for (const [a, b, k] of [[Sh, _e, 1], [Sh, _e, 0.62], [_e, _w, 0.3], [_e, _w, 0.6]]) { _cp.copy(b).sub(a).multiplyScalar(k).add(a).sub(o3).applyQuaternion(_qi);
          const x = _cp.x / CH.rx, y = (_cp.y - CH.cy) / CH.ry, z = (_cp.z - CH.cz) / (_cp.z > CH.cz ? CH.rzf : CH.rzb); m = Math.min(m, x * x * x * x + y * y + z * z); } return m; };
      _ax.subVectors(_w, Sh).normalize(); _e0.subVectors(_e, Sh); const at = th => { _e.copy(_e0).applyAxisAngle(_ax, th).add(Sh); return inside(); };
      const prev = (S.swing || (S.swing = { L: 0, R: 0 }))[sd]; let want = 0;
      if (inside() < 1) {
        const find = dir => { let lo = 0, hi = 0, ok = false; for (let k = 1; k <= 26; k++) { hi = k * 0.06 * dir; if (at(hi) >= 1) { ok = true; break; } lo = hi; } if (!ok) return null;
          for (let k = 0; k < 5; k++) { const mid = (lo + hi) / 2; if (at(mid) >= 1) hi = mid; else lo = mid; } at(hi); return [hi, _e.y]; };
        const A = find(1), B = find(-1);                 // either way round: take the one that keeps the elbow lower
        const pick = !A ? B : !B ? A : (A[1] <= B[1] ? A : B);
        if (pick) { want = pick[0]; for (let k = 0; k < 10; k++) { at(want); if (_e.y <= Sh.y - 0.07) break; want *= 0.8; } } }      // rear hand on the chin, elbow in: never out and up
      const step = dt > 0 ? Math.max(0.02, dt * 5) : 9, th = prev + Math.max(-step, Math.min(step, want - prev)); S.swing[sd] = th; at(th); }      // eased, so the elbow never pops
    _u.subVectors(_e, Sh).normalize(); _f.subVectors(_w, _e).normalize(); _n.crossVectors(_perp, _u);
    S.figQ[side + 'Arm'].copy(basisQ(_u, _n, _q)).multiply(S.K[side + 'Arm']);
    const fq = S.figQ[side + 'ForeArm'].copy(basisQ(_f, _n, _q)).multiply(S.K[side + 'ForeArm']);
    _t.set(P[o + 6], P[o + 7], P[o + 8]).applyQuaternion(S.Dc); _t.addScaledVector(_f, -_f.dot(_t));          // palm normal, square to the forearm
    if (_t.lengthSq() < 1e-6) _t.copy(_n); _t.normalize();
    _t2.copy(S['palm' + side]).applyQuaternion(fq); const ang = Math.atan2(_f.dot(_c.crossVectors(_t2, _t)), _t2.dot(_t));
    fq.premultiply(_q2.setFromAxisAngle(_f, ang * 0.5));                                                         // the forearm takes half the wrist turn
    // the wrist: cocked so the glove covers the face while the arm is folded, straight behind the knuckles as the arm extends
    { const flex = 1 - smooth((Sh.distanceTo(_w) / (L.ua + L.fa) - 0.52) / 0.28); _hd.copy(S.pos.Head); _hd.y += 0.04; _hd.sub(_w); _hd.addScaledVector(_f, -_f.dot(_hd));
      if (_hd.lengthSq() > 1e-6) _hd.normalize(); _hd.multiplyScalar(0.34 * flex).add(_f).normalize(); _t.addScaledVector(_hd, -_hd.dot(_t)).normalize(); }
    S.figQ[side + 'Hand'].copy(basisQ(_hd, _t, _q)).multiply(S.K[side + 'Hand']);
    S.pos[side + 'ForeArm'].copy(_e); S.pos[side + 'Hand'].copy(_w); S.wrist[sd].copy(_w); S.elbow[sd].copy(_e);
  }
  // write to the bones
  const hb = S.bone.Hips; hb.position.copy(S.pos.Hips).applyMatrix4(S.hipsParentInv); hb.quaternion.copy(S.hipsParentQInv).multiply(S.figQ.Hips);
  for (const n of DRIVEN) if (PARENT[n]) S.bone[n].quaternion.copy(S.figQ[PARENT[n]]).invert().multiply(S.figQ[n]);
  // a foot that travels is picked up off the floor (steps), a foot that pivots is not
  for (const sd of ['L', 'R']) {
    const o = sd === 'L' ? I.LF : I.RF, pb = S.prevBall[sd]; let want = 0;
    if (pb && dt > 0) want = Math.min(0.07, Math.hypot(P[o] - pb[0], P[o + 1] - pb[1]) / dt * 0.055);
    S.lift[sd] += (want - S.lift[sd]) * Math.min(1, (dt || 0.016) * 18); S.prevBall[sd] = [P[o], P[o + 1]];
  }
};

/* ------------------------------------------------------------------ the moves (authored for an orthodox boxer: left foot and left hand lead) */
function Book(S) {
  const B = this; B.S = S;
  const base = new Float32Array(N);
  // The moves were authored on a figure with shoulders 0.152 m out and arms 0.561 m long. Hand targets are kept relative to the
  // shoulder and scaled by arm length, so every pose keeps its arm shape (elbow angles, reach) on any body.
  const XSH = v(0.152, 0.104, -0.048), XLEN = 0.561, SH = S.restP.LeftArm.clone().sub(S.restP.Spine2), KL = (S.len.ua + S.len.fa) / XLEN;
  const DHEAD = S.restP.Head.y - 1.596;                                   // head-height targets follow the head
  const retarget = (P, o, side) => { const sx = side, xs = v(XSH.x * sx, XSH.y, XSH.z), ns = v(SH.x * sx, SH.y, SH.z);
    P[o] = ns.x + (P[o] - xs.x) * KL; P[o + 1] = ns.y + (P[o + 1] - xs.y) * KL; P[o + 2] = ns.z + (P[o + 2] - xs.z) * KL; };
  const DROP = 0.035;                                                      // knees properly bent: the whole book sits this much lower than it was authored
  function mk(spec, from) {                              // spec fields override `from`; hand `w` is a figure-space point, `c` a chest-frame point
    const P = new Float32Array(from || base);
    if (spec.p) { P[0] = spec.p[0]; P[1] = spec.p[1] - (spec.nodrop ? 0 : DROP); P[2] = spec.p[2]; }
    const RND = spec.nodrop ? 0 : 1;                      // a boxer is rounded: pelvis tucked under, chest curled over it, chin down behind the shoulder
    if (spec.pr) { P[3] = spec.pr[0]; if (spec.pr.length > 1) { P[4] = spec.pr[1] - 0.10 * RND; P[5] = spec.pr[2] || 0; } }
    if (spec.c) { P[6] = spec.c[0]; if (spec.c.length > 1) { P[7] = spec.c[1] + 0.10 * RND; P[8] = spec.c[2] || 0; } }
    if (spec.h) { P[9] = spec.h[0]; P[10] = spec.h[1] + 0.08 * RND; }
    for (const [k, o] of [['lf', I.LF], ['rf', I.RF]]) if (spec[k]) { const f = spec[k]; P[o] = f[0]; P[o + 1] = f[1]; P[o + 3] = f[2]; P[o + 4] = f[3]; P[o + 2] = f[4] || 0; }
    for (const [k, o] of [['L', I.LH], ['R', I.RH]]) if (spec[k]) {
      const h = spec[k];
      if (h.w) { S.spine(P); _t.set(h.w[0], h.w[1] - (spec.nodrop ? 0 : DROP) + (h.head ? DHEAD : 0), h.w[2]).sub(S.pos.Spine2).sub(_t2.copy(S.restP.Spine2).sub(XSP2)).applyQuaternion(_q.copy(S.Dc).invert()); P[o] = _t.x; P[o + 1] = _t.y; P[o + 2] = _t.z; if (!h.abs) retarget(P, o, k === 'L' ? 1 : -1); }
      if (h.face) { S.spine(P); ypr(P[9], P[10], 0, S.Dh); S.setD('Neck', _q.copy(S.Dc).slerp(S.Dh, 0.5)); S.fk('Neck'); S.setD('Head', S.Dh); S.fk('Head');      // a guarding hand: a point beside the jaw, carried by the head
        _t.set(h.face[0], h.face[1], h.face[2]).applyQuaternion(ypr(P[9], 0, 0, _q2)).add(S.pos.Head).sub(S.pos.Spine2).applyQuaternion(_q.copy(S.Dc).invert()); P[o] = _t.x; P[o + 1] = _t.y; P[o + 2] = _t.z; }
      if (h.reach) { const side = k === 'L' ? 'Left' : 'Right'; S.spine(P); S.setD(side + 'Shoulder', S.Dc); S.fk(side + 'Shoulder'); S.fk(side + 'Arm'); const r = h.reach, n = Math.hypot(r[0], r[1], r[2]), Lr = (S.len.ua + S.len.fa) * (r[3] || 0.97) / n;
        _t.set(r[0] * Lr, r[1] * Lr, r[2] * Lr).add(S.pos[side + 'Arm']).sub(S.pos.Spine2).applyQuaternion(_q.copy(S.Dc).invert()); P[o] = _t.x; P[o + 1] = _t.y; P[o + 2] = _t.z; }
      if (h.c) { P[o] = h.c[0]; P[o + 1] = h.c[1]; P[o + 2] = h.c[2]; if (!h.raw) retarget(P, o, k === 'L' ? 1 : -1); }
      if (h.pole) { P[o + 3] = h.pole[0]; P[o + 4] = h.pole[1]; P[o + 5] = h.pole[2]; }
      if (h.palm === 'face') { P[o + 6] = -P[o]; P[o + 7] = 0.22 - P[o + 1]; P[o + 8] = 0.03 - P[o + 2]; }      // palm turned to the boxer's own face
      else if (h.palm) { P[o + 6] = h.palm[0]; P[o + 7] = h.palm[1]; P[o + 8] = h.palm[2]; }
      if (h.sh !== undefined) P[o + 9] = h.sh;
    }
    return P;
  }
  B.mk = mk;
  const LF = [0.15, 0.20, -0.15, 0], RF = [-0.16, -0.20, -0.58, 0.34];
  // Guard: bladed stance, lead foot forward, rear heel light, knees soft, chin down, lead fist out in front of the cheek, rear fist on the chin, elbows in
  const G = B.guard = mk({ p: [0, -0.07, -0.02], pr: [-0.40, 0.09, 0], c: [-0.34, 0.22, 0], h: [-0.05, 0.10], lf: LF, rf: RF,
    L: { w: [0.12, 1.47, 0.34], pole: [0.35, -1, -0.15], palm: [-1, 0, 0.25], sh: 0.6 }, R: { w: [-0.07, 1.45, 0.13], pole: [-0.5, -1, -0.15], palm: [1, 0, 0.3], sh: 0.3 } });
  const chinL = [0.10, 1.46, 0.17], chinR = [-0.05, 1.45, 0.11];
  const FL = [0.135, -0.11, 0.17], FR = [-0.115, -0.11, 0.13];      // guarding gloves: wrist just below and beside the jaw, so the glove covers the cheek
  // Rest: standing easier and more upright, but the hands never drop — gloves stay by the cheeks, elbows in (the habit to build)
  B.relaxed = mk({ p: [0, -0.04, -0.02], pr: [-0.5, 0.03, 0], c: [-0.42, 0.08, 0], h: [0, 0.04], L: { w: [0.13, 1.44, 0.27] }, R: { w: [-0.09, 1.43, 0.15] } }, G);
  const SQ = B.square = mk({ nodrop: 1, p: [0, -0.015, 0], pr: [0, 0, 0], c: [0, 0.02, 0], h: [0, 0], lf: [0.13, 0.085, 0.14, 0], rf: [-0.13, 0.085, -0.14, 0],
    L: { c: [0.235, -0.415, 0.03], pole: [0.3, 0, -1], palm: [-1, 0, 0], sh: 0 }, R: { c: [-0.235, -0.415, 0.03], pole: [-0.3, 0, -1], palm: [1, 0, 0], sh: 0 } });

  const M = B.moves = {};
  const fistX = (P, o) => { S.spine(P); return _t.set(P[o], P[o + 1], P[o + 2]).applyQuaternion(S.Dc).add(S.pos.Spine2).x; };
  function centre(o, poses, x0 = 0) {                       // turn the chest (all phases alike, so the arm stays locked) until the fist lands on the centre line
    const hit = poses[1];
    for (let it = 0; it < 6; it++) { const x = fistX(hit, o) - x0; if (Math.abs(x) < 0.002) break; hit[I.cyaw] += 0.01; const x2 = fistX(hit, o) - x0; hit[I.cyaw] -= 0.01; const d = (x2 - x) / 0.01; if (Math.abs(d) < 1e-3) break;
      const step = Math.max(-0.35, Math.min(0.35, -x / d)); for (const P of poses) if (P) P[I.cyaw] += step; }
  }
  const def = (name, o) => { M[name] = o; o.name = name; if (!o.load) o.load = o.hit; if (!o.follow) o.follow = o.hit;
    const m = /^(jab|cross|lhook|rhook|lupper|rupper)/.exec(name); if (m && Math.abs(KL - 1) > 0.02) {
      if (/hook|upper/.test(name)) {                // build the arm from this body's own bone lengths: upper-arm and forearm directions per punch
        const lead = /^l/.test(name), oh = lead ? I.LH : I.RH, sg = lead ? 1 : -1, low = /_low/.test(name), n = (x, y, z) => v(x, y, z).normalize();
        // hook: elbow out to the side at shoulder height, opening to ~100°, fist out in front at jaw height — the shoulder turn swings it
        // uppercut: elbow in front of the ribs below the fist, ~100°, fist driven up to chin height about 30 cm out, palm in
        const sh = v(SH.x * sg, SH.y, SH.z), D = /hook/.test(name)
          ? (low ? [n(sg * 0.6, -0.5, 0.62), n(-sg * 0.55, 0.03, 0.83)] : lead ? [n(0.966, -0.45, 0.03), n(0.015, 0.50, 0.996)] : [n(sg * 0.66, 0.22, 0.75), n(-sg * 0.80, 0.03, 0.60)])
          : (low ? [n(-sg * 0.15, -0.6, 0.79), n(-sg * 0.05, 0.6, 0.8)] : [n(-sg * 0.15, -0.66, 0.74), n(-sg * 0.05, 0.80, 0.60)]);
        const el = sh.clone().addScaledVector(D[0], S.len.ua), fi = el.clone().addScaledVector(D[1], S.len.fa * 0.985);
        const set = P => { P[oh] = fi.x; P[oh + 1] = fi.y; P[oh + 2] = fi.z; };
        set(o.hit); if (/hook/.test(name)) { if (o.load !== o.hit) set(o.load); if (o.follow !== o.hit) set(o.follow); } else if (o.follow !== o.hit) { set(o.follow); o.follow[oh + 1] += 0.02; }
        const pole = /hook/.test(name) ? [sg, low ? -0.6 : lead ? -0.85 : -0.02, -0.3] : [sg * 0.25, -1, 0.15]; for (const P of (/hook/.test(name) ? [o.load, o.hit, o.follow] : [o.hit, o.follow])) { P[oh + 3] = pole[0]; P[oh + 4] = pole[1]; P[oh + 5] = pole[2]; }
      } const o2 = /^(jab|lhook|lupper)/.test(name) ? I.LH : I.RH;
      const ps = [o.load === o.hit ? null : o.load, o.hit, o.follow === o.hit ? null : o.follow]; if (o.side) { /* thrown to its own side: no centring */ } else if (/hook/.test(name)) centre(o2, ps, name === 'lhook' ? 0.08 : 0); /* the lead hook at head height lands in front of its own shoulder, as in the reference */ else centre(o2, [null, o.hit, o.follow === o.hit ? null : o.follow]); } };
  const CROLL = -0.08;                                    // side bend with the turn: the punching shoulder rides a little higher, the head slips off the line
  for (const low of [0, 1]) {
    const sfx = low ? '_low' : '', dy = low ? -0.15 : 0, lean = low ? 0.16 : 0, ty = low ? 1.10 : 1.47;       // body shots: bend the knees and take the level down
    // 1 · JAB — lead hand straight out and straight back, lead shoulder to the chin, small step, rear hand stays home
    def('jab' + sfx, { pre: 0.17, snap: 0.11, fol: 0.05, post: 0.22,
      load: mk({ p: [0, -0.075 + dy * 0.5, -0.02], c: [-0.30, 0.22 + lean * 0.5, 0] }, G),
      hit: mk({ p: [0.02, -0.08 + dy, 0.07], pr: [-0.72, 0.06 + lean * 0.4, 0], c: [-0.95, 0.24 + lean, 0.04], h: [-0.05, 0.18], lf: [0.15, 0.25, -0.15, 0],
        L: { w: [0.02, ty - (low ? 0 : 0.04), 0.705], abs: 1, head: !low, pole: [0.5, -1, 0], palm: [0, -1, 0], sh: 1 }, R: { face: FR } }, G) });
    // 2 · CROSS — rear foot pivots on the ball, rear hip and shoulder drive through, weight to the lead leg, lead hand back to the chin
    def('cross' + sfx, { pre: 0.21, snap: 0.13, fol: 0.05, post: 0.24,
      load: mk({ p: [0, -0.08 + dy * 0.5, -0.03], pr: [-0.46, 0.06, 0], c: [-0.44, 0.22 + lean * 0.5, 0] }, G),
      hit: mk({ p: [0.05, -0.11 + dy, 0.085], pr: [0.22, 0.08 + lean * 0.4, 0], c: [0.62, 0.26 + lean, CROLL], h: [0.02, 0.12], rf: [-0.16, -0.20, -0.46, 0.50],
        R: { w: [0.0, ty - (low ? 0.01 : 0.05), 0.78], abs: 1, head: !low, pole: [-0.2, -1, 0], palm: [0, -1, 0], sh: 1 }, L: { face: FL, sh: 0 } }, G) });
    // 3 · LEAD HOOK — elbow up to shoulder height and bent to a right angle, pivot on the lead foot, hips and shoulders turn as one; the arm stays locked and the body carries it
    const hw = low ? 1.13 : 1.50, hp = low ? -0.3 : 0;
    const lhHit = mk({ p: [-0.04, -0.08 + dy, -0.04], pr: [-0.74, 0.06, 0], c: [-0.86, 0.20 + lean, -CROLL], lf: [0.15, 0.20, -0.60, 0.30], rf: [-0.16, -0.20, -0.80, 0.06], L: { w: [0.0, hw, 0.50], pole: [1, hp, -0.5], palm: [-1, 0, -0.2], sh: 0.2 }, R: { face: FR } }, G);
    const hookL = { raw: 1, c: [lhHit[I.LH], lhHit[I.LH + 1], lhHit[I.LH + 2]], pole: [1, hp, -0.5], palm: [-1, 0, -0.2], sh: 0.2 };
    def('lhook' + sfx, { pre: 0.25, snap: 0.15, fol: 0.07, post: 0.31,
      load: mk({ p: [0.03, -0.09 + dy, 0.0], pr: [-0.36, 0.06, 0], c: [-0.22, 0.20 + lean, 0], L: hookL }, G), hit: lhHit,
      follow: mk({ p: [-0.04, -0.08 + dy, -0.045], pr: [-0.88, 0.06, 0], c: [-1.0, 0.20 + lean, -CROLL], lf: [0.15, 0.20, -0.66, 0.33], rf: [-0.16, -0.20, -0.80, 0.06], L: hookL, R: { face: FR } }, G) });
    // 4 · REAR HOOK — same shape from the back hand, with the rear-foot pivot of the cross
    const rhHit = mk({ p: [0.07, -0.17 + dy, 0.05], pr: [0.22, 0.07, 0], c: [0.66, 0.22 + lean, CROLL * 1.2], h: [0.02, 0.10], rf: [-0.16, -0.20, -0.50, 0.50], R: { w: [0.0, hw, 0.56], pole: [-1, hp, -0.5], palm: [1, 0, -0.2], sh: 0.2 }, L: { face: FL, sh: 0 } }, G);
    const hookR = { raw: 1, c: [rhHit[I.RH], rhHit[I.RH + 1], rhHit[I.RH + 2]], pole: [-1, hp, -0.5], palm: [1, 0, -0.2], sh: 0.2 };
    def('rhook' + sfx, { pre: 0.26, snap: 0.16, fol: 0.07, post: 0.32,
      load: mk({ p: [-0.03, -0.09 + dy, -0.02], pr: [-0.44, 0.06, 0], c: [-0.46, 0.20 + lean, 0], R: hookR }, G), hit: rhHit,
      follow: mk({ p: [0.07, -0.17 + dy, 0.055], pr: [0.28, 0.07, 0], c: [0.76, 0.22 + lean, CROLL * 1.2], h: [0.02, 0.10], rf: [-0.16, -0.20, -0.46, 0.52], R: hookR, L: { face: FL, sh: 0 } }, G) });
    // 5 · LEAD UPPERCUT — dip the knees and the lead shoulder, palm turned in, then drive up through the legs and hip with the elbow bent
    const uy = low ? 1.15 : 1.46, ud = low ? -0.10 : 0, ul = low ? 1.09 : 1.00, ur = low ? 0 : 0.035;      // the hand drops only to chest height: a big drop telegraphs it      // a body uppercut starts at the hip and digs up under the ribs
    def('lupper' + sfx, { pre: 0.27, snap: 0.15, fol: 0.07, post: 0.30,
      load: mk({ p: [0.03, -0.175 + ud, -0.01], pr: [-0.46, 0.08, 0], c: [-0.36, 0.22, -0.16], L: { w: [low ? 0.17 : 0.25, ul + ud, low ? 0.25 : 0.17], pole: [0.2, -0.3, -1], palm: [-0.3, 1, 0], sh: 0 } }, G),
      hit: mk({ p: [0, -0.09 + ud + ur, 0.01], pr: [-0.86, 0.04, 0], c: [-0.92, 0.07, 0.05], lf: [0.15, 0.20, -0.45, 0.24], L: { w: [0.0, uy, low ? 0.40 : 0.46], pole: [0.35, -1, 0.2], palm: 'face', sh: 0.4 }, R: { face: FR } }, G),
      follow: mk({ p: [0, -0.07 + ud + ur, 0.01], pr: [-0.9, 0.03, 0], c: [-0.98, 0.05, 0.06], lf: [0.15, 0.20, -0.48, 0.26], L: { w: [-0.01, uy + 0.07, low ? 0.39 : 0.45], pole: [0.35, -1, 0.2], palm: 'face', sh: 0.4 }, R: { face: FR } }, G) });
    // 6 · REAR UPPERCUT — the same drive from the back side: rear shoulder drops, rear foot pivots, hip turns through
    def('rupper' + sfx, { pre: 0.28, snap: 0.16, fol: 0.07, post: 0.31,
      load: mk({ p: [-0.01, -0.175 + ud, -0.03], pr: [-0.70, 0.08, 0], c: [-0.76, 0.22, 0.16], R: { w: [low ? -0.14 : -0.25, ul + ud, 0.10], pole: [-0.2, -0.3, -1], palm: [0.3, 1, 0], sh: 0 } }, G),
      hit: mk({ p: [0.05, -0.09 + ud + ur, 0.07], pr: [0.22, 0.05, 0], c: [0.44, 0.08, -0.05], h: [0.02, 0.10], rf: [-0.16, -0.20, -0.50, 0.48], R: { w: [0.0, uy, low ? 0.44 : 0.52], pole: [-0.35, -1, 0.2], palm: 'face', sh: 0.4 }, L: { face: FL, sh: 0 } }, G),
      follow: mk({ p: [0.05, -0.07 + ud + ur, 0.07], pr: [0.26, 0.04, 0], c: [0.5, 0.06, -0.06], h: [0.02, 0.10], rf: [-0.16, -0.20, -0.48, 0.50], R: { w: [0.01, uy + 0.07, low ? 0.43 : 0.51], pole: [-0.35, -1, 0.2], palm: 'face', sh: 0.4 }, L: { face: FL, sh: 0 } }, G) });
  }
  // DUCK — straight down by bending the knees, back fairly upright, eyes up, hands stay in guard
  def('duck', { pre: 0.30, snap: 0.02, fol: 0.12, post: 0.36, hit: mk({ p: [0, -0.28, 0.0], pr: [-0.6, 0.15, 0], c: [-0.55, 0.30, 0], h: [-0.05, -0.10] }, G) });
  // WEAVE — bend the knees and travel under in a U, from one side to the other
  def('weave', { pre: 0.30, snap: 0.17, fol: 0.19, post: 0.30,
    load: mk({ p: [0.11, -0.20, 0], pr: [-0.6, 0.14, 0.05], c: [-0.5, 0.3, -0.16], h: [-0.05, -0.05] }, G), hit: mk({ p: [0, -0.40, 0.01], pr: [-0.6, 0.2, 0], c: [-0.55, 0.42, 0], h: [-0.05, -0.12] }, G),
    follow: mk({ p: [-0.12, -0.20, 0], pr: [-0.6, 0.14, -0.05], c: [-0.6, 0.3, 0.16], h: [-0.05, -0.05] }, G) });
  // BLOCK — both gloves up to the forehead, forearms tight in front of the face, elbows in, small crouch
  def('block', { pre: 0.24, snap: 0.02, fol: 0.16, post: 0.30,
    hit: mk({ p: [0, -0.12, -0.03], pr: [-0.45, 0.10, 0], c: [-0.32, 0.26, 0], h: [0, 0.22], L: { w: [0.075, 1.50, 0.21], abs: 1, head: 1, pole: [0.2, -1, 0.25], palm: [0, 0, -1], sh: 0.2 }, R: { w: [-0.075, 1.50, 0.19], abs: 1, head: 1, pole: [-0.2, -1, 0.25], palm: [0, 0, -1], sh: 0.2 } }, G) });
  // STEP IN — lead foot first, rear foot follows, stance keeps its length
  def('stepIn', { pre: 0.30, snap: 0.15, fol: 0.22, post: 0.42,
    load: mk({ p: [0, -0.07, 0.10], lf: [0.15, 0.47, -0.25, 0] }, G), hit: mk({ p: [0, -0.07, 0.24], lf: [0.15, 0.47, -0.25, 0], rf: [-0.17, 0.05, -0.80, 0.38] }, G) });
  // STEP BACK — rear foot first, lead foot follows
  def('stepBack', { pre: 0.30, snap: 0.15, fol: 0.22, post: 0.42,
    load: mk({ p: [0, -0.07, -0.14], rf: [-0.17, -0.47, -0.80, 0.30] }, G), hit: mk({ p: [0, -0.07, -0.28], rf: [-0.17, -0.47, -0.80, 0.38], lf: [0.15, -0.05, -0.25, 0] }, G) });
  // SWAY BACK — weight onto the rear leg, upper body leans away, chin stays tucked, feet stay put
  def('sway', { pre: 0.26, snap: 0.02, fol: 0.14, post: 0.34, hit: mk({ p: [-0.03, -0.10, -0.13], pr: [-0.6, -0.10, 0], c: [-0.55, -0.32, 0], h: [-0.05, 0.28], rf: [-0.16, -0.20, -0.80, 0.08] }, G) });

  // stretches (square stance). Sides are the player's own: "left" is the figure's left before the mirror.
  const tw = Math.PI * 2, osc = (t, per) => 0.5 - 0.5 * Math.cos(tw * t / per);
  const hip = s => ({ c: [s * 0.21, -0.30, 0.07], pole: [s, 0, -0.8], palm: [0, 0, -1] });
  B.stretch = {
    'ARM CIRCLES': (t, P) => { const a = tw * t / 1.8 * (Math.floor(t / 7.2) % 2 ? -1 : 1), y = 0.10 + 0.52 * Math.cos(a), z = 0.02 + 0.52 * Math.sin(a);
      return mk({ L: { c: [0.20, y, z], pole: [1, 0, 0], palm: [-1, 0, 0] }, R: { c: [-0.20, y, z], pole: [-1, 0, 0], palm: [1, 0, 0] } }, SQ); },
    'SHOULDER STRETCH': (t, P, s) => mk({ c: [s * -0.10, 0.02, 0], [s > 0 ? 'L' : 'R']: { c: [s * -0.27, 0.09, 0.20], pole: [0, -0.2, 1], palm: [0, -1, 0] }, [s > 0 ? 'R' : 'L']: { c: [s * -0.03, 0.05, 0.30], pole: [-s * 0.6, -1, 0.3], palm: [0, 0, -1] } }, SQ),
    'SIDE BEND': (t, P, s) => { const k = 0.75 + 0.25 * osc(t, 4); return mk({ p: [s * 0.05 * k, -0.015, 0], pr: [0, 0, s * 0.07 * k], c: [0, 0.02, s * 0.40 * k], h: [0, 0],
      [s > 0 ? 'L' : 'R']: { c: [s * 0.06, 0.60, 0.0], pole: [s, 0, -0.3], palm: [-s, 0, 0] }, [s > 0 ? 'R' : 'L']: hip(-s) }, SQ); },
    'HIP CIRCLES': (t, P) => { const a = tw * t / 2.6; return mk({ p: [0.075 * Math.cos(a), -0.03, 0.065 * Math.sin(a)], pr: [0, 0.10 * Math.sin(a), -0.10 * Math.cos(a)], c: [0, -0.05 * Math.sin(a), 0.07 * Math.cos(a)], L: hip(1), R: hip(-1) }, SQ); },
    'MARCH ON THE SPOT': (t, P) => { const a = tw * t / 1.1, l = Math.max(0, Math.sin(a)), r = Math.max(0, -Math.sin(a));
      return mk({ p: [0, -0.01 - 0.012 * Math.abs(Math.sin(a)), 0], lf: [0.12, 0.085 + 0.10 * l, 0.1, 0.5 * l, 0.26 * l], rf: [-0.12, 0.085 + 0.10 * r, -0.1, 0.5 * r, 0.26 * r],
        L: { c: [0.23, -0.30 + 0.10 * r, 0.03 + 0.26 * r - 0.10 * l], pole: [0.3, 0, -1], palm: [-1, 0, 0] }, R: { c: [-0.23, -0.30 + 0.10 * l, 0.03 + 0.26 * l - 0.10 * r], pole: [-0.3, 0, -1], palm: [1, 0, 0] } }, SQ); },
    'DEEP BREATHS': (t, P) => { const k = osc(t, 6), a = -1.25 + 2.75 * k, x = 0.16 + 0.53 * Math.cos(a), y = 0.10 + 0.53 * Math.sin(a);
      return mk({ p: [0, -0.015 + 0.012 * k, 0], c: [0, 0.02 - 0.06 * k, 0], h: [0, -0.10 * k], L: { c: [x, y, 0.04], pole: [0, -0.3, -1], palm: [0, -1, 0] }, R: { c: [-x, y, 0.04], pole: [0, -0.3, -1], palm: [0, -1, 0] } }, SQ); },
    'CHEST OPENER': (t, P) => { const k = 0.8 + 0.2 * osc(t, 5); return mk({ c: [0, -0.14 * k, 0], h: [0, -0.12 * k], L: { c: [0.07, -0.42 + 0.06 * k, -0.20 - 0.05 * k], pole: [1, 0, -0.5], palm: [0, 0, 1] }, R: { c: [-0.07, -0.42 + 0.06 * k, -0.20 - 0.05 * k], pole: [-1, 0, -0.5], palm: [0, 0, 1] } }, SQ); },
    'TRICEPS': (t, P, s) => mk({ c: [0, 0.0, s * -0.05], h: [0, 0.08], [s > 0 ? 'L' : 'R']: { c: [s * 0.03, 0.20, -0.13], pole: [s * 0.3, 1, 0.1], palm: [0, 0, 1] }, [s > 0 ? 'R' : 'L']: { c: [s * 0.13, 0.42, -0.03], pole: [-s, 0.5, 0.6], palm: [0, -1, 0] } }, SQ),
    'QUAD STRETCH': (t, P, s) => mk({ p: [-s * 0.07, -0.02, 0.0], pr: [0, 0.06, -s * 0.03], c: [0, 0.10, -s * 0.03], [s > 0 ? 'lf' : 'rf']: [s * 0.10, -0.39, 0, 1.9, 0.79],
      [s > 0 ? 'L' : 'R']: { c: [s * 0.12, -0.47, -0.27], pole: [s, 0, -0.6], palm: [0, 0, 1] }, [s > 0 ? 'R' : 'L']: { c: [-s * 0.46, -0.12, 0.10], pole: [0, -1, -0.3], palm: [0, -1, 0] } }, SQ),
    'SHAKE IT OUT': (t, P) => { const a = t * 9, b = t * 7.3; return mk({ p: [0.015 * Math.sin(t * 3.1), -0.02 - 0.012 * Math.abs(Math.sin(t * 6.2)), 0], c: [0.05 * Math.sin(t * 3.1), 0.03, 0],
      L: { c: [0.25 + 0.03 * Math.sin(a), -0.38 + 0.035 * Math.sin(a * 1.7), 0.06 + 0.04 * Math.cos(a)], pole: [0.3, 0, -1], palm: [-1, 0, 0] }, R: { c: [-0.25 + 0.03 * Math.sin(b), -0.38 + 0.035 * Math.sin(b * 1.7), 0.06 + 0.04 * Math.cos(b)], pole: [-0.3, 0, -1], palm: [1, 0, 0] } }, SQ); }
  };
}
Book.prototype.stretchFor = function (label) {             // "WARM-UP · SIDE BEND · LEFT" → [fn, side]
  const L = String(label || '').toUpperCase(); for (const k in this.stretch) if (L.includes(k)) return [this.stretch[k], /RIGHT/.test(L) ? -1 : 1]; return null;
};
// which move a beatmap event asks for, in the orthodox book
function moveName(e, lead) {
  const low = e.low ? '_low' : '', rear = e.hand !== 'C' && e.hand !== (e.lead || lead);
  switch (e.type) {
    case 'straight': case 'jab': return (rear ? 'cross' : 'jab') + low;
    case 'hook': return (rear ? 'rhook' : 'lhook') + low;
    case 'upper': return (rear ? 'rupper' : 'lupper') + low;
    case 'duck': return e.tag === 'weave' ? 'weave' : 'duck';
    case 'block': return 'block'; case 'stepIn': return 'stepIn'; case 'stepBack': return e.tag === 'sway' ? 'sway' : 'stepBack';
  }
  return null;
}
// pose of one move at `t` seconds from its beat (negative = before); returns its weight over what came before
const _mp = new Float32Array(N);
function evalMove(m, t, gapPrev, gapNext, out) {
  const pre = Math.min(m.pre, 0.62 * gapPrev), post = Math.min(m.post, 0.62 * gapNext), snap = Math.min(m.snap, 0.62 * pre), fol = Math.min(m.fol, 0.3 * post);
  if (t <= -pre || t >= post) return 0;
  if (t < -snap) { out.set(m.load); return smooth((t + pre) / Math.max(1e-4, pre - snap)); }
  if (t < 0) { const u = (t + snap) / snap; lerpPose(m.load, m.hit, u * u * (3 - 2 * u) * 0.6 + u * u * 0.4, out); return 1; }       // accelerates into the beat
  if (t < fol) { lerpPose(m.hit, m.follow, smooth(t / fol), out); return 1; }
  out.set(m.follow); return 1 - smooth((t - fol) / Math.max(1e-4, post - fol));
}

/* ------------------------------------------------------------------ timing measured from real boxers
   Median curves from 19 clean jabs and 19 clean crosses in the CMU motion-capture boxing takes (subjects 13, 14, 15),
   sampled every 1/60 s from 0.4 s before impact to 0.6 s after: how far each part of the body has travelled from guard
   toward the impact pose (1 = at impact). The hips lead (half their turn ~0.15–0.2 s before impact), the shoulders follow
   (~0.1–0.13 s), the fist goes last and fast (10 % → 100 % in ~80 ms, after a small draw-back), comes half home by +0.15 s,
   while hips and shoulders carry on past impact and settle slowly. The amateurs' draw-back is halved here. */
const MOCAP = {"jab": {"fist": [0.0, -0.001, -0.002, -0.002, -0.002, -0.002, -0.007, -0.014, -0.021, -0.028, -0.037, -0.055, -0.076, -0.089, -0.09, -0.08, -0.061, -0.028, 0.063, 0.243, 0.466, 0.699, 0.883, 0.973, 1.0, 0.979, 0.941, 0.893, 0.843, 0.782, 0.704, 0.614, 0.519, 0.438, 0.373, 0.309, 0.27, 0.269, 0.268, 0.252, 0.232, 0.212, 0.193, 0.17, 0.134, 0.104, 0.094, 0.078, 0.05, 0.021, -0.003, -0.015, -0.023, -0.034, -0.047, -0.058, -0.064, -0.067, -0.068, -0.07, -0.072], "chest": [0.0, -0.011, -0.019, -0.026, -0.029, -0.029, -0.024, -0.006, 0.026, 0.069, 0.122, 0.189, 0.26, 0.328, 0.404, 0.492, 0.577, 0.646, 0.704, 0.759, 0.807, 0.853, 0.904, 0.955, 0.997, 1.025, 1.038, 1.042, 1.041, 1.039, 1.04, 1.045, 1.048, 1.046, 1.043, 1.045, 1.049, 1.058, 1.07, 1.079, 1.083, 1.079, 1.07, 1.055, 1.026, 0.98, 0.942, 0.924, 0.906, 0.888, 0.868, 0.842, 0.817, 0.792, 0.766, 0.74, 0.711, 0.683, 0.664, 0.649, 0.642], "hips": [0.0, 0.001, 0.004, 0.012, 0.027, 0.046, 0.066, 0.099, 0.17, 0.27, 0.364, 0.45, 0.532, 0.606, 0.66, 0.69, 0.731, 0.791, 0.849, 0.897, 0.927, 0.935, 0.945, 0.966, 1.003, 1.05, 1.098, 1.136, 1.169, 1.196, 1.198, 1.183, 1.186, 1.224, 1.27, 1.291, 1.291, 1.278, 1.254, 1.221, 1.187, 1.157, 1.139, 1.127, 1.113, 1.088, 1.054, 1.032, 1.041, 1.054, 1.034, 0.989, 0.945, 0.902, 0.869, 0.87, 0.883, 0.881, 0.869, 0.854, 0.832]}, "cross": {"fist": [0.0, 0.009, 0.014, 0.018, 0.024, 0.028, 0.025, 0.024, 0.023, -0.001, -0.026, -0.054, -0.083, -0.109, -0.129, -0.134, -0.113, -0.069, -0.004, 0.185, 0.44, 0.684, 0.861, 0.959, 1.0, 0.976, 0.93, 0.866, 0.797, 0.726, 0.653, 0.578, 0.514, 0.473, 0.436, 0.387, 0.331, 0.285, 0.247, 0.204, 0.156, 0.113, 0.084, 0.059, 0.031, 0.005, -0.009, -0.015, -0.019, -0.028, -0.04, -0.048, -0.052, -0.057, -0.064, -0.071, -0.075, -0.074, -0.071, -0.07, -0.069], "chest": [0.0, -0.015, -0.034, -0.054, -0.067, -0.067, -0.058, -0.039, -0.01, 0.01, 0.019, 0.051, 0.11, 0.169, 0.221, 0.285, 0.376, 0.473, 0.573, 0.68, 0.771, 0.839, 0.899, 0.952, 0.997, 1.033, 1.053, 1.056, 1.05, 1.042, 1.028, 1.005, 0.974, 0.942, 0.906, 0.849, 0.784, 0.746, 0.712, 0.657, 0.602, 0.581, 0.58, 0.547, 0.492, 0.443, 0.397, 0.357, 0.322, 0.294, 0.277, 0.263, 0.255, 0.261, 0.269, 0.262, 0.242, 0.219, 0.2, 0.196, 0.207], "hips": [0.0, -0.015, -0.024, -0.028, -0.023, 0.007, 0.043, 0.075, 0.119, 0.15, 0.173, 0.239, 0.333, 0.421, 0.497, 0.565, 0.63, 0.693, 0.759, 0.822, 0.867, 0.896, 0.924, 0.958, 1.002, 1.051, 1.09, 1.109, 1.103, 1.08, 1.047, 1.006, 0.972, 0.945, 0.908, 0.849, 0.8, 0.781, 0.769, 0.745, 0.719, 0.689, 0.641, 0.59, 0.558, 0.545, 0.535, 0.518, 0.495, 0.473, 0.453, 0.43, 0.401, 0.368, 0.333, 0.296, 0.261, 0.229, 0.206, 0.187, 0.163]}};
const CH_BODY = [0, 1, 2, 3, 4, 5, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20], CH_CHEST = [6, 7, 8, 9, 10];
function curveAt(a, t) { const x = (t + 0.4) * 60; if (x <= 0) return a[0]; if (x >= a.length - 1) return a[a.length - 1]; const i = x | 0, f = x - i; return a[i] * (1 - f) + a[i + 1] * f; }
// one punch as an offset from guard: each body part on its own measured curve. Returns false when the punch is not active at t.
const SNAP = 1.25, HOLD = 0.03, WIDE_BODY = 1.18, WIDE_LOAD = 1.2;                          // …and a straight punch stays out for a moment before it snaps back, as in the reference                                       // punches play this much faster than the motion capture they are timed from
function punchDelta(m, name, t, gapPrev, gapNext, G, out) {
  const rear = /^(cross|rhook|rupper)/.test(name), cur = rear ? MOCAP.cross : MOCAP.jab, hook = /hook/.test(name);
  const kpre = clamp(0.85 * gapPrev / 0.40, 0.35, 1), kpost = clamp(0.85 * gapNext / 0.60, 0.3, 1), tt = (t < 0 ? t / kpre : t / kpost) * SNAP;
  if (tt <= -0.40 || tt >= 0.60) return false;
  const tail = tt > 0 ? 1 - smooth((tt - 0.30) / 0.30) : 1;                              // always home before the next punch
  const cap = x => tt > 0 ? Math.min(x, 1) : x;                                          // nothing travels past the impact pose: the fist's furthest point is the beat
  const cf = curveAt(cur.fist, tt) * tail, cc = cap(curveAt(cur.chest, tt)) * tail, cb = cap(curveAt(cur.hips, tt)) * tail;
  const upper = /upper/.test(name), wind = upper ? Math.exp(-Math.pow((tt + 0.20) / 0.12, 2)) : Math.exp(-Math.pow((tt + 0.16) / 0.085, 2)) * WIDE_LOAD;      // an uppercut's hand stays down by the hip a little longer, as in the reference                               // the load just before the launch
  const back = x => Math.min(0.59, x * 1.55);                                                // the hand comes home faster than it went out; the body follows
  const arm = hook ? (tt < 0 ? smooth((tt + 0.24) / 0.16) : tt < 0.08 ? 1 : curveAt(cur.fist, back(tt - 0.08)) * tail) : (tt > 0 ? curveAt(cur.fist, back(Math.max(0, tt - HOLD))) * tail : Math.min(1, curveAt(cur.fist, tt * 1.15) * 1.08));   // a hook's elbow comes up while the turn is under way (not before: that loops it wide); the body swings it through
  const ph = rear ? I.RH : I.LH, oh = rear ? I.LH : I.RH, H = m.hit, L = m.load;
  for (const i of CH_BODY) out[i] = (H[i] - G[i]) * cb * (i < 6 ? WIDE_BODY : 1) + (L[i] - G[i]) * wind;      // hips and weight shift are drawn a little larger than life so a beginner can read them; hands and feet land where they always did
  for (const i of CH_CHEST) out[i] = (H[i] - G[i]) * cc + (L[i] - G[i]) * (upper ? wind : wind / WIDE_LOAD);
  for (let k = 0; k < 10; k++) { out[ph + k] = (H[ph + k] - G[ph + k]) * arm + (hook ? 0 : (L[ph + k] - G[ph + k]) * wind); out[oh + k] = (H[oh + k] - G[oh + k]) * cc + (L[oh + k] - G[oh + k]) * wind; }
  return true;
}

/* ------------------------------------------------------------------ figure: a holographic shadow
   Body: near-black with a two-tone rim (a cool key on one side, the world's accent on the other), a soft top light, and fine
   energy lines that drift up the suit. Joints: glowing seams that pulse on the beat. Gloves: the target colours, flaring as a
   punch lands, with light trails behind fast hands. Floor: a lit pad with a ripple on every beat. No bloom needed. */
const SIL_VS = ['#include <common>', '#include <skinning_pars_vertex>', 'attribute vec3 aRest; attribute float aReg; varying vec3 vR; varying float vReg; varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW;', 'uniform float uY0; uniform float uY1; uniform vec3 uSway;', 'void main(){ vR = aRest; vReg = aReg;',
  '#include <beginnormal_vertex>', '#include <skinbase_vertex>', '#include <skinnormal_vertex>', '#include <defaultnormal_vertex>', '#include <begin_vertex>', '#include <skinning_vertex>', '#include <project_vertex>',
  'if (aReg > 4.5 && aReg < 5.5) { float w = clamp((1.74 - aRest.y) / 0.22, 0.0, 1.0); mvPosition.xyz += (viewMatrix * vec4(uSway, 0.0)).xyz * w * w; gl_Position = projectionMatrix * mvPosition; }',
  'vN = normalize(transformedNormal); vV = normalize(-mvPosition.xyz); vH = clamp((position.y - uY0) / (uY1 - uY0), 0.0, 1.0); vW = (modelMatrix * vec4(transformed, 1.0)).xyz; }'].join('\n');
// The boxer is painted from where each point sits on the resting figure (vR, metres): skin, a crop top, leggings, trainers, hair — and a face:
// eyes that blink and glance, brows, lips that part on the exhale of a punch. Soft two-tone light plus a thin rim in the world's colours.
const BODY_FS = ['uniform vec3 uBody; uniform vec3 uKey; uniform vec3 uAcc; uniform float uTime; uniform float uBeat; uniform float uSeam; uniform float uBlink; uniform vec2 uGaze; uniform float uEff; uniform float uLit;',
  'varying vec3 vN; varying vec3 vV; varying float vH; varying vec3 vW; varying vec3 vR; varying float vReg;',
  'float ss(float a, float b, float x){ return smoothstep(a, b, x); }',
  // one hairline for the hair shell and the scalp under it: a rounded widow-free arc in front, receding at the temples, sweeping behind the ear to the nape
  'float hairTop(float ax){ return 1.710 - 6.5 * ax * ax - 0.012 * ss(0.060, 0.085, ax); }',
  'float hairZ(float y){ return mix(-0.048, -0.004, ss(1.560, 1.615, y)) + 0.034 * ss(1.640, 1.700, y); }',
  'float inHair(float ax, float y, float z){ float a = z - hairZ(y); float b = hairTop(ax) - y; return y < 1.548 ? 1.0 : min(a, max(b, -z - 0.01)); }',      // > 0 = skin side, < 0 = hair
  'void main(){',
  'vec3 n = normalize(vN); if (!gl_FrontFacing) n = -n; vec3 V = normalize(vV); float nv = abs(dot(n, V));',
  'float sx = vR.x, ax = abs(vR.x), y = vR.y, z = vR.z; float w = min(max(fwidth(vR.y), max(fwidth(vR.x), fwidth(vR.z))) * 1.1 + 0.0002, 0.004);',
  'vec3 skin = vec3(0.93, 0.70, 0.57), skinSh = vec3(0.80, 0.52, 0.44);',
  'vec3 top = uAcc * 0.86 + vec3(0.02), leg = vec3(0.085, 0.095, 0.16), hair = vec3(0.20, 0.11, 0.07);',
  'vec3 alb = skin; float gloss = 0.10; float isSkin = 1.0; float rimK = 1.0; float hairM = 0.0;',
  'if (vReg > 5.5) discard;',                                                                    // the modelled brow slabs go; brows are painted
  'else if (vReg > 4.5) { hairM = 1.0; if (y > 1.716 && y < 1.738) { alb = top; isSkin = 0.0; gloss = 0.3; hairM = 0.0; } }',        // ponytail, with a tie in the accent colour
  'else if (vReg > 3.5) { if (inHair(ax, y, z) > -0.003) discard; hairM = 1.0; }',
  'else if (vReg > 2.5) { alb = y < 0.036 ? vec3(0.95) : mix(vec3(0.96), top, step(0.105, y) * 0.9); if (y > 0.05 && y < 0.062) alb = top; isSkin = 0.0; gloss = 0.25; }',      // trainers: white, an accent stripe and collar
  'else {',
  '  float waist = 1.238;',
  '  float legM = 1.0 - ss(waist - w, waist + w, y);',
  '  float yF = 1.418 + 0.060 * ss(0.025, 0.085, ax), yB = 1.455 + 0.035 * ss(0.020, 0.090, ax); float yT = mix(yB, yF, ss(-0.03, 0.01, z));',      // scoop neck in front, higher across the back
  '  float sd = length(vec3(ax - 0.152, y - 1.447, z + 0.008)); float armM = ss(0.066 - w, 0.066 + w, sd) * (1.0 - ss(0.150 - w, 0.150 + w, ax));      // the arm hole is a sphere about the shoulder joint',
  '  float topM = ss(1.338 - w, 1.338 + w, y) * (1.0 - ss(yT - w, yT + w, y)) * armM;',
  '  vec3 legC = leg; legC = mix(legC, top * 0.92, ss(waist - 0.028 - w, waist - 0.028 + w, y)); float stripe = ss(0.012, 0.008, abs(z + 0.004)) * step(0.075, ax) * step(0.20, y) * step(y, 1.10); legC = mix(legC, top, stripe * 0.8);',
  '  legC = mix(legC, mix(vec3(0.95), top, 0.15), ss(0.150 + w, 0.150 - w, y));',                // a white sock cuff at the ankle
  '  vec3 topC = mix(top, mix(top, vec3(1.0), 0.6), ss(1.353 + w, 1.353 - w, y));',
  '  if (legM > 0.5 || topM > 0.5) { isSkin = 0.0; }',
  '  alb = mix(alb, topC, topM); alb = mix(alb, legC, legM); gloss = mix(0.10, 0.15, max(legM, topM)); rimK = mix(1.0, 0.25, legM);',
  '  if (y > 1.535) {',                                                                           // ---- the head
  '    float hd = inHair(ax, y, z) - 0.011 - 0.008 * ss(0.03, 0.0, z); hairM = 1.0 - ss(-0.0015, 0.0015, hd);',      // the scalp is painted a little past the shell's cut, so the visible hairline is this smooth curve
  '    float earD = length(vec2((z - 0.004) / 0.0105, (y - 1.607) / 0.0195)); if (ax > 0.055 && earD < 1.0) { hairM = 0.0; alb = mix(skin, skinSh, 0.25 + 0.55 * ss(0.75, 0.35, length(vec2((z - 0.007) / 0.0105, (y - 1.606) / 0.0195)) + 0.25)); }',      // an ear
  '    else alb = mix(alb, skinSh, 0.35 * ss(0.006, 0.0, hd) * (1.0 - hairM));',                    // soft shadow under the hairline
  '  }',
  '  if (isSkin > 0.5 && hairM < 0.5 && y > 1.52 && z > 0.01) {',                                 // ---- the face
  '    vec2 e = vec2(ax - 0.0420, y - 1.6200); float k = 1.0 - (e.x * e.x) / (0.0190 * 0.0190); float kp = max(k, 0.0); float open = 1.0 - uBlink; float ry = 0.0102 * open + 0.0004;',
  '    float bow = -0.0034 * kp * uBlink; float ey = e.y - bow;',
  '    float lidTop = ry * pow(kp, 0.55), lidBot = -ry * 0.82 * pow(kp, 0.7);',
  '    float lidArea = ss(0.0, 0.08, k) * step(ey, 0.0102 * pow(kp, 0.55)) * step(-0.0084 * pow(kp, 0.7), ey); alb = mix(alb, mix(skin, skinSh, 0.30), lidArea * uBlink);',     // the closed lid
  '    if (k > 0.0 && ey < lidTop && ey > lidBot) {',
  '      vec2 d = vec2(sx - sign(sx) * 0.0420 - uGaze.x * 0.0045, e.y - 0.0008 - uGaze.y * 0.0030); float r = length(d);',
  '      alb = vec3(0.97, 0.97, 0.99) * (0.80 + 0.20 * ss(lidTop, lidTop - 0.006, ey));',
  '      alb = mix(alb, vec3(0.36, 0.20, 0.09), ss(0.0086, 0.0080, r)); alb = mix(alb, vec3(0.16, 0.08, 0.04), ss(0.0086, 0.0080, r) * ss(0.0062, 0.0080, r) * 0.8);',
  '      alb = mix(alb, vec3(0.03, 0.02, 0.02), ss(0.0042, 0.0036, r)); alb = mix(alb, vec3(1.0), ss(0.0021, 0.0015, length(d - vec2(-0.0030, 0.0032)))); isSkin = 0.0; gloss = 0.0;',
  '    }',
  '    float lw = (0.0009 + 0.0016 * sqrt(kp)) * (0.8 + 0.5 * ss(0.0, 0.019, e.x)); float lash = ss(lw + w, lw - w * 0.5, abs(ey - lidTop)) * ss(0.03, 0.22, k + (e.x > 0.0 ? 0.10 : 0.0)); alb = mix(alb, vec3(0.10, 0.05, 0.04), clamp(lash, 0.0, 1.0));',
  '    float lower = ss(0.0010, 0.0004, abs(ey - lidBot)) * ss(0.0, 0.3, k) * 0.35 * open; alb = mix(alb, skinSh, lower);',
  // brows: a tapered arc
  '    float bx = clamp((ax - 0.020) / 0.047, 0.0, 1.0); float by = 1.6440 + 0.0030 * sin(bx * 2.4) - 0.0030 * bx * bx; float bh = mix(0.0034, 0.0009, ss(0.35, 1.0, bx)) * ss(0.0, 0.10, bx);',
  '    float brow = ss(bh + w, bh - w * 0.3, abs(y - by)) * step(0.020, ax) * step(ax, 0.067); alb = mix(alb, mix(hair * 1.15, skin, 0.10), brow);',
  // lips
  '    vec2 m = vec2(ax, y - 1.5685); float c = cos(clamp(ax / 0.0258, 0.0, 1.0) * 1.5708); float gap = 0.0052 * uEff * c;',
  '    float up = 0.0040 * c * (0.72 + 0.28 * ss(0.0015, 0.0065, ax)) + 0.0006, lo = -(0.0058 * c + gap);',
  '    if (ax < 0.0258 && m.y < up && m.y > lo) { alb = mix(vec3(0.80, 0.36, 0.38), vec3(0.90, 0.48, 0.48), ss(lo, lo * 0.3, m.y) * step(m.y, -gap)); if (m.y < 0.0 && m.y > -gap) alb = vec3(0.22, 0.06, 0.07); else if (abs(m.y) < 0.0007 || abs(m.y + gap) < 0.0005) alb *= 0.62; gloss = 0.3; }',
  '    float blush = ss(0.021, 0.004, length(vec2(ax - 0.060, y - 1.598))); alb = mix(alb, vec3(0.95, 0.52, 0.50), blush * 0.22 * isSkin);',
  '    alb = mix(alb, skinSh, 0.16 * ss(0.050, 0.075, ax) * ss(1.585, 1.555, y) * isSkin);',     // a little contour to slim the jaw
  '  }',
  '}',
  'if (hairM > 0.0) { vec3 q = vR - vec3(0.0, 1.725, -0.085); float an = atan(q.x, q.y + 0.4 * q.z); float st = 1.0 + 0.030 * sin(an * 31.0 + sin(y * 55.0) * 0.9) + 0.026 * sin(an * 53.0 + 1.7 + sin(y * 37.0) * 1.3); alb = mix(alb, hair * mix(1.0, st, 0.6), hairM); isSkin *= 1.0 - step(0.5, hairM); gloss = mix(gloss, 0.5 + 4.0 * (st - 1.0), hairM); rimK *= 1.0 - hairM; }',
  'vec3 L = normalize(vec3(0.42, 0.62, 0.66)); float d = dot(n, L) * 0.5 + 0.5; float lit = ss(0.15, 0.85, d);',
  'vec3 shade = isSkin > 0.5 ? mix(skinSh, skin, lit) * (alb / skin) : alb * mix(0.52, 1.0, lit);',
  'vec3 c = shade * (0.90 + 0.14 * max(n.y, 0.0)) * uLit;',
  'float sp = pow(max(dot(reflect(-V, n), L), 0.0), hairM > 0.5 ? 10.0 : 24.0); c += vec3(1.0, 0.96, 0.9) * sp * gloss * 0.55;',
  'c *= mix(0.62, 1.0, ss(0.0, 0.30, nv));',                                                      // a soft dark edge, so she reads against bright worlds
  'float fr = pow(1.0 - nv, 3.0); vec3 rim = mix(uKey, uAcc, smoothstep(-0.55, 0.55, n.x)); c += rim * fr * (0.26 + 0.2 * uBeat) * rimK;',      // the world's light on her edges
  'c = mix(c, uBody + rim * fr * 1.2, uSeam);',
  'gl_FragColor = vec4(c, 1.0); }'].join('\n');
const VISOR_VS = ['#include <common>', '#include <skinning_pars_vertex>', 'varying vec3 vN; varying vec3 vV;', 'void main(){', '#include <beginnormal_vertex>', '#include <skinbase_vertex>', '#include <skinnormal_vertex>', '#include <defaultnormal_vertex>', '#include <begin_vertex>', '#include <skinning_vertex>', '#include <project_vertex>', 'vN = normalize(transformedNormal); vV = normalize(-mvPosition.xyz); }'].join('\n');
const VISOR_FS = 'uniform vec3 uKey; uniform float uBeat; varying vec3 vN; varying vec3 vV; void main(){ float f = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 1.5); vec3 c = mix(uKey * 0.9 + vec3(0.18), vec3(1.0), 0.25 + 0.35 * f) * (0.9 + 0.25 * uBeat); gl_FragColor = vec4(c, 1.0); }';
function bodyMat(seam, pal) {
  return new THREE.ShaderMaterial({ uniforms: { uBody: { value: new THREE.Color(pal.body) }, uKey: pal.key, uAcc: pal.acc, uTime: pal.time, uBeat: pal.beat, uSeam: { value: seam }, uY0: { value: 0 }, uY1: { value: 1 }, uBlink: pal.blink, uGaze: pal.gaze, uEff: pal.eff, uLit: pal.lit, uSway: pal.sway },
    vertexShader: SIL_VS, fragmentShader: BODY_FS, skinning: true, side: THREE.DoubleSide, extensions: { derivatives: true } });
}
const GLOVE_VS = 'attribute float aPart; varying vec3 vN; varying vec3 vV; varying float vP; varying vec3 vL; void main(){ vP = aPart; vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
// leather glove: a padded fist, a thumb along its side, a cuff with a contrasting wrist strap; a soft sheen, flaring on a hit
const GLOVE_FS = 'uniform vec3 uBody; uniform float uHit; varying vec3 vN; varying vec3 vV; varying float vP; varying vec3 vL; void main(){ vec3 n = normalize(vN); float f = pow(1.0 - abs(dot(n, normalize(vV))), 2.0); float sp = pow(max(dot(reflect(-normalize(vV), n), normalize(vec3(0.3, 0.8, 0.5))), 0.0), 20.0);' +
  ' float lum = dot(uBody, vec3(0.3, 0.55, 0.15)); vec3 base = uBody; if (vP > 1.5 && vP < 2.5) base = uBody * 0.78; if (vP > 2.5) base = lum > 0.55 ? mix(uBody, vec3(0.08, 0.09, 0.14), 0.82) : mix(uBody, vec3(1.0), 0.8);' +
  ' float sh = 0.55 + 0.45 * max(n.y, 0.0); vec3 c = base * sh + vec3(1.0) * (f * 0.38 + sp * (vP > 2.5 ? 0.25 : 0.6)); c = mix(c, c * 1.30 + uBody * 0.22 + vec3(0.10), uHit * 0.6); gl_FragColor = vec4(c, 1.0); }';
// glove mesh, in metres around the fist centre: x along the fingers, y out of the back of the hand, z toward the thumb
function gloveGeometry() {
  const P = [], N = [], A = [], I = [];
  const add = (part, nu, nv, fn) => { const o = P.length / 3; const tmp = new THREE.BufferGeometry(), pos = [], idx = [];
    for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) pos.push(...fn(j / nu, i / nv));
    for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + 1, c = a + nu + 1, d = c + 1; idx.push(a, b, c, b, d, c); }
    tmp.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); tmp.setIndex(idx); tmp.computeVertexNormals(); const nn = tmp.attributes.normal.array;
    // seams of a closed surface: average normals of coincident points
    const key = new Map(); for (let k = 0; k < pos.length / 3; k++) { const kk = pos.slice(k * 3, k * 3 + 3).map(x => Math.round(x * 1e5)).join(','); (key.get(kk) || key.set(kk, []).get(kk)).push(k); }
    for (const ks of key.values()) if (ks.length > 1) { const s = [0, 0, 0]; for (const k of ks) for (let c = 0; c < 3; c++) s[c] += nn[k * 3 + c]; const l = Math.hypot(...s) || 1; for (const k of ks) for (let c = 0; c < 3; c++) nn[k * 3 + c] = s[c] / l; }
    P.push(...pos); N.push(...nn); for (let k = 0; k < pos.length / 3; k++) A.push(part); for (const q of idx) I.push(o + q); };
  const sp = (x, e) => Math.sign(x) * Math.pow(Math.abs(x), e);
  // fist: a padded superellipsoid, fuller at the knuckles and on the palm side where the fingers curl
  add(0, 40, 28, (u, w) => { const th = u * Math.PI * 2, ph = (w - 0.5) * Math.PI; const cx = sp(Math.cos(ph), 0.8), sx = sp(Math.sin(ph), 0.8), ct = sp(Math.cos(th), 0.8), st = sp(Math.sin(th), 0.8);
    const X = sx, Y = cx * ct, Z = cx * st; const rx = X > 0 ? 0.07 : 0.058, ry = Y > 0 ? 0.054 + 0.006 * Math.max(0, X) : 0.06, rz = 0.061 + 0.005 * Math.max(0, X);
    return [X * rx + 0.004, Y * ry - 0.002 * X * X, Z * rz]; });
  // thumb: a padded capsule along the thumb side, its tip pointing forward and in toward the palm
  const t0 = [-0.034, -0.014, 0.054], t1 = [0.028, -0.038, 0.048];
  add(1, 18, 16, (u, w) => { const th = u * Math.PI * 2, ph = (w - 0.5) * Math.PI; const r = 0.021 - 0.003 * w; const ax = t1.map((x, k) => x - t0[k]), L = Math.hypot(...ax), a = ax.map(x => x / L);
    const b = [0, 1, 0].map((x, k) => x - a[1] * a[k]), bl = Math.hypot(...b), bb = b.map(x => x / bl), c = [a[1] * bb[2] - a[2] * bb[1], a[2] * bb[0] - a[0] * bb[2], a[0] * bb[1] - a[1] * bb[0]];
    const along = w < 0.5 ? 0 : L, cap = Math.sin(ph); const pc = t0.map((x, k) => x + a[k] * (along + cap * r * 0.9));
    return pc.map((x, k) => x + (bb[k] * Math.cos(th) + c[k] * Math.sin(th)) * r * Math.cos(ph)); });
  // cuff: an open tube down the wrist, slightly flared, with a rolled rim
  const cuff = (part, x0, x1, grow) => add(part, 36, 6, (u, w) => { const th = u * Math.PI * 2, x = x0 + (x1 - x0) * w, fl = 1 + 0.12 * ((x0 - x) / 0.08) + grow; return [x, Math.cos(th) * 0.047 * fl - 0.003, Math.sin(th) * 0.045 * fl]; });
  cuff(2, -0.045, -0.083, 0); cuff(3, -0.083, -0.108, 0.035); cuff(2, -0.108, -0.128, 0);
  add(2, 36, 4, (u, w) => { const th = u * Math.PI * 2, r = 1.17 - 0.06 * Math.sin(w * Math.PI), x = -0.128 + 0.004 * Math.sin(w * Math.PI) - 0.0 * w; const rr = 1.17 * (1 - 0.18 * w); return [x - 0.002 * Math.sin(w * Math.PI), Math.cos(th) * 0.047 * rr - 0.003, Math.sin(th) * 0.045 * rr]; });
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(A, 1)); g.setIndex(I); return g;
}
const TRAIL_VS = 'attribute float aA; varying float vA; void main(){ vA = aA; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const TRAIL_FS = 'uniform vec3 uCol; varying float vA; void main(){ gl_FragColor = vec4(uCol * vA, vA); }';
const TN = 18;                                           // trail samples per hand
// the pad under the boxer: a rim whose colours flow round it, turning arcs, ticks, and waves that travel outward with the beat
const PAD_FS = [
  'uniform vec3 uAcc; uniform float uTime, uBeat, uOp; varying vec2 vUv;',
  'vec3 hsv(float h, float s, float v){ vec3 k = clamp(abs(fract(h + vec3(0.0, 2.0 / 3.0, 1.0 / 3.0)) * 6.0 - 3.0) - 1.0, 0.0, 1.0); return v * mix(vec3(1.0), k, s); }',
  'float hueOf(vec3 c){ float mx = max(c.r, max(c.g, c.b)), mn = min(c.r, min(c.g, c.b)), d = mx - mn; if (d < 0.02) return 0.58; float h = mx == c.r ? (c.g - c.b) / d : mx == c.g ? 2.0 + (c.b - c.r) / d : 4.0 + (c.r - c.g) / d; return fract(h / 6.0); }',
  'float line(float d, float w){ return 1.0 - smoothstep(w * 0.5, w, abs(d)); }',
  'void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p), ang = atan(p.y, p.x), tau = 6.2831853; if (r > 1.0) discard;',
  '  float h0 = hueOf(uAcc);',
  '  float h = h0 + 0.17 * sin(ang * 2.0 + uTime * 0.9) + 0.09 * sin(uTime * 0.41 - r * 7.0);',          // two colour lobes chasing round the rim, drifting with radius
  '  vec3 flow = hsv(h, 0.78, 1.0), flow2 = hsv(h + 0.33, 0.7, 1.0);',
  '  float a = 0.0; vec3 c = vec3(0.0);',
  '  float rim = line(r - 0.90, 0.022) + 0.55 * exp(-abs(r - 0.90) / 0.045); c += flow * rim * (0.85 + 0.5 * uBeat);',
  '  float sweep = pow(fract((ang - uTime * 1.1) / tau * 2.0), 6.0); c += vec3(1.0) * sweep * line(r - 0.90, 0.03) * 0.9;',      // two bright heads running round the rim
  '  float arcs = smoothstep(0.55, 0.6, fract((ang + uTime * 0.5) / tau * 4.0)) * line(r - 0.80, 0.012); c += flow2 * arcs * 0.8;',
  '  float tk = abs(fract(ang / tau * 48.0) - 0.5); float ticks = smoothstep(0.12, 0.05, tk) * step(0.70, r) * step(r, 0.765); c += flow * ticks * 0.45;',
  '  float inner = line(r - 0.42, 0.010) * (0.5 + 0.5 * step(0.5, fract((ang - uTime * 0.7) / tau * 12.0))); c += flow2 * inner * 0.6;',
  '  float wave = pow(0.5 + 0.5 * sin((r * 5.0 - uTime * 1.6) * tau * 0.5), 6.0) * smoothstep(0.88, 0.5, r) * smoothstep(0.05, 0.3, r); c += flow * wave * (0.10 + 0.22 * uBeat);',
  '  c += flow * (0.22 * (1.0 - smoothstep(0.0, 0.9, r)) + 0.05);',
  '  c *= smoothstep(1.0, 0.94, r) * uOp; gl_FragColor = vec4(c, 1.0); }'].join('\n');
function padTexture() {
  const S = 256, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), R = S / 2;
  const g = c.createRadialGradient(R, R, 0, R, R, R); g.addColorStop(0, 'rgba(255,255,255,0.30)'); g.addColorStop(0.55, 'rgba(255,255,255,0.10)'); g.addColorStop(0.86, 'rgba(255,255,255,0.03)'); g.addColorStop(0.9, 'rgba(255,255,255,0.85)'); g.addColorStop(0.93, 'rgba(255,255,255,0.12)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = g; c.fillRect(0, 0, S, S); c.strokeStyle = 'rgba(255,255,255,0.5)'; c.lineWidth = 1.5;
  for (let k = 0; k < 48; k++) { const a = k * Math.PI / 24, r0 = R * (k % 4 ? 0.8 : 0.74), r1 = R * 0.85; c.beginPath(); c.moveTo(R + Math.cos(a) * r0, R + Math.sin(a) * r0); c.lineTo(R + Math.cos(a) * r1, R + Math.sin(a) * r1); c.stroke(); }
  c.beginPath(); c.arc(R, R, R * 0.42, 0, 7); c.lineWidth = 1; c.strokeStyle = 'rgba(255,255,255,0.35)'; c.stroke();
  const t = new THREE.CanvasTexture(cv); return t;
}
function shadowTexture() {
  const S = 128, cv = document.createElement('canvas'); cv.width = cv.height = S; const c = cv.getContext('2d'), g = c.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2);
  g.addColorStop(0, 'rgba(0,0,0,0.75)'); g.addColorStop(0.5, 'rgba(0,0,0,0.35)'); g.addColorStop(1, 'rgba(0,0,0,0)'); c.fillStyle = g; c.fillRect(0, 0, S, S); return new THREE.CanvasTexture(cv);
}
function b64buf(s) { const bin = atob(s), n = bin.length, u = new Uint8Array(n); for (let i = 0; i < n; i++) u[i] = bin.charCodeAt(i); return u.buffer; }

function create(opts) {
  opts = opts || {};
  const C = { group: new THREE.Group(), ready: false, mirror: opts.mirror !== false, visible: true, pose: new Float32Array(N), S: null, book: null, wRest: 0, wStretch: 0, lastStretch: null, stretchT0: 0, moveName, N, I, mirrorPose, trails: true };
  C.group.name = 'ShadowBoxer'; C.group.visible = false;
  const holder = new THREE.Group(); C.group.add(holder);
  const pal = { body: opts.body || 0x0a0e22, key: { value: new THREE.Color(opts.key || 0x5fd2ff) }, acc: { value: new THREE.Color(opts.accent || 0xff7eb6) }, time: { value: 0 }, beat: { value: 0 }, blink: { value: 0 }, gaze: { value: new THREE.Vector2() }, eff: { value: 0 }, lit: { value: 1 }, sway: { value: new THREE.Vector3() } };
  const gloveCol = { L: new THREE.Color(opts.left === undefined ? 0xe8f4ff : opts.left), R: new THREE.Color(opts.right === undefined ? 0xff9b3d : opts.right) };
  const gloves = {}, hit = { L: 0, R: 0 };
  // floor: a lit pad, a contact shadow under the feet, and a ring that ripples out on each beat
  const padMat = new THREE.ShaderMaterial({ uniforms: { uAcc: pal.acc, uTime: pal.time, uBeat: pal.beat, uOp: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: PAD_FS });
  const pad = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.5), padMat); pad.rotation.x = -Math.PI / 2; pad.position.y = 0.006; pad.renderOrder = 2;
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.74, 0.04, 48), new THREE.MeshBasicMaterial({ color: 0x0a0d1c })); base.position.y = -0.02;
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.9), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = 0.004; shadow.renderOrder = 1;
  const ripMat = new THREE.MeshBasicMaterial({ color: pal.acc.value.clone(), transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
  const ripple = new THREE.Mesh(new THREE.RingGeometry(0.64, 0.665, 72), ripMat); ripple.rotation.x = -Math.PI / 2; ripple.position.y = 0.008; ripple.renderOrder = 3;
  C.group.add(base, shadow, pad, ripple); C.ring = ripple;
  // light trails behind the gloves
  const trail = {};
  for (const sd of ['L', 'R']) {
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(TN * 2 * 3), 3)); g.setAttribute('aA', new THREE.BufferAttribute(new Float32Array(TN * 2), 1));
    const idx = []; for (let i = 0; i < TN - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); } g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.ShaderMaterial({ uniforms: { uCol: { value: new THREE.Color() } }, vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide }));
    m.frustumCulled = false; m.renderOrder = 5; C.group.add(m); trail[sd] = { mesh: m, pts: [], last: null };
  }
  function shown(sd) { return gloveCol[C.mirror ? (sd === 'L' ? 'R' : 'L') : sd]; }
  function paintGloves() { for (const sd of ['L', 'R']) { if (gloves[sd]) gloves[sd].material.uniforms.uBody.value.copy(shown(sd)); trail[sd].mesh.material.uniforms.uCol.value.copy(shown(sd)); } }
  C.setMirror = m => { C.mirror = !!m; paintGloves(); };
  C.setColors = (l, r) => { gloveCol.L.set(l); gloveCol.R.set(r); paintGloves(); };
  C.setAccent = (acc, key) => { pal.acc.value.set(acc); if (key !== undefined) pal.key.value.set(key); if (C.browMat) C.browMat.color.copy(pal.acc.value); if (C.chestMat) C.chestMat.color.copy(pal.acc.value); if (C.visorMat && C.visorMat.color) C.visorMat.color.copy(pal.key.value).lerp(new THREE.Color(0xffffff), 0.35); ripMat.color.copy(pal.acc.value); };
  C.setAccent(pal.acc.value.getHex());
  C.load = function (done) {
    try {
      if (!THREE.GLTFLoader || !root.PF_COACH_GLB || typeof atob !== 'function') throw new Error('coach model or loader missing');
      new THREE.GLTFLoader().parse(b64buf(root.PF_COACH_GLB), '', gltf => {
        try {
          const model = gltf.scene, S = C.S = new Skeleton(model), suit = bodyMat(0, pal), seams = bodyMat(1, pal);
          model.updateMatrixWorld(true);
          model.traverse(o => { if (o.isSkinnedMesh) {
            // each vertex remembers where it sits on the resting figure (metres): the shader paints skin, kit, hair and the face from that
            { const g = o.geometry, pa = g.attributes.position, ja = g.attributes.skinIndex, wa = g.attributes.skinWeight, n = pa.count, a = new Float32Array(n * 3), t = v(), acc = v(), t2 = v(), m = new THREE.Matrix4();
              const GET = [pa.getX, pa.getY, pa.getZ, pa.getW], arr = at => at.array || (at.data && at.data.array); const den = at => !at.normalized ? 1 : arr(at) instanceof Int16Array ? 1 / 32767 : arr(at) instanceof Uint16Array ? 1 / 65535 : arr(at) instanceof Int8Array ? 1 / 127 : arr(at) instanceof Uint8Array ? 1 / 255 : 1, kp = den(pa), kw = den(wa);
              o.skeleton.bones.forEach(bn => bn.updateMatrixWorld(true)); const BM = o.skeleton.bones.map((bn, i) => new THREE.Matrix4().multiplyMatrices(bn.matrixWorld, o.skeleton.boneInverses[i]));
              for (let i = 0; i < n; i++) { t.set(pa.getX(i), pa.getY(i), pa.getZ(i)).multiplyScalar(kp).applyMatrix4(o.bindMatrix); acc.set(0, 0, 0); let ws = 0;
                for (let k = 0; k < 4; k++) { const w = GET[k].call(wa, i) * kw, bi = Math.round(GET[k].call(ja, i)); if (w > 0 && BM[bi]) { acc.addScaledVector(t2.copy(t).applyMatrix4(BM[bi]), w); ws += w; } }
                if (ws > 0) acc.multiplyScalar(1 / ws); a[i * 3] = acc.x; a[i * 3 + 1] = acc.y; a[i * 3 + 2] = acc.z; }
              g.setAttribute('aRest', new THREE.BufferAttribute(a, 3));
              // pieces of the mesh: body (0), trainers (3), hair cap (4), ponytail (5), brows (6)
              { const I = g.index.array, key = new Map(), canon = new Int32Array(n); for (let i = 0; i < n; i++) { const k = Math.round(a[i * 3] * 2e3) + ',' + Math.round(a[i * 3 + 1] * 2e3) + ',' + Math.round(a[i * 3 + 2] * 2e3); if (!key.has(k)) key.set(k, i); canon[i] = key.get(k); }
                const par = Int32Array.from({ length: n }, (_, i) => i), f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; }; for (let q = 0; q < I.length; q += 3) { const r = f(canon[I[q]]); par[f(canon[I[q + 1]])] = r; par[f(canon[I[q + 2]])] = r; }
                const bb = new Map(); for (let i = 0; i < n; i++) { const r = f(canon[i]); let c = bb.get(r); if (!c) bb.set(r, c = [9, 9, 9, -9, -9, -9, 0]); c[6]++; for (let k = 0; k < 3; k++) { c[k] = Math.min(c[k], a[i * 3 + k]); c[k + 3] = Math.max(c[k + 3], a[i * 3 + k]); } }
                const hy = S.restP.Head.y, reg = new Float32Array(n); for (let i = 0; i < n; i++) { const c = bb.get(f(canon[i])); reg[i] = c[3] - c[0] > 1.0 ? 0 : c[4] < 0.3 ? 3 : c[1] > hy - 0.06 ? (c[6] < 90 && c[2] > 0 ? 6 : c[5] < -0.03 ? 5 : 4) : 0; }
                g.setAttribute('aReg', new THREE.BufferAttribute(reg, 1)); } let y0 = 9, y1 = -9, z1 = -9; for (let i = 0; i < n; i++) { y0 = Math.min(y0, a[i * 3 + 1]); y1 = Math.max(y1, a[i * 3 + 1]); } C.restY = [y0, y1]; }
            const joint = /Joints/i.test(o.material && o.material.name || ''), isVisor = /visor/i.test(o.name), m = isVisor ? (C.visorMat = new THREE.ShaderMaterial({ uniforms: { uKey: pal.key, uBeat: pal.beat }, vertexShader: VISOR_VS, fragmentShader: VISOR_FS, skinning: true })) : joint ? seams : suit; o.material = m; o.frustumCulled = false;
            o.geometry.computeBoundingBox(); const bb = o.geometry.boundingBox; if (!joint && !isVisor) { m.uniforms.uY0.value = bb.min.y; m.uniforms.uY1.value = bb.max.y; seams.uniforms.uY0.value = bb.min.y; seams.uniforms.uY1.value = bb.max.y; } } });
          for (const sd of ['L', 'R']) {                 // gloves ride on the hand bones
            const side = sd === 'L' ? 'Left' : 'Right', hb = S.bone[side + 'Hand'], mid = S.bone[side + 'HandMiddle1'], u = mid.position.length() / 0.096;
            const ws = hb.getWorldScale(v()).x, hw = hb.getWorldPosition(v()), mw = mid.getWorldPosition(v()), reach = hw.distanceTo(mw);      // sized in metres, whatever units the rig uses
            // the glove's frame from the rest pose: along the fingers, out of the back of the hand (palms face down in the T-pose), thumb side
            const F = mw.clone().sub(hw).normalize(), U = v(0, 1, 0).addScaledVector(F, -F.y).normalize(), Z = v().crossVectors(F, U);
            const th = S.bone[side + 'HandThumb1'], thumbW = th ? th.getWorldPosition(v()).sub(hw) : Z.clone(), sgn = Math.sign(thumbW.dot(Z)) || 1;
            const geo = gloveGeometry(); if (sgn < 0) { geo.scale(1, 1, -1); const ix = geo.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } }
            const g = new THREE.Mesh(geo, new THREE.ShaderMaterial({ uniforms: { uBody: { value: new THREE.Color() }, uHit: { value: 0 } }, vertexShader: GLOVE_VS, fragmentShader: GLOVE_FS, side: THREE.DoubleSide }));
            const qW = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(F, U, Z)), qH = hb.getWorldQuaternion(new THREE.Quaternion());
            g.quaternion.copy(qH.invert().multiply(qW)); g.position.copy(mid.position).multiplyScalar(0.05 / Math.max(reach, 1e-4) + 0.25); g.scale.setScalar(1.06 / ws); hb.add(g); gloves[sd] = g;
          }
          if (S.restP.LeftEye && /Joints/i.test(JSON.stringify(gltf.parser.json.materials || []))) { // a visor across the face, so the front of the figure reads at a glance (a blank head looks the same from behind)
            const eL = S.restP.LeftEye, eR = S.restP.RightEye, hy = (eL.y + eR.y) / 2 - 0.004, hc = S.restP.Head;
            const cz = hc.z + 0.012;                                                     // the head is an ellipse, about 0.09 m to the side and 0.125 m to the front
            const vis = new THREE.Mesh(new THREE.CylinderGeometry(1, 0.97, 0.042, 32, 1, true, -1.0, 2.0), C.visorMat = new THREE.MeshBasicMaterial({ color: pal.key.value.clone().lerp(new THREE.Color(0xffffff), 0.35), side: THREE.DoubleSide }));
            vis.scale.set(0.098, 1, 0.132); vis.position.set(hc.x, hy, cz); vis.updateMatrixWorld(true); model.updateMatrixWorld(true); S.bone.Head.attach(vis);
            const brow = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.008, 32, 1, true, -1.15, 2.3), new THREE.MeshBasicMaterial({ color: pal.acc.value, side: THREE.DoubleSide }));
            brow.scale.set(0.1, 1, 0.134); brow.position.set(hc.x, hy + 0.036, cz - 0.004); brow.updateMatrixWorld(true); S.bone.Head.attach(brow); C.browMat = brow.material;
            const chest = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.15, 0.006), C.chestMat = new THREE.MeshBasicMaterial({ color: pal.acc.value.clone() }));       // a lit line down the sternum
            chest.position.set(0, 1.285, 0.153); chest.rotation.x = -0.12; chest.updateMatrixWorld(true); S.bone.Spine1.attach(chest);
          }
          for (const sd of ['Left', 'Right']) for (const f of ['Thumb1', 'Index1', 'Middle1', 'Ring1', 'Pinky1']) { const fb = S.bone[sd + 'Hand' + f]; if (fb) fb.scale.setScalar(0.3); }      // fingers tuck inside the glove
          paintGloves(); holder.add(model); C.book = new Book(S); C.pose.set(C.book.guard); S.solve(C.pose, 0); C.ready = true; C.group.visible = C.visible;
          if (done) done(null, C);
        } catch (e) { if (done) done(e); }
      }, e => { if (done) done(e); });
    } catch (e) { if (done) done(e); }
    return C;
  };
  /* ctx: { early (seconds the punches run ahead of the beat), beatNow, spb, map (events sorted by beatAbs), lead ('L'|'R', the player's lead hand), rest (bool), stretch (label or null), dt, now (seconds), beats (bool: bounce on the beat) } */
  const _base = new Float32Array(N), _ev = new Float32Array(N), _tmp = new Float32Array(N), _st = new Float32Array(N);
  const _d = new Float32Array(N), _gS = new Float32Array(N), _rS = new Float32Array(N), _gB = new Float32Array(N);
  C.southW = 0;
  C.build = function (ctx, out) {
    const B = C.book, spb = ctx.spb || 0.5, bn = ctx.beatNow || 0, ph = bn - Math.floor(bn), dt = ctx.dt || 0.016, tn = ctx.now || 0;
    // stance: orthodox (left foot forward) or southpaw, switching smoothly (a switch step) when the routine changes sides
    C.southW += ((ctx.lead === 'R' ? 1 : 0) - C.southW) * (ctx.instant ? 1 : Math.min(1, dt * 3.2)); const sw = smooth(C.southW);
    mirrorPose(B.guard, _gS); lerpPose(B.guard, _gS, sw, _base); const G0 = B.guard; _gB.set(_base);
    // guard is never still: a bounce on the beat, a slow sway and weight shift, small drifts of the hands and head
    // …and a boxer's bounce: weight rocks onto the front foot on every beat and back onto the rear foot between beats, heels lifting in turn
    const on = ctx.beats === false ? 0 : 1, life = on, kb = [1, 2 / 3, 0.5].reduce((a, k) => Math.abs(k / spb - 1.5) < Math.abs(a / spb - 1.5) ? k : a, 1), rock = Math.cos(Math.PI * 2 * bn * kb), fwd = 0.5 + 0.5 * rock, bob = on * (0.5 + 0.5 * Math.cos(Math.PI * 4 * bn * kb));      // one easy rock every two beats, a soft dip as the weight lands
    let busy = 0; { const mp = ctx.map || []; let lo = 0, hi = mp.length; const from = bn - 0.5 / spb; while (lo < hi) { const m = (lo + hi) >> 1; if (mp[m].beatAbs < from) lo = m + 1; else hi = m; }
      for (let i = lo; i < mp.length; i++) { const t = (bn - mp[i].beatAbs) * spb; if (t < -0.5) break; busy = Math.max(busy, 1 - smooth((Math.abs(t + 0.05) - 0.16) / 0.26)); } }
    C._busy = (C._busy || 0) + (busy - (C._busy || 0)) * Math.min(1, dt * 10);
    const amp = on * (ctx.bounce === undefined ? 1 : ctx.bounce) * (1 - 0.45 * smooth(C.wRest || 0)) * (1 - 0.85 * C._busy);
    _base[I.pz] += 0.045 * amp * rock; _base[I.py] -= 0.03 * amp * bob; _base[I.ppit] += 0.018 * amp * rock;
    { const two = Math.cos(Math.PI * bn * kb + 0.6); _base[I.px] += 0.03 * amp * two; _base[I.cyaw] += 0.03 * amp * two; }      // and a slow shift side to side, shoulders rolling with it
    { const front = 0.10 * amp * (1 - fwd), rear = 0.20 * amp * fwd; _base[I.LF + 4] += front + (rear - front) * sw; _base[I.RF + 4] += rear + (front - rear) * sw; }
    { const lag = 0.5 + 0.5 * Math.cos(Math.PI * 4 * (bn * kb - 0.05)); _base[I.LH + 1] -= 0.018 * amp * lag; _base[I.RH + 1] -= 0.018 * amp * lag; }      // gloves trail the body by a moment
    const S2 = Math.PI * 2;
    _base[I.px] += life * (0.016 * Math.sin(S2 * 0.21 * tn) + 0.006 * Math.sin(Math.PI * bn)); _base[I.pz] += life * 0.009 * Math.sin(S2 * 0.13 * tn + 1.3);
    _base[I.pyaw] += life * 0.025 * Math.sin(S2 * 0.17 * tn + 0.1); _base[I.cyaw] += life * 0.04 * Math.sin(S2 * 0.17 * tn + 0.5); _base[I.crol] += life * 0.015 * Math.sin(S2 * 0.21 * tn + 2);
    _base[I.hyaw] += life * 0.035 * Math.sin(S2 * 0.11 * tn + 2.0); _base[I.hpit] += life * 0.02 * Math.sin(S2 * 0.23 * tn);
    for (const [o, f] of [[I.LH, 0.31], [I.RH, 0.37]]) { _base[o] += life * 0.010 * Math.sin(S2 * f * tn); _base[o + 1] += life * 0.012 * Math.sin(S2 * f * 1.3 * tn + 1); _base[o + 2] += life * 0.010 * Math.sin(S2 * f * 0.8 * tn + 2); }
    // rest: an easier stance, blended in under the moves (so the first punch after a break is a whole punch), and gone by the time a move starts
    let soon = false; { const mp = ctx.map || []; let lo = 0, hi = mp.length; const from = bn - 0.2 / spb; while (lo < hi) { const m = (lo + hi) >> 1; if (mp[m].beatAbs < from) lo = m + 1; else hi = m; } soon = lo < mp.length && (mp[lo].beatAbs - bn) * spb < 0.9; }
    const kR = Math.min(1, dt * (soon ? 7 : 3.5));
    C.wRest += ((ctx.rest && !ctx.stretch && !soon ? 1 : 0) - C.wRest) * kR;
    if (C.wRest > 0.002) { mirrorPose(B.relaxed, _rS); lerpPose(B.relaxed, _rS, sw, _tmp); for (const k of [I.px, I.py, I.pz, I.ppit, I.LF + 4, I.RF + 4]) _tmp[k] += _base[k] - _gB[k]; lerpPose(_base, _tmp, smooth(C.wRest), _base); }
    const map = ctx.map || []; C.hitNow = null;
    if (map.length) {
      let lo = 0, hi = map.length; const from = bn - 1.4 / spb; while (lo < hi) { const m = (lo + hi) >> 1; if (map[m].beatAbs < from) lo = m + 1; else hi = m; }
      for (let i = lo; i < map.length; i++) {
        const e = map[i]; let t = (bn - e.beatAbs) * spb; if (t < -1.0) break;
        const lead = e.lead || ctx.lead || 'L', name = moveName(e, lead), m = name && B.moves[name]; if (!m) continue;
        const isPunch = /^(jab|cross|lhook|rhook|lupper|rupper)/.test(name); if (isPunch) t += ctx.early || 0;      // a guide shows the punch a touch ahead of the beat, so the player has time to follow
        const gp = i > 0 ? (e.beatAbs - map[i - 1].beatAbs) * spb : 9, gn = i < map.length - 1 ? (map[i + 1].beatAbs - e.beatAbs) * spb : 9;
        let on = false;
        if (/^(jab|cross|lhook|rhook|lupper|rupper)/.test(name)) on = punchDelta(m, name, t, gp > 1e-3 ? gp : 9, gn > 1e-3 ? gn : 9, G0, _d);
        else {                                   // defence and footwork: a duck is lowest when the obstacle passes the figure, and held until the beat
          const ahead = /duck|weave|sway/.test(name) ? Math.min(ctx.passT || 0, 0.5) : 0, mm = ahead ? Object.assign({}, m, { fol: m.fol + ahead, post: m.post + ahead }) : m;
          const w = evalMove(mm, t + ahead, Math.max(0.05, (gp > 1e-3 ? gp : 9) - ahead), (gn > 1e-3 ? gn : 9) + ahead, _ev);
          if (w > 0) { if (name === 'weave' && (i & 1)) mirrorSway(_ev); for (let k = 0; k < N; k++) _d[k] = (_ev[k] - G0[k]) * w; on = true; }
        }
        if (!on) continue;
        if (lead === 'R') mirrorPose(_d, _d);                                         // a southpaw's move is the mirror image
        for (let k = 0; k < N; k++) _base[k] += _d[k];
        if (t >= 0 && t < 0.12 && e.hand !== 'C' && !/duck|weave|block|step|sway/.test(name)) C.hitNow = e.hand;          // a punch landing right now
      }
    }
    const sf = ctx.stretch ? B.stretchFor(ctx.stretch) : null;
    if (sf && ctx.stretch !== C.lastStretch) { C.lastStretch = ctx.stretch; C.stretchT0 = ctx.now || 0; C.sf = sf; }
    C.wStretch += ((sf ? 1 : 0) - C.wStretch) * Math.min(1, dt * 2.6);
    if (C.wStretch > 0.002 && C.sf) { _st.set(C.sf[0]((ctx.now || 0) - C.stretchT0, _st, C.sf[1])); lerpPose(_base, _st, smooth(C.wStretch), _base); }
    if (!sf && C.wStretch < 0.01) C.lastStretch = null;
    if (C.mirror) mirrorPose(_base, _base);
    out.set(_base); return out;
  };
  function mirrorSway(P) { P[I.px] = -P[I.px]; P[I.prol] = -P[I.prol]; P[I.crol] = -P[I.crol]; }
  const _gw = v(), _tc = v(), _dir = v(), _side = v();
  function updateTrails(dt, camLocal) {
    for (const sd of ['L', 'R']) {
      const T = trail[sd], g = gloves[sd]; if (!g) continue;
      g.getWorldPosition(_gw); C.group.worldToLocal(_gw);
      const sp = T.last ? _gw.distanceTo(T.last) / Math.max(dt, 1e-3) : 0; T.last = (T.last || v()).copy(_gw);
      T.pts.unshift([_gw.x, _gw.y, _gw.z, clamp((sp - 1.1) / 2.2, 0, 1)]); if (T.pts.length > TN) T.pts.length = TN;
      const pos = T.mesh.geometry.attributes.position.array, al = T.mesh.geometry.attributes.aA.array, n = T.pts.length;
      for (let i = 0; i < TN; i++) {
        const p = T.pts[Math.min(i, n - 1)], q = T.pts[Math.min(i + 1, n - 1)], k = i / (TN - 1);
        _dir.set(p[0] - q[0], p[1] - q[1], p[2] - q[2]); if (_dir.lengthSq() < 1e-8) _dir.set(0, 1, 0);
        _tc.set(camLocal.x - p[0], camLocal.y - p[1], camLocal.z - p[2]); _side.crossVectors(_dir, _tc).normalize();
        const w = 0.055 * (1 - k) * (0.4 + 0.6 * p[3]), a = (i < n ? p[3] : 0) * Math.pow(1 - k, 1.6) * 0.75;
        pos[i * 6] = p[0] + _side.x * w; pos[i * 6 + 1] = p[1] + _side.y * w; pos[i * 6 + 2] = p[2] + _side.z * w;
        pos[i * 6 + 3] = p[0] - _side.x * w; pos[i * 6 + 4] = p[1] - _side.y * w; pos[i * 6 + 5] = p[2] - _side.z * w; al[i * 2] = al[i * 2 + 1] = a;
      }
      T.mesh.geometry.attributes.position.needsUpdate = true; T.mesh.geometry.attributes.aA.needsUpdate = true; T.mesh.visible = C.trails;
    }
  }
  const _cam = v(), _hw = v(), _hv = v(), _hvel = v(), _sw = v(), _swS = v();
  C.update = function (ctx) {
    if (!C.ready) return; C.group.visible = C.visible; if (!C.visible) return;
    const dt = ctx.dt || 0.016; C.build(ctx, C.pose); C.S.solve(C.pose, dt);
    const bn = ctx.beatNow || 0, ph = bn - Math.floor(bn), pulse = Math.pow(1 - ph, 3);
    pal.time.value = (ctx.now || 0); pal.beat.value = ctx.rest ? pulse * 0.35 : pulse;
    ripple.scale.setScalar(1 + 0.55 * ph); ripMat.opacity = (ctx.rest ? 0.25 : 0.6) * Math.pow(1 - ph, 2);
    padMat.uniforms.uOp.value = 0.8 + 0.2 * pulse;
    // glove flash: the glove that lands a punch flares for a moment (the mirror swaps which hand that is)
    for (const sd of ['L', 'R']) hit[sd] = Math.max(0, hit[sd] - dt * 5);
    if (C.hitNow) { let sd = C.hitNow; if (C.mirror) sd = sd === 'L' ? 'R' : 'L'; hit[sd] = 1; }
    for (const sd of ['L', 'R']) if (gloves[sd]) gloves[sd].material.uniforms.uHit.value = hit[sd];
    // the face: blinks every few seconds, eyes that flick to the fist she throws, lips that part on the exhale; and the ponytail trails the head
    { const now = ctx.now || 0; if (C._blinkAt === undefined || now < C._blinkAt - 8) C._blinkAt = now + 1.5; const bt = now - C._blinkAt; if (bt > 0.16) C._blinkAt = now + 2.2 + Math.random() * 3.2;
      pal.blink.value = bt > 0 && bt < 0.16 ? Math.sin(bt / 0.16 * Math.PI) : 0; const eff = Math.max(hit.L, hit.R); pal.eff.value += (Math.min(1, eff * 1.4) - pal.eff.value) * Math.min(1, dt * 18);
      const gx = Math.sin(now * 0.37) * 0.25 + (hit.L - hit.R) * (C.mirror ? -0.5 : 0.5); pal.gaze.value.x += (gx - pal.gaze.value.x) * Math.min(1, dt * 8); pal.gaze.value.y = -0.15 + 0.1 * Math.sin(now * 0.23);
      const hb = C.S.bone.Head; if (hb) { hb.getWorldPosition(_hw); if (C._hw0) { _hv.copy(_hw).sub(C._hw0).multiplyScalar(1 / Math.max(dt, 1e-3)); _hvel.lerp(_hv, Math.min(1, dt * 10)); } (C._hw0 || (C._hw0 = v())).copy(_hw);
        _sw.set(-_hvel.x, -Math.abs(_hvel.y) * 0.3, -_hvel.z).multiplyScalar(0.035); if (_sw.length() > 0.09) _sw.setLength(0.09); _swS.lerp(_sw, Math.min(1, dt * 9)); pal.sway.value.copy(_swS); } }
    const hp = C.S.pos.Hips; shadow.position.x = hp.x; shadow.position.z = hp.z; shadow.scale.setScalar(1 + 0.25 * (1.0 - clamp(hp.y, 0.6, 1.0)));
    C.group.updateMatrixWorld(true);
    if (ctx.camPos) { _cam.copy(ctx.camPos); C.group.worldToLocal(_cam); } else _cam.set(0, 1.4, 6);
    updateTrails(dt, _cam);
  };
  C.pal = pal;
  C.setPose = function (P) { if (C.ready) { C.pose.set(P); C.S.solve(C.pose, 0); } };
  return C;
}
root.PFCoach = { create, N, I, mirrorPose, lerpPose, moveName, evalMove };
})(typeof window !== 'undefined' ? window : globalThis);
