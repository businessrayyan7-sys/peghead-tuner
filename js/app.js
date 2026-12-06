/* Peghead Tuner: UI, audio input, reference tones, saved guitars. */
{
  const { NAMES, detect, decimate, midiOf, freqOf, cents } = window.Pitch;
  const { INSTRUMENTS, DEFAULT_PROFILES } = window.Instruments;
  const $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  /* ---------- state (saved on this device) ---------- */
  const state = {
    profiles: DEFAULT_PROFILES.map(p => ({ ...p })), cur: "p1",
    a4: 440, mode: "auto", lock: -1, tones: false, awake: true, buzz: true
  };
  try { Object.assign(state, JSON.parse(localStorage.getItem("peghead") || "{}")); } catch (e) {}
  const save = () => { try { localStorage.setItem("peghead", JSON.stringify(state)); } catch (e) {} };
  const profile = () => state.profiles.find(p => p.id === state.cur) || state.profiles[0];
  const inst = () => INSTRUMENTS[profile().inst] || INSTRUMENTS.guitar6;
  const tuningIdx = () => Math.min(profile().tuning || 0, inst().tunings.length - 1);
  const strings = () => inst().tunings[tuningIdx()][1].split(" ").map(n => ({ n, m: midiOf(n) }));
  const hz = m => freqOf(m, state.a4);
  const label = m => NAMES[m % 12] + "<sub>" + (Math.floor(m / 12) - 1) + "</sub>";
  const tuned = new Set();

  /* ---------- needle meter ---------- */
  const CX = 300, CY = 290, R = 250;
  const pt = (c, r) => { const a = (c / 50) * 0.9; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
  {
    let s = `<path d="M${pt(-5, R)}A${R} ${R} 0 0 1 ${pt(5, R)}L${pt(5, R - 34)}A${R - 34} ${R - 34} 0 0 0 ${pt(-5, R - 34)}Z" fill="#3ddc84" opacity=".6"/>`;
    for (let c = -50; c <= 50; c += 5) {
      const big = c % 25 === 0, [x1, y1] = pt(c, R), [x2, y2] = pt(c, R - (big ? 30 : 16));
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="#1b1414" stroke-width="${big ? 4 : 2}" stroke-linecap="round"/>`;
      if (big) { const [tx, ty] = pt(c, R - 58); s += `<text x="${tx}" y="${ty + 9}" text-anchor="middle" font-family="Barlow Condensed" font-weight="600" font-size="28" fill="#1b1414">${c > 0 ? "+" + c : c}</text>`; }
    }
    s += `<text x="40" y="282" font-family="Barlow Condensed" font-weight="700" font-size="30" fill="#b3402f">♭ flat</text><text x="560" y="282" text-anchor="end" font-family="Barlow Condensed" font-weight="700" font-size="30" fill="#b3402f">sharp ♯</text>`;
    s += `<g id="needle" style="transform-origin:${CX}px ${CY}px"><line x1="${CX}" y1="${CY + 8}" x2="${CX}" y2="${CY - R + 6}" stroke="#c4202f" stroke-width="6" stroke-linecap="round"/></g><circle cx="${CX}" cy="${CY}" r="20" fill="#2a1a1a"/><circle cx="${CX - 5}" cy="${CY - 6}" r="6" fill="#ffffff55"/>`;
    $("dial").innerHTML = s;
  }
  const needle = $("needle");
  let shown = 0, goal = 0;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  (function anim() {
    shown += (goal - shown) * (reduce ? 1 : 0.2);
    needle.style.transform = `rotate(${(Math.max(-55, Math.min(55, shown)) / 50) * 0.9}rad)`;
    requestAnimationFrame(anim);
  })();

  /* ---------- headstock with pegs ---------- */
  const stock = $("stock");
  const NECK = 0.18;
  function sides() {
    const ss = strings(), [L] = inst().pegs;
    const left = [], right = [];
    ss.forEach((s, i) => (i < L ? left : right).push(i));
    return { ss, left: left.reverse(), right };   // left: top to bottom, lowest near the nut
  }
  function drawStock() {
    const W = stock.clientWidth, H = stock.clientHeight;
    if (!W || !H) return;
    const { ss, left, right } = sides();
    const body = H * (1 - NECK), neckW = Math.min(W * 0.5, 70), topW = W * 0.92;
    const xL = (W - topW) / 2, xR = W - xL, nL = (W - neckW) / 2, nR = W - nL;
    const path = `M${nL} ${H} L${nL} ${body} C${nL} ${body - H * 0.05} ${xL} ${body - H * 0.1} ${xL} ${body - H * 0.25}
      L${xL} ${H * 0.08} Q${xL} 0 ${xL + 20} ${H * 0.02} Q${W / 2} ${H * 0.07} ${xR - 20} ${H * 0.02} Q${xR} 0 ${xR} ${H * 0.08}
      L${xR} ${body - H * 0.25} C${xR} ${body - H * 0.1} ${nR} ${body - H * 0.05} ${nR} ${body} L${nR} ${H} Z`;
    const yOf = (k, n) => (body * (k + 0.5)) / n;
    const nutX = i => nL + 8 + ((neckW - 16) * (i + 0.5)) / ss.length;
    let s = `<defs><linearGradient id="wood" x1="0" x2="1"><stop offset="0" stop-color="#3a0a12"/><stop offset=".5" stop-color="#7a1828"/><stop offset="1" stop-color="#3a0a12"/></linearGradient></defs>`;
    s += `<path d="${path}" fill="url(#wood)" stroke="#b8394c" stroke-width="1.5"/>`;
    s += `<rect x="${nL}" y="${body - 4}" width="${neckW}" height="8" rx="2" fill="#f3ead8"/>`;
    const post = (i, k, n, side) => {
      const y = yOf(k, n), x = side ? xR - 18 : xL + 18, on = i === active;
      return `<line x1="${x}" y1="${y}" x2="${nutX(i)}" y2="${body}" stroke="${on ? "#3ddc84" : "#d9d4cf"}" stroke-width="${on ? 2.5 : 1.3}"/>` +
        `<line x1="${nutX(i)}" y1="${body}" x2="${nutX(i)}" y2="${H}" stroke="${on ? "#3ddc84" : "#d9d4cf"}" stroke-width="${on ? 2.5 : 1.3}"/>` +
        `<circle cx="${x}" cy="${y}" r="7" fill="#d9d4cf" stroke="#2a1a1a" stroke-width="2"/>`;
    };
    left.forEach((i, k) => (s += post(i, k, left.length, 0)));
    right.forEach((i, k) => (s += post(i, k, right.length, 1)));
    stock.innerHTML = s;
  }
  const roStock = new ResizeObserver(drawStock);
  roStock.observe(stock);

  let active = -1;
  function renderPegs() {
    const { ss, left, right } = sides();
    const ord = n => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th");
    const btn = i => {
      const s = ss[i], num = ss.length - i;
      const cls = ["str", state.lock === i && "lock", active === i && "hit", tuned.has(i) && "tuned"].filter(Boolean).join(" ");
      return `<button class="${cls}" data-i="${i}" aria-label="${ord(num)} string, ${s.n}">${NAMES[s.m % 12]}<span>${s.n.slice(-1)}</span></button>`;
    };
    const dense = ss.length > 8;
    $("pegsL").className = "pegs left" + (dense ? " dense" : "");
    $("pegsR").className = "pegs right" + (dense ? " dense" : "");
    $("pegsL").innerHTML = left.map(btn).join("");
    $("pegsR").innerHTML = right.map(btn).join("");
    drawStock();
  }

  /* ---------- selectors ---------- */
  function renderSelectors() {
    $("profile").innerHTML = state.profiles.map(p => `<option value="${esc(p.id)}">${esc(p.name)} · ${esc((INSTRUMENTS[p.inst] || INSTRUMENTS.guitar6).name)}</option>`).join("");
    $("profile").value = profile().id;
    $("tuning").innerHTML = inst().tunings.map((t, i) => `<option value="${i}">${esc(t[0])}: ${esc(t[1].replace(/\d/g, ""))}</option>`).join("");
    $("tuning").value = tuningIdx();
    $("modeBtn").textContent = state.mode === "chromatic" ? "Chromatic" : state.lock >= 0 ? "Locked" : "Auto";
    $("toneBtn").textContent = state.tones ? "Tones on" : "Tones off";
    $("toneBtn").setAttribute("aria-pressed", state.tones);
    const ss = strings();
    $("note").innerHTML = label(ss[0].m);
    $("tgt").textContent = hz(ss[0].m).toFixed(2) + " Hz";
  }
  function refresh() { tuned.clear(); active = -1; renderSelectors(); renderPegs(); configureAnalyser(); }

  $("profile").onchange = e => { state.cur = e.target.value; state.lock = -1; save(); refresh(); };
  $("tuning").onchange = e => { profile().tuning = +e.target.value; state.lock = -1; save(); refresh(); };
  $("modeBtn").onclick = () => {
    // Auto → Chromatic → Auto. Tapping a peg switches to Locked; tapping this unlocks.
    if (state.lock >= 0) state.lock = -1;
    else state.mode = state.mode === "auto" ? "chromatic" : "auto";
    save(); renderSelectors(); renderPegs();
  };
  $("toneBtn").onclick = () => { state.tones = !state.tones; save(); renderSelectors(); };
  $("head").onclick = e => {
    const b = e.target.closest(".str"); if (!b) return;
    const i = +b.dataset.i;
    state.lock = state.lock === i ? -1 : i;
    if (state.lock >= 0) state.mode = "auto";
    save(); renderSelectors(); renderPegs();
    if (state.tones) pluck(hz(strings()[i].m));
  };

  /* ---------- settings sheet: my guitars ---------- */
  const dlg = $("settings");
  const instOpts = sel => Object.entries(INSTRUMENTS).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(v.name)}</option>`).join("");
  function renderGuitars() {
    $("guitars").innerHTML = state.profiles.map(p => `<div class="g" data-id="${esc(p.id)}">
      <input type="text" value="${esc(p.name)}" maxlength="24" aria-label="Guitar name" data-k="name">
      <select aria-label="Instrument" data-k="inst">${instOpts(p.inst)}</select>
      <button type="button" class="btn ghost small" data-del ${state.profiles.length < 2 ? "disabled" : ""} aria-label="Remove ${esc(p.name)}">Remove</button>
    </div>`).join("");
  }
  $("guitars").oninput = e => {
    const row = e.target.closest(".g"), p = state.profiles.find(x => x.id === row.dataset.id);
    if (e.target.dataset.k === "name") p.name = e.target.value.trim() || "My guitar";
    if (e.target.dataset.k === "inst") { p.inst = e.target.value; p.tuning = 0; }
    save(); refresh();
  };
  $("guitars").onclick = e => {
    if (!e.target.closest("[data-del]")) return;
    const id = e.target.closest(".g").dataset.id;
    state.profiles = state.profiles.filter(p => p.id !== id);
    if (state.cur === id) state.cur = state.profiles[0].id;
    save(); renderGuitars(); refresh();
  };
  $("addGuitar").onclick = () => {
    const id = "p" + Date.now().toString(36);
    state.profiles.push({ id, name: "Guitar " + (state.profiles.length + 1), inst: "guitar6", tuning: 0 });
    state.cur = id; save(); renderGuitars(); refresh();
    const inputs = $("guitars").querySelectorAll("input"); inputs[inputs.length - 1].select();
  };
  $("openSettings").onclick = () => { renderGuitars(); dlg.showModal ? dlg.showModal() : dlg.setAttribute("open", ""); };
  dlg.addEventListener("click", e => { if (e.target === dlg) dlg.close(); });
  $("a4").value = state.a4; $("awake").checked = state.awake; $("buzz").checked = state.buzz;
  $("a4").onchange = e => { const v = Math.round(+e.target.value); state.a4 = v >= 415 && v <= 466 ? v : 440; e.target.value = state.a4; save(); renderSelectors(); };
  $("awake").onchange = e => { state.awake = e.target.checked; save(); state.awake ? lockScreen() : unlockScreen(); };
  $("buzz").onchange = e => { state.buzz = e.target.checked; save(); };

  /* ---------- showing a reading ---------- */
  let inTuneSince = 0, buzzed = false;
  function show(f) {
    const ss = strings();
    let m, i = -1;
    if (state.mode === "chromatic") m = Math.round(69 + 12 * Math.log2(f / state.a4));
    else if (state.lock >= 0) { i = state.lock; m = ss[i].m; }
    else {
      let best = 1e9;
      ss.forEach((s, k) => { const d = Math.abs(cents(f, hz(s.m))); if (d < best) { best = d; i = k; } });
      m = ss[i].m;
    }
    const tf = hz(m), c = cents(f, tf);
    goal = c;
    $("note").innerHTML = label(m);
    $("cents").textContent = (c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(c).toFixed(0) + " ¢";
    $("hz").firstChild.textContent = f.toFixed(1) + " Hz heard · ";
    $("tgt").textContent = tf.toFixed(2) + " Hz";
    const v = $("verdict"), now = performance.now();
    let changed = i !== active;
    if (Math.abs(c) < 5) {
      if (!inTuneSince) inTuneSince = now;
      const held = now - inTuneSince > 350;
      v.className = "verdict" + (held ? " ok" : "");
      v.textContent = held ? "In tune" : "Almost, hold it";
      $("lamp").classList.toggle("on", held);
      if (held && i >= 0 && !tuned.has(i)) { tuned.add(i); changed = true; }
      if (held && !buzzed) { buzzed = true; if (state.buzz && navigator.vibrate) navigator.vibrate(60); }
    } else {
      inTuneSince = 0; buzzed = false;
      $("lamp").classList.remove("on");
      v.className = "verdict " + (c < 0 ? "flat" : "sharp");
      v.textContent = (c < 0 ? "Too low, tighten" : "Too high, loosen") + (Math.abs(c) > 50 ? " a lot" : "");
    }
    if (changed) { active = i; renderPegs(); }
  }
  function idle() {
    goal = 0; inTuneSince = 0; buzzed = false;
    $("lamp").classList.remove("on");
    if (active !== -1) { active = -1; renderPegs(); }
  }

  /* ---------- microphone ---------- */
  let ctx, stream, an, raw, small, timer, hist = [], quiet = 0, dec = 2;
  const ac = () => ctx || (ctx = new (window.AudioContext || window.webkitAudioContext)());
  const note = html => { const m = $("msg"); m.innerHTML = html; m.classList.toggle("show", !!html); };
  function limits() {
    const ss = strings(), lo = Math.min(...ss.map(s => hz(s.m))), hi = Math.max(...ss.map(s => hz(s.m)));
    return state.mode === "chromatic" ? { minHz: 28, maxHz: 1400 } : { minHz: Math.max(25, lo * 0.7), maxHz: Math.min(1500, hi * 1.6) };
  }
  function configureAnalyser() {
    if (!an) return;
    const low = limits().minHz < 50;              // basses need a longer window
    dec = low ? 4 : 2;
    an.fftSize = low ? 8192 : 4096;
    raw = new Float32Array(an.fftSize);
    small = new Float32Array(an.fftSize / dec);
    hist = [];
  }
  async function start() {
    note("");
    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) throw new Error("unsupported");
      stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    } catch (e) {
      note(e && e.name === "NotAllowedError"
        ? "<b>Microphone access was refused.</b> Allow the microphone for this site in your browser settings, then tap Start again."
        : "<b>The microphone is not available here.</b> Open the app in Chrome, Safari or Edge over https. Reference tones and audio clips still work.");
      return;
    }
    const c = ac(); await c.resume();
    an = c.createAnalyser();
    c.createMediaStreamSource(stream).connect(an);
    configureAnalyser();
    $("go").textContent = "Stop"; $("go").classList.add("stop");
    $("verdict").className = "verdict"; $("verdict").textContent = "Listening… pluck a string";
    timer = setInterval(tick, 50);
    if (state.awake) lockScreen();
  }
  function stop() {
    clearInterval(timer); timer = 0;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; an = null;
    $("go").textContent = "Start"; $("go").classList.remove("stop");
    $("verdict").className = "verdict"; $("verdict").textContent = "Stopped";
    idle(); unlockScreen();
  }
  function tick() {
    an.getFloatTimeDomainData(raw);
    decimate(raw, small, dec);
    const r = detect(small, ctx.sampleRate / dec, limits());
    if (!r) { if (++quiet > 16) { hist = []; idle(); } return; }
    quiet = 0;
    if (hist.length && Math.abs(cents(r.f, hist[hist.length - 1])) > 80) hist = [];
    hist.push(r.f); if (hist.length > 5) hist.shift();
    const sorted = [...hist].sort((a, b) => a - b);
    show(sorted[sorted.length >> 1]);
  }
  $("go").onclick = () => (timer ? stop() : start());
  document.addEventListener("visibilitychange", () => { if (document.hidden && timer) stop(); });

  /* ---------- keep the screen awake ---------- */
  let wake = null;
  async function lockScreen() { try { if ("wakeLock" in navigator && !wake) { wake = await navigator.wakeLock.request("screen"); wake.addEventListener("release", () => (wake = null)); } } catch (e) {} }
  function unlockScreen() { if (wake) { wake.release(); wake = null; } }

  /* ---------- plucked reference tone (Karplus-Strong) ---------- */
  function pluck(f) {
    const c = ac(); c.resume();
    const sr = c.sampleRate, len = Math.floor(sr * 3), buf = c.createBuffer(1, len, sr), d = buf.getChannelData(0);
    const P = sr / f, p = Math.floor(P);
    let s = 1;
    for (let i = 0; i < len; i++) {
      if (i < p) { s = (s * 16807) % 2147483647; d[i] = (s / 2147483647 - 0.5) * 0.8; }
      else d[i] = 0.4985 * (d[i - p] + d[i - p - 1]) + 0.001 * (d[i - p + 1] || 0);
    }
    const g = c.createGain(); g.gain.value = f < 70 ? 1 : 0.7;
    const n = c.createBufferSource(); n.buffer = buf; n.playbackRate.value = P / p;
    n.connect(g).connect(c.destination); n.start();
  }

  /* ---------- tune from a recording ---------- */
  $("clip").onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    dlg.close();
    try {
      const ab = await ac().decodeAudioData(await file.arrayBuffer());
      const ch = ab.getChannelData(0), lim = limits(), k = lim.minHz < 50 ? 4 : 2, W = k === 4 ? 8192 : 4096;
      const h = new Float32Array(W / k), fs = [];
      for (let o = 0; o + W <= ch.length; o += W / 2) {
        decimate(ch.subarray(o, o + W), h, k);
        const r = detect(h, ab.sampleRate / k, lim);
        if (r && r.clarity > 0.85) fs.push(r.f);
      }
      if (fs.length < 3) { note("<b>No clear note in that clip.</b> Record a few seconds of one string ringing, close to the instrument."); return; }
      fs.sort((a, b) => a - b); note(""); show(fs[fs.length >> 1]);
    } catch (err) { note("<b>That file could not be read.</b> Try an MP3, WAV or M4A recording."); }
    e.target.value = "";
  };

  /* ---------- install as an app ---------- */
  let deferred = null;
  window.addEventListener("beforeinstallprompt", e => { e.preventDefault(); deferred = e; $("installRow").hidden = false; });
  $("install").onclick = async () => { if (!deferred) return; deferred.prompt(); await deferred.userChoice; deferred = null; $("installRow").hidden = true; };
  const standalone = matchMedia("(display-mode: standalone)").matches || navigator.standalone;
  if (/iPhone|iPad|iPod/.test(navigator.userAgent) && !standalone) $("iosHint").hidden = false;
  if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

  refresh();
}
