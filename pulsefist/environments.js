/* environments.js — all 11 FABLE PULSEFIST worlds, generated in code.
 * Plain script, no game logic, no model files.
 *
 *   window.GameEnvironments.build(index, scene, { bpm, quality })
 *     → { update(dt, t, pulse), dispose(), accent, clear, group, stage, sunDir, shadows, drawCalls }
 *
 * Every world carries a `Stage` platform (4.7 m across). The game measures it and
 * scales/translates the world so the player stands on it. Player faces −z.
 * Written against the Three.js r128 global.
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  const TAU = Math.PI * 2;

  /* ------------------------------------------------------------------ maths */
  function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
  const lerp = (a, b, t) => a + (b - a) * t;
  const clamp = (x, a, b) => x < a ? a : x > b ? b : x;
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  function h2(x, y) { const n = Math.sin(x * 127.1 + y * 311.7) * 43758.5453; return n - Math.floor(n); }
  function vnoise(x, y) { const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi, u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf); return lerp(lerp(h2(xi, yi), h2(xi + 1, yi), u), lerp(h2(xi, yi + 1), h2(xi + 1, yi + 1), u), v); }
  function fbm(x, y, o) { let a = 0.5, f = 1, s = 0, n = 0; for (let i = 0; i < (o || 4); i++) { s += a * vnoise(x * f, y * f); n += a; a *= 0.5; f *= 2.03; } return s / n; }
  const C = h => [(h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255];
  const mix3 = (a, b, t) => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  const shade = (c, k) => { c = Array.isArray(c) ? c : C(c); return [Math.min(1, c[0] * k), Math.min(1, c[1] * k), Math.min(1, c[2] * k)]; };
  const pick = (r, arr) => arr[(r() * arr.length) | 0];

  /* ------------------------------------------------- transforms + geometry */
  const _e = new THREE.Euler(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _v = new THREE.Vector3(), _nm = new THREE.Matrix3(), _up = new THREE.Vector3(0, 1, 0);
  function T(x, y, z, sx, sy, sz, ry, rx, rz) {
    _e.set(rx || 0, ry || 0, rz || 0, 'YXZ'); _q.setFromEuler(_e);
    return new THREE.Matrix4().compose(_p.set(x, y, z), _q, _s.set(sx, sy === undefined ? sx : sy, sz === undefined ? sx : sz));
  }
  function TD(px, py, pz, dx, dy, dz, rad, len) {   // +y of the geometry aligned with direction d
    _q.setFromUnitVectors(_up, _v.set(dx, dy, dz).normalize());
    return new THREE.Matrix4().compose(_p.set(px, py, pz), _q, _s.set(rad, len, rad));
  }
  function TB(px, py, pz, Wx, Tx, Nx, sx, sy, sz) {   // explicit basis: X = W (width), Y = T (length), Z = N (thickness)
    return new THREE.Matrix4().makeBasis(Wx.clone().multiplyScalar(sx), Tx.clone().multiplyScalar(sy), Nx.clone().multiplyScalar(sz)).setPosition(px, py, pz);
  }
  const GC = {};
  const geo = (k, mk) => GC[k] || (GC[k] = mk());
  const BOX = () => geo('box', () => new THREE.BoxGeometry(1, 1, 1));
  const BOXB = () => geo('boxb', () => new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0));        // base at y=0
  const CYL = (rt, n) => geo('cyl' + rt + '_' + n, () => new THREE.CylinderGeometry(rt, 1, 1, n, 1).translate(0, 0.5, 0));
  const CONE = n => geo('cone' + n, () => new THREE.ConeGeometry(1, 1, n, 1).translate(0, 0.5, 0));
  const ICO = d => geo('ico' + d, () => new THREE.IcosahedronGeometry(1, d));
  const DOD = () => geo('dod', () => new THREE.DodecahedronGeometry(1, 0));
  const OCT = () => geo('oct', () => new THREE.OctahedronGeometry(1, 0));
  const PRISM = () => geo('prism', () => new THREE.CylinderGeometry(1, 1, 1, 3, 1));

  /* Builder: merges coloured primitives into one faceted, vertex-coloured geometry. */
  class Builder {
    constructor() { this.p = []; this.n = []; this.c = []; }
    add(g0, m, col, smooth) {
      const g = g0.index ? g0.toNonIndexed() : g0, P = g.attributes.position, cnt = P.count | 0, N = g.attributes.normal;
      const fn = typeof col === 'function' ? col : null, cc = fn ? null : (Array.isArray(col) ? col : C(col));
      const p = this.p, c = this.c, n = this.n, s = p.length;
      for (let i = 0; i < cnt; i++) {
        _v.fromBufferAttribute(P, i).applyMatrix4(m); p.push(_v.x, _v.y, _v.z);
        const k = fn ? fn(_v.x, _v.y, _v.z) : cc; c.push(k[0], k[1], k[2]);
      }
      if (smooth && N) { _nm.getNormalMatrix(m); for (let i = 0; i < cnt; i++) { _v.fromBufferAttribute(N, i).applyMatrix3(_nm).normalize(); n.push(_v.x, _v.y, _v.z); } }      // smooth organic shading
      else for (let i = s; i + 8 < p.length; i += 9) this._fn(i);
      if (g !== g0) g.dispose();
      return this;
    }
    _fn(i) {
      const p = this.p, ax = p[i + 3] - p[i], ay = p[i + 4] - p[i + 1], az = p[i + 5] - p[i + 2], bx = p[i + 6] - p[i], by = p[i + 7] - p[i + 1], bz = p[i + 8] - p[i + 2];
      let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      this.n.push(nx, ny, nz, nx, ny, nz, nx, ny, nz);
    }
    tri(a, b, c, ca, cb, cc) { const i = this.p.length; this.p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]); this.c.push(ca[0], ca[1], ca[2], cb[0], cb[1], cb[2], cc[0], cc[1], cc[2]); this._fn(i); }
    quad(a, b, c, d, ca, cb, cc, cd) { this.tri(a, b, c, ca, cb, cc || ca); this.tri(a, c, d, ca, cc || ca, cd || ca); }
    get count() { return this.p.length / 3; }
    get fol() { return this._fol || (this._fol = new Builder()); }      // foliage goes to its own mesh and material
    geometry() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(this.p), 3));
      g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(this.n), 3));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(this.c), 3));
      return g;
    }
  }

  /* -------------------------------------------------------------- shaders */
  const NOISE_GLSL = 'float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }\nfloat noise(vec2 p){ vec2 i=floor(p), f=fract(p); vec2 u=f*f*(3.0-2.0*f); return mix(mix(hash(i),hash(i+vec2(1,0)),u.x), mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),u.x), u.y); }\nfloat fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<4;i++){ s+=a*noise(p); p*=2.03; a*=0.5; } return s/0.9375; }\n';
  const SKY_VS = 'varying vec3 vDir; void main(){ vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
  const SKY_FS = 'uniform vec3 uTop, uMid, uHor, uSun, uSunDir, uCloudCol, uCloudShade, uAurA, uAurB; uniform float uSunCos, uTime, uAurora, uClouds, uStars;\nvarying vec3 vDir;\n' + NOISE_GLSL +
    'void main(){\n  vec3 d = normalize(vDir); float y = d.y;\n  vec3 c = mix(uHor, uMid, smoothstep(0.0, 0.2, y)); c = mix(c, uTop, smoothstep(0.16, 0.8, y));\n' +
    '  float sd = dot(d, uSunDir);\n  c += uSun * 0.16 * pow(max(sd, 0.0), 28.0);\n  c = mix(c, uSun, smoothstep(uSunCos, uSunCos + 0.0007, sd));\n' +
    '  c = mix(c, uHor, exp(-max(y, 0.0) * 13.0) * 0.45); c += uSun * 0.09 * pow(max(sd, 0.0), 5.0);\n' +
    '  if (uClouds > 0.0 && y > 0.01){ vec2 uv = d.xz / (y + 0.14) * 1.25 + vec2(uTime*0.004, 0.0); float n = fbm(uv); float dens = smoothstep(0.47, 0.64, n + (fbm(uv*2.9 + 7.0) - 0.5) * 0.24);\n' +
    '    float lit = clamp((n - fbm(uv + normalize(uSunDir.xz + 0.0001) * 0.12)) * 5.0 + 0.6, 0.0, 1.0); vec3 cc = mix(uCloudShade, uCloudCol, lit); cc = mix(cc, uSun, pow(max(sd, 0.0), 5.0) * 0.4);\n' +
    '    c = mix(c, cc, dens * smoothstep(0.01, 0.13, y) * uClouds); }\n' +
    '  if (uAurora > 0.0 && y > 0.04){ float a = atan(d.x, -d.z); float w = fbm(vec2(a*2.2, uTime*0.045)); float band = sin(a*3.4 + w*5.0 + uTime*0.08)*0.5+0.5; float cur = smoothstep(0.38, 0.92, band); float hg = smoothstep(0.05, 0.26, y) * (1.0 - smoothstep(0.4, 0.86, y)); float rays = 0.55 + 0.45*noise(vec2(a*46.0 + w*6.0, uTime*0.12 + y*1.5)); c = mix(c, mix(uAurA, uAurB, smoothstep(0.14, 0.62, y)), clamp(cur * hg * rays * uAurora * 0.62, 0.0, 0.8)); }\n' +
    '  if (uStars > 0.0 && y > 0.08){ vec2 g = floor(d.xz / (y + 0.35) * 240.0); c += vec3(step(0.9935, hash(g))) * uStars * smoothstep(0.08, 0.5, y); }\n' +
    '  gl_FragColor = vec4(c, 1.0);\n}';
  const WORLD_VS = 'varying vec3 vW; varying vec3 vN;\n#ifdef USE_COLOR\nvarying vec3 vC;\n#endif\n#include <fog_pars_vertex>\nvoid main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vN = normalize(mat3(modelMatrix) * normal);\n#ifdef USE_COLOR\n vC = color;\n#endif\n vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  const WATER_FS = 'uniform vec3 uDeep, uTop, uMid, uHor, uSun, uSunDir; uniform float uTime, uRip; varying vec3 vW; varying vec3 vN;\n#include <fog_pars_fragment>\nvoid main(){ vec2 p = vW.xz; float t = uTime; vec2 g = vec2(0.0);\n g += vec2(0.8, 0.6) * cos(dot(p, vec2(0.8, 0.6))*1.7 + t*1.1) * 0.05; g += vec2(-0.5, 0.86) * cos(dot(p, vec2(-0.5, 0.86))*3.1 + t*1.6) * 0.034; g += vec2(0.2, -0.98) * cos(dot(p, vec2(0.2, -0.98))*6.3 + t*2.3) * 0.02;\n float dist = length(vW.xz - cameraPosition.xz); g *= uRip / (1.0 + dist*0.05);\n vec3 n = normalize(vec3(-g.x, 1.0, -g.y)), v = normalize(cameraPosition - vW), r = reflect(-v, n); float fr = 0.04 + 0.96*pow(1.0 - max(dot(n, v), 0.0), 4.0);\n vec3 sky = mix(uHor, uMid, smoothstep(0.0, 0.25, r.y)); sky = mix(sky, uTop, smoothstep(0.2, 0.9, r.y));\n float sp = pow(max(dot(r, uSunDir), 0.0), 260.0);\n vec3 c = mix(uDeep, sky, clamp(fr*1.2 + 0.22, 0.0, 1.0)) + uSun * sp * 1.1;\n gl_FragColor = vec4(c, 1.0);\n#include <fog_fragment>\n}';
  const VORO_GLSL = 'vec2 hash2(vec2 p){ p = vec2(dot(p,vec2(127.1,311.7)), dot(p,vec2(269.5,183.3))); return fract(sin(p)*43758.5453); }\nfloat voro(vec2 x){ vec2 n=floor(x), f=fract(x), mg, mr; float md=8.0;\n for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){ vec2 g=vec2(float(i),float(j)); vec2 o=hash2(n+g); vec2 r=g+o-f; float d=dot(r,r); if(d<md){ md=d; mr=r; mg=g; } }\n md=8.0;\n for(int j=-2;j<=2;j++) for(int i=-2;i<=2;i++){ vec2 g=mg+vec2(float(i),float(j)); vec2 o=hash2(n+g); vec2 r=g+o-f; if(dot(mr-r,mr-r)>0.00001) md=min(md, dot(0.5*(mr+r), normalize(r-mr))); }\n return md; }\n';
  // Voronoi ground: salt polygons or lava seams; optionally blended with a planar mirror.
  const VGROUND_VS = 'uniform mat4 uTexMat; varying vec3 vW; varying vec4 vRef;\n#include <fog_pars_vertex>\nvoid main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vW = wp.xyz; vRef = uTexMat * vec4(position, 1.0); vec4 mvPosition = viewMatrix * wp; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  const VGROUND_FS = 'uniform vec3 uCell, uCell2, uSeam, uFar; uniform float uScale, uEdge, uGlow, uPulse, uMirror, uTime; uniform sampler2D tRefl; varying vec3 vW; varying vec4 vRef;\n' + NOISE_GLSL + VORO_GLSL + '#include <fog_pars_fragment>\nvoid main(){ vec2 p = vW.xz / uScale; float e = voro(p); float dist = length(vW.xz - cameraPosition.xz); float lod = 1.0 - smoothstep(45.0, 150.0, dist);\n float edge = (1.0 - smoothstep(uEdge, uEdge*2.4, e)) * lod; float tone = noise(vW.xz*0.07);\n vec3 base = mix(uCell, uCell2, tone); vec3 c = mix(base, uSeam, edge);\n c += uSeam * exp(-e*11.0) * uGlow * (0.55 + 0.6*uPulse) * lod; c = mix(c, uFar, (1.0-lod) * 0.55);\n if (uMirror > 0.0){ vec3 r = texture2DProj(tRefl, vRef).rgb; float fr = 0.5 + 0.42*smoothstep(4.0, 60.0, dist); c = mix(c, r, fr * uMirror * (1.0 - edge*0.7)); }\n gl_FragColor = vec4(c, 1.0);\n#include <fog_fragment>\n}';
  const GRASS_VS = 'uniform float uTime; uniform vec3 uBase, uTip; varying vec3 vCol;\n#include <fog_pars_vertex>\nvoid main(){ vec4 ip = instanceMatrix * vec4(position, 1.0); vec3 o = (instanceMatrix * vec4(0.0,0.0,0.0,1.0)).xyz; float h = position.y; float ph = o.x*0.35 + o.z*0.27;\n ip.x += sin(uTime*1.4 + ph) * 0.14 * h*h; ip.z += cos(uTime*1.1 + ph*1.3) * 0.09 * h*h;\n float rnd = fract(sin(dot(o.xz, vec2(12.9898,78.233)))*43758.5453); float pat = sin(o.x*0.19 + sin(o.z*0.13)*2.0) * sin(o.z*0.16 + 1.3) * 0.5 + 0.5; vCol = mix(uBase * 0.82, uTip, h*h*0.4 + h*0.6) * (0.78 + 0.26*rnd + 0.2*pat);\n vec4 mvPosition = modelViewMatrix * ip; gl_Position = projectionMatrix * mvPosition;\n#include <fog_vertex>\n}';
  const GRASS_FS = 'varying vec3 vCol;\n#include <fog_pars_fragment>\nvoid main(){ gl_FragColor = vec4(vCol, 1.0);\n#include <fog_fragment>\n}';
  const CITY_FS = 'uniform vec3 uWinA, uWinB; uniform float uPulse; varying vec3 vW; varying vec3 vN; varying vec3 vC;\n' + NOISE_GLSL + '#include <fog_pars_fragment>\nvoid main(){ vec3 n = normalize(vN); float hgt = clamp(vW.y / 70.0, 0.0, 1.0); vec3 c = vC * (0.7 + 0.42*hgt);\n if (abs(n.y) < 0.5){ vec2 uv = abs(n.x) > 0.5 ? vW.zy : vW.xy; vec2 g = uv / vec2(2.3, 3.3); vec2 id = floor(g), f = fract(g);\n  float h = hash(id + floor(vW.xz*0.02)); float lit = step(0.36, h); float win = step(0.16,f.x)*step(f.x,0.84)*step(0.24,f.y)*step(f.y,0.8);\n  vec3 wc = mix(uWinA, uWinB, step(0.72, hash(id*1.73 + 4.0))); wc = mix(wc, vec3(1.0, 0.45, 0.75), step(0.93, h));\n  vec2 wf = vec2((f.x - 0.16) / 0.68, (f.y - 0.24) / 0.56); float mull = step(abs(wf.x - 0.5), 0.035) + step(abs(wf.y - 0.62), 0.03); float blind = step(wf.y, 0.62) * (0.5 + 0.5*hash(id*5.7)) * step(0.5, hash(id*2.3)); float near = 1.0 - smoothstep(25.0, 90.0, length(vW - cameraPosition));\n  vec3 glass = wc * (0.72 + 0.34*wf.y) * (0.85 + 0.3*hash(id*3.1)) * (1.0 - 0.3*blind*near); glass = mix(glass, c*0.45, clamp(mull, 0.0, 1.0) * near);\n  vec3 dark = mix(c*0.5, c*0.5 + vec3(0.10, 0.12, 0.2) * wf.y, near);\n  c = mix(c, mix(dark, glass, lit), win); float fx = min(f.x, 1.0 - f.x), fy = min(f.y - 0.0, 1.0 - f.y); c *= mix(1.0, 0.8, step(0.9, f.y)); c *= 1.0 - 0.14 * near * (1.0 - win) * step(abs(f.x - 0.5), 0.38) * step(abs(f.y - 0.52), 0.32); c *= 0.84 + 0.16*n.x + 0.06*n.z; }\n else c *= 1.1;\n gl_FragColor = vec4(c, 1.0);\n#include <fog_fragment>\n}';

  const PF_NOISE = 'float pfH(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }\nfloat pfN2(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f*f*(3.0-2.0*f); return mix(mix(pfH(i), pfH(i+vec2(1.0,0.0)), u.x), mix(pfH(i+vec2(0.0,1.0)), pfH(i+vec2(1.0,1.0)), u.x), u.y); }\nfloat pfV(vec2 x){ vec2 n = floor(x), f = fract(x); float md = 8.0; for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++){ vec2 g = vec2(float(i), float(j)); vec2 o = vec2(pfH(n + g), pfH(n + g + 37.7)); vec2 r = g + o - f; md = min(md, dot(r, r)); } return sqrt(md); }\nfloat pfN3(vec3 p){ float z = floor(p.y*1.7); return mix(pfN2(p.xz + z*17.3), pfN2(p.xz + (z+1.0)*17.3), smoothstep(0.0, 1.0, fract(p.y*1.7))); }\n';
  // Standard material + world-space painterly detail + a sky-coloured rim light. o: { scale, amp, rim, rimI, ground, chunk, pars, attrs }
  let detailId = 0;
  function detailMat(mat, o) {
    const key = 'pf-detail-' + (o.chunk ? 'c' + (detailId++) : o.ground ? 'ground' : 'prop');
    mat.customProgramCacheKey = () => key;          // three caches programs by onBeforeCompile source: each variant needs its own key
    mat.onBeforeCompile = sh => {
      sh.uniforms.uRim = { value: new THREE.Color(o.rim === undefined ? 0xffffff : o.rim) }; sh.uniforms.uRimI = { value: o.rimI || 0 }; sh.uniforms.uDetail = { value: new THREE.Vector3(o.scale || 1.6, o.amp === undefined ? 0.16 : o.amp, 0) }; sh.uniforms.uPath = { value: new THREE.Vector3().fromArray(o.path || [0, 0, 0]) }; sh.uniforms.uPathCol = { value: new THREE.Color(o.pathCol === undefined ? 0xffffff : o.pathCol) };
      if (o.uniforms) for (const k in o.uniforms) sh.uniforms[k] = o.uniforms[k];
      sh.vertexShader = 'varying vec3 vWp;\n' + (o.vpars || '') + sh.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\n vWp = (modelMatrix * vec4(transformed, 1.0)).xyz;\n' + (o.vmain || ''));
      const body = o.chunk || (o.ground
        ? ['{ vec2 g = vWp.xz; float a = pfN2(g*0.21), b = pfN2(g*1.3), d2 = pfN2(g*23.0)*0.6 + pfN2(g*51.0)*0.4; float nearK = 1.0 - smoothstep(14.0, 60.0, length(vWp.xz - cameraPosition.xz));',
           '  diffuseColor.rgb *= 0.9 + 0.14*a + 0.06*(b - 0.5) + nearK*0.12*(d2 - 0.5);',
           '  float fl = pfV(g*3.1); diffuseColor.rgb *= 1.0 + nearK * (0.14*(1.0 - smoothstep(0.05, 0.11, fl)) - 0.05*smoothstep(0.34, 0.5, fl));',            // crisp pebble flecks
           '  if (uPath.x > 0.0) { float ax = abs(vWp.x + sin(vWp.z*uPath.y)*uPath.z) + (pfN2(g*2.3) - 0.5)*0.26*nearK, pw = uPath.x; float pm = 1.0 - smoothstep(pw - 0.035, pw + 0.035, ax);',
           '    float rut = smoothstep(0.16, 0.0, abs(ax - pw*0.42)) * 0.035; float peb = (1.0 - smoothstep(0.045, 0.07, pfV(g*6.1))) * step(0.55, pfN2(g*0.9 + 3.0));',
           '    vec3 pc = uPathCol * (0.92 + 0.12*pfN2(g*vec2(1.3, 0.35)) + 0.05*(pfN2(g*4.0) - 0.5) + 0.07*(d2 - 0.5) - rut); pc = mix(pc, uPathCol*1.14, peb*0.6*nearK); pc *= 1.0 - 0.2*smoothstep(pw - 0.5, pw, ax);',
           '    diffuseColor.rgb = mix(diffuseColor.rgb * (1.0 - 0.22*(1.0 - smoothstep(pw, pw + 0.55, ax))), pc, pm); } }'].join('\n')
        : '{ float dn = pfN3(vWp * uDetail.x) * 0.45 + pfN3(vWp * uDetail.x * 4.3) * 0.55; diffuseColor.rgb *= (1.0 - uDetail.y*0.5 + uDetail.y * dn) * mix(0.74, 1.0, smoothstep(-0.15, 1.1, vWp.y)); }');
      sh.fragmentShader = 'varying vec3 vWp; uniform vec3 uRim, uPath, uPathCol; uniform float uRimI; uniform vec3 uDetail; float pfWater = 0.0;\n' + PF_NOISE + (o.pars || '') + sh.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + body)
        .replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n roughnessFactor = mix(roughnessFactor, 0.22, pfWater);')
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += uRim * uRimI * pow(1.0 - saturate(dot(normalize(vViewPosition), normal)), 2.6) * (0.3 + 0.7*saturate(normal.y*0.5 + 0.5));');
    };
    return mat;
  }
  function fogUniforms(extra) { return THREE.UniformsUtils.merge([THREE.UniformsLib.fog, extra]); }
  let DOT = null;
  // Sakura petals: each point is drawn as a notched teardrop that spins and tumbles (its width flips through edge-on)
  function petalMat(size) {
    const u = { uSize: { value: size }, uPx: { value: 400 }, uTime: { value: 0 } };
    const m = new THREE.ShaderMaterial({ uniforms: u, vertexColors: true, transparent: true, depthWrite: false,
      vertexShader: 'attribute float ph; uniform float uSize, uPx, uTime; varying vec3 vC; varying float vA, vF; void main(){ vC = color; vec4 mv = modelViewMatrix * vec4(position, 1.0); gl_Position = projectionMatrix * mv; gl_PointSize = uSize * 1.9 * uPx / max(0.1, -mv.z); vA = ph * 3.0 + uTime * (0.6 + 0.8 * fract(ph * 7.31)) * (fract(ph * 3.7) > 0.5 ? 1.0 : -1.0); vF = cos(uTime * (1.4 + 1.6 * fract(ph * 5.13)) + ph * 11.0); }',
      fragmentShader: [
        'varying vec3 vC; varying float vA, vF;',
        'void main(){',
        '  vec2 p = gl_PointCoord - 0.5; p.y = -p.y; float c = cos(vA), s = sin(vA); p = mat2(c, -s, s, c) * p;',
        '  float flip = max(0.22, abs(vF)); p.x /= flip;',                                   // tumbling: the petal narrows as it turns edge-on
        '  float tw = 0.13 + 0.17 * smoothstep(-0.46, 0.18, p.y);',                         // narrow at the base, broad at the tip
        '  float e = (p.x * p.x) / (tw * tw) + (p.y * p.y) / (0.46 * 0.46);',
        '  if (e > 1.0) discard;',
        '  if (p.y > 0.30 + 1.3 * abs(p.x)) discard;',                                     // the notch at the tip
        '  float shade = mix(0.8, 1.1, smoothstep(-0.4, 0.3, p.y)) * (vF < 0.0 ? 0.86 : 1.0) * (1.0 - 0.18 * smoothstep(0.55, 1.0, e));',
        '  vec3 col = mix(vC * vec3(1.0, 0.82, 0.88), vC, smoothstep(-0.42, -0.1, p.y)) * shade;',      // deeper pink at the base
        '  gl_FragColor = vec4(min(col, vec3(1.0)), 1.0 - smoothstep(0.86, 1.0, e));',
        '}'].join('\n') });
    m.userData.pre = (r, sc, cam) => { const v = r.getDrawingBufferSize ? r.getDrawingBufferSize(_v2) : null; u.uPx.value = (v ? v.y : 720) * 0.5 * cam.projectionMatrix.elements[5]; u.uTime.value = performance.now() / 1000; };
    return m;
  }
  const _v2 = new THREE.Vector2();
  function dotTex() {
    if (DOT) return DOT;
    const cv = document.createElement('canvas'); cv.width = cv.height = 32; const c = cv.getContext('2d');
    c.clearRect(0, 0, 32, 32); c.fillStyle = '#fff'; c.beginPath(); c.arc(16, 16, 14, 0, 7); c.fill();
    DOT = new THREE.CanvasTexture(cv); DOT.userData = { keep: true }; return DOT;
  }
  let SOFT = null;
  function softTex() {
    if (SOFT) return SOFT;
    const cv = document.createElement('canvas'); cv.width = cv.height = 64; const c = cv.getContext('2d'), g = c.createRadialGradient(32, 32, 0, 32, 32, 32);
    g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.45, 'rgba(255,255,255,0.7)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.fillRect(0, 0, 64, 64);
    SOFT = new THREE.CanvasTexture(cv); SOFT.userData = { keep: true }; return SOFT;
  }

  /* ------------------------------------------------------- world scaffold */
  function makeWorld(scene, opt, cfg) {
    const saver = opt && opt.quality === 'saver';
    const g = new THREE.Group(); g.name = 'World'; scene.add(g);
    const w = { group: g, ups: [], q: saver ? 0.3 : 1, saver, rnd: mulberry32(cfg.seed || 1), cfg, stage: null, mirror: null };
    const hor = new THREE.Color(cfg.sky[2]);
    scene.fog = new THREE.Fog(cfg.fog === undefined ? cfg.sky[2] : cfg.fog, cfg.fogNear || 40, cfg.fogFar || 2400);
    scene.background = hor;

    // sky dome (7 km: inside the game's 12 km far plane)
    const sunDir = new THREE.Vector3().fromArray(cfg.sunDir || [0.3, 0.35, -1]).normalize();
    const skyU = {
      uTop: { value: new THREE.Color(cfg.sky[0]) }, uMid: { value: new THREE.Color(cfg.sky[1]) }, uHor: { value: hor.clone() },
      uSun: { value: new THREE.Color(cfg.sun === undefined ? 0xffffff : cfg.sun) }, uSunDir: { value: sunDir }, uSunCos: { value: Math.cos((cfg.sunSize === undefined ? 2.2 : cfg.sunSize) * Math.PI / 180) },
      uCloudCol: { value: new THREE.Color(cfg.cloudCol || 0xffffff) }, uCloudShade: { value: new THREE.Color(cfg.cloudShade === undefined ? 0xffffff : cfg.cloudShade).lerp(new THREE.Color(cfg.cloudShade === undefined ? cfg.sky[0] : cfg.cloudShade), cfg.cloudShade === undefined ? 0.42 : 1) }, uClouds: { value: cfg.clouds || 0 },
      uAurA: { value: new THREE.Color(cfg.aurA || 0x58ffb0) }, uAurB: { value: new THREE.Color(cfg.aurB || 0xb070ff) }, uAurora: { value: cfg.aurora || 0 },
      uStars: { value: cfg.stars || 0 }, uTime: { value: 0 }
    };
    const sky = new THREE.Mesh(new THREE.SphereGeometry(7000, 32, 18), new THREE.ShaderMaterial({ uniforms: skyU, vertexShader: SKY_VS, fragmentShader: SKY_FS, side: THREE.BackSide, depthWrite: false, fog: false }));
    sky.name = 'SkyDome'; sky.renderOrder = -10; sky.frustumCulled = false; g.add(sky);
    w.ups.push((dt, t) => { skyU.uTime.value = t; });

    // matte response: high ambient floor + a soft key from the player's side
    const L = cfg.light || {};
    // a clear sun/shade split: sky-tinted ambient from above, warm bounce from below, and a key light that models form
    const hemi = new THREE.HemisphereLight(L.sky === undefined ? 0xeaf2ff : L.sky, L.ground === undefined ? 0xb8b0a0 : L.ground, (L.hemi === undefined ? 0.78 : L.hemi) * 0.8);
    const key = new THREE.DirectionalLight(L.key === undefined ? 0xfff4e0 : L.key, (L.dir === undefined ? 0.42 : L.dir) * 1.55);
    key.position.set(9, 26, 14); key.target.position.set(0, 0, -26); g.add(hemi, key, key.target);
    w.shadows = !saver && cfg.shadows !== false;
    if (w.shadows) {
      key.castShadow = true; const sc = key.shadow.camera;
      sc.left = -24; sc.right = 24; sc.top = 20; sc.bottom = -20; sc.near = 2; sc.far = 130; sc.updateProjectionMatrix(); key.shadow.mapSize.set(2048, 2048); key.shadow.bias = -0.0006; key.shadow.radius = 3;      // sized to the corridor (z > −70)
    }
    w.key = key;
    w.matLit = detailMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 }), { scale: 5.5, amp: 0.13, rim: cfg.rim === undefined ? cfg.sky[2] : cfg.rim, rimI: cfg.rimI === undefined ? 0.2 : cfg.rimI });
    w.matGround = detailMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 0 }), { ground: true, chunk: cfg.groundChunk, path: cfg.path, pathCol: cfg.pathCol });
    w.matFar = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide, fog: false });        // far silhouettes carry their own aerial perspective
    w.matFoliage = detailMat(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0 }), { rim: cfg.rim === undefined ? cfg.sky[2] : cfg.rim, rimI: 0.36,
      chunk: '{ vec2 lp = vec2(vWp.x + vWp.z * 0.62, vWp.y * 1.15 + vWp.z * 0.21) * 2.6; float cell = pfV(lp * 0.62); float leaf = smoothstep(0.1, 0.55, cell); diffuseColor.rgb *= mix(0.93, 1.06, leaf) * (0.98 + 0.04 * pfN3(vWp * 9.0)); }' });      // crisp leaf-clump scallops
    w.matFlat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });

    w.add = (o) => { g.add(o); return o; };
    w.commit = (b, o) => {      // Builder → mesh. o: { basic, cast, receive, mat, name }
      o = o || {};
      if (b._fol && b._fol.count) { const fm = new THREE.Mesh(b._fol.geometry(), w.matFoliage); fm.castShadow = !!o.cast && w.shadows; fm.receiveShadow = w.shadows; fm.userData.prop = o.prop !== false; fm.name = 'Foliage'; w.add(fm); }
      if (!b.count) return null;
      const m = new THREE.Mesh(b.geometry(), o.mat || (o.basic ? w.matFlat : w.matLit));
      m.castShadow = !!o.cast && w.shadows; m.receiveShadow = !!o.receive && w.shadows; m.userData.prop = o.prop !== false; if (o.name) m.name = o.name;
      return w.add(m);
    };
    w.terrain = (sz, segs, cx, cz, hFn, cFn, o) => {
      const gm = new THREE.PlaneGeometry(sz, sz, segs, segs); gm.rotateX(-Math.PI / 2); gm.translate(cx, 0, cz);
      const P = gm.attributes.position, n = P.count | 0, col = new Float32Array(n * 3);
      for (let i = 0; i < n; i++) { const x = P.getX(i), z = P.getZ(i), h = hFn(x, z); P.setY(i, h); const c = cFn(x, z, h); col[i * 3] = c[0]; col[i * 3 + 1] = c[1]; col[i * 3 + 2] = c[2]; }
      gm.setAttribute('color', new THREE.BufferAttribute(col, 3)); gm.computeVertexNormals();
      const m = new THREE.Mesh(gm, (o && o.mat) || w.matGround); m.receiveShadow = w.shadows && !(o && o.noShadow); m.name = 'Ground'; return w.add(m);
    };
    // near detail patch + far apron sharing one height/colour function
    w.ground = (hFn, cFn) => {
      w.terrain(150, saver ? 90 : 150, 0, -50, (x, z) => hFn(x, z) - sstep(66, 75, Math.max(Math.abs(x), Math.abs(z + 50))) * 2.5, cFn);
      w.terrain(3200, 110, 0, -700, (x, z) => hFn(x, z) - (Math.max(Math.abs(x), Math.abs(z + 50)) < 104 ? 14 : 0), cFn, { noShadow: true });   // sunk well below the near patch so coarse cells never poke through it
    };
    // far silhouette ring
    w.ring = (R, o) => {
      const segs = o.segs || 420, b = new Builder(), top = C(o.top), bot = C(o.bot), snow = o.snow ? C(o.snow) : null, y0 = o.y0 === undefined ? -8 : o.y0, K = (o.jag || 0.11) * segs / TAU, segW = TAU * R / segs, pts = [];
      for (let i = 0; i < segs; i++) {
        const a = i / segs * TAU + Math.PI, k = o.blocky ? Math.floor(i / 2) : i;          // the seam sits behind the player
        let f = fbm(Math.cos(a) * K + o.seed + 40, Math.sin(a) * K + o.seed * 1.7 + 40, 4); f = o.blocky ? h2(k, o.seed) : Math.pow(1 - Math.abs(2 * f - 1), 1.6) * 0.75 + f * 0.25;      // sampled on a circle: no seam
        pts.push({ lit: 1, x: Math.sin(a) * R, z: -Math.cos(a) * R, h: o.h * (0.28 + 0.72 * f) * (o.mask ? o.mask(a) : 1), line: o.h * (0.5 + 0.16 * vnoise(Math.cos(a) * K * 2.3 + 7, Math.sin(a) * K * 2.3 + o.seed)) });
      }
      const at = i => pts[((i % segs) + segs) % segs];
      if (!o.blocky) for (let i = 0; i < segs; i++) pts[i].lit = clamp(1 + (at(i + 4).h - at(i - 4).h) / (8 * segW) * 0.3, 0.92, 1.06);       // broad faces: rising ground catches the light, falling ground sits in shade
      for (let i = 0; i < segs; i++) {
        const prev = at(i), cur = at(i + 1), tl = shade(top, prev.lit), tl2 = shade(top, cur.lit), bl = shade(bot, 0.5 + 0.5 * prev.lit), bl2 = shade(bot, 0.5 + 0.5 * cur.lit);
        if (snow) { const sl = shade(snow, 0.44 + 0.56 * prev.lit), sl2 = shade(snow, 0.44 + 0.56 * cur.lit), l1 = Math.min(prev.h, prev.line), l2 = Math.min(cur.h, cur.line);
          b.quad([prev.x, y0, prev.z], [cur.x, y0, cur.z], [cur.x, y0 + l2, cur.z], [prev.x, y0 + l1, prev.z], bl, bl2, tl2, tl);
          if (prev.h > l1 || cur.h > l2) b.quad([prev.x, y0 + l1, prev.z], [cur.x, y0 + l2, cur.z], [cur.x, y0 + cur.h, cur.z], [prev.x, y0 + prev.h, prev.z], sl, sl2, sl2, sl); }
        else b.quad([prev.x, y0, prev.z], [cur.x, y0, cur.z], [cur.x, y0 + (o.blocky ? prev.h : cur.h), cur.z], [prev.x, y0 + prev.h, prev.z], bl, bl2, o.blocky ? tl : tl2, tl);
      }
      const m = w.commit(b, { basic: true, prop: false, mat: o.nofog ? w.matFar : undefined }); if (m) m.name = 'FarRing'; return m;
    };
    w.water = (x0, x1, z0, z1, y, deep, skyc, rip) => {
      const gm = new THREE.PlaneGeometry(x1 - x0, z1 - z0, 1, 1); gm.rotateX(-Math.PI / 2); gm.translate((x0 + x1) / 2, y, (z0 + z1) / 2);
      const u = fogUniforms({ uDeep: { value: new THREE.Color(deep) }, uTop: { value: new THREE.Color(cfg.sky[0]) }, uMid: { value: new THREE.Color(cfg.sky[1]) }, uHor: { value: new THREE.Color(cfg.sky[2]) }, uSun: { value: new THREE.Color(cfg.sun === undefined ? 0xffffff : cfg.sun) }, uSunDir: { value: sunDir }, uTime: { value: 0 }, uRip: { value: rip === undefined ? 1 : rip } });
      const m = new THREE.Mesh(gm, new THREE.ShaderMaterial({ uniforms: u, vertexShader: WORLD_VS, fragmentShader: WATER_FS, fog: true }));
      m.name = 'Water'; w.ups.push((dt, t) => { u.uTime.value = t; }); return w.add(m);
    };
    w.points = (o) => {       // CPU-updated drifting particles (petals, snow, dust, embers, birds…)
      const n = Math.max(6, (o.n * (o.keep ? 1 : w.q)) | 0), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), ph = new Float32Array(n), B = o.box, r = w.rnd;
      for (let i = 0; i < n; i++) { pos[i * 3] = lerp(B[0], B[1], r()); pos[i * 3 + 1] = lerp(B[2], B[3], r()); pos[i * 3 + 2] = lerp(B[4], B[5], r()); const c = C(pick(r, o.cols)); col.set(c, i * 3); ph[i] = r() * TAU; }
      const gm = new THREE.BufferGeometry(); gm.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gm.setAttribute('color', new THREE.BufferAttribute(col, 3));
      if (o.petal) gm.setAttribute('ph', new THREE.BufferAttribute(ph, 1));
      const m = new THREE.Points(gm, o.petal ? petalMat(o.size) : o.soft ? new THREE.PointsMaterial({ size: o.size, vertexColors: true, map: softTex(), transparent: true, opacity: o.soft, depthWrite: false, sizeAttenuation: true, fog: o.fog !== false })
        : new THREE.PointsMaterial({ size: o.size, vertexColors: true, map: dotTex(), alphaTest: 0.5, sizeAttenuation: true, fog: o.fog !== false }));
      m.frustumCulled = false; m.name = o.name || 'Particles'; if (o.petal) m.onBeforeRender = m.material.userData.pre;      // object hook: petal size follows the camera
      const v = o.vel || [0, 0, 0], sw = o.sway || 0;
      if (v[0] || v[1] || v[2] || sw) w.ups.push((dt, t) => {
        for (let i = 0; i < n; i++) {
          const j = i * 3; pos[j] += (v[0] + Math.sin(t * 1.3 + ph[i]) * sw) * dt; pos[j + 1] += (v[1] + Math.cos(t * 1.7 + ph[i] * 2) * sw * 0.5) * dt; pos[j + 2] += (v[2] + Math.cos(t * 1.1 + ph[i]) * sw) * dt;
          if (pos[j] > B[1]) pos[j] = B[0]; else if (pos[j] < B[0]) pos[j] = B[1];
          if (pos[j + 1] > B[3]) pos[j + 1] = B[2]; else if (pos[j + 1] < B[2]) pos[j + 1] = B[3];
          if (pos[j + 2] > B[5]) pos[j + 2] = B[4]; else if (pos[j + 2] < B[4]) pos[j + 2] = B[5];
        }
        gm.attributes.position.needsUpdate = true;
      });
      return w.add(m);
    };
    w.grass = (count, hFn, okFn, base, tip, o) => {    // instanced blades; density thins in SAVER and on phones
      o = o || {}; const n = Math.max(200, (count * w.q) | 0), r = w.rnd;
      const bg = new THREE.BufferGeometry();
      bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array([-0.5, 0, 0, 0.5, 0, 0, 0.32, 0.5, 0, -0.5, 0, 0, 0.32, 0.5, 0, -0.32, 0.5, 0, -0.32, 0.5, 0, 0.32, 0.5, 0, 0, 1, 0]), 3));
      const u = fogUniforms({ uTime: { value: 0 }, uBase: { value: new THREE.Color(base) }, uTip: { value: new THREE.Color(tip) } });
      const m = new THREE.InstancedMesh(bg, new THREE.ShaderMaterial({ uniforms: u, vertexShader: GRASS_VS, fragmentShader: GRASS_FS, fog: true, side: THREE.DoubleSide }), n);
      const M = new THREE.Matrix4(); let k = 0, tries = 0; const far = o.far || 95;
      while (k < n && tries++ < n * 6) {
        const rad = 2.6 + far * Math.pow(r(), 1.7), a = (r() - 0.5) * 2.9, x = Math.sin(a) * rad, z = -Math.cos(a) * rad + 2;
        if (okFn && !okFn(x, z)) continue;
        const s = (o.h || 0.55) * (0.6 + r() * 0.8) * (1 + rad * 0.012);
        _e.set(0, r() * TAU, (r() - 0.5) * 0.5, 'YXZ'); _q.setFromEuler(_e);
        M.compose(_p.set(x, hFn(x, z) - 0.02, z), _q, _s.set((o.w || 0.09) * (1 + rad * 0.02), s, 1)); m.setMatrixAt(k++, M);
      }
      m.count = k; m.instanceMatrix.needsUpdate = true; m.frustumCulled = false; m.name = 'Grass';
      w.ups.push((dt, t) => { u.uTime.value = t; }); return w.add(m);
    };
    w.platform = (col, rim) => {
      w.stageCols = [col, rim];
      const st = new THREE.Mesh(new THREE.CylinderGeometry(2.35, 2.35, 0.3, 56).translate(0, -0.15, 0), new THREE.MeshLambertMaterial({ color: col }));
      st.name = 'Stage'; st.receiveShadow = w.shadows; w.add(st); w.stage = st;
      const ringM = new THREE.MeshBasicMaterial({ color: cfg.accent });
      const r1 = new THREE.Mesh(new THREE.TorusGeometry(2.3, 0.035, 8, 72), ringM); r1.rotation.x = Math.PI / 2; r1.position.y = 0.012; w.add(r1);
      const sk = new THREE.Mesh(new THREE.CylinderGeometry(2.42, 2.62, 0.26, 56).translate(0, -0.2, 0), new THREE.MeshLambertMaterial({ color: rim })); w.add(sk);
      w.ups.push((dt, t, pulse) => { r1.scale.setScalar(1 + 0.012 * pulse); });
    };
    w.done = () => {
      let calls = 0; g.traverse(o => { if (o.isMesh || o.isPoints) calls++; });
      return {
        group: g, stage: w.stage, stageCols: w.stageCols || [0xcfc6b8, 0x9a9288], accent: cfg.accent, clear: cfg.sky[2], sunDir: sunDir.clone(), shadows: w.shadows, drawCalls: calls, mirror: w.mirror,
        update(dt, t, pulse) { for (let i = 0; i < w.ups.length; i++) w.ups[i](dt, t, pulse || 0); },
        dispose() {
          g.traverse(o => {
            if (o.geometry) o.geometry.dispose();
            const ms = o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : [];
            ms.forEach(m => { if (m.map && !(m.map.userData && m.map.userData.keep)) m.map.dispose(); m.dispose(); });
          });
          if (w.mirror && w.mirror.rt) w.mirror.rt.dispose();
          scene.remove(g); scene.fog = null;
        }
      };
    };
    return w;
  }

  /* ----------------------------------------------------------------- props */
  function puff(b, x, y, z, sx, sy, sz, col, r, d) {       // a smooth canopy puff with baked top light and under-shade
    const c = Array.isArray(col) ? col : C(col), lo = y - sy * 0.9, hi = y + sy * 0.9;
    b.fol.add(ICO(d || 1), T(x, y, z, sx, sy, sz, r() * TAU, r() * 0.5, 0), (px, py) => shade(c, 0.64 + 0.52 * sstep(lo, hi, py)), true);
  }
  function trunk(b, x, y, z, rad, h, lean, la, col) {      // tapered, slightly bent trunk; returns the top
    const c = C(col), dx = Math.cos(la) * lean, dz = Math.sin(la) * lean, h1 = h * 0.55, cf = (px, py) => shade(c, 0.72 + 0.4 * sstep(y, y + h, py));
    b.add(CYL(0.78, 8), TD(x, y, z, dx * 0.4, 1, dz * 0.4, rad, h1 * Math.hypot(dx * 0.4, 1, dz * 0.4)), cf, true);
    const mx = x + dx * 0.4 * h1, mz = z + dz * 0.4 * h1;
    b.add(CYL(0.7, 8), TD(mx, y + h1 - 0.05, mz, dx, 1, dz, rad * 0.78, (h - h1) * Math.hypot(dx, 1, dz)), cf, true);
    return [mx + dx * (h - h1), y + h, mz + dz * (h - h1)];
  }
  function cherry(b, x, y, z, s, r, pinks, hero) {
    const top = trunk(b, x, y, z, 0.27 * s, (2.2 + r()) * s, (r() - 0.5) * 0.5, r() * TAU, 0x6b4636);
    for (let k = 0; k < 3; k++) { const a = r() * TAU; b.add(CYL(0.55, 6), TD(top[0], top[1] - 0.35 * s, top[2], Math.cos(a) * 0.85, 0.8, Math.sin(a) * 0.85, 0.12 * s, 1.7 * s), 0x5f3e30, true); }
    const n = hero ? 14 : 9;
    for (let i = 0; i < n; i++) { const a = r() * TAU, rr = (0.25 + r() * 1.55) * s, sc = (0.78 + r() * 0.72) * s; puff(b, top[0] + Math.cos(a) * rr, top[1] + (0.15 + r() * 1.5) * s - rr * 0.12, top[2] + Math.sin(a) * rr, sc, sc * 0.78, sc, pick(r, pinks), r, hero ? 2 : 1); }
  }
  function farTree(b, x, y, z, s, r, cols) {            // a light tree for the middle distance: one trunk, two puffs
    const c = C(pick(r, cols)), h = 1.5 * s; b.add(CYL(0.7, 5), T(x, y - 0.1, z, 0.16 * s, h, 0.16 * s), 0x6a4a36, true);
    puff(b, x, y + h + 0.5 * s, z, 1.25 * s, 0.85 * s, 1.2 * s, c, r, 1); puff(b, x + (r() - 0.5) * s, y + h + 0.95 * s, z + (r() - 0.5) * s, 0.85 * s, 0.62 * s, 0.85 * s, shade(c, 1.08), r, 1);
  }
  function conifer(b, x, y, z, s, r, cols) {
    b.add(CYL(0.6, 8), T(x, y, z, 0.2 * s, 1.4 * s, 0.2 * s), 0x5a4032, true);
    const c = C(pick(r, cols));
    for (let i = 0; i < 5; i++) { const wd = (1.7 - i * 0.31) * s, yy = y + (0.7 + i * 0.8) * s; b.fol.add(CONE(10), T(x, yy, z, wd, 1.55 * s, wd, r() * TAU), (px, py) => shade(c, 0.6 + 0.58 * sstep(yy, yy + 1.5 * s, py)), true); }
  }
  function roundTree(b, x, y, z, s, r, cols, hero) {
    const top = trunk(b, x, y, z, 0.28 * s, (1.7 + r() * 0.9) * s, (r() - 0.5) * 0.3, r() * TAU, 0x6a4c36), c = pick(r, cols), n = hero ? 11 : 6;
    for (let i = 0; i < n; i++) { const a = r() * TAU, rr = r() * 1.1 * s, sc = (0.95 + r() * 0.7) * s; puff(b, top[0] + Math.cos(a) * rr, top[1] + (0.3 + r() * 1.5) * s, top[2] + Math.sin(a) * rr, sc, sc * 0.82, sc, shade(c, 0.9 + r() * 0.22), r, hero ? 2 : 1); }
  }
  function palm(b, x, y, z, s, r, green) {                 // curved trunk, arched fronds that droop at the tips
    let px = x, py = y, pz = z; const la = r() * TAU, lean = 0.25 + r() * 0.45, segs = 9, g = Array.isArray(green) ? green : C(green);
    for (let i = 0; i < segs; i++) { const k = i / segs, dx = Math.cos(la) * lean * k, dz = Math.sin(la) * lean * k, l = Math.hypot(dx, 1, dz), rad = (0.27 - 0.11 * k) * s;
      b.add(CYL(0.88, 8), TD(px, py, pz, dx, 1, dz, rad, 1.08 * s), i % 2 ? C(0x9a7a56) : C(0x86684a), true); px += dx / l * s; py += 1 / l * s; pz += dz / l * s; }
    const Wv = new THREE.Vector3(), Tv = new THREE.Vector3(), Nv = new THREE.Vector3();
    for (let f = 0; f < 12; f++) {
      const a = f / 12 * TAU + r() * 0.3, el0 = 0.9 - (f % 3) * 0.32 + r() * 0.15, len = (3.0 + r() * 0.9) * s, n = 7; let fx = px, fy = py, fz = pz;
      for (let q = 0; q < n; q++) { const k = q / n, el = el0 - k * k * 2.1, sl = len / n;
        Tv.set(Math.cos(a) * Math.cos(el), Math.sin(el), Math.sin(a) * Math.cos(el)); Wv.crossVectors(_up, Tv).normalize(); Nv.crossVectors(Tv, Wv);
        const wd = (0.16 + 0.5 * Math.sin(Math.min(1, k * 1.25 + 0.12) * Math.PI)) * s;
        b.fol.add(BOX(), TB(fx + Tv.x * sl / 2, fy + Tv.y * sl / 2, fz + Tv.z * sl / 2, Wv, Tv, Nv, wd, sl * 1.08, 0.03 * s), shade(g, 0.7 + 0.5 * k + (q % 2) * 0.07));
        fx += Tv.x * sl; fy += Tv.y * sl; fz += Tv.z * sl; }
    }
    for (let i = 0; i < 3; i++) b.add(ICO(1), T(px + (r() - 0.5) * 0.5 * s, py - 0.25 * s, pz + (r() - 0.5) * 0.5 * s, 0.2 * s), 0x6a4a2e, true);
  }
  function bamboo(b, x, y, z, s, r) {
    for (let i = 0; i < 4; i++) {
      const ox = x + (r() - 0.5) * 1.6, oz = z + (r() - 0.5) * 1.6, h = (5 + r() * 4) * s, ln = (r() - 0.5) * 0.14;
      b.add(CYL(0.85, 5), T(ox, y, oz, 0.09 * s, h, 0.09 * s, 0, ln, ln), r() > 0.5 ? 0x86b85a : 0x9cc866);
      for (let j = 0; j < 4; j++) puff(b, ox + (r() - 0.5) * 1.3, y + h * (0.55 + j * 0.14), oz + (r() - 0.5) * 1.3, 0.85 * s, 0.36 * s, 0.65 * s, r() > 0.5 ? 0x6fae4c : 0x8cc85c, r);
    }
  }
  // A grid surface swept round an axis (or along an arc) with smooth normals; fn(u, v) → [x, y, z]. wrapU welds the seam.
  function sweepGeo(A, V, fn, wrapU) {
    const pos = new Float32Array((A + 1) * (V + 1) * 3), idx = [];
    for (let j = 0, k = 0; j <= V; j++) for (let i = 0; i <= A; i++, k += 3) { const q = fn((wrapU && i === A) ? 0 : i / A, j / V); pos[k] = q[0]; pos[k + 1] = q[1]; pos[k + 2] = q[2]; }
    for (let j = 0; j < V; j++) for (let i = 0; i < A; i++) { const a = j * (A + 1) + i, b2 = a + 1, c = a + A + 1, d = c + 1; idx.push(a, c, b2, b2, c, d); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    if (wrapU) { const N = g.attributes.normal; for (let j = 0; j <= V; j++) { const a = j * (A + 1), b2 = a + A, x = N.getX(a) + N.getX(b2), y = N.getY(a) + N.getY(b2), z = N.getZ(a) + N.getZ(b2), l = Math.hypot(x, y, z) || 1; N.setXYZ(a, x / l, y / l, z / l); N.setXYZ(b2, x / l, y / l, z / l); } }
    return g;
  }
  const IDENT = new THREE.Matrix4();
  // Boulders: a noise-displaced sphere with smooth normals, flat-bottomed; six cached shapes per detail level.
  function rockGeo(variant, detail) {
    return geo('rock' + variant + '_' + detail, () => {
      const g = new THREE.IcosahedronGeometry(1, detail), P = g.attributes.position, sd = variant * 7.3 + 1;
      for (let i = 0; i < (P.count | 0); i++) {
        _v.fromBufferAttribute(P, i).normalize();
        const n1 = fbm(_v.x * 1.3 + sd + _v.z * 0.7, _v.y * 1.3 + sd * 1.7 - _v.z * 0.9, 3), n2 = vnoise(_v.x * 4.1 + sd, _v.y * 4.1 + _v.z * 3.3 + sd);
        const facet = Math.max(Math.abs(_v.x + _v.z * 0.3), Math.abs(_v.z - _v.x * 0.2) * 0.9, Math.abs(_v.y) * 1.1);       // pulls the sphere toward a blocky, cut-stone shape
        const rad = (0.62 + 0.5 * n1 + 0.1 * n2) / Math.pow(Math.max(0.6, facet), 0.55);
        _v.multiplyScalar(rad); if (_v.y < -0.32) _v.y = -0.32 - (_v.y + 0.32) * 0.15; P.setXYZ(i, _v.x, _v.y, _v.z);
      }
      const gi = THREE.BufferGeometryUtils && THREE.BufferGeometryUtils.mergeVertices ? THREE.BufferGeometryUtils.mergeVertices(g) : weld(g); gi.computeVertexNormals(); return gi;
    });
  }
  function weld(g) {      // index coincident vertices so normals average across faces
    const P = g.attributes.position, n = P.count | 0, map = new Map(), pos = [], idx = [];
    for (let i = 0; i < n; i++) { const k = Math.round(P.getX(i) * 1e4) + '_' + Math.round(P.getY(i) * 1e4) + '_' + Math.round(P.getZ(i) * 1e4); let id = map.get(k); if (id === undefined) { id = pos.length / 3; map.set(k, id); pos.push(P.getX(i), P.getY(i), P.getZ(i)); } idx.push(id); }
    const o = new THREE.BufferGeometry(); o.setAttribute('position', new THREE.BufferAttribute(new Float32Array(pos), 3)); o.setIndex(idx); return o;
  }
  function rock(b, x, y, z, s, r, col) {
    const c = shade(col, 0.9 + r() * 0.22), sy = s * (0.55 + r() * 0.45), lo = y - sy * 0.1, hi = y + sy * 0.95, moss = b._moss;
    b.add(rockGeo((r() * 6) | 0, s > 0.6 ? 2 : 1), T(x, y + sy * 0.22, z, s * (0.8 + r() * 0.6), sy, s * (0.8 + r() * 0.5), r() * TAU, (r() - 0.5) * 0.3, (r() - 0.5) * 0.3),
      (px, py, pz) => { const t = sstep(lo, hi, py), k = 0.56 + 0.56 * t + 0.1 * (vnoise(px * 2.3 + pz, py * 5.0) - 0.5); return moss && t > 0.62 && vnoise(px * 1.7, pz * 1.7) > 0.45 ? mix3(shade(c, k), moss, 0.7) : shade(c, k); }, true);
  }
  // Sandstone mesa: talus skirt, fluted cliff, noise-warped strata, flat cap.
  function mesa(b, x, y, z, R, H, r, bands) {
    const sd = r() * 50, cols = bands.map(q => C(q)), talus = shade(cols[1 % cols.length], 1.12), ell = 0.8 + r() * 0.35, rot = r() * TAU;
    const prof = [[1.62, 0], [1.34, 0.1], [1.12, 0.22], [1.03, 0.27], [1.0, 0.33], [0.985, 0.5], [0.97, 0.68], [0.955, 0.86], [0.945, 0.985], [0.9, 1.0], [0.5, 1.004], [0.001, 1.006]];
    const g = sweepGeo(72, (prof.length - 1) * 3, (u, v) => {
      const a = u * TAU, pf = v * (prof.length - 1), p0 = Math.min(prof.length - 2, Math.floor(pf)), pt = pf - p0, pi = Math.round(pf), q = [lerp(prof[p0][0], prof[p0 + 1][0], pt), lerp(prof[p0][1], prof[p0 + 1][1], pt)], cl = sstep(0.24, 0.34, q[1]) * (pi < prof.length - 2 ? 1 : 0.4);
      const big = fbm(Math.cos(a) * 1.4 + sd, Math.sin(a) * 1.4 + sd, 3), flute = vnoise(Math.cos(a) * 7 + sd, Math.sin(a) * 7 + sd), step = vnoise(q[1] * 6 + sd, Math.cos(a) * 2 + sd);
      const rr = R * q[0] * (0.78 + 0.44 * big) * (1 + cl * (0.17 * (flute - 0.5) + 0.05 * (step - 0.5) + 0.035 * Math.sin(a * 23 + sd))) * (q[1] < 0.2 ? 1 + 0.2 * (vnoise(Math.cos(a) * 3 + sd, Math.sin(a) * 3) - 0.5) : 1);
      const ca = Math.cos(a) * rr, sa = Math.sin(a) * rr * ell;
      return [x + ca * Math.cos(rot) - sa * Math.sin(rot), y + q[1] * H * (pi >= prof.length - 3 ? 1 : 0.985 + 0.03 * big), z + ca * Math.sin(rot) + sa * Math.cos(rot)];
    }, true);
    b.add(g, IDENT, (px, py, pz) => {
      const t = (py - y) / H, a = Math.atan2(pz - z, px - x), wob = fbm(Math.cos(a) * 2 + sd, t * 3 + Math.sin(a) * 2, 2);
      if (t < 0.3) return mix3(talus, cols[0], sstep(0.16, 0.3, t) * 0.8 + 0.2 * wob);
      const tt = t * 13 + wob * 1.8, bi = Math.floor(tt), c = cols[((bi % cols.length) + cols.length) % cols.length], fr = tt - bi, thin = fr < 0.16 ? 0.6 : fr > 0.86 ? 1.16 : 1;      // a dark ledge shadow under each bed, a pale lip above
      return shade(c, thin * (bi % 3 === 0 ? 0.8 : 1.04) * (0.84 + 0.3 * vnoise(Math.cos(a) * 9 + sd, Math.sin(a) * 9)) * (t > 0.992 ? 1.15 : 1));
    }, true);
    g.dispose();
  }
  // A weathered stone arch: a half torus, thicker at the feet, displaced and banded.
  function arch(b, cx, y, z, R, thick, depth, cols, r) {
    const sd = r() * 30, cc = cols.map(q => C(q));
    const g = sweepGeo(40, 14, (u, v) => {
      const th = u * Math.PI, ph = v * TAU + Math.PI * 1.5, foot = 1 + 0.9 * Math.pow(Math.abs(Math.cos(th)), 3), n = fbm(th * 2.2 + sd, ph * 0.8 + sd, 3), tr = thick * 0.55 * foot * (0.75 + 0.5 * n);
      const rad = R + Math.cos(ph) * tr, yy = Math.sin(th) * rad * 0.94 + (th > 0.02 && th < Math.PI - 0.02 ? 0 : -1);
      return [cx + Math.cos(th) * rad, y + yy, z + Math.sin(ph) * tr * depth / thick];
    }, false);
    b.add(g, IDENT, (px, py, pz) => { const t = (py - y) / R, wob = fbm(px * 0.12 + sd, pz * 0.2, 2), bi = Math.floor(t * 7 + wob * 1.5); return shade(cc[((bi % cc.length) + cc.length) % cc.length], 0.82 + 0.3 * vnoise(px * 0.9, py * 0.9)); }, true);
    g.dispose();
  }
  const ribGeo = () => geo('rib', () => sweepGeo(44, 9, (u, v) => { const a = u * TAU, cap = v > 0.8 ? Math.sqrt(Math.max(0, 1 - Math.pow((v - 0.8) / 0.2, 2))) : 1, rr = (0.9 + 0.1 * Math.cos(a * 11)) * cap + 0.001; return [Math.cos(a) * rr, v < 0.8 ? v / 0.8 : 1 + (v - 0.8) / 0.2 * 0.09, Math.sin(a) * rr]; }, true));
  function saguaro(b, x, y, z, s, r) {                   // a ribbed column with a domed top and one or two arms
    const g1 = C(0x6f9c58), rib = (cx, cz, y0, hh) => (px, py, pz) => shade(g1, (0.74 + 0.3 * (0.5 + 0.5 * Math.cos(Math.atan2(pz - cz, px - cx) * 11))) * (0.86 + 0.2 * sstep(y0, y0 + hh, py)));
    const h = (3.4 + r() * 2) * s; b.add(ribGeo(), T(x, y - 0.1, z, 0.36 * s, h, 0.36 * s, r()), rib(x, z, y, h), true);
    for (let i = 0; i < 2; i++) { if (r() < 0.25) continue; const d = i ? 1 : -1, ay = h * (0.35 + r() * 0.25), al = (0.9 + r() * 0.8) * s, ax = x + d * 0.95 * s;
      b.add(CYL(1, 10), T(x + d * 0.3 * s, y + ay, z, 0.2 * s, 0.7 * s, 0.2 * s, 0, 0, -d * Math.PI / 2), shade(g1, 0.86), true); b.add(ICO(1), T(ax, y + ay, z, 0.215 * s), shade(g1, 0.86), true);
      b.add(ribGeo(), T(ax, y + ay, z, 0.21 * s, al, 0.21 * s, r()), rib(ax, z, y + ay, al), true); }
  }
  function branchTree(b, px, py, pz, dx, dy, dz, len, rad, depth, r, pinks) {     // recursive-branching cherry
    b.add(CYL(0.7, 7), TD(px, py, pz, dx, dy, dz, rad, len), 0x5c4034, true);
    const ex = px + dx * len, ey = py + dy * len, ez = pz + dz * len;
    if (depth <= 0) { for (let i = 0; i < 3; i++) { const sc = len * (0.55 + r() * 0.5); puff(b, ex + (r() - 0.5) * len, ey + (r() - 0.3) * len * 0.8, ez + (r() - 0.5) * len, sc, sc * 0.8, sc, pick(r, pinks), r); } return; }
    const kids = 2 + (r() < 0.45 ? 1 : 0);
    for (let i = 0; i < kids; i++) { const a = r() * TAU, sp = 0.5 + r() * 0.35; let nx = dx + Math.cos(a) * sp, ny = dy + 0.25, nz = dz + Math.sin(a) * sp; const l = Math.hypot(nx, ny, nz); branchTree(b, ex, ey, ez, nx / l, ny / l, nz / l, len * 0.72, rad * 0.62, depth - 1, r, pinks); }
  }
  function torii(b, x, y, z, s) {
    const red = 0xe0482f;
    for (const d of [-1, 1]) { b.add(CYL(0.9, 8), T(x + d * 2.3 * s, y, z, 0.3 * s, 5.2 * s, 0.3 * s, 0, 0, d * 0.03), red); b.add(BOXB(), T(x + d * 2.3 * s, y, z, 0.8 * s, 0.4 * s, 0.8 * s), 0x3a3a44); }
    b.add(BOX(), T(x, y + 5.45 * s, z, 6.9 * s, 0.34 * s, 0.62 * s), 0x2c2c36); b.add(BOX(), T(x, y + 5.12 * s, z, 6.4 * s, 0.34 * s, 0.5 * s), red);
    b.add(BOX(), T(x, y + 4.05 * s, z, 5.4 * s, 0.3 * s, 0.34 * s), red); b.add(BOX(), T(x, y + 4.58 * s, z, 0.34 * s, 0.76 * s, 0.3 * s), red);
  }
  function shrine(b, x, y, z, s) {
    b.add(BOXB(), T(x, y, z, 6.4 * s, 0.7 * s, 5.2 * s), 0xb9b2a6); b.add(BOXB(), T(x, y + 0.7 * s, z, 4.6 * s, 2.6 * s, 3.6 * s), 0xd9442e);
    b.add(BOXB(), T(x, y + 1.0 * s, z + 1.82 * s, 1.5 * s, 1.9 * s, 0.1 * s), 0xfff0c8);
    b.add(CONE(4), T(x, y + 3.3 * s, z, 4.9 * s, 1.9 * s, 4.1 * s, Math.PI / 4), 0x3d5a58); b.add(CONE(4), T(x, y + 4.6 * s, z, 2.6 * s, 1.5 * s, 2.2 * s, Math.PI / 4), 0x4a6c68);
    b.add(ICO(0), T(x, y + 6.2 * s, z, 0.25 * s), 0xffd76a);
  }
  function lantern(b, x, y, z, s) {
    b.add(BOXB(), T(x, y, z, 0.9 * s, 0.25 * s, 0.9 * s), 0x9a968e); b.add(CYL(0.8, 6), T(x, y + 0.25 * s, z, 0.2 * s, 1.3 * s, 0.2 * s), 0xa8a49a);
    b.add(BOXB(), T(x, y + 1.55 * s, z, 0.72 * s, 0.6 * s, 0.72 * s), 0xffe9a8); b.add(CONE(4), T(x, y + 2.15 * s, z, 0.85 * s, 0.5 * s, 0.85 * s, Math.PI / 4), 0x7d7a74);
  }
  function well(b, x, y, z, s) {
    b.add(CYL(1, 10), T(x, y, z, 1.1 * s, 0.95 * s, 1.1 * s), 0xb7ab98); b.add(CYL(1, 10), T(x, y + 0.9 * s, z, 0.86 * s, 0.07 * s, 0.86 * s), 0x2d4a5a);
    for (const d of [-1, 1]) b.add(BOXB(), T(x + d * 1.02 * s, y, z, 0.16 * s, 2.9 * s, 0.16 * s), 0x7a5a3c);
    b.add(PRISM(), T(x, y + 3.15 * s, z, 1.5 * s, 2.6 * s, 0.75 * s, Math.PI / 2, -Math.PI / 2), 0x9c4a34);
    b.add(BOX(), T(x, y + 2.45 * s, z, 2.1 * s, 0.1 * s, 0.1 * s), 0x6a4c34); b.add(CYL(0.8, 8), T(x + 0.2 * s, y + 1.3 * s, z, 0.24 * s, 0.34 * s, 0.24 * s), 0x8a6a48);
  }
  function cart(b, x, y, z, s, ry) {
    b.add(BOX(), T(x, y + 1.0 * s, z, 2.6 * s, 0.7 * s, 1.5 * s, ry), 0x9a6a3e); b.add(BOX(), T(x, y + 1.45 * s, z, 2.4 * s, 0.4 * s, 1.3 * s, ry), 0xe8cf7a);
    for (const d of [-1, 1]) b.add(CYL(1, 10), T(x + Math.sin(ry) * d * 0.85 * s, y + 0.62 * s, z + Math.cos(ry) * d * 0.85 * s, 0.62 * s, 0.14 * s, 0.62 * s, ry, Math.PI / 2), 0x5a4030);
    b.add(BOX(), T(x + Math.cos(ry) * 2.0 * s, y + 0.95 * s, z - Math.sin(ry) * 2.0 * s, 1.6 * s, 0.09 * s, 0.09 * s, ry, 0, -0.18), 0x7a5636);
  }
  function fence(b, x, z0, z1, y, col, hFn) {
    for (let z = z0; z >= z1; z -= 3) { const yy = hFn ? hFn(x, z) : y; b.add(BOXB(), T(x, yy, z, 0.14, 1.05, 0.14), col); if (z - 3 >= z1) { const y2 = hFn ? hFn(x, z - 3) : y; for (const k of [0.45, 0.85]) b.add(BOX(), T(x, (yy + y2) / 2 + k, z - 1.5, 0.07, 0.11, 3.0, 0, Math.atan2(y2 - yy, 3)), shade(col, 1.08)); } }
  }
  function cabin(b, x, y, z, s) {      // red A-frame
    b.add(BOXB(), T(x, y, z, 5.6 * s, 0.4 * s, 6.6 * s), 0x7a6a5a);
    b.add(PRISM(), T(x, y + 0.4 * s + 2.05 * s, z, 4.1 * s, 6.2 * s, 4.1 * s, 0, -Math.PI / 2), (px, py) => py > y + 5.3 * s ? C(0xf2f6ff) : C(0xcf3b2e));
    b.add(BOXB(), T(x + 0.0, y + 0.4 * s, z + 3.13 * s, 1.1 * s, 2.0 * s, 0.08 * s), 0x5a3a2a); b.add(BOX(), T(x, y + 3.5 * s, z + 3.13 * s, 1.2 * s, 1.0 * s, 0.08 * s), 0xffd98a);
    b.add(BOXB(), T(x - 1.3 * s, y + 4.4 * s, z - 1.2 * s, 0.6 * s, 2.2 * s, 0.6 * s), 0x8c8078);
  }
  function coneMountain(b, x, y, z, R, H, seed, body, snow, o) {     // parametric, concave volcano with ravines + ragged snow line
    o = o || {}; const A = 56, V = 16, cb = C(body), cb2 = shade(cb, 0.82), cs = C(snow), crater = o.crater || 0.06, pts = [];
    for (let j = 0; j <= V; j++) { const t = j / V, row = [];
      for (let i = 0; i <= A; i++) { const a = i / A * TAU, rav = 1 + (fbm(i * 0.55 + seed, t * 2.5 + seed, 3) - 0.5) * 0.3 * (1 - t * 0.5) + Math.sin(i * 1.9 + seed) * 0.03;
        const rr = (crater + (1 - crater) * Math.pow(1 - t, 1.75)) * R * rav, yy = y + H * t - (t > 0.98 ? H * 0.02 : 0);
        row.push([x + Math.cos(a) * rr, yy, z + Math.sin(a) * rr, t, i]); }
      pts.push(row); }
    const hz = o.haze ? C(o.haze) : null, la = o.bake === undefined ? 0 : o.bake;
    const colAt = p => { const line = (o.snowLine || 0.6) + (fbm(p[4] * 0.7 + seed, 3.1, 3) - 0.5) * 0.24 + Math.sin(p[4] * 2.3) * 0.03; let c = p[3] > line ? cs : mix3(cb2, cb, sstep(0, 0.6, p[3]));
      if (o.bake !== undefined) { const a = p[4] / A * TAU, lit = 0.5 + 0.5 * Math.cos(a - la) + (fbm(p[4] * 0.9 + seed, p[3] * 5, 2) - 0.5) * 0.5; c = shade(c, 0.8 + 0.34 * sstep(0.35, 0.7, lit)); }      // sun side / shade side, broken by the ravines
      if (hz) c = mix3(c, hz, (1 - sstep(0, 0.55, p[3])) * (o.hazeK === undefined ? 0.7 : o.hazeK)); return c; };
    for (let j = 0; j < V; j++) for (let i = 0; i < A; i++) { const a = pts[j][i], bq = pts[j][i + 1], c = pts[j + 1][i + 1], d = pts[j + 1][i]; b.quad(a, d, c, bq, colAt(a), colAt(d), colAt(c), colAt(bq)); }
  }
  function cloudBand(b, cx, y, cz, R, n, r, col, sc) {      // soft lenticular puffs: smooth, lit from above, grey-blue underneath
    for (let i = 0; i < n; i++) { const a = i / n * TAU + r() * 0.2, rr = R * (0.85 + r() * 0.3), s = sc * (0.6 + r() * 0.9), y0 = y + (r() - 0.5) * s * 0.5;
      for (let k = 0; k < 4; k++) { const ss = s * (1.25 - Math.abs(k - 1.5) * 0.3), yy = y0 + (r() - 0.3) * s * 0.18; b.add(ICO(2), T(cx + Math.cos(a) * rr + (k - 1.5) * s * 0.95, yy, cz + Math.sin(a) * rr + (r() - 0.5) * s, ss, s * 0.36, s, r() * TAU), (px, py) => shade(col, 0.74 + 0.3 * sstep(yy - s * 0.3, yy + s * 0.3, py)), true); } }
  }

  /* True planar mirror (second camera). Full quality only. */
  function attachMirror(w, mesh, U) {
    const rt = new THREE.WebGLRenderTarget(1024, 512, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBFormat });
    const vcam = new THREE.PerspectiveCamera(), plane = new THREE.Plane(), nrm = new THREE.Vector3(), mpos = new THREE.Vector3(), cpos = new THREE.Vector3(), rot = new THREE.Matrix4(),
      look = new THREE.Vector3(), view = new THREE.Vector3(), tgt = new THREE.Vector3(), clip = new THREE.Vector4(), qv = new THREE.Vector4(), tm = U.uTexMat.value;
    U.tRefl.value = rt.texture; w.mirror = { rt, mesh };
    mesh.onBeforeRender = function (renderer, scene, camera) {
      if (camera === vcam) return;
      mpos.setFromMatrixPosition(mesh.matrixWorld); cpos.setFromMatrixPosition(camera.matrixWorld);
      rot.extractRotation(mesh.matrixWorld); nrm.set(0, 0, 1).applyMatrix4(rot);
      view.subVectors(mpos, cpos); if (view.dot(nrm) > 0) return;
      view.reflect(nrm).negate().add(mpos);
      rot.extractRotation(camera.matrixWorld); look.set(0, 0, -1).applyMatrix4(rot).add(cpos);
      tgt.subVectors(mpos, look).reflect(nrm).negate().add(mpos);
      vcam.position.copy(view); vcam.up.set(0, 1, 0).applyMatrix4(rot).reflect(nrm); vcam.lookAt(tgt);
      vcam.far = camera.far; vcam.updateMatrixWorld(); vcam.projectionMatrix.copy(camera.projectionMatrix);
      tm.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1); tm.multiply(vcam.projectionMatrix); tm.multiply(vcam.matrixWorldInverse); tm.multiply(mesh.matrixWorld);
      plane.setFromNormalAndCoplanarPoint(nrm, mpos); plane.applyMatrix4(vcam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const pm = vcam.projectionMatrix;
      qv.x = (Math.sign(clip.x) + pm.elements[8]) / pm.elements[0]; qv.y = (Math.sign(clip.y) + pm.elements[9]) / pm.elements[5]; qv.z = -1; qv.w = (1 + pm.elements[10]) / pm.elements[14];
      clip.multiplyScalar(2 / clip.dot(qv));
      pm.elements[2] = clip.x; pm.elements[6] = clip.y; pm.elements[10] = clip.z + 1 - 0.003; pm.elements[14] = clip.w;
      mesh.visible = false;
      const cur = renderer.getRenderTarget(), sAuto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
      renderer.setRenderTarget(rt); renderer.state.buffers.depth.setMask(true); if (renderer.autoClear === false) renderer.clear();
      renderer.render(scene, vcam);
      renderer.shadowMap.autoUpdate = sAuto; renderer.setRenderTarget(cur); mesh.visible = true;
    };
  }
  function voroGround(w, o) {
    const U = fogUniforms({
      uCell: { value: new THREE.Color(o.cell) }, uCell2: { value: new THREE.Color(o.cell2) }, uSeam: { value: new THREE.Color(o.seam) }, uFar: { value: new THREE.Color(o.far) },
      uScale: { value: o.scale }, uEdge: { value: o.edge }, uGlow: { value: o.glow || 0 }, uPulse: { value: 0 }, uMirror: { value: 0 }, uTime: { value: 0 },
      tRefl: { value: null }, uTexMat: { value: new THREE.Matrix4() }
    });
    const sz = o.size || [6400, 6400], ps = o.pos || [0, -0.13, -600];
    const m = new THREE.Mesh(new THREE.PlaneGeometry(sz[0], sz[1], 1, 1), new THREE.ShaderMaterial({ uniforms: U, vertexShader: VGROUND_VS, fragmentShader: VGROUND_FS, fog: true, polygonOffset: !!o.size, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.rotation.x = -Math.PI / 2; m.position.set(ps[0], ps[1], ps[2]); m.name = o.name || 'Ground'; w.add(m);
    if (o.mirror && !w.saver) { U.uMirror.value = o.mirror; attachMirror(w, m, U); }
    w.ups.push((dt, t, pulse) => { U.uTime.value = t; U.uPulse.value = pulse; });
    return m;
  }
  const edge = (x, a, b) => sstep(a, b, Math.abs(x));

  /* ================================================================ worlds */
  // 1 — HANAMI GARDEN
  function hanami(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 11, path: [3.1, 0.05, 0.6], pathCol: 0xead9ae, accent: 0xff7eb6, sky: [0x6db4ff, 0xbfe1ff, 0xffe6ee], sun: 0xfffbe8, sunDir: [-0.45, 0.42, -1], clouds: 0.85, fogNear: 60, fogFar: 2700, light: { ground: 0xcfe0b8 } });
    const r = w.rnd, pinks = [0xffa6c9, 0xff8fbd, 0xffc2dc, 0xffe0ee, 0xf97fb0];
    const pond = (x, z) => { const dx = (x - 20) / 12.5, dz = (z + 27) / 15; return dx * dx + dz * dz; };
    const hF = (x, z) => { let h = (fbm(x * 0.03 + 3, z * 0.03, 4) - 0.45) * 5 * edge(x, 7, 20); const p = pond(x, z); if (p < 1.25) h -= (1.25 - p) * 1.7; return h - 0.12; };
    const cF = (x, z) => {
      let c = mix3(C(0x86cc62), C(0x6dbb58), fbm(x * 0.09, z * 0.09, 3)); const ax = Math.abs(x + Math.sin(z * 0.05) * 0.6), p = pond(x, z);
      if (fbm(x * 0.4 + 9, z * 0.4, 2) > 0.6 && ax > 4) c = mix3(c, C(0xffc9de), 0.5);
      const mead = fbm(x * 0.022 + 5, z * 0.022, 3); if (mead > 0.54) c = mix3(c, C(0xa9dc6c), sstep(0.54, 0.6, mead) * 0.6); else if (mead < 0.4) c = mix3(c, C(0x5fae52), sstep(0.4, 0.34, mead) * 0.6);
      if (p < 1.2) c = mix3(C(0xc9b88a), c, sstep(0.98, 1.2, p));
      return c;
    };
    w.ground(hF, cF);
    w.water(5, 36, -46, -9, -0.5, 0x4aa3c7, 0xcfeaff);
    const far = new Builder(); coneMountain(far, 0, -12, -1300, 640, 480, 3, 0x7d92cc, 0xffffff, { snowLine: 0.56, crater: 0.07 }); w.commit(far, { prop: false, name: 'Fuji' });
    w.ring(1700, { seed: 1, h: 200, top: 0x9db4e6, bot: 0xc9d8f4, jag: 0.14 }); w.ring(2400, { seed: 5, h: 290, top: 0xb9c9ee, bot: 0xdde6f8 });
    const b = new Builder();
    for (let z = -20; z > -125; z -= 7.5) for (const d of [-1, 1]) { const x = d * (7.9 + r() * 2.6); if (pond(x, z) < 1.5) continue; cherry(b, x, hF(x, z), z, 1 + r() * 0.5, r, pinks); }
    for (let i = 0; i < 44; i++) { const x = (r() < 0.5 ? -1 : 1) * (13 + r() * 55), z = -8 - r() * 170; if (pond(x, z) < 1.6) continue; cherry(b, x, hF(x, z), z, 1.1 + r() * 0.9, r, pinks); }
    cherry(b, -17, hF(-17, -12), -12, 0.8, r, pinks); cherry(b, 16.5, hF(16.5, -7), -7, 0.8, r, pinks);
    for (let i = 0, n = w.saver ? 70 : 150; i < n; i++) { const x = (r() < 0.5 ? -1 : 1) * (24 + r() * 150), z = -14 - r() * 330; if (pond(x, z) < 1.6) continue; farTree(b, x, hF(x, z), z, 1.5 + r() * 1.4, r, pinks); }       // orchards out to the foothills
    for (let i = 0; i < 7; i++) { const x = -13 - r() * 12, z = -13 - r() * 30; bamboo(b, x, hF(x, z), z, 1 + r() * 0.3, r); }
    torii(b, 0, -0.1, -66, 2.6); shrine(b, 19, hF(19, -78), -78, 1.5);
    b.add(ICO(1), T(20, -0.75, -27, 3.4, 1.0, 3.0), 0x7cc060); lantern(b, 20, 0.15, -27, 1.4); cherry(b, 21.6, 0.1, -28.4, 0.8, r, pinks);
    for (let i = 0; i < 26; i++) { const a = r() * TAU, x = 20 + Math.cos(a) * 13.4, z = -27 + Math.sin(a) * 16; if (Math.abs(x) > 5.5) rock(b, x, hF(x, z), z, 0.4 + r() * 0.7, r, 0xa8a49c); }
    for (let i = 0; i < 6; i++) lantern(b, (i % 2 ? 1 : -1) * 4.6, -0.1, -9 - i * 7, 0.8);
    w.commit(b, { cast: true });
    w.grass(48000, hF, (x, z) => Math.abs(x + Math.sin(z * 0.05) * 0.6) > 3.7 && pond(x, z) > 1.3, 0x4f9c40, 0xa6e070, { h: 0.3, far: 65 });
    w.points({ n: 440, box: [-22, 22, 0, 14, -46, 2], cols: pinks, size: 0.13, vel: [0.5, -0.9, 0.2], sway: 0.7, petal: true, name: 'Petals' });
    w.platform(0xcfc6b8, 0x9a9288);
    return w.done();
  }

  // 2 — GOLDEN MEADOW
  function meadow(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 22, path: [1.5, 0.06, 0.5], pathCol: 0xcdb27a, accent: 0xffc24a, sky: [0x7ab2ee, 0xffdfae, 0xffecc2], sun: 0xfff1c0, sunDir: [0.55, 0.2, -1], sunSize: 3.2, clouds: 0.5, cloudCol: 0xfff3dc, fogNear: 50, fogFar: 2300, light: { key: 0xffe0a8, dir: 0.5, hemi: 0.74, ground: 0xd8c890 } });
    const r = w.rnd;
    const hF = (x, z) => { const e = edge(x, 6, 22); return (fbm(x * 0.018, z * 0.018, 4) - 0.5) * 14 * e + (fbm(x * 0.06 + 5, z * 0.06, 3) - 0.5) * 1.5 * e - 0.12; };
    const cF = (x, z) => { let c = mix3(C(0xb9c653), C(0xd8cf62), fbm(x * 0.07, z * 0.07, 3)); if (fbm(x * 0.02 + 40, z * 0.02, 2) > 0.58) c = mix3(c, C(0x9fb84a), 0.6); return c; };
    w.ground(hF, cF);
    w.ring(1400, { seed: 2, h: 150, top: 0xd9b877, bot: 0xf3dca8, jag: 0.07 }); w.ring(2200, { seed: 8, h: 230, top: 0xe8c990, bot: 0xf9e6bd, jag: 0.09 });
    w.grass(130000, hF, (x, z) => Math.abs(x + Math.sin(z * 0.06) * 0.5) > 1.9, 0x8fa53c, 0xf0e27e, { h: 0.62 });
    const b = new Builder(), greens = [0x8aa83c, 0xa5b848, 0x76963a];
    for (let i = 0; i < 46; i++) { const x = (r() < 0.5 ? -1 : 1) * (11 + r() * 75), z = -12 - r() * 230; roundTree(b, x, hF(x, z), z, 1.4 + r() * 1.5, r, greens); }
    for (let k = 0, n = w.saver ? 8 : 16; k < n; k++) { const cx = (r() < 0.5 ? -1 : 1) * (40 + r() * 150), cz = -40 - r() * 330; for (let i = 0; i < 5; i++) { const x = cx + (r() - 0.5) * 22, z = cz + (r() - 0.5) * 22; farTree(b, x, hF(x, z), z, 2 + r() * 1.8, r, greens); } }       // copses
    roundTree(b, -9.2, hF(-9.2, -7), -7, 1.45, r, greens, true);
    well(b, 7.7, hF(7.7, -8.6), -8.6, 1.15); cart(b, -8.6, hF(-8.6, -14), -14, 1, 0.5);
    fence(b, -5.5, -11, -74, 0, 0x9a7448, hF); fence(b, 5.5, -13, -74, 0, 0x9a7448, hF);
    for (let i = 0; i < 9; i++) { const x = (i % 2 ? 1 : -1) * (9 + r() * 14), z = -20 - r() * 60; b.add(CYL(1, 10), T(x, hF(x, z), z, 1.3, 1.25, 1.3, 0, 0, 0), 0xe6cc74); }   // hay bales
    w.commit(b, { cast: true });
    const fl = w.points({ n: 1700, box: [-45, 45, 0.3, 0.55, -80, 0], cols: [0xffffff, 0xff6a6a, 0xb58cff, 0xffe45a, 0xff9ad0], size: 0.13, name: 'Flowers' });
    const P = fl.geometry.attributes.position; for (let i = 0; i < (P.count | 0); i++) P.setY(i, hF(P.getX(i), P.getZ(i)) + 0.35 + (i % 5) * 0.04);
    w.points({ n: 60, keep: true, box: [-12, 12, 0.6, 3.2, -30, -3], cols: [0xffffff, 0xffb347, 0x7fd0ff], size: 0.17, sway: 1.7, name: 'Butterflies' });
    w.platform(0xb98a5a, 0x8a6642);
    return w.done();
  }

  // 3 — LONG PATH
  function longPath(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 33, path: [3.0, 0.045, 0.4], pathCol: 0xcfae7c, accent: 0x7fe07a, sky: [0x4f9ef0, 0xa9d8ff, 0xe4f6ff], clouds: 0.9, sunDir: [-0.3, 0.55, -1], fogNear: 40, fogFar: 1600, light: { ground: 0xb8d8a8 } });
    const r = w.rnd;
    const stream = (x, z) => Math.abs(x - 8.3 - Math.sin(z * 0.07) * 1.4 - Math.sin(z * 0.023 + 1) * 0.9);
    const knoll = (x, z) => Math.exp(-((x - 17) * (x - 17) + (z + 74) * (z + 74)) / 130) * 4.2;
    const hF = (x, z) => { const ax = Math.abs(x), bank = sstep(5, 13, ax) * 3.6 + sstep(13, 70, ax) * 6; let h = bank * (0.75 + 0.5 * fbm(x * 0.05, z * 0.05, 3)) - 0.12 + knoll(x, z) + sstep(120, 320, -z) * sstep(0, 30, ax + 14) * 9; const s = stream(x, z); if (s < 1.7) h -= (1 - s / 1.7) * 1.9; return h; };
    const cF = (x, z) => {
      const ax = Math.abs(x + Math.sin(z * 0.045) * 0.4); let c = mix3(C(0x6cc04e), C(0x58ad48), fbm(x * 0.1, z * 0.1, 3)); if (ax > 9) c = mix3(c, C(0x4f9c44), sstep(9, 18, ax));
      if (stream(x, z) < 1.3) c = mix3(C(0xb4a886), c, sstep(0.7, 1.3, stream(x, z)));
      return c;
    };
    w.ground(hF, cF);
    w.water(3.6, 13, -260, 2, -0.42, 0x2f86b8, 0xd0f0ff, 1.6);
    // the way ahead: a snow peak dead centre, ridges stepping back in haze
    const far = new Builder(); coneMountain(far, 0, -30, -1750, 760, 620, 21, 0x6f8fc0, 0xffffff, { snowLine: 0.46, crater: 0.03, bake: 2.4, haze: 0xcfe6f6, hazeK: 0.75 }); w.commit(far, { prop: false, name: 'Peak', mat: w.matFar });
    w.ring(1150, { seed: 3, h: 190, top: 0x5f9e84, bot: 0xa2cdb8, nofog: true, mask: a => 0.35 + 0.65 * sstep(0.1, 0.5, Math.abs(Math.sin(a))) }); w.ring(1500, { seed: 9, h: 300, top: 0x8eb6cc, bot: 0xc6e0ec, snow: 0xffffff, jag: 0.2, nofog: true, mask: a => 0.4 + 0.6 * sstep(0.06, 0.4, Math.abs(Math.sin(a))) });
    const b = new Builder(), g1 = [0x4fa644, 0x62b84e, 0x3f9440], g2 = [0x3d8a48, 0x2f7a40]; b._moss = C(0x6aa84a);
    for (let z = -19; z > -240; z -= 4.6) for (const d of [-1, 1]) {
      const x = d * ((d > 0 ? 15 : 13) + r() * 5 + sstep(-40, -19, z) * 3); if (Math.hypot(x - 17, z + 74) < 9) continue;
      if (r() < 0.62) roundTree(b, x, hF(x, z), z, 1.5 + r() * 1.2, r, g1); else conifer(b, x, hF(x, z), z, 1.6 + r() * 1.4, r, g2);
      if (r() < 0.75) { const x2 = d * (21 + r() * 30); conifer(b, x2, hF(x2, z), z, 2 + r() * 1.6, r, g2); }
    }
    for (let i = 0, n = w.saver ? 170 : 360; i < n; i++) { const x = (r() < 0.5 ? -1 : 1) * (26 + r() * 150), z = -6 - r() * 340; if (Math.hypot(x - 17, z + 74) < 10) continue; if (r() < 0.35) farTree(b, x, hF(x, z), z, 2.2 + r() * 1.8, r, g1); else conifer(b, x, hF(x, z), z, 2 + r() * 2, r, g2); }       // the forest carries on over the hills
    roundTree(b, 17, hF(17, -74), -74, 4.4, r, [0x5fb04a, 0x74c458, 0x4f9c44], true);              // the old tree on the knoll: the landmark you walk toward
    for (const q of [[-5.2, -34, 1.5], [5.0, -37, 1.25], [-5.4, -96, 1.7], [5.3, -99, 1.4]]) rock(b, q[0], hF(q[0], q[1]) + 0.5 * q[2], q[1], q[2] * 0.8, r, 0x9c9ca4);       // waymarker stones
    for (let i = 0; i < 34; i++) { const z = -4 - r() * 120, x = (r() < 0.5 ? -1 : 1) * (4.2 + r() * 0.9); if (stream(x, z) > 1.9) rock(b, x, hF(x, z), z, 0.3 + r() * 0.5, r, 0x9a9aa0); }
    for (let i = 0; i < 46; i++) { const z = -3 - r() * 150, sx = 8.3 + Math.sin(z * 0.07) * 1.4 + Math.sin(z * 0.023 + 1) * 0.9, x = sx + (r() < 0.5 ? -1 : 1) * (0.5 + r() * 1.1); rock(b, x, Math.max(hF(x, z), -0.62), z, 0.22 + r() * 0.42, r, 0xa4a6ac); }      // stones in and along the stream
    rock(b, -7.4, hF(-7.4, -6.4), -6.4, 1.7, r, 0x9a9aa0); rock(b, -8.9, hF(-8.9, -8.2), -8.2, 1.1, r, 0x8e8e96); rock(b, 11.6, hF(11.6, -9.6), -9.6, 1.5, r, 0x9a9aa0);
    w.commit(b, { cast: true });
    w.grass(54000, hF, (x, z) => Math.abs(x + Math.sin(z * 0.045) * 0.4) > 3.3 && stream(x, z) > 1.6, 0x4f9c40, 0x9fe06a, { h: 0.5, far: 70 });
    const fl = w.points({ n: 900, box: [-30, 30, 0.3, 0.5, -70, -2], cols: [0xffffff, 0xfff07a, 0xff9ad0, 0xb9a4ff], size: 0.11, name: 'Flowers' });
    { const P = fl.geometry.attributes.position; for (let i = 0; i < (P.count | 0); i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, Math.abs(x) < 3.6 || stream(x, z) < 1.8 ? -5 : hF(x, z) + 0.3 + (i % 5) * 0.04); } }
    w.points({ n: 130, box: [-10, 10, 0.5, 6, -50, 0], cols: [0xfff6c0, 0xffffff], size: 0.07, vel: [0.1, 0.12, 0], sway: 0.5, name: 'Pollen' });
    w.platform(0xc2b29a, 0x8f8270);
    return w.done();
  }

  // 4 — AURORA LAKE
  function auroraLake(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 44, accent: 0x5cf2c8, sky: [0x16296e, 0x2a7a9c, 0xb4ecdc], aurora: 1.35, aurA: 0x6dffb8, aurB: 0xb98cff, stars: 0.9, sun: 0xfff0e0, sunDir: [1, 0.1, 0.4], sunSize: 1.5, fogNear: 60, fogFar: 2500, light: { sky: 0xe6f2ff, ground: 0xc8dcee, hemi: 0.84, key: 0xe8f6ff, dir: 0.4 } });
    const r = w.rnd, bumps = [[-19.5, -24, 9.5], [-8.6, -6.2, 3.2], [9.0, -7.0, 3.2]];
    const shore = (x, z) => { let s = Math.abs(x) - (12.5 + fbm(z * 0.03 + 7, x > 0 ? 3 : 9, 3) * 10 + sstep(40, 220, -z) * 34); for (const q of bumps) s = Math.max(s, q[2] - Math.hypot(x - q[0], z - q[1])); return s; };
    const hF = (x, z) => { const s = shore(x, z); return s < 0 ? -0.6 : sstep(0, 9, s) * (1.1 + fbm(x * 0.03, z * 0.03, 4) * 7 * sstep(4, 45, s)) - 0.3 + sstep(0, 1.2, s) * 0.34; };
    const cF = (x, z) => { const s = shore(x, z); let c = mix3(C(0xf4f8ff), C(0xd6e6fa), fbm(x * 0.08, z * 0.08, 3)); if (s < 1.6) c = mix3(C(0xb4cfe8), c, sstep(0, 1.6, s)); return c; };
    w.ground(hF, cF);
    // black ice: pale fracture lines over a true mirror, so the aurora burns in the lake as well as the sky
    voroGround(w, { cell: 0x86c4dc, cell2: 0x6faed0, seam: 0xc4e8f4, far: 0x9fdcd8, scale: 3.4, edge: 0.007, mirror: 0.72 });
    w.ring(1150, { seed: 4, h: 330, top: 0x47649c, bot: 0x7fa8c4, snow: 0xf2f8ff, jag: 0.2 }); w.ring(1900, { seed: 12, h: 430, top: 0x6a88bc, bot: 0xa4c8d8, snow: 0xf6faff, jag: 0.16 });
    const b = new Builder(), pine = [0x2f7a6c, 0x276a66, 0x3a8a78, 0x33766e, 0xe6f2fa];
    for (let i = 0; i < 150; i++) { const x = (r() < 0.5 ? -1 : 1) * (13 + r() * 70), z = -5 - r() * 240; if (shore(x, z) > 2.2) conifer(b, x, hF(x, z), z, 1.3 + r() * 1.5, r, pine); }
    conifer(b, -8.8, hF(-8.8, -6.4), -6.4, 0.85, r, pine); conifer(b, 9.2, hF(9.2, -7.2), -7.2, 0.9, r, pine); rock(b, -7.4, hF(-7.4, -5.4), -5.4, 0.8, r, 0xdfe8f6); rock(b, 7.9, hF(7.9, -6.2), -6.2, 0.7, r, 0xdfe8f6);
    cabin(b, -19.5, hF(-19.5, -24), -24, 1);
    for (let x = -14.2; x < -6.4; x += 0.95) b.add(BOX(), T(x, 0.22, -21.6, 0.86, 0.1, 2.0), r() > 0.5 ? 0x9a7a58 : 0x8a6c4c);
    for (let x = -13.6; x < -6.5; x += 2.2) for (const d of [-0.9, 0.9]) b.add(CYL(1, 6), T(x, -0.4, -21.6 + d, 0.1, 0.9, 0.1), 0x6a5038);
    // a swept lane down the ice, banked with snow, and marker poles with lanterns
    const sb = new Builder(); for (let z = -3; z > -170; z -= 1.15) for (const d of [-1, 1]) { const x = d * (5.6 + r() * 0.35), sx = 0.42 + r() * 0.3, sy = 0.2 + r() * 0.16; sb.add(ICO(1), T(x, -0.15, z + r() * 0.5, sx, sy, 0.75 + r() * 0.4, r() * 0.4), (px, py) => mix3(C(0xa9c6e6), C(0xffffff), sstep(-0.12, 0.12, py)), true); }
    w.commit(sb, { basic: true, name: 'Windrow' });
    for (let z = -12; z > -150; z -= 23) for (const d of [-1, 1]) { b.add(CYL(1, 6), T(d * 5.6, -0.2, z, 0.05, 2.4, 0.05), 0x5a4a44, true); b.add(ICO(1), T(d * 5.6, 2.3, z, 0.16, 0.2, 0.16), 0xffd27a, true); }
    w.commit(b, { cast: true });
    const lg = new Builder(); for (let z = -12; z > -150; z -= 23) for (const d of [-1, 1]) lg.add(ICO(1), T(d * 5.6, 2.3, z, 0.13, 0.17, 0.13), 0xffe6a0); w.commit(lg, { basic: true, name: 'Lanterns' });
    w.points({ n: 520, box: [-25, 25, 0, 16, -50, 2], cols: [0xffffff, 0xeaf2ff], size: 0.09, vel: [0.3, -1.1, 0], sway: 0.5, name: 'Snow' });
    w.platform(0xd7dfee, 0x9aa6bd);
    return w.done();
  }

  // 5 — TERRACE VALLEY: mirror-bright paddies stepping up both sides of the valley, each band at its own stage of the crop
  function terrace(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 55, accent: 0x9be35a, sky: [0x3f9ee8, 0xa6dcf2, 0xf6f2d6], sun: 0xfff3c8, sunDir: [-0.5, 0.2, -1], sunSize: 3.2, clouds: 0.75, cloudCol: 0xfffaf0, fogNear: 40, fogFar: 900, fog: 0xdcefdc, light: { sky: 0xeaf4ff, ground: 0xc8d8a0, key: 0xfff0d0, dir: 0.56, hemi: 0.74 } });
    const r = w.rnd, RISE = 1.5;
    const valleyW = z => 9.0 + 2.6 * Math.sin(z * 0.033 + 0.4) + 1.4 * Math.sin(z * 0.081 + 1.3);
    const tOf = (x, z) => { const b = Math.max(0, Math.abs(x) - valleyW(z)); return b * 0.16 + sstep(0, 26, b) * fbm(x * 0.016 + 3, z * 0.016, 3) * 3.0 + Math.max(0, -z - 80) * 0.03; };     // terrace coordinate: one unit per terrace
    // one terrace, valley side → hill side: a raised lip (the bund), the flooded paddy, then the retaining wall up to the next lip
    const hOfT = t => { const band = Math.floor(t), f = t - band; let h = RISE * (band + sstep(0.78, 0.93, f)) - 0.12 + 0.2 * sstep(0.9, 0.955, f); if (band >= 1) h += 0.2 * (1 - sstep(0, 0.07, f)); return h; };
    const pathX = (x, z) => Math.abs(x + Math.sin(z * 0.05) * 0.5);
    const dikeD = (x, z) => { const cx = x / 6.5, cz = z / 8.5; return Math.min(Math.abs(cx - Math.round(cx)) * 6.5, Math.abs(cz - Math.round(cz)) * 8.5); };      // metres to the nearest dike line on the valley floor
    const hF = (x, z) => {
      const t = tOf(x, z), far = sstep(70, 150, Math.hypot(x, z + 8)); let h = hOfT(t);
      if (t < 0.74) { const ax = pathX(x, z); h += 0.17 * sstep(0, 1, 1 - dikeD(x, z) / 0.55) * sstep(3.3, 3.9, ax) + 0.07 * (1 - sstep(3.0, 3.5, ax)); }
      return far > 0 ? lerp(h, RISE * (t - 0.35) - 0.12, far) : h;        // far terraces melt into one smooth hillside (no shimmer)
    };
    const mod4 = v => ((v % 4) + 4) % 4;
    const info = (x, z) => {          // mirrors the shader: which stage of the crop is this spot, and is it open paddy?
      const t = tOf(x, z), band = Math.floor(t), f = t - band; let stage = mod4(band * 3 + (x >= 0 ? 2 : 0) + Math.floor(band / 3)), open = f > 0.1 && f < 0.74, lip = f > 0.96 || (band >= 1 && f < 0.055);
      if (band < 1 && f < 0.74) { const cx = x / 6.5, cz = z / 8.5; stage = mod4(Math.floor(cx) * 3 + Math.floor(cz) * 5); open = dikeD(x, z) > 0.62 && pathX(x, z) > 3.75; lip = dikeD(x, z) < 0.3 && pathX(x, z) > 3.9; }
      return { stage, open, f, band, lip };
    };
    // one seamless grid: half-metre cells around the player, stretching out to the horizon
    const step = w.saver ? 1.0 : 0.5, xs = [0], zs = [];
    for (let x = step, d = step; x < 1400; x += d) { xs.push(x); if (x > 38) d *= 1.09; }
    const xAll = xs.slice(1).reverse().map(v => -v).concat(xs);
    for (let z = 12, d = step; z < 90; z += d) { zs.unshift(z); d *= 1.25; }
    for (let z = 12 - step, d = step; z > -2300; z -= d) { zs.push(z); if (z < -125) d *= 1.09; }
    const nx = xAll.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), aT = new Float32Array(nx * nz), idx = new Uint32Array((nx - 1) * (nz - 1) * 6);
    for (let j = 0, k = 0; j < nz; j++) for (let i = 0; i < nx; i++, k++) { const x = xAll[i], z = zs[j]; aT[k] = tOf(x, z); pos[k * 3] = x; pos[k * 3 + 1] = hF(x, z); pos[k * 3 + 2] = z; }
    for (let j = 0, q = 0; j < nz - 1; j++) for (let i = 0; i < nx - 1; i++) { const a = j * nx + i, b2 = a + 1, c = a + nx, d = c + 1; idx[q++] = a; idx[q++] = b2; idx[q++] = c; idx[q++] = b2; idx[q++] = d; idx[q++] = c; }
    const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(pos, 3)); gg.setAttribute('aT', new THREE.BufferAttribute(aT, 1)); gg.setIndex(new THREE.BufferAttribute(idx, 1)); gg.computeVertexNormals();
    const uT = { value: 0 }; w.ups.push((dt, t) => { uT.value = t; });
    const tm = detailMat(new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 }), { rim: 0xffffff, rimI: 0,
      uniforms: { uSkyA: { value: new THREE.Color(0x58aef0) }, uSkyB: { value: new THREE.Color(0xf6f2d6) }, uTm: uT },
      vpars: 'attribute float aT; varying float vT;\n', vmain: ' vT = aT;\n', pars: 'varying float vT; uniform vec3 uSkyA, uSkyB; uniform float uTm;\n',
      chunk: [
        '{ float band = floor(vT), f = vT - band, rowK = f; vec2 g = vWp.xz;',
        '  float dist = length(g - cameraPosition.xz), lod = 1.0 - smoothstep(48.0, 120.0, dist);',
        '  float stage = mod(band * 3.0 + step(0.0, vWp.x) * 2.0 + floor(band / 3.0), 4.0);',
        '  float ax = abs(vWp.x + sin(vWp.z * 0.05) * 0.5), floorK = (band < 0.5 && f < 0.74) ? 1.0 : 0.0, lip, edgeD;',
        '  if (floorK > 0.5) { vec2 cg = g / vec2(6.5, 8.5), cell = floor(cg), db = abs(cg - floor(cg + 0.5)) * vec2(6.5, 8.5); float dm = min(db.x, db.y); stage = mod(cell.x * 3.0 + cell.y * 5.0, 4.0); lip = 1.0 - smoothstep(0.42, 0.5, dm); edgeD = dm - 0.5; rowK = fract(cg.x) * 0.5; }',
        '  else { lip = max(step(0.5, band) * (1.0 - smoothstep(0.066, 0.08, f)), smoothstep(0.945, 0.96, f)); edgeD = min((f - 0.08) * 6.25, (0.765 - f) * 6.25); }',
        '  float riser = (1.0 - floorK) * smoothstep(0.765, 0.78, f) * (1.0 - smoothstep(0.945, 0.96, f));',
        // water: rippled normal, fresnel, a reflected sky with soft cloud shapes
        '  vec3 vd = normalize(cameraPosition - vWp); vec2 rp = g * 1.9;',
        '  vec2 rn = vec2(pfN2(rp + uTm * 0.22) - pfN2(rp + vec2(0.37, 0.0) + uTm * 0.22), pfN2(rp + 7.0 - uTm * 0.18) - pfN2(rp + vec2(0.0, 0.37) + 7.0 - uTm * 0.18)) * 0.3 * lod;',
        '  vec3 wn = normalize(vec3(rn.x, 1.0, rn.y)), rr = reflect(-vd, wn); float fr = pow(1.0 - clamp(dot(vd, wn), 0.0, 1.0), 3.0);',
        '  vec3 skyR = mix(uSkyB, uSkyA, smoothstep(0.02, 0.5, rr.y)); skyR = mix(skyR, vec3(1.0), smoothstep(0.5, 0.72, pfN2(rr.xz / max(0.12, rr.y) * 0.5 + 3.0)) * 0.6);',
        '  vec3 water = mix(vec3(0.15, 0.31, 0.29), skyR, 0.36 + 0.62 * fr);',
        '  float rows = smoothstep(0.26, 0.48, abs(fract(rowK * 15.0) - 0.5)), n1 = pfN2(g * 0.9), n2 = pfN2(g * 19.0) * 0.6 + pfN2(g * 47.0) * 0.4, wet = 0.0; vec3 col;',
        '  if (stage < 0.5) { vec2 sg = fract(g / 0.44) - 0.5; float tuft = (1.0 - smoothstep(0.1, 0.19, length(sg))) * lod; col = mix(water, vec3(0.40, 0.72, 0.28), tuft * 0.92); wet = 1.0 - tuft; }',      // just planted: seedlings standing in water
        '  else if (stage < 1.5) { col = mix(water, vec3(0.46, 0.78, 0.30) * (0.9 + 0.2 * n2), (1.0 - rows) * 0.9); wet = rows; }',
        '  else if (stage < 2.5) { col = vec3(0.20, 0.50, 0.17) * (0.84 + 0.16 * rows) * (0.9 + 0.2 * n2); }',
        '  else { col = vec3(0.64, 0.52, 0.25) * (0.86 + 0.14 * rows) * (0.9 + 0.2 * n2); }',
        '  col *= 0.66 + 0.34 * smoothstep(0.0, 0.34, edgeD);',                                                                       // contact shade where the paddy meets its bund
        '  vec3 bundC = mix(vec3(0.52, 0.41, 0.27), vec3(0.40, 0.63, 0.25), smoothstep(0.3, 0.6, n1 + (n2 - 0.5) * 0.5)) * (0.9 + 0.22 * n2);',
        '  col = mix(col, bundC, lip); wet *= 1.0 - lip;',
        '  float st = pfN2(vec2(vWp.y * 6.5 + n1 * 1.6, 1.0)); vec3 rc = mix(vec3(0.42, 0.31, 0.20), vec3(0.60, 0.46, 0.30), smoothstep(0.3, 0.7, st));',                 // strata in the cut earth
        '  rc *= (0.86 + 0.24 * n2) * (0.66 + 0.4 * smoothstep(0.765, 0.9, f)); rc = mix(rc, vec3(0.36, 0.58, 0.23) * (0.85 + 0.3 * n2), smoothstep(0.86 + 0.06 * pfN2(g * 1.3), 0.95, f) * 0.9);',   // shade at the foot, grass spilling over the top
        '  col = mix(col, rc, riser); wet *= 1.0 - riser;',
        '  if (floorK > 0.5) { float axn = ax + (pfN2(g * 2.3) - 0.5) * 0.24, pm = 1.0 - smoothstep(3.2, 3.27, axn), peb = (1.0 - smoothstep(0.045, 0.07, pfV(g * 6.1))) * step(0.55, pfN2(g * 0.9 + 3.0));',
        '    vec3 pc = vec3(0.84, 0.74, 0.56) * (0.92 + 0.12 * pfN2(g * vec2(1.3, 0.35)) + 0.05 * (pfN2(g * 4.0) - 0.5) + 0.07 * (n2 - 0.5) - 0.035 * smoothstep(0.16, 0.0, abs(ax - 1.35)));',
        '    pc = mix(pc, vec3(0.95, 0.88, 0.72), peb * 0.6); pc *= 1.0 - 0.2 * smoothstep(2.7, 3.2, axn);',
        '    float verge = (1.0 - pm) * (1.0 - smoothstep(3.3, 3.85, axn)); col = mix(col, vec3(0.36, 0.60, 0.24) * (0.8 + 0.3 * n2), verge); col = mix(col, pc, pm); wet *= (1.0 - pm) * (1.0 - verge); }',
        '  vec3 farC = mix(vec3(0.36, 0.62, 0.30), vec3(0.56, 0.72, 0.36), pfN2(g * 0.011 + 5.0)); farC = mix(farC, vec3(0.80, 0.74, 0.40), smoothstep(0.6, 0.78, pfN2(g * 0.007 + 9.0)) * 0.55);',
        '  farC *= mix(1.0, 0.93 + 0.12 * step(0.5, fract(band * 0.5)), 1.0 - smoothstep(110.0, 330.0, dist));',                    // beyond ~60 m: broad shaded bands only
        '  vec3 tone = stage < 0.5 ? mix(vec3(0.42, 0.60, 0.58), skyR, 0.45) : stage < 1.5 ? vec3(0.50, 0.74, 0.37) : stage < 2.5 ? vec3(0.27, 0.58, 0.22) : vec3(0.80, 0.69, 0.33);',
        '  tone *= 1.0 - 0.3 * (1.0 - floorK) * smoothstep(0.72, 0.84, f) * (1.0 - smoothstep(0.9, 1.0, f)); if (floorK > 0.5) tone = farC;',
        '  col = mix(mix(farC, mix(farC, tone, 0.75), 1.0 - smoothstep(110.0, 300.0, dist)), col, lod); wet *= lod;',
        '  diffuseColor.rgb = col; pfWater = wet; }'].join('\n') });
    const land = new THREE.Mesh(gg, tm); land.name = 'Ground'; land.receiveShadow = w.shadows; land.frustumCulled = false; w.add(land);
    // three layers of aerial perspective behind the valley, each darker than the sky it stands against
    w.ring(1250, { seed: 6, h: 250, top: 0x5e9a7c, bot: 0x9cc6aa, jag: 0.1, y0: 30, nofog: true }); w.ring(1900, { seed: 14, h: 380, top: 0x86b4ac, bot: 0xbcdccc, jag: 0.12, y0: 30, nofog: true });
    const far = new Builder(); coneMountain(far, -230, 40, -2500, 900, 760, 9, 0x7fa9bc, 0xf4faff, { snowLine: 0.8, crater: 0.09, bake: 2.5, haze: 0xcfe6de, hazeK: 0.8 }); w.commit(far, { prop: false, name: 'Volcano', mat: w.matFar });
    const b = new Builder(), green = C(0x4fae3e);
    const onBund = (x0, x1, z0, z1) => { for (let k = 0; k < 90; k++) { const x = (r() < 0.5 ? -1 : 1) * lerp(x0, x1, r()), z = lerp(z0, z1, r()), q = info(x, z); if (q.lip && q.band >= 1 && q.f < 0.04) return [x, z]; } return null; };
    for (let i = 0; i < 64; i++) { const q = onBund(13, 75, -6, -230); if (q) palm(b, q[0], hF(q[0], q[1]), q[1], 0.85 + r() * 0.55, r, shade(green, 0.9 + r() * 0.25)); }
    const hut = (x, z, s) => { const y = hF(x, z); for (const dx of [-1, 1]) for (const dz of [-1, 1]) b.add(CYL(1, 6), T(x + dx * 1.4 * s, y - 0.4, z + dz * 1.2 * s, 0.09 * s, 1.9 * s, 0.09 * s), 0x6a4c32, true);
      b.add(BOXB(), T(x, y + 1.4 * s, z, 3.3 * s, 0.14 * s, 2.9 * s), 0x8a6a48); b.add(BOXB(), T(x, y + 1.5 * s, z, 3.0 * s, 1.5 * s, 2.6 * s), (px, py) => shade(C(0xd9bf8e), 0.8 + 0.3 * sstep(y + 1.5 * s, y + 3 * s, py)));
      b.add(BOXB(), T(x, y + 1.9 * s, z + 1.31 * s, 0.8 * s, 1.1 * s, 0.04 * s), 0x4a3424); b.add(BOX(), T(x - 0.95 * s, y + 2.45 * s, z + 1.31 * s, 0.55 * s, 0.5 * s, 0.04 * s), 0x4a3424);       // door + window
      b.add(CONE(4), T(x, y + 2.9 * s, z, 3.3 * s, 2.3 * s, 3.0 * s, Math.PI / 4), (px, py) => shade(C(0xb98a4a), 0.66 + 0.5 * sstep(y + 2.9 * s, y + 5.2 * s, py) + 0.08 * Math.sin(py * 14))); };
    [[15, -24, 1], [-19, -40, 1.1], [26, -72, 1.2], [-34, -96, 1.2], [22, -140, 1.3]].forEach(q => hut(q[0], q[1], q[2]));
    for (let i = 0; i < 26; i++) { const x = (r() < 0.5 ? -1 : 1) * (3.9 + r() * 0.5), z = -5 - r() * 70; rock(b, x, hF(x, z) - 0.04, z, 0.2 + r() * 0.22, r, 0xb9b0a0); }
    w.commit(b, { cast: true });
    // crop you can see as blades near the player: lush green, ripe gold, young shoots, and grass on the bunds
    w.grass(54000, hF, (x, z) => { const q = info(x, z); return q.open && q.stage === 2; }, 0x2f8a26, 0x9fe85a, { h: 0.5, far: 62, w: 0.07 });
    w.grass(48000, hF, (x, z) => { const q = info(x, z); return q.open && q.stage === 3; }, 0xb08a28, 0xf6e07a, { h: 0.55, far: 62, w: 0.07 });
    w.grass(20000, hF, (x, z) => { const q = info(x, z); return q.open && q.stage === 1; }, 0x4fae3a, 0xb6f070, { h: 0.26, far: 42, w: 0.05 });
    w.grass(26000, hF, (x, z) => info(x, z).lip, 0x4c8a2c, 0xa6d85a, { h: 0.3, far: 52 });
    // mist lying in the valley, in layers
    const mcv = document.createElement('canvas'); mcv.width = 8; mcv.height = 64; const mc = mcv.getContext('2d'), mg = mc.createLinearGradient(0, 0, 0, 64); mg.addColorStop(0, 'rgba(255,255,255,0)'); mg.addColorStop(0.55, 'rgba(255,255,255,0.75)'); mg.addColorStop(1, 'rgba(255,255,255,0)'); mc.fillStyle = mg; mc.fillRect(0, 0, 8, 64);
    const mtex = new THREE.CanvasTexture(mcv), mm = new THREE.MeshBasicMaterial({ map: mtex, color: 0xf4fbf2, transparent: true, opacity: 0.42, fog: false, depthWrite: false });
    [[-160, 10, 900, 22], [-300, 20, 1300, 40], [-520, 40, 1900, 70], [-900, 70, 3200, 130], [-1500, 110, 5200, 190]].forEach(q => { const m = new THREE.Mesh(new THREE.PlaneGeometry(q[2], q[3]), mm); m.position.set(0, q[1], q[0]); m.name = 'Mist'; m.renderOrder = 6; w.add(m); });
    w.points({ n: 90, box: [-14, 14, 0.4, 5, -40, 0], cols: [0xfff6c0, 0xffffff], size: 0.06, vel: [0.15, 0.1, 0], sway: 0.5, name: 'Motes' });
    w.platform(0xb99a72, 0x8a7252);
    return w.done();
  }

  // 6 — SALT MIRROR
  function saltMirror(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 66, accent: 0x7fc8ff, sky: [0x79a4f2, 0xf6c6da, 0xffe9cc], clouds: 1, cloudCol: 0xfff4f0, sun: 0xfff2d8, sunDir: [0.35, 0.12, -1], sunSize: 3, fogNear: 80, fogFar: 3200, light: { ground: 0xe8e0e8, hemi: 0.8 } });
    const r = w.rnd;
    voroGround(w, { cell: 0xece8e6, cell2: 0xdfe2ee, seam: 0xcfc6c0, far: 0xf0d4dc, scale: 2.6, edge: 0.026, mirror: 0.85 });   // true planar mirror (full quality only)
    w.ring(1500, { seed: 7, h: 230, top: 0x8f86c8, bot: 0xd9b9d6, jag: 0.16 }); w.ring(2400, { seed: 15, h: 330, top: 0xb5a6dc, bot: 0xf0d0dc, jag: 0.12 });
    const b = new Builder();
    for (let i = 0; i < 70; i++) { const d = i % 2 ? 1 : -1, x = d * (8.5 + r() * 34), z = -9 - r() * 190, s = 0.7 + r() * 1.7; b.add(CONE(9), T(x, -0.13, z, s * 1.5, s, s * 1.5, r() * TAU), r() > 0.5 ? 0xfbfbfd : 0xe8ecf6); }
    for (const q of [[-7.1, -5.5, 1.5], [7.6, -6.6, 1.7]]) { for (let k = 0; k < 5; k++) rock(b, q[0] + (r() - 0.5) * 1.6, -0.2 + k * 0.5 * q[2], q[1] + (r() - 0.5) * 1.2, q[2] * (1 - k * 0.14), r, 0x8a7f92); }
    for (let i = 0; i < 5; i++) { const x = (i % 2 ? 1 : -1) * (15 + i * 5), z = -38 - i * 27; b.add(BOXB(), T(x, -0.13, z, 0.25, 4.2, 0.25), 0x7a6a72); b.add(BOX(), T(x, 3.6, z, 2.4, 0.7, 0.14), 0xffb38a); }
    w.commit(b, { cast: true });
    w.points({ n: 12, keep: true, box: [-200, 200, 30, 80, -500, -100], cols: [0xff9fb8], size: 2.2, vel: [-4, 0, 0], sway: 1, name: 'Flamingos' });
    w.platform(0xe9e4dc, 0xb9b0a6);
    return w.done();
  }

  // 7 — FUJI MOUNTAIN
  function fuji(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 77, path: [2.9, 0.04, 0.7], pathCol: 0xe6d8b4, accent: 0xff9fc6, sky: [0x2f7fe8, 0x8cc4ff, 0xdff0ff], clouds: 0.35, sunDir: [0.5, 0.6, -1], fogNear: 60, fogFar: 2900, light: { ground: 0xdce8d4 } });
    const r = w.rnd, pinks = [0xfff0f5, 0xffe6ee, 0xffd9e6, 0xffcfe0, 0xfff7fa], carpet = [C(0xff5fa8), C(0xb884ff), C(0xffd0e6), C(0xff86c0)];
    const phlox = (x, z) => fbm(x * 0.085 + 2, z * 0.085, 2) > 0.53 && Math.abs(x + Math.sin(z * 0.04) * 0.7) > 3.8;
    const lake = z => sstep(240, 275, -z) * (1 - sstep(520, 560, -z));
    const hF = (x, z) => (fbm(x * 0.025 + 2, z * 0.025, 4) - 0.5) * 8 * edge(x, 7, 24) - 0.12 - lake(z) * 5;
    const cF = (x, z) => { let c = mix3(C(0x7ccf62), C(0x5fb854), fbm(x * 0.08, z * 0.08, 3)); if (phlox(x, z)) c = mix3(c, carpet[Math.min(3, (fbm(x * 0.03 + 9, z * 0.03, 2) * 6.5 - 1.2) | 0) & 3], 0.9 * sstep(0.53, 0.56, fbm(x * 0.085 + 2, z * 0.085, 2))); if (lake(z) > 0.2) c = mix3(c, C(0xb8c8a0), lake(z)); return c; };
    w.ground(hF, cF);
    w.water(-1500, 1500, -560, -238, -2.7, 0x4f8fd8, 0xbfe0ff);
    const far = new Builder(); coneMountain(far, 0, -20, -1000, 600, 300, 7, 0x5f7fc4, 0xffffff, { snowLine: 0.5, crater: 0.09 });
    cloudBand(far, 0, 86, -1000, 440, 22, r, C(0xffffff), 36); cloudBand(far, 30, 138, -1000, 330, 12, r, C(0xffffff), 26); w.commit(far, { prop: false, name: 'Fuji' });
    w.ring(1800, { seed: 17, h: 170, top: 0x7f9bd2, bot: 0xc4d6f2 }); w.ring(2500, { seed: 21, h: 230, top: 0xa6bce6, bot: 0xdbe6f8 });
    const b = new Builder();
    for (let z = -24; z > -118; z -= 9) for (const d of [-1, 1]) { const x = d * (8.6 + r() * 3.4); branchTree(b, x, hF(x, z), z, (r() - 0.5) * 0.2, 1, (r() - 0.5) * 0.2, 2.3 + r() * 0.8, 0.34, 3, r, pinks); }
    for (let i = 0; i < 16; i++) { const x = (r() < 0.5 ? -1 : 1) * (15 + r() * 55), z = -12 - r() * 190; branchTree(b, x, hF(x, z), z, 0, 1, 0, 2.6 + r(), 0.38, 3, r, pinks); }
    branchTree(b, -15, hF(-15, -8), -8, -0.12, 1, 0, 2.6, 0.4, 3, r, pinks); branchTree(b, 15.5, hF(15.5, -5), -5, 0.14, 1, 0, 2.6, 0.4, 3, r, pinks);
    for (let i = 0; i < 20; i++) { const x = (r() < 0.5 ? -1 : 1) * (4.4 + r() * 1.2), z = -6 - r() * 90; rock(b, x, hF(x, z), z, 0.3 + r() * 0.4, r, 0xb0aca6); }
    w.commit(b, { cast: true });
    w.grass(42000, hF, (x, z) => Math.abs(x + Math.sin(z * 0.04) * 0.7) > 3.2 && !phlox(x, z), 0x58a648, 0xa8e070, { h: 0.45, far: 70 });
    w.grass(26000, hF, (x, z) => phlox(x, z) && fbm(x * 0.03 + 9, z * 0.03, 2) < 0.5, 0xd8408c, 0xff9ccc, { h: 0.24, far: 75, w: 0.1 }); w.grass(20000, hF, (x, z) => phlox(x, z) && fbm(x * 0.03 + 9, z * 0.03, 2) >= 0.5, 0x8a5ad8, 0xd4b0ff, { h: 0.24, far: 75, w: 0.1 });
    { const fl = w.points({ n: 2600, box: [-48, 48, 0.2, 0.3, -90, -2], cols: [0xff5fa8, 0xff86c0, 0xb884ff, 0xffd0e6], size: 0.16, name: 'Phlox' }), P = fl.geometry.attributes.position; for (let i = 0; i < (P.count | 0); i++) { const x = P.getX(i), z = P.getZ(i); P.setY(i, phlox(x, z) ? hF(x, z) + 0.1 + (i % 4) * 0.03 : -9); } }
    w.points({ n: 400, box: [-22, 22, 0, 14, -46, 2], cols: pinks, size: 0.13, vel: [-0.6, -0.8, 0.2], sway: 0.7, petal: true, name: 'Petals' });
    w.platform(0xd9cfc0, 0x9c9286);
    return w.done();
  }

  // 8 — RED MESA
  function redMesa(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 88, path: [2.9, 0.05, 0.5], pathCol: 0xf2c492, accent: 0xff7a3d, sky: [0x4a9fee, 0xb9dcf6, 0xffe4c0], sunDir: [-0.4, 0.5, -1], clouds: 0.6, fogNear: 60, fogFar: 2900, light: { key: 0xffe8c8, dir: 0.5, hemi: 0.74, ground: 0xe0b890 } });
    const r = w.rnd, bands = [0xc8553a, 0xe07b4a, 0xb6452f, 0xeb9360, 0xa23f2c];
    const hF = (x, z) => { const e = edge(x, 7, 24); return (fbm(x * 0.02 + 1, z * 0.02, 4) - 0.45) * 10 * e + Math.sin(x * 0.15 + z * 0.05) * 0.25 * e - 0.12; };
    const cF = (x, z) => { let c = mix3(C(0xe9a66a), C(0xd98b54), fbm(x * 0.05, z * 0.05, 3)); c = shade(c, 0.94 + 0.08 * Math.sin(x * 0.9 + fbm(x * 0.1, z * 0.1, 2) * 9)); return c; };
    w.ground(hF, cF);
    w.ring(1600, { seed: 18, h: 150, top: 0xc66a48, bot: 0xeab088, jag: 0.05 }); w.ring(2400, { seed: 23, h: 210, top: 0xd88e6a, bot: 0xf4cca8, jag: 0.06 });
    const far = new Builder();
    [[-95, -230, 60, 72], [115, -270, 76, 86], [-210, -480, 110, 120], [240, -530, 120, 100], [45, -760, 150, 96], [-70, -1000, 190, 135], [350, -920, 150, 110], [-400, -820, 160, 100], [-36, -150, 20, 30], [48, -175, 16, 38]].forEach(q => mesa(far, q[0], hF(q[0], q[1]) - 2, q[1], q[2], q[3], r, bands));
    [[-78, -120, 13, 24], [-150, -210, 22, 36], [92, -150, 12, 20], [-48, -330, 26, 44], [170, -330, 30, 40]].forEach(q => mesa(far, q[0], hF(q[0], q[1]) - 1, q[1], q[2], q[3], r, bands));       // outlying buttes
    arch(far, 0, -1, -98, 17.5, 3.6, 4.6, [0xc8603c, 0xd8744a, 0xb8502f], r);
    w.commit(far, { cast: false, name: 'Mesas' });
    const b = new Builder();
    for (let i = 0; i < 40; i++) { const x = (r() < 0.5 ? -1 : 1) * (8 + r() * 60), z = -7 - r() * 190; saguaro(b, x, hF(x, z), z, 0.8 + r() * 0.7, r); }
    saguaro(b, -7.2, hF(-7.2, -5.6), -5.6, 1.5, r); saguaro(b, 7.7, hF(7.7, -7), -7, 1.35, r);
    for (let i = 0; i < 60; i++) { const x = (r() < 0.5 ? -1 : 1) * (4.4 + r() * 50), z = -5 - r() * 170; rock(b, x, hF(x, z), z, 0.3 + r() * 1.1, r, 0xb8583a); }
    for (let i = 0; i < 40; i++) { const x = (r() < 0.5 ? -1 : 1) * (5 + r() * 40), z = -5 - r() * 120; b.add(ICO(0), T(x, hF(x, z) + 0.2, z, 0.5, 0.36, 0.5, r() * TAU), r() > 0.5 ? 0x9aa858 : 0xb8b460); }   // sage brush
    w.commit(b, { cast: true });
    w.grass(16000, hF, (x, z) => Math.abs(x) > 3.6 && fbm(x * 0.12 + 5, z * 0.12, 2) > 0.52, 0xa88a4a, 0xe8d28a, { h: 0.34, far: 70 });
    w.points({ n: 270, box: [-30, 30, 0.2, 8, -60, 2], cols: [0xf4c898, 0xffe0b8], size: 0.08, vel: [1.6, 0.05, 0], sway: 0.4, name: 'Dust' });
    w.platform(0xd9a070, 0xa8663e);
    return w.done();
  }

  // 9 — NEON MERIDIAN (the city, "the full mix")
  function neon(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 99, accent: 0x33e6ff, sky: [0x4c62d8, 0xcc80dc, 0xffc0a0], stars: 0.4, sun: 0xffe0b0, sunDir: [0, 0.06, -1], sunSize: 4.5, clouds: 0.55, cloudCol: 0xffc6d8, cloudShade: 0x8a5cc0, fogNear: 50, fogFar: 1800, shadows: false,
      groundChunk: '{ vec2 g = vWp.xz; float a = pfN2(g*0.3), d2 = pfN2(g*14.0); diffuseColor.rgb *= 0.9 + 0.14*a + 0.06*(d2 - 0.5); float lane = pfN2(vec2(vWp.x*0.55, 3.0)), wet = smoothstep(0.35, 0.8, pfN2(vec2(vWp.x*0.4 + 9.0, vWp.z*0.035))); vec3 neonC = mix(vec3(0.2, 0.9, 1.0), vec3(1.0, 0.31, 0.69), smoothstep(0.35, 0.65, lane)); diffuseColor.rgb += neonC * wet * 0.2 * (1.0 - smoothstep(5.0, 9.0, abs(vWp.x))); pfWater = wet * 0.5; }', light: { sky: 0xd0d0ff, ground: 0x9088b8, hemi: 0.82, key: 0xffc8e0, dir: 0.4 } });
    const r = w.rnd;
    const cF = (x, z) => { const ax = Math.abs(x); if (ax < 5.2) return shade(C(0x767cae), 0.95 + 0.1 * fbm(x * 0.6, z * 0.6, 2)); if (ax < 8.2) return (Math.floor(z / 2) + Math.floor(x / 2)) % 2 ? C(0xaab2d8) : C(0x9ea8ce); return mix3(C(0x8088b8), C(0x747cae), fbm(x * 0.05, z * 0.05, 2)); };
    w.ground(() => -0.12, cF);
    w.ring(900, { seed: 3, blocky: true, h: 240, top: 0x6a5ab0, bot: 0x8a6ac0, segs: 260 }); w.ring(1500, { seed: 31, blocky: true, h: 340, top: 0x9a70c0, bot: 0xc88ac8, segs: 220 });
    const bb = new Builder(), nb = new Builder(), hb = new Builder(), cols = [0x7a86d8, 0x9078dc, 0x6a90e0, 0xa47cd0, 0x7a92c8], neons = [0x33e6ff, 0xff4fb0, 0xffe45a, 0x7dff9a, 0xb07dff];
    // a soft halo behind a tube: geometry with colour falling to black at its edges, drawn additively (no bloom pass)
    const halo = (x, z, y0, hh, col, wd) => { const k = 0.34 * (1 - sstep(40, 380, -z)), c = shade(C(col), k), o = [0, 0, 0]; if (k <= 0.01) return;
      hb.quad([x - wd, y0, z], [x, y0, z], [x, y0 + hh, z], [x - wd, y0 + hh, z], o, c, c, o); hb.quad([x, y0, z], [x + wd, y0, z], [x + wd, y0 + hh, z], [x, y0 + hh, z], c, o, o, c); };
    const tower = (x, z, wd, dp, h) => {
      bb.add(BOXB(), T(x, -0.12, z, wd, h, dp), pick(r, cols));
      if (r() < 0.7) bb.add(BOXB(), T(x + (r() - 0.5) * wd * 0.3, h - 0.12, z, wd * 0.55, h * (0.12 + r() * 0.2), dp * 0.55), pick(r, cols));
      const nc = pick(r, neons), sx = x - Math.sign(x) * (wd / 2 + 0.06);
      bb.add(BOXB(), T(x, h - 0.12, z, wd * 1.03, 0.7, dp * 1.03), shade(C(pick(r, cols)), 0.62));                                   // parapet
      nb.add(BOXB(), T(sx, -0.12, z + dp / 2, 0.22, h, 0.22), nc); halo(sx, z + dp / 2 + 0.12, -0.12, h, nc, 1.5);
      if (z < -30 && r() < 0.6) { const sy = 4 + r() * Math.min(12, h * 0.5), sh = 1.6 + r() * 1.6, sc = pick(r, neons); for (const q of [-1, 1]) nb.add(BOX(), T(sx, sy + q * sh / 2, z, 0.16, 0.12, 2.6), sc); for (const q of [-1, 1]) nb.add(BOX(), T(sx, sy, z + q * 1.3, 0.16, sh, 0.12), sc); nb.add(BOX(), T(sx, sy, z, 0.1, sh * 0.34, 1.7), 0xffffff); }      // framed sign, not a blank panel
      nb.add(BOX(), T(x, h + 0.6, z, wd * 1.04, 0.2, dp * 1.04), nc);
    };
    for (let z = -4; z > -440; z -= 15 + r() * 4) for (const d of [-1, 1]) { const wd = 9 + r() * 7, far = sstep(20, 300, -z); tower(d * (17 + r() * 5 + wd / 2), z, wd, 10 + r() * 4, 10 + r() * 20 + far * 70); tower(d * (46 + r() * 30), z - 6, 14 + r() * 10, 14, 60 + r() * 90); }
    tower(-10.2, -6.2, 5, 5, 8.5); tower(10.8, -7.6, 5.4, 5, 10.5);
    for (let z = -6; z > -420; z -= 6) nb.add(BOX(), T(0, -0.1, z, 0.16, 0.02, 2.4), 0xfff2a0);
    for (const d of [-1, 1]) { nb.add(BOX(), T(d * 5.1, -0.1, -215, 0.14, 0.03, 430), 0x33e6ff); nb.add(BOX(), T(d * 8.2, -0.02, -215, 0.1, 0.2, 430), 0xff4fb0); }
    for (let z = -46; z > -400; z -= 44) { const c = pick(r, neons), hh = 15 + r() * 3; for (const d of [-1, 1]) { nb.add(BOXB(), T(d * 9.2, -0.12, z, 0.3, hh, 0.3), c); halo(d * 9.2, z + 0.2, -0.12, hh, c, 1.3); } nb.add(BOX(), T(0, hh, z, 18.7, 0.3, 0.3), c); nb.add(BOX(), T(0, hh - 1.2, z, 12, 0.14, 0.14), 0xffffff);
      const k = 0.3 * (1 - sstep(40, 380, -z)), cc = shade(C(c), k), o = [0, 0, 0]; hb.quad([-9.3, hh, z + 0.2], [9.3, hh, z + 0.2], [9.3, hh + 1.6, z + 0.2], [-9.3, hh + 1.6, z + 0.2], cc, cc, o, o); hb.quad([-9.3, hh - 1.6, z + 0.2], [9.3, hh - 1.6, z + 0.2], [9.3, hh, z + 0.2], [-9.3, hh, z + 0.2], o, o, cc, cc); }
    for (let z = -60; z > -420; z -= 24) { bb.add(BOXB(), T(-9.4, -0.12, z, 0.5, 7.4, 0.5), 0x6a70a0); }
    bb.add(BOX(), T(-9.4, 7.5, -240, 1.6, 0.4, 372), 0x7a82b0);
    const city = new THREE.Mesh(bb.geometry(), new THREE.ShaderMaterial({ uniforms: fogUniforms({ uWinA: { value: new THREE.Color(0xfff0b8) }, uWinB: { value: new THREE.Color(0x9fe8ff) }, uPulse: { value: 0 } }), vertexShader: WORLD_VS, fragmentShader: CITY_FS, fog: true, vertexColors: true }));
    city.name = 'City'; city.userData.prop = true; w.add(city);
    w.commit(nb, { basic: true, name: 'Neon' });
    if (hb.count) { const hm = new THREE.Mesh(hb.geometry(), new THREE.MeshBasicMaterial({ vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false })); hm.name = 'Halos'; hm.renderOrder = 3; hm.userData.prop = false; w.add(hm); }
    // rain-wet carriageway: a real planar mirror under the lane paint (full quality only)
    if (!w.saver) voroGround(w, { cell: 0x4a5082, cell2: 0x565c90, seam: 0x50568a, far: 0x767cae, scale: 4, edge: 0.0005, mirror: 0.4, size: [10.3, 452], pos: [0, -0.112, -222], name: 'WetRoad' });
    const tb = new Builder(); for (let i = 0; i < 5; i++) { tb.add(BOX(), T(-9.4, 8.6, -i * 9.2, 1.5, 1.6, 8.6), 0xeef2ff); tb.add(BOX(), T(-8.62, 8.8, -i * 9.2, 0.04, 0.6, 7.4), 0xfff0b0); }
    const train = w.commit(tb, { basic: true, name: 'Train', prop: false }); if (train) w.ups.push((dt, t) => { train.position.z = -400 + ((t * 26) % 340); });
    w.points({ n: 44, keep: true, box: [-70, 70, 14, 52, -420, -40], cols: [0xff5fa8, 0x5fe8ff, 0xfff0a0], size: 0.9, vel: [0, 0, 16], name: 'SkyTraffic' });
    w.platform(0x6a70a0, 0x3a3f66);
    return w.done();
  }

  // 10 — OBSIDIAN FIELD (the one dark stage)
  function obsidian(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 110, accent: 0xff8a2a, sky: [0x5a4686, 0xcc5e58, 0xffac58], stars: 0.6, sun: 0xffd08a, sunDir: [0.25, 0.05, -1], sunSize: 3.5, clouds: 0.7, cloudCol: 0x6a3a4a, fogNear: 40, fogFar: 2000, light: { sky: 0xffd0b0, ground: 0xff9a5a, hemi: 0.86, key: 0xffb070, dir: 0.45 } });
    const r = w.rnd;
    voroGround(w, { cell: 0x514a5e, cell2: 0x6a5e76, seam: 0xff4a22, far: 0xa8604e, scale: 3.4, edge: 0.03, glow: 0.9 });                 // Voronoi lava seams lit from below
    w.ring(1200, { seed: 24, h: 260, top: 0x4a3550, bot: 0x8a4a52, jag: 0.22 }); w.ring(2000, { seed: 27, h: 350, top: 0x7a4458, bot: 0xc86a50, jag: 0.18 });
    const far = new Builder(); coneMountain(far, 70, -10, -700, 400, 320, 5, 0x4e3c52, 0xff8a2a, { snowLine: 0.88, crater: 0.13 });
    for (let i = 0; i < 12; i++) far.add(ICO(1), T(70 + (r() - 0.5) * 40 + i * 9, 320 + i * 26, -700, 40 + i * 9, 26 + i * 4, 40 + i * 6, r() * TAU), shade(C(0x6a4858), 0.9 + r() * 0.3));
    w.commit(far, { prop: false, name: 'Vent' });
    const b = new Builder(), basalt = [0x5c546c, 0x6e6280, 0x4e4860, 0x7a6c88];
    const HEX = [[0, 0], [1, 0], [0.5, 0.866], [-0.5, 0.866], [-1, 0], [-0.5, -0.866], [0.5, -0.866], [1.5, 0.866], [-1.5, 0.866], [0, 1.732], [0, -1.732], [1.5, -0.866], [-1.5, -0.866]], glow = C(0xf0683a);
    const cluster = (x, z, s) => {        // close-packed hexagonal columns, tallest in the middle, lit warm from the lava at their feet
      const rad = s * 0.4, rot = r() * 1.05, n = 8 + (r() * 5 | 0), cr = Math.cos(rot), sr = Math.sin(rot);
      for (let k = 0; k < n; k++) {
        const q = HEX[k], ox = (q[0] * cr - q[1] * sr) * rad * 1.74, oz = (q[0] * sr + q[1] * cr) * rad * 1.74, d = Math.hypot(q[0], q[1]), h = Math.max(0.5, s * (3.3 - d * 1.15 + (r() - 0.3) * 1.5)), px = x + ox, pz = z + oz, base = C(pick(r, basalt)), y0 = -0.2, tone = 0.9 + r() * 0.2;
        b.add(CYL(0.94, 6), T(px, y0, pz, rad, h, rad, -rot + Math.PI / 6), (vx, vy, vz) => { const t = sstep(y0, y0 + h, vy), fl = 0.94 + 0.12 * vnoise(vx * 7 + vz * 3, vz * 7); return mix3(shade(base, tone * fl * (0.6 + 0.5 * t)), glow, (1 - sstep(0, 1.5 + 0.25 * h, vy - y0)) * 0.5); });
        b.add(CYL(0.72, 6), T(px, y0 + h, pz, rad * 0.94, rad * 0.2, rad * 0.94, -rot + Math.PI / 6), shade(base, tone * 1.28));       // bevelled cap
      }
    };
    for (let i = 0; i < 46; i++) cluster((r() < 0.5 ? -1 : 1) * (8.5 + r() * 60), -8 - r() * 200, 0.9 + r() * 1.6);
    cluster(-7.3, -5.4, 1.5); cluster(7.8, -6.8, 1.7);
    const vents = [[-12, -22], [14, -34], [-20, -58], [11, -70], [-9, -96]];
    vents.forEach(v => { b.add(CYL(0.5, 8), T(v[0], -0.13, v[1], 1.5, 1.1, 1.5), 0x4a4050); b.add(CYL(1, 8), T(v[0], 0.9, v[1], 0.74, 0.1, 0.74), 0xff9a3a); });
    w.commit(b, { cast: true });
    vents.forEach((v, i) => w.points({ n: 16, keep: true, box: [v[0] - 0.9, v[0] + 1.6, 1.2, 17, v[1] - 0.9, v[1] + 0.9], cols: [0x9a6274, 0x8a566c, 0xb47a7c], size: 3.4 + (i % 2) * 0.8, soft: 0.42, vel: [0.3, 1.3, 0], sway: 0.3, name: 'Fumarole' }));
    w.points({ n: 320, box: [-30, 30, 0, 9, -60, -3], cols: [0xffb04a, 0xff7a2a, 0xffe08a], size: 0.05, vel: [0.3, 1.4, 0], sway: 0.6, name: 'Embers' });
    w.platform(0x5a5266, 0x3a3446);
    return w.done();
  }

  // 11 — AURORA APEX (finale)
  function apex(scene, opt) {
    const w = makeWorld(scene, opt, { seed: 121, accent: 0xb18cff, sky: [0x2c3296, 0x7c72e2, 0xffc8ea], aurora: 1.1, aurA: 0x66ffc0, aurB: 0xd070ff, stars: 0.9, sun: 0xfff0f8, sunDir: [-0.3, 0.09, -1], sunSize: 2.4, fogNear: 60, fogFar: 2700, light: { sky: 0xeee8ff, ground: 0xc0b8e8, hemi: 0.82, key: 0xffe0f0, dir: 0.38 } });
    const r = w.rnd;
    const hF = (x, z) => { const ax = Math.abs(x), n = fbm(x * 0.04, z * 0.04, 4); return -sstep(9, 44, ax) * (30 + n * 16) - sstep(64, 140, -z) * 36 - sstep(4, 30, z) * 30 + (n - 0.5) * 1.6 * edge(x, 6, 12) - 0.12; };
    const cF = (x, z, h) => { let c = mix3(C(0xf6f4ff), C(0xdcd8f8), fbm(x * 0.1, z * 0.1, 3)); if (h < -5) c = mix3(c, C(0x8a84b8), sstep(-5, -16, h)); return c; };
    w.terrain(190, w.saver ? 90 : 150, 0, -50, hF, cF);
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(9000, 9000).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xeadff8 })); sea.position.y = -34; sea.name = 'CloudSea'; w.add(sea);
    w.ring(1300, { seed: 28, h: 240, y0: -40, top: 0x7f7ac8, bot: 0xd0c4f0, snow: 0xffffff, jag: 0.25 }); w.ring(2100, { seed: 33, h: 340, y0: -40, top: 0xa59ce0, bot: 0xe6d6f6, snow: 0xffffff, jag: 0.2 });
    const far = new Builder();
    for (let i = 0; i < 90; i++) { const a = r() * TAU, rad = 90 + r() * 900, s = 22 + r() * 60; far.add(ICO(1), T(Math.sin(a) * rad, -34 + s * 0.12, -Math.cos(a) * rad, s * 1.5, s * 0.34, s, r() * TAU), shade(C(0xf6eeff), 0.93 + r() * 0.07)); }
    w.commit(far, { prop: false, name: 'Clouds' });
    const b = new Builder(), ice = [0x9fe8ff, 0xc6a8ff, 0xf0c8ff, 0x8fb8ff, 0xd8f4ff];
    const crystal = (x, z, s) => { const y = hF(x, z); for (let k = 0; k < 4; k++) { const hh = s * (2 + r() * 5), wd = s * (0.45 + r() * 0.5); b.add(OCT(), T(x + (r() - 0.5) * s * 2, y + hh * 0.42, z + (r() - 0.5) * s * 2, wd, hh, wd, r() * TAU, (r() - 0.5) * 0.5, (r() - 0.5) * 0.5), pick(r, ice)); } };
    for (let z = -6; z > -76; z -= 6.5) for (const d of [-1, 1]) crystal(d * (7.6 + r() * 3.2), z, 0.6 + r() * 0.8);
    crystal(-7.4, -5.4, 1.1); crystal(7.9, -6.6, 1.2);
    for (const d of [-1, 1]) { b.add(OCT(), T(d * 9.6, hF(d * 9.6, -36) + 8, -36, 1.5, 12, 1.5, 0.6), 0xc6a8ff); b.add(OCT(), T(d * 9.6, hF(d * 9.6, -36) + 8, -36, 2.3, 4, 2.3, 0.2), 0x9fe8ff); }
    for (let i = 0; i < 24; i++) { const x = (r() < 0.5 ? -1 : 1) * (4.5 + r() * 4), z = -5 - r() * 60; rock(b, x, hF(x, z), z, 0.3 + r() * 0.5, r, 0xe8e6fa); }
    w.commit(b, { cast: true });
    w.points({ n: 420, box: [-20, 20, 0, 14, -50, 2], cols: [0xffffff, 0xd8c8ff, 0xa8f0ff], size: 0.065, vel: [0.2, -0.3, 0], sway: 0.5, name: 'Sparkle' });
    w.platform(0xe4e0f8, 0xa8a0d0);
    return w.done();
  }

  /* ------------------------------------------------------------- registry */
  const WORLDS = [hanami, meadow, longPath, auroraLake, terrace, saltMirror, fuji, redMesa, neon, obsidian, apex];
  // sky = [top, mid, horizon]; ground = dominant ground colours; grade = per-stage colour grade (tint, saturation, vignette)
  const META = [
    { name: 'HANAMI GARDEN', perch: [9, 10],  sub: 'sakura morning',               accent: 0xff7eb6, sky: [0x6db4ff, 0xbfe1ff, 0xffe6ee], ground: [0x86cc62, 0xead9ae], grade: { t: [1.02, 1.0, 1.0],  sat: 1.04, vig: 0.16 } },
    { name: 'GOLDEN MEADOW', perch: [8, -10],  sub: 'the old well at golden hour',  accent: 0xffc24a, sky: [0x7ab2ee, 0xffdfae, 0xffecc2], ground: [0xc9ca5a, 0xcdb27a], grade: { t: [1.03, 1.0, 0.96], sat: 1.05, vig: 0.16 } },
    { name: 'LONG PATH', perch: [12, 8],      sub: 'through the green',            accent: 0x7fe07a, sky: [0x4f9ef0, 0xa9d8ff, 0xe4f6ff], ground: [0x62b64b, 0xcfae7c], grade: { t: [1.0, 1.02, 0.99], sat: 1.05, vig: 0.16 } },
    { name: 'AURORA LAKE', perch: [8, -12],    sub: 'ice, cabin, northern lights',  accent: 0x5cf2c8, sky: [0x16296e, 0x2a7a9c, 0xb4ecdc], ground: [0xe8effc, 0xc4e2f4], grade: { t: [0.99, 1.0, 1.03], sat: 1.04, vig: 0.16 } },
    { name: 'TERRACE VALLEY', perch: [10, 12], sub: 'steps of water and rice',      accent: 0x9be35a, sky: [0x3f9ee8, 0xa6dcf2, 0xf6f2d6], ground: [0xa4d67c, 0xd6c69a], grade: { t: [1.0, 1.02, 0.99], sat: 1.06, vig: 0.16 } },
    { name: 'SALT MIRROR', perch: [7, -8],    sub: 'sky underfoot',                accent: 0x7fc8ff, sky: [0x79a4f2, 0xf6c6da, 0xffe9cc], ground: [0xf0e4e8, 0xe4e6f0], grade: { t: [1.01, 1.0, 1.01], sat: 1.03, vig: 0.16 } },
    { name: 'FUJI MOUNTAIN', perch: [9, -10],  sub: 'the mountain in bloom',        accent: 0xff9fc6, sky: [0x2f7fe8, 0x8cc4ff, 0xdff0ff], ground: [0x6ec45b, 0xe6d8b4], grade: { t: [1.01, 1.0, 1.01], sat: 1.05, vig: 0.16 } },
    { name: 'RED MESA', perch: [9, 12],       sub: 'sandstone and sun',            accent: 0xff7a3d, sky: [0x4a9fee, 0xb9dcf6, 0xffe4c0], ground: [0xe1995f, 0xf0bf8a], grade: { t: [1.03, 1.0, 0.97], sat: 1.05, vig: 0.16 } },
    { name: 'NEON MERIDIAN', perch: [14, 0],  sub: 'the full mix',                 accent: 0x33e6ff, sky: [0x4c62d8, 0xcc80dc, 0xffc0a0], ground: [0x767cae, 0xa4acd2], grade: { t: [1.0, 0.99, 1.04], sat: 1.08, vig: 0.16 } },
    { name: 'OBSIDIAN FIELD', perch: [8, 10], sub: 'fire under glass',             accent: 0xff8a2a, sky: [0x5a4686, 0xcc5e58, 0xffac58], ground: [0x5d546a, 0xff4a22], grade: { t: [1.04, 0.99, 0.96], sat: 1.06, vig: 0.16 } },
    { name: 'AURORA APEX', perch: [6, -8],    sub: 'the finale',                   accent: 0xb18cff, sky: [0x2c3296, 0x7c72e2, 0xffc8ea], ground: [0xeceafc, 0xeadff8], grade: { t: [1.0, 0.99, 1.04], sat: 1.06, vig: 0.16 } }
  ];

  root.GameEnvironments = {
    count: WORLDS.length, META, SKY_RADIUS: 7000,
    build(index, scene, opt) { const i = ((index % WORLDS.length) + WORLDS.length) % WORLDS.length; const env = WORLDS[i](scene, opt || {}); env.index = i; env.meta = META[i]; return env; },
    _internals: { Builder, fbm, mulberry32 }
  };
})(typeof window !== 'undefined' ? window : globalThis);
