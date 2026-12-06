/* Pitch detection: McLeod Pitch Method (normalised square difference).
   Pure functions, no DOM. Shared by the app and the Node test. */
(function (root) {
  const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];

  // Average groups of k samples: divides the sample rate (and the work) by k.
  function decimate(src, out, k) {
    k = k || 2;
    for (let i = 0; i < out.length; i++) {
      let s = 0;
      for (let j = 0; j < k; j++) s += src[k * i + j];
      out[i] = s / k;
    }
    return out;
  }

  // Returns {f, clarity, rms} or null when there is no clear note.
  function detect(x, sr, opts) {
    const o = Object.assign({ minHz: 55, maxHz: 1400, gate: 0.008, minClarity: 0.75 }, opts);
    const N = x.length;
    let rms = 0;
    for (let i = 0; i < N; i++) rms += x[i] * x[i];
    rms = Math.sqrt(rms / N);
    if (rms < o.gate) return null;

    const minT = Math.floor(sr / o.maxHz);
    const maxT = Math.min(Math.floor(sr / o.minHz), N >> 1);
    const n = new Float32Array(maxT + 2);
    for (let t = minT; t <= maxT + 1; t++) {
      let a = 0, m = 0;
      for (let i = 0, L = N - t; i < L; i++) { const p = x[i], q = x[i + t]; a += p * q; m += p * p + q * q; }
      n[t] = m ? (2 * a) / m : 0;
    }

    // Key maxima: highest point of each positive lobe.
    const peaks = [];
    let t = minT;
    while (t < maxT && n[t] > 0) t++;
    while (t < maxT) {
      while (t < maxT && n[t] <= 0) t++;
      let bt = -1, bv = -1;
      while (t < maxT && n[t] > 0) { if (n[t] > bv) { bv = n[t]; bt = t; } t++; }
      if (bt > 0) peaks.push([bt, bv]);
    }
    if (!peaks.length) return null;
    const top = Math.max(...peaks.map(p => p[1]));
    const pk = peaks.find(p => p[1] >= 0.9 * top);
    if (pk[1] < o.minClarity) return null;

    const i = pk[0], a = n[i - 1], b = n[i], c = n[i + 1], d = a - 2 * b + c;
    const shift = d ? (0.5 * (a - c)) / d : 0;
    return { f: sr / (i + shift), clarity: pk[1], rms };
  }

  const midiOf = name => {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    return NAMES.indexOf(m[1]) + 12 * (+m[2] + 1);
  };
  const freqOf = (midi, a4) => a4 * 2 ** ((midi - 69) / 12);
  const cents = (f, ref) => 1200 * Math.log2(f / ref);

  const api = { NAMES, decimate, detect, midiOf, freqOf, cents };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Pitch = api;
})(this);
