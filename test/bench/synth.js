// Realistic plucked-string synth with exact ground truth for the fundamental.
// Modal model: partial n at n*f0*sqrt(1+B n^2) (stiff-string inharmonicity), pluck-position comb,
// per-partial decay, random phases, attack noise burst, phone-mic high-pass, room noise, mains hum.
function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
function pluck(f1, sr, dur, o = {}) {
  const r = rng(o.seed || 1);
  const B = o.B ?? (f1 < 150 ? 2e-4 : 6e-5);          // wound strings stiffer
  const p = o.pos ?? 0.13 + 0.1 * r();               // pluck point (fraction of length)
  const hp = o.hp ?? 120;                            // phone mic low cut (Hz, 2nd order)
  const snr = o.noise ?? 0.01;                       // room noise amplitude
  const hum = o.hum ?? 0.004, mains = o.mains ?? 50;
  const glide = o.glide ?? 0;                        // initial sharpness in cents (tension modulation)
  const f0 = f1 / Math.sqrt(1 + B);
  const N = Math.floor(sr * dur), x = new Float32Array(N);
  const parts = [];
  for (let n = 1; n < 60; n++) {
    const fn = n * f0 * Math.sqrt(1 + B * n * n); if (fn > Math.min(6000, sr / 2.2)) break;
    let a = Math.abs(Math.sin(n * Math.PI * p)) / (n * n) * n;   // plucked (1/n) with comb
    const w = fn / hp; a *= (w * w) / Math.sqrt((1 - w * w) ** 2 + 2 * w * w);  // Butterworth HP magnitude
    const tau = (o.tau ?? 2.5) / (1 + 0.004 * n * n);
    parts.push([fn, a, tau, r() * 2 * Math.PI]);
  }
  const peak = Math.max(...parts.map(q => q[1]));
  for (const q of parts) {
    const [fn, a, tau, ph] = q; let phase = ph; const da = Math.exp(-1 / (tau * sr));
    let amp = a / peak;
    for (let i = 0; i < N; i++) {
      const g = glide ? 1 + (2 ** (glide * Math.exp(-i / sr / 0.15) / 1200) - 1) : 1;
      phase += 2 * Math.PI * fn * g / sr;
      x[i] += 0.3 * amp * Math.sin(phase); amp *= da;
    }
  }
  for (let i = 0; i < N; i++) {
    const t = i / sr;
    if (t < 0.03) x[i] += 0.15 * (r() - 0.5) * (1 - t / 0.03);
    x[i] += snr * (r() - 0.5) * 2 + hum * (Math.sin(2 * Math.PI * mains * t) + 0.5 * Math.sin(2 * Math.PI * 3 * mains * t + 1));
  }
  return x;
}
module.exports = { pluck, rng };
