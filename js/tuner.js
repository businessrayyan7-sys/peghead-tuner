/* Tuner: needle and strobe displays, headstock, microphone, guitars, custom tunings, history. */
{
  const { NAMES, detect, decimate, midiOf, freqOf, cents } = window.Pitch;
  const { INSTRUMENTS } = window.Instruments;
  const { $, esc, state, save, ac, pluck, toast, openSheet, pro } = window.PH;
  const FREE_GUITARS = 3;

  /* ---------- current guitar and tuning ---------- */
  const profile = () => state.profiles.find(p => p.id === state.cur) || state.profiles[0];
  const instKey = () => (INSTRUMENTS[profile().inst] ? profile().inst : "guitar6");
  const inst = () => INSTRUMENTS[instKey()];
  // Built-in tunings, then the person's custom ones for this instrument (Pro).
  const tunings = () => inst().tunings.concat(state.custom.filter(c => c.inst === instKey()).map(c => [c.name + " ★", c.notes, c.id]));
  const tuningIdx = () => { const t = profile().tuning || 0; return t < tunings().length ? t : 0; };
  const strings = () => tunings()[tuningIdx()][1].split(" ").map(n => ({ n, m: midiOf(n) }));
  const hz = m => freqOf(m, state.a4);
  const label = m => NAMES[m % 12] + "<sub>" + (Math.floor(m / 12) - 1) + "</sub>";
  const tuned = new Set();
  const firstOff = new Map();   // string index → cents when first heard this session

  /* ---------- needle meter ---------- */
  const CX = 300, CY = 290, R = 250;
  const pt = (c, r) => { const a = (c / 50) * 0.9; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
  {
    let s = `<path d="M${pt(-5, R)}A${R} ${R} 0 0 1 ${pt(5, R)}L${pt(5, R - 34)}A${R - 34} ${R - 34} 0 0 0 ${pt(-5, R - 34)}Z" fill="#3ddc84" opacity=".6"/>`;
    for (let c = -50; c <= 50; c += 5) {
      const big = c % 25 === 0, [x1, y1] = pt(c, R), [x2, y2] = pt(c, R - (big ? 30 : 16));
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="${big ? 4 : 2}" stroke-linecap="round"/>`;
      if (big) { const [tx, ty] = pt(c, R - 58); s += `<text x="${tx}" y="${ty + 9}" text-anchor="middle" font-family="Barlow Condensed" font-weight="600" font-size="28" fill="currentColor">${c > 0 ? "+" + c : c}</text>`; }
    }
    s += `<text x="40" y="282" font-family="Barlow Condensed" font-weight="700" font-size="30" class="dial-hint">♭ flat</text><text x="560" y="282" text-anchor="end" font-family="Barlow Condensed" font-weight="700" font-size="30" class="dial-hint">sharp ♯</text>`;
    s += `<g id="needle" style="transform-origin:${CX}px ${CY}px"><line x1="${CX}" y1="${CY + 8}" x2="${CX}" y2="${CY - R + 6}" class="needle" stroke-width="6" stroke-linecap="round"/></g><circle cx="${CX}" cy="${CY}" r="20" fill="#2a1a1a"/><circle cx="${CX - 5}" cy="${CY - 6}" r="6" fill="#ffffff55"/>`;
    $("dial").innerHTML = s;
  }
  const needle = $("needle");
  let shown = 0, goal = 0, live = false;
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ---------- strobe (Pro) ---------- */
  const cv = $("strobe"), g2 = cv.getContext("2d");
  let phase = [0, 0, 0], last = performance.now(), strobeDirty = true, skin = null;
  function sizeStrobe() {
    const r = cv.getBoundingClientRect(), d = devicePixelRatio || 1;
    cv.width = Math.max(1, r.width * d); cv.height = Math.max(1, r.height * d); strobeDirty = true; skin = null;
  }
  const roStrobe = new ResizeObserver(sizeStrobe);
  roStrobe.observe(cv);
  function drawStrobe(dt) {
    const W = cv.width, H = cv.height;
    if (!W || !H) return;
    if (!skin || skin.key !== document.documentElement.dataset.skin) {
      const css = getComputedStyle(document.documentElement);
      skin = { key: document.documentElement.dataset.skin, ink: css.getPropertyValue("--faceInk").trim() || "#1b1414", ok: css.getPropertyValue("--ok").trim() || "#3ddc84" };
    }
    const ink = skin.ink, okc = skin.ok;
    g2.clearRect(0, 0, W, H);
    const rows = 3, rh = H / rows, inTune = live && Math.abs(goal) < 2;
    for (let r = 0; r < rows; r++) {
      const band = (W / 8) / (r + 1);                 // finer bands for the harmonics
      if (live) phase[r] = (phase[r] + goal * 0.06 * dt * (r + 1) * (W / 600)) % (band * 2);
      g2.fillStyle = inTune ? okc : ink;
      g2.globalAlpha = live ? 0.9 - r * 0.15 : 0.25;
      for (let x = -band * 2 + phase[r]; x < W + band; x += band * 2) g2.fillRect(x, r * rh + 4, band, rh - 8);
    }
    g2.globalAlpha = 1;
  }

  (function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    if (Math.abs(goal - shown) > 0.02) {           // only touch the DOM while the needle moves
      shown += (goal - shown) * (reduce ? 1 : 0.2);
      needle.style.transform = `rotate(${(Math.max(-55, Math.min(55, shown)) / 50) * 0.9}rad)`;
    }
    if (state.display === "strobe" && pro.is() && !cv.hidden && (live || strobeDirty)) { drawStrobe(dt); strobeDirty = live; }
    requestAnimationFrame(frame);
  })(performance.now());

  function applyDisplay() {
    const strobe = state.display === "strobe" && pro.is();
    $("dial").toggleAttribute("hidden", strobe); cv.hidden = !strobe;   // SVG has no .hidden property
    $("meter").classList.toggle("is-strobe", strobe);
    if (strobe) { sizeStrobe(); strobeDirty = true; }
    document.querySelectorAll("#displaySeg button").forEach(b => b.setAttribute("aria-selected", b.dataset.d === (strobe ? "strobe" : "needle")));
  }

  /* ---------- headstock with pegs ---------- */
  const stock = $("stock");
  const NECK = 0.18;
  let active = -1;
  function sides() {
    const ss = strings(), [L] = inst().pegs;
    const left = [], right = [];
    ss.forEach((s, i) => (i < L ? left : right).push(i));
    return { ss, left: left.reverse(), right };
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
    let s = `<defs><linearGradient id="wood" x1="0" x2="1"><stop offset="0" class="w1"/><stop offset=".5" class="w2"/><stop offset="1" class="w1"/></linearGradient></defs>`;
    s += `<path d="${path}" fill="url(#wood)" class="stock-edge" stroke-width="1.5"/>`;
    s += `<rect x="${nL}" y="${body - 4}" width="${neckW}" height="8" rx="2" fill="#f3ead8"/>`;
    const post = (i, k, n, side) => {
      const y = yOf(k, n), x = side ? xR - 18 : xL + 18, on = i === active, col = on ? "var(--ok)" : "var(--chrome)", w = on ? 2.5 : 1.3;
      return `<line x1="${x}" y1="${y}" x2="${nutX(i)}" y2="${body}" stroke="${col}" stroke-width="${w}"/>` +
        `<line x1="${nutX(i)}" y1="${body}" x2="${nutX(i)}" y2="${H}" stroke="${col}" stroke-width="${w}"/>` +
        `<circle cx="${x}" cy="${y}" r="7" fill="var(--chrome)" stroke="#2a1a1a" stroke-width="2"/>`;
    };
    left.forEach((i, k) => (s += post(i, k, left.length, 0)));
    right.forEach((i, k) => (s += post(i, k, right.length, 1)));
    stock.innerHTML = s;
  }
  const roStock = new ResizeObserver(drawStock);
  roStock.observe(stock);

  function renderPegs() {
    const { ss, left, right } = sides();
    const ord = n => (n === 1 ? "1st" : n === 2 ? "2nd" : n === 3 ? "3rd" : n + "th");
    const btn = i => {
      const s = ss[i], num = ss.length - i;
      const cls = ["str", state.lock === i && "lock", active === i && "hit", tuned.has(i) && "tuned"].filter(Boolean).join(" ");
      return `<button class="${cls}" data-i="${i}" aria-label="${ord(num)} string, ${s.n}${tuned.has(i) ? ", tuned" : ""}">${NAMES[s.m % 12]}<span>${s.n.slice(-1)}</span></button>`;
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
    $("tuning").innerHTML = tunings().map((t, i) => `<option value="${i}">${esc(t[0])}: ${esc(t[1].replace(/\d/g, ""))}</option>`).join("");
    $("tuning").value = tuningIdx();
    $("modeBtn").textContent = state.mode === "chromatic" ? "Chromatic" : state.lock >= 0 ? "Locked" : "Auto";
    $("toneBtn").textContent = state.tones ? "Tones on" : "Tones off";
    $("toneBtn").setAttribute("aria-pressed", state.tones);
    const ss = strings();
    if (!live) { $("note").innerHTML = label(ss[0].m); $("tgt").textContent = hz(ss[0].m).toFixed(2) + " Hz"; }
  }
  function refresh() { tuned.clear(); firstOff.clear(); active = -1; renderSelectors(); renderPegs(); configureAnalyser(); }

  $("profile").onchange = e => { state.cur = e.target.value; state.lock = -1; save(); refresh(); };
  $("tuning").onchange = e => { profile().tuning = +e.target.value; state.lock = -1; save(); refresh(); };
  $("modeBtn").onclick = () => {
    if (state.lock >= 0) state.lock = -1;
    else state.mode = state.mode === "auto" ? "chromatic" : "auto";
    save(); renderSelectors(); renderPegs();
    toast(state.mode === "chromatic" ? "Chromatic: shows any note" : "Auto: finds the nearest string");
  };
  $("toneBtn").onclick = () => { state.tones = !state.tones; save(); renderSelectors(); toast(state.tones ? "Tap a peg to hear its note" : "Reference tones off"); };
  $("head").onclick = e => {
    const b = e.target.closest(".str"); if (!b) return;
    const i = +b.dataset.i;
    state.lock = state.lock === i ? -1 : i;
    if (state.lock >= 0) state.mode = "auto";
    save(); renderSelectors(); renderPegs();
    if (state.tones) pluck(hz(strings()[i].m));
  };

  /* ---------- settings: guitars ---------- */
  const instOpts = sel => Object.entries(INSTRUMENTS).map(([k, v]) => `<option value="${k}"${k === sel ? " selected" : ""}>${esc(v.name)}</option>`).join("");
  const DAY = 864e5;
  function renderGuitars() {
    $("guitars").innerHTML = state.profiles.map(p => {
      const age = p.strings ? Math.floor((Date.now() - p.strings) / DAY) : null;
      return `<div class="g" data-id="${esc(p.id)}">
      <input type="text" value="${esc(p.name)}" maxlength="24" aria-label="Guitar name" data-k="name">
      <select aria-label="Instrument" data-k="inst">${instOpts(p.inst)}</select>
      <button type="button" class="btn ghost small" data-del ${state.profiles.length < 2 ? "disabled" : ""} aria-label="Remove ${esc(p.name)}">Remove</button>
      <div class="g-meta">${age === null ? "Strings: not logged" : `Strings changed ${age === 0 ? "today" : age + (age === 1 ? " day" : " days") + " ago"}${age > 90 ? " · time for new strings" : ""}`}
        <button type="button" class="link" data-strings>Log new strings today</button></div>
    </div>`;
    }).join("");
    $("addGuitar").textContent = !pro.is() && state.profiles.length >= FREE_GUITARS ? "Add a guitar (Pro)" : "Add a guitar";
  }
  $("guitars").oninput = e => {
    const row = e.target.closest(".g"), p = state.profiles.find(x => x.id === row.dataset.id);
    if (e.target.dataset.k === "name") p.name = e.target.value.trim() || "My guitar";
    if (e.target.dataset.k === "inst") { p.inst = e.target.value; p.tuning = 0; renderCustom(); }
    save(); refresh();
  };
  $("guitars").onclick = e => {
    const row = e.target.closest(".g"); if (!row) return;
    const id = row.dataset.id;
    if (e.target.closest("[data-del]")) {
      state.profiles = state.profiles.filter(p => p.id !== id);
      if (state.cur === id) state.cur = state.profiles[0].id;
      save(); renderGuitars(); refresh();
    }
    if (e.target.closest("[data-strings]")) pro.gate("history", () => {
      state.profiles.find(p => p.id === id).strings = Date.now(); save(); renderGuitars(); toast("New strings logged");
    });
  };
  $("addGuitar").onclick = () => {
    const add = () => {
      const id = "p" + Date.now().toString(36);
      state.profiles.push({ id, name: "Guitar " + (state.profiles.length + 1), inst: "guitar6", tuning: 0 });
      state.cur = id; save(); renderGuitars(); refresh();
      const inputs = $("guitars").querySelectorAll("input"); inputs[inputs.length - 1].select();
    };
    if (state.profiles.length < FREE_GUITARS) add(); else pro.gate("guitars", add);
  };

  /* ---------- settings: custom tunings (Pro) ---------- */
  const validNotes = (txt, n) => {
    const parts = txt.trim().toUpperCase().split(/[\s,]+/).map(x => x.replace(/^([A-G])B(\d)$/, (m, a, o) => NAMES[(NAMES.indexOf(a) + 11) % 12] + o));
    if (parts.length !== n) return null;
    for (const p of parts) if (!/^[A-G]#?\d$/.test(p) || NAMES.indexOf(p.replace(/\d$/, "")) < 0) return null;
    return parts.join(" ");
  };
  function renderCustom() {
    const mine = state.custom.filter(c => c.inst === instKey());
    $("customList").innerHTML = mine.length ? mine.map(c => `<div class="g c" data-id="${esc(c.id)}">
      <input type="text" value="${esc(c.name)}" maxlength="20" aria-label="Tuning name" data-k="name">
      <input type="text" value="${esc(c.notes)}" aria-label="Notes, low to high" data-k="notes" spellcheck="false" autocapitalize="characters">
      <button type="button" class="btn ghost small" data-del>Remove</button></div>`).join("")
      : `<p class="hint">No custom tunings for the ${esc(inst().name)} yet.</p>`;
  }
  $("customList").onchange = e => {
    const row = e.target.closest(".g"), c = state.custom.find(x => x.id === row.dataset.id);
    if (e.target.dataset.k === "name") c.name = e.target.value.trim() || "My tuning";
    if (e.target.dataset.k === "notes") {
      const v = validNotes(e.target.value, inst().tunings[0][1].split(" ").length);
      if (v) { c.notes = v; e.target.value = v; } else { e.target.value = c.notes; toast(`Use ${inst().tunings[0][1].split(" ").length} notes like ${inst().tunings[0][1]}`); }
    }
    save(); renderSelectors(); renderPegs();
  };
  $("customList").onclick = e => {
    if (!e.target.closest("[data-del]")) return;
    const id = e.target.closest(".g").dataset.id;
    state.custom = state.custom.filter(c => c.id !== id);
    state.profiles.forEach(p => { if (p.tuning >= inst().tunings.length) p.tuning = 0; });
    save(); renderCustom(); refresh();
  };
  $("addTuning").onclick = () => pro.gate("custom", () => {
    const c = { id: "t" + Date.now().toString(36), inst: instKey(), name: "My tuning", notes: strings().map(s => s.n).join(" ") };
    state.custom.push(c);
    profile().tuning = tunings().length - 1;
    save(); renderCustom(); refresh();
    toast("Edit the notes, low string first");
  });

  /* ---------- tuning history (Pro) ---------- */
  function renderHistory() {
    const box = $("historyBox");
    if (!pro.is()) { box.innerHTML = `<p class="hint">Pro keeps a log of each full tune-up: how far each guitar had drifted, and when its strings were last changed.</p>`; return; }
    if (!state.history.length) { box.innerHTML = `<p class="hint">Tune every string on a guitar and the session is logged here.</p>`; return; }
    box.innerHTML = `<div class="scroll"><table class="hist"><thead><tr><th>When</th><th>Guitar</th><th>Tuning</th><th class="num">Worst drift</th></tr></thead><tbody>` +
      state.history.slice(-30).reverse().map(h => `<tr><td>${esc(new Date(h.t).toLocaleDateString(undefined, { month: "short", day: "numeric" }))}</td><td>${esc(h.g)}</td><td>${esc(h.tn)}</td><td class="num">${esc(Math.round(h.worst))} ¢</td></tr>`).join("") +
      `</tbody></table></div><button type="button" class="link" id="clearHist">Clear history</button>`;
    $("clearHist").onclick = () => { state.history = []; save(); renderHistory(); };
  }
  function logSession() {
    if (!pro.is()) return;
    const offs = [...firstOff.values()].map(Math.abs);
    state.history.push({ t: Date.now(), g: profile().name, tn: tunings()[tuningIdx()][0], worst: Math.max(...offs) });
    if (state.history.length > 200) state.history.shift();
    save();
  }

  /* ---------- settings: other controls ---------- */
  $("a4").value = state.a4; $("awake").checked = state.awake; $("buzz").checked = state.buzz;
  $("a4").onchange = e => { const v = Math.round(+e.target.value); state.a4 = v >= 415 && v <= 466 ? v : 440; e.target.value = state.a4; save(); renderSelectors(); };
  $("awake").onchange = e => { state.awake = e.target.checked; save(); state.awake && timer ? lockScreen() : unlockScreen(); };
  $("buzz").onchange = e => { state.buzz = e.target.checked; save(); };
  $("displaySeg").onclick = e => {
    const b = e.target.closest("button"); if (!b) return;
    const set = () => { state.display = b.dataset.d; save(); applyDisplay(); };
    b.dataset.d === "strobe" ? pro.gate("strobe", set) : set();
  };
  $("openSettings").onclick = () => { renderGuitars(); renderCustom(); renderHistory(); openSheet("settings"); };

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
    goal = c; live = true;
    if (i >= 0 && !firstOff.has(i)) firstOff.set(i, c);
    $("note").innerHTML = label(m);
    $("cents").textContent = (c > 0 ? "+" : c < 0 ? "−" : "") + Math.abs(c).toFixed(Math.abs(c) < 10 ? 1 : 0) + " ¢";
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
      if (held && i >= 0 && !tuned.has(i)) {
        tuned.add(i); changed = true;
        if (tuned.size === ss.length) { v.textContent = "All strings in tune"; toast("Every string is in tune"); logSession(); }
        else if (state.lock >= 0) {           // locked: move on to the next untuned string
          const next = ss.findIndex((_, k) => !tuned.has(k));
          if (next >= 0) { state.lock = next; save(); renderSelectors(); }
        }
      }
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
    goal = 0; live = false; inTuneSince = 0; buzzed = false; strobeDirty = true;
    $("lamp").classList.remove("on");
    if (active !== -1) { active = -1; renderPegs(); }
  }

  /* ---------- microphone ---------- */
  let stream, an, raw, small, timer, hist = [], quiet = 0, dec = 2;
  const note = html => { const m = $("msg"); m.innerHTML = html ? '<span class="x" aria-hidden="true">✕</span>' + html : ""; m.classList.toggle("show", !!html); };
  $("msg").onclick = e => { if (!e.target.closest("a")) note(""); };   // tap the message to dismiss it
  function limits() {
    const ss = strings(), lo = Math.min(...ss.map(s => hz(s.m))), hi = Math.max(...ss.map(s => hz(s.m)));
    return state.mode === "chromatic" ? { minHz: 28, maxHz: 1400 } : { minHz: Math.max(25, lo * 0.7), maxHz: Math.min(1500, hi * 1.6) };
  }
  function configureAnalyser() {
    if (!an) return;
    const low = limits().minHz < 50;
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
      let embedded = false;
      try { embedded = window.self !== window.top; } catch (x) { embedded = true; }
      const full = '<a href="https://businessrayyan7-sys.github.io/peghead-tuner/" target="_blank" rel="noopener">open the full app</a>';
      note(embedded
        ? `<b>This view blocks the microphone.</b> To tune live, ${full}. Everything else here works: reference tones, metronome, chords and ear training.`
        : e && e.name === "NotAllowedError"
          ? "<b>Microphone access was refused.</b> Allow the microphone for this site in your browser settings, then tap Start again."
          : `<b>The microphone is not available here.</b> Open the app in Chrome, Safari or Edge over https, or ${full}. Reference tones and audio clips still work.`);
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
    const r = detect(small, an.context.sampleRate / dec, limits());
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

  /* ---------- tune from a recording ---------- */
  $("clip").onchange = async e => {
    const file = e.target.files[0]; if (!file) return;
    $("settings").close();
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

  /* ---------- string-change reminder on launch ---------- */
  if (pro.is()) {
    const old = state.profiles.find(p => p.strings && Date.now() - p.strings > 90 * DAY);
    if (old) setTimeout(() => toast(`${old.name}: strings are over 90 days old`), 1200);
  }

  pro.onChange(() => { applyDisplay(); renderGuitars(); renderHistory(); });
  window.PH.tuner = { stop: () => timer && stop(), strings, instKey, inst, hz, profile, refresh };
  applyDisplay();
  refresh();
}
