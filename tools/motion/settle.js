// Seats our body on the supports of the imported movements: hips and chest are moved until the skin meets the seat or pad, hands and feet staying
// where they are. Writes tools/motion/settle.json, which fit.js adds to motion/fix.js. Run it after convert.py and before fit.js.
const fs = require('fs'), root = require('path').join(__dirname, '..', '..');
const M = require(root + '/core/moves.js'), C = require(root + '/core/clips.js').LungeClips, {contact, supports} = require('./contact.js'), {VEC: V} = M;
const out = {}, only = process.argv.slice(2);
for (const id of only.length ? only : Object.keys(C.catalog())) {
  C.setFix(id); const held = supports(id);
  // a pulldown's bar comes to the top of the chest, a few centimetres under the shoulders
  let drop = 0;
  if (/pulldown/.test(id) && !/straight|single|kneeling/.test(id)) { const at = i => M.solvePose(M.cleanSpec({clip: id, movement: 'pulldown'}), i / 16).side[0], low = Array.from({length: 17}, (_, i) => at(i)).sort((a, b) => a.hand[1] - b.hand[1])[0]; drop = Math.max(0, Math.min(0.24, low.hand[1] - (low.sh[1] - 0.06))); if (drop) console.log(id, 'bar comes down', drop.toFixed(3), 'further, hand ahead of the shoulder', (low.hand[2] - low.sh[2]).toFixed(2)); }
  if (!held.length && !drop) continue;
  const fix = [0, 0, 0, 0, 0, 0, 0, +drop.toFixed(3), [0, 0, 0], [0, 0, 0], [0, 0, 0], [0, 0, 0]];
  // each body on its own: they aren't as thick as each other
  ['male', 'female'].forEach((sex, which) => {
    C.body(sex);
    for (let pass = 0; pass < 12; pass++) {
      C.setFix(id, fix); const seen = [0, 0.5].map(t => contact(id, t, sex)), move = {};
      for (const k of held) { const g = seen.map(c => c[k]).filter(Boolean); if (g.length) move[k] = V.mul(g[0].dir, Math.max(-0.08, Math.min(0.08, g.reduce((n, x) => n + x.gap, 0) / g.length))); }
      // with a back pad, the hips go towards it until they meet it (sliding up a seat under them) and the shoulders go by their own gap
      // the last passes leave the middle of the back out, so the parts that rest end up touching
      if (pass > 7) delete move.low;
      const seat = move.low ? V.add(move.seat || [0, 0, 0], move.low) : move.seat || move.back || move.front, back = move.back || move.front || move.seat; if (!seat) break;
      fix[8 + which * 2] = V.add(fix[8 + which * 2], seat); fix[9 + which * 2] = V.add(fix[9 + which * 2], back);
    }
  });
  C.body('male');
  if (fix.slice(8).flat().some(v => Math.abs(v) > 0.16)) continue; // that far off, it isn't resting on it
  C.setFix(id, fix);
  out[id] = {held, drop: fix[7], fix: fix.slice(8).map(v => v.map(x => +x.toFixed(3)))};
}
if (!only.length) fs.writeFileSync(__dirname + '/settle.json', JSON.stringify(out));
else console.log(JSON.stringify(out));
console.log(Object.keys(out).length, 'movements seated');
