// The rules an imported movement has to pass to be used: the same limits and the same coach's rules as our own (test/limits.js, test/form.js).
const path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), L = require(dir + '/ui/person.js'), T = require('./limits.js'), F = require('./form.js'), {LIBRARY} = require(dir + '/core/exercises.js'), {CLIP_FOR} = require(dir + '/core/clip-match.js');
const rigs = {female: L.rig('female'), male: L.rig('male')};
// the drawn movement whose coach's rules apply to an imported one: that of the library exercise it stands for
const rulesFor = {};
for (const e of LIBRARY) { const id = CLIP_FOR[e.name], s = id && M.drawnSpec({name: e.name, equipment: e.equip, muscle: e.muscle}); if (s && !rulesFor[id]) rulesFor[id] = s; }
/** How far an imported movement is from passing: 0 passes. quick: the limits only, as one number to shrink. */
function limits(id) {
  const spec = M.cleanSpec({clip: id, movement: 'curl', main: ['Chest']}), over = {}; let cost = 0;
  const miss = (what, much, weight) => { if (much > 0) { over[what] = Math.max(over[what] || 0, much); cost += much * weight; } };
  for (const sex in rigs) {
    let last = null;
    // an imported path is a whole rep, out and back, so twice the moments of one of ours gives the same step from each to the next
    for (let i = 0; i <= 32; i++) {
      const J = M.solvePose(spec, i / 32), opts = {...L.hands(spec), ...M.handOpts(spec, i / 32), rom: M.JOINT_LIMITS[sex]}, p = L.solve(rigs[sex], J, opts);
      for (const r of T.measure(rigs[sex], p, J, spec, opts)) { const end = r[0] === 'hand' || r[0] === 'foot'; miss(r[0], T.over(sex, r) - (end ? 0 : 0.5), end ? 1000 : 1); }
      for (const q of M.bodyShapes(J)) miss('floor', -0.035 - Math.min(q.a[1] - q.ra, q.b[1] - q.rb), 1000);
      if (last) p.Q.forEach((q, b) => { const o = last.Q[b]; miss('jump', 2 * Math.acos(Math.min(1, Math.abs(q[0] * o[0] + q[1] * o[1] + q[2] * o[2] + q[3] * o[3]))) * 180 / Math.PI - 90, 1); miss('leap', M.VEC.len(M.VEC.sub(M.VEC.mul(p.H[b], p.k), M.VEC.mul(last.H[b], last.k))) - 0.2, 1000); });
      last = p;
    }
  }
  return {cost, over};
}
/** An imported path is the whole rep, out and back. The rules look at it from one end to the other: from where it turns round to where it starts,
 *  whichever way round matches our own movement's start and end. */
function span(id, drawn) {
  const at = t => M.solvePose(M.cleanSpec({...drawn, clip: id}), t), from = at(0), {VEC: V} = M;
  const apart = (a, b) => a.side.reduce((n, s, i) => { const o = b.side[i]; return n + V.len(V.sub(V.sub(s.hand, s.sh), V.sub(o.hand, o.sh))) + V.len(V.sub(V.sub(s.foot, s.hip), V.sub(o.foot, o.hip))); }, Math.abs(a.p[1] - b.p[1]) + V.len(V.sub(a.up, b.up)));
  let turn = 0.5, most = 0; for (let i = 1; i < 32; i++) { const d = apart(from, at(i / 32)); if (d > most) { most = d; turn = i / 32; } }
  const ours = t => M.solvePose(M.cleanSpec(drawn), t), J = at(turn);
  return apart(from, ours(0)) + apart(J, ours(1)) <= apart(J, ours(0)) + apart(from, ours(1)) ? [0, turn] : [turn, 0];
}
/** The coach's rules it breaks, where it stands for a library exercise. */
function faults(id) {
  const s = rulesFor[id]; if (!s) return [];
  const before = F.faults.length; F.check(s.movement, {...s, clip: id, span: span(id, s)}); return [...new Set(F.faults.splice(before).map(x => x.replace(/ at \d+\/\d+/, '').replace(' (Jane)', '')))];
}
module.exports = {limits, faults, rulesFor};
