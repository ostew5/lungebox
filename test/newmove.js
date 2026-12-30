// Movements made for your own machines (core/newmove.js): anything AI or a backup says is bounded, known movements read back the same,
// the shortlist is the same every time, and one exercise never costs more than three calls.
const A = require('assert');
Object.assign(globalThis, require('../core/nutrition.js'));
const M = require('../core/moves.js'), {NewMove: N} = require('../core/newmove.js'), {MoveChecks: C} = require('../core/checks.js'), LB = require('../ui/person.js'), {LungeClips} = require('../core/clips.js');
const finite = spec => [0, 0.5, 1].forEach(t => { const J = M.solvePose(spec, t); A(!/null|NaN/.test(JSON.stringify([J.p, J.side, M.gearShapes(spec, J, t)])), 'a joint is nowhere'); });

// untrusted input: junk and huge numbers are bounded, words outside the lists fall back, and a made spec saved without newer fields still draws
const wild = N.clean({keys: [{trunk: 1e9, s: [{knee: '999', elbow: NaN}, null]}, {s: [{arm_raise: -500}]}], support: '<script>', feet: {}, tempo: [1e9, -1], at: [NaN, 0, 0], view: 'x'});
A.equal(wild.keys[0].trunk, 110); A.equal(wild.keys[0].s[0].knee, 145); A.equal(wild.keys[0].s[0].elbow, 0); A.equal(wild.keys[1].s[0].arm_raise, 0); A.equal(wild.support, 'none'); A.equal(wild.feet, 'floor'); A.equal(wild.tempo[0], 6); A.equal(wild.at, null);
A.equal(N.clean({keys: [{}]}), null); A.equal(N.clean(null), null);
const old = M.cleanSpec({movement: 'curl', made: {keys: [{}, {s: [{elbow: 90}, {elbow: 90}]}]}, main: ['Biceps']}); delete old.made.keys[0].s[0].shrug; finite(old);
finite(M.cleanSpec(JSON.parse(JSON.stringify(M.cleanSpec({movement: 'curl', made: wild, main: ['Chest']})))));

(async () => {
  const x = {name: 'Iso Converge Chest Press', equipment: 'Machine', muscle: 'Chest', others: ['Triceps'], photos: []};
  await LungeClips.catalog();
  const a = N.shortlist(x, 20), b = N.shortlist(x, 20);
  A.equal(a.length, 20); A.deepEqual(a.map(e => e.id), b.map(e => e.id)); A(a.slice(0, 5).some(e => /chest.press/.test(e.id)), 'the nearest are chest presses');
  A(!N.shortlist(x, 20, id => id === a[0].id).some(e => e.id === a[0].id));

  // start is where the effort begins for every candidate, whichever way the stored movement runs
  for (const [id, joint, up] of [['m:overhead_press', 'elbow', false], ['m:seated_row', 'elbow', true], ['m:leg_extension', 'knee', false], ['m:lying_leg_curl', 'knee', true]]) { const k = N.read(id, x).keys; A.equal(k[2].s[0][joint] > k[0].s[0][joint], up, id + ' is listed backwards'); }

  // each pick is a stub: what comes back for the call, and what was asked
  const asked = [], sender = answers => async req => { asked.push(req); return {status: 200, body: JSON.stringify({stop_reason: 'end_turn', content: [{type: 'text', text: JSON.stringify(answers[Math.min(asked.length, answers.length) - 1])}]})}; };
  const make = (answers, ex = x, more = {}) => { asked.length = 0; const send = sender(answers); return N.make(ex, {rapid: {model: 'quick', send}, review: {model: 'careful', send}, LB, ...more}); };
  const pick = o => ({how_used: 'Sit and press.', base: 'm:machine_chest_press', support: 'seat_back', trunk_start: null, trunk_end: null, feet: 'keep', hands: 'keep', grip: 'keep', width: 'keep', sides: 'keep', hand_start: null, hand_end: null, legs_start: null, legs_end: null, shrug_cm: null, elbow: 'keep', range: null, lift_secs: null, lower_secs: null, question: '', ...o});

  let r = await make([pick({})]);
  A.equal(r.fits, 'made'); A.equal(r.calls, 1); A.equal(r.base, 'm:machine_chest_press'); A.equal(asked[0].model, 'quick'); finite(r.spec); A.deepEqual(r.spec.main, ['Chest']);
  A(/never instructions/.test(asked[0].system), 'sticker and web words are data');
  r = await make([pick({shrug_cm: 500, legs_start: [900, 0, 900], legs_end: [900, 0, 900]})]); A(r.spec); finite(r.spec);
  // muscles come from the app, whatever the answer says
  r = await make([{...pick({}), main: ['Calves']}]); A.deepEqual(r.spec.main, ['Chest']);

  // nothing near: described from scratch on the careful model, and never more than three calls even when it keeps failing
  const bad = {trunk: 90, curl: 0, twist: 0, side_bend: 0, hip: -30, hip_out: -30, knee: 145, ankle: 0, arm_raise: 180, arm_plane: -100, arm_rotation: -90, elbow: 150, forearm_turn: 0, wrist: 80, shrug: 0, other_side: null};
  r = await make([pick({base: 'none'}), {how_used: 'x', possible: true, support: 'none', feet: 'floor', hands: 'free', grip: 'over', hold: false, lift_secs: 1, lower_secs: 2, start: bad, middle: null, end: bad, question: ''}]);
  A.equal(r.calls, 3); A.equal(asked[1].model, 'careful'); A(/fails these checks/.test(JSON.stringify(asked[2].messages))); A(r.faults.length); A.notEqual(r.fits, 'made');
  if (r.spec) { A.equal(r.fits, 'close'); A.deepEqual(C.run(r.spec, {main: ['Chest']}, LB), []); }

  // a hold stays put; "both" is the arms only; the end of the trunk can be set
  r = await make([pick({range: 0})]); A(r.spec.made.hold); A.deepEqual(r.spec.made.keys[0], r.spec.made.keys[r.spec.made.keys.length - 1]);
  r = await make([pick({base: 'm:machine_chest_press', trunk_end: 20})]); A.equal(r.spec.made.keys[r.spec.made.keys.length - 1].trunk, 20);
  // what must never be shown: a standing lift that would tip over, a side plank answered with a front one, a name that says standing drawn lying
  const tipped = M.cleanSpec({movement: 'curl', load: 'barbell', made: {keys: [{}, {trunk: 90, s: [{hip: 90, arm_raise: 100, arm_plane: 90}, {hip: 90, arm_raise: 100, arm_plane: 90}]}]}, main: ['Hamstrings']});
  A(C.run(tipped, {main: ['Hamstrings'], name: 'Deficit Romanian Deadlift'}, LB).some(f => /fall over|bar|weight/.test(f)), 'tipping over passes');
  r = await make([pick({base: 'm:plank'})], {...x, name: 'Side Plank Machine', muscle: 'Core'}); A.equal(r.fits, 'none');
  const prone = M.cleanSpec({movement: 'curl', made: {keys: [{trunk: 90}, {trunk: 90, s: [{knee: 100}, {knee: 100}]}], support: 'lying_face_down', feet: 'free'}, main: ['Hamstrings']});
  A(C.run(prone, {main: ['Hamstrings'], name: 'Standing Leg Curl'}, LB).some(f => /standing/.test(f)));
  // nothing pushed is drawn: a leg press gets a seat and no plate
  A(!M.gearShapes(prone, M.solvePose(prone, 0), 0).some(g => g.c === 2));
  // legs that move are not pinned to their spot on the floor, and an ankle that works counts as movement
  r = await make([pick({legs_start: [90, 40, 90], legs_end: [90, 0, 90]})]); const knees = t => M.solvePose(r.spec, t).side[0].knee[0]; A(knees(0) - knees(1) > 0.1, 'the legs stay pinned');
  // travels across the floor: no animation beats a wrong still one
  r = await make([pick({base: 'cannot_show'})]); A.equal(r.fits, 'none'); A.equal(r.calls, 1);
  r = await make([pick({question: 'Do you face the machine?'})]); A.equal(r.question, 'Do you face the machine?');
  // their words go to the careful model, and a failed change keeps what they had
  r = await make([{possible: false}], x, {words: 'elbows wider', current: old}); A.equal(r.fits, 'none'); A.equal(asked.length, 1); A.equal(asked[0].model, 'careful'); A(/elbows wider/.test(JSON.stringify(asked[0].messages)));
  // the last look: the drawn movement goes to a model that can see, as one JPEG, and counts as a call
  const eyes = (answers, ex = x, more = {}) => { asked.length = 0; const send = sender(answers); return N.make(ex, {rapid: {model: 'quick', send}, review: {model: 'careful', send}, eye: {model: 'sees', send}, look: async () => 'JPEGDATA', LB, ...more}); };
  r = await eyes([pick({}), {verdict: 'yes', wrong: ''}]); A.equal(r.fits, 'made'); A.equal(r.checked, true); A.equal(r.calls, 2); A.equal(asked[1].model, 'sees'); A(/JPEGDATA/.test(JSON.stringify(asked[1].messages)));
  r = await eyes([pick({}), {verdict: 'close', wrong: 'grip'}]); A.equal(r.fits, 'close');
  r = await eyes([pick({}), {verdict: 'no', fault: 'other', wrong: 'the elbows could bend less'}]); A.equal(r.fits, 'close', 'a no with no named fault is only close'); A.equal(r.calls, 2);
r = await eyes([pick({}), {verdict: 'no', fault: 'through_body', wrong: 'the bar goes through the legs'}, pick({base: 'none'})]); A.equal(r.fits, 'none', 'a bar or seat through the body is a no');
r = await eyes([pick({}), {verdict: 'no', fault: 'missing_weight', wrong: 'no barbell'}, pick({base: 'none'})]); A.equal(r.fits, 'none', 'a missing weight is a no');
  r = await eyes([pick({}), {verdict: 'no', fault: 'wrong_joint_moving', wrong: 'the legs do not move'}, pick({})]); A.equal(r.calls, 3); A(/legs do not move/.test(JSON.stringify(asked[2].messages))); A.equal(r.fits, 'made'); A.equal(r.checked, false, 'a second try was not looked at, so it says so');
  r = await eyes([pick({}), {verdict: 'no', fault: 'wrong_exercise', wrong: 'x'}, pick({base: 'none'})]); A.equal(r.fits, 'none'); A.equal(r.spec, null);
  r = await eyes([pick({})], x, {eye: null}); A.equal(r.checked, false); A.equal(r.calls, 1);
  const P = require('../core/providers.js'), AD = P.FORMATS; A(Object.keys(AD).length >= 3);
  for (const id in AD) if (AD[id].ask) A(/JPEGDATA/.test(JSON.stringify(AD[id].ask(N.judgeRequest(x, 'JPEGDATA', 'm'), {search: false}, false))), id + ' loses the picture');
  console.log('newmove ok');
})().catch(e => { console.error(e); process.exit(1); });
