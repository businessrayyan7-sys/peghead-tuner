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
  const tuned = new Set();
  const firstOff = new Map();   // string index → cents when first heard this session

  /* ---------- needle meter ---------- */
  const CX = 300, CY = 290, R = 250;
  const pt = (c, r) => { const a = (c / 50) * 0.9; return [CX + r * Math.sin(a), CY - r * Math.cos(a)]; };
  {
    // Pixel-style dial: square ticks, pixel font, chunky square hub.
    let s = `<path d="M${pt(-5, R)}A${R} ${R} 0 0 1 ${pt(5, R)}L${pt(5, R - 34)}A${R - 34} ${R - 34} 0 0 0 ${pt(-5, R - 34)}Z" class="zone"/>`;
    for (let c = -50; c <= 50; c += 5) {
      const big = c % 25 === 0, [x1, y1] = pt(c, R), [x2, y2] = pt(c, R - (big ? 30 : 16));
      s += `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="currentColor" stroke-width="${big ? 6 : 3}" opacity="${big ? 1 : .55}"/>`;
      if (big) { const [tx, ty] = pt(c, R - 60); s += `<text x="${tx}" y="${ty + 9}" text-anchor="middle" class="dial-num">${c > 0 ? "+" + c : c}</text>`; }
    }
    s += `<text x="34" y="280" class="dial-hint">◂ flat</text><text x="566" y="280" text-anchor="end" class="dial-hint">sharp ▸</text>`;
    s += `<g id="needle" style="transform-origin:${CX}px ${CY}px"><rect x="${CX - 3}" y="${CY - R + 6}" width="6" height="${R + 2}" class="needle"/></g>` +
      `<rect x="${CX - 16}" y="${CY - 16}" width="32" height="32" class="hub"/><rect x="${CX - 8}" y="${CY - 8}" width="8" height="8" fill="#ffffff66"/>`;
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
      const css = getComputedStyle($("meter"));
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

  /* ---------- pixel screen behind the needle ----------
     A tiny low-res canvas (one canvas pixel = one chunky screen pixel) scaled up with
     image-rendering: pixelated. Dithered backdrop, phosphor afterglow behind the needle,
     drifting idle sparkles, sparks that stream toward centre when off pitch, and green
     bursts and ripples when in tune. Runs at ~30 fps and only while the meter is visible. */
  const pix = $("pix"), pg = pix.getContext("2d");
  const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];
  const PX = { gw: 0, gh: 0, img: null, base: null, trail: null, hx: 0, hy: 0, rad: 0, key: null, col: null };
  const parts = [], rings = [];
  let pixLast = 0, spawnAcc = 0, ringT = 0;
  const hex = (v, d) => {
    v = (v || "").trim();
    if (/^#[0-9a-f]{3}$/i.test(v)) v = "#" + [...v.slice(1)].map(x => x + x).join("");
    return /^#[0-9a-f]{6}/i.test(v) ? [1, 3, 5].map(i => parseInt(v.slice(i, i + 2), 16)) : d;
  };
  const mixc = (a, b, t) => a.map((x, i) => Math.round(x + (b[i] - x) * t));
  function pixColours() {
    const css = getComputedStyle(document.documentElement);
    const bg = hex(css.getPropertyValue("--bg"), [77, 11, 20]);
    PX.key = document.documentElement.dataset.skin;
    PX.col = {
      idle: [127, 216, 255], ok: hex(css.getPropertyValue("--ok"), [61, 220, 132]), warn: hex(css.getPropertyValue("--warn"), [255, 179, 64]),
      shades: [0, .14, .26, .38].map(t => mixc([6, 4, 10], bg, t))
    };
  }
  function sizePix() {
    const m = $("meter").getBoundingClientRect(), d = $("dial").getBoundingClientRect();
    if (!m.width || !d.width) { PX.gw = 0; return; }
    const cell = Math.max(3, Math.round(m.width / 110));
    const gw = Math.ceil(m.width / cell), gh = Math.ceil(m.height / cell), k = d.width / 600 / cell;
    pix.width = gw; pix.height = gh;
    Object.assign(PX, { gw, gh, img: pg.createImageData(gw, gh), trail: new Float32Array(gw * gh),
      hx: (d.left - m.left) / cell + 300 * k, hy: (d.top - m.top) / cell + 290 * k, rad: 250 * k });
    buildBase(); parts.length = 0;
  }
  function buildBase() {
    if (!PX.col || PX.key !== document.documentElement.dataset.skin) pixColours();
    const { gw, gh, hx, hy } = PX, sh = PX.col.shades, base = new Uint8ClampedArray(gw * gh * 3);
    for (let y = 0; y < gh; y++) for (let x = 0; x < gw; x++) {
      const t = Math.max(0, 1 - Math.hypot(x - hx, (y - hy) * 1.3) / (gw * 0.62));   // glow rising from the hub
      const lv = Math.min(3, Math.floor(t * 3.2 + BAYER[(y & 3) * 4 + (x & 3)] / 16));
      base.set(sh[lv], (y * gw + x) * 3);
    }
    PX.base = base; pixDirty = true;
  }
  let pixDirty = true;
  new ResizeObserver(sizePix).observe($("meter"));

  function spawn(kind, ang) {
    const R = Math.random;
    if (kind === "idle") return { x: R() * PX.gw, y: PX.gh * (0.25 + 0.75 * R()), vx: (R() - 0.5) * 1.5, vy: -(1 + R() * 3), life: 1.5 + R() * 3, max: 4.5, c: PX.col.idle, tw: R() * 6 };
    if (kind === "ok") { const t = (R() - 0.5) * 2.6, sp = 10 + R() * 26; return { x: PX.hx, y: PX.hy - 2, vx: Math.sin(t) * sp, vy: -Math.cos(t) * sp, life: 0.5 + R() * 0.9, max: 1.4, c: PX.col.ok, tw: 0 }; }
    const off = Math.min(1, Math.abs(goal) / 50), dir = goal > 0 ? -1 : 1, d = PX.rad * (0.55 + 0.45 * R());
    return { x: PX.hx + Math.sin(ang) * d, y: PX.hy - Math.cos(ang) * d, vx: dir * (6 + 22 * off) * (0.4 + R()), vy: -R() * 6, life: 0.5 + R() * 0.8, max: 1.3, c: PX.col.warn, tw: 0 };
  }
  function stepPix(now) {
    if (!PX.gw || pix.hidden) return;
    const dt = Math.min(0.1, (now - pixLast) / 1000);
    if (dt < (reduce ? 0.25 : 0.033) && !pixDirty) return;
    pixLast = now; pixDirty = false;
    if (PX.key !== document.documentElement.dataset.skin) buildBase();
    const { gw, gh, hx, hy, rad, trail, base, img } = PX, C = PX.col;
    const inTune = live && Math.abs(goal) < 5;
    const ang = (Math.round(Math.max(-55, Math.min(55, shown)) * 2) / 100) * 0.9;
    const tint = !live ? C.idle : inTune ? C.ok : C.warn;

    if (!reduce) {
      const off = Math.min(1, Math.abs(goal) / 50);
      spawnAcc += (live ? (inTune ? 55 : 18 + 60 * off) : 9) * dt;
      while (spawnAcc >= 1) { spawnAcc--; if (parts.length < 180) parts.push(spawn(!live ? "idle" : inTune ? "ok" : "warn", ang)); }
      if (inTune && (ringT -= dt) <= 0) { rings.push({ r: 3 }); ringT = 0.7; }
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.life -= dt;
        if (p.life <= 0 || p.x < 0 || p.y < 0 || p.x >= gw || p.y >= gh) parts[i] = parts[parts.length - 1], parts.pop();
      }
      for (let i = rings.length - 1; i >= 0; i--) if ((rings[i].r += 34 * dt) > rad * 1.2) rings.splice(i, 1);
    }
    // phosphor afterglow: fade the old needle, stamp the new one
    const fade = reduce ? 0 : Math.pow(0.8, dt / 0.033);
    for (let i = 0; i < trail.length; i++) trail[i] *= fade;
    const sx = Math.sin(ang), sy = -Math.cos(ang);
    for (let d = 2; d < rad * 0.97; d += 0.6) {
      const x = Math.round(hx + sx * d), y = Math.round(hy + sy * d);
      if (x >= 0 && y >= 0 && x < gw && y < gh) trail[y * gw + x] = 1;
    }
    const px = img.data;
    for (let i = 0, j = 0; i < trail.length; i++, j += 3) {
      const t = trail[i] * 0.6, o = i * 4;
      px[o] = base[j] + tint[0] * t; px[o + 1] = base[j + 1] + tint[1] * t; px[o + 2] = base[j + 2] + tint[2] * t; px[o + 3] = 255;
    }
    const add = (x, y, c, a) => {
      x |= 0; y |= 0; if (x < 0 || y < 0 || x >= gw || y >= gh) return;
      const o = (y * gw + x) * 4; px[o] += c[0] * a; px[o + 1] += c[1] * a; px[o + 2] += c[2] * a;
    };
    for (const p of parts) add(p.x, p.y, p.c, Math.min(1, p.life / p.max * 1.6) * (p.tw ? 0.55 + 0.45 * Math.sin(now / 300 + p.tw) : 1));
    for (const g of rings) {
      const a = Math.max(0, 1 - g.r / (rad * 1.2)) * 0.8;
      for (let t = -1.6; t <= 1.6; t += 1 / g.r) add(hx + Math.sin(t) * g.r, hy - Math.cos(t) * g.r * 0.9, C.ok, a);
    }
    if (!live && reduce) for (let i = 0; i < 24; i++) add((i * 37) % gw, (i * 23) % gh, C.idle, 0.4);
    pg.putImageData(img, 0, 0);
  }

  (function frame(now) {
    const dt = Math.min(64, now - last); last = now;
    if (Math.abs(goal - shown) > 0.02) {           // only touch the DOM while the needle moves
      shown += (goal - shown) * (reduce ? 1 : 0.2);
      needle.style.transform = `rotate(${(Math.round(Math.max(-55, Math.min(55, shown)) * 2) / 100) * 0.9}rad)`;
    }
    if (state.display === "strobe" && pro.is() && !cv.hidden && (live || strobeDirty)) { drawStrobe(dt); strobeDirty = live; }
    stepPix(now);
    requestAnimationFrame(frame);
  })(performance.now());

  function applyDisplay() {
    const strobe = state.display === "strobe" && pro.is();
    $("dial").toggleAttribute("hidden", strobe); cv.hidden = !strobe; pix.hidden = strobe;   // SVG has no .hidden property
    $("meter").classList.toggle("is-strobe", strobe);
    if (strobe) { sizeStrobe(); strobeDirty = true; } else sizePix();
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

  /* ---------- retro status bar: Gen Z one-liners ----------
     Each state keeps the line it picked until the next pluck, so the bar doesn't flicker
     between phrases while you turn the peg. Every line still says which way to turn. */
  const SAY = {
    idle:     ["tap start, then pluck a string", "press start, bestie", "player 1, you ready?", "mic's chillin. tap start"],
    listen:   ["listening... hit a string", "ears on. pluck something", "mic is hot. go off", "waiting on your twang"],
    stop:     ["paused. touch grass", "mic off. brb", "stopped. run it back?"],
    near:     ["almost... hold it", "so close. don't move", "lowkey there. hold"],
    ok:       ["locked in fr", "no cap, perfect", "slay. in tune", "ate. left no crumbs", "it's giving in tune", "main character pitch"],
    all:      ["all strings in tune. go off!", "whole guitar ate. gg", "full send, every string slaps"],
    flat:     ["lil flat. tighten a bit", "a hair low. crank it up", "kinda flat ngl. tighten"],
    flatBig:  ["bro that's way flat. tighten", "down bad. tighten it up", "flat era. crank it up"],
    sharp:    ["lil sharp. loosen a bit", "a hair high. ease off", "kinda sharp ngl. loosen"],
    sharpBig: ["bro that's way sharp. loosen", "too high, chill. loosen", "sharp era. back it off"]
  };
  const CLS = { ok: "ok", all: "ok", near: "near", flat: "flat", flatBig: "flat", sharp: "sharp", sharpBig: "sharp" };
  let picks = {}, sayKey = "";
  const fresh = () => { picks = {}; };
  function say(k) {
    if ((k === sayKey && picks[k]) || (sayKey === "all" && k === "ok")) return;
    sayKey = k;
    const pool = SAY[k];
    if (!picks[k]) picks[k] = pool[Math.floor(Math.random() * pool.length)];
    const v = $("verdict");
    v.className = "verdict " + (CLS[k] || "");
    v.textContent = picks[k];
    if (!reduce) { v.classList.remove("pop"); void v.offsetWidth; v.classList.add("pop"); }
  }
  function ledTag(t) { const el = $("ledTag"); if (!el) return; el.textContent = t; el.hidden = !t; }
  say("idle");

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
    ledTag(state.mode === "chromatic" ? NAMES[m % 12] + (Math.floor(m / 12) - 1) : "");
    const now = performance.now();
    let changed = i !== active;
    if (Math.abs(c) < 5) {
      if (!inTuneSince) inTuneSince = now;
      const held = now - inTuneSince > 350;
      say(held ? "ok" : "near");
      $("lamp").classList.toggle("on", held);
      if (held && i >= 0 && !tuned.has(i)) {
        tuned.add(i); changed = true;
        if (tuned.size === ss.length) { say("all"); toast("Every string is in tune"); logSession(); }
        else if (state.lock >= 0) {           // locked: move on to the next untuned string
          const next = ss.findIndex((_, k) => !tuned.has(k));
          if (next >= 0) { state.lock = next; save(); renderSelectors(); }
        }
      }
      if (held && !buzzed) { buzzed = true; if (state.buzz && navigator.vibrate) navigator.vibrate(60); }
    } else {
      inTuneSince = 0; buzzed = false;
      $("lamp").classList.remove("on");
      say((c < 0 ? "flat" : "sharp") + (Math.abs(c) > 25 ? "Big" : ""));
    }
    if (changed) { active = i; renderPegs(); }
  }
  function idle() {
    goal = 0; live = false; inTuneSince = 0; buzzed = false; strobeDirty = true;
    fresh(); ledTag("");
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
    fresh(); say("listen");
    timer = setInterval(tick, 50);
    if (state.awake) lockScreen();
  }
  function stop() {
    clearInterval(timer); timer = 0;
    if (stream) stream.getTracks().forEach(t => t.stop());
    stream = null; an = null;
    $("go").textContent = "Start"; $("go").classList.remove("stop");
    idle(); say("stop"); unlockScreen();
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
