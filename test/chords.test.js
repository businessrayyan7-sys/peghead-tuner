// Run: node test/chords.test.js — checks every chord shape and voicing plays exactly the right notes and fits one hand.
const fs = require("fs"), vm = require("vm");
const Pitch = require("../js/pitch.js");
const ctx = { window: { PH: { $: () => ({}), esc: s => s, state: { a4: 440 }, ac: () => ({}), pluck() {}, pro: { is: () => true, onChange() {} } }, Pitch } };
ctx.document = {};
let src = fs.readFileSync(__dirname + "/../js/chords.js", "utf8").replace(/pro\.onChange\(render\);\s*render\(\);/, "");
vm.runInNewContext(src, ctx);
const { shape, voicings, SLASH, QUALS, FREE, slashRoot, slashQual } = ctx.window.PH.chords;
const IV = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7],
  6: [0, 4, 7, 9], m6: [0, 3, 7, 9], 9: [0, 4, 7, 10, 14], add9: [0, 4, 7, 14], dim: [0, 3, 6], dim7: [0, 3, 6, 9], m7b5: [0, 3, 6, 10], aug: [0, 4, 8] };
const OPEN = [40, 45, 50, 55, 59, 64];
let bad = 0, n = 0;
const fail = (name, f, why) => { bad++; console.log("BAD", name, f.join(" "), why); };

// Shape checks: right pitch classes, nothing extra, right bass note, at most a 4-fret stretch, fits the 5-fret diagram.
function check(name, f, root, iv, bass) {
  n++;
  if (f.length !== 6) return fail(name, f, "not 6 strings");
  const pcs = new Set(f.map((x, i) => (x < 0 ? null : (OPEN[i] + x) % 12)).filter(x => x !== null));
  const want = new Set(iv.map(i => (root + i) % 12));
  const extra = [...pcs].filter(p => !want.has(p) && p !== bass);
  // A plain perfect fifth may be left out of 7th, 6th and 9th chords.
  const omittable = iv.length > 3 ? (root + 7) % 12 : -1;
  const missing = [...want].filter(p => !pcs.has(p) && p !== omittable);
  const low = f.findIndex(x => x >= 0), bassPc = (OPEN[low] + f[low]) % 12;
  const fretted = f.filter(x => x > 0), lo = Math.min(...fretted), hi = Math.max(...fretted);
  const start = hi > 4 ? lo : 1;
  if (extra.length || missing.length) fail(name, f, { extra, missing });
  else if (bassPc !== bass) fail(name, f, "bass " + Pitch.NAMES[bassPc]);
  else if (fretted.length && hi - lo > 4) fail(name, f, "stretch " + (hi - lo));
  else if (hi > 14) fail(name, f, "too high");
  else if (fretted.length && hi - start > 4) fail(name, f, "off the diagram");
  else if (f.filter(x => x >= 0).length < Math.min(3, want.size)) fail(name, f, "too few strings");
}

for (let r = 0; r < 12; r++) for (const [q] of QUALS) {
  if (!IV[q]) { fail(q, [], "no intervals in test"); continue; }
  const name = Pitch.NAMES[r] + q, all = voicings(r, q);
  if (!all.length) fail(name, [], "no shape");
  if (all[0].join() !== shape(r, q).join()) fail(name, all[0], "first voicing is not the main shape");
  all.forEach((f, i) => check(name + (i ? ` (alt ${i})` : ""), f, r, IV[q], r));
  if (new Set(all.map(f => f.join())).size !== all.length) fail(name, [], "duplicate voicings");
}

for (const [name, f] of Object.entries(SLASH)) {
  const r = slashRoot(name), bass = Pitch.NAMES.indexOf(name.split("/")[1]);
  if (r < 0 || bass < 0) { fail(name, f, "bad name"); continue; }
  check(name, f, r, IV[slashQual(name)], bass);
}

// Free tier is exactly the 12 open chords it always was.
const wantFree = ["C", "D", "E", "G", "A", "Am", "Dm", "Em", "A7", "D7", "E7", "G7"];
if (FREE.join() !== wantFree.join()) fail("FREE", [], "free list changed");

const total = QUALS.length * 12;
console.log(`${n} shapes checked (${total} chords, ${n - total - Object.keys(SLASH).length} alternate voicings, ${Object.keys(SLASH).length} slash), ${bad} wrong`);
process.exit(bad ? 1 : 0);
