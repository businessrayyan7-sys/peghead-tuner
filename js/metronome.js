/* Metronome: Web Audio lookahead scheduler. Tap tempo is free; accents, subdivisions, sounds and speed trainer are Pro. */
{
  const { $, state, save, ac, toast, pro } = window.PH;
  const M = state.metro;
  const TEMPO = [[40, "Grave"], [60, "Largo"], [66, "Larghetto"], [76, "Adagio"], [108, "Andante"], [120, "Moderato"], [156, "Allegro"], [176, "Vivace"], [200, "Presto"], [999, "Prestissimo"]];
  let running = false, nextTime = 0, tickIdx = 0, bar = 0, timerId = 0;
  const queue = [];

  const clampBpm = v => Math.max(30, Math.min(250, Math.round(v)));
  const sub = () => (pro.is() ? +M.sub : 1);
  function setBpm(v, quiet) {
    M.bpm = clampBpm(v); save();
    $("bpmOut").textContent = M.bpm; $("bpmRange").value = M.bpm;
    $("tempoName").textContent = TEMPO.find(t => M.bpm < t[0])[1];
    if (!quiet && navigator.vibrate) navigator.vibrate(5);
  }
  function renderDots() {
    $("beatDots").innerHTML = Array.from({ length: M.beats }, (_, i) => `<i class="${i === 0 && (M.accent || !pro.is()) ? "one" : ""}"></i>`).join("");
  }

  /* sounds */
  function click(time, level) {   // level: 2 accent, 1 beat, 0 subdivision
    const c = ac(), g = c.createGain(), kind = pro.is() ? M.sound : "click";
    const vol = [0.35, 0.7, 1][level];
    if (kind === "beep") {
      const o = c.createOscillator(); o.type = "sine"; o.frequency.value = [880, 1320, 1760][level];
      g.gain.setValueAtTime(vol, time); g.gain.exponentialRampToValueAtTime(0.001, time + 0.08);
      o.connect(g).connect(c.destination); o.start(time); o.stop(time + 0.09);
    } else {
      // short filtered noise burst (click) or resonant body (woodblock)
      const len = Math.floor(c.sampleRate * 0.05), b = c.createBuffer(1, len, c.sampleRate), d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len * (kind === "wood" ? 0.18 : 0.06)));
      const n = c.createBufferSource(); n.buffer = b;
      const f = c.createBiquadFilter(); f.type = "bandpass"; f.Q.value = kind === "wood" ? 12 : 1.5;
      f.frequency.value = (kind === "wood" ? [900, 1200, 1600] : [2500, 3500, 5000])[level];
      g.gain.value = vol * (kind === "wood" ? 3 : 1.4);
      n.connect(f).connect(g).connect(c.destination); n.start(time);
    }
  }

  function schedule() {
    const c = ac(), s = sub();
    while (nextTime < c.currentTime + 0.12) {
      const beat = Math.floor(tickIdx / s) % M.beats, onBeat = tickIdx % s === 0;
      const level = onBeat ? (beat === 0 && (M.accent || !pro.is()) ? 2 : 1) : 0;
      click(nextTime, level);
      if (onBeat) queue.push({ t: nextTime, beat });
      tickIdx++;
      if (tickIdx % (s * M.beats) === 0) {
        bar++;
        if (pro.is() && M.trainer && bar % Math.max(1, M.every) === 0 && M.bpm < M.max) {
          setBpm(Math.min(M.max, M.bpm + Math.max(1, +M.step)), true);
          toast("Speed trainer: " + M.bpm + " BPM");
        }
      }
      nextTime += 60 / M.bpm / s;
    }
  }
  (function draw() {
    if (running) {
      const now = ac().currentTime;
      while (queue.length && queue[0].t <= now) {
        const q = queue.shift();
        document.querySelectorAll("#beatDots i").forEach((el, i) => el.classList.toggle("on", i === q.beat));
      }
    }
    requestAnimationFrame(draw);
  })();

  function startM() {
    if (window.PH.tuner) window.PH.tuner.stop();
    const c = ac(); running = true; tickIdx = 0; bar = 0; queue.length = 0;
    nextTime = c.currentTime + 0.06;
    timerId = setInterval(schedule, 25); schedule();
    $("metroGo").textContent = "Stop"; $("metroGo").classList.add("stop");
  }
  function stopM() {
    running = false; clearInterval(timerId);
    $("metroGo").textContent = "Start"; $("metroGo").classList.remove("stop");
    document.querySelectorAll("#beatDots i").forEach(el => el.classList.remove("on"));
  }
  $("metroGo").onclick = () => (running ? stopM() : startM());
  document.addEventListener("visibilitychange", () => { if (document.hidden && running) stopM(); });

  /* controls */
  let hold;
  const nudge = d => setBpm(M.bpm + d);
  [["bpmDown", -1], ["bpmUp", 1]].forEach(([id, d]) => {
    const b = $(id);
    b.onpointerdown = () => { nudge(d); let n = 0; hold = setInterval(() => nudge(d * (++n > 8 ? 5 : 1)), 160); };
    ["pointerup", "pointerleave", "pointercancel"].forEach(ev => b.addEventListener(ev, () => clearInterval(hold)));
  });
  $("bpmRange").oninput = e => setBpm(+e.target.value, true);
  $("beats").value = M.beats;
  $("beats").onchange = e => { M.beats = +e.target.value; save(); renderDots(); };

  const taps = [];
  $("tap").onclick = () => {
    const now = performance.now();
    if (taps.length && now - taps[taps.length - 1] > 2000) taps.length = 0;
    taps.push(now); if (taps.length > 6) taps.shift();
    if (taps.length >= 2) {
      const gaps = taps.slice(1).map((t, i) => t - taps[i]);
      setBpm(60000 / (gaps.reduce((a, b) => a + b) / gaps.length));
    }
  };

  // Pro controls: show them, but gate any change.
  const bindPro = (id, prop, read) => {
    const el = $(id);
    const sync = () => { if (el.type === "checkbox") el.checked = !!M[prop]; else el.value = M[prop]; };
    sync();
    el.addEventListener("pointerdown", e => { if (!pro.is()) { e.preventDefault(); pro.gate("metroPro"); } });
    el.addEventListener("focus", () => { if (!pro.is()) { el.blur(); } });
    el.onchange = () => { if (!pro.is()) { sync(); pro.gate("metroPro"); return; } M[prop] = read(el); save(); renderDots(); };
  };
  bindPro("sub", "sub", el => +el.value);
  bindPro("msound", "sound", el => el.value);
  bindPro("accent", "accent", el => el.checked);
  bindPro("trainer", "trainer", el => el.checked);
  bindPro("tStep", "step", el => Math.max(1, Math.min(20, +el.value || 4)));
  bindPro("tEvery", "every", el => Math.max(1, Math.min(32, +el.value || 4)));
  bindPro("tMax", "max", el => clampBpm(+el.value || 160));

  window.PH.metro = { stop: () => running && stopM() };
  pro.onChange(renderDots);
  setBpm(M.bpm, true); renderDots();
}
