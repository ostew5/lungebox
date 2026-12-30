// Muscles that swell (ui/person.js, from art/bodies/src): the body at rest is left exactly as it was, nothing moves further than it should or
// comes apart, every library exercise on both bodies gives real numbers, and a rep has no step in it, the turn and the loop included.
const A = require('assert'), fs = require('fs'), path = require('path'), root = path.join(__dirname, '..');
let src = fs.readFileSync(path.join(root, 'ui/person.js'), 'utf8').replace("if (typeof module !== 'undefined') module.exports = root.LungeBody;", "if (typeof module !== 'undefined') module.exports = root.LungeBody; root.LungeBody._x = {unpack, rig, solve, swellFor, GROUPS};");
const mod = {exports: {}}; new Function('module', 'exports', 'require', src)(mod, mod.exports, require);
const L = mod.exports, X = L._x, U = X.unpack(), M = require(root + '/core/moves.js'), C = require(root + '/core/clips.js').LungeClips, {LIBRARY} = require(root + '/core/exercises.js');
const levels = s => Object.fromEntries(X.GROUPS.map(g => [g, s.main.includes(g) ? 1 : s.helping.includes(g) ? 0.35 : 0]));
const specs = LIBRARY.map(e => M.matchSpec({name: e.name, equipment: e.equip, muscle: e.muscle, others: e.others || []})).filter(Boolean);
A(specs.length > 100);
const moved = (a, b) => { let most = 0; for (let j = 0; j < a.length; j += 3) most = Math.max(most, Math.hypot(a[j] - b[j], a[j + 1] - b[j + 1], a[j + 2] - b[j + 2])); return most; };
for (const sex of ['male', 'female']) {
  const R = X.rig(sex), P = U.bodies[sex].P, S = X.swellFor(sex, R);
  const pose = (spec, t) => { C.body(sex); return X.solve(R, M.solvePose(spec, t), {...L.hands(spec), ...M.handOpts(spec, t), rom: M.JOINT_LIMITS[sex]}); };
  // points that start together (the seams, and the middle line) stay together
  const welds = new Map(); for (let v = 0; v < P.length / 3; v++) { const k = [0, 1, 2].map(c => Math.round(P[v * 3 + c] * 1e5)).join(); (welds.get(k) || welds.set(k, []).get(k)).push(v); }
  const whole = (Q, name) => { for (const list of welds.values()) for (const v of list) for (let c = 0; c < 3; c++) A(Math.abs((Q[v * 3 + c] - P[v * 3 + c]) - (Q[list[0] * 3 + c] - P[list[0] * 3 + c])) < 1e-5, `${name}: a seam opens`); };
  const q = L.poses.relaxed(0), rest = X.solve(R, q.J, q.opts);
  A.strictEqual(moved(S.apply(sex, rest, levels(specs[0]), 0).P, P), 0, 'with no swell the body is as it was');
  for (const spec of specs) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
    const m = S.apply(sex, pose(spec, t), levels(spec), 1), far = moved(m.P, P);
    A(Number.isFinite(far) && m.P.every(Number.isFinite) && m.N.every(Number.isFinite), `${spec.clip || spec.movement}: not a number`);
    A(far < 0.04, `${spec.clip || spec.movement}: a point moves ${(far * 1000).toFixed(0)} mm`);
    whole(m.P, spec.clip || spec.movement);
  }
  // one rep at 30 pictures a second, as the figure plays it: no picture jumps from the one before, the turn and the loop included
  for (const [movement, load, main] of [['curl', 'dumbbells', 'Biceps'], ['calf_raise', 'none', 'Calves'], ['overhead_press', 'barbell', 'Shoulders'], ['squat', 'barbell', 'Quads']]) {
    const spec = M.cleanSpec({movement, load, main: [main], helping: []}), frames = Math.round(M.REP_SECS * 30);
    let last = null, most = 0;
    for (let i = 0; i <= frames + 1; i++) { const r = M.repAt(movement, i / 30), now = S.apply(sex, pose(spec, r.t), levels(spec), 0.6 + 0.4 * r.lifted).P.slice(); if (last) most = Math.max(most, moved(now, last)); last = now; }
    A(most < 0.004, `${movement}: the skin jumps ${(most * 1000).toFixed(1)} mm between two pictures`);
  }
  // and it does something: at the top of a curl the upper arm is thicker than at rest
  const curl = M.cleanSpec({movement: 'curl', load: 'dumbbells', main: ['Biceps'], helping: []});
  A(moved(S.apply(sex, pose(curl, 1), levels(curl), 1).P, P) > 0.004, 'a curl swells');
}
console.log('swell ok:', specs.length, 'exercises, both bodies');
