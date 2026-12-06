// Run: node test/pitch.test.js  — checks detection on synthetic strings for every instrument.
const { detect, decimate, midiOf, freqOf, cents } = require("../js/pitch.js");
const { INSTRUMENTS } = require("../js/instruments.js");
const sr = 48000;
let worst = 0, fails = 0, count = 0;
function tone(f, W, amps) {
  const x = new Float32Array(W); let s = 7;
  for (let i = 0; i < W; i++) {
    let v = 0; amps.forEach((a, k) => (v += a * Math.sin((2 * Math.PI * f * (k + 1) * i) / sr + k)));
    s = (s * 16807) % 2147483647; x[i] = 0.2 * v + (s / 2147483647 - 0.5) * 0.02;
  }
  return x;
}
for (const [key, inst] of Object.entries(INSTRUMENTS)) {
  for (const [, notes] of inst.tunings) {
    const fr = notes.split(" ").map(n => freqOf(midiOf(n), 440));
    const lo = Math.min(...fr), hi = Math.max(...fr);
    const lim = { minHz: Math.max(25, lo * 0.7), maxHz: Math.min(1500, hi * 1.6) };
    const k = lim.minHz < 50 ? 4 : 2, W = k === 4 ? 8192 : 4096;
    for (const f of fr) for (const amps of [[1, .5, .3, .2], [.3, 1, .7, .4], [.15, 1, .8, .5, .3]]) {
      for (const detune of [-20, 0, 13]) {
        const ff = f * 2 ** (detune / 1200);
        const r = detect(decimate(tone(ff, W, amps), new Float32Array(W / k), k), sr / k, lim);
        const c = r ? cents(r.f, ff) : NaN; count++;
        if (!r || Math.abs(c) > 3) { fails++; console.log("FAIL", key, ff.toFixed(2), amps.join("/"), r && r.f.toFixed(2)); }
        else worst = Math.max(worst, Math.abs(c));
      }
    }
  }
}
console.log(`${count} tones, ${fails} failed, worst error ${worst.toFixed(2)} cents`);
process.exit(fails ? 1 : 0);
