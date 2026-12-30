// Makes imported movements pass our own checks where a small correction can: elbow swung round, hand rolled, hands wider, shoulder raised, upper
// arm held still (see pose in core/clips.js). What still fails is listed in CLIP_SKIP, and our own movements are used for it.
//   node tools/motion/fit.js      writes motion/fix.js and CLIP_SKIP in core/clip-match.js. Run it after convert.py.
//   node tools/motion/fit.js id   only tries those, and prints what it finds.
const fs = require('fs'), path = require('path'), root = path.join(__dirname, '..', '..');
const M = require(root + '/core/moves.js'), R = require(root + '/test/clips-rules.js');
const ids = M.VEC && Object.keys(require(root + '/core/clips.js').LungeClips.catalog());
const C = require(root + '/core/clips.js').LungeClips;
const STEPS = [[-1, -0.6, -0.3, 0.3, 0.6, 1], [-1.2, -0.6, -0.3, 0.3, 0.6, 1.2], [-0.08, -0.04, 0.04, 0.08], [-0.04, -0.02, 0.02, 0.04], [0.6, 0.85, 1], [0.01, 0.02, 0.04], [-0.5, -0.25, 0.25, 0.5]];
const score = id => { const l = R.limits(id), f = R.faults(id); return {cost: l.cost + (FIRM.has(id) ? 2000 : 100) * f.length, limits: l.over, faults: f}; };
const fixes = {}, skip = {}, seated = fs.existsSync(__dirname + '/settle.json') ? require('./settle.json') : {};
// seen to be wrong on screen though the rules let them through, or only by bending our shoulder to fit
const SEEN = {'incline-machine-chest-press': 'finishes at face height, a forearm across the chest at the start',
  'barbell-squat': 'on our arm lengths the elbows cannot stay under the bar without the shoulder turning out past 90 degrees',
  'front-squat': 'elbows drop low in front, which loses the bar',
  'barbell-reverse-lunge': 'the arms come out straight to the sides to hold the bar on the back', 'alternating-barbell-forward-lunges': 'the arms come out straight to the sides to hold the bar on the back'};
// where the search would otherwise give a coach's rule away to shave a degree off a joint limit
const FIRM = new Set(['machine-leg-press']);
const only = process.argv.slice(2);
for (const id of only.length ? only : ids) {
  if (SEEN[id]) { skip[id] = [SEEN[id]]; C.setFix(id); continue; }
  // seated on its support first, and kept there
  const rest = seated[id] ? seated[id].fix : [];
  let fix = [0, 0, 0, 0, 0, 0, 0, seated[id] ? seated[id].drop : 0, ...rest]; C.setFix(id, fix); let best = score(id);
  for (let pass = 0; pass < 4 && best.cost > 0; pass++) {
    let pick = null;
    STEPS.forEach((steps, n) => { for (const step of steps) { const next = fix.slice(); next[n] = n === 4 ? step : next[n] + step; if (Math.abs(next[1]) > 1.6 || Math.abs(next[2]) > 0.12 || Math.abs(next[3]) > 0.05 || Math.abs(next[0]) > 1.6 || Math.abs(next[5]) > 0.08 || Math.abs(next[6]) > 1) continue; C.setFix(id, next); const s = score(id); if (s.cost < best.cost - 1e-6) { best = s; pick = next; } } });
    if (!pick) break; fix = pick; C.setFix(id, fix);
  }
  if (best.cost > 0) { skip[id] = [...Object.entries(best.limits).map(([k, v]) => `${k} ${+v.toFixed(v < 1 ? 3 : 0)}`), ...best.faults]; C.setFix(id); }
  else if (fix.some(v => (Array.isArray(v) ? v.some(Boolean) : v))) { fixes[id] = fix.map(v => (Array.isArray(v) ? v : +v.toFixed(3))); C.setFix(id, fixes[id]); }
}
if (only.length) { for (const id of only) console.log(id, skip[id] ? 'FAILS ' + skip[id].join('; ') : 'passes ' + JSON.stringify(fixes[id] || [])); process.exit(0); }
fs.writeFileSync(root + '/motion/fix.js', '/* Made by tools/motion/fit.js */\nLungeClips.fix(' + JSON.stringify(fixes) + ');\n');
const file = root + '/core/clip-match.js';
fs.writeFileSync(file, fs.readFileSync(file, 'utf8').replace(/const CLIP_SKIP = new Set\(`[^`]*`/, 'const CLIP_SKIP = new Set(`' + Object.keys(skip).join(' ') + '`'));
fs.writeFileSync(path.join(root, 'tools/motion/left-out.txt'), Object.entries(skip).map(([id, why]) => `${id}: ${why.join('; ')}`).join('\n') + '\n');
console.log(ids.length, 'movements:', ids.length - Object.keys(skip).length, 'used,', Object.keys(fixes).length, 'of them corrected,', Object.keys(skip).length, 'left out');
