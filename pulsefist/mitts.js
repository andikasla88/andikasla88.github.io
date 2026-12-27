/* mitts.js — MITT WORK: the coach holds focus mitts in a boxing gym and you hit them, at your own pace. A mode of its own: its own scene, camera, coach and
   drills. Nothing here touches the other modes; index.html hands it the renderer, the sound and the punches the camera sees. Exposes window.PFMitts. */
(function (root) {
'use strict';
const THREE = root.THREE; if (!THREE) { root.PFMitts = null; return; }
const V3 = THREE.Vector3, v = (x, y, z) => new V3(x, y, z), clamp = (x, a, b) => x < a ? a : x > b ? b : x, lerp = (a, b, t) => a + (b - a) * t;

/* ------------------------------------------------------------------ the focus mitt
   Hand frame, metres: x along the fingers, y out of the back of the hand (so the pad faces -y), z toward the thumb. */
const PAD = [0.018, -0.040, 0];      // middle of the striking face's body
function mittGeometry() {
  const P = [], C = [], U = [], X = [];
  const sup = (th, e) => { const c = Math.cos(th), s = Math.sin(th); return [Math.sign(c) * Math.pow(Math.abs(c), e), Math.sign(s) * Math.pow(Math.abs(s), e)]; };
  const surf = (nu, nv, fn, part) => { const o = P.length / 3; for (let i = 0; i <= nv; i++) for (let j = 0; j <= nu; j++) { const q = fn(j / nu, i / nv); P.push(q[0], q[1], q[2]); C.push(q[3] === undefined ? part : q[3]); U.push(q[4] || 0, q[5] || 0); } for (let i = 0; i < nv; i++) for (let j = 0; j < nu; j++) { const a = o + i * (nu + 1) + j, b = a + 1, c = a + nu + 1, d = c + 1; X.push(a, c, b, b, c, d); } };
  // the pad: a rounded slab, a little wider at the finger end, its face dished and its edge rolled. part 0 = face, 1 = piping, 2 = side, 3 = back
  const prof = [[0.00, 0.012, 0], [0.30, 0.011, 0], [0.62, 0.005, 0], [0.82, -0.002, 0], [0.93, -0.004, 0], [0.965, -0.004, 1], [0.99, 0.000, 1], [1.0, 0.007, 1], [0.995, 0.012, 2], [1.0, 0.026, 2], [0.985, 0.038, 2], [0.93, 0.047, 3], [0.6, 0.050, 3], [0.0, 0.050, 3]];
  surf(56, prof.length - 1, (u, w) => { const k = prof[Math.round(w * (prof.length - 1))], q = sup(u * Math.PI * 2, 0.80), wx = 0.127, wz = 0.101 * (1 + 0.10 * q[0]); const x = q[0] * wx * k[0], z = q[1] * wz * k[0]; return [PAD[0] + x, PAD[1] - 0.030 + k[1] + 0.35 * z * z * -1 * (k[2] === 0 ? 1 : 0.8), z, k[2], x / wx, z / 0.101]; });
  // the pocket the fingers sit in, on the back, and the cuff
  surf(26, 12, (u, w) => { const a = (u - 0.5) * Math.PI, x = lerp(-0.045, 0.108, w), h = 0.054 * Math.pow(Math.sin(Math.PI * clamp(0.22 + 0.80 * w * 0.98, 0, 1)), 0.55), z = Math.sin(a) * (0.062 - 0.012 * w); return [x, -0.022 + Math.cos(a) * h, z, 4]; });
  const tube = (x0, x1, r, part) => surf(28, 5, (u, w) => { const th = u * Math.PI * 2, x = lerp(x0, x1, w), rr = r * (1 + 0.10 * (1 - w)) * (1 - 0.10 * Math.pow(2 * w - 1, 4)); return [x, Math.cos(th) * rr * 0.92 - 0.004, Math.sin(th) * rr, part]; }, part);
  tube(-0.100, -0.030, 0.047, 5); tube(-0.088, -0.056, 0.0505, 6);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aPart', new THREE.Float32BufferAttribute(C, 1)); g.setAttribute('aUv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(X); g.computeVertexNormals();
  // close the seams: average the normals of coincident points
  const pa = g.attributes.position.array, na = g.attributes.normal.array, key = new Map(); for (let k = 0; k < pa.length / 3; k++) { const kk = Math.round(pa[k * 3] * 2e4) + ',' + Math.round(pa[k * 3 + 1] * 2e4) + ',' + Math.round(pa[k * 3 + 2] * 2e4); (key.get(kk) || key.set(kk, []).get(kk)).push(k); }
  for (const ks of key.values()) if (ks.length > 1) { let a = 0, b = 0, c = 0; for (const k of ks) { a += na[k * 3]; b += na[k * 3 + 1]; c += na[k * 3 + 2]; } const l = Math.hypot(a, b, c) || 1; for (const k of ks) { na[k * 3] = a / l; na[k * 3 + 1] = b / l; na[k * 3 + 2] = c / l; } }
  return g;
}
const MITT_VS = 'attribute float aPart; attribute vec2 aUv; varying vec3 vN; varying vec3 vV; varying float vP; varying vec2 vU; varying vec3 vL; void main(){ vP = aPart; vU = aUv; vL = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
const MITT_FS = ['uniform vec3 uHand, uAcc; uniform float uHit, uHot, uTime; varying vec3 vN; varying vec3 vV; varying float vP; varying vec2 vU; varying vec3 vL;',
  'void main(){ vec3 n = normalize(vN), V = normalize(vV); if (dot(n, V) < 0.0) n = -n; vec3 base; float gl = 0.35; float w = fwidth(length(vU)) * 0.9 + 0.002;',
  ' if (vP < 0.5) { float r = length(vU * vec2(1.0, 0.92)); base = vec3(0.135, 0.150, 0.265); float seam = smoothstep(0.012, 0.004, abs(r - 0.80)); base = mix(base, vec3(0.24, 0.27, 0.44), smoothstep(w, -w, r - 0.80) * 0.55); base *= 1.0 - 0.45 * seam;',
  '   float ring = smoothstep(w, -w, abs(r - 0.52) - 0.085), dot0 = smoothstep(w, -w, r - 0.215); vec3 tgt = mix(uHand, vec3(1.0), 0.10 + 0.25 * uHot); base = mix(base, tgt, max(ring, dot0)); base = mix(base, base + uHand * 0.35 + 0.08, uHot * 0.55); }',
  ' else if (vP < 1.5) base = mix(uAcc, vec3(1.0), 0.08); else if (vP < 2.5) { base = vec3(0.205, 0.225, 0.375); base = mix(base, vec3(0.93, 0.95, 1.0), smoothstep(0.0030, 0.0022, abs(vL.y + 0.0485))); } else if (vP < 3.5) base = vec3(0.17, 0.19, 0.32);',
  ' else if (vP < 4.5) { base = vec3(0.20, 0.22, 0.37); float st = smoothstep(0.0036, 0.0028, abs(vL.x - 0.012)); base = mix(base, uAcc, st); } else if (vP < 5.5) { base = vec3(0.15, 0.165, 0.28); gl = 0.1; } else { base = mix(uAcc, vec3(1.0), 0.04); gl = 0.2; }',
  ' vec3 L1 = vec3(0.4210, 0.6215, 0.6616); float d = dot(n, L1), t = smoothstep(-0.02, 0.05, d); vec3 c = mix(base * vec3(0.66, 0.62, 0.80), base, t); float nh = max(dot(n, normalize(L1 + V)), 0.0), nv = max(dot(n, V), 0.0); c += vec3(0.30) * smoothstep(0.970, 0.980, nh) * gl; c += uAcc * smoothstep(0.74, 0.82, 1.0 - nv) * 0.16;',
  ' c = mix(c, c * 1.15 + uHand * 0.45 + 0.18, uHit * 0.75); gl_FragColor = vec4(c, 1.0); }'].join('\n');
let mittGeo = null;
function mittMesh(hand, acc) {
  mittGeo = mittGeo || mittGeometry();
  const m = new THREE.Mesh(mittGeo, new THREE.ShaderMaterial({ uniforms: { uHand: { value: new THREE.Color(hand) }, uAcc: { value: new THREE.Color(acc) }, uHit: { value: 0 }, uHot: { value: 0 }, uTime: { value: 0 } }, vertexShader: MITT_VS, fragmentShader: MITT_FS, side: THREE.DoubleSide, extensions: { derivatives: true } }));
  m.add(new THREE.Mesh(mittGeo, new THREE.ShaderMaterial({ vertexShader: 'void main(){ vec4 mv = modelViewMatrix * vec4(position, 1.0); mv.xyz += normalize(normalMatrix * normal) * clamp(-mv.z * 0.0012, 0.0014, 0.0050); gl_Position = projectionMatrix * mv; }', fragmentShader: 'void main(){ gl_FragColor = vec4(0.075, 0.075, 0.14, 1.0); }', side: THREE.BackSide })));
  return m;
}
// takes the gloves off a boxer and straps the mitts on. Returns { L, R } keyed by the coach's own hands, plus the gloves (reused for the player's fists).
function dressCoach(C, colL, colR, acc) {
  const out = { mitt: {}, glove: {} };
  for (const sd of ['L', 'R']) { const hb = C.S.bone[(sd === 'L' ? 'Left' : 'Right') + 'Hand']; let g = null; hb.children.forEach(o => { if (o.isMesh && o.geometry.attributes.aPart) g = o; });
    const m = mittMesh(sd === 'L' ? colL : colR, acc); m.position.copy(g.position); m.quaternion.copy(g.quaternion); m.scale.copy(g.scale); g.visible = false; hb.add(m); out.mitt[sd] = m; out.glove[sd] = g; }
  // these arms go higher than in the other modes: the lower half of a vest's armhole stays with the ribs instead of riding up on the arm
  C.group.traverse(o => { if (!o.isSkinnedMesh || o.name === 'ink' || !o.material.uniforms.uKind || o.material.uniforms.uKind.value !== 1) return; const g = o.geometry, P = g.attributes.position, I = g.attributes.skinIndex, W = g.attributes.skinWeight, names = o.skeleton.bones.map(b => b.name), rib = names.findIndex(n => /Spine2$/.test(n)), get = ['getX', 'getY', 'getZ', 'getW'], set = ['setX', 'setY', 'setZ', 'setW']; let wide = 0; for (let i = 0; i < P.count; i++) wide = Math.max(wide, Math.abs(P.getX(i))); if (rib < 0 || wide < 0.15) return;      // only the men's vests
    for (let i = 0; i < P.count; i++) { const k = clamp((1.345 - P.getY(i)) / 0.07, 0, 1); if (k <= 0) continue; { const x = P.getX(i), lim = 0.128; if (Math.abs(x) > lim) P.setX(i, Math.sign(x) * (lim + (Math.abs(x) - lim) * (1 - 0.9 * k))); } let moved = 0, slot = -1; for (let q = 0; q < 4; q++) { const b = I[get[q]](i), w = W[get[q]](i); if (b === rib) slot = q; if (/(Left|Right)(Arm|ForeArm)$/.test(names[b]) && w > 0) { const m = w * k; moved += m; W[set[q]](i, w - m); if (slot < 0 && k === 1) { slot = q; I[set[q]](i, rib); } } } if (moved > 0) { if (slot < 0) { let lo = 0; for (let q = 1; q < 4; q++) if (W[get[q]](i) < W[get[lo]](i)) lo = q; moved += W[get[lo]](i); I[set[lo]](i, rib); W[set[lo]](i, moved); } else W[set[slot]](i, W[get[slot]](i) + moved); } } P.needsUpdate = I.needsUpdate = W.needsUpdate = true; });
  return out;
}

/* ------------------------------------------------------------------ the drills
   There is no clock and no beat. The coach shows one pad and waits; the next pad comes up only when that one has been hit. A combination is repeated until its
   count is done, and only then does the next drill start. This is how pad work is taught to beginners: one punch, then two, then three, both hands home
   and the pads lowered a little after every go (Punch Mitts and Focus Pads, CUNY Pressbooks, "Beginner Cue Progression"), 10 to 20 goes of a combination before
   anything is added to it ("stacking" and "layering" in D. Ates, 7 Styles of Padwork), and the round's drills called out mixed at the end.
   Gym numbers: 1 jab, 2 cross, 3 lead hook, 4 rear hook, 5 lead uppercut, 6 rear uppercut; b = to the body. R = duck under the coach's swing, G = gloves up. */
const NAMES = { 1: 'Jab', 2: 'Cross', 3: 'Hook', 4: 'Hook', 5: 'Uppercut', 6: 'Uppercut', R: 'Duck', G: 'Guard' }, WORDS = { 1: 'one', 2: 'two', 3: 'three', 4: 'four', 5: 'five', 6: 'six', R: 'duck', G: 'hands up' };
const TIP = { jab: 'Front hand straight out, then straight back to your chin.', cross: 'Back hand straight out. Turn your back hip and heel into it.', back: 'Each hand comes home to your chin before the next one goes.', hook: 'Front elbow up, arm bent. Turn your whole body, not just the arm.', upper: 'Bend your knees a little, then drive up with your palm facing you.', body: 'Bend your knees to reach the low pad. Keep the other hand up.', duck: 'Bend your knees and sink under the swing. Eyes stay on the coach.', answer: 'Duck, come back up, then punch.', guard: 'Both gloves up by your cheeks, elbows in.', two: 'Two quick jabs from the same hand, then the cross behind them.', turn: 'Let the cross turn you. The hook comes out of that turn.', flow: 'Stay loose. Smooth first, fast later.' };
const LEVELS = {
  rookie: { name: 'Beginner', reset: 0.80, lead: 0.42, rounds: [
    { name: 'Jab and cross', set: [['1', TIP.jab], ['2', TIP.cross], ['1 2', TIP.back], ['1 1 2', TIP.two]] },
    { name: 'Add the hook', set: [['3', TIP.hook], ['1 2', TIP.cross], ['1 2 3', TIP.turn], ['1 2 3 2', TIP.back]] },
    { name: 'Uppercuts', set: [['6', TIP.upper], ['1 6', TIP.back], ['5 2', TIP.upper], ['1 2 5 2', TIP.flow]] },
    { name: 'Head and body', set: [['1 2b', TIP.body], ['1b 2', TIP.body], ['1 2 3b', TIP.turn], ['1 2b 3 2', TIP.flow]] },
    { name: 'Duck and answer', set: [['R', TIP.duck], ['R 2', TIP.answer], ['1 2 R 2', TIP.answer], ['1 2 R 3 2', TIP.flow]], still: [['2', TIP.cross], ['1 2', TIP.back], ['2 3 2', TIP.turn], ['1 2 3 2', TIP.flow]] }] },
  contender: { name: 'Medium', reset: 0.62, lead: 0.36, rounds: [
    { name: 'Straight punches', set: [['1 2', TIP.back], ['1 1 2', TIP.two], ['1 2 1 2', TIP.flow], ['1 1 2 3', TIP.turn]] },
    { name: 'Up the middle', set: [['1 6', TIP.upper], ['1 6 3', TIP.turn], ['1 6 3 2', TIP.back], ['1 2 5 2', TIP.flow]] },
    { name: 'Duck and answer', set: [['1 2 R 2', TIP.answer], ['1 2 R 3 2', TIP.turn], ['G 1 2', TIP.guard], ['3 2 R 2', TIP.flow]], still: [['2 3', TIP.turn], ['2 3 2', TIP.back], ['1 2 3 2', TIP.flow], ['3 2 1 2', TIP.flow]] },
    { name: 'Body and head', set: [['1 2b', TIP.body], ['1 2b 3', TIP.turn], ['1 2 3b 3', TIP.body], ['1 2b 3 2', TIP.flow]] },
    { name: 'Put it together', set: [['2 3 2', TIP.turn], ['1 2 3 2', TIP.back], ['1 2 5 2', TIP.upper], ['1 2 R 2 3 2', TIP.flow]] }] },
  champ: { name: 'Advanced', reset: 0.48, lead: 0.34, rounds: [
    { name: 'Long combinations', set: [['1 2 3 2', TIP.back], ['1 1 2 3 2', TIP.two], ['1 2 3 2 1 2', TIP.flow], ['1 2 1 2 3 2', TIP.flow]] },
    { name: 'Up the middle', set: [['1 2 5 2', TIP.upper], ['1 6 3 2', TIP.turn], ['5 6 3 2', TIP.upper], ['1 2 5 2 3 2', TIP.flow]] },
    { name: 'Duck and answer', set: [['1 2 R 2 3 2', TIP.answer], ['1 1 2 R 3 2', TIP.answer], ['G 2 3 2 R 2', TIP.guard], ['1 2 3 2 R 2', TIP.flow]], still: [['2 3 2', TIP.turn], ['1 1 2 3 2', TIP.two], ['3 2 1 2', TIP.back], ['1 2 3 2 3 2', TIP.flow]] },
    { name: 'Body and head', set: [['1 2b 3 2', TIP.body], ['1b 2 3 2', TIP.body], ['1 2 3b 3 2', TIP.turn], ['6b 3b 3 2', TIP.flow]] },
    { name: 'Championship round', set: [['1 2 3 2 R 3 2', TIP.answer], ['1 6 3 2 1 2', TIP.flow], ['5 2 3b 3 2', TIP.body], ['G 1 2 3b 2', TIP.guard]] }] }
};
// "1 2 3b" → [{ k, low }]
const parse = str => str.trim().split(/\s+/).filter(Boolean).map(x => ({ k: /\d/.test(x[0]) ? +x[0] : x[0], low: x[1] === 'b' }));
function rng(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
const wordsOf = seq => { const s = seq.map(q => NAMES[q.k].toLowerCase() + (q.low ? ' to the body' : '')).join(', '); return s.charAt(0).toUpperCase() + s.slice(1); };
// one round: four drills, each done reps times before the next, then the same four called out mixed
function plan(level, ri, o) {
  o = o || {}; const L = LEVELS[level], R = L.rounds[ri % L.rounds.length], reps = o.reps || 10, rnd = rng((o.seed || 1) * 97 + ri * 13 + level.length), clean = s => o.moves === false ? s.replace(/[RG]\s*/g, '').trim() : s;
  const set = (o.moves === false && R.still ? R.still : R.set).map(d => [clean(d[0]), d[1]]).filter((d, i, a) => d[0] && a.findIndex(x => x[0] === d[0]) === i), drills = set.map(d => ({ goes: Array(reps).fill(d[0]), tip: d[1], title: wordsOf(parse(d[0])) }));
  const mix = []; for (let k = 0; k < (reps > 6 ? 2 : 1); k++) { const bag = set.map(d => d[0]); while (bag.length) { let i = (rnd() * bag.length) | 0; if (bag.length > 1 && bag[i] === mix[mix.length - 1]) i = (i + 1) % bag.length; mix.push(bag.splice(i, 1)[0]); } } drills.push({ goes: mix, tip: 'Everything from this round. Watch the pads and listen for the call.', title: 'Mix it up', mix: true });
  return { name: R.name, drills };
}

/* ------------------------------------------------------------------ the target ring that closes on the pad */
const RING_FS = ['uniform vec3 uCol; uniform float uK, uA, uDir, uT, uHit; varying vec2 vUv; float ln(float d, float w){ float a = fwidth(d) * 0.9; return 1.0 - smoothstep(w - a, w + a, abs(d)); }',
  'void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p), an = atan(p.y, p.x), al = 0.0, dk = 0.0; float R0 = 0.40, R1 = R0 + 0.56 * uK; float w = 0.030 + 0.012 * (1.0 - uK);',
  ' float seg = smoothstep(0.10, 0.16, abs(fract((an + uT * 1.3) / 6.2831853 * 3.0) - 0.5)); al = max(al, ln(r - R1, w) * mix(seg, 1.0, 1.0 - uK)); dk = max(dk, ln(r - R1, w + 0.028)); al = max(al, ln(r - R0, 0.012) * 0.75); float gl = exp(-abs(r - R1) * 16.0) * 0.45 + exp(-abs(r - R0) * 14.0) * 0.30 * (1.0 - uK);',
  // chevrons say which way the punch travels: across for a hook, up for an uppercut
  ' if (uDir != 0.0) { vec2 q = uDir > 1.5 ? vec2(p.y, p.x) : vec2(p.x * uDir, p.y); float run = fract(uT * 1.8); for (int i = 0; i < 3; i++) { float o = -0.86 + float(i) * 0.15; float d = q.x - o + abs(q.y) * 0.75; float m = step(abs(q.y), 0.15); float on = 0.35 + 0.65 * smoothstep(0.5, 0.0, abs(run * 3.0 - float(i) - 0.5)); al = max(al, ln(d, 0.036) * m * on); dk = max(dk, ln(d, 0.066) * m); } }',
  ' float bl = uHit > 0.0 ? ln(r - (R0 + 0.55 * (1.0 - uHit)), 0.05 * uHit) * uHit : 0.0; vec3 c = mix(uCol, vec3(1.0), 0.04 + 0.22 * (1.0 - uK)); float a = max(al * uA, bl * 0.85); float d2 = dk * 0.55 * uA * (1.0 - a); float g2 = gl * uA * (1.0 - a) * (1.0 - d2); float t = a + d2 + g2; if (t < 0.004) discard; gl_FragColor = vec4((c * a + vec3(0.05, 0.05, 0.14) * d2 + uCol * g2) / t, t); }'].join('\n');
// a comic flash: uneven spikes, white heart, ink edge; it opens from the middle as it goes
const STAR_FS = ['uniform float uK, uRot, uSeed; uniform vec3 uCol; varying vec2 vUv; float h1(float x){ return fract(sin(x * 12.9898 + uSeed) * 43758.5453); }',
  'void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p), a = (atan(p.y, p.x) + uRot) / 6.2831853 * 9.0 + 18.0, id = mod(floor(a), 9.0), f = 1.0 - abs(fract(a) - 0.5) * 2.0; float g = smoothstep(0.0, 0.28, uK); float R = mix(0.46, 0.66 + 0.34 * h1(id), pow(f, 1.25)) * (0.45 + 0.55 * g); float hole = smoothstep(0.35, 1.0, uK) * 0.98; float w = fwidth(r) * 1.2;',
  ' float body = smoothstep(w, -w, r - R) * smoothstep(-w, w, r - R * hole); if (body < 0.01) discard; float ed = 0.050; float ink = smoothstep(-w, w, r - (R - ed)); vec3 c = mix(vec3(1.0), uCol, smoothstep(R * 0.50 - w, R * 0.50 + w, r)); c = mix(c, vec3(0.09, 0.08, 0.19), ink); gl_FragColor = vec4(c, body); }'].join('\n');
const LINES_FS = ['uniform float uA, uAsp, uSeed; varying vec2 vUv; float h1(float x){ return fract(sin(x * 91.7 + uSeed) * 43758.5453); }',
  'void main(){ vec2 p = (vUv - 0.5) * 2.0; float r = length(p) / 1.4142, a = atan(p.y * 1.0, p.x * uAsp) / 6.2831853 * 90.0 + 90.0, id = floor(a), f = abs(fract(a) - 0.5) * 2.0; float on = step(0.52, h1(id)), st = 0.60 + 0.26 * h1(id + 7.0) + 0.25 * (1.0 - uA); float k = smoothstep(st, st + 0.42, r); float ln = smoothstep(k * 0.95, k * 0.95 - 0.25, f) * step(0.001, k) * on; gl_FragColor = vec4(mix(vec3(1.0), vec3(0.09, 0.08, 0.19), step(0.80, h1(id + 3.0))), ln * uA * 0.80); }'].join('\n');
const SHADOW_FS = 'varying vec2 vUv; uniform float uO; void main(){ float r = length(vUv - 0.5) * 2.0; gl_FragColor = vec4(0.16, 0.15, 0.36, smoothstep(1.0, 0.25, r) * uO); }', UV_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';

/* ------------------------------------------------------------------ the player's arm
   aQ = (place along the arm: 0 shoulder, 1 elbow, 2 wrist; angle round it), aR = (radius, how it changes along, how it changes round). */
function armGeometry() {
  const T = [[-0.7, 0.080], [0, 0.0675], [0.03, 0.0665], [0.060, 0.0660], [0.072, 0.0575], [0.36, 0.0545], [0.62, 0.0515], [0.84, 0.0465], [1.0, 0.0445], [1.14, 0.0460], [1.32, 0.0455], [1.56, 0.0390], [1.76, 0.0325], [1.79, 0.0318], [1.80, 0.0340], [2.06, 0.0322]];
  const base = s => { let i = 0; while (i < T.length - 2 && s > T[i + 1][0]) i++; const u = clamp((s - T[i][0]) / (T[i + 1][0] - T[i][0]), 0, 1); return lerp(T[i][1], T[i + 1][1], u * u * (3 - 2 * u)); };
  const g1 = (x, w) => Math.exp(-x * x / (w * w)), lobe = (a, c, p) => Math.pow(Math.max(0, Math.cos(a - c)), p), bare = s => clamp((s - 0.072) / 0.05, 0, 1) * clamp((1.79 - s) / 0.05, 0, 1);
  const R = (s, a) => { const flat = clamp((s - 1.35) / 0.5, 0, 1); let r = base(s) * (1 - 0.09 * flat * Math.cos(2 * a)); r += bare(s) * (0.0062 * g1(s - 1.20, 0.22) * lobe(a, 1.10, 2) + 0.0056 * g1(s - 1.30, 0.25) * lobe(a, -1.7, 2) + 0.0085 * g1(s - 0.56, 0.22) * lobe(a, 2.9, 2) + 0.0080 * g1(s - 0.50, 0.24) * lobe(a, -0.4, 2) - 0.0030 * g1(s - 1.30, 0.30) * lobe(a, -0.25, 9) - 0.0040 * g1(s - 0.62, 0.22) * lobe(a, 1.35, 8)); return r; };      // the two forearm muscles, the biceps, and the groove between
  const S = []; for (let i = 0; i <= 62; i++) S.push(-0.7 + 2.76 * i / 62); S.push(0.010, 0.025, 0.060, 0.072, 1.790, 1.800); S.sort((a, b) => a - b); const nu = 26, Q = [], RR = [], P = [], X = [];
  S.forEach(s => { for (let j = 0; j <= nu; j++) { const a = j / nu * Math.PI * 2; Q.push(s, a); RR.push(R(s, a), clamp((R(s + 0.02, a) - R(s - 0.02, a)) / 0.04, -0.12, 0.12), (R(s, a + 0.05) - R(s, a - 0.05)) / 0.1 / R(s, a)); P.push(0, 0, 0); } });
  for (let i = 0; i < S.length - 1; i++) for (let j = 0; j < nu; j++) { const a = i * (nu + 1) + j, b = a + 1, c = a + nu + 1, d = c + 1; X.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('aQ', new THREE.Float32BufferAttribute(Q, 2)); g.setAttribute('aR', new THREE.Float32BufferAttribute(RR, 3)); g.setIndex(X); return g;
}
const ARM_VS = ['attribute vec2 aQ; attribute vec3 aR; uniform vec3 uS, uE, uW, uN1, uN2; uniform float uK, uFlex; varying vec3 vN; varying vec3 vV; varying vec2 vQ;',
  'vec3 at(float s){ const float d = 0.24; if (s < 1.0 - d) return uS + (uE - uS) * s; if (s > 1.0 + d) return uE + (uW - uE) * (s - 1.0); float t = (s - 1.0 + d) / (2.0 * d); vec3 a = uS + (uE - uS) * (1.0 - d), c = uE + (uW - uE) * d; return mix(mix(a, uE, t), mix(uE, c, t), t); }',
  'void main(){ float s = aQ.x; vec3 P = at(s), T = normalize(at(s + 0.012) - at(s - 0.012)); vec3 N = mix(uN1, uN2, smoothstep(0.76, 1.24, s)); N = normalize(N - T * dot(N, T)); vec3 B = cross(T, N); float c = cos(aQ.y), q = sin(aQ.y); vec3 D = N * c + B * q, A = -N * q + B * c; float r = aR.x * uK;',
  ' vN = normalize(D - T * aR.y * 3.5 - A * aR.z); P += D * r;', '#ifdef INK', ' P += vN * clamp(-P.z * 0.0016, 0.0011, 0.0034);', '#endif', ' vV = normalize(-P); vQ = aQ; gl_Position = projectionMatrix * vec4(P, 1.0); }'].join('\n');
const ARM_FS = ['uniform vec3 uTrim; varying vec3 vN; varying vec3 vV; varying vec2 vQ;',
  'void main(){ vec3 n = normalize(vN), V = normalize(vV); float s = vQ.x; vec3 alb = vec3(0.900, 0.690, 0.555), sh = vec3(0.80, 0.63, 0.62); float gl = 0.05;',
  ' if (s < 0.066) { alb = vec3(0.185, 0.205, 0.365); sh = vec3(0.66, 0.62, 0.80); if (s > 0.018) alb = uTrim * 0.95; gl = 0.0; n = normalize(n + 0.22 * vec3(sin(vQ.y * 3.0 + s * 22.0), cos(vQ.y * 2.0 - s * 17.0), 0.0)); }',      // a short sleeve with a hem in the glove's colour
  ' else if (s > 1.795) { float k = fract((s - 1.79) * 15.0 + vQ.y / 6.2831853); alb = vec3(0.945, 0.940, 0.915) * (k < 0.10 ? 0.76 : 1.0); sh = vec3(0.72, 0.70, 0.82); gl = 0.0; }',      // hand wrap
  ' vec3 L1 = vec3(0.4210, 0.6215, 0.6616); float d = dot(n, L1), t = smoothstep(0.02, 0.075, d); vec3 c = mix(alb * sh, alb, t); float nh = max(dot(n, normalize(L1 + V)), 0.0), nv = max(dot(n, V), 0.0); c += vec3(1.0, 0.94, 0.86) * smoothstep(0.962, 0.975, nh) * gl * 2.2 * t; if (s < 0.066) c += alb * smoothstep(0.74, 0.82, 1.0 - nv) * 0.14; gl_FragColor = vec4(c, 1.0); }'].join('\n');

/* ------------------------------------------------------------------ the session
   host: { renderer, $, clock() (seconds of music time), music, say, prefs, PF_BOXERS, moveOn(kind), done(result), calm } */
function create(host) {
  const $ = host.$, G = {}, bump = root.PFHolder.bump, s5 = root.PFHolder.s5; let scene = null, cam = null, gym = null, C = null, H = null, kit = null, key = '', busy = false;
  const st = { on: false, paused: false, phase: 'idle', round: 0, rounds: 3, level: 'rookie' }; G.st = st;
  const fist = {}, rings = {}, shadows = [], labels = [], stars = [], squash = { L: 0, R: 0 }; let lines = null, sparks = null, view = { x: 0, z: 0, yaw: 0, dip: 0, kick: 0, tilt: 0, sway: 0 };
  const mat = (fs, u, o) => new THREE.ShaderMaterial(Object.assign({ uniforms: u, vertexShader: UV_VS, fragmentShader: fs, transparent: true, depthWrite: false, extensions: { derivatives: true } }, o));
  function stage() {
    if (scene) return; scene = new THREE.Scene(); cam = new THREE.PerspectiveCamera(50, 1, 0.05, 60); scene.add(cam); gym = root.PFGym.build({ lite: host.lite(), pixel: (root.innerHeight || 720) * 1.2 }); scene.add(gym.group);
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(SHADOW_FS, { uO: { value: i ? 0.42 : 0.30 } })); m.rotation.x = -Math.PI / 2; m.position.y = 0.006 + i * 0.001; m.renderOrder = 1; scene.add(m); shadows.push(m); }
    for (const sd of ['L', 'R']) { const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(RING_FS, { uCol: { value: new THREE.Color(host.col[sd]) }, uK: { value: 1 }, uA: { value: 0 }, uDir: { value: 0 }, uT: { value: 0 }, uHit: { value: 0 } }, { depthTest: false })); m.scale.setScalar(0.55); m.renderOrder = 8; m.visible = false; scene.add(m); rings[sd] = m; }
    // the flash behind the glove when it lands, and the lines that rush in from the edges on a big one
    for (let i = 0; i < 3; i++) { const q = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(STAR_FS, { uK: { value: 1 }, uRot: { value: 0 }, uSeed: { value: 0 }, uCol: { value: new THREE.Color(0xffd23a) } })); q.visible = false; q.renderOrder = 7; q.t = 9; scene.add(q); stars.push(q); }
    { lines = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat(LINES_FS, { uA: { value: 0 }, uAsp: { value: 1 }, uSeed: { value: 0 } }, { depthTest: false })); lines.position.z = -0.3; lines.renderOrder = 12; lines.visible = false; lines.t = 9; lines.frustumCulled = false; cam.add(lines); }
    // impact stars: ink-edged slivers that fly off the pad
    { const n = 90, geo = new THREE.BufferGeometry(), P = new Float32Array(n * 3), A = new Float32Array(n), Cc = new Float32Array(n * 3); geo.setAttribute('position', new THREE.BufferAttribute(P, 3)); geo.setAttribute('aL', new THREE.BufferAttribute(A, 1)); geo.setAttribute('aC', new THREE.BufferAttribute(Cc, 3)); const m = new THREE.Points(geo, new THREE.ShaderMaterial({ uniforms: { uP: { value: 700 } }, transparent: true, depthWrite: false, vertexShader: 'attribute float aL; attribute vec3 aC; uniform float uP; varying vec3 vC; varying float vL; void main(){ vC = aC; vL = aL; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_PointSize = uP * 0.019 * aL / max(0.3, -mv.z); gl_Position = projectionMatrix * mv; }', fragmentShader: 'varying vec3 vC; varying float vL; void main(){ if (vL <= 0.0) discard; vec2 q = abs(gl_PointCoord - 0.5); float d = q.x * 0.55 + q.y * 0.55 + sqrt(q.x * q.y) * 0.9; if (d > 0.27) discard; gl_FragColor = vec4(mix(vC, vec3(0.10, 0.09, 0.20), step(0.205, d)), 1.0); }' })); m.frustumCulled = false; m.renderOrder = 9; scene.add(m); sparks = { m, P, A, Cc, V: new Float32Array(n * 3), n, i: 0 }; }
    for (let i = 0; i < 6; i++) { const d = document.createElement('div'); d.className = 'jl'; $('mtLabels').appendChild(d); labels.push(d); }
  }
  let labelI = 0; const _s = v(0, 0, 0), _s2 = v(0, 0, 0), _w = v(0, 0, 0), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _x = v(0, 0, 0), _y = v(0, 0, 0), _z = v(0, 0, 0);
  function label(text, cls, p) { const d = labels[labelI = (labelI + 1) % labels.length]; _s.copy(p).project(cam); d.textContent = text; d.className = 'jl ' + cls; d.style.left = clamp((_s.x * 0.5 + 0.5) * root.innerWidth, 70, root.innerWidth - 70) + 'px'; d.style.top = clamp((-_s.y * 0.5 + 0.5) * root.innerHeight, 60, root.innerHeight - 60) + 'px'; void d.offsetWidth; d.classList.add('go'); }
  function burst(p, col, n, sp) { const c = new THREE.Color(col), S = sparks; for (let k = 0; k < n; k++) { const i = S.i = (S.i + 1) % S.n, a = Math.random() * 6.283, e = 0.35 + Math.random() * 0.65; _x.setFromMatrixColumn(cam.matrixWorld, 0); _y.setFromMatrixColumn(cam.matrixWorld, 1); _z.setFromMatrixColumn(cam.matrixWorld, 2); for (let q = 0; q < 3; q++) { const ax = ['x', 'y', 'z'][q]; S.P[i * 3 + q] = p[ax]; S.V[i * 3 + q] = (_x[ax] * Math.cos(a) + _y[ax] * Math.sin(a)) * sp * e + _z[ax] * sp * 0.25 * Math.random(); } S.A[i] = 0.7 + Math.random() * 0.6; const w = Math.random() < 0.35 ? 1 : 0; S.Cc[i * 3] = w ? 1 : c.r; S.Cc[i * 3 + 1] = w ? 1 : c.g; S.Cc[i * 3 + 2] = w ? 1 : c.b; } }
  /* ---- the coach, dressed for pad work, and your own fists ---- */
  function coachIn(id, lead, done) {
    const k = id + lead; if (C && key === k) return done(); const n = root.PFCoach.create({ mirror: false, left: host.col.L, right: host.col.R, accent: 0xff5a3c, key: 0x8fd0ff });
    n.load(err => { if (err) return done(err); if (C) { scene.remove(C.group); } C = n; key = k; scene.add(C.group); C.floor(false); C.trails = false; C.group.visible = true; kit = dressCoach(C, host.col.L, host.col.R, 0xff5a3c); H = root.PFHolder.create(C, { lead }); G.H = H; G.C = C; fists(); done(); }, root.PF_BOXERS[id]);
  }
  /* ---- your own arms: shoulder to glove in one piece, at a real person's lengths ----
     Seen as you see your own: the shoulder sits just below and behind the edge of the view, 30 cm of upper arm, 27 cm of forearm, then the glove. The lengths never change;
     the elbow is solved from them, and if a pad is a little too far it is the shoulder that comes forward, as it does in a real punch. The forearm always runs straight into
     the glove. Each arm is a single tube bent by its shader, with muscle baked into the radius. */
  const UP = 0.300, FORE = 0.270, WR = 0.098, armGeo = armGeometry(), _S = v(0, 0, 0), _E = v(0, 0, 0), _W = v(0, 0, 0), _pl = v(0, 0, 0), _gx = v(0, 0, 0);
  function fists() {
    for (const sd of ['L', 'R']) { if (fist[sd]) cam.remove(fist[sd].g, fist[sd].arm); const src = kit.glove[sd], g = new THREE.Group(), gl = new THREE.Mesh(src.geometry, src.material.clone()); gl.material.uniforms.uBody.value = new THREE.Color(host.col[sd]); gl.add(new THREE.Mesh(src.geometry, src.children[0].material.clone())); gl.scale.setScalar(1.0); g.add(gl);
      const u = { uS: { value: v(0, 0, 0) }, uE: { value: v(0, 0, 0) }, uW: { value: v(0, 0, 0) }, uN1: { value: v(0, 1, 0) }, uN2: { value: v(0, 1, 0) }, uK: { value: 1.0 }, uTrim: { value: new THREE.Color(host.col[sd]) }, uFlex: { value: 0 } }, mk = ink => { const q = new THREE.Mesh(armGeo, new THREE.ShaderMaterial({ defines: ink ? { INK: 1 } : {}, uniforms: u, vertexShader: ARM_VS, fragmentShader: ink ? 'void main(){ gl_FragColor = vec4(0.10, 0.07, 0.13, 1.0); }' : ARM_FS, side: ink ? THREE.BackSide : THREE.FrontSide })); q.frustumCulled = false; return q; }, arm = new THREE.Group(); arm.add(mk(false), mk(true));
      cam.add(g); cam.add(arm); fist[sd] = { g, gl, arm, u, mat: gl.material, at: -9, T: 0.1, hold: 0.05, back: 0.28, type: 'straight', aim: v(0, 0, -1.6), from: v(0, 0, 0), fq: new THREE.Quaternion(), pos: v(0, 0, 0), q: null, hit: 0, k: 0, sq: 0, low: false }; }
  }
  const _px = v(0, 0, 0), _py = v(0, 0, 0), _pp = v(0, 0, 0), _gp = v(0, 0, 0), _sr = v(0, 0, 0), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();
  const face = (x, y, q) => { _x.copy(x).normalize(); _y.copy(y).addScaledVector(_x, -y.dot(_x)).normalize(); _z.crossVectors(_x, _y); _m.makeBasis(_x, _y, _z); return q.setFromRotationMatrix(_m); };
  // the shoulder at rest and with that punch fully out (it comes forward and in as the body turns), and the way the elbow points
  const SH = { rest: [0.215, -0.260, 0.02], straight: [0.235, -0.180, 0.00], hook: [0.300, -0.170, -0.33], upper: [0.150, -0.345, -0.30] }, PO = { rest: [0.42, -1, 0.10], straight: [0.75, -0.65, 0.10], hook: [1, 0.55, 0.20], upper: [0.40, -0.85, 0.45] };
  const LEAN = { straight: 0.115, hook: 0.13, upper: 0.13 };      // how far you step in behind it
  function elbowOf(S, W, pole, E) { _y.subVectors(W, S); let d = _y.length(); _y.multiplyScalar(1 / d); const mx = (UP + FORE) * 0.985; if (d > mx) { S.addScaledVector(_y, d - mx); d = mx; } d = Math.max(d, 0.10); const a = (d * d + UP * UP - FORE * FORE) / (2 * d), h = Math.sqrt(Math.max(1e-6, UP * UP - a * a)); _z.copy(pole).addScaledVector(_y, -pole.dot(_y)).normalize(); return E.copy(S).addScaledVector(_y, a).addScaledVector(_z, h); }
  function launch(f, sd, t, T) { f.from.copy(f.pos); f.fq.copy(f.g.quaternion); f.at = t; f.T = T; f.hold = f.q ? (f.q.power || f.rk ? 0.105 : 0.070) : 0.02; f.back = f.type === 'straight' ? 0.27 : 0.32; }
  function drawFists(dt, t) {      // up by the cheeks at rest; a punch gathers speed all the way to the pad, sinks in with it, and comes home the same way
    const tall = cam.aspect < 0.8, wide = cam.aspect > 1.2 ? 1 : 0.62, nar = tall ? 0.52 : 1, low3 = tall ? 0.085 : 0; for (const sd of ['L', 'R']) { const f = fist[sd], o = fist[sd === 'L' ? 'R' : 'L'], sg = sd === 'L' ? -1 : 1, u = t - f.at; f.hit = Math.max(0, f.hit - dt * 5); f.sq *= Math.exp(-dt * 19); f.mat.uniforms.uHit.value = f.hit;
      const live = st.phase === 'rest' ? 1 : 0, up = host.guardUp && host.guardUp() ? 1 : 0; f.low2 = (f.low2 || 0) + (live - (f.low2 || 0)) * Math.min(1, dt * 5); f.up = (f.up || 0) + (up - (f.up || 0)) * Math.min(1, dt * 14); const bob = 0.007 * Math.sin(t * 3.1 + sg) + 0.003 * Math.sin(t * 5.3 + 2 * sg);
      _px.set(-sg * 0.22, 0.72, -0.66); _py.set(sg * 0.55, 0.50, 0.66); face(_px, _py, _qa); _gp.set(sg * (0.235 * wide - 0.075 * f.up - 0.015 * o.k), (tall ? -0.275 : -0.205) + bob - 0.12 * f.low2 + 0.085 * f.up + 0.018 * o.k, -0.47 + 0.03 * o.k);      // the other hand stays home and tucks in
      let k = 0, e = 0; if (u >= 0 && u < f.T + f.hold + f.back) { const out = u < f.T; e = clamp(u / f.T, 0, 1); k = out ? 0.28 * e + 0.72 * Math.pow(e, 2.2) : u < f.T + f.hold ? 1 : 1 - s5((u - f.T - f.hold) / f.back);
        if (f.type === 'straight') { _px.copy(f.aim).sub(_s.set(sg * 0.235 * nar, -0.180 - low3, 0.00)); _py.set(-sg * 0.25, 1, 0.1); } else if (f.type === 'hook') { _px.set(-sg * 0.78, 0.04, -0.62); _py.set(sg * 0.10, 1, 0); } else { _px.set(-sg * 0.14, 0.84, -0.52); _py.set(0, -0.35, -0.94); } face(_px, _py, _qb); _w.copy(f.aim).addScaledVector(_x.copy(_px).normalize(), -0.072 + 0.012 * f.sq);
        if (out) { _pp.copy(f.from).lerp(_w, k); _qa.copy(f.fq).slerp(_qb, s5(Math.min(1, e * 1.25))); } else { _pp.copy(_gp).lerp(_w, k); _qa.slerp(_qb, s5(Math.min(1, k * 1.2))); }
        const arc = Math.sin(Math.PI * (out ? e : k)) * (out ? 1 : 0.5); if (f.type === 'hook') { _pp.x += sg * 0.13 * wide * arc; _pp.z += 0.04 * arc; } else if (f.type === 'upper') _pp.y -= 0.10 * arc; } else _pp.copy(_gp);
      f.k = k; f.pos.copy(_pp); const q = f.sq, ks = k * k * (3 - 2 * k), S0 = SH.rest, S1 = SH[f.type], P0 = PO.rest, P1 = PO[f.type]; f.g.scale.set(1.06 * (1 - 0.17 * q), 1.06 * (1 + 0.09 * q), 1.06 * (1 + 0.09 * q));
      _pl.set(sg * lerp(P0[0], P1[0], ks), lerp(P0[1], P1[1], ks), lerp(P0[2], P1[2], ks)); _gx.set(1, 0, 0).applyQuaternion(_qa); _py.set(0, 1, 0).applyQuaternion(_qa);
      for (let it = 0; it < 5; it++) { _W.copy(_pp).addScaledVector(_gx, -WR + 0.018 * q); _S.set(sg * lerp(S0[0], S1[0], ks) * nar, lerp(S0[1], S1[1], ks) - low3, lerp(S0[2], S1[2], ks)); elbowOf(_S, _W, _pl, _E); _gx.multiplyScalar(0.35).addScaledVector(_z.subVectors(_W, _E).normalize(), 0.65).normalize(); }      // hand and forearm settle into one line
      face(_gx, _py, _qa); f.g.position.copy(_pp); f.g.quaternion.copy(_qa); const U = f.u; U.uN2.value.set(0, 1, 0).applyQuaternion(_qa); _y.subVectors(_E, _S).normalize(); _qb.setFromUnitVectors(_x.subVectors(_W, _E).normalize(), _y); U.uN1.value.copy(U.uN2.value).applyQuaternion(_qb); U.uS.value.copy(_S); U.uE.value.copy(_E); U.uW.value.copy(_W); U.uFlex.value = k;
    }
  }
  /* ---- the moment it lands ---- */
  let starI = 0; const vib = n => { if (host.lite() && navigator.vibrate) try { navigator.vibrate(n); } catch (e) { /* not allowed */ } };
  function impact(q, hand, o, t) {
    const f = fist[hand], big = o.rk ? 1 : q.power ? 0.8 : 0, w = clamp(o.pw, 0.75, 1.15), calm = host.calm; f.hit = 1; f.sq = 1; padWorld(q.hand, _s2); const type = q.type;
    burst(_s2, o.clean ? 0xffd84a : host.col[hand], Math.round((o.clean ? 16 : 11) + 20 * big), 1.9 + 1.3 * big); rings[q.hand].material.uniforms.uHit.value = 1; squash[q.hand] = 1;
    const S = stars[starI = (starI + 1) % stars.length], U = S.material.uniforms; _y.subVectors(cam.position, _s2).normalize(); S.hand = q.hand; S.t = 0; S.big = big; S.w = w; U.uRot.value = Math.random() * 6.28; U.uSeed.value = Math.random() * 50; U.uCol.value.setHex(big ? 0xffb21f : 0xffd84a); S.quaternion.copy(cam.quaternion);
    view.kick = Math.min(1.6, view.kick + (big ? 1.4 : type === 'straight' ? 0.75 : 0.85) * w); view.kx = hand === 'L' ? 1 : -1; view.sh = Math.min(1.5, (view.sh || 0) + (big ? 1.25 : 0.55) * w); if (big && !calm) lines.t = 0;
    host.music.sfxMitt(o.grade, { hand, type, combo: st.hits, big }); vib(big ? 45 : 16); if (o.n) { st.shown = o.n; st.dirty = true; host.music.sfxStreak(o.n, host.unclock(t + 0.45), 0.5, true); } st.wince = { t, k: o.rk ? 1 : q.power ? 0.7 : 0.28 };
    label(o.text, o.cls, _w.copy(_s2).add(_y.set(0, 0.20, 0))); if (o.rk) { if (o.say) host.say(o.say, true, 'hype'); host.music.sfxRoar(0.30); padWorld(q.hand, _s2); _s2.copy(C.S.pos.Head); _s2.y += 0.10; burst(_s2, 0xbfe6ff, 9, 1.3); }
  }
  /* ---- running a round: nothing here counts time against the player ---- */
  const now = () => host.clock(), leadOf = () => host.lead(), other = h => h === 'L' ? 'R' : 'L', later = (at, f) => st.todo.push({ at, f });
  const ROUND = ['one', 'two', 'three', 'four', 'five'], PRAISE = ['Nice!', 'Yes!', 'Beautiful!', 'Sharp!', 'That’s it!', 'Clean!', 'Love it!'], pick = a => a[(Math.random() * a.length) | 0];
  function open(level, rounds, reps) {
    if (busy) return; busy = true; stage(); st.level = LEVELS[level] ? level : 'rookie'; st.rounds = rounds; st.goal = reps || 10; host.fade(() => coachIn(host.boxer(), leadOf(), err => { busy = false; if (err) { host.toast('This boxer could not be loaded for mitt work.'); return host.quit(); }
      Object.assign(st, { on: true, paused: false, round: -1, hits: 0, clean: 0, tries: 0, times: [], kcal: 0, started: performance.now(), power: 0, drillsDone: 0, reps: 0, seed: (Date.now() / 60000) | 0, dirty: true, todo: [], cues: [], cur: null, lastHit: -9, t0: now(), spb: 0.58, tag: '' }); Object.assign(view, { x: 0, z: 0, yaw: 0, dip: 0, kick: 0 }); H.clear(); H.root.x = H.root.z = H.root.yaw = 0; H.move = null; for (const sd of ['L', 'R']) { fist[sd].at = -9; fist[sd].q = null; } H.rk = null; H.tired = 0; st.since = 0; st.shown = 0; st.openAt = 0; st.wince = null;
      host.armed(0, 0); host.enter(); nextRound(); }));
  }
  function nextRound() {
    const t = now(); st.round++; st.R = plan(st.level, st.round, { seed: st.seed, moves: host.prefs.moves, reps: st.goal }); st.phase = 'intro'; st.di = -1; st.todo = []; st.cues = []; st.cur = null; H.mood = 'ready'; H.clear(); st.t0 = t; host.playMusic(st.round, t + 0.1);
    $('mtRound').textContent = 'Round ' + (st.round + 1) + (st.rounds > 1 ? ' of ' + st.rounds : ''); $('mtName').textContent = st.R.name; $('mtRest').classList.add('hidden'); $('mtCall').className = ''; tip(st.round === 0 ? 'Take your time. The coach holds the pad there until you hit it.' : ''); st.dirty = true;
    H.tired *= 0.3; host.music.bell(1); host.say(st.round === 0 ? 'Take your time. I wait for you.' : 'Round ' + ROUND[st.round] + '. ' + st.R.name + '.', true, 'cue'); H.act('come', t + 0.7, { hand: other(leadOf()) }); H.act('clap', t + 2.0, {}); host.pat(t + 2.0, 0.34); host.pat(t + 2.27, 0.42); later(t + 2.7, nextDrill);
  }
  function tip(text) { const el = $('mtTip'); el.textContent = text; el.className = text ? 'on' : ''; st.tipTop = text ? el.offsetTop - 36 : 1e9; }
  const handName = h => h === 'L' ? 'Left' : 'Right', punchName = q => (q.kind === 'punch' ? handName(q.hand) + ' ' : '') + NAMES[q.k].toLowerCase() + (q.low ? ' to the body' : '');
  const chip = q => '<i class="' + (q.kind === 'punch' ? q.hand : 'mv') + (q.power ? ' pw' : '') + '"><b>' + (q.kind === 'punch' ? q.k : q.kind === 'roll' ? '⤵' : '✋') + '</b><s>' + (q.kind === 'punch' ? '<u>' + handName(q.hand) + '</u>' : '') + NAMES[q.k] + (q.low ? ' low' : '') + '</s></i>';
  const call = seq => { const s = seq.map(q => WORDS[q.k] + (q.low ? ' body' : '')).join(', '); return s.charAt(0).toUpperCase() + s.slice(1) + '!'; };
  function build(str, power) { const lead = leadOf(), seq = parse(str).map((q, i) => { const num = typeof q.k === 'number', hand = num ? (q.k % 2 ? lead : other(lead)) : null; return { k: q.k, i, kind: num ? 'punch' : q.k === 'R' ? 'roll' : 'guard', hand, type: num ? (q.k < 3 ? 'straight' : q.k < 5 ? 'hook' : 'upper') : null, low: q.low, power: false, state: '' }; }); if (power && seq[seq.length - 1].kind === 'punch') seq[seq.length - 1].power = true; return seq; }
  function paintCall() { const el = $('mtCall'); el.innerHTML = st.cues.map(chip).join(''); el.className = 'on' + (st.cues.length > 4 ? ' many' : ''); st.chips = el.querySelectorAll('i'); mark(); }
  function mark() { if (!st.chips) return; st.cues.forEach((q, i) => { const c = st.chips[i]; if (!c) return; c.classList.toggle('ok', q.state === 'ok'); c.classList.toggle('no', q.state === 'skip'); c.classList.toggle('cur', q === st.cur); }); }
  function nextDrill() {
    const t = now(); if (++st.di >= st.R.drills.length) return endRound(t); const D = st.D = st.R.drills[st.di]; st.phase = 'work'; st.rep = 0; st.cues = build(D.goes[0]); st.cur = null; paintCall(); tip(D.tip); $('mtName').textContent = D.mix ? 'Mix it up' : 'Drill ' + (st.di + 1) + ' of ' + (st.R.drills.length - 1); st.dirty = true;
    host.say(D.mix ? 'Now mix them up. Listen for the call.' : D.title + '. ' + D.tip, true, 'cue'); later(t + (D.mix ? 1.6 : 0.8), startGo);
  }
  function startGo() {
    const t = now(), D = st.D, last = st.rep === D.goes.length - 1; st.pending = false; st.cues = build(D.goes[st.rep], last); paintCall(); if (st.rep === 2 && !D.mix) tip('');
    if (D.mix) { if (st.rep) host.say(call(st.cues), true, 'cue'); if (st.rep === 1) tip(''); } else if (last) host.say(st.level === 'rookie' ? 'Last one!' : 'Last one, big finish!', true, 'hype'); else if (st.rep === 1) host.say('Again!', false, 'hype'); else if (st.rep > 1 && st.cues.length > 1 && Math.random() < 0.5) host.say(call(st.cues), false, 'cue'); show(0, LEVELS[st.level].lead + 0.06); st.dirty = true;
  }
  // one thing at a time: the pad (or the swing, or the pat on the gloves) that the player has to answer now
  function show(i, lead) {
    const t = now(), q = st.cur = st.cues[i], p = st.cues[i - 1]; q.since = t; q.told = t; mark();
    if (q.kind === 'punch') { const same = p && p.hand === q.hand; const rest = p && p.kind !== 'punch' ? p.kind === 'roll' ? 0.34 : 0.22 : 0; q.from = t + (rest ? 0.20 : same ? 0.20 : 0.14); q.pad = H.cue({ now: t, late: rest ? 0.25 : 0, t: t + lead + (same ? 0.08 : q.type === 'hook' && i ? 0.09 : 0) + rest + (p && p.pad ? Math.max(0, p.pad.goal - t - 0.072) : 0), hand: q.hand, type: q.type, low: q.low, power: q.power, wait: true }); }
    else { const nx = st.cues[i + 1]; q.swing = nx && nx.hand ? other(nx.hand) : Math.random() < 0.5 ? 'L' : 'R'; q.goes = 0; feed(q, t + (q.kind === 'roll' ? 0.95 : 0.75)); }
  }
  function feed(q, at) { q.at = at; q.goes++; q.sw = 0; if (q.kind === 'roll') { H.act('swing', at, { hand: q.swing }); host.say('Duck!', true, 'hype'); } else { H.act('tap', at, { hand: 'L' }); H.act('tap', at + 0.24, { hand: 'R' }); host.pat(at, 0.26); host.pat(at + 0.24, 0.30); host.say('Hands up!', true, 'hype'); } }
  const OUCH = { stagger: ['Whoa! Strong!', 'You pushed me back!', 'Okay! Big punch!'], spin: ['Whoa! What a hook!', 'You turned me round!', 'Heavy hook!'], lift: ['Oh! Lifted me up!', 'Wow, what an uppercut!'], fold: ['Oof! Good body shot!', 'Oof! Right in the ribs!'] };
  // now and then a punch is too much for the coach: always the last one of a drill, otherwise about one in seven, sooner if it was thrown hard. Never in the middle of a combination
  function rocked(q, ev) { st.since++; if (q.i + 1 < st.cues.length || st.phase !== 'work') return null; const hard = clamp(((ev.speed || 2.4) - 2.8) / 2.5, 0, 0.35), n = st.since; if (!(q.power || n >= 11 || (n >= 5 && Math.random() < 0.24 + hard))) return null; st.since = 0; return q.low ? 'fold' : q.type === 'hook' ? 'spin' : q.type === 'upper' ? 'lift' : 'stagger'; }
  function done(q, t, state, rk) {      // answered: only now does the next one come up
    q.state = state || 'ok'; st.cur = null; st.lastHit = t; if (st.phase === 'ready') { st.phase = 'go'; later(t + 0.7, nextRound); return; } mark(); if (q.i + 1 < st.cues.length) return show(q.i + 1, LEVELS[st.level].lead);
    // the whole combination is done: hands home, pads down a little, and again
    st.rep++; st.reps++; st.dirty = true; const D = st.D, L = LEVELS[st.level];
    st.openAt = t + (rk ? 1.62 : 0.28); if (rk && Math.random() < 0.6) H.act('shake', t + 1.02, { hand: q.hand }); else if (rk) H.act('come', t + 1.42, { hand: other(q.hand) });
    if (st.rep >= D.goes.length) { st.drillsDone++; tip(''); if (!rk) { H.act('nod', t + 0.34, {}); host.say('Good work.', true, 'hype'); walk(t + 0.5, 1); } else later(t + 1.8, () => { H.act('nod', now() + 0.2, {}); host.say('Good work.', false, 'hype'); }); later(t + (rk ? 3.2 : 2.1), nextDrill); return; }
    if (!rk) { if (st.rep % 3 === 0) { if (Math.random() < 0.6) H.act('nod', t + 0.24, {}); host.say(pick(PRAISE), false, 'hype'); } if (st.rep % 4 === 2) walk(t + 0.20, 0.7); } st.pending = true; later(t + (rk ? 1.88 : L.reset), () => { if (st.pending) startGo(); });
  }
  function walk(at, k) { const r = H.root, home = Math.hypot(r.x, r.z), turn = r.yaw > 0.5 ? 1 : r.yaw < -0.5 ? -1 : Math.random() < 0.5 ? -1 : 1; let dx = turn * (0.12 + Math.random() * 0.14) * k, dz = 0; if (Math.random() < 0.3) { dz = (Math.random() < 0.5 ? -1 : 1) * 0.11 * k; dx *= 0.4; } if (home > 0.75) { const c0 = Math.cos(r.yaw), s0 = Math.sin(r.yaw); dx = clamp(-r.x * c0 + r.z * s0, -0.26, 0.26); dz = clamp(-r.x * s0 - r.z * c0, -0.2, 0.2); } later(at, () => H.step(dx, dz, -dx / 1.15, now() + 0.26, false)); }
  function run(t) {
    H.beat = (t - st.t0) / st.spb; for (let i = 0; i < st.todo.length; i++) if (t >= st.todo[i].at) { const f = st.todo.splice(i, 1)[0].f, r = st.round, p = st.phase; f(); if (!st.on || st.round !== r || st.phase !== p) return; i = -1; }
    const q = st.cur; if (!q) return;
    if (q.kind === 'punch') {      // waiting, for as long as it takes. Now and then the coach says what the pad is for
      if (t - q.told > (q.told === q.since ? 6 : 10) && st.phase === 'work') { q.told = t; host.say(punchName(q) + '.', false, 'cue'); tip((host.help && host.help()) || st.D.tip); if (!H.acts.length) H.act('come', t + 0.45, { hand: other(q.hand) }); }
      return; }
    const d = t - q.at, on = d > -0.45 && host.moveOn(q.kind === 'roll' ? 'duck' : 'block'); if (on) q.seen = true; if (q.kind === 'roll' && !q.sw && d > -0.16) { q.sw = 1; host.music.sfxWhoosh(4, other(q.swing)); }
    if (q.seen && d > (q.kind === 'roll' ? 0.10 : 0.26)) { hitCount(t); host.music.sfxMittMove(q.kind); label(q.kind === 'roll' ? 'Under it!' : 'Good guard!', 'GREAT', _w.set(0, 1.52, 0.4).applyMatrix4(pair)); return done(q, t); }
    if (d > 0.75 && !q.seen) { if (q.goes >= 3) { label('Keep going', 'GOOD', _w.set(0, 1.52, 0.4).applyMatrix4(pair)); return done(q, t, 'skip'); }      // the camera may not see it: after three goes the drill moves on rather than trapping anyone
      label(q.kind === 'roll' ? 'Duck under it' : 'Gloves up', 'GOOD', _w.set(0, 1.52, 0.4).applyMatrix4(pair)); tip(q.kind === 'roll' ? TIP.duck : TIP.guard); feed(q, t + 1.35); }
  }
  function hitCount(t, quiet) { st.hits++; st.times.push(performance.now(), 2.5); H.tired = Math.min(1, H.tired + 0.012); if (quiet) return; st.shown = st.hits; st.dirty = true; host.music.sfxStreak(st.hits, host.unclock(t + 0.45), 0.5, true); }
  G.punch = function (ev) {
    if (!st.on || st.paused) return; const t = now(), f = fist[ev.hand]; st.times.push(performance.now(), ev.speed || 2); st.tries++;
    if (!st.cur && st.pending && st.phase === 'work' && t > st.openAt) { const n = build(st.D.goes[st.rep])[0]; if (n.kind === 'punch' && n.hand === ev.hand) startGo(); }      // already going again before the pad is up: the coach catches it
    const q = st.cur, strict = host.prefs.leniency === 'strict', mine = q && q.kind === 'punch' && ev.hand === q.hand, ok = mine && (t >= q.from || st.lastHit < t - 0.28) && (!strict || ev.type === q.type); f.type = ok ? q.type : ev.type; f.low = ok && q.low; f.rk = null; host.count1();
    if (!ok) { aim(f, null, ev.hand); launch(f, ev.hand, t, 0.115); host.whiff(ev); if (q && q.kind === 'punch' && t - q.since > 0.45 && t - (st.hint || -9) > 1.2) { st.hint = t; q.helped = true; label(mine ? 'Try the ' + NAMES[q.k].toLowerCase() : handName(q.hand) + ' hand', 'GOOD', padWorld(q.hand, _w).add(_y.set(0, 0.26, 0))); } return; }
    const form = ev.key || ev.type === q.type, clean = form && !q.helped, grade = clean ? 'PERFECT' : 'GREAT', pw = clamp(0.80 + ((ev.speed || 2.4) - 1.6) * 0.16, 0.78, 1.12); if (st.phase !== 'ready') { if (clean) st.clean++; if (q.power) st.power++; hitCount(t, true); } const rk = rocked(q, ev), K = rk ? clamp(0.85 + 0.25 * (pw - 0.8) + (q.power ? 0.15 : 0), 0.8, 1.1) : 0;
    H.strike(q.pad, t, pw * (0.94 + Math.random() * 0.16) * (rk ? 1.25 : 1), (Math.random() - 0.5) * 0.25); if (rk) H.rock(rk, q.hand, q.pad.goal, K); f.rk = rk; aim(f, q, ev.hand); launch(f, ev.hand, t, q.pad.goal - t); host.music.sfxWhoosh(0.6, ev.hand);
    const o = { clean, grade, pw, rk, n: st.phase === 'ready' ? 0 : st.hits, text: rk || q.power ? pick(['BOOM!', 'POW!', 'WHAM!']) : clean ? pick(['Nice!', 'Clean!', 'Yes!', 'Good!']) : 'Good!', cls: q.power || clean ? 'PERFECT' : 'GREAT', say: rk ? pick(OUCH[rk]) : '' }; q.pad.onHit = at => impact(q, ev.hand, o, at); done(q, t, null, rk);
  };
  function endRound(t) { const last = st.round + 1 >= st.rounds; st.phase = 'bell'; st.cur = null; st.cues = []; host.music.bell(last ? 3 : 2); host.stopMusic(); $('mtCall').className = ''; tip(''); H.act('cheer', t + 0.35, {}); host.music.sfxRoar(0.55); host.say(last ? 'That’s time! Great work today.' : 'Good round!', true, 'hype'); later(t + 3.3, last ? () => finish(false) : rest); }
  // the break lasts as long as the player wants: hitting the pad starts the next round
  function rest() {
    const t = now(), nx = plan(st.level, st.round + 1, { seed: st.seed, moves: host.prefs.moves, reps: st.goal }); st.phase = 'rest'; H.mood = 'rest'; $('mtRest').classList.remove('hidden'); $('mtRestNext').textContent = 'Next: ' + nx.name; $('mtRestAcc').textContent = 'Breathe and shake out your hands'; host.say('Breathe. Shake out your hands.', 'queue', 'calm'); later(t + 1.6, stroll);
    later(t + 8, () => { st.phase = 'ready'; H.mood = 'ready'; $('mtRestAcc').textContent = 'Hit the pad when you are ready'; host.say('Hit the pad when you are ready.', true, 'cue'); st.cues = build('1'); st.chips = null; show(0, 0.7); });
  }
  function stroll() { if (st.phase !== 'rest') return; const t = now(), r = H.root, a = r.x > 0.2 ? -1 : r.x < -0.2 ? 1 : Math.random() < 0.5 ? -1 : 1; H.step(a * 0.16, r.z < -0.1 ? 0.08 : -0.04, -a * 0.10 - r.yaw * 0.25, t + 0.26, false); later(t + 2.2 + Math.random() * 1.4, stroll); }
  function finish(quit) { const over = !quit || st.phase === 'rest' || st.phase === 'ready' || st.phase === 'go'; st.on = false; st.phase = 'idle'; st.todo = []; st.cur = null; H && H.clear(); setTag(''); tip(''); host.stopMusic(); host.done({ quit, level: LEVELS[st.level].name, key: st.level, rounds: st.round + (over ? 1 : 0), of: st.rounds, hits: st.hits, clean: st.hits ? st.clean / st.hits : 0, drills: st.drillsDone, reps: st.reps, kcal: st.kcal, secs: (performance.now() - st.started) / 1000, power: st.power }); }
  G.skipRest = () => { if (st.on && (st.phase === 'rest' || st.phase === 'ready')) nextRound(); };
  G.skipDrill = () => { if (st.on && st.phase === 'work') { st.todo = []; st.pending = false; H.clear(); st.cur = null; nextDrill(); } };
  G.stop = () => { if (st.on) finish(true); };
  G.pause = p => { if (!st.on) return; st.paused = p; };
  // a small name tag under the pad that is waiting: which hand, which punch
  function setTag(text, hand) { const el = $('mtTag'); if (st.tag !== text) { st.tag = text; el.textContent = text; el.className = text ? 'on ' + (hand || '') : ''; } }
  /* ---- one frame ---- */
  const pair = new THREE.Matrix4(); function padWorld(sd, out) { return kit.mitt[sd].localToWorld(out.set(PAD[0], PAD[1] - 0.03, 0)); }
  function aim(f, q, hand) { if (q) { padWorld(q.hand, f.aim); cam.worldToLocal(f.aim); } else f.aim.set((hand === 'L' ? -1 : 1) * 0.10, -0.10, -1.35); f.q = q; }
  G.frame = function (dt, tp) {
    if (!scene || !C) return; const w = root.innerWidth || 1280, h = root.innerHeight || 720, asp = w / h; if (st.paused) dt = 0; const t = now(); let adt = st.lastT === undefined ? dt : clamp(t - st.lastT, 0, 0.1); if (st.paused) adt = 0; st.lastT = t;
    if (st.on && !st.paused) { run(t); st.kcal += host.kcal(st.times) * dt / 60; }
    if (adt > 0 || !G.drawn) { C.visible = true; C.update({ now: t, dt: adt || 0.001, beatNow: H.beat || 0, beat: (t - (st.t0 || 0)) / (st.spb || 0.58), spb: st.spb || 0.58, camPos: cam.position }); G.drawn = true;
      { const W = st.wince, u = W ? t - W.t : 9, b = root.PFHolder.bump; if (u < 1.8) { const p = C.pal, long = W.k > 0.9 ? 1 : 0; p.blink.value = Math.max(p.blink.value, W.k * b(u - 0.07, 0.06, 0.16 + 0.60 * long)); p.eff.value = Math.max(p.eff.value, long * (b(u - 0.09, 0.07, 0.68) + 0.60 * b(u - 1.22, 0.25, 0.40))); } } }      // eyes screwed shut, mouth open, then a breath out
    // the camera is the player's head: it turns with the coach, half a step behind
    const r = H.now || H.root, e = 1 - Math.exp(-dt * 3.4), duck = host.ducking() ? 1 : 0; view.x += (r.x - view.x) * e; view.z += (r.z - view.z) * e; view.yaw += (r.yaw - view.yaw) * e; view.dip += (duck - view.dip) * (1 - Math.exp(-dt * (duck ? 13 : 8))); view.kick *= Math.exp(-dt * 9.5); view.sh = (view.sh || 0) * Math.exp(-dt * 12); { const kl = fist.L ? fist.L.k : 0, kr = fist.R ? fist.R.k : 0, F = kl > kr ? fist.L : fist.R, g = Math.max(kl, kr) * (F ? LEAN[F.type] : 0), d = kr - kl, lw = F && F.low ? Math.max(kl, kr) : 0; view.go = (view.go || 0) + (g - (view.go || 0)) * (1 - Math.exp(-dt * 20)); view.lo = (view.lo || 0) + (lw - (view.lo || 0)) * (1 - Math.exp(-dt * 14)); view.tw = (view.tw || 0) + (d - (view.tw || 0)) * (1 - Math.exp(-dt * 14)); } const calm = host.calm ? 0 : 1, tall = asp < 0.8, D = (tall ? 1.52 : asp < 1.3 ? 1.44 : 1.42) + (st.phase === 'rest' ? 0.45 : 0);
    view.D = view.D === undefined ? D : view.D + (D - view.D) * (1 - Math.exp(-dt * 2)); pair.makeRotationY(view.yaw); pair.setPosition(view.x, 0, view.z); const sw = 0.010 * Math.sin(t * 1.7), k = view.kick * calm, shk = view.sh * calm, jx = Math.sin(t * 93) * 0.0060 * shk, jy = Math.cos(t * 121 + 1) * 0.0055 * shk, go = view.go * calm; _s.set(sw + (view.kx || 1) * 0.010 * k + jx, 1.575 - 0.34 * view.dip + 0.007 * Math.sin(t * 3.4) * calm + jy - 0.10 * view.lo * calm, view.D - go - 0.022 * k).applyMatrix4(pair); cam.position.copy(_s); _s2.set(jx * 0.7, (tall ? 1.14 : 1.170) - 0.10 * view.dip + jy * 0.7 - 0.05 * view.lo * calm, 0).applyMatrix4(pair); cam.up.set(Math.sin(0.012 * k * (view.kx || 1) + 0.016 * view.tw * calm), 1, 0); cam.lookAt(_s2); const fov = tall ? 68 : asp < 1.3 ? 55 : 51; if (cam.aspect !== asp || cam.fov !== fov) { cam.aspect = asp; cam.fov = fov; cam.updateProjectionMatrix(); sparks.m.material.uniforms.uP.value = h * (root.devicePixelRatio || 1); } cam.updateMatrixWorld(true); C.group.updateMatrixWorld(true);
    // the pad to hit now lights up; its ring settles as the pad arrives, then breathes for as long as it takes
    for (const sd of ['L', 'R']) { const M = kit.mitt[sd], U = M.material.uniforms, rg = rings[sd], ru = rg.material.uniforms, q = st.on && st.cur && st.cur.hand === sd ? st.cur : null, A = H.arm[sd], vis = q ? clamp((A.show - 0.35) / 0.4, 0, 1) : 0, age = q ? t - q.pad.up : 0; U.uHot.value += (vis - U.uHot.value) * Math.min(1, dt * 18); U.uHit.value = Math.max(0, U.uHit.value - dt * 6); ru.uHit.value = Math.max(0, ru.uHit.value - dt * 4.5); if (ru.uHit.value > 0.95) U.uHit.value = 1; squash[sd] *= Math.exp(-dt * 17); if (M.sy === undefined) M.sy = M.scale.y; M.scale.y = M.sy * (1 - 0.34 * squash[sd]);
      ru.uA.value = q ? vis * (ru.uHit.value > 0.02 ? 0.25 + 0.75 * (1 - ru.uHit.value) : 1) : 0; ru.uK.value = q ? (age < 0 ? clamp(-age / 0.35, 0, 1) * 0.42 : 0.085 * (0.5 - 0.5 * Math.cos(age * 3.4))) : 0; ru.uDir.value = q ? (q.type === 'hook' ? (sd === 'L' ? 1 : -1) : q.type === 'upper' ? 2 : 0) : 0; ru.uT.value = tp; rg.visible = ru.uA.value > 0.01 || ru.uHit.value > 0.01; if (rg.visible) { padWorld(sd, _s); _s2.subVectors(cam.position, _s).normalize(); rg.position.copy(_s).addScaledVector(_s2, 0.05); rg.quaternion.copy(cam.quaternion); } }
    { const q = st.on && st.cur && st.cur.kind === 'punch' ? st.cur : null, want = q && H.arm[q.hand].show > 0.7 && (st.level === 'rookie' || st.rep < 1 || t - q.since > 3 || st.phase === 'ready'); setTag(want ? punchName(q) : '', q && q.hand); if (want) { padWorld(q.hand, _s); _s.y -= 0.172; _s.project(cam); const el = $('mtTag'); el.style.left = clamp((_s.x * 0.5 + 0.5) * w, 84, w - 84) + 'px'; el.style.top = Math.min((-_s.y * 0.5 + 0.5) * h, st.tipTop || 1e9) + 'px'; } }
    for (const sd of ['L', 'R']) { const f = fist[sd]; if (f.q && t - f.at < f.T + f.hold) { padWorld(f.q.hand, f.aim); cam.worldToLocal(f.aim); } } drawFists(dt, t);
    for (const S of stars) { S.t += dt; const L = S.big ? 0.19 : 0.16, k = S.t / L; S.visible = k < 1; if (S.visible) { S.material.uniforms.uK.value = k; S.scale.setScalar((S.big ? 0.50 : 0.37) * (S.w || 1) * (host.calm ? 0.7 : 1)); S.quaternion.copy(cam.quaternion); if (k < 0.6) { padWorld(S.hand, _s); _s2.subVectors(cam.position, _s).normalize(); S.position.copy(_s).addScaledVector(_s2, 0.030); } } }
    if (lines) { lines.t += dt; const k = lines.t / 0.30; lines.visible = k < 1; if (lines.visible) { const hh = 0.3 * Math.tan(cam.fov * Math.PI / 360) * 2; lines.scale.set(hh * cam.aspect * 1.02, hh * 1.02, 1); lines.material.uniforms.uAsp.value = cam.aspect; lines.material.uniforms.uA.value = 1 - k * k; if (k < 0.1) lines.material.uniforms.uSeed.value = Math.random() * 9; } }
    { const S = sparks; let any = false; for (let i = 0; i < S.n; i++) if (S.A[i] > 0) { any = true; S.A[i] -= dt * 3.0; for (let q = 0; q < 3; q++) { S.P[i * 3 + q] += S.V[i * 3 + q] * dt; S.V[i * 3 + q] *= Math.exp(-dt * 5); } } S.m.visible = any; S.m.geometry.attributes.position.needsUpdate = S.m.geometry.attributes.aL.needsUpdate = S.m.geometry.attributes.aC.needsUpdate = true; }
    { const P = C.S.pos, hp = P.Hips; shadows[0].position.x = hp.x; shadows[0].position.z = hp.z; shadows[0].scale.set(1.05, 0.86, 1); [['LeftToeBase', 1], ['RightToeBase', 2]].forEach(([n, i]) => { const b = P[n], q = C.S.bone[n.replace('ToeBase', 'Foot')]; q.getWorldPosition(_s); shadows[i].position.x = _s.x * 0.45 + b.x * 0.55; shadows[i].position.z = _s.z * 0.45 + b.z * 0.55; const hgt = clamp((b.y - 0.02) / 0.10, 0, 1); shadows[i].scale.set(0.24, 0.34, 1); shadows[i].material.uniforms.uO.value = 0.46 * (1 - 0.6 * hgt); }); }
    if (st.dirty) { st.dirty = false; const n = st.D && st.phase === 'work' ? st.D.goes.length : 0, txt = n ? Math.min(st.rep, n) + '/' + n : ''; $('mtClock').textContent = txt; $('mtBar').style.width = (n ? 100 * st.rep / n : 0) + '%'; $('mtCombo').textContent = st.shown; $('mtScore').classList.toggle('low', st.shown < 1); }
    { const n = st.D && st.phase === 'work' ? st.D.goes.length : 0; if (n) gym.clock(Math.min(st.rep, n) + '/' + n, st.D.mix ? 'MIX' : 'DRILL ' + (st.di + 1), false); else gym.clock(st.phase === 'rest' || st.phase === 'ready' ? 'REST' : 'R' + (Math.max(0, st.round) + 1), 'PULSEFIST', false); }
    gym.update(tp); host.renderer().render(scene, cam);
  };
  G.open = open; G.now = now; Object.defineProperty(G, 'cam', { get: () => cam }); Object.defineProperty(G, 'scene', { get: () => scene }); Object.defineProperty(G, 'kit', { get: () => kit }); Object.defineProperty(G, 'gym', { get: () => gym }); G.fist = fist; G.view = view;
  return G;
}
root.PFMitts = { mittMesh, dressCoach, create, LEVELS, parse, plan, parts: { armGeometry, ARM_VS, ARM_FS, STAR_FS, LINES_FS, UV_VS } };      // parts: the player's arms and the comic flashes, shared with bag.js
})(typeof window !== 'undefined' ? window : globalThis);
