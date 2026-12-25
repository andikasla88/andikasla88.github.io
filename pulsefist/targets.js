/* targets.js — target (orb) geometry + materials for FABLE PULSEFIST.
 * Shared by the game (index.html) and the target showcase (showcase.html).
 * Punch type is encoded four ways: colour, silhouette, motion and arrival position.
 * Each target is a lit glass orb with a luminous core and moving plasma, a soft halo, a comet trail, type-specific
 * hardware (gimbal rings / swoosh / thrust chevrons…), a closing reticle in the hand colour and a faceplate with the
 * type glyph and hand letter. Written against the Three.js r128 global. Nothing is allocated after create().
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  const R = 0.40;
  const COLORS = { straight: 0x9c38fa, hook: 0xf50031, upper: 0x7cff0a, move: 0xf0f6ff };
  const DEEP = { straight: 0x4a12b8, hook: 0x8f0026, upper: 0x1f9a06, move: 0xaebcdc };      // shadow side of the glass
  const HAND_HEX = { L: '#ffffff', R: '#ff9b3d', C: '#f0f6ff' };
  const HAND_COL = { L: 0xe8f4ff, R: 0xff9b3d, C: 0xf0f6ff };
  const TYPES = ['straight', 'hook', 'upper', 'duck', 'block', 'stepIn', 'stepBack'];
  const PUNCHES = ['straight', 'hook', 'upper'];
  const isMove = t => t === 'duck' || t === 'block' || t === 'stepIn' || t === 'stepBack';
  const colorOf = t => COLORS[isMove(t) ? 'move' : t];
  const cssOf = t => '#' + colorOf(t).toString(16).padStart(6, '0');
  const SKY = { top: { value: new THREE.Color(0x6db4ff) }, hor: { value: new THREE.Color(0xffe6ee) } };       // world sky, reflected in the glass
  function setSky(top, hor) { SKY.top.value.setHex(top); SKY.hor.value.setHex(hor); }

  /* ---- shared geometry (built once, never during play) -------------------- */
  let GEO = null;
  function swoosh(radius, a0, a1, r0, r1, headR, grow) {           // one surface: a tapered arc tube that flares into its own arrowhead; grow > 0 gives the matching outline hull
    const N = 48, M = 14, tH = 0.83, pos = [], idx = [], rings = [];
    for (let i = 0; i <= N; i++) { const t = i / N; if (t < tH) rings.push([t, r0 + (r1 - r0) * Math.pow(t / tH, 1.4)]); else { if (!rings.hd) { rings.hd = 1; rings.push([tH, r1]); rings.push([tH, headR]); } rings.push([t, headR * (1 - (t - tH) / (1 - tH))]); } }
    if (grow) { rings.unshift([-0.012, r0]); rings.push([1.02, 0]); }
    for (const q of rings) { const a = a0 + (a1 - a0) * q[0], rr = q[1] + (grow || 0), cx = Math.cos(a) * radius, cy = Math.sin(a) * radius;
      for (let j = 0; j < M; j++) { const b = j / M * Math.PI * 2, o = Math.cos(b) * rr; pos.push(cx + Math.cos(a) * o, cy + Math.sin(a) * o, Math.sin(b) * rr); } }
    for (let i = 0; i < rings.length - 1; i++) for (let j = 0; j < M; j++) { const a = i * M + j, b = i * M + (j + 1) % M, c = a + M, d = b + M; idx.push(a, c, b, b, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); g.setIndex(idx); g.computeVertexNormals(); return g;
  }
  function geos() {
    if (GEO) return GEO;
    const shield = new THREE.Shape();
    shield.moveTo(-0.46, 0.5); shield.lineTo(0.46, 0.5); shield.lineTo(0.46, -0.04);
    shield.quadraticCurveTo(0.44, -0.4, 0, -0.62); shield.quadraticCurveTo(-0.44, -0.4, -0.46, -0.04); shield.lineTo(-0.46, 0.5);
    const shieldG = new THREE.ExtrudeGeometry(shield, { depth: 0.1, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.05, bevelSegments: 4, curveSegments: 16 });
    shieldG.translate(0, 0, -0.05);
    const spike = [[0.001, -0.8], [0.4, -0.8], [0.62, -0.78], [0.78, -0.72], [0.89, -0.6], [0.94, -0.44], [0.93, -0.26], [0.87, -0.06], [0.77, 0.16], [0.65, 0.38], [0.52, 0.58], [0.4, 0.75], [0.29, 0.89], [0.19, 0.99], [0.1, 1.06], [0.04, 1.09], [0.001, 1.1]].map(p => new THREE.Vector2(p[0] * R, p[1] * R));
    GEO = {
      shell: {
        straight: new THREE.SphereGeometry(R, 48, 32),
        hook: new THREE.SphereGeometry(R, 48, 32).scale(1.22, 0.9, 0.56),
        upper: new THREE.LatheGeometry(spike, 56),
        duck: new THREE.CylinderGeometry(0.22, 0.22, 3.7, 28, 1).rotateZ(Math.PI / 2),
        block: shieldG,
        stepIn: new THREE.TorusGeometry(R * 1.45, 0.085, 16, 64),
        stepBack: new THREE.TorusGeometry(R * 1.45, 0.085, 16, 64)
      },
      ringA: new THREE.TorusGeometry(R * 1.46, 0.03, 12, 80),
      swoosh: swoosh(R * 1.66, 0.12, 0.2 + Math.PI * 0.9, 0.014, 0.052, 0.135, 0), swooshK: swoosh(R * 1.66, 0.12, 0.2 + Math.PI * 0.9, 0.014, 0.052, 0.135, 0.02),
      chev: new THREE.TorusGeometry(R * 1.0, 0.03, 8, 48), flare: new THREE.ConeGeometry(R * 0.4, R * 1.2, 20, 1, true),
      cap: new THREE.SphereGeometry(0.22, 24, 16), field: new THREE.PlaneGeometry(3.7, 1).translate(0, -0.5, 0),
      pip: new THREE.ConeGeometry(0.07, 0.2, 10),
      retArc: new THREE.TorusGeometry(1, 0.032, 6, 20, Math.PI * 0.28), plate: new THREE.CircleGeometry(1, 48), bezel: new THREE.TorusGeometry(1.0, 0.07, 10, 56),
      trail: new THREE.CylinderGeometry(0.015, R * 0.72, 1, 20, 8, true).translate(0, 0.5, 0).rotateX(Math.PI / 2)
    };
    return GEO;
  }

  /* ---- faceplate textures: type glyph + hand letter ------------------------ */
  const plates = {};
  function drawLetter(c, ch, cx, cy, h, col) {        // hand letters drawn as paths, so they never depend on a web font
    c.save(); c.translate(cx, cy); c.scale(h, h); c.strokeStyle = col; c.lineWidth = 0.25; c.lineCap = 'round'; c.lineJoin = 'round'; c.beginPath();
    if (ch === 'L') { c.moveTo(-0.3, -0.5); c.lineTo(-0.3, 0.5); c.lineTo(0.34, 0.5); }
    else if (ch === 'R') { c.moveTo(-0.32, 0.5); c.lineTo(-0.32, -0.5); c.lineTo(0.06, -0.5); c.arc(0.06, -0.24, 0.26, -Math.PI / 2, Math.PI / 2); c.lineTo(-0.32, 0.02); c.moveTo(0.04, 0.04); c.lineTo(0.36, 0.5); }
    c.stroke(); c.restore();
  }
  function drawPlate(type, hand, cv, tag) {
    const S = cv.width, c = cv.getContext('2d'), col = cssOf(type), move = isMove(type), h = S / 2;
    c.clearRect(0, 0, S, S);
    const g = c.createRadialGradient(h * 0.8, h * 0.7, S * 0.05, h, h, h); g.addColorStop(0, '#1d2540'); g.addColorStop(1, '#070912');
    c.beginPath(); c.arc(h, h, h * 0.98, 0, 7); c.fillStyle = g; c.fill();
    c.save(); c.beginPath(); c.arc(h, h, h * 0.98, 0, 7); c.clip(); const sh = c.createLinearGradient(0, 0, 0, S * 0.6); sh.addColorStop(0, 'rgba(255,255,255,0.20)'); sh.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = sh; c.beginPath(); c.ellipse(h, S * 0.16, h * 0.86, h * 0.5, 0, 0, 7); c.fill(); c.restore();
    c.lineCap = 'round'; c.lineJoin = 'round'; c.textAlign = 'center'; c.textBaseline = 'middle';
    if (move) {
      const words = tag === 'weave' ? ['WEAVE'] : tag === 'sway' ? ['SWAY', 'BACK'] : { duck: ['DUCK'], block: ['BLOCK'], stepIn: ['STEP', 'IN'], stepBack: ['STEP', 'BACK'] }[type];
      c.fillStyle = '#f4f8ff'; c.font = '700 ' + Math.round(S * (words.length > 1 ? 0.2 : 0.27)) + 'px "Chakra Petch", "Arial Narrow", Arial, sans-serif';
      words.forEach((w, i) => c.fillText(w, h, S * (words.length > 1 ? 0.33 + i * 0.19 : 0.4), S * 0.8));
      const y = S * 0.74;
      if (type === 'block') { if (hand !== 'C') drawLetter(c, hand, h, y, S * 0.2, HAND_HEX[hand]); }
      else if (type === 'duck' && hand !== 'C') {        // DUCK, and a fat arrow to the open side
        const d = hand === 'L' ? -1 : 1, u = S / 256; c.fillStyle = HAND_HEX[hand]; c.beginPath(); c.moveTo(h + d * 62 * u, y); c.lineTo(h + d * 18 * u, y - 36 * u); c.lineTo(h + d * 18 * u, y - 14 * u); c.lineTo(h - d * 56 * u, y - 14 * u); c.lineTo(h - d * 56 * u, y + 14 * u); c.lineTo(h + d * 18 * u, y + 14 * u); c.lineTo(h + d * 18 * u, y + 36 * u); c.closePath(); c.fill();
      }
      else { const d = type === 'stepBack' ? -1 : 1; c.strokeStyle = '#f4f8ff'; c.lineWidth = S * 0.05; c.beginPath(); c.moveTo(h - S * 0.11, y - S * 0.05 * d); c.lineTo(h, y + S * 0.055 * d); c.lineTo(h + S * 0.11, y - S * 0.05 * d); c.stroke(); }      // ▼ toward you, ▲ away
    } else {
      const gx = h, gy = S * 0.31, u = S / 256; c.strokeStyle = col; c.fillStyle = col; c.lineWidth = 12 * u;
      if (tag === 'body') { c.font = '700 ' + Math.round(S * 0.2) + 'px "Chakra Petch", "Arial Narrow", Arial, sans-serif'; c.fillText('BODY', gx, gy + 4 * u); c.lineWidth = 9 * u; c.beginPath(); c.moveTo(gx - 22 * u, gy + 38 * u); c.lineTo(gx, gy + 52 * u); c.lineTo(gx + 22 * u, gy + 38 * u); c.stroke(); }      // a body shot says so, with a chevron pointing down
      else if (type === 'straight') { c.beginPath(); c.arc(gx, gy, 36 * u, 0, 7); c.stroke(); c.beginPath(); c.arc(gx, gy, 13 * u, 0, 7); c.fill(); }
      else if (type === 'hook') { const d = hand === 'R' ? -1 : 1; for (let i = -1; i <= 1; i += 2) { c.beginPath(); c.moveTo(gx + (i * 21 - 14) * d * u, gy - 30 * u); c.lineTo(gx + (i * 21 + 14) * d * u, gy); c.lineTo(gx + (i * 21 - 14) * d * u, gy + 30 * u); c.stroke(); } }      // chevrons point the way the fist swings
      else { c.beginPath(); c.moveTo(gx, gy + 36 * u); c.lineTo(gx, gy - 28 * u); c.moveTo(gx - 30 * u, gy - 2 * u); c.lineTo(gx, gy - 36 * u); c.lineTo(gx + 30 * u, gy - 2 * u); c.stroke(); }
      drawLetter(c, hand, h, S * 0.7, S * 0.27, HAND_HEX[hand] || '#fff');
    }
  }
  function badgeTexture(type, hand, tag) {
    const key = type + '|' + hand + (tag ? '|' + tag : ''); if (plates[key]) return plates[key].tex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 512; drawPlate(type, hand, cv, tag);
    const tex = new THREE.CanvasTexture(cv); tex.anisotropy = 8; plates[key] = { tex, cv, type, hand, tag }; return tex;
  }
  function refreshLabels() { for (const k in plates) { const p = plates[k]; drawPlate(p.type, p.hand, p.cv, p.tag); p.tex.needsUpdate = true; } }      // call once web fonts have loaded
  let stripeTex = null, haloTex = null;
  function hazardTexture() {            // downward chevrons fading out: "get under this"
    if (stripeTex) return stripeTex;
    const cv = document.createElement('canvas'); cv.width = 128; cv.height = 256; const c = cv.getContext('2d'); c.clearRect(0, 0, 128, 256);
    c.lineWidth = 14; c.lineJoin = 'miter'; for (let k = 0; k < 4; k++) { c.strokeStyle = 'rgba(240,246,255,' + (0.9 - k * 0.24) + ')'; c.beginPath(); c.moveTo(18, 14 + k * 62); c.lineTo(64, 46 + k * 62); c.lineTo(110, 14 + k * 62); c.stroke(); }
    stripeTex = new THREE.CanvasTexture(cv); stripeTex.wrapS = THREE.RepeatWrapping; stripeTex.repeat.set(9, 1); return stripeTex;
  }
  function haloTexture() {
    if (haloTex) return haloTex;
    const cv = document.createElement('canvas'); cv.width = cv.height = 128; const c = cv.getContext('2d'), g = c.createRadialGradient(64, 64, 0, 64, 64, 64);
    g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.3, 'rgba(255,255,255,0.5)'); g.addColorStop(0.62, 'rgba(255,255,255,0.14)'); g.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128); haloTex = new THREE.CanvasTexture(cv); return haloTex;
  }

  /* ---- the glass: luminous core, moving plasma, sky reflection, crisp highlights ---- */
  const ORB_VS = 'varying vec3 vN; varying vec3 vV; varying vec3 vP;\nvoid main(){ vP = position; vec4 mv = modelViewMatrix * vec4(position, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }';
  const ORB_FS = [
    'uniform vec3 uColor, uDeep, uSkyTop, uSkyHor; uniform float uOpacity, uTime, uHot, uCore, uPlasma, uChrome;',
    'varying vec3 vN; varying vec3 vV; varying vec3 vP;',
    'void main(){',
    '  vec3 n = normalize(vN), v = normalize(vV); float nv = clamp(dot(n, v), 0.0, 1.0), fr = pow(1.0 - nv, 3.0);',
    '  vec3 q = vP * 6.0;',
    '  float pl = sin(q.x + uTime*1.1 + sin(q.y*1.3 + uTime*0.7)*1.5) * sin(q.y*1.1 - uTime*0.9 + sin(q.z*1.2 + uTime*0.4)*1.4) * sin(q.z + uTime*0.6 + sin(q.x*0.9)*1.2);',
    '  pl = pl*0.5 + 0.5;',
    '  vec3 tint = mix(uColor, vec3(1.0), 0.5); float top = smoothstep(-0.75, 0.9, n.y);',
    '  vec3 c = mix(uDeep, uColor, 0.3 + 0.7*top); c = mix(c, tint, top*top*0.42);',                        // gel: light top, saturated underside
    '  c = mix(c, uDeep * 0.82, pow(nv, 2.0) * 0.5 * uCore);',                                              // looking through the thick middle is deeper
    '  c += uColor * smoothstep(0.6, 0.95, pl) * 0.4 * uPlasma * (0.35 + 0.65*nv);',                         // light caught inside, moving
    '  vec3 r = reflect(-v, n); vec3 sky = mix(uSkyHor, uSkyTop, clamp(r.y*0.6 + 0.5, 0.0, 1.0));',
    '  if (uChrome > 0.5) {',                                                                                // utility targets: three-band chrome (sky / dark horizon / warm ground)
    '    float h = n.y * 0.72 + vP.y * 0.9 + 0.2; vec3 up = mix(vec3(0.78, 0.88, 1.0), vec3(1.0), smoothstep(0.05, 0.95, h)); vec3 dn = mix(vec3(0.36, 0.34, 0.40), vec3(0.80, 0.72, 0.68), smoothstep(-1.0, -0.12, h));',
    '    c = mix(dn, up, smoothstep(-0.05, 0.05, h)); c *= 1.0 - 0.5 * (1.0 - smoothstep(0.0, 0.09, abs(h + 0.03)));',
    '  }',
    '  c = mix(c, mix(tint, sky, 0.4), fr * 0.85);',                                                         // fresnel rim: lightened tint plus the world sky
    '  float s1 = smoothstep(0.955, 0.965, dot(reflect(-normalize(vec3(-0.45, 0.78, 0.44)), n), v));',       // hard-edged highlights
    '  float s2 = smoothstep(0.988, 0.992, dot(reflect(-normalize(vec3(0.62, 0.3, 0.72)), n), v));',
    '  c += vec3(1.0) * (s1 * 0.95 + s2 * 0.75);',
    '  c = mix(c, vec3(1.0), uHot * 0.08);',
    '  gl_FragColor = vec4(c, uOpacity);',
    '}'].join('\n');
  const METAL_FS = 'uniform vec3 uColor; uniform float uOpacity; varying vec3 vN; varying vec3 vV; varying vec3 vP;\nvoid main(){ vec3 n = normalize(vN), v = normalize(vV); float fr = pow(1.0 - clamp(dot(n, v), 0.0, 1.0), 3.0); vec3 c = uColor * (0.7 + 0.3 * smoothstep(-0.5, 0.8, n.y)); c = mix(c, vec3(1.0), fr * 0.45) + vec3(1.0) * smoothstep(0.95, 0.965, dot(reflect(-normalize(vec3(-0.45, 0.78, 0.44)), n), v)) * 0.8; gl_FragColor = vec4(c, uOpacity); }';
  // a lit, bevelled-looking solid for rings and hardware (also used by the game for the gate)
  function metalMat(hex) { return new THREE.ShaderMaterial({ uniforms: { uColor: { value: new THREE.Color(hex) }, uOpacity: { value: 1 } }, vertexShader: ORB_VS, fragmentShader: METAL_FS, transparent: true, side: THREE.DoubleSide }); }
  const TRAIL_VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const TRAIL_FS = 'uniform vec3 uColor; uniform float uOpacity; varying vec2 vUv; void main(){ float t = vUv.y; float a = pow(1.0 - t, 1.7) * uOpacity; gl_FragColor = vec4(mix(vec3(1.0), uColor, clamp(t*2.2 + 0.25, 0.0, 1.0)) * a, a); }';

  function create() {
    const G = geos();
    const group = new THREE.Group(), inner = new THREE.Group(); group.add(inner);
    const U = { uColor: { value: new THREE.Color(COLORS.straight) }, uDeep: { value: new THREE.Color(DEEP.straight) }, uSkyTop: SKY.top, uSkyHor: SKY.hor, uOpacity: { value: 1 }, uTime: { value: 0 }, uHot: { value: 0 }, uCore: { value: 1 }, uPlasma: { value: 1 }, uChrome: { value: 0 } };
    const shellMat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: ORB_VS, fragmentShader: ORB_FS, transparent: true });
    const exMat = new THREE.MeshBasicMaterial({ color: COLORS.straight, transparent: true, side: THREE.DoubleSide });
    const hotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide });
    const retMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    const handMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, side: THREE.DoubleSide }), keyMat = new THREE.MeshBasicMaterial({ color: 0x0a0c16, transparent: true, side: THREE.BackSide });
    const bezMat = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true });
    const plateMat = new THREE.MeshBasicMaterial({ map: badgeTexture('straight', 'L'), transparent: true, depthWrite: false });
    const fieldMat = new THREE.MeshBasicMaterial({ map: hazardTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide });
    const haloMat = new THREE.SpriteMaterial({ map: haloTexture(), color: COLORS.straight, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending });
    const trailU = { uColor: U.uColor, uOpacity: { value: 0.5 } };
    const trailMat = new THREE.ShaderMaterial({ uniforms: trailU, vertexShader: TRAIL_VS, fragmentShader: TRAIL_FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor });
    const outMat = new THREE.MeshBasicMaterial({ color: 0x1a0a3a, transparent: true, side: THREE.BackSide });
    const ringMat = metalMat(0xffffff);
    const mats = [exMat, hotMat, retMat, bezMat, plateMat, fieldMat, handMat, outMat];

    const halo = new THREE.Sprite(haloMat); halo.scale.setScalar(R * 5.2); halo.renderOrder = 0; group.add(halo);
    const trail = new THREE.Mesh(G.trail, trailMat); trail.renderOrder = 1; trail.visible = false; group.add(trail);
    const outline = new THREE.Mesh(G.shell.straight, outMat); outline.renderOrder = 1; inner.add(outline);      // dark hull: the silhouette reads on any world
    const shell = new THREE.Mesh(G.shell.straight, shellMat); shell.renderOrder = 2; inner.add(shell);

    const ex = {};
    ex.straight = new THREE.Group();                                   // gimbal rings
    const ringA = new THREE.Mesh(G.ringA, ringMat); ex.straight.add(ringA);
    ex.hook = new THREE.Group();                                       // a swoosh that shows the swing
    const swK = new THREE.Mesh(G.swooshK, keyMat), sw = new THREE.Mesh(G.swoosh, handMat); ex.hook.add(swK, sw);       // hand-coloured swoosh inside a dark hull grown from the same centreline
    ex.upper = new THREE.Group();                                      // thrust chevrons that climb
    const ch1 = new THREE.Mesh(G.chev, exMat), ch2 = new THREE.Mesh(G.chev, hotMat); ch1.rotation.x = ch2.rotation.x = Math.PI / 2; ex.upper.add(ch1, ch2);
    const flare = new THREE.Mesh(G.flare, hotMat); flare.rotation.x = Math.PI; flare.position.y = -R * 1.5; ex.upper.add(flare);
    ex.duck = new THREE.Group();
    const field = new THREE.Mesh(G.field, fieldMat); field.position.y = -0.34; ex.duck.add(field);
    for (const d of [-1, 1]) { const c = new THREE.Mesh(G.cap, hotMat); c.position.x = d * 1.85; ex.duck.add(c); }
    ex.step = new THREE.Group(); const pips = [];
    for (let i = 0; i < 8; i++) { const p = new THREE.Mesh(G.pip, hotMat); pips.push(p); ex.step.add(p); }
    for (const k in ex) { ex[k].traverse(o => { o.renderOrder = 3; }); ex[k].visible = false; inner.add(ex[k]); }
    swK.renderOrder = 2;

    const plateG = new THREE.Group(), plate = new THREE.Mesh(G.plate, plateMat), bezel = new THREE.Mesh(G.bezel, bezMat); plate.renderOrder = 4; bezel.renderOrder = 4; plateG.add(plate, bezel); inner.add(plateG);
    const reticle = new THREE.Group();
    for (let i = 0; i < 4; i++) { const a = new THREE.Mesh(G.retArc, retMat); a.rotation.z = i * Math.PI / 2 + 0.33; a.renderOrder = 5; reticle.add(a); }
    group.add(reticle);
    const Z = new THREE.Vector3(0, 0, 1), dir = new THREE.Vector3();

    const T = {
      group, inner, type: null, hand: null, mats, shellMat,
      set(type, hand, tag) {
        T.type = type; T.hand = hand;
        const move = isMove(type), key = move ? 'move' : type, step = type === 'stepIn' || type === 'stepBack';
        shell.geometry = G.shell[type]; shell.scale.setScalar(1); outline.geometry = G.shell[type];
        if (type === 'duck') outline.scale.set(1.012, 1.16, 1.16); else if (step) outline.scale.set(1.035, 1.035, 1.6); else if (type === 'block') outline.scale.set(1.07, 1.07, 1.5); else outline.scale.setScalar(1.075);
        outMat.color.setHex(COLORS[key]).multiplyScalar(0.3); if (move) outMat.color.setHex(0x1a2236);
        U.uColor.value.setHex(COLORS[key]); U.uDeep.value.setHex(DEEP[key]); U.uCore.value = (type === 'straight' || type === 'hook') ? 1 : type === 'upper' ? 0.7 : 0.3; U.uPlasma.value = move ? 0 : type === 'upper' ? 0.6 : 1; U.uChrome.value = move ? 1 : 0;      // body moves are clean pearl, no plasma
        exMat.color.setHex(move ? 0x35e0ff : COLORS[key]); hotMat.color.setHex(move ? 0x35e0ff : 0xffffff); fieldMat.color.setHex(move ? 0x9ff0ff : 0xffffff); haloMat.color.setHex(move ? 0x9fdcff : COLORS[key]); ringMat.uniforms.uColor.value.setHex(HAND_COL[hand] || 0xffffff);
        ex.straight.visible = type === 'straight'; ex.hook.visible = type === 'hook'; ex.upper.visible = type === 'upper'; ex.duck.visible = type === 'duck'; ex.step.visible = step;
        ex.hook.scale.x = hand === 'R' ? 1 : -1;            // the swoosh shows the way that fist swings
        plateMat.map = badgeTexture(type, hand, tag); bezMat.color.setHex(move ? 0x35e0ff : HAND_COL[hand] || 0xffffff);
        const pz = { straight: R * 0.985, hook: R * 0.56, upper: R * 0.93, duck: 0.23, block: 0.11, stepIn: 0.0, stepBack: 0.0 }[type];
        const ps = { straight: R * 0.52, hook: R * 0.52, upper: R * 0.4, duck: 0.42, block: 0.34, stepIn: R * 1.16, stepBack: R * 1.16 }[type];
        plateG.position.set(0, type === 'upper' ? -R * 0.2 : 0, pz + 0.012); plateG.scale.setScalar(ps);
        retMat.color.setHex(HAND_COL[hand] || COLORS.move); handMat.color.setHex(HAND_COL[hand] || 0xffffff);
        reticle.visible = type !== 'duck'; halo.scale.setScalar(R * (type === 'duck' ? 3.2 : step ? 6.4 : 5.2));
        inner.rotation.set(0, 0, 0); inner.position.set(0, 0, 0); trail.visible = false; plateG.rotation.z = 0;
        const way = type === 'duck' ? hand === 'L' ? -1 : hand === 'R' ? 1 : 0 : 0;      // a duck to one side: the bar slopes up to the open side, and the badge with its arrow sits there, clear of the boxer's face
        field.visible = !way; if (way) { inner.rotation.z = way * 0.20; plateG.rotation.z = -way * 0.20; plateG.position.x = way * 1.1; plateG.scale.setScalar(0.44); }
        inner.scale.setScalar(type === 'block' ? 0.7 : 1);
        if (move && hand !== 'C') bezMat.color.setHex(HAND_COL[hand] || 0x35e0ff);
      },
      // direction the target came from (world space) and trail length; len 0 hides the trail
      aim(dx, dy, dz, len) { if (!(len > 0.05)) { trail.visible = false; return; } trail.visible = true; trail.quaternion.setFromUnitVectors(Z, dir.set(dx, dy, dz).normalize()); trail.scale.set(1, 1, len); },
      // t seconds, approach 0..1 (1 = at the strike point), pulse 0..1 decaying after each beat, fade 0..1
      update(t, approach, pulse, fade) {
        const a = Math.max(0, Math.min(1, approach)), type = T.type;
        U.uTime.value = t; U.uHot.value = a * a; U.uOpacity.value = fade;
        for (let i = 0; i < mats.length; i++) mats[i].opacity = fade;
        retMat.opacity = fade * (0.4 + 0.6 * a); keyMat.opacity = fade; ringMat.uniforms.uOpacity.value = fade; haloMat.opacity = fade * (0.34 + 0.14 * pulse); trailU.uOpacity.value = fade * 0.55;
        if (type === 'straight') { ringA.rotation.set(1.02 + Math.sin(t * 0.9) * 0.1, Math.sin(t * 1.3) * 0.34, t * 1.6); }      // tilted like a planet's ring: it sweeps under the faceplate, never across it
        else if (type === 'hook') { ex.hook.rotation.z = Math.sin(t * 3.4) * 0.26 * (T.hand === 'R' ? 1 : -1); }
        else if (type === 'upper') {
          inner.position.y = 0.13 * pulse;                  // climbs on every beat
          const k1 = (t * 1.6) % 1, k2 = (t * 1.6 + 0.5) % 1;
          ch1.position.y = -R * (1.75 - 0.95 * k1); ch1.scale.setScalar(0.65 + 0.4 * (1 - k1)); ch2.position.y = -R * (1.75 - 0.95 * k2); ch2.scale.setScalar(0.65 + 0.4 * (1 - k2));
          flare.scale.set(1, 0.7 + 0.8 * pulse, 1);
        }
        else if (type === 'duck') { field.scale.y = 0.3 + 1.5 * a; fieldMat.map.offset.y = t * 0.6; }
        else if (type === 'block') { inner.rotation.y = Math.sin(t * 2.0) * 0.2; }
        else {
          const inw = type === 'stepIn', ph = (t * 1.2) % 1, rr = R * (inw ? 2.25 - 0.55 * ph : 1.9 + 0.55 * ph);
          for (let i = 0; i < pips.length; i++) { const an = i / pips.length * Math.PI * 2; pips[i].position.set(Math.cos(an) * rr, Math.sin(an) * rr, 0); pips[i].rotation.z = an + (inw ? Math.PI / 2 : -Math.PI / 2); }
          shell.scale.setScalar(inw ? 1.2 - 0.25 * a : 0.9 + 0.3 * a);
        }
        const rs = R * (2.5 - 1.25 * a) * (type === 'block' ? 1.3 : isMove(type) ? 1.85 : 1);
        reticle.scale.setScalar(rs); reticle.rotation.z = t * 0.5 + a * a * 4.0;
      }
    };
    return T;
  }

  root.PulseTargets = { metalMat, R, COLORS, HAND_COL, HAND_HEX, TYPES, PUNCHES, isMove, colorOf, cssOf, create, badgeTexture, refreshLabels, setSky };
})(typeof window !== 'undefined' ? window : globalThis);
