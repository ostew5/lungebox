// The imported movements the app uses: each inside the joint limits and coach's rules, resting on its seat or pad, and matched to the right names.
const assert = require('assert'), fs = require('fs'), path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), R = require('./clips-rules.js'), {CLIP_FOR, CLIP_SKIP, clipFor} = require(dir + '/core/clip-match.js'), {LIBRARY} = require(dir + '/core/exercises.js');
const C = require(dir + '/core/clips.js').LungeClips, catalog = C.catalog(), used = Object.keys(catalog).filter(id => !CLIP_SKIP.has(id));

assert(used.length >= 450, `only ${used.length} imported movements in use`);
const bad = [];
for (const id of used) { const over = Object.keys(R.limits(id).over), faults = R.faults(id); if (over.length || faults.length) bad.push(`${id}: ${[...over, ...faults].join('; ')}`); }
assert.deepStrictEqual(bad, [], 'movements in use that fail the checks: run tools/motion/fit.js');

// every name in the table points at a movement that exists, and one left out is never picked
for (const e of LIBRARY) { const id = CLIP_FOR[e.name]; if (!id) continue; assert(catalog[id], `${e.name}: no movement ${id}`); assert.strictEqual(clipFor(e.name, e.equip), CLIP_SKIP.has(id) ? null : id, e.name); }
assert.strictEqual(clipFor('Lat Pulldown (Cable)', 'Cable'), 'lat-pulldown');
assert.strictEqual(clipFor('Running', 'None'), null);
// a press that goes the wrong way is left to our own drawing
assert(CLIP_SKIP.has('machine-chest-press'), 'the machine chest press pushes upward');
const chest = M.matchSpec({name: 'Chest Press (Machine)', equipment: 'Machine', muscle: 'Chest'});
assert(chest && !chest.clip && chest.movement === 'machine_chest_press');
// a row lights the lats in full along with the upper back
const row = M.matchSpec({name: 'Seated Cable Row - V Grip (Cable)', equipment: 'Cable', muscle: 'Upper back', others: ['Lats', 'Biceps']});
assert.deepStrictEqual([row.main, row.helping], [['Upper back', 'Lats'], ['Biceps']]);

// a pulldown's bar comes down with the hands to the top of the chest
const at = M.cleanSpec({clip: 'lat-pulldown', movement: 'pulldown'}), J = M.solvePose(at, 0.5), side = J.side[0];
assert(side.hand[1] < side.sh[1] - 0.015, 'hands finish under the shoulders, the bar at the collarbones');

// the big lifts: retargeted to our body where theirs works on it (and held to every rule above), ours where it doesn't
for (const id of ['barbell-deadlift', 'dumbbell-goblet-squat', 'forward-lunge', 'dumbbell-reverse-lunge', 'machine-leg-press', 'machine-seated-cable-row']) assert(used.includes(id), `${id} should be in use`);
// a racked bar lies on our skin and the elbows are under it: nobody holds a squat bar with the arms straight out
for (const id of ['barbell-squat', 'smith-machine-squat', 'front-squat']) {
  assert(used.includes(id), `${id} should be in use`);
  for (const t of [0, 0.5]) { const J = M.solvePose(M.cleanSpec({clip: id, movement: 'squat'}), t); for (const s of J.side) { const grip = s.hand[0] / s.sh[0]; assert(grip > 1.5 && grip < 1.9, `${id} grip ${grip}`); if (t === 0) assert(s.elbow[1] < s.hand[1] - 0.08, `${id}: elbows under the bar`); } }
}
// a lunge's step is spread over time: no foot crosses more than 25 cm between two of the 33 moments the rules look at
const foot = (t, i) => M.solvePose(M.cleanSpec({clip: 'dumbbell-reverse-lunge', movement: 'lunge'}), t).side[i].foot;
for (let i = 1; i <= 32; i++) for (const s of [0, 1]) assert(M.VEC.len(M.VEC.sub(foot(i / 32, s), foot((i - 1) / 32, s))) < 0.25, `the step jumps at ${i}/32`);
// our own squat holds the bar no wider than the widest the reference photos show for a squat, plus the usual allowance
const sq = M.solvePose(M.cleanSpec({movement: 'squat', load: 'barbell'}), 0).side[0]; assert(sq.hand[0] < 0.43 && sq.elbow[1] < sq.hand[1], 'squat hands and elbows');
// what ships stays small, and carries both licences
const size = re => fs.readdirSync(path.join(dir, 'motion')).filter(f => re.test(f)).reduce((n, f) => n + fs.statSync(path.join(dir, 'motion', f)).size, 0);
assert(size(/^m-.*\.js$/) < 4e6, 'machines under 4 MB'); assert(size(/^c-.*\.js$/) < 2.4e6, 'movements about 1 MB of data');
for (const f of ['LICENSE.txt', 'gym3d-LICENSE.txt']) assert(/MIT License/.test(fs.readFileSync(path.join(dir, 'motion', f), 'utf8')), f);
console.log('clips ok:', used.length, 'in use');
