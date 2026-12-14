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


  /* ---- Precise stage: measure each harmonic on the full-rate window, then fit the string. ----
     Autocorrelation alone is pulled sharp by inharmonicity (stiff strings stretch their upper
     partials), and its lag grid limits precision. Here every partial is located on a
     Blackman-Harris windowed spectrum, and a stiff-string model f_n = n*f0*sqrt(1 + B n^2)
     is fitted, giving the true fundamental even when the mic barely picks it up. */
  let winCache = null;
  function bh(N) {
    if (winCache && winCache.length === N) return winCache;
    const w = new Float32Array(N), c = 2 * Math.PI / (N - 1);
    for (let i = 0; i < N; i++) w[i] = 0.35875 - 0.48829 * Math.cos(c * i) + 0.14128 * Math.cos(2 * c * i) - 0.01168 * Math.cos(3 * c * i);
    return (winCache = w);
  }
  // Magnitude (log) of the windowed DTFT at frequency f, via a rotating phasor.
  function mag(y, f, sr) {
    const w = 2 * Math.PI * f / sr, cw = Math.cos(w), sw = Math.sin(w);
    let c = 1, s = 0, re = 0, im = 0;
    for (let i = 0; i < y.length; i++) {
      const v = y[i]; re += v * c; im -= v * s;
      const nc = c * cw - s * sw; s = s * cw + c * sw; c = nc;
    }
    return Math.log(re * re + im * im + 1e-30);
  }
  // Peak of the spectrum near f: coarse grid, then shrinking parabolic steps.
  function peakNear(y, f, sr, span) {
    const bin = sr / y.length;
    let best = f, bv = -Infinity;
    for (let k = -span; k <= span; k++) { const g = f + k * bin * 0.25, v = mag(y, g, sr); if (v > bv) { bv = v; best = g; } }
    let h = bin * 0.25;
    for (let it = 0; it < 4; it++) {
      const a = mag(y, best - h, sr), c = mag(y, best + h, sr), d = a - 2 * bv + c;
      if (d < 0) { const sh = Math.max(-1, Math.min(1, 0.5 * (a - c) / d)); best += sh * h; bv = mag(y, best, sr); }
      else if (c > bv || a > bv) { best += c > a ? h : -h; bv = Math.max(a, c); continue; }
      h *= 0.3;
    }
    return { f: best, m: bv };
  }
  function refine(x, sr, fc, opts) {
    const N = x.length, w = bh(N), y = new Float32Array(N);
    let mean = 0; for (let i = 0; i < N; i++) mean += x[i]; mean /= N;
    for (let i = 0; i < N; i++) y[i] = (x[i] - mean) * w[i];
    const bin = sr / N, top = Math.min(opts.topHz || 3000, 0.45 * sr);
    const K = Math.max(1, Math.min(10, Math.floor(top / fc)));
    // The window's main lobe is 4 bins wide each side: partials closer than that blur together.
    if (fc < 4.5 * bin) return null;
    const found = [];
    let A = fc * fc, Bc = 0;                                  // current fit: (f_n / n)^2 = A + A*Bc*n^2
    for (let n = 1; n <= K; n++) {
      const guess = n * Math.sqrt(A * (1 + Bc * n * n));
      if (guess > top) break;
      const span = Math.min(6, Math.max(2, Math.floor(0.12 * fc / bin * 4)));
      const p = peakNear(y, guess, sr, span);
      if (Math.abs(p.f - guess) > 0.3 * fc) continue;
      found.push([n, p.f, p.m]);
      fit();
    }
    function fit() {
      const mx = Math.max(...found.map(q => q[2]));
      const use = found.filter(q => q[2] > mx - 2 * 2.3 * 2.5);      // within ~25 dB of the strongest
      if (!use.length) return;
      if (use.length === 1) { const [n, f] = use[0]; A = (f / n) ** 2; Bc = 0; return; }
      let sw = 0, sx = 0, sy = 0, sxx = 0, sxy = 0;
      for (const [n, f, m] of use) {
        const wt = Math.exp(m - mx) * n * n, X = n * n, Y = (f / n) ** 2;
        sw += wt; sx += wt * X; sy += wt * Y; sxx += wt * X * X; sxy += wt * X * Y;
      }
      const den = sw * sxx - sx * sx;
      let slope = den > 1e-12 * sw * sxx ? (sw * sxy - sx * sy) / den : 0;
      const ub = 0.002;                                        // B is never this large on a real string
      if (slope < 0 || use.length < 3) slope = Math.max(0, Math.min(slope, 0));
      let a0 = (sy - slope * sx) / sw;
      if (slope / a0 > ub) { slope = a0 * ub; a0 = (sy - slope * sx) / sw; }
      A = a0; Bc = slope / a0;
      if (use.length < 3) { A = sy / sw; Bc = 0; }
    }
    if (!found.length) return null;
    // Octave guard: if the "odd" harmonics are missing, the coarse stage locked an octave low.
    const odd = Math.max(-Infinity, ...found.filter(q => q[0] % 2).map(q => q[2]));
    const even = Math.max(-Infinity, ...found.filter(q => !(q[0] % 2)).map(q => q[2]));
    if (!opts.again && even - odd > 4 && 2 * fc <= (opts.maxHz || 1e9))
      return refine(x, sr, 2 * Math.sqrt(A * (1 + Bc)), Object.assign({}, opts, { again: true }));
    return { f: Math.sqrt(A * (1 + Bc)), B: Bc, partials: found.length };
  }

  // Full pipeline used by the app: coarse MPM on a decimated copy, then the precise stage.
  function analyse(raw, sr, opts) {
    const o = Object.assign({}, opts), dec = o.minHz < 50 ? 4 : 2;
    const small = new Float32Array(Math.floor(raw.length / dec));
    const r = detect(decimate(raw, small, dec), sr / dec, o);
    if (!r) return null;
    const p = refine(raw, sr, r.f, o);
    if (p && (Math.abs(cents(p.f, r.f)) < 60 || Math.abs(cents(p.f, 2 * r.f)) < 60)) { r.coarse = r.f; r.f = p.f; r.B = p.B; }
    return r;
  }

  const midiOf = name => {
    const m = /^([A-G]#?)(-?\d)$/.exec(name);
    return NAMES.indexOf(m[1]) + 12 * (+m[2] + 1);
  };
  const freqOf = (midi, a4) => a4 * 2 ** ((midi - 69) / 12);
  const cents = (f, ref) => 1200 * Math.log2(f / ref);

  const api = { NAMES, decimate, detect, refine, analyse, midiOf, freqOf, cents };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  else root.Pitch = api;
})(this);
