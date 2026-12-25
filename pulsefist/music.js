/* music.js — MusicEngine for FABLE PULSEFIST.
 * Fallback synth score (3 scores × 4 intensity tiers), all judgement SFX and the round bell.
 * No audio node is created until attach(ctx) is called (first click).
 */
(function (root) {
  'use strict';

  // Three synth scores. `key` is the MIDI root, `prog` the chord roots as minor-scale degrees.
  const STAGES = [
    { id: 'pulse',  name: 'Neon Pulse',   bpm: 112, bars: 38, key: 45, prog: [0, 5, 3, 4], wave: 'sawtooth' },
    { id: 'drive',  name: 'Night Drive',  bpm: 120, bars: 38, key: 43, prog: [0, 3, 6, 4], wave: 'square' },
    { id: 'summit', name: 'Summit Run',   bpm: 126, bars: 38, key: 47, prog: [0, 6, 5, 4], wave: 'sawtooth' }
  ];

  // 16-step strings. Drums: x hit, X accent, . rest.  Tonal: digit = chord/scale step, . rest.
  const PATTERNS = [
    [ // pulse
      { kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '................', shaker: '................', bass: '0.......0.......', arp: '................', lead: '................' },
      { kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', shaker: '................', bass: '0..0....0..0..2.', arp: '0...2...1...2...', lead: '................' },
      { kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', shaker: '..x...x...x...x.', bass: '0.00..0.0.00.2.3', arp: '0.2.1.2.3.2.1.2.', lead: '0.......2...1...' },
      { kick: 'x...x..xx...x.x.', hat: 'x.xxx.xxx.xxx.xx', clap: '....X.......X..x', shaker: 'xxxxxxxxxxxxxxxx', bass: '0.00.0.20.00.2.3', arp: '0213021302130213', lead: '0...2.1...4.2.1.' }
    ],
    [ // drive
      { kick: 'x.......x.......', hat: '....x.......x...', clap: '................', shaker: '................', bass: '0...........0...', arp: '................', lead: '................' },
      { kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', shaker: '................', bass: '0.0...0.0.0...2.', arp: '0..2..1.0..2..1.', lead: '................' },
      { kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', shaker: '.x.x.x.x.x.x.x.x', bass: '0.0.0.2.0.0.0.3.', arp: '0.2.3.2.0.2.3.2.', lead: '4...2...1...0...' },
      { kick: 'x..xx...x..xx.x.', hat: 'xxx.xxx.xxx.xxxx', clap: '....X.......X.x.', shaker: 'xxxxxxxxxxxxxxxx', bass: '0.0.0.230.0.0.32', arp: '0232023202320232', lead: '4.2.1...4.2.5.4.' }
    ],
    [ // summit
      { kick: 'x...x...x...x...', hat: '................', clap: '................', shaker: '..x...x...x...x.', bass: '0...............', arp: '0.......2.......', lead: '................' },
      { kick: 'x...x...x...x...', hat: '..x...x...x...x.', clap: '....x.......x...', shaker: '................', bass: '0...0...0...2...', arp: '0.1.2.1.0.1.2.1.', lead: '................' },
      { kick: 'x...x...x...x...', hat: 'x.x.x.x.x.x.x.x.', clap: '....x.......x...', shaker: '..x...x...x...x.', bass: '0.0.2.0.0.0.2.3.', arp: '0.1.2.3.2.1.2.3.', lead: '2.......4...5...' },
      { kick: 'x...x.x.x...x.xx', hat: 'x.xxx.xxx.xxx.xx', clap: '....X.......X...', shaker: 'xxxxxxxxxxxxxxxx', bass: '0.0.2.0.0.3.2.3.', arp: '0123210101232101', lead: '2...4.5...4.2.1.' }
    ]
  ];

  const MINOR = [0, 2, 3, 5, 7, 8, 10];
  const midiHz = m => 440 * Math.pow(2, (m - 69) / 12);
  function degree(key, d) { const o = Math.floor(d / 7), i = ((d % 7) + 7) % 7; return key + o * 12 + MINOR[i]; }

  class MusicEngine {
    constructor() { this.ctx = null; this.playing = false; this.timer = null; this.volume = 0.8; }

    attach(ctx, dest) {
      if (this.ctx) return;
      this.ctx = ctx;
      this.master = ctx.createGain(); this.master.gain.value = 1;
      // glue: everything passes a gentle compressor, so hits sit on top of the music without clipping
      const glue = ctx.createDynamicsCompressor(); glue.threshold.value = -16; glue.knee.value = 12; glue.ratio.value = 3.5; glue.attack.value = 0.004; glue.release.value = 0.16;
      // punches skip that compressor (it would squash them and hold them back a few ms) and meet the music at a soft ceiling, so loud never turns into crackle
      const pre = ctx.createGain(), roof = ctx.createWaveShaper(), cv = new Float32Array(4097); pre.gain.value = 0.5;
      for (let k = 0; k < 4097; k++) { const x = (k / 2048 - 1) * 2, a = Math.abs(x); cv[k] = Math.sign(x) * (a < 0.72 ? a : 0.72 + 0.26 * Math.tanh((a - 0.72) / 0.26)); } roof.curve = cv;
      pre.connect(roof); roof.connect(dest || ctx.destination); this.master.connect(glue); glue.connect(pre);
      this.punchVol = 1; this.crowdOn = true; this.hitBus = ctx.createGain(); this.hitBus.gain.value = 1; this.hitBus.connect(pre);
      this.crowdBus = ctx.createGain(); this.crowdBus.gain.value = 1.3; this.crowdBus.connect(pre); this.smp = {}; this._last = {};
      // a short bright room, generated: SFX and the synth's upper voices send into it for depth
      this.verb = ctx.createConvolver(); this.verb.buffer = this._impulse(1.7, 2.6); this.verbRet = ctx.createGain(); this.verbRet.gain.value = 0.32;
      const vHP = ctx.createBiquadFilter(); vHP.type = 'highpass'; vHP.frequency.value = 280; this.verbIn = ctx.createGain(); this.verbIn.connect(vHP); vHP.connect(this.verb); this.verb.connect(this.verbRet); this.verbRet.connect(this.master);
      this.musicBus = ctx.createGain(); this.musicBus.gain.value = 0.0; this.duck = ctx.createGain(); this.musicBus.connect(this.duck); this.duck.connect(this.master);     // the kick ducks the rest of the score a touch
      this.sfxBus = ctx.createGain(); this.sfxBus.gain.value = 1.4; this.sfxBus.connect(this.master);
      const n = ctx.sampleRate, buf = ctx.createBuffer(1, n, n), d = buf.getChannelData(0);
      for (let i = 0; i < n; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
    }

    /* ---- score playback ------------------------------------------------ */
    // opts: { bpm, t0 (audio time of beat 0), tierFn(bar) -> 0..3 or -1 for silence, gain }
    play(scoreIdx, opts) {
      if (!this.ctx) return;
      this.stop(0.05);
      this.score = STAGES[scoreIdx % STAGES.length]; this.pat = PATTERNS[scoreIdx % PATTERNS.length];
      this.bpm = opts.bpm || this.score.bpm; this.t0 = opts.t0; this.tierFn = opts.tierFn || (() => 1);
      const stepDur = 60 / this.bpm / 4;
      this.step = Math.max(-16, Math.ceil((this.ctx.currentTime + 0.03 - this.t0) / stepDur));
      this.playing = true;
      const g = this.musicBus.gain, now = this.ctx.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime((opts.gain == null ? 0.5 : opts.gain) * this.volume, now + 0.25);
      this.timer = setInterval(() => this._tick(), 25); this._tick();
    }
    retime(t0) { this.t0 = t0; }
    stop(fade) {
      if (this.timer) { clearInterval(this.timer); this.timer = null; }
      this.playing = false;
      if (!this.ctx) return;
      const g = this.musicBus.gain, now = this.ctx.currentTime;
      g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); g.linearRampToValueAtTime(0, now + (fade == null ? 0.6 : fade));
    }
    _crowdLevel() { return this.playing ? 0.85 : 1.3; }      // your own songs are mastered louder than the built-in score, so the crowd has to shout louder over them
    setPunch(v) { this.punchVol = v; }
    setCrowd(on) { this.crowdOn = !!on; if (this.crowdBus) this.crowdBus.gain.setTargetAtTime(on ? this._crowdLevel() : 0, this.ctx.currentTime, 0.03); }
    setVolume(v) { this.volume = v; if (this.ctx && this.playing) this.musicBus.gain.setTargetAtTime(0.5 * v, this.ctx.currentTime, 0.05); if (this.ctx) this.sfxBus.gain.value = 1.4 * Math.min(1, v + 0.25); }

    _tick() {
      if (!this.playing || this.ctx.state !== 'running') return;
      const stepDur = 60 / this.bpm / 4, horizon = this.ctx.currentTime + 0.16;
      let guard = 0;
      while (this.t0 + this.step * stepDur < horizon && guard++ < 64) {
        const when = this.t0 + this.step * stepDur;
        if (when >= this.ctx.currentTime - 0.02) this._step(this.step, when, stepDur);
        this.step++;
      }
    }
    _step(step, when, stepDur) {
      const bar = Math.floor(step / 16), s = ((step % 16) + 16) % 16;
      const tier = this.tierFn(bar);
      if (tier < 0) return;
      const P = this.pat[Math.max(0, Math.min(3, tier))], sc = this.score;
      const chord = sc.prog[((bar % sc.prog.length) + sc.prog.length) % sc.prog.length];
      const k = P.kick[s], h = P.hat[s], c = P.clap[s], sh = P.shaker[s], b = P.bass[s], a = P.arp[s], l = P.lead[s];
      if (k !== '.') this._kick(when, k === 'X' ? 1 : 0.85);
      if (h !== '.') this._hat(when, 0.16, 0.035);
      if (c !== '.') this._clap(when, c === 'X' ? 0.4 : 0.3);
      if (sh !== '.') this._hat(when, 0.05, 0.02);
      if (b !== '.') { const hz = midiHz(degree(sc.key - 12, chord + [0, 2, 4, 7][+b % 4])); this._tone(hz, when, stepDur * 1.7, 'sawtooth', 0.22, 520); this._tone(hz / 2, when, stepDur * 1.9, 'sine', 0.16, 300); }      // bass with a sine sub
      if (a !== '.') this._tone(midiHz(degree(sc.key + 12, chord + [0, 2, 4, 7][+a % 4])), when, stepDur * 0.9, 'triangle', 0.11, 3000, null, s % 2 ? 0.45 : -0.45, 0.35);      // arp ping-pongs across the stereo field
      if (l !== '.') this._tone(midiHz(degree(sc.key + 12, chord + (+l))), when, stepDur * 2.6, sc.wave, 0.08, 2200, null, 0, 0.45, 9);
    }

    _impulse(sec, decay) {
      const c = this.ctx, n = Math.floor(c.sampleRate * sec), b = c.createBuffer(2, n, c.sampleRate);
      for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (i < c.sampleRate * 0.012 ? i / (c.sampleRate * 0.012) : 1); } }
      return b;
    }
    _out(bus, pan, send) {           // a node chain end: optional stereo position and reverb send
      const c = this.ctx, g = c.createGain(); let last = g;
      if (pan && c.createStereoPanner) { const p = c.createStereoPanner(); p.pan.value = Math.max(-1, Math.min(1, pan)); g.connect(p); last = p; }
      last.connect(bus); if (send) { const sg = c.createGain(); sg.gain.value = send; last.connect(sg); sg.connect(this.verbIn); }
      return g;
    }
    /* ---- voices ---------------------------------------------------------- */
    _env(g, when, peak, dur, atk) {
      g.gain.setValueAtTime(0.0001, when); g.gain.linearRampToValueAtTime(peak, when + (atk || 0.004));
      g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    }
    _kick(when, v, bus) {
      const c = this.ctx, o = c.createOscillator(), g = c.createGain();
      o.frequency.setValueAtTime(170, when); o.frequency.exponentialRampToValueAtTime(46, when + 0.09); o.frequency.exponentialRampToValueAtTime(40, when + 0.3);
      this._env(g, when, 0.95 * v, 0.34); o.connect(g); g.connect(bus || this.musicBus); o.start(when); o.stop(when + 0.36);
      this._noise(when, 0.012, 'highpass', 3500, 0.7, 0.18 * v, bus || this.musicBus);                              // beater click
      if (!bus) { const d = this.duck.gain; d.cancelScheduledValues(when); d.setValueAtTime(0.72, when); d.linearRampToValueAtTime(1, when + 0.16); }
    }
    _noise(when, dur, type, freq, q, v, bus, pan, send, sweep) {
      const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
      s.buffer = this.noise; f.type = type; f.frequency.setValueAtTime(freq, when); f.Q.value = q || 0.7;
      if (sweep) f.frequency.exponentialRampToValueAtTime(sweep, when + dur);
      this._env(g, when, v, dur, 0.002); s.connect(f); f.connect(g); g.connect((pan || send) ? this._out(bus || this.musicBus, pan, send) : (bus || this.musicBus));
      s.start(when, Math.random() * 0.5, dur + 0.05);
    }
    _hat(when, v, dur) { this._noise(when, dur, 'highpass', 7200, 0.7, v, null, (Math.random() - 0.5) * 0.5); }
    _clap(when, v) { for (let i = 0; i < 3; i++) this._noise(when + i * 0.011, 0.09, 'bandpass', 1500, 1.2, v * (i === 2 ? 1 : 0.6), null, 0, i === 2 ? 0.5 : 0); }
    _tone(hz, when, dur, wave, v, cutoff, bus, pan, send, detune) {
      const c = this.ctx, f = c.createBiquadFilter(), g = c.createGain(), oscs = [];
      for (const dt of detune ? [-detune, detune] : [0]) { const o = c.createOscillator(); o.type = wave; o.frequency.value = hz; o.detune.value = dt; o.connect(f); oscs.push(o); }      // detuned pair: a wider, less buzzy voice
      f.type = 'lowpass'; f.frequency.setValueAtTime(cutoff * 1.6, when); f.frequency.exponentialRampToValueAtTime(cutoff * 0.7, when + dur); f.Q.value = 0.8;
      this._env(g, when, detune ? v * 0.7 : v, dur, 0.006); f.connect(g); g.connect((pan || send) ? this._out(bus || this.musicBus, pan, send) : (bus || this.musicBus));
      for (const o of oscs) { o.start(when); o.stop(when + dur + 0.03); }
    }

    /* ---- SFX (used whether a track or the synth is playing) ---------------- */
    // The swing: a band of air sweeping past, panned to the hand that threw it. Every detected punch makes one.
    sfxWhoosh(speed, hand) {
      if (!this.ctx) return; const t = this.ctx.currentTime, v = Math.min(1, 0.35 + 0.18 * (speed || 2)), pan = hand === 'L' ? -0.45 : hand === 'R' ? 0.45 : 0;
      this._noise(t, 0.11, 'bandpass', 700, 1.1, 1.4 * v, this.sfxBus, pan, 0.02, 3200);
      this._noise(t, 0.08, 'highpass', 3200, 0.8, 0.3 * v, this.sfxBus, pan * 1.3, 0);
    }
    // The impact: a glove-on-pad smack made of filtered noise (slap, thwack, pad pop, body thud, crack), pushed through a soft clipper so it
    // hits hard, with a short room slap behind it and the music ducking out of its way; then a quiet bright ping that climbs with the combo.
    _drive() {
      if (this._drv) return this._drv; const c = this.ctx, ws = c.createWaveShaper(), n = 1024, cv = new Float32Array(n);
      for (let k = 0; k < n; k++) { const x = k / (n - 1) * 2 - 1; cv[k] = Math.tanh(2.6 * x) / Math.tanh(2.6); } ws.curve = cv; ws.oversample = '2x';
      const g = c.createGain(); g.gain.value = 0.95; ws.connect(g); g.connect(this.sfxBus); return (this._drv = ws);
    }
    // Recorded hits (punches.js). Decoding takes a moment after the first click; until then, and if it fails, _hitSynth plays instead.
    loadSamples(set) {
      if (!this.ctx || !set) return; this.want = Object.keys(set).length;
      Object.keys(set).forEach(k => { try { const bin = atob(set[k]), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); this.ctx.decodeAudioData(u.buffer, b => { this.smp[k] = b; }, () => {}); } catch (e) { /* the built-in hit stays */ } });
    }
    _play(name, when, gain, rate, pan, bus, send) {
      const b = this.smp[name]; if (!b) return null; const c = this.ctx, s = c.createBufferSource(), g = c.createGain(); s.buffer = b; s.playbackRate.value = rate || 1; g.gain.value = gain; s.connect(g); g.connect(this._out(bus, pan, send)); s.start(Math.max(when, c.currentTime)); return s;
    }
    _dip(t, to, back) { if (!this.duck) return; const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(to, t); d.setValueAtTime(to, t + back * 0.3); d.linearRampToValueAtTime(1, t + back); }      // the music steps back for the hit
    // o: { hand, type, combo, move }
    sfxHit(judge, o) {
      if (!this.ctx) return;
      o = o || {}; const c = this.ctx, t = c.currentTime, L = o.hand === 'L', pan = L ? -0.3 : o.hand === 'R' ? 0.3 : 0, combo = o.combo || 0, pw = { PERFECT: 1, GREAT: 0.9, GOOD: 0.78, SLOPPY: 0.58 }[judge] || 0.78;
      if (o.move) { this.sfxWhoosh(3, null); this._ping(judge, combo, t, 0, 1.5); return; }                                      // a duck, block or step: air and a ping, no glove
      const type = o.type === 'hook' || o.type === 'upper' ? o.type : 'straight'; if (!this.smp[type + '0']) return this._hitSynth(judge, o);
      let i = (Math.random() * 3) | 0; if (i === this._last[type] || !this.smp[type + i]) i = (i + 1) % 3; if (!this.smp[type + i]) i = 0; this._last[type] = i;      // three takes of each punch, never the same one twice running
      const wind = combo ? ((combo - 1) % 10) * 0.009 : 0, rate = (L ? 0.965 : 1.03) * (0.98 + Math.random() * 0.04) * (1 + wind), heat = Math.min(1, combo / 40);      // left lands lower, right higher: one-two. Each run of ten winds up a little
      this._play(type + i, t, 1.25 * pw * this.punchVol, rate, pan, this.hitBus, 0.05 + 0.16 * heat);                             // the longer the streak, the bigger the hall
      if (judge === 'PERFECT' || heat > 0.5) this._noise(t, 0.016, 'highpass', 4200, 0.7, (0.22 + 0.2 * heat) * this.punchVol, this.hitBus, pan, 0.1);      // extra crack on a clean one
      this._dip(t, 0.45, 0.17); this._ping(judge, combo, t, pan, 1);
    }
    // a bright zap that climbs a five-note ladder as the streak grows, with a sparkle on PERFECT
    _ping(judge, combo, t, pan, k) {
      const c = this.ctx, B = this.sfxBus, step = [0, 2, 4, 7, 9][combo % 5], f = ({ PERFECT: 1568, GREAT: 1318.5, GOOD: 1046.5, SLOPPY: 784 }[judge] || 1046.5) * Math.pow(2, step / 12) * (combo >= 20 ? 1.5 : 1) * 0.75;
      const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
      car.type = 'sine'; car.frequency.setValueAtTime(f * 0.5, t); car.frequency.exponentialRampToValueAtTime(f, t + 0.05); mod.frequency.value = f * 1.41; mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.22);
      mod.connect(mg); mg.connect(car.frequency); this._env(g, t + 0.035, 0.065 * k, 0.18, 0.004); car.connect(g); g.connect(this._out(B, pan, 0.55)); car.start(t); mod.start(t); car.stop(t + 0.34); mod.stop(t + 0.34);
      if (judge === 'PERFECT') { this._tone(f * 2, t + 0.05, 0.32, 'sine', 0.07, 12000, B, -pan, 0.6); this._noise(t + 0.03, 0.22, 'highpass', 7500, 0.6, 0.08, B, -pan * 0.5, 0.5); }
    }
    // Streak milestones. The hit itself becomes a finisher, and the crowd answers on the next beat. next = audio time of that beat, spb = seconds per beat.
    // 5: HEY!   every 10: HEY! HEY! / YEAH! / LET'S GO!   every 25: the big one, with a roar
    // plain: mitt work. The gym calls out, quieter, and the punch keeps its own sound.
    sfxStreak(combo, next, spb, plain) {
      if (!this.ctx || !(combo === 5 || combo % 10 === 0 || combo % 25 === 0)) return false;
      const t = this.ctx.currentTime, big = combo % 25 === 0, C = this.crowdBus, lead = { hey0: 0.07, hey1: 0.07, yeah: 0.07, go: 0.09 }, say = (n, at, g) => { while (at - lead[n] < t + 0.01) at += spb; this._play(n, at - lead[n], plain ? g * 0.6 : g, 1, 0, C, 0); };
      if (combo !== 5 && !plain) { this._play('slam', t, (big ? 0.95 : 0.5) * this.punchVol, big ? 1 : 1.12, 0, this.hitBus, 0.12); this._dip(t, big ? 0.3 : 0.4, big ? 0.45 : 0.28); this._stab(t, big); }
      if (!this.crowdOn) return false; C.gain.setTargetAtTime(this._crowdLevel(), t, 0.005);
      if (big) { this._play('roar', t + 0.04, plain ? 0.40 : 0.62, 1, 0, C, 0); if (combo % 50 === 0) say('go', next + spb, 0.6); }
      else if (combo === 5) say('hey0', next, 0.45);
      else { const k = (combo / 10) % 3; if (k === 1) { say('hey0', next, 0.55); say('hey1', Math.max(next, t + 0.08) + spb, 0.62); } else say(k === 2 ? 'yeah' : 'go', next, 0.62); }
      return true;
    }
    // the coach's own pads patting together or on your guard
    sfxPat(when, gain) { if (this.ctx && this.smp) this._play((this.smp.mstraight0 ? 'mstraight' : 'straight') + ((Math.random() * 3) | 0), when, (gain || 0.3) * this.punchVol, 1.16 + Math.random() * 0.08, 0, this.hitBus, 0.02); }
    // Mitt work: a glove sinking into a leather focus mitt. Its own recordings and nothing on top: no zap, no climbing pitch, no chord.
    // o: { hand, type, big: 0..1 (a power shot, or one that rocks the coach) }. The left hand (jab) lands a shade lighter than the right.
    sfxMitt(judge, o) {
      if (!this.ctx) return; const type = o.type === 'hook' || o.type === 'upper' ? o.type : 'straight', n = 'm' + type; if (!this.smp[n + '0']) return this.sfxHit(judge, o);
      const t = this.ctx.currentTime, L = o.hand === 'L', pan = L ? -0.22 : 0.22, pw = { PERFECT: 1, GREAT: 0.93, GOOD: 0.84, SLOPPY: 0.62 }[judge] || 0.84, big = o.big || 0;
      let i = (Math.random() * 3) | 0; if (i === this._last[n]) i = (i + 1) % 3; this._last[n] = i;
      this._play(n + i, t, (big ? 1.2 : 1.85) * pw * (L ? 0.94 : 1) * this.punchVol, (L ? 1.03 : 0.97) * (0.97 + Math.random() * 0.06), pan, this.hitBus, 0.015);
      if (big) this._play('mbig' + ((Math.random() * 2) | 0), t, (0.80 + 0.80 * big) * this.punchVol, 0.97 + Math.random() * 0.05, pan * 0.5, this.hitBus, 0.03);
      this._dip(t, big ? 0.32 : 0.5, big ? 0.38 : 0.16);
    }
    // under a hook: just the air. Behind a high guard: the coach's pad thudding on your gloves.
    sfxMittMove(kind) { if (!this.ctx) return; if (kind === 'roll') return this.sfxWhoosh(2.4, null); if (!this.smp.mupper0) return this.sfxWhoosh(3, null); this._play('mupper' + ((Math.random() * 3) | 0), this.ctx.currentTime, 0.7 * this.punchVol, 0.84 + Math.random() * 0.06, 0, this.hitBus, 0.02); }
    _stab(t, big) {      // a short bright chord in the key of the built-in score; with your own songs the key is unknown, so it stays out
      if (!this.playing || !this.score) return; const bar = Math.floor((t - this.t0) / (60 / this.bpm * 4)), p = this.score.prog, ch = p[((bar % p.length) + p.length) % p.length];
      [0, 4, 7].forEach((d, i) => this._tone(midiHz(degree(this.score.key + 24, ch + d)), t, big ? 0.5 : 0.3, 'sawtooth', big ? 0.12 : 0.09, 3400, this.sfxBus, (i - 1) * 0.5, 0.45, 8));
    }
    // Heavy bag: leather on packed sand, and the chain it hangs from. bag.js calls these from the physics, so what you hear is what the bag did.
    // o: { hand, type, pw 0.7..1.15, big 0..1, low }. when: the moment the glove lands, a few hundredths ahead, so it is never late.
    sfxBag(o, when) {
      if (!this.ctx) return; const type = o.type === 'hook' || o.type === 'upper' ? o.type : 'straight', n = 'b' + type; if (!this.smp[n + '0']) return this.sfxHit('GREAT', { hand: o.hand, type });
      const t = Math.max(this.ctx.currentTime, when || 0), L = o.hand === 'L', pan = (L ? -0.16 : 0.16) * (type === 'hook' ? 2 : 1), big = o.big || 0, pw = o.pw || 0.9, rate = (L ? 1.025 : 0.975) * (0.965 + Math.random() * 0.07) * (o.low ? 0.92 : 1);
      let i = (Math.random() * 3) | 0; if (i === this._last[n]) i = (i + 1) % 3; this._last[n] = i; this._play(n + i, t, (big ? 1.30 : 2.05 * pw * pw) * this.punchVol, rate, pan, this.hitBus, 0.02);
      if (big) this._play('bbig' + ((Math.random() * 2) | 0), t, (0.95 + 0.75 * big) * this.punchVol, 0.96 + Math.random() * 0.06, pan * 0.4, this.hitBus, 0.03); this._dip(t, big ? 0.35 : 0.55, big ? 0.40 : 0.18);
    }
    sfxChain(k, late) { if (!this.ctx) return; const t = this.ctx.currentTime; if (t - (this._chT || 0) < 0.09) return; this._chT = t; this._play('bchain' + ((Math.random() * 3) | 0), t + (late || 0), (0.18 + 0.62 * k) * this.punchVol, 0.90 + Math.random() * 0.18, (Math.random() - 0.5) * 0.3, this.hitBus, 0.05); }      // links knocking after a hit
    sfxClank(k) { if (!this.ctx) return; this._play('bclank' + ((Math.random() * 2) | 0), this.ctx.currentTime, (0.16 + 0.62 * k) * this.punchVol, 0.94 + Math.random() * 0.10, 0, this.hitBus, 0.05); }      // lifted, then dropped back on its chain
    sfxCreak(k, pan) { if (!this.ctx) return; this._play('bcreak' + ((Math.random() * 2) | 0), this.ctx.currentTime, (0.12 + 0.36 * k) * this.punchVol, 0.86 + Math.random() * 0.22, pan || 0, this.hitBus, 0.05); }      // the swivel at the far end of a swing
    sfxRoar(g) { if (this.ctx && this.crowdOn) this._play('roar', this.ctx.currentTime, g || 0.6, 1, 0, this.crowdBus, 0); }
    // the built-in hit, made of filtered noise: plays if the recordings are not ready
    _hitSynth(judge, o) {
      if (!this.ctx) return;
      o = o || {}; const c = this.ctx, t = c.currentTime + 0.001, B = this.sfxBus, D = this._drive(), pan = o.hand === 'L' ? -0.38 : o.hand === 'R' ? 0.38 : 0;
      const pw = { PERFECT: 1, GREAT: 0.9, GOOD: 0.78, SLOPPY: 0.6 }[judge] || 0.78, jit = 0.94 + Math.random() * 0.12, heavy = o.type === 'hook' || o.type === 'upper', hv = heavy ? 1.2 : 1;
      // A glove landing on a pad is noise, not a note: every layer here is filtered noise (a pitched drop is what makes a hit sound like a drum).
      this._noise(t, 0.010, 'highpass', 2000, 0.7, 1.6 * pw, B, pan, 0.03);                                              // the slap itself: a 10 ms snap of leather
      this._noise(t, 0.060, 'bandpass', 1450 * jit, 0.7, 1.5 * pw, D, 0, 0, 520);                                        // smack: the mid "thwack", falling as the glove sinks in
      this._noise(t, 0.045, 'bandpass', 360 * jit, 2.0, 1.9 * pw * hv, D);                                       // pad pop: the hollow knock of a mitt
      this._noise(t, heavy ? 0.13 : 0.095, 'lowpass', 200, 0.9, 5.2 * pw * hv, D, 0, 0, 120);                      // body thud: low noise, so it has weight without a pitch
      { const os = c.createOscillator(), g = c.createGain(); os.frequency.value = 72; this._env(g, t, 1.0 * pw * hv, 0.075, 0.002); os.connect(g); g.connect(D); os.start(t); os.stop(t + 0.1); }   // a 70 ms push of air under it — fixed pitch, too short to ring
      this._noise(t, 0.018, 'highpass', 5200, 0.7, 0.8 * pw, B, pan, 0.05);                                              // crack
      this._noise(t + 0.04, 0.11, 'bandpass', 850, 0.6, 0.07 * pw, B, -pan * 0.8, 0.25, 420);                             // a short slap off the room
      if (this.duck) { const d = this.duck.gain; d.cancelScheduledValues(t); d.setValueAtTime(0.62, t); d.linearRampToValueAtTime(1, t + 0.13); }                                      // the music steps back for the hit
      if (o.sample) { const sb = c.createBufferSource(), g = c.createGain(); sb.buffer = o.sample; sb.playbackRate.value = 0.9 * jit; g.gain.value = 0.3 * pw; sb.connect(g); g.connect(this._out(B, pan)); sb.start(t); }
      // tail: an FM ping, tuned to the grade — a little zap that says "good contact"
      // the tail climbs a five-note ladder as the combo builds, and jumps an octave from 20 hits: a streak sounds like a streak
      const step = [0, 2, 4, 7, 9][(o.combo || 0) % 5], f = ({ PERFECT: 1568, GREAT: 1318.5, GOOD: 1046.5, SLOPPY: 784 }[judge] || 1046.5) * Math.pow(2, step / 12) * ((o.combo || 0) >= 20 ? 1.5 : 1) * 0.75;
      { const car = c.createOscillator(), mod = c.createOscillator(), mg = c.createGain(), g = c.createGain();
        car.type = 'sine'; car.frequency.setValueAtTime(f * 0.5, t); car.frequency.exponentialRampToValueAtTime(f, t + 0.05); mod.frequency.value = f * 1.41; mg.gain.setValueAtTime(f * 1.2, t); mg.gain.exponentialRampToValueAtTime(1, t + 0.22);
        mod.connect(mg); mg.connect(car.frequency); this._env(g, t + 0.035, 0.065 * pw, 0.18, 0.004); car.connect(g); g.connect(this._out(B, pan, 0.55)); car.start(t); mod.start(t); car.stop(t + 0.34); mod.stop(t + 0.34); }
      if (judge === 'PERFECT') { this._tone(f * 2, t + 0.05, 0.32, 'sine', 0.07, 12000, B, -pan, 0.6); this._noise(t + 0.03, 0.22, 'highpass', 7500, 0.6, 0.08, B, -pan * 0.5, 0.5); }   // sparkle on a perfect
    }
    sfxMiss() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      this._noise(t, 0.3, 'lowpass', 900, 0.8, 0.18, this.sfxBus, 0, 0.15, 160);                    // a dull, deflating sweep
      this._tone(196, t, 0.26, 'triangle', 0.1, 700, this.sfxBus); this._tone(185, t + 0.06, 0.28, 'triangle', 0.08, 600, this.sfxBus);
    }
    sfxTick(final) { if (!this.ctx) return; this._tone(final ? 1320 : 880, this.ctx.currentTime, final ? 0.35 : 0.12, 'square', 0.1, 3000, this.sfxBus); }
    sfxStageClear() {
      if (!this.ctx) return; const t = this.ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5, 1318.5].forEach((f, i) => { this._tone(f, t + i * 0.09, 0.6, 'triangle', 0.16, 6000, this.sfxBus, (i - 2) * 0.3, 0.5, 6); this._tone(f * 2, t + i * 0.09, 0.4, 'sine', 0.05, 8000, this.sfxBus, (2 - i) * 0.3, 0.6); });
      this._noise(t + 0.45, 0.6, 'highpass', 5000, 0.5, 0.06, this.sfxBus);
    }
    bell(strikes) {
      if (!this.ctx) return; const t0 = this.ctx.currentTime;
      for (let s = 0; s < (strikes || 1); s++) {
        const t = t0 + s * 0.42;
        [[620, 0.3, 1.8], [932, 0.22, 1.4], [1250, 0.16, 1.1], [1876, 0.1, 0.8], [2510, 0.06, 0.5]].forEach(p => this._tone(p[0], t, p[2], 'sine', p[1] * 0.7, 9000, this.sfxBus, 0, 0.4));
        this._noise(t, 0.03, 'highpass', 3000, 0.7, 0.12, this.sfxBus);
      }
    }
    note(i) { // rising scale, for streak feedback
      if (!this.ctx) return; const maj = [0, 2, 4, 7, 9];
      const m = 72 + maj[i % 5] + 12 * Math.min(2, Math.floor(i / 5));
      this._tone(midiHz(m), this.ctx.currentTime, 0.22, 'triangle', 0.16, 6000, this.sfxBus);
    }
  }

  MusicEngine.STAGES = STAGES;
  MusicEngine.PATTERNS = PATTERNS;
  root.MusicEngine = MusicEngine;
})(typeof window !== 'undefined' ? window : globalThis);
