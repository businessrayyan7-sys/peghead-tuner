// Run: node test/pitch.test.js
// Checks the full detection pipeline (pitch.analyse) on every string of every tuning, at 48 and
// 44.1 kHz, with two kinds of signal:
//  1. steady harmonic tones (strong, weak or missing fundamental), detuned -20 / 0 / +13 cents
//  2. realistic plucked strings: stiff-string inharmonicity, pluck-position comb, per-harmonic
//     decay, attack noise, phone-mic low cut, room noise and mains hum
// Every reading must land within ±1 cent of the true fundamental.
const { analyse, midiOf, freqOf, cents } = require("../js/pitch.js");
const { INSTRUMENTS } = require("../js/instruments.js");
const LIMIT = 1;
let worst = 0, fails = 0, count = 0;
const rng = seed => { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); };

function tone(f, sr, W, amps, seed) {
  const x = new Float32Array(W), r = rng(seed);
  for (let i = 0; i < W; i++) {
    let v = 0; amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * f * (k + 1) * i) / sr + k)));
    x[i] = 0.2 * v + (r() - 0.5) * 0.02;
  }
  return x;
}
// Plucked string: harmonic n sits at n*f0*sqrt(1+B n^2); the true fundamental is f1 = f0*sqrt(1+B).
function pluck(f1, sr, N, o) {
  const r = rng(o.seed), B = o.B, f0 = f1 / Math.sqrt(1 + B), x = new Float32Array(N), parts = [];
  for (let n = 1; n < 40; n++) {
    const fn = n * f0 * Math.sqrt(1 + B * n * n); if (fn > 5000) break;
    const w = fn / o.hp;
    parts.push([fn, Math.abs(Math.sin(n * Math.PI * o.pos)) / n * (w * w) / Math.sqrt((1 - w * w) ** 2 + 2 * w * w),
      2.5 / (1 + 0.004 * n * n), r() * 6.283]);
  }
  const pk = Math.max(...parts.map(p => p[1]));
  for (const [fn, a, tau, ph] of parts) {
    const d = Math.exp(-1 / (tau * sr)); let amp = 0.3 * a / pk;
    for (let i = 0; i < N; i++) { x[i] += amp * Math.sin(ph + 2 * Math.PI * fn * i / sr); amp *= d; }
  }
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    x[i] += (t < 0.03 ? 0.15 * (r() - 0.5) * (1 - t / 0.03) : 0) + o.noise * (r() - 0.5) * 2 + o.hum * Math.sin(2 * Math.PI * o.mains * t);
  }
  return x;
}
function check(label, x, sr, lim, truth) {
  const r = analyse(x, sr, lim), c = r ? cents(r.f, truth) : NaN; count++;
  if (!r || !(Math.abs(c) <= LIMIT)) { fails++; console.log("FAIL", label, truth.toFixed(2), r ? r.f.toFixed(2) + " (" + c.toFixed(2) + "c)" : "no reading"); }
  else worst = Math.max(worst, Math.abs(c));
}
const scenes = [
  { hp: 120, pos: 0.15, B: 1e-4, noise: 0.01, hum: 0.004, mains: 50 },
  { hp: 200, pos: 0.06, B: 3e-4, noise: 0.03, hum: 0.015, mains: 60 },   // phone mic, bridge pluck, stiff
  { hp: 120, pos: 0.5, B: 5e-5, noise: 0.01, hum: 0.004, mains: 50 },    // middle pluck: even harmonics gone
];
for (const sr of [48000, 44100]) for (const [key, inst] of Object.entries(INSTRUMENTS)) {
  for (const [, notes] of inst.tunings) {
    const fr = notes.split(" ").map(n => freqOf(midiOf(n), 440));
    const lo = Math.min(...fr), hi = Math.max(...fr);
    const lim = { minHz: Math.max(25, lo * 0.7), maxHz: Math.min(1500, hi * 1.6) };   // as tuner.js limits()
    const W = lim.minHz < 50 ? 8192 : 4096;                                          // as tuner.js fftSize
    for (const f of fr) {
      for (const amps of [[1, .5, .3, .2], [.3, 1, .7, .4], [.15, 1, .8, .5, .3]])
        for (const det of [-20, 0, 13]) { const ff = f * 2 ** (det / 1200); check(`${key} tone ${amps}`, tone(ff, sr, W, amps, 7), sr, lim, ff); }
      scenes.forEach((sc, k) => {
        const ff = f * 2 ** (((k * 17) % 31 - 15) / 1200), x = pluck(ff, sr, Math.round(0.6 * sr), Object.assign({ seed: 3 + k }, sc));
        for (const t of [0.3, 0.55]) { const e = Math.round(t * sr); check(`${key} pluck#${k} @${t}s`, x.subarray(e - W, e), sr, lim, ff); }
      });
    }
  }
}
console.log(`${count} readings, ${fails} outside ±${LIMIT} cent, worst error ${worst.toFixed(3)} cents`);
process.exit(fails ? 1 : 0);
