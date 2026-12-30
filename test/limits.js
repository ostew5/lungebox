// The movement of John and Jane: every exercise, both bodies, stays inside what a body can do, holds its gear and never jumps.
const A = require('assert'), path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), L = require(dir + '/ui/person.js');
const {VEC: V} = M, rad = Math.PI / 180, ROM = M.JOINT_LIMITS;
// measuring a solved body and how far past its limits it is: the same code the phone checks its own movements with
const {measure, over} = require(dir + '/core/checks.js').MoveChecks;
/** Every movement with every load, bench and grip, 17 moments, both bodies. seen(name, spec, t, sex, results, solved, J) */
function sweep(seen, only) {
  const rigs = {female: L.rig('female'), male: L.rig('male')};
  for (const movement of only || Object.keys(M.MOVES)) for (const load in M.LOADS) for (const bench in M.BENCHES) for (const grip in M.GRIPS) {
    const spec = M.cleanSpec({movement, load, bench, grip, main: ['Chest']});
    for (const sex of ['female', 'male']) {
      const R = rigs[sex], rom = M.JOINT_LIMITS && M.JOINT_LIMITS[sex];
      for (let i = 0; i <= 16; i++) { const J = M.solvePose(spec, i / 16), opts = {...L.hands(spec), ...(M.handOpts && M.handOpts(spec, i / 16)), rom}, p = L.solve(R, J, opts); seen(movement, spec, i, sex, measure(R, p, J, spec, opts), p, J); }
    }
  }
}
// ---- every movement, load, bench and grip, 17 moments, both bodies
module.exports = {ROM, measure, over, sweep};
if (require.main !== module) return; // test/form.js borrows the measuring
const LOCKED = {overhead_press: [1, 'elbowFlex'], bench_press: [1, 'elbowFlex'], pull_up: [0, 'elbowFlex'], dead_hang: [0, 'elbowFlex'], dip: [0, 'elbowFlex'], push_up: [0, 'elbowFlex'], deadlift: [1, 'elbowFlex', 'kneeFlex'], squat: [0, 'kneeFlex'], shrug: [0, 'elbowFlex']}; // moment, joints that are straight there
const broke = {}; let last = null, was = '';
sweep((m, spec, i, sex, res, p) => {
  const at = [m, spec.load, spec.bench, spec.grip, sex, i].join('/');
  for (const r of res) if (over(sex, r) > (r[0] === 'hand' || r[0] === 'foot' ? 0 : 0.5)) broke[m + ' ' + r[0]] = at + ' ' + r[1].toFixed(3);
  const lock = LOCKED[m]; if (lock && i === lock[0] * 16 && spec.grip === 'normal' && spec.bench !== 'seated') for (const name of lock.slice(1)) for (const r of res) if (r[0] === name && r[1] > 12) broke[m + ' not locked out, ' + name] = at + ' ' + r[1].toFixed(1);
  // nothing jumps from one moment to the next: no bone turns more than a quarter turn or moves more than 20 cm
  const k = at.slice(0, at.lastIndexOf('/'));
  if (k === was) p.Q.forEach((q, b) => { const o = last.Q[b], turn = 2 * Math.acos(Math.min(1, Math.abs(q[0] * o[0] + q[1] * o[1] + q[2] * o[2] + q[3] * o[3]))) / rad, move = V.len(V.sub(V.mul(p.H[b], p.k), V.mul(last.H[b], last.k))); if (turn > 90 || move > 0.2) broke[m + ' jumps'] = at + ' bone ' + b + ' ' + turn.toFixed(0) + ' deg ' + move.toFixed(2) + ' m'; });
  last = p; was = k;
});
A.deepStrictEqual(broke, {});
console.log('limits ok');
