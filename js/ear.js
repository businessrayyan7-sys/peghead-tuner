/* Ear training (Pro): name the string, the note (against an A reference) or the interval. */
{
  const { $, esc, state, save, ac, pluck, pro } = window.PH;
  const { NAMES, freqOf } = window.Pitch;
  const INTERVALS = ["Minor 2nd", "Major 2nd", "Minor 3rd", "Major 3rd", "Perfect 4th", "Tritone", "Perfect 5th", "Minor 6th", "Major 6th", "Minor 7th", "Major 7th", "Octave"];
  const HINTS = {
    strings: "Listen, then pick which string of your current tuning was played.",
    notes: "You hear an A first, then a mystery note above it. Name the note.",
    intervals: "Two notes, low then high. Name the distance between them."
  };
  let q = null, right = 0, total = 0, streak = 0;

  function answers() {
    const m = state.ear.mode;
    if (m === "strings") {
      const ss = window.PH.tuner.strings();
      return ss.map((s, i) => [i, `${ss.length - i} · ${NAMES[s.m % 12]}`]);
    }
    if (m === "notes") return NAMES.map((n, i) => [i, n]);
    return INTERVALS.map((n, i) => [i + 1, n]);
  }
  function renderAnswers() {
    $("earAnswers").className = "answers " + state.ear.mode;
    $("earAnswers").innerHTML = answers().map(([v, l]) => `<button class="ans" data-v="${v}">${esc(l)}</button>`).join("");
    $("earHint").textContent = HINTS[state.ear.mode];
    document.querySelectorAll("#earModes button").forEach(b => b.setAttribute("aria-selected", b.dataset.m === state.ear.mode));
    $("earBest").textContent = state.ear.best;
  }
  function play() {
    const c = ac(), t = c.currentTime + 0.05, f = m => freqOf(m, state.a4);
    if (q.mode === "strings") pluck(f(q.midi), t);
    else if (q.mode === "notes") { pluck(f(57), t); pluck(f(q.midi), t + 1.1); }
    else { pluck(f(q.low), t); pluck(f(q.low + q.ans), t + 0.9); }
  }
  function next() {
    const mode = state.ear.mode, r = n => Math.floor(Math.random() * n);
    if (mode === "strings") {
      const ss = window.PH.tuner.strings(), i = r(ss.length);
      q = { mode, ans: i, midi: ss[i].m };
    } else if (mode === "notes") {
      const midi = 58 + r(12);                        // A#3 .. A4, above the A3 reference
      q = { mode, ans: midi % 12, midi };
    } else {
      q = { mode, ans: 1 + r(12), low: 48 + r(12) };
    }
    document.querySelectorAll(".ans").forEach(b => b.classList.remove("good", "bad"));
    play();
  }
  $("earPlay").onclick = () => pro.gate("ear", next);
  $("earRepeat").onclick = () => pro.gate("ear", () => (q ? play() : next()));
  $("earModes").onclick = e => {
    const b = e.target.closest("[data-m]"); if (!b) return;
    state.ear.mode = b.dataset.m; save(); q = null; renderAnswers();
  };
  $("earAnswers").onclick = e => {
    const b = e.target.closest(".ans"); if (!b) return;
    if (!pro.is()) { pro.gate("ear"); return; }
    if (!q) { next(); return; }
    const ok = +b.dataset.v === q.ans;
    total++;
    if (ok) { right++; streak++; b.classList.add("good"); }
    else {
      streak = 0; b.classList.add("bad");
      const good = document.querySelector(`.ans[data-v="${q.ans}"]`); if (good) good.classList.add("good");
    }
    if (streak > state.ear.best) { state.ear.best = streak; save(); }
    $("earScore").textContent = `${right}/${total}`; $("earStreak").textContent = streak; $("earBest").textContent = state.ear.best;
    q = null;
    if (ok) setTimeout(next, 700);
  };
  window.PH.ear = { render: renderAnswers };
  renderAnswers();
}
