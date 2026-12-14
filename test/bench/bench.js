// Simulates the app: analyser window every 50 ms, detection, then the tuner's median-of-5 smoothing.
// Usage: node bench.js <appdir>
const dir = require("path").resolve(process.argv[2]);
const P = require(dir + "/js/pitch.js"), { INSTRUMENTS } = require(dir + "/js/instruments.js");
const { pluck } = require("./synth.js");
const cases = [["guitar6", 0], ["guitar6", 5], ["guitar7", 0], ["bass4", 0], ["bass5", 0], ["ukulele", 0], ["ukulele", 3]];
const scen = [
  { name: "clean", o: {} },
  { name: "phone mic (hp 200)", o: { hp: 200 } },
  { name: "noisy", o: { noise: 0.04, hum: 0.02 } },
  { name: "high B, 60Hz", o: { B: 6e-4, mains: 60 } },
  { name: "bridge pluck", o: { pos: 0.06 } },
  { name: "neck pluck", o: { pos: 0.5 } },
];
const all = { raw: [], smooth: [] }; let frames = 0, miss = 0, octave = 0, perScen = {};
for (const sr of [48000, 44100]) for (const [ik, ti] of cases) {
  const notes = INSTRUMENTS[ik].tunings[ti][1].split(" ").map(n => P.freqOf(P.midiOf(n), 440));
  const lo = Math.min(...notes), hi = Math.max(...notes);
  const lim = { minHz: Math.max(25, lo * 0.7), maxHz: Math.min(1500, hi * 1.6) };
  const low = lim.minHz < 50, dec = low ? 4 : 2, W = low ? 8192 : 4096;
  notes.forEach((f, si) => scen.forEach((sc, k) => {
    for (const det of [-7, 11]) {
      const ft = f * 2 ** (det / 1200);
      const x = pluck(ft, sr, 1.6, Object.assign({ seed: 1 + si * 31 + k * 7 + det + 100 }, sc.o));
      let hist = [];
      const ps = perScen[sc.name] = perScen[sc.name] || { e: [], miss: 0, oct: 0, n: 0 };
      for (let end = Math.round(0.3 * sr); end <= x.length; end += Math.round(0.1 * sr)) {
        const raw = x.subarray(end - W, end); frames++; ps.n++;
        const r = P.analyse ? P.analyse(raw, sr, lim) : P.detect(P.decimate(raw, new Float32Array(W / dec), dec), sr / dec, lim);
        if (!r) { miss++; ps.miss++; continue; }
        const c = P.cents(r.f, ft);
        if (Math.abs(c) > 50) { octave++; ps.oct++; hist = []; if (process.env.V) console.log("OCT", ik, sr, ft.toFixed(1), sc.name, (end / sr).toFixed(1), r.f.toFixed(1), (r.coarse||0).toFixed(1)); continue; }
        all.raw.push(Math.abs(c)); ps.e.push(Math.abs(c));
        hist.push(r.f); if (hist.length > 5) hist.shift();
        const s = [...hist].sort((a, b) => a - b)[hist.length >> 1];
        all.smooth.push(Math.abs(P.cents(s, ft)));
      }
    }
  }));
}
const st = a => { a = [...a].sort((x, y) => x - y); const q = p => a[Math.min(a.length - 1, Math.floor(p * a.length))] || 0;
  return `median ${q(.5).toFixed(2)}c  p95 ${q(.95).toFixed(2)}c  max ${q(1).toFixed(2)}c  within±1c ${(100 * a.filter(v => v <= 1).length / Math.max(1, a.length)).toFixed(1)}%`; };
console.log(`frames ${frames}, no reading ${(100 * miss / frames).toFixed(1)}%, wrong note/octave ${(100 * octave / frames).toFixed(2)}%`);
console.log("per frame :", st(all.raw)); console.log("on screen :", st(all.smooth));
for (const [k, v] of Object.entries(perScen)) console.log(("  " + k).padEnd(24), `miss ${(100 * v.miss / v.n).toFixed(1)}% oct ${(100 * v.oct / v.n).toFixed(2)}%`, st(v.e));
