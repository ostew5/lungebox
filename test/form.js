// Form: what a strict coach would check, as numbers, on both bodies at 17 moments of every movement. These are the movements of our own in
// core/moves.js; the imported ones are checked in test/clips.js.
const A = require('assert'), path = require('path'), dir = process.env.APP || path.join(__dirname, '..');
const M = require(dir + '/core/moves.js'), L = require(dir + '/ui/person.js'), T = require('./limits.js'), {LIBRARY} = require(dir + '/core/exercises.js');
const {VEC: V} = M, deg = 180 / Math.PI, clamp = x => Math.max(-1, Math.min(1, x)), ang = (a, b) => Math.acos(clamp(V.dot(V.norm(a), V.norm(b)))) * deg;
const sub = V.sub, len = V.len, dist = (a, b) => len(sub(a, b)), at = (a, b, c) => ang(sub(a, b), sub(c, b)), N = 16;

/* Joint angles read from photos of real people at the start and end of about 870 exercises: the median over the exercises that match each movement,
   [smaller, larger]. Degrees, except hands and feet, which are widths as a share of shoulder width. A pose reader is rough (10 to 15 degrees) and some
   photos show another variant, so only the figures that were also checked by eye are kept. elbow, knee, hip: 180 is straight. arm: upper arm to trunk.
   trunk: lean from upright. */
const REAL = {
  bench_press: {arm: [45,88], trunk: [76,83], hip: [146,162], knee: [85,113], hands: [1.4,2.1], feet: [0.8,1.1]},
  chest_fly: {elbow: [114,153], trunk: [81,83], hip: [147,158], knee: [85,117], feet: [0.9,1]},
  cable_crossover: {elbow: [136,151], trunk: [12,36], hip: [125,143], feet: [1,1.7]},
  push_up: {trunk: [83,91], hip: [160,170], knee: [157,166], hands: [1.3,2], feet: [0.7,0.9]},
  overhead_press: {trunk: [8,13], hands: [1.4,2], feet: [1,1.2]},
  arnold_press: {arm: [67,175], trunk: [20,20], feet: [1.1,1.2]},
  push_press: {trunk: [6,14], hip: [144,171], knee: [120,164], feet: [1,1.1]},
  dip: {elbow: [70,163], arm: [28,75], trunk: [23,38], hip: [140,163], knee: [102,137], hands: [1.2,1.6], feet: [0.4,0.6]},
  bench_dip: {elbow: [102,159], arm: [57,80], trunk: [17,20], hip: [86,100], knee: [160,172], hands: [1.5,1.5], feet: [0.6,1.2]},
  lateral_raise: {elbow: [142,161], arm: [31,95], hands: [1.4,3.4], feet: [0.8,0.9]},
  front_raise: {elbow: [156,169], hip: [170,172], knee: [156,157], feet: [1.1,1.2]},
  rear_delt_fly: {elbow: [135,154], arm: [65,89], trunk: [62,72], knee: [150,163], hands: [1.1,3.5], feet: [0.9,1]},
  upright_row: {arm: [21,123], trunk: [8,16], hip: [164,173], knee: [163,163], hands: [1.1,1.5], feet: [0.7,0.8]},
  shrug: {elbow: [146,159], arm: [21,29], trunk: [12,19], hip: [161,169], knee: [162,167], hands: [1.3,1.5], feet: [0.5,0.6]},
  pull_up: {arm: [90,159], trunk: [10,13], hip: [164,167], knee: [121,150], hands: [2.1,2.2], feet: [0.4,0.8]},
  pulldown: {elbow: [73,148], arm: [36,142], trunk: [14,21], hip: [120,126]},
  seated_row: {elbow: [90,153], arm: [25,90], trunk: [19,24], hip: [94,103], knee: [145,149], hands: [0.8,0.9], feet: [0.6,0.7]},
  machine_row: {arm: [36,61], trunk: [19,27], hands: [0.9,1.5], feet: [0.4,0.7]},
  bent_over_row: {trunk: [46,63], knee: [138,152], hands: [1.1,1.5], feet: [0.8,1]},
  inverted_row: {trunk: [67,77], hip: [162,175], knee: [162,164], feet: [0.7,0.7]},
  pullover: {elbow: [140,150], trunk: [91,95], hip: [160,169], knee: [104,120], feet: [1,1.3]},
  curl: {arm: [27,39], trunk: [12,21], hip: [166,171], knee: [159,159], hands: [1.2,1.4], feet: [0.6,0.8]},
  reverse_curl: {arm: [27,40], trunk: [12,17], hip: [172,174], knee: [165,166], hands: [1,1.1], feet: [0.5,0.5]},
  incline_curl: {arm: [39,44], trunk: [51,55], hip: [145,151], knee: [96,101], hands: [1.9,2.4]},
  concentration_curl: {trunk: [47,65], hands: [1.3,1.6], feet: [1.4,1.7]},
  preacher_curl: {elbow: [81,154], arm: [61,68], trunk: [25,42], hands: [0.8,1.2]},
  wrist_curl: {arm: [39,51], trunk: [28,32], knee: [104,109], hands: [0.7,1], feet: [0.7,0.9]},
  pushdown: {elbow: [92,155], hip: [161,167], knee: [148,154], hands: [0.8,1.3], feet: [0.9,1]},
  overhead_extension: {arm: [148,165], trunk: [14,18], hip: [160,171], knee: [161,163]},
  skullcrusher: {arm: [87,96], trunk: [91,98], hip: [160,164], knee: [94,97], hands: [0.8,1.1], feet: [0.7,0.8]},
  kickback: {trunk: [61,66]},
  squat: {arm: [54,71], trunk: [10,21], hip: [91,163], hands: [1.8,2.2], feet: [1.1,1.3]},
  front_squat: {arm: [46,52], trunk: [9,11], hip: [74,167], knee: [66,166]},
  hack_squat: {trunk: [36,55], knee: [77,166], feet: [1,1.1]},
  leg_press: {arm: [40,41], trunk: [70,73], hip: [49,87], knee: [84,158], hands: [1.5,1.9], feet: [0.5,0.8]},
  calf_press: {arm: [36,36], trunk: [60,63], hip: [120,121], hands: [1,1], feet: [0.6,0.7]},
  leg_extension: {elbow: [150,156], arm: [27,33], trunk: [36,36], hip: [121,122], knee: [105,164], hands: [1.3,1.3], feet: [0.6,0.8]},
  seated_leg_curl: {elbow: [105,109], arm: [36,45], trunk: [33,36], knee: [71,144], hands: [0.9,0.9], feet: [0.7,0.8]},
  lunge: {arm: [39,43], trunk: [15,21], knee: [85,155], hands: [1.4,2]},
  step_up: {elbow: [158,168], trunk: [13,18], knee: [74,155]},
  deadlift: {elbow: [157,170], arm: [26,74], trunk: [15,68], hip: [70,162], knee: [101,152], hands: [1.5,1.8], feet: [0.8,0.9]},
  rack_pull: {arm: [30,47], trunk: [22,49], hands: [0.8,0.8], feet: [0.4,0.4]},
  sumo_deadlift: {elbow: [165,170], arm: [30,59], trunk: [19,55], hip: [73,155], hands: [0.9,1.1]},
  hip_hinge: {arm: [26,65], trunk: [21,81], hip: [70,161], knee: [126,161], hands: [1.2,1.4], feet: [0.8,1]},
  pull_through: {trunk: [24,69], hip: [93,160], knee: [144,151]},
  good_morning: {arm: [58,67], trunk: [13,64], hip: [85,170], knee: [144,163], feet: [0.7,0.8]},
  swing: {trunk: [11,50], knee: [154,165], feet: [1.4,1.5]},
  back_extension: {trunk: [68,124], knee: [166,170], feet: [0.7,0.9]},
  glute_bridge: {elbow: [173,175], arm: [52,54], trunk: [99,110], hip: [140,167], knee: [69,75]},
  hip_adduction: {elbow: [118,131], arm: [38,39], trunk: [25,29], hands: [1.1,1.4], feet: [0.5,1.4]},
  calf_raise: {trunk: [14,16], hip: [154,159], knee: [164,169], hands: [1.4,1.6], feet: [0.7,0.9]},
  seated_calf_raise: {arm: [28,31], trunk: [12,19], knee: [93,96], hands: [1,1], feet: [0.8,0.9]},
  crunch: {arm: [59,102], trunk: [70,97], hip: [75,148], feet: [0.7,0.9]},
  cable_crunch: {arm: [40,54], knee: [69,98]},
  hanging_leg_raise: {elbow: [135,143], hip: [95,161], knee: [147,166], hands: [1.5,1.6]},
  captains_chair_raise: {elbow: [93,103], arm: [32,37], trunk: [21,25], hands: [0.9,1.2]},
  ab_wheel: {elbow: [139,163], arm: [82,140], trunk: [84,114], feet: [0.9,1.1]},
};
const NEAR = {elbow: 30, arm: 30, trunk: 30, hip: 30, knee: 30, hands: 0.7, feet: 0.7};

// coach's rules. Which movements each one is about
const set = s => new Set(s.split(' '));
const STILL_ELBOW = set('curl preacher_curl incline_curl concentration_curl reverse_curl pushdown overhead_extension skullcrusher kickback');
const MIDFOOT = {squat: 0.06, front_squat: 0.09, deadlift: 0.14, sumo_deadlift: 0.14, rack_pull: 0.14, overhead_press: 0.14};
const UPRIGHT_FOREARM = {bench_press: 25, overhead_press: 35, push_press: 35};
const BENDS_SPINE = set('crunch machine_crunch cable_crunch hanging_leg_raise hanging_knee_raise captains_chair_raise ab_wheel');
const STILL_KNEE = set('leg_extension seated_leg_curl lying_leg_curl');
const ROWS = set('seated_row machine_row chest_supported_row bent_over_row pendlay_row one_arm_row');
const ONE_SIDE = set('one_arm_row concentration_curl rear_foot_split_squat lunge step_up glute_kickback single_leg_hinge arnold_press carry');

const rigs = {female: L.rig('female'), male: L.rig('male')};
function frames(spec) {
  return Object.keys(rigs).map(sex => ({sex, f: Array.from({length: N + 1}, (_, i) => {
    const R = rigs[sex], J = M.solvePose(spec, i / N), opts = {...L.hands(spec), ...M.handOpts(spec, i / N), rom: M.JOINT_LIMITS[sex]}, p = L.solve(R, J, opts);
    return {J, R, p, k: p.k, res: T.measure(R, p, J, spec, opts)};
  })}));
}
const joints = J => { const [a, b] = J.side, w = dist(a.sh, b.sh) || 1; return {elbow: at(a.sh, a.elbow, a.hand), arm: at(a.elbow, a.sh, a.hip), trunk: ang(sub(a.sh, a.hip), [0, 1, 0]), hip: at(a.sh, a.hip, a.knee), knee: at(a.hip, a.knee, a.foot), hands: dist(a.hand, b.hand) / w, feet: dist(a.foot, b.foot) / w}; };
const range = a => Math.max(...a) - Math.min(...a);
/** Distance from a point to a box that turns about x. Negative inside. */
function toBox(p, g) {
  const d = sub(p, g.a), c = Math.cos(g.r), n = Math.sin(g.r), q = [Math.abs(d[0]) - g.b[0], Math.abs(c * d[1] + n * d[2]) - g.b[1], Math.abs(-n * d[1] + c * d[2]) - g.b[2]];
  return len(q.map(x => Math.max(x, 0))) + Math.min(Math.max(...q), 0);
}
const segPoint = (p, a, b) => { const ab = sub(b, a), t = Math.max(0, Math.min(1, V.dot(sub(p, a), ab) / (V.dot(ab, ab) || 1))); return dist(p, V.add(a, ab, t)); };

/* How long each muscle is: straight lines between where it's attached on the rig, or lines wrapped round a joint (length grows with the joint's angle
   times how far the tendon runs from it). Metres. Several heads are listed where one line can't speak for the muscle. */
function muscles(fr, s) {
  const {J, R, p, k, res} = fr, x = J.side[s].x, S = J.side[s], side = x > 0 ? 'L' : 'R', up = J.up, front = J.front, ua = V.norm(sub(S.elbow, S.sh)), fa = V.norm(sub(S.hand, S.elbow));
  const get = n => { const r = res.find(q => q[0] === n && q[2] === side); return r ? r[1] / deg : 0; };
  const off = (v, dx, u, f) => V.add(V.add(V.add(v, [1, 0, 0], dx * x), up, u), front, f), low = (dx, u, f) => V.add(V.add(V.add(J.p, [1, 0, 0], dx * x), J.lowUp, u), J.low, f);
  const sh = V.mul(p.H[R.id('uarm' + side)], k), along = d => V.add(sh, ua, d), flexed = at(S.sh, S.elbow, S.hand), bend = (180 - flexed) / deg, knee = (180 - at(S.hip, S.knee, S.foot)) / deg;
  const hip = get('hipFlex') - get('hipExt'), abd = get('hipAbd') - get('hipAdd'), dorsi = get('ankleDorsi') - get('anklePlantar'), wrist = get('wristFlex') - get('wristExt');
  return {
    Chest: [dist(off(J.neck, 0.02, -0.14, 0.09), along(0.09))],
    Shoulders: [dist(off(sh, 0, 0.05, 0.035), along(0.14)), dist(off(sh, 0.04, 0.05, 0), along(0.14)), dist(off(sh, 0, 0.04, -0.045), along(0.14))],
    Lats: [dist(off(J.mid, 0.09, 0, -0.07), along(0.07))],
    'Upper back': [dist(off(J.neck, 0.01, -0.12, -0.09), sh)],
    Traps: [dist(off(J.neck, 0.01, 0.1, -0.05), sh)],
    Biceps: [dist(off(sh, 0, 0, 0.025), V.add(S.elbow, fa, 0.05))],
    Triceps: [dist(sh, S.elbow) + 0.03 * bend, 0.24 + 0.03 * bend], // long head, and the two that only cross the elbow
    Forearms: [dist(V.add(S.elbow, ua, -0.07), S.hand), 0.25 + 0.015 * wrist],
    Quads: [0.42 + 0.045 * knee - 0.02 * hip, 0.35 + 0.045 * knee], // the one head that also crosses the hip, and the three that don't
    Hamstrings: [0.42 + 0.065 * hip - 0.035 * knee],
    Glutes: [0.2 + 0.07 * hip, 0.18 - 0.07 * abd],
    Adductors: [dist(low(0.01, -0.07, 0.02), V.mix(S.hip, S.knee, 0.75))],
    Calves: [0.43 + 0.045 * dorsi - 0.03 * knee, 0.3 + 0.045 * dorsi],
    Core: [dist(off(J.neck, 0.05, -0.22, 0.1), low(0.05, -0.04, 0.09))],
    'Lower back': [dist(off(J.mid, 0.04, 0.14, -0.08), low(0.04, -0.02, -0.09)), 0.3 + 0.05 * hip]
  };
}
/** How much the muscle changes length through the rep, as a share of its length: the best of its lines and both sides. */
function stretch(f, group) {
  let best = 0;
  for (const s of [0, 1]) { const all = f.map(fr => muscles(fr, s)[group]); if (!all[0]) return null; all[0].forEach((_, i) => { const a = all.map(q => q[i]); best = Math.max(best, range(a) / (a.reduce((t, v) => t + v, 0) / a.length)); }); }
  return best;
}
const MOVES_ENOUGH = 0.05;

const bad = [], fail = (m, what) => bad.push(m + ': ' + what), numbers = {};
// the most each one may do (metres and degrees). The bar and forearm figures are per movement, above
const MOST = {wrist: 45, spine: 8, elbowDrift: 0.04, kneeDrift: 0.04, torso: 20, intoSupport: 0.09};
/** Every rule for one movement. Faults go to fail(), the largest of each measurement to numbers. */
function check(movement, spec) {
  const n = numbers[movement] = {};
  for (const {sex, f} of frames(spec)) {
    const who = sex === 'female' ? ' (Jane)' : '', worst = (name, v) => n[name] = Math.max(n[name] || 0, v);
    const A0 = f[0].J, AN = f[N].J, held = M.moveFor(spec).m;
    // joint angles beside the real ones
    for (const [key, want] of Object.entries(REAL[movement] || {})) {
      const a = f.map(q => joints(q.J)[key]), got = [Math.min(...a), Math.max(...a)];
      got.forEach((v, i) => { if (Math.abs(v - want[i]) > NEAR[key]) fail(movement, `${key} ${v.toFixed(1)}, real people ${want[i]}${who}`); });
    }
    for (const [i, {J, res}] of f.entries()) {
      const [a, b] = J.side, t = i + '/' + N;
      // both sides the same, unless the movement works one at a time
      if (!ONE_SIDE.has(movement)) for (const key of held.f2 || M.MOVES[movement].base?.f2 ? ['hand', 'elbow'] : ['hand', 'elbow', 'knee', 'foot']) { const d = dist(a[key], [-b[key][0], b[key][1], b[key][2]]); if (d > 0.02) fail(movement, `${key}s ${(d * 100).toFixed(0)} cm out of true at ${t}${who}`); }
      // wrists in line with the forearm under load
      for (const r of res) if (/^wrist(Flex|Ext)/.test(r[0]) && !r[3] && movement !== 'wrist_curl') worst('wrist', r[1]);
      if (!BENDS_SPINE.has(movement)) worst('spine', Math.abs(J.b - J.a) * deg);
      if (MIDFOOT[movement] !== undefined && !J.seated && (spec.load === 'barbell') && (movement !== 'overhead_press' || i === N)) { const mid = a.foot[2] + 0.06, z = movement === 'squat' ? J.neck[2] - 0.08 * Math.cos(J.b) : a.hand[2]; worst('barFromMidfoot', Math.abs(z - mid)); }
      if (UPRIGHT_FOREARM[movement] !== undefined && i < N * 0.75) worst('forearm', ang(sub(a.hand, a.elbow), [0, 1, 0]));
      // through the floor, or an arm through the trunk
      for (const q of M.bodyShapes(J)) { const d = Math.min(q.a[1] - q.ra, q.b[1] - q.rb); if (d < -0.035) fail(movement, `through the floor at ${t}${who}`); }
      if (!held.cross) for (const s of J.side) for (const q of [V.mix(s.elbow, s.hand, 0.5), s.elbow]) if (segPoint(q, J.p, V.mix(J.p, J.neck, 0.82)) < 0.07) fail(movement, `an arm through the trunk at ${t}${who}`);
    }
    // the support holds the body and the body doesn't sink into it
    const boxes = M.gearShapes(spec, A0).filter(g => g.t === 'box' && g.c === 1 && g.b[1] < 0.06);
    if (boxes.length) {
      let nearest = 9, deepest = 0;
      for (const {J} of f) for (const q of M.bodyShapes(J)) for (let u = 0; u <= 1; u += 0.25) { const c = V.mix(q.a, q.b, u), r = q.ra + (q.rb - q.ra) * u; for (const g of M.gearShapes(spec, J).filter(g => g.t === 'box' && g.c === 1 && g.b[1] < 0.06)) { const d = toBox(c, g) - r; nearest = Math.min(nearest, d); deepest = Math.min(deepest, toBox(c, g)); } }
      if (nearest > 0.04) fail(movement, `nothing rests on the support (${(nearest * 100).toFixed(0)} cm clear)${who}`);
      worst('intoSupport', -deepest);
    }
    const S0 = A0.side[0], SN = AN.side[0];
    if (STILL_ELBOW.has(movement)) { const rel = f.map(q => { const s = q.J.side[0]; return sub(s.elbow, s.sh); }); worst('elbowDrift', Math.max(...rel.map(v => dist(v, rel[0])))); }
    if (STILL_KNEE.has(movement)) worst('kneeDrift', Math.max(...f.map(q => dist(q.J.side[0].knee, S0.knee))));
    if (ROWS.has(movement)) {
      const behind = V.dot(sub(SN.elbow, SN.sh), AN.front);
      if (behind > -0.07) fail(movement, 'the elbow should finish behind the ribs' + who);
      if (!(AN.blade[0] > 8 && A0.blade[0] < 0)) fail(movement, 'shoulder blades reach at the start and pull together at the end' + who);
    }
    // parallel: the crease of the hip level with the top of the knee, which puts the hip joint a few centimetres above the knee joint
    if (/^(squat|front_squat)$/.test(movement) && SN.hip[1] > SN.knee[1] + 0.06) fail(movement, 'not down to parallel' + who);
    if (/lunge|split_squat|step_up/.test(movement)) f.forEach(q => worst('torso', ang(sub(q.J.neck, q.J.p), [0, 1, 0])));
    if (movement === 'hip_thrust') { if (ang(sub(SN.knee, SN.foot), [0, 1, 0]) > 15) fail(movement, 'shin not upright at the top' + who); if (Math.abs(AN.p[1] - SN.knee[1]) > 0.08) fail(movement, 'hips not level at the top' + who); }
    if (movement === 'lateral_raise') { if (SN.hand[1] > SN.sh[1] + 0.04) fail(movement, 'hands above the shoulders' + who); if (SN.hand[2] - SN.sh[2] < 0.02) fail(movement, 'should be a little in front of the body' + who); }
    if (movement === 'crunch' && (AN.b - AN.a) * deg < 30) fail(movement, 'the spine has to curl' + who);
    if (/calf/.test(movement)) { const a = f.map(q => at(q.J.side[0].knee, q.J.side[0].foot, q.J.side[0].toe)); if (range(a) < 25) fail(movement, 'only part of the ankle range' + who); }
  }
  for (const [k, v] of Object.entries(numbers[movement])) {
    const most = k === 'barFromMidfoot' ? MIDFOOT[movement] : k === 'forearm' ? UPRIGHT_FOREARM[movement] : MOST[k];
    if (v > most + 1e-6) fail(movement, `${k} ${v.toFixed(3)}, at most ${most}`);
  }
}
module.exports = {stretch, frames, check, faults: bad};
if (require.main !== module) return; // tools/motion/fit.js and test/clips.js borrow the rules
for (const movement of Object.keys(M.MOVES)) {
  // the exercise from the library that stands for this movement, so it's checked with the gear people use
  const lib = LIBRARY.map(e => M.drawnSpec({name: e.name, equipment: e.equip, muscle: e.muscle})).find(s => s && s.movement === movement);
  check(movement, M.cleanSpec(lib || {movement, load: 'none', main: ['Chest']}));
}
// every exercise in the library trains what it says: its main muscle changes length through the rep, unless the movement holds it still on purpose
const seen = new Map();
for (const e of LIBRARY) {
  const spec = M.drawnSpec({name: e.name, equipment: e.equip, muscle: e.muscle}); if (!spec) continue;
  const holds = M.MOVES[spec.movement].holds || [], key = [spec.movement, spec.load, spec.bench, spec.grip].join();
  if (!seen.has(key)) seen.set(key, frames(spec));
  for (const group of spec.main) {
    if (holds.includes(group) || /^(plank|wall_sit|dead_hang|carry)$/.test(spec.movement)) continue;
    for (const {sex, f} of seen.get(key)) { const d = stretch(f, group); if (d !== null && d < MOVES_ENOUGH) fail(spec.movement, `${e.name}: ${group} only changes ${(d * 100).toFixed(1)}% (${sex})`); }
  }
}
const list = [...new Set(bad.map(s => s.replace(/ at \d+\/\d+/, '')))];
{ if (list.length) console.log(list.join('\n')); A.equal(list.length, 0, list.length + ' form faults'); console.log('form ok'); }
