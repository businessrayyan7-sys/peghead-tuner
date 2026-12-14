// Karplus-Strong waveguide string (independent of the fit model). Ground truth = loop resonance
// solved numerically from the loop's exact phase delay. Usage: node ks.js <appdir>
const P = require(require("path").resolve(process.argv[2]) + "/js/pitch.js");
const { rng } = require("./synth.js");
function ks(f, sr, dur, seed, bright) {
  const r = rng(seed), D = sr / f - 0.5;            // loop: z^-L * allpass(frac) * (0.5+0.5z^-1)*(loss)
  let L = Math.floor(D), fr = D - L; if (fr < 0.1) { L--; fr += 1; }
  const C = (1 - fr) / (1 + fr);                     // first-order allpass, phase delay ~ fr at low freq
  const ap = w => -Math.atan2(Math.sin(w) * (1 - C * C), (1 + C * C) * Math.cos(w) + 2 * C) / w; // its phase delay
  const tot = w => L + 0.5 + (-Math.atan2(-C * Math.sin(w) + Math.sin(w) * 0, 0) * 0) + apDelay(w);
  function apDelay(w) { // exact phase delay of (C + z^-1)/(1 + C z^-1)
    const re = (C + Math.cos(w)) * (1 + C * Math.cos(w)) + Math.sin(w) * (C * Math.sin(w));
    const im = (-Math.sin(w)) * (1 + C * Math.cos(w)) - (C + Math.cos(w)) * (-C * Math.sin(w));
    return -Math.atan2(im, re) / w;
  }
  let w = 2 * Math.PI * f / sr;                        // solve w * delay(w) = 2*pi
  for (let i = 0; i < 50; i++) w = 2 * Math.PI / (L + 0.5 + apDelay(w));
  const truth = w * sr / (2 * Math.PI);
  const N = Math.floor(sr * dur), x = new Float32Array(N), buf = new Float32Array(L + 1);
  const pos = Math.floor((0.1 + 0.1 * r()) * L);
  for (let i = 0; i < L; i++) buf[i] = (r() - 0.5) - (i >= pos ? 0 : 0);
  // pluck-position comb on the excitation
  const ex = Float32Array.from(buf); for (let i = 0; i <= L; i++) buf[i] = ex[i] - ex[(i + pos) % (L + 1)];
  let idx = 0, prev = 0, apx = 0, apy = 0, hp1 = 0, hp2 = 0;
  const g = bright ? 0.9995 : 0.998;
  for (let n = 0; n < N; n++) {
    const s = buf[idx];
    const lp = g * 0.5 * (s + prev); prev = s;
    const y = C * lp + apx - C * apy; apx = lp; apy = y;
    buf[idx] = y; idx = (idx + 1) % L;
    x[n] = 0.3 * s + 0.01 * (r() - 0.5);
  }
  return { x, truth };
}
let errs = [], bad = 0, n = 0;
for (const sr of [48000, 44100]) for (const name of ["B1","C2","D2","E2","A2","D3","G3","B3","E4","A4","C5"]) {
  const f = P.freqOf(P.midiOf(name), 440) * 2 ** ((Math.random() * 40 - 20) / 1200);
  for (const seed of [1, 2, 3]) {
    const { x, truth } = ks(f, sr, 1.2, seed + Math.round(f), seed === 3);
    const lim = { minHz: f < 70 ? 40 : 55, maxHz: 1400 }, W = lim.minHz < 50 ? 8192 : 4096;
    for (let end = Math.round(0.25 * sr); end <= x.length; end += Math.round(0.1 * sr)) {
      n++; const r = P.analyse ? P.analyse(x.subarray(end - W, end), sr, lim)
        : P.detect(P.decimate(x.subarray(end - W, end), new Float32Array(W / (W > 4096 ? 4 : 2)), W > 4096 ? 4 : 2), sr / (W > 4096 ? 4 : 2), lim);
      const c = r ? Math.abs(P.cents(r.f, truth)) : 999; if (c > 50) { bad++; if (process.env.V) console.log(name, sr, seed, ((end)/sr).toFixed(2), r ? r.f.toFixed(1) + " vs " + truth.toFixed(1) + " rms " + r.rms.toFixed(4) : "none rms " + Math.sqrt(x.subarray(end - W, end).reduce((a, v) => a + v * v, 0) / W).toFixed(4)); } else errs.push(c);
    }
  }
}
errs.sort((a, b) => a - b);
console.log(`KS frames ${n}, wrong/none ${bad}, median ${errs[errs.length >> 1].toFixed(2)}c p95 ${errs[Math.floor(.95 * errs.length)].toFixed(2)}c max ${errs[errs.length - 1].toFixed(2)}c, within±1c ${(100 * errs.filter(e => e <= 1).length / n).toFixed(1)}%`);
