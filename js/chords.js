/* Chord library for 6-string guitar in standard tuning. Open shapes where they exist, E- and A-shape barres otherwise. */
{
  const { $, esc, state, ac, pluck, pro } = window.PH;
  const { NAMES, freqOf } = window.Pitch;
  const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
  const X = -1;
  const QUALS = [
    ["", "Major"], ["m", "Minor"], ["7", "7th"], ["maj7", "Major 7th"], ["m7", "Minor 7th"], ["sus2", "Sus2"], ["sus4", "Sus4"], ["5", "Power"]
  ];
  const OPEN = {
    C: [X, 3, 2, 0, 1, 0], D: [X, X, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], G: [3, 2, 0, 0, 0, 3], A: [X, 0, 2, 2, 2, 0],
    Am: [X, 0, 2, 2, 1, 0], Dm: [X, X, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0],
    C7: [X, 3, 2, 3, 1, 0], D7: [X, X, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], A7: [X, 0, 2, 0, 2, 0], B7: [X, 2, 1, 2, 0, 2],
    Cmaj7: [X, 3, 2, 0, 0, 0], Dmaj7: [X, X, 0, 2, 2, 2], Emaj7: [0, 2, 1, 1, 0, 0], Fmaj7: [X, X, 3, 2, 1, 0], Gmaj7: [3, 2, 0, 0, 0, 2], Amaj7: [X, 0, 2, 1, 2, 0],
    Am7: [X, 0, 2, 0, 1, 0], Dm7: [X, X, 0, 2, 1, 1], Em7: [0, 2, 2, 0, 3, 0],
    Asus2: [X, 0, 2, 2, 0, 0], Dsus2: [X, X, 0, 2, 3, 0], Asus4: [X, 0, 2, 2, 3, 0], Dsus4: [X, X, 0, 2, 3, 3], Esus4: [0, 2, 2, 2, 0, 0],
    E5: [0, 2, 2, X, X, X], A5: [X, 0, 2, 2, X, X], D5: [X, X, 0, 2, 3, X], G5: [3, 5, 5, X, X, X]
  };
  const FREE = ["C", "D", "E", "G", "A", "Am", "Dm", "Em", "A7", "D7", "E7", "G7"];
  const E_SHAPE = { "": [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], maj7: [0, X, 1, 1, 0, X], m7: [0, 2, 0, 0, 0, 0], sus2: [0, 2, 4, 4, 0, 0], sus4: [0, 2, 2, 2, 0, 0], 5: [0, 2, 2, X, X, X] };
  const A_SHAPE = { "": [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], 7: [X, 0, 2, 0, 2, 0], maj7: [X, 0, 2, 1, 2, 0], m7: [X, 0, 2, 0, 1, 0], sus2: [X, 0, 2, 2, 0, 0], sus4: [X, 0, 2, 2, 3, 0], 5: [X, 0, 2, 2, X, X] };

  function shape(root, q) {
    const name = NAMES[root] + q;
    if (OPEN[name]) return OPEN[name];
    const bE = (root - 4 + 12) % 12, bA = (root - 9 + 12) % 12;
    const [b, base] = bA < bE ? [bA, A_SHAPE[q]] : [bE, E_SHAPE[q]];
    return base.map(f => (f === X ? X : f + b));
  }

  function diagram(frets, name) {
    const played = frets.filter(f => f > 0), max = Math.max(0, ...played), min = played.length ? Math.min(...played) : 0;
    const start = max > 4 ? min : 1;
    const W = 120, H = 140, L = 18, T = 30, gw = (W - 2 * L) / 5, gh = 20;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${frets.map(f => (f === X ? "x" : f)).join(" ")}">`;
    s += start === 1 ? `<rect x="${L}" y="${T - 4}" width="${W - 2 * L}" height="5" fill="currentColor"/>` : `<text x="${L - 6}" y="${T + 14}" text-anchor="end" font-size="12" fill="currentColor">${start}</text>`;
    for (let i = 0; i <= 5; i++) s += `<line x1="${L}" y1="${T + i * gh}" x2="${W - L}" y2="${T + i * gh}" stroke="currentColor" stroke-opacity=".5"/>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${L + i * gw}" y1="${T}" x2="${L + i * gw}" y2="${T + 5 * gh}" stroke="currentColor" stroke-width="${1.6 - i * 0.15}"/>`;
    // barre: same lowest fret on 3+ strings including the lowest played string
    const lowIdx = frets.findIndex(f => f !== X);
    if (min > 0 && frets.filter(f => f === min).length >= 3 && frets[lowIdx] === min) {
      const last = frets.lastIndexOf(min), y = T + (min - start + 0.5) * gh;
      s += `<line x1="${L + lowIdx * gw}" y1="${y}" x2="${L + last * gw}" y2="${y}" class="dot-ink" stroke-width="12" stroke-linecap="round"/>`;
    }
    frets.forEach((f, i) => {
      const x = L + i * gw;
      if (f === X) s += `<text x="${x}" y="${T - 10}" text-anchor="middle" font-size="12" fill="currentColor">×</text>`;
      else if (f === 0) s += `<circle cx="${x}" cy="${T - 14}" r="4" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
      else s += `<circle cx="${x}" cy="${T + (f - start + 0.5) * gh}" r="6" class="dot"/>`;
    });
    return s + "</svg>";
  }

  function strum(frets) {
    const c = ac(), t0 = c.currentTime + 0.02;
    frets.forEach((f, i) => { if (f !== X) pluck(freqOf(OPEN_MIDI[i] + f, state.a4), t0 + i * 0.035, 0.45); });
  }

  let root = 0, qual = "all";
  function render() {
    $("roots").innerHTML = NAMES.map((n, i) => `<button class="chip${i === root ? " on" : ""}" data-r="${i}" aria-pressed="${i === root}">${n}</button>`).join("");
    $("quals").innerHTML = [["all", "All"]].concat(QUALS).map(([q, l]) => `<button class="chip${q === qual ? " on" : ""}" data-q="${q}" aria-pressed="${q === qual}">${l}</button>`).join("");
    const list = QUALS.filter(([q]) => qual === "all" || q === qual).map(([q, l]) => {
      const name = NAMES[root] + q, free = FREE.includes(name), open = pro.is() || free;
      return `<button class="chord${open ? "" : " locked"}" data-name="${esc(name)}" data-q="${q}">
        <b>${esc(name)}</b>${diagram(shape(root, q), name)}<span>${open ? esc(l) : "Pro"}</span></button>`;
    });
    $("chordGrid").innerHTML = list.join("");
  }
  $("roots").onclick = e => { const b = e.target.closest("[data-r]"); if (b) { root = +b.dataset.r; render(); } };
  $("quals").onclick = e => { const b = e.target.closest("[data-q]"); if (b) { qual = b.dataset.q; render(); } };
  $("chordGrid").onclick = e => {
    const b = e.target.closest(".chord"); if (!b) return;
    const play = () => strum(shape(root, b.dataset.q));
    if (b.classList.contains("locked")) pro.gate("chords", play); else play();
  };
  pro.onChange(render);
  render();
  window.PH.chords = { shape, OPEN, FREE };
}
