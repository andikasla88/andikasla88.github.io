/* post.js — opt-in glow pipeline for FABLE PULSEFIST (and the showcase).
 * Only used when GLOW > 0. At GLOW 0 the game never calls into this file: the scene
 * renders straight to the canvas with the renderer's own MSAA.
 * Two-tier bloom, ACES, grade, vignette, light shafts toward the key light,
 * anamorphic streak, impact ripple and hit flash — all scaled by one GLOW knob.
 */
(function (root) {
  'use strict';
  const THREE = root.THREE;
  const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const FS_BRIGHT = 'uniform sampler2D tMap; uniform float uThresh; varying vec2 vUv;\nvoid main(){ vec3 c = texture2D(tMap, vUv).rgb; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); float k = smoothstep(uThresh, 1.0, l); gl_FragColor = vec4(c * k * k, 1.0); }';
  const FS_BLUR = 'uniform sampler2D tMap; uniform vec2 uDir; varying vec2 vUv;\nvoid main(){ vec3 c = texture2D(tMap, vUv).rgb * 0.227027;\n c += (texture2D(tMap, vUv + uDir*1.3846).rgb + texture2D(tMap, vUv - uDir*1.3846).rgb) * 0.316216;\n c += (texture2D(tMap, vUv + uDir*3.2308).rgb + texture2D(tMap, vUv - uDir*3.2308).rgb) * 0.070270;\n gl_FragColor = vec4(c, 1.0); }';
  const FS_SHAFT = 'uniform sampler2D tMap; uniform vec2 uSun; varying vec2 vUv;\nvoid main(){ vec2 d = (uSun - vUv) / 24.0; vec2 p = vUv; vec3 c = vec3(0.0); float w = 1.0;\n for (int i = 0; i < 24; i++){ c += texture2D(tMap, p).rgb * w; w *= 0.94; p += d; }\n gl_FragColor = vec4(c / 14.0, 1.0); }';
  const FS_COMP = [
    'uniform sampler2D tScene, tBloomA, tBloomB, tStreak, tShaft;',
    'uniform float uGlow, uSat, uVig, uShaft, uFlash, uAspect; uniform vec3 uTint, uFlashCol; uniform vec4 uRip[4];',
    'varying vec2 vUv;',
    'vec3 aces(vec3 x){ return clamp((x*(2.51*x+0.03))/(x*(2.43*x+0.59)+0.14), 0.0, 1.0); }',
    'void main(){',
    '  vec2 uv = vUv;',
    '  for (int i = 0; i < 4; i++){ vec4 r = uRip[i]; if (r.w > 0.0){ vec2 d = uv - r.xy; d.x *= uAspect; float L = length(d) + 1e-4; float ph = L - r.z; uv += (d / L) * sin(ph * 46.0) * exp(-abs(ph) * 16.0) * 0.012 * r.w; } }',
    '  vec3 c = texture2D(tScene, uv).rgb;',
    '  vec3 g = texture2D(tBloomA, uv).rgb * 0.4 + texture2D(tBloomB, uv).rgb * 0.5 + texture2D(tStreak, uv).rgb * 0.25 + texture2D(tShaft, uv).rgb * uShaft * 0.3;',
    '  c += g * uGlow * 0.5;',
    '  c = mix(c, aces(c * 1.12), uGlow * 0.45);',
    '  c *= uTint; float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, uSat);',
    '  vec2 q = vUv - 0.5; float e = dot(q, q);',
    '  c *= 1.0 - uVig * smoothstep(0.12, 0.55, e);',
    '  c += uFlashCol * uFlash * uGlow * smoothstep(0.1, 0.5, e);',
    '  gl_FragColor = vec4(c, 1.0);',
    '}'].join('\n');

  function create(renderer) {
    const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null); quad.frustumCulled = false;
    const scn = new THREE.Scene(); scn.add(quad);
    const mk = (fs, u) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: fs, uniforms: u, depthTest: false, depthWrite: false });
    const mBright = mk(FS_BRIGHT, { tMap: { value: null }, uThresh: { value: 0.8 } });
    const mBlur = mk(FS_BLUR, { tMap: { value: null }, uDir: { value: new THREE.Vector2() } });
    const mShaft = mk(FS_SHAFT, { tMap: { value: null }, uSun: { value: new THREE.Vector2(0.5, 0.7) } });
    const rip = [new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4(), new THREE.Vector4()];
    const mComp = mk(FS_COMP, {
      tScene: { value: null }, tBloomA: { value: null }, tBloomB: { value: null }, tStreak: { value: null }, tShaft: { value: null },
      uGlow: { value: 0 }, uSat: { value: 1 }, uVig: { value: 0.16 }, uShaft: { value: 0 }, uFlash: { value: 0 }, uAspect: { value: 1.78 },
      uTint: { value: new THREE.Vector3(1, 1, 1) }, uFlashCol: { value: new THREE.Color(0xffffff) }, uRip: { value: rip }
    });
    const opt = { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, format: THREE.RGBAFormat };
    let rtScene = null, h1 = null, h2 = null, q1 = null, q2 = null, st = null, sh = null, W = 0, H = 0;
    const all = () => [rtScene, h1, h2, q1, q2, st, sh];

    function setSize(w, h) {
      w = Math.max(2, w | 0); h = Math.max(2, h | 0);
      if (w === W && h === H) return; W = w; H = h;
      all().forEach(r => r && r.dispose());
      const gl2 = renderer.capabilities && renderer.capabilities.isWebGL2 && THREE.WebGLMultisampleRenderTarget;
      rtScene = gl2 ? new THREE.WebGLMultisampleRenderTarget(w, h, opt) : new THREE.WebGLRenderTarget(w, h, opt);
      if (gl2) rtScene.samples = 4;
      rtScene.depthBuffer = true;
      const mkrt = (sx) => { const r = new THREE.WebGLRenderTarget(Math.max(2, w / sx | 0), Math.max(2, h / sx | 0), opt); r.depthBuffer = false; return r; };
      h1 = mkrt(2); h2 = mkrt(2); q1 = mkrt(4); q2 = mkrt(4); st = mkrt(4); sh = mkrt(4);
      mComp.uniforms.uAspect.value = w / h;
    }
    function pass(mat, target) { quad.material = mat; renderer.setRenderTarget(target); renderer.render(scn, cam); }
    function blur(src, tmp, dst, dx, dy) {
      mBlur.uniforms.tMap.value = src.texture; mBlur.uniforms.uDir.value.set(dx / src.width, 0); pass(mBlur, tmp);
      mBlur.uniforms.tMap.value = tmp.texture; mBlur.uniforms.uDir.value.set(0, dy / src.height); pass(mBlur, dst);
    }
    let flash = 0;
    return {
      setSize,
      ripple(x, y, strength) { let j = 0; for (let i = 1; i < 4; i++) if (rip[i].w < rip[j].w) j = i; rip[j].set(x, y, 0, strength); },
      flash(hex, strength) { mComp.uniforms.uFlashCol.value.setHex(hex); flash = Math.max(flash, strength); },
      // o: { glow, grade:{t,sat,vig}, sun:{x,y,vis}, dt }
      render(scene, camera, o) {
        const dt = o.dt || 0.016;
        for (let i = 0; i < 4; i++) if (rip[i].w > 0) { rip[i].z += dt * 0.9; rip[i].w = Math.max(0, rip[i].w - dt * 1.9); }
        flash = Math.max(0, flash - dt * 3.2);
        const prevAuto = renderer.autoClear;
        renderer.setRenderTarget(rtScene); renderer.clear(); renderer.render(scene, camera);
        mBright.uniforms.tMap.value = rtScene.texture; pass(mBright, h1);
        blur(h1, h2, h1, 1.0, 1.0);
        mBlur.uniforms.tMap.value = h1.texture; mBlur.uniforms.uDir.value.set(0, 0); pass(mBlur, q1);
        blur(q1, q2, q1, 1.6, 1.6);
        mBlur.uniforms.tMap.value = q1.texture; mBlur.uniforms.uDir.value.set(3.2 / q1.width, 0); pass(mBlur, q2);
        mBlur.uniforms.tMap.value = q2.texture; mBlur.uniforms.uDir.value.set(6.4 / q1.width, 0); pass(mBlur, st);
        const sun = o.sun || { x: 0.5, y: 0.7, vis: 0 };
        mShaft.uniforms.tMap.value = h1.texture; mShaft.uniforms.uSun.value.set(sun.x, sun.y); pass(mShaft, sh);
        const u = mComp.uniforms, g = o.grade || {};
        u.tScene.value = rtScene.texture; u.tBloomA.value = h1.texture; u.tBloomB.value = q1.texture; u.tStreak.value = st.texture; u.tShaft.value = sh.texture;
        u.uGlow.value = o.glow; u.uShaft.value = sun.vis || 0; u.uFlash.value = flash;
        const t = g.t || [1, 1, 1]; u.uTint.value.set(t[0], t[1], t[2]); u.uSat.value = g.sat == null ? 1 : g.sat; u.uVig.value = g.vig == null ? 0.16 : g.vig;
        pass(mComp, null);
        renderer.autoClear = prevAuto;
      },
      dispose() { all().forEach(r => r && r.dispose()); [mBright, mBlur, mShaft, mComp].forEach(m => m.dispose()); quad.geometry.dispose(); }
    };
  }
  root.PulsePost = { create };
})(typeof window !== 'undefined' ? window : globalThis);
