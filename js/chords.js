/* Chord library for 6-string guitar in standard tuning. Open shapes where they exist, E- and A-shape barres otherwise, alternate voicings up the neck, and common slash chords. */
{
  const { $, esc, state, ac, pluck, pro } = window.PH;
  const { NAMES, freqOf } = window.Pitch;
  const OPEN_MIDI = [40, 45, 50, 55, 59, 64];
  const X = -9; // muted string (not -1: movable shapes use -1 for "one fret behind the root")
  const QUALS = [
    ["", "Major"], ["m", "Minor"], ["7", "7th"], ["maj7", "Major 7th"], ["m7", "Minor 7th"], ["sus2", "Sus2"], ["sus4", "Sus4"], ["5", "Power"],
    ["6", "6th"], ["m6", "Minor 6th"], ["9", "9th"], ["add9", "Add9"], ["dim", "Dim"], ["dim7", "Dim7"], ["m7b5", "Half-dim"], ["aug", "Aug"]
  ];
  const OPEN = {
    C: [X, 3, 2, 0, 1, 0], D: [X, X, 0, 2, 3, 2], E: [0, 2, 2, 1, 0, 0], G: [3, 2, 0, 0, 0, 3], A: [X, 0, 2, 2, 2, 0],
    Am: [X, 0, 2, 2, 1, 0], Dm: [X, X, 0, 2, 3, 1], Em: [0, 2, 2, 0, 0, 0],
    C7: [X, 3, 2, 3, 1, 0], D7: [X, X, 0, 2, 1, 2], E7: [0, 2, 0, 1, 0, 0], G7: [3, 2, 0, 0, 0, 1], A7: [X, 0, 2, 0, 2, 0], B7: [X, 2, 1, 2, 0, 2],
    Cmaj7: [X, 3, 2, 0, 0, 0], Dmaj7: [X, X, 0, 2, 2, 2], Emaj7: [0, 2, 1, 1, 0, 0], Fmaj7: [X, X, 3, 2, 1, 0], Gmaj7: [3, 2, 0, 0, 0, 2], Amaj7: [X, 0, 2, 1, 2, 0],
    Am7: [X, 0, 2, 0, 1, 0], Dm7: [X, X, 0, 2, 1, 1], Em7: [0, 2, 2, 0, 3, 0],
    Asus2: [X, 0, 2, 2, 0, 0], Dsus2: [X, X, 0, 2, 3, 0], Asus4: [X, 0, 2, 2, 3, 0], Dsus4: [X, X, 0, 2, 3, 3], Esus4: [0, 2, 2, 2, 0, 0],
    E5: [0, 2, 2, X, X, X], A5: [X, 0, 2, 2, X, X], D5: [X, X, 0, 2, 3, X], G5: [3, 5, 5, X, X, X],
    C6: [X, 3, 2, 2, 1, 0], D6: [X, X, 0, 2, 0, 2], G6: [3, 2, 0, 0, 0, 0], Dm6: [X, X, 0, 2, 0, 1],
    Cadd9: [X, 3, 2, 0, 3, 0], Gadd9: [3, X, 0, 2, 0, 3],
    Caug: [X, 3, 2, 1, 1, 0], Daug: [X, X, 0, 3, 3, 2], Gaug: [3, 2, 1, 0, 0, 3],
    Ddim: [X, X, 0, 1, 3, 1], Ddim7: [X, X, 0, 1, 0, 1], Edim7: [0, 1, 2, 0, 2, 0], Adim7: [X, 0, 1, 2, 1, 2],
    Dm7b5: [X, X, 0, 1, 1, 1], Em7b5: [0, 1, 2, 0, 3, 0]
  };
  const FREE = ["C", "D", "E", "G", "A", "Am", "Dm", "Em", "A7", "D7", "E7", "G7"];
  // Movable shapes, relative to the root's fret on the low E (E_SHAPE) or A (A_SHAPE) string. Negative = one fret behind the root.
  const E_SHAPE = { "": [0, 2, 2, 1, 0, 0], m: [0, 2, 2, 0, 0, 0], 7: [0, 2, 0, 1, 0, 0], maj7: [0, X, 1, 1, 0, X], m7: [0, 2, 0, 0, 0, 0], sus2: [0, 2, 4, 4, 0, 0], sus4: [0, 2, 2, 2, 0, 0], 5: [0, 2, 2, X, X, X],
    6: [0, 2, 2, 1, 2, 0], m6: [0, 2, 2, 0, 2, 0], 9: [0, 2, 0, 1, 0, 2], add9: [0, 2, 2, 1, 0, 2], dim: [0, 1, 2, 0, X, X], dim7: [0, X, -1, 0, -1, X], m7b5: [0, X, 0, 0, -1, X], aug: [0, 3, 2, 1, 1, 0] };
  const A_SHAPE = { "": [X, 0, 2, 2, 2, 0], m: [X, 0, 2, 2, 1, 0], 7: [X, 0, 2, 0, 2, 0], maj7: [X, 0, 2, 1, 2, 0], m7: [X, 0, 2, 0, 1, 0], sus2: [X, 0, 2, 2, 0, 0], sus4: [X, 0, 2, 2, 3, 0], 5: [X, 0, 2, 2, X, X],
    6: [X, 0, 2, 2, 2, 2], m6: [X, 0, 2, 2, 1, 2], 9: [X, 0, -1, 0, 0, 0], add9: [X, 0, 2, 4, 2, 0], dim: [X, 0, 1, 2, 1, X], dim7: [X, 0, 1, -1, 1, X], m7b5: [X, 0, 1, 0, 1, X], aug: [X, 0, 3, 2, 2, 1] };
  // Common slash chords (chord over a bass note), all open position.
  const SLASH = {
    "C/E": [0, 3, 2, 0, 1, 0], "C/G": [3, 3, 2, 0, 1, 0], "C/B": [X, 2, 2, 0, 1, 0], "D/F#": [2, X, 0, 2, 3, 2], "D/A": [X, 0, 0, 2, 3, 2], "D/C": [X, 3, 0, 2, 3, 2],
    "E/G#": [4, X, 2, 1, 0, 0], "F/C": [X, 3, 3, 2, 1, 1], "G/B": [X, 2, 0, 0, 3, 3], "G/D": [X, X, 0, 0, 0, 3], "A/C#": [X, 4, 2, 2, 2, 0],
    "Am/G": [3, 0, 2, 2, 1, 0], "Am/E": [0, 0, 2, 2, 1, 0], "Em/D": [X, X, 0, 0, 0, 0], "Em/B": [X, 2, 2, 0, 0, 0]
  };
  const slashRoot = n => NAMES.indexOf(n.split("/")[0].replace(/m$/, ""));
  const slashQual = n => (n.split("/")[0].endsWith("m") ? "m" : "");

  // Every movable voicing of a chord up the neck (E- and A-shape barres), lowest first.
  function movable(root, q) {
    const out = [];
    [[E_SHAPE, 4], [A_SHAPE, 9]].forEach(([set, open]) => {
      if (!set[q]) return;
      for (let b = (root - open + 12) % 12; b <= 14; b += 12) {
        const f = set[q].map(v => (v === X ? X : v + b));
        if (f.every(v => v === X || v >= 0) && Math.max(...f) <= 14) out.push(f);
      }
    });
    const lo = f => Math.min(...f.filter(v => v !== X));
    return out.sort((a, b) => lo(a) - lo(b));
  }
  // Main shape: the open chord where one exists, otherwise the lowest barre.
  function shape(root, q) {
    return OPEN[NAMES[root] + q] || movable(root, q)[0];
  }
  // Main shape plus alternate voicings up the neck, without duplicates.
  function voicings(root, q) {
    const seen = new Set(), list = [];
    [shape(root, q)].concat(movable(root, q)).forEach(f => { const k = f.join(); if (!seen.has(k)) { seen.add(k); list.push(f); } });
    return list;
  }
  const where = f => { const p = f.filter(v => v > 0); return f.includes(0) || !p.length ? "Open" : "Fret " + Math.min(...p); };

  function diagram(frets, name) {
    const played = frets.filter(f => f > 0), max = Math.max(0, ...played), min = played.length ? Math.min(...played) : 0;
    const start = max > 4 ? min : 1;
    const W = 120, H = 140, L = 18, T = 30, gw = (W - 2 * L) / 5, gh = 20;
    let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(name)}: ${frets.map(f => (f === X ? "x" : f)).join(" ")}">`;
    s += start === 1 ? `<rect x="${L}" y="${T - 4}" width="${W - 2 * L}" height="5" fill="currentColor"/>` : `<text x="${L - 6}" y="${T + 14}" text-anchor="end" font-size="12" fill="currentColor">${start}</text>`;
    for (let i = 0; i <= 5; i++) s += `<line x1="${L}" y1="${T + i * gh}" x2="${W - L}" y2="${T + i * gh}" stroke="currentColor" stroke-opacity=".5"/>`;
    for (let i = 0; i < 6; i++) s += `<line x1="${L + i * gw}" y1="${T}" x2="${L + i * gw}" y2="${T + 5 * gh}" stroke="currentColor" stroke-width="${1.6 - i * 0.15}"/>`;
    // barre: same lowest fret on 3+ strings including the lowest played string, with no open or muted string under it
    const lowIdx = frets.findIndex(f => f !== X);
    const last = frets.lastIndexOf(min);
    if (min > 0 && frets.filter(f => f === min).length >= 3 && frets[lowIdx] === min && frets.slice(lowIdx, last + 1).every(f => f >= min)) {
      const y = T + (min - start + 0.5) * gh;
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

  const LOCK = `<svg class="padlock" viewBox="0 0 24 24" aria-hidden="true"><path d="M7 10V7a5 5 0 0 1 10 0v3" fill="none" stroke="currentColor" stroke-width="2.4"/><rect x="4" y="10" width="16" height="12" rx="2" fill="currentColor"/><rect x="11" y="14" width="2" height="4" class="hole"/></svg>`;
  let root = 0, qual = "all", shown = [];
  // A tile. Locked tiles never get a diagram: just the name, a padlock and the Pro tag.
  function tile(i, name, frets, label, free) {
    if (!(free || pro.is())) return `<button class="chord locked" data-i="${i}" aria-label="${esc(name)}, Pro"><b>${esc(name)}</b>${LOCK}<span>Pro</span></button>`;
    shown[i] = frets;
    return `<button class="chord" data-i="${i}"><b>${esc(name)}</b>${diagram(frets, name)}<span>${esc(label)}</span></button>`;
  }
  function render() {
    $("roots").innerHTML = NAMES.map((n, i) => `<button class="chip${i === root ? " on" : ""}" data-r="${i}" aria-pressed="${i === root}"${qual === "slash" ? " disabled" : ""}>${n}</button>`).join("");
    $("quals").innerHTML = [["all", "All"]].concat(QUALS, [["slash", "Slash"]]).map(([q, l]) => `<button class="chip${q === qual ? " on" : ""}" data-q="${q}" aria-pressed="${q === qual}">${l}</button>`).join("");
    shown = [];
    let list;
    if (qual === "slash") {
      list = Object.keys(SLASH).map((n, i) => tile(i, n, SLASH[n], "Slash", false));
    } else if (qual === "all") {
      list = QUALS.map(([q, l], i) => { const name = NAMES[root] + q; return tile(i, name, shape(root, q), l, FREE.includes(name)); });
      Object.keys(SLASH).filter(n => slashRoot(n) === root).forEach(n => list.push(tile(list.length, n, SLASH[n], "Slash", false)));
    } else {
      const name = NAMES[root] + qual;
      list = voicings(root, qual).map((f, i) => tile(i, name, f, where(f), i === 0 && FREE.includes(name)));
    }
    $("chordGrid").innerHTML = list.join("");
  }
  $("roots").onclick = e => { const b = e.target.closest("[data-r]"); if (b) { root = +b.dataset.r; render(); } };
  $("quals").onclick = e => { const b = e.target.closest("[data-q]"); if (b) { qual = b.dataset.q; render(); } };
  $("chordGrid").onclick = e => {
    const b = e.target.closest(".chord"); if (!b) return;
    if (b.classList.contains("locked")) { pro.gate("chords"); return; }
    strum(shown[+b.dataset.i]);
  };
  pro.onChange(render);
  render();
  window.PH.chords = { shape, voicings, movable, OPEN, FREE, SLASH, QUALS, slashRoot, slashQual };
}
