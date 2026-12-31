// Exercises done one arm or leg at a time: the picture works one side, with the weight in that hand, or there is no picture.
const A = require('assert'), fs = require('fs'), M = require('../core/moves.js'), {clipFor, oneLimb, plainSide, CLIP_ONE, CLIP_SKIP} = require('../core/clip-match.js'), {LIBRARY} = require('../core/exercises.js');
const C = require('../core/clips.js').LungeClips, L = require('../ui/person.js'), T = require('./limits.js'), {VEC: V} = M;
for (const [n, limb] of [['Single Arm Curl (Cable)', 'arm'], ['One-arm row', 'arm'], ['1 arm press', 'arm'], ['Single-Legged RDL', 'leg'], ['Unilateral Leg Press', 'leg'], ['Unilateral Row', 'arm'], ['Lat Pulldown (Cable)', ''], ['Straight Arm Lat Pulldown (Cable)', ''], ['Straight Leg Deadlift', '']]) A.equal(oneLimb(n), limb, n);
A.equal(plainSide('One-armed lat pulldown'), 'Single Arm lat pulldown');
for (const id of Object.values(CLIP_ONE)) A(!id || C.catalog()[id] && !CLIP_SKIP.has(id), id);

const bend = s => { const u = V.norm(V.sub(s.hip, s.knee)), d = V.norm(V.sub(s.foot, s.knee)); return Math.acos(Math.max(-1, Math.min(1, V.dot(u, d)))) * 180 / Math.PI; };
/** Whether what's drawn works one side only. */
function lopsided(spec, limb) {
  const J = [0, 0.125, 0.25, 0.375, 0.5, 0.75, 1].map(t => M.solvePose(spec, t));
  if (limb === 'leg') return J.some(j => Math.abs(bend(j.side[0]) - bend(j.side[1])) > 25 || Math.abs(j.side[0].foot[1] - j.side[1].foot[1]) > 0.15);
  const went = [0, 1].map(i => Math.max(...J.map(j => V.len(V.sub(V.sub(j.side[i].hand, J[0].p), V.sub(J[0].side[i].hand, J[0].p)))))), [low, high] = went.sort((a, b) => a - b);
  return spec.movement === 'shrug' ? low < 0.02 && high > 0.05 : high > 0.15 && low < high * 0.5;
}
// every lift in the library, said to be one arm or one leg, on every kind of equipment
const LIMBS = {arm: /press|fly|crossover|raise|row|shrug|pulldown|curl|pushdown|triceps|skull|pullover|face pull|swing|deadlift|push up|snatch/i, leg: /squat|leg|hip|glute|calf|deadlift|extension|lunge/i};
let shown = 0; const none = [], rigs = {female: L.rig('female'), male: L.rig('male')};
for (const e of LIBRARY) for (const limb of ['arm', 'leg']) {
  if (!LIMBS[limb].test(e.name) || oneLimb(e.name) || (limb === 'arm') === /leg |leg$|calf|squat|hip |glute|lunge/i.test(e.name.replace(/straight arm/i, ''))) continue;
  for (const equipment of new Set([e.equip, 'Cable', 'Dumbbell', 'Machine'])) {
    const name = `Single ${limb === 'arm' ? 'Arm' : 'Leg'} ${e.name.replace(/ \(.*\)$/, '')} (${equipment})`, spec = M.matchSpec({name, equipment, muscle: e.muscle, others: e.more});
    if (!spec) { none.push(name); continue; }
    shown++; if (/^(lunge|rear_foot_split_squat|step_up|single_leg_hinge|glute_kickback)$/.test(spec.movement)) continue; // one leg as it is
    A(lopsided(spec, limb), `${name} is drawn working both sides (${spec.clip || spec.movement})`);
  }
}
A(shown > 150, `only ${shown} drawn`);
A.equal(M.matchSpec({name: 'Single Arm Kettlebell Swing', equipment: 'Kettlebell', muscle: 'Glutes'}), null, 'no picture beats a two-handed one');
A.equal(M.matchSpec({name: 'Single Arm Push Up', equipment: 'Bodyweight', muscle: 'Chest'}), null);

// ours done one side at a time: inside the joint limits and off the floor, on both bodies, from start to end
for (const limb in M.ONE_SIDED) for (const movement of M.ONE_SIDED[limb]) {
  if (movement === 'leg_press') continue; // only ever shown as the imported one
  const loads = limb === 'arm' ? ['dumbbells', 'none'] : ['none'], view = M.cuesFor({movement, one: limb}); A.equal(view.length, 3); for (const l of view) A(l.length < 100, l);
  for (const load of loads) { const spec = M.cleanSpec({movement, load, one: limb, main: ['Chest']}), both = M.cleanSpec({movement, load, main: ['Chest']}); A.equal(spec.one, limb);
    if (load === 'dumbbells') A.equal(M.gearShapes(spec, M.solvePose(spec, 0.5)).filter(g => g.t === 'disc').length, 2, `${movement}: one dumbbell`);
    for (const sex in rigs) for (const t of [0, 0.25, 0.5, 0.75, 1]) {
      const at = s => { const J = M.solvePose(s, t), opts = {...L.hands(s), ...M.handOpts(s, t), rom: M.JOINT_LIMITS[sex]}; return [J, T.measure(rigs[sex], L.solve(rigs[sex], J, opts), J, s, opts)]; };
      const [J, rows] = at(spec), was = at(both)[1]; A(!/null|NaN/.test(JSON.stringify(J)), movement);
      const worst = (list, k) => Math.max(0, ...list.filter(r => r[0] === k).map(r => T.over(sex, r)));
      for (const k of new Set(rows.map(r => r[0]))) A(worst(rows, k) <= Math.max(worst(was, k), k === 'hand' || k === 'foot' ? 0.03 : 0.5), `${movement} one ${limb}, ${sex} at ${t}: ${k} over by ${worst(rows, k)}`);
      for (const q of M.bodyShapes(J)) A(Math.min(q.a[1] - q.ra, q.b[1] - q.rb) > -0.035, `${movement} one ${limb} goes through the floor`);
    } }
}
A.equal(M.cleanSpec({movement: 'squat', one: 'leg'}).one, undefined); A.equal(M.cleanSpec({movement: 'curl', one: 'constructor'}).one, undefined);

// an imported weight for one hand is in the working hand, not in the air between the two
for (const id of Object.keys(C.catalog())) {
  const {prop: [prop, hands]} = C.info(id); if (CLIP_SKIP.has(id) || hands !== 1 || !/^(dumbbell|kettlebell)/.test(prop)) continue;
  for (const t of [0, 0.25, 0.5]) { const spec = M.cleanSpec({clip: id, movement: 'curl'}), J = M.solvePose(spec, t), rods = M.gearShapes(spec, J, t).filter(g => g.t === 'rod' && g.c === 0), near = Math.min(...rods.flatMap(r => J.side.map(s => V.len(V.sub(V.mix(r.a, r.b, 0.5), s.hand))))); A(near < 0.09, `${id}: its weight is ${near.toFixed(2)} m from either hand at ${t}`); }
}

// in the app: matched to the two-arm machine for its muscles, still drawn with one arm (the screenshot of 31 December 2026)
const src = fs.readFileSync(__dirname + '/core.js', 'utf8'), {app} = eval('(()=>{const A=require("assert"),fs=require("fs"),vm=require("vm");const R=__dirname+"/../core/";' + src.slice(src.indexOf('const key='), src.indexOf('const tick')) + ';return{app}})()');
const a = app(), add = (name, type, equip) => { a.g.t = [name, type, equip]; a.run("addGear({...fromLibrary(LIBRARY.find(e=>e.name===t[1])),name:t[0],equip:t[2]})"); return JSON.parse(JSON.stringify(a.run('pictureOf(t[0]).spec'))); };
for (const [name, type, equip, want] of [['Single Arm Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 'Cable', 'single-arm-lat-pulldown'], ['One arm pulldown', 'Lat Pulldown (Cable)', 'Cable', 'single-arm-lat-pulldown'], ['Lat pulldown at work', 'Lat Pulldown (Cable)', 'Cable', 'lat-pulldown'],
  ['Unilateral thing', 'Lat Pulldown (Cable)', 'Cable', 'single-arm-lat-pulldown'], ['Single Leg Extensions', 'Leg Extension (Machine)', 'Machine', 'machine-single-leg-extension'], ['Single Leg Curl (Machine)', 'Lying Leg Curl (Machine)', 'Machine', 'seated-single-leg-curl'], ['Single Leg Squat', 'Single Leg Romanian Deadlift (Dumbbell)', 'Bodyweight', 'pistol-squat']]) A.equal((add(name, type, equip) || {}).clip, want, name);
A.equal(add('Single Arm Kettlebell Swing', 'Kettlebell Swing', 'Kettlebell'), null); A.equal(a.run("ownMove(gearOf('Single Arm Kettlebell Swing'))"), true, 'one can be made for it'); A.equal(a.run("ownMove(gearOf('Single Arm Lat Pulldown (Cable)'))"), false);
console.log('oneside ok:', shown, 'drawn,', none.length, 'with no picture');
if (process.argv[2]) console.log(none.join('\n'));

// ---- the first weight: one arm or leg gets a bit over half of what both lift, and dumbbells, logged per hand, are never halved
{
  const {sideShare, ONE_SIDE} = require('../core/gear.js'), g = (name, type, equip, kind = 'w') => sideShare({name, type, equip, kind});
  for (const [name, type, equip, want] of [['Single Arm Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 'Cable', ONE_SIDE], ['Single Leg Extensions', 'Leg Extension (Machine)', 'Machine', ONE_SIDE], ['Single Arm Cable Row', null, 'Cable', ONE_SIDE], ['Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 'Cable', 1],
    ['Single Arm Bench Press (Dumbbell)', 'Bench Press (Dumbbell)', 'Dumbbell', 1], ['Single Arm Row', 'Dumbbell Row', 'Dumbbell', 1], ['Single Arm Triceps Extension (Dumbbell)', 'Triceps Extension (Dumbbell)', 'Dumbbell', ONE_SIDE], ['Single Arm Lateral Raise (Cable)', 'Lateral Raise (Cable)', 'Cable', 1], ['Single Arm Cable Crossover', 'Cable Fly Crossovers', 'Cable', 1],
    ['Single Leg Romanian Deadlift (Dumbbell)', 'Single Leg Romanian Deadlift (Dumbbell)', 'Dumbbell', 1], ['Bulgarian Split Squat', 'Bulgarian Split Squat', 'Dumbbell', 1]]) A.equal(g(name, type, equip), want, name);
  A.equal(g('Single Leg Glute Bridge', 'Glute Bridge', 'Bodyweight', 'b'), 1);
  const D = 864e5, first = (done, type, kg, name) => { // four sessions on one exercise, then the first go at another of the same library type
    const p = app({settings: '{"trainGoal":"muscle"}'}), now = Date.now(); Object.assign(p.g, {N: name, T: type, O: done});
    p.run("saveProfile({sex:'m',weight:80,height:180,age:24});for(const n of[O,N])addGear({...fromLibrary(LIBRARY.find(e=>e.name===T)),name:n});gear.since=0");
    p.g.H = [12, 9, 6, 3].map(d => ({id: 'w' + d, start: now - d * D, end: now - d * D + 36e5, from: 'forkcast', blocks: [{id: 'b', ex: done, sets: [1, 2, 3].map(() => ({type: 'normal', kg, reps: 10, done: 1, rpe: 8}))}]}));
    p.run('training={...training,list:H};startWorkout(null);saveActive({...active,blocks:[newBlock(N)]})'); return {...JSON.parse(JSON.stringify(p.run('adviceFor(active.blocks[0])'))), why: p.run('adviceWhy(active.blocks[0],adviceFor(active.blocks[0]))')}; };
  const two = first('Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 60, 'Wide Lat Pulldown'), one = first('Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 60, 'Single Arm Lat Pulldown (Cable)');
  A(one.kg >= two.kg * 0.4 && one.kg <= two.kg * 0.65, `${one.kg} for one arm, ${two.kg} for both`); A(one.high < two.high * 0.7);
  const back = first('Single Arm Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 30, 'Lat Pulldown (Cable)'); A(back.kg >= 35 && back.kg <= 50, `both arms after one: ${back.kg}`);
  const db = first('Bench Press (Dumbbell)', 'Bench Press (Dumbbell)', 30, 'Single Arm Bench Press (Dumbbell)'); A(db.kg >= 22 && db.kg <= 30, `a dumbbell is per hand already: ${db.kg}`);
  // once you have done it, your own sets decide
  const p = first('Single Arm Lat Pulldown (Cable)', 'Lat Pulldown (Cable)', 35, 'Wide Lat Pulldown'); A(p.kg > 35);
  A.match(one.why, /your lat pulldown with both arms, starting light/); A.match(two.why, /your other lat pulldown/);
  console.log('one side weights ok:', one.kg, 'to', one.high, 'against', two.kg, 'to', two.high, '| back', back.kg, '| dumbbell', db.kg);
}

// ---- typed names: the match keeps the side, and the machine it's done on (the calf raise on a leg press of 31 December 2026)
{
  const {matchText, typedAs, keepSide} = require('../core/gear.js'), {oneSided} = require('../core/workout.js'), t = app(); t.g.console = console;
  const first = text => { t.g.X = text; return JSON.parse(JSON.stringify(t.run('(e=>e?typedAs(e,X):null)(matchText(X)[0])'))); };
  for (const [text, name, type] of [['single leg calf raise on leg press', 'Single Leg Calf Press (Leg Press)', 'Calf Press (Machine)'], ['leg press calf raise one leg at a time', 'Single Leg Calf Press (Leg Press)', 'Calf Press (Machine)'], ['calf raise on the leg press', 'Calf Press (Leg Press)', 'Calf Press (Machine)'],
    ['single leg press', 'Single Leg Press (Machine)', 'Leg Press (Machine)'], ['One-legged leg extensions', 'Single Leg Extension (Machine)', 'Leg Extension (Machine)'], ['single arm lat pulldown', 'Single Arm Lat Pulldown (Cable)', 'Lat Pulldown (Cable)'], ['SL RDL', 'Single Leg Romanian Deadlift (Dumbbell)', 'Single Leg Romanian Deadlift (Dumbbell)'],
    ['alternating hammer curls', 'Alternating Hammer Curl (Dumbbell)', 'Hammer Curl (Dumbbell)'], ['one arm dumbbell row', 'Dumbbell Row', 'Dumbbell Row'], ['bulgarian split squat single leg', 'Bulgarian Split Squat', 'Bulgarian Split Squat'],
    ['leg press on leg press machine', 'Leg Press (Machine)', 'Leg Press (Machine)'], ['straight arm pulldown', 'Straight Arm Lat Pulldown (Cable)', 'Straight Arm Lat Pulldown (Cable)'], ['incline dumbbell press', 'Incline Bench Press (Dumbbell)', 'Incline Bench Press (Dumbbell)']]) {
    const d = first(text); A(d, text); A.equal(d.name, name, text); A.equal(d.type, type, text);
  }
  // every lift in the library, typed with a side in front, is still found and still logs left and right
  for (const e of LIBRARY) for (const limb of ['arm', 'leg']) { if (!'wb'.includes(e.kind) || !LIMBS[limb].test(e.name) || oneSided(e.name) || limb === 'leg' && /^(Chest|Shoulders|Triceps|Lats|Upper back|Traps|Biceps|Forearms)$/.test(e.muscle)) continue;
    t.g.X = `single ${limb} ${e.name}`; const got = JSON.parse(JSON.stringify(t.run('matchText(X).map(e=>typedAs(e,X))'))); A(got.some(d => d.type === e.name), t.g.X); for (const d of got) A(oneSided(d.name), `${t.g.X}: ${d.name}`); }
  A.equal(keepSide('Belt Squat', 'one leg belt squat'), 'Single Leg Belt Squat'); A.equal(keepSide('Single Arm Row', 'single arm row'), 'Single Arm Row'); A.equal(keepSide('Belt Squat', 'belt squat'), 'Belt Squat');
  // on the leg press you have: its gym and weight jumps, a one-leg picture, a lighter start, and the two-leg calf press isn't offered in its place
  t.run("pickGym(gymNamed('Here'));addGear({...fromLibrary(LIBRARY.find(e=>e.name==='Leg Press (Machine)')),gym:'Here',step:10});X='single leg calf raise on leg press';N=addGear(onMine(typedAs(matchText(X)[0],X)))");
  A.equal(t.run("gymName(gearOf(N).gym)+gearOf(N).step"), 'Here10'); A.equal(t.run('sideFor(N)'), true); A.equal(t.run('sideShare(gearOf(N))'), 0.55);
  const s = t.run('pictureOf(N).spec'); A.equal(s.movement + s.one, 'calf_pressleg'); A.equal(t.run("sameSides(N,'Calf Press (Machine)')"), false);
  t.run("pickGym(gymNamed('Elsewhere'))"); A.equal(t.run('onMine(typedAs(matchText(X)[0],X)).mine'), undefined, 'a leg press at another gym is another machine');
  // the side survives when AI does the matching, or finds nothing in the library
  const ai = async (text, o) => { Object.assign(t.g, {X: text, O: {clear: true, name: '', library: '', equipment: 'Machine', logged_as: 'weight and reps', main_muscles: ['Quads'], helping_muscles: [], ...o}}); t.run('converse=async()=>({out:O})'); return (await t.run("readGear({text:X},'m')")).name; };
  (async () => {
    A.equal(await ai('one leg calf thing on leg press', {library: 'Calf Press (Machine)'}), 'Single Leg Calf Press (Leg Press)'); A.equal(await ai('single leg belt squat', {name: 'Belt Squat'}), 'Single Leg Belt Squat'); A.equal(await ai('belt squat', {name: 'Belt Squat'}), 'Belt Squat');
    console.log('typed one side ok');
  })().catch(e => { console.error(e); process.exit(1); });
}
