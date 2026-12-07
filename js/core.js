/* Shared helpers: saved state, audio context, plucked tones, Pro gate, sheets, toasts. */
(function () {
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- saved state ---------- */
  const KEY = "peghead";
  const state = {
    profiles: window.Instruments.DEFAULT_PROFILES.map(p => ({ ...p })), cur: "p1",
    a4: 440, mode: "auto", lock: -1, tones: false, awake: true, buzz: true,
    display: "needle", theme: "cherry", pro: false, custom: [], history: [],
    metro: { bpm: 90, beats: 4, sub: 1, accent: true, trainer: false, step: 4, every: 4, max: 160, sound: "click" },
    ear: { mode: "strings", best: 0 }, tab: "tuner"
  };
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    for (const k in saved) state[k] = (state[k] && typeof state[k] === "object" && !Array.isArray(state[k])) ? { ...state[k], ...saved[k] } : saved[k];
  } catch (e) {}
  const save = () => { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch (e) {} };

  /* ---------- audio ---------- */
  let ctx;
  const ac = () => {
    if (!ctx) ctx = new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === "suspended") ctx.resume();
    return ctx;
  };
  const cache = new Map();
  // Karplus-Strong plucked string, cached per frequency.
  function pluckBuffer(f) {
    const c = ac(), key = Math.round(f * 100);
    if (cache.has(key)) return cache.get(key);
    const sr = c.sampleRate, len = Math.floor(sr * 2.6), buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const P = sr / f, p = Math.floor(P);
    let s = (key % 9973) + 1;
    for (let i = 0; i < len; i++) {
      if (i < p) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647 - 0.5) * 0.8; }
      else d[i] = 0.4985 * (d[i - p] + d[i - p - 1]) + 0.001 * (d[i - p + 1] || 0);
    }
    const out = { buf, rate: P / p };
    if (cache.size > 80) cache.clear();
    cache.set(key, out);
    return out;
  }
  function pluck(f, when, gain) {
    const c = ac(), { buf, rate } = pluckBuffer(f);
    const g = c.createGain(); g.gain.value = gain || (f < 70 ? 1 : 0.7);
    const n = c.createBufferSource(); n.buffer = buf; n.playbackRate.value = rate;
    n.connect(g).connect(c.destination); n.start(when || 0);
    return n;
  }

  /* ---------- toast ---------- */
  let tt;
  function toast(msg) {
    const t = $("toast"); t.textContent = msg; t.classList.add("show");
    clearTimeout(tt); tt = setTimeout(() => t.classList.remove("show"), 2400);
  }

  /* ---------- sheets (dialogs) ---------- */
  function openSheet(id) { const d = $(id); if (!d.open) d.showModal ? d.showModal() : d.setAttribute("open", ""); }
  document.addEventListener("click", e => {
    if (e.target.tagName === "DIALOG") e.target.close();
    const c = e.target.closest("[data-close]"); if (c) c.closest("dialog").close();
  });

  /* ---------- Pro ---------- */
  const PRO_FEATURES = {
    strobe: "Strobe display", custom: "Custom tunings", guitars: "More than 3 saved guitars",
    history: "Tuning history and string-change reminders", themes: "Extra themes",
    metroPro: "Accents, subdivisions and speed trainer", chords: "Full chord library", ear: "Ear training"
  };
  const listeners = [];
  const pro = {
    is: () => !!state.pro,
    features: PRO_FEATURES,
    // Run fn if Pro, otherwise show the upgrade sheet. Returns true when allowed.
    gate(feature, fn) {
      if (state.pro) { if (fn) fn(); return true; }
      $("proWhy").textContent = PRO_FEATURES[feature] ? PRO_FEATURES[feature] + " is part of Pro." : "Unlock everything with Pro.";
      openSheet("proSheet");
      return false;
    },
    set(v) { state.pro = !!v; save(); document.documentElement.classList.toggle("is-pro", state.pro); listeners.forEach(f => f(state.pro)); },
    onChange(f) { listeners.push(f); }
  };
  document.documentElement.classList.toggle("is-pro", !!state.pro);

  window.PH = { $, esc, state, save, ac, pluck, toast, openSheet, pro };
})();
