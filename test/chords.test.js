// Run: node test/chords.test.js — checks every chord shape plays exactly the right notes.
const fs = require("fs"), vm = require("vm");
const Pitch = require("../js/pitch.js");
const ctx = { window: { PH: { $: () => ({}), esc: s => s, state: { a4: 440 }, ac: () => ({}), pluck() {}, pro: { is: () => true, onChange() {} } }, Pitch } };
ctx.document = {}; 
let src = fs.readFileSync(__dirname + "/../js/chords.js", "utf8").replace(/pro\.onChange\(render\);\s*render\(\);/, "");
vm.runInNewContext(src, ctx);
const { shape } = ctx.window.PH.chords;
const IV = { "": [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], maj7: [0, 4, 7, 11], m7: [0, 3, 7, 10], sus2: [0, 2, 7], sus4: [0, 5, 7], 5: [0, 7] };
const OPEN = [40, 45, 50, 55, 59, 64];
let bad = 0, n = 0;
for (let r = 0; r < 12; r++) for (const q in IV) {
  const f = shape(r, q), pcs = new Set(f.map((x, i) => (x < 0 ? null : (OPEN[i] + x) % 12)).filter(x => x !== null));
  const want = new Set(IV[q].map(i => (r + i) % 12));
  const extra = [...pcs].filter(p => !want.has(p)), lowest = f.findIndex(x => x >= 0);
  const bassOk = (OPEN[lowest] + f[lowest]) % 12 === r;
  const missing = [...want].filter(p => !pcs.has(p) && !(q.includes("7") && p === (r + 7) % 12));
  n++;
  if (extra.length || missing.length || !bassOk || Math.max(...f) > 14) { bad++; console.log("BAD", Pitch.NAMES[r] + q, f.join(" "), { extra, missing, bassOk }); }
}
console.log(`${n} chords, ${bad} wrong`);
process.exit(bad ? 1 : 0);
