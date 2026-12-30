// The movement of John and Jane: every exercise, both bodies, stays inside what a body can do, holds its gear and never jumps.
const A = require('assert'), path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), L = require(dir + '/ui/person.js');
const {VEC: V} = M, rad = Math.PI / 180, clamp = x => Math.max(-1, Math.min(1, x)), ang = (a, b) => Math.acos(clamp(V.dot(V.norm(a), V.norm(b)))) / rad;
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qrot = (q, v) => { const t = V.mul(cross(q, v), 2); return V.add(V.add(v, t, q[3]), cross(q, t)); }, inv = q => [-q[0], -q[1], -q[2], q[3]];
const GRIP = 0.082, DEEP = 0.03;
const ROM = M.JOINT_LIMITS || require(path.join(__dirname, '..', 'core', 'moves.js')).JOINT_LIMITS; // the table in core/moves.js, with its sources
const soft = x => x * x * (3 - 2 * x), ease = (a, b, x) => soft(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** Every joint of a solved body, in the clinical sense, and how far the hands and feet are from where the movement wants them. */
function measure(R, p, J, spec, opts) {
  const id = R.id, H = b => p.H[id(b)], Q = b => p.Q[id(b)], k = p.k, o = [];
  const spine = Math.atan2(cross(J.lowUp, J.up)[0], V.dot(J.lowUp, J.up)) / rad; o.push(['spineFlex', spine], ['spineExt', -spine]);
  o.push(['neck', ang(qrot(Q('head'), [0, 1, 0]), qrot(Q('chest'), [0, 1, 0]))]);
  for (const j of J.side) {
    const s = j.x > 0 ? 'L' : 'R', x = j.x, D = R.side[s], mine = {...opts, ...(x > 0 ? opts.left : opts.right)};
    const sh = H('uarm' + s), el = H('fore' + s), wr = H('hand' + s), u1 = V.norm(V.sub(el, sh)), u2 = V.norm(V.sub(wr, el)), flex = ang(u1, u2);
    o.push(['elbowFlex', flex, s]);
    // shoulder: the upper arm against the chest
    const h = qrot(inv(Q('chest')), u1), E = ang(h, [0, -1, 0]), out = h[0] * x;
    if (h[2] >= 0) { const f = Math.atan2(h[2], Math.abs(out)) / rad / 90; o.push(['shoulderElev', E, s, f]); }
    else { if (h[1] < 0) o.push(['shoulderExt', Math.asin(clamp(-h[2])) / rad, s]); o.push(['shoulderElev', E, s, 0]); }
    if (R.B.includes('scap' + s)) { const g = ang(qrot(inv(Q('scap' + s)), u1), [0, -1, 0]); o.push(['glenohumeral', g, s]); }
    // twisting of the upper arm, where the elbow is bent enough to show it
    if (flex > 45 && flex < 140 && E < 130) {
      const d = [0, -1, 0], c = cross(d, h), w = 1 + V.dot(d, h), l = Math.hypot(...c, w), swing = [c[0] / l, c[1] / l, c[2] / l, w / l];
      const f = qrot(inv(Q('chest')), V.norm(V.off(u2, u1))), n = qrot(swing, [0, 0, 1]), a = Math.atan2(V.dot(cross(n, f), h), V.dot(n, f)) / rad * x;
      o.push(['shoulderOut', -a, s], ['shoulderIn', a, s]); // a counts towards the body
    }
    if (mine.hands && mine.hands !== 'rest' && !mine.flat && flex > 45) {
      const n0 = V.mul(V.norm(cross(u1, u2)), x), pl = V.norm(V.off(qrot(Q('hand' + s), D.palm), u2)), a = Math.atan2(V.dot(cross(n0, pl), u2), V.dot(n0, pl)) / rad * x;
      o.push(['pronation', a, s], ['supination', -a, s]);
    }
    const reach = V.norm(qrot(Q('hand' + s), D.reach)), pl = V.norm(qrot(Q('hand' + s), D.palm)), bent = ang(u2, reach);
    o.push([V.dot(V.off(u2, reach), pl) > 0 ? 'wristExt' : 'wristFlex', bent, s, mine.flat ? 1 : 0]);
    // legs
    const hip = H('thigh' + s), kn = H('shin' + s), an = H('foot' + s), t = V.norm(V.sub(kn, hip)), sn = V.norm(V.sub(an, kn)), tp = qrot(inv(Q('hips')), t), knee = ang(t, sn);
    o.push(['kneeFlex', knee, s]);
    const hf = Math.atan2(tp[2], -tp[1]) / rad; if (Math.hypot(tp[1], tp[2]) > 0.5) o.push(['hipFlex', hf, s], ['hipExt', -hf, s]);
    const ab = Math.asin(clamp(tp[0] * x)) / rad; o.push(['hipAbd', ab, s], ['hipAdd', -ab, s]);
    const td = V.norm(qrot(Q('foot' + s), D.foot)), df = 108 - ang(V.mul(sn, -1), td), loaded = ease(10, 60, knee);
    o.push(['ankleDorsi', df, s, loaded], ['anklePlantar', -df, s]);
    // on the gear, and feet where the movement puts them (metres)
    const gr = mine.flat ? 0 : GRIP, held = mine.hands && mine.hands !== 'rest';
    if (held || mine.flat) { let q = V.add(wr, mine.reach ? V.norm(mine.reach) : u2, gr); if (!mine.flat) q = V.add(q, pl, DEEP); o.push(['hand', V.len(V.sub(V.mul(q, k), j.hand)), s]); }
    o.push(['foot', V.len(V.sub(V.mul(an, k), j.foot)), s]);
  }
  return o;
}
/** How far over its limit, in degrees. */
function over(sex, [name, v, , f]) {
  const L_ = ROM[sex];
  if (name === 'hand') return v - 0.01; if (name === 'foot') return v - 0.012;
  if (name === 'shoulderElev') return v - (L_.shoulderAbd + (L_.shoulderFlex - L_.shoulderAbd) * f);
  if (name === 'glenohumeral') return v - (L_.shoulderFlex - L_.bladeShare);
  if (name === 'ankleDorsi') return v - (L_.ankleDorsi + (L_.ankleLoaded - L_.ankleDorsi) * f);
  if (name === 'wristExt' && f) return v - L_.wristLoaded;
  return v - L_[name];
}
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
