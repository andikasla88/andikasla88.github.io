/* beatfinder.js — finds a song's tempo, its first solid downbeat and how many bars of music follow, in the browser.
   The same method as tools/analyze_tracks.py, so a dropped-in song and an analysed one line up the same way:
   spectral-flux onsets (22.05 kHz mono, 1024 window, 256 hop) → autocorrelation for the tempo → a fine comb search for
   BPM (to 0.05) and beat phase → a low-band comb for the downbeat → the first bar of a solid section and the bars after it.
   PFBeat.analyse(samples, sampleRate) → { bpm, start (seconds), bars }.  Throws if the audio is too short or has no beat. */
(function (root) {
'use strict';
const SR = 22050, HOP = 256, WIN = 1024, HALF = WIN / 2;
const hann = new Float32Array(WIN); for (let i = 0; i < WIN; i++) hann[i] = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (WIN - 1));
const rev = new Uint16Array(WIN); for (let i = 0; i < WIN; i++) { let r = 0; for (let b = 0; b < 10; b++) r |= ((i >> b) & 1) << (9 - b); rev[i] = r; }
const cosT = new Float32Array(HALF), sinT = new Float32Array(HALF); for (let i = 0; i < HALF; i++) { cosT[i] = Math.cos(-2 * Math.PI * i / WIN); sinT[i] = Math.sin(-2 * Math.PI * i / WIN); }
function fft(re, im) {
  for (let i = 0; i < WIN; i++) { const j = rev[i]; if (j > i) { const t = re[i]; re[i] = re[j]; re[j] = t; } im[i] = 0; }
  for (let size = 2; size <= WIN; size <<= 1) { const half = size >> 1, step = WIN / size;
    for (let s = 0; s < WIN; s += size) for (let k = 0, t = 0; k < half; k++, t += step) { const a = s + k, b = a + half, wr = cosT[t], wi = sinT[t], xr = re[b] * wr - im[b] * wi, xi = re[b] * wi + im[b] * wr;
      re[b] = re[a] - xr; im[b] = im[a] - xi; re[a] += xr; im[a] += xi; } }
}
function resample(x, from) {             // linear resample to 22.05 kHz (browsers usually hand over exactly that already)
  if (Math.abs(from - SR) < 1) return x; const n = Math.floor(x.length * SR / from), y = new Float32Array(n), k = from / SR;
  for (let i = 0; i < n; i++) { const p = i * k, j = p | 0, f = p - j; y[i] = x[j] * (1 - f) + (x[j + 1] || 0) * f; } return y;
}
function norm(e) { let m = 0; for (let i = 0; i < e.length; i++) m += e[i]; m /= e.length; let v = 0; for (let i = 0; i < e.length; i++) v += (e[i] - m) * (e[i] - m); const sd = Math.sqrt(v / e.length) + 1e-9; for (let i = 0; i < e.length; i++) e[i] = (e[i] - m) / sd; return e; }
function envelopes(x) {
  const n = 1 + Math.floor((x.length - WIN) / HOP), low = new Float32Array(n), mid = new Float32Array(n), high = new Float32Array(n), rms = new Float32Array(n);
  const re = new Float32Array(WIN), im = new Float32Array(WIN); let prev = new Float32Array(HALF + 1), cur = new Float32Array(HALF + 1);
  for (let f = 0; f < n; f++) {
    const o = f * HOP; let e = 0; for (let i = 0; i < WIN; i++) { const s = x[o + i]; e += s * s; re[i] = s * hann[i]; } rms[f] = Math.sqrt(e / WIN);
    fft(re, im);
    let l = 0, m = 0, h = 0; for (let b = 0; b <= HALF; b++) { const v = Math.log1p(40 * Math.hypot(re[b], im[b])); cur[b] = v; if (f) { const d = v - prev[b]; if (d > 0) { if (b < 10) l += d; else if (b < 94) m += d; else h += d; } } }
    low[f] = l; mid[f] = m; high[f] = h; const t = prev; prev = cur; cur = t;
  }
  norm(low); norm(mid); norm(high); const env = new Float32Array(n); for (let i = 0; i < n; i++) env[i] = low[i] + 0.7 * mid[i] + 0.25 * high[i];      // hats have many bins, so they are weighted down
  return { env: norm(env), low, rms };
}
function comb(env, period, phase, step) {   // mean of the envelope sampled on a beat grid (frames), linearly interpolated
  const d = period * (step || 1), end = env.length - 2; let s = 0, c = 0;
  for (let t = phase; t < end; t += d) { const i = t | 0, f = t - i; s += env[i] * (1 - f) + env[i + 1] * f; c++; }
  return c > 4 ? s / c : -1e9;
}
function analyse(samples, sampleRate) {
  const x = resample(samples, sampleRate || SR); if (x.length < SR * 20) throw new Error('shorter than 20 seconds');
  const E = envelopes(x), env = E.env, low = E.low, rms = E.rms, fps = SR / HOP;
  // 1) coarse tempo: autocorrelation of the onset envelope over the first two minutes, 70–180 BPM, with a mild pull toward ~112
  const N = Math.min(env.length, Math.floor(fps * 120)), cands = [];
  for (let l = Math.ceil(60 * fps / 180); l <= Math.floor(60 * fps / 70); l++) { let a = 0; for (let i = 0; i + l < N; i++) a += env[i] * env[i + l]; const g = Math.log2(60 * fps / l / 112) / 0.55; cands.push([a * Math.exp(-0.5 * g * g), 60 * fps / l]); }
  cands.sort((p, q) => q[0] - p[0]);
  // 2) fine comb search: BPM to 0.05, and the beat phase
  let best = -1e9, bpm = 0;
  for (const c of cands.slice(0, 6)) for (let b = c[1] * 0.97; b < c[1] * 1.03; b += 0.05) { const period = 60 * fps / b; for (let k = 0; k < 24; k++) { const s = comb(env, period, k * period / 24); if (s > best) { best = s; bpm = b; } } }
  if (!(bpm > 0) || !(best > 0.05)) throw new Error('no steady beat found');
  while (bpm < 80) bpm *= 2; while (bpm > 160) bpm /= 2;
  const period = 60 * fps / bpm; let ph = 0, bs = -1e9; for (let k = 0; k < 96; k++) { const s = comb(env, period, k * period / 96); if (s > bs) { bs = s; ph = k * period / 96; } }
  // 3) downbeat: the beat-of-four carrying the most low-band energy
  let down = 0, ds = -1e9; for (let k = 0; k < 4; k++) { const s = comb(low, period, ph + k * period, 4); if (s > ds) { ds = s; down = k; } }
  const first = ph + down * period, bar = 4 * period, nb = Math.floor((env.length - first - 2) / bar);
  if (nb < 8) throw new Error('could not find 8 bars of music');
  // 4) first downbeat of a solid section, and how many bars of usable music follow it
  const br = new Float32Array(nb); for (let b = 0; b < nb; b++) { const i0 = Math.floor(first + b * bar), i1 = Math.floor(first + (b + 1) * bar); let s = 0; for (let i = i0; i < i1; i++) s += rms[i]; br[b] = s / Math.max(1, i1 - i0); }
  const sorted = Array.from(br).sort((p, q) => p - q), pp = 0.75 * (nb - 1), ref = sorted[Math.floor(pp)] + (sorted[Math.min(nb - 1, Math.floor(pp) + 1)] - sorted[Math.floor(pp)]) * (pp - Math.floor(pp));
  let sb = 0; for (let b = 0; b < nb - 4; b++) { if (br[b] >= 0.6 * ref && (br[b] + br[b + 1] + br[b + 2] + br[b + 3]) / 4 >= 0.6 * ref && first + b * bar >= 4 * period) { sb = b; break; } }
  let bars = 0; for (let b = sb; b < nb; b++) { if (br[b] < 0.3 * ref) break; bars++; }
  return { bpm: Math.round(bpm * 20) / 20, start: Math.round(((first + sb * bar) / fps + WIN / 2 / SR) * 1000) / 1000, bars };
}
function titleOf(name) { return String(name || 'Song').replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_\-.]+/g, ' ').replace(/\s+/g, ' ').trim().replace(/\b[a-z]/g, c => c.toUpperCase()) || 'Song'; }
const api = { analyse, titleOf, SR };
if (typeof module !== 'undefined' && module.exports) module.exports = api; root.PFBeat = api;
})(typeof window !== 'undefined' ? window : globalThis);
