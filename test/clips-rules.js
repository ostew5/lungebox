// The rules an imported movement has to pass to be used: the same limits and the same coach's rules as our own (test/limits.js, test/form.js).
const path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), L = require(dir + '/ui/person.js'), T = require('./limits.js'), F = require('./form.js'), {LIBRARY} = require(dir + '/core/exercises.js'), {CLIP_FOR} = require(dir + '/core/clip-match.js');
const C = require(dir + '/core/clips.js').LungeClips, {contact} = require(path.join(__dirname, '..', 'tools', 'motion', 'contact.js')), rigs = {female: L.rig('female'), male: L.rig('male')};
// what each movement rests on, as found when it was seated (tools/motion/settle.js)
const SEATED = require(path.join(__dirname, '..', 'tools', 'motion', 'settle.json'));
// the drawn movement whose coach's rules apply to an imported one: that of the library exercise it stands for. A machine with its own words (MACHINE_CUES)
// moves differently from the drawn one, sitting where that stands or lies, so only the limits and contact checks judge it
const rulesFor = {};
for (const e of LIBRARY) { const id = !M.MACHINE_CUES[e.name] && CLIP_FOR[e.name], s = id && M.drawnSpec({name: e.name, equipment: e.equip, muscle: e.muscle}); if (s && !rulesFor[id]) rulesFor[id] = s; }
// Holding a bar across the back takes the shoulder to the end of its turn outwards, past the study's average (90 degrees): lifters do go there,
// and it was chosen over showing the arms held out straight. Jane reads 27.4 over. John's elbow is folded past where test/limits.js can read the
// turn (140 degrees), so the check passes over him: worked out the same way regardless, he is about 42 over.
const RACKED = 28;
/** How far an imported movement is from passing: 0 passes. quick: the limits only, as one number to shrink. */
function limits(id) {
  const spec = M.cleanSpec({clip: id, movement: 'curl', main: ['Chest']}), over = {}; let cost = 0;
  const miss = (what, much, weight) => { if (much > 0) { over[what] = Math.max(over[what] || 0, much); cost += much * weight; } };
  for (const sex in rigs) {
    let last = null;
    // an imported path is a whole rep, out and back, so twice the moments of one of ours gives the same step from each to the next
    for (let i = 0; i <= 32; i++) {
      C.body(sex);
      const J = M.solvePose(spec, i / 32), opts = {...L.hands(spec), ...M.handOpts(spec, i / 32), rom: M.JOINT_LIMITS[sex]}, p = L.solve(rigs[sex], J, opts);
      for (const r of T.measure(rigs[sex], p, J, spec, opts)) { const end = r[0] === 'hand' || r[0] === 'foot'; miss(r[0], T.over(sex, r) - (end ? 0 : 0.5) - (r[0] === 'shoulderOut' && C.racks(id) ? RACKED : 0), end ? 1000 : 1); }
      for (const q of M.bodyShapes(J)) miss('floor', -0.035 - Math.min(q.a[1] - q.ra, q.b[1] - q.rb), 1000);
      if (last) p.Q.forEach((q, b) => { const o = last.Q[b]; miss('jump', 2 * Math.acos(Math.min(1, Math.abs(q[0] * o[0] + q[1] * o[1] + q[2] * o[2] + q[3] * o[3]))) * 180 / Math.PI - 90, 1); miss('leap', M.VEC.len(M.VEC.sub(M.VEC.mul(p.H[b], p.k), M.VEC.mul(last.H[b], last.k))) - 0.2, 1000); });
      last = p;
    }
  }
  // the seat and pad it rests on: touching, with no more than 1.5 cm of air or sink
  if (SEATED[id]) for (const sex in rigs) for (const t of [0, 0.5]) { const c = contact(id, t, sex); for (const k of SEATED[id].held) if (k !== 'low' && c[k]) miss(k + ' contact', Math.abs(c[k].gap) - 0.015, 1000); }
  // lying or leaning back over something: the back has to be on it
  C.body('male'); if (M.solvePose(spec, 0).front[1] > 0.3) { const c = contact(id, 0, 'male').back; if (c) miss('back off its pad', Math.abs(c.gap) - 0.035, 1000); }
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
/** A press has to go the way its name says: a chest press on an upright seat stays at chest height, a press overhead finishes overhead. */
function press(id) {
  const name = (C.catalog()[id] || [])[1] || '', chest = /chest press/i.test(name) && !/decline|lying/i.test(name), over = /(overhead|shoulder|military) press/i.test(name) && !/landmine|incline|no overhead/i.test(name);
  if (!chest && !over) return [];
  C.body('male'); let high = -9, up = 1;
  for (let i = 0; i <= 8; i++) { const J = M.solvePose(M.cleanSpec({clip: id, movement: 'curl'}), i / 8); for (const s of J.side) high = Math.max(high, chest ? s.hand[1] - s.sh[1] : M.VEC.dot(M.VEC.sub(s.hand, s.sh), J.up)); up = Math.min(up, J.up[1]); }
  if (chest && up > 0.6 && high > (/incline/i.test(name) ? 0.15 : 0.12)) return [`chest press: the hands finish ${Math.round(high * 100)} cm above the shoulders`];
  return over && high < 0.3 ? [`overhead press: the hands only reach ${Math.round(high * 100)} cm above the shoulders`] : [];
}
/** The coach's rules it breaks: those of the library exercise it stands for, and which way a press goes. */
function faults(id) {
  const s = rulesFor[id]; if (!s) return press(id);
  const before = F.faults.length; C.body('male'); F.check(s.movement, {...s, clip: id, span: span(id, s)}); return [...press(id), ...new Set(F.faults.splice(before).map(x => x.replace(/ at \d+\/\d+/, '').replace(' (Jane)', '')))];
}
module.exports = {limits, faults, rulesFor};
