'use strict';
/* What a movement has to pass, from anywhere: joints inside their limits, nothing through the floor or the body, the body on its support, no
   jumps, and the muscle it's for changing length. One copy, used by the tests (test/limits.js, test/form.js) and by the phone on movements
   made for your own machines (core/newmove.js). Needs the rig from ui/person.js, which is passed in. */
if (typeof solvePose === 'undefined' && typeof require === 'function' && typeof module !== 'undefined') Object.assign(globalThis, require('./moves.js'));
const MoveChecks = (() => {
  const rad = Math.PI / 180, deg = 180 / Math.PI, clamp = x => Math.max(-1, Math.min(1, x));
  const ang = (a, b) => Math.acos(clamp(VEC.dot(VEC.norm(a), VEC.norm(b)))) * deg, dist = (a, b) => VEC.len(VEC.sub(a, b)), range = a => Math.max(...a) - Math.min(...a);
  const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const qrot = (q, v) => { const t = VEC.mul(cross(q, v), 2); return VEC.add(VEC.add(v, t, q[3]), cross(q, t)); }, inv = q => [-q[0], -q[1], -q[2], q[3]];
  const GRIP = 0.082, DEEP = 0.03;
  const soft = x => x * x * (3 - 2 * x), ease = (a, b, x) => soft(Math.max(0, Math.min(1, (x - a) / (b - a))));

  /** Every joint of a solved body, in the clinical sense, and how far the hands and feet are from where the movement wants them. */
  function measure(R, p, J, spec, opts) {
    const id = R.id, H = b => p.H[id(b)], Q = b => p.Q[id(b)], k = p.k, o = [];
    const spine = Math.atan2(cross(J.lowUp, J.up)[0], VEC.dot(J.lowUp, J.up)) / rad; o.push(['spineFlex', spine], ['spineExt', -spine]);
    o.push(['neck', ang(qrot(Q('head'), [0, 1, 0]), qrot(Q('chest'), [0, 1, 0]))]);
    for (const j of J.side) {
      const s = j.x > 0 ? 'L' : 'R', x = j.x, D = R.side[s], mine = {...opts, ...(x > 0 ? opts.left : opts.right)};
      const sh = H('uarm' + s), el = H('fore' + s), wr = H('hand' + s), u1 = VEC.norm(VEC.sub(el, sh)), u2 = VEC.norm(VEC.sub(wr, el)), flex = ang(u1, u2);
      o.push(['elbowFlex', flex, s]);
      // shoulder: the upper arm against the chest
      const h = qrot(inv(Q('chest')), u1), E = ang(h, [0, -1, 0]), out = h[0] * x;
      if (h[2] >= 0) { const f = Math.atan2(h[2], Math.abs(out)) / rad / 90; o.push(['shoulderElev', E, s, f]); }
      else { if (h[1] < 0) o.push(['shoulderExt', Math.asin(clamp(-h[2])) / rad, s]); o.push(['shoulderElev', E, s, 0]); }
      if (R.B.includes('scap' + s)) { const g = ang(qrot(inv(Q('scap' + s)), u1), [0, -1, 0]); o.push(['glenohumeral', g, s]); }
      // twisting of the upper arm, where the elbow is bent enough to show it
      if (flex > 45 && flex < 140 && E < 130) {
        const d = [0, -1, 0], c = cross(d, h), w = 1 + VEC.dot(d, h), l = Math.hypot(...c, w), swing = [c[0] / l, c[1] / l, c[2] / l, w / l];
        const f = qrot(inv(Q('chest')), VEC.norm(VEC.off(u2, u1))), n = qrot(swing, [0, 0, 1]), a = Math.atan2(VEC.dot(cross(n, f), h), VEC.dot(n, f)) / rad * x;
        o.push(['shoulderOut', -a, s], ['shoulderIn', a, s]); // a counts towards the body
      }
      if (mine.hands && mine.hands !== 'rest' && !mine.flat && flex > 45) {
        const n0 = VEC.mul(VEC.norm(cross(u1, u2)), x), pl = VEC.norm(VEC.off(qrot(Q('hand' + s), D.palm), u2)), a = Math.atan2(VEC.dot(cross(n0, pl), u2), VEC.dot(n0, pl)) / rad * x;
        o.push(['pronation', a, s], ['supination', -a, s]);
      }
      const reach = VEC.norm(qrot(Q('hand' + s), D.reach)), pl = VEC.norm(qrot(Q('hand' + s), D.palm)), bent = ang(u2, reach);
      o.push([VEC.dot(VEC.off(u2, reach), pl) > 0 ? 'wristExt' : 'wristFlex', bent, s, mine.flat ? 1 : 0]);
      // legs
      const hip = H('thigh' + s), kn = H('shin' + s), an = H('foot' + s), t = VEC.norm(VEC.sub(kn, hip)), sn = VEC.norm(VEC.sub(an, kn)), tp = qrot(inv(Q('hips')), t), knee = ang(t, sn);
      o.push(['kneeFlex', knee, s]);
      const hf = Math.atan2(tp[2], -tp[1]) / rad; if (Math.hypot(tp[1], tp[2]) > 0.5) o.push(['hipFlex', hf, s], ['hipExt', -hf, s]);
      const ab = Math.asin(clamp(tp[0] * x)) / rad; o.push(['hipAbd', ab, s], ['hipAdd', -ab, s]);
      const td = VEC.norm(qrot(Q('foot' + s), D.foot)), df = 108 - ang(VEC.mul(sn, -1), td), loaded = ease(10, 60, knee);
      o.push(['ankleDorsi', df, s, loaded], ['anklePlantar', -df, s]);
      // on the gear, and feet where the movement puts them (metres)
      const gr = mine.flat ? 0 : GRIP, held = mine.hands && mine.hands !== 'rest';
      if (held || mine.flat) { let q = VEC.add(wr, mine.reach ? VEC.norm(mine.reach) : u2, gr); if (!mine.flat) q = VEC.add(q, pl, DEEP); o.push(['hand', VEC.len(VEC.sub(VEC.mul(q, k), j.hand)), s]); }
      o.push(['foot', VEC.len(VEC.sub(VEC.mul(an, k), j.foot)), s]);
    }
    return o;
  }
  /** How far over its limit, in degrees (metres for hand and foot). */
  function over(sex, [name, v, , f]) {
    const L = JOINT_LIMITS[sex];
    if (name === 'hand') return v - 0.01; if (name === 'foot') return v - 0.012;
    if (name === 'shoulderElev') return v - (L.shoulderAbd + (L.shoulderFlex - L.shoulderAbd) * f);
    if (name === 'glenohumeral') return v - (L.shoulderFlex - L.bladeShare);
    if (name === 'ankleDorsi') return v - (L.ankleDorsi + (L.ankleLoaded - L.ankleDorsi) * f);
    if (name === 'wristExt' && f) return v - L.wristLoaded;
    return v - L[name];
  }

  /* How long each muscle is: straight lines between where it's attached on the rig, or lines wrapped round a joint (length grows with the joint's angle
     times how far the tendon runs from it). Metres. Several heads are listed where one line can't speak for the muscle.
     fr = {J, R, p, k, res} of one moment, s = which side. */
  function muscles(fr, s) {
    const {J, R, p, k, res} = fr, x = J.side[s].x, S = J.side[s], side = x > 0 ? 'L' : 'R', up = J.up, front = J.front, ua = VEC.norm(VEC.sub(S.elbow, S.sh)), fa = VEC.norm(VEC.sub(S.hand, S.elbow));
    const get = n => { const r = res.find(q => q[0] === n && q[2] === side); return r ? r[1] / deg : 0; };
    const off = (v, dx, u, f) => VEC.add(VEC.add(VEC.add(v, [1, 0, 0], dx * x), up, u), front, f), low = (dx, u, f) => VEC.add(VEC.add(VEC.add(J.p, [1, 0, 0], dx * x), J.lowUp, u), J.low, f);
    const sh = VEC.mul(p.H[R.id('uarm' + side)], k), along = d => VEC.add(sh, ua, d), flexed = ang(VEC.sub(S.sh, S.elbow), VEC.sub(S.hand, S.elbow)), bend = (180 - flexed) / deg, knee = (180 - ang(VEC.sub(S.hip, S.knee), VEC.sub(S.foot, S.knee))) / deg;
    const hip = get('hipFlex') - get('hipExt'), abd = get('hipAbd') - get('hipAdd'), dorsi = get('ankleDorsi') - get('anklePlantar'), wrist = get('wristFlex') - get('wristExt');
    return {
      Chest: [dist(off(J.neck, 0.02, -0.14, 0.09), along(0.09))],
      Shoulders: [dist(off(sh, 0, 0.05, 0.035), along(0.14)), dist(off(sh, 0.04, 0.05, 0), along(0.14)), dist(off(sh, 0, 0.04, -0.045), along(0.14))],
      Lats: [dist(off(J.mid, 0.09, 0, -0.07), along(0.07))],
      'Upper back': [dist(off(J.neck, 0.01, -0.12, -0.09), sh)],
      Traps: [dist(off(J.neck, 0.01, 0.1, -0.05), sh)],
      Biceps: [dist(off(sh, 0, 0, 0.025), VEC.add(S.elbow, fa, 0.05))],
      Triceps: [dist(sh, S.elbow) + 0.03 * bend, 0.24 + 0.03 * bend], // long head, and the two that only cross the elbow
      Forearms: [dist(VEC.add(S.elbow, ua, -0.07), S.hand), 0.25 + 0.015 * wrist],
      Quads: [0.42 + 0.045 * knee - 0.02 * hip, 0.35 + 0.045 * knee], // the one head that also crosses the hip, and the three that don't
      Hamstrings: [0.42 + 0.065 * hip - 0.035 * knee],
      Glutes: [0.2 + 0.07 * hip, 0.18 - 0.07 * abd],
      Adductors: [dist(low(0.01, -0.07, 0.02), VEC.mix(S.hip, S.knee, 0.75))],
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

  /** Distance from a point to a box that turns about x. Negative inside. */
  function toBox(p, g) {
    const d = VEC.sub(p, g.a), c = Math.cos(g.r), n = Math.sin(g.r), q = [Math.abs(d[0]) - g.b[0], Math.abs(c * d[1] + n * d[2]) - g.b[1], Math.abs(-n * d[1] + c * d[2]) - g.b[2]];
    return VEC.len(q.map(x => Math.max(x, 0))) + Math.min(Math.max(...q), 0);
  }
  const segPoint = (p, a, b) => { const ab = VEC.sub(b, a), t = Math.max(0, Math.min(1, VEC.dot(VEC.sub(p, a), ab) / (VEC.dot(ab, ab) || 1))); return dist(p, VEC.add(a, ab, t)); };
  const pads = (spec, J) => gearShapes(spec, J).filter(g => g.t === 'box' && g.c === 1 && g.b[1] < 0.06);

  const rigs = new Map(), rigOf = (LB, sex) => rigs.get(sex) || rigs.set(sex, LB.rig(sex)).get(sex);
  /* A forearm, wrist, neck or foot a little past its limit doesn't show, and these are the roughest to measure. */
  const LOOSE = ['pronation', 'supination', 'wristExt', 'wristFlex', 'neck', 'ankleDorsi', 'anklePlantar'];
  const N = 16, WHEN = ['at the start', 'on the way up', 'half way', 'near the end', 'at the end'];
  /* What each limit is called when it's said in words. */
  const SAID = {spineFlex: 'the back curls', spineExt: 'the back arches', neck: 'the neck bends', elbowFlex: 'an elbow bends', shoulderElev: 'an arm lifts', shoulderExt: 'an arm goes back', glenohumeral: 'a shoulder joint lifts', shoulderOut: 'an upper arm turns out', shoulderIn: 'an upper arm turns in',
    pronation: 'a forearm turns palm down', supination: 'a forearm turns palm up', wristExt: 'a wrist bends back', wristFlex: 'a wrist bends forward', kneeFlex: 'a knee bends', hipFlex: 'a hip bends', hipExt: 'a leg goes back', hipAbd: 'a leg goes out', hipAdd: 'a leg crosses in', ankleDorsi: 'an ankle bends up', anklePlantar: 'a foot points down'};
  /* What the body weighs where, from the drawn shapes: near enough to say whether it would fall over. */
  function weight(J, held) {
    let m = 0, x = 0, z = 0;
    const add = (p, w) => { m += w; x += p[0] * w; z += p[2] * w; };
    for (const q of bodyShapes(J)) add(VEC.mix(q.a, q.b, 0.5), (dist(q.a, q.b) + q.ra) * ((q.ra + q.rb) / 2) ** 2);
    if (held) add(VEC.mix(J.side[0].hand, J.side[1].hand, 0.5), m * 0.2);
    return [x / m, z / m];
  }
  /** Faults that show only on someone standing, lying on the floor, or against what the name says. frames: the solved moments. */
  function stance(spec, frames, name, how, fail) {
    const free = ['barbell', 'smith', 'dumbbells', 'dumbbell', 'kettlebell'].includes(spec.load), rest = spec.made ? spec.made.support : spec.support || 'none';
    const toes = /calf|soleus|tip ?toe|on (your |the )?toes|heel raise|sissy|pogo|jump|hop/i.test(name), split = /split squat|lunge/i.test(name) && !/bulgarian|elevated|box|step|jump/i.test(name);
    const hinge = free && /deadlift|rdl\b|good morning|squat/i.test(name), braced = /suspension|trx|\brings?\b|strap|landmine|assisted|wall|\blean|sled|cable|band|nordic|ghd/i.test(name);
    const floor = /push.?ups?\b|press.?ups?\b|plank/i.test(name) && !/incline|elevated|wall|\brings?\b|suspension|trx|stability|ball|box|bench|bar\b|handle|decline|side/i.test(name);
    const lying = J => Math.abs(Math.atan2(J.up[2], J.up[1])) * deg;
    for (const [i, {J}] of frames.entries()) {
      const when = WHEN[Math.round(i / (frames.length - 1) * 4)], [a, b] = J.side, low = a.foot[1] < b.foot[1] ? a : b, lean = lying(J);
      if (floor && Math.min(a.hand[1], a.elbow[1], b.hand[1], b.elbow[1]) > 0.14) fail('onfloor', `the hands and forearms are off the floor ${when}`);
      // bent over is still standing; lying the whole way through isn't
      if ((/\bstanding\b/i.test(name) || (/\byou(r)? stand|\bstanding\b/i.test(how) && !/\blie|lying/i.test(how))) && frames.every(f => lying(f.J) > 70)) fail('posture', `it is done standing but the figure is lying ${when}`);
      if (/\bseated\b|\bsitting\b/i.test(name) && !/stand/i.test(name) && Math.max(a.hip[1] - a.knee[1], b.hip[1] - b.knee[1]) > 0.3) fail('posture', `it is done seated but the figure is not sitting ${when}`);
      if (/\blying\b|supine|\bprone\b/i.test(name) && lean < 45) fail('posture', `it is done lying but the figure is upright ${when}`);
      // standing: on the floor, nothing else holding the weight
      if (rest !== 'none' || floor || braced || /lying|seated|sitting|supine|prone|kneel|hang|pull.?up|chin.?up|\bdips?\b|floor|bench|bridge|thrust|leg curl|back extension|slide|slider|\broman\b|crunch|sit.?up|push.?up|press.?up|plank|parallel|tibialis|doorframe|renegade|run\b/i.test(name)) continue;
      if (Math.min(...frames.map(f => lying(f.J))) > 70) continue; // a lying movement, whatever it's called
      if (J.p[1] < 0.35 || Math.min(a.knee[1], b.knee[1]) < 0.18 || (spec.made && spec.made.hands === 'fixed')) continue;
      if (low.foot[1] > 0.16 && !toes) fail('planted', `the feet are off the floor ${when}`);
      if (!toes) for (const s of split ? [low] : J.side) if (s.foot[1] < 0.14 && Math.abs(s.foot[1] - s.toe[1] - 0.045) > 0.06) fail('tiptoe', `a standing foot isn't flat on the floor ${when}`);
      if (split && J.side.some(s => Math.min(s.toe[1] - 0.035, s.foot[1] - 0.08) > 0.09)) fail('planted', `a foot that should be down is in the air ${when}`);
      const down = J.side.filter(s => Math.min(s.toe[1], s.foot[1]) < 0.16); if (!down.length) continue;
      const zs = down.flatMap(s => [s.foot[2] - 0.07, s.toe[2] + 0.04]), xs = down.flatMap(s => [s.foot[0] - 0.08, s.foot[0] + 0.08]), [x, z] = weight(J, free);
      if (z < Math.min(...zs) - 0.05 || z > Math.max(...zs) + 0.05 || x < Math.min(...xs) - 0.08 || x > Math.max(...xs) + 0.08) fail('balance', `the weight isn't over the feet, so the body would fall over ${when}`);
      if (lean > 105) fail('trunk_angle', `the trunk tips past level ${when}`);
      const hands = (a.hand[2] + b.hand[2]) / 2, mid = (Math.min(...zs) + Math.max(...zs)) / 2;
      if (hinge && (hands - mid < -0.3 || hands - mid > 0.4)) fail('bar', `the weight in the hands isn't over the feet ${when}`);
    }
  }
  /* Lifts where the hips are what travels, on feet that stay where they are. */
  const HIPS = /squat|hip thrust|bridge|deadlift|\brdl\b|good ?morning/i, ON_PLATFORM = /hack|sled|pendulum|sissy|jump|hop|box|step|pistol|leg press/i, ONE_FOOT = /split|bulgarian|single.?leg|one.?leg|lunge|pistol|b.stance|step/i;
  function travel(frames, name, still, fail) {
    if (!HIPS.test(name) || /leg press|walk|wall.sit|raise/i.test(name)) return;
    const J0 = frames[0].J;
    if (!still && Math.max(...frames.map(f => dist(f.J.p, J0.p))) < 0.1) fail('travel', `the hips don't move, only the limbs do`);
    for (const [i, {J}] of frames.entries()) {
      const when = WHEN[Math.round(i / (frames.length - 1) * 4)], up = J.side.map(s => Math.min(s.foot[1], s.toe[1] + 0.045) > 0.17);
      if (!ON_PLATFORM.test(name) && (ONE_FOOT.test(name) ? up[0] && up[1] : up[0] || up[1])) fail('hanging', `the feet hang in the air ${when}`);
      if (!ONE_FOOT.test(name) && !/jump|hop/i.test(name) && J.side.some((s, k) => dist(s.foot, J0.side[k].foot) > 0.2)) fail('slide', `the feet move when they should stay put ${when}`);
    }
  }
  /** The faults of a movement as short facts, [] when it passes. main: the muscles the app says it's for. still: a hold, where nothing changes length. */
  function run(spec, {main = [], still = false, name = '', how = ''} = {}, LB) {
    const faults = new Map(), fail = (key, text) => { if (!faults.has(key)) faults.set(key, text); };
    for (const sex of ['male', 'female']) {
      const R = rigOf(LB, sex), frames = []; let last = null;
      if (typeof LungeClips !== 'undefined') LungeClips.body(sex); // how deep this body sits on a seat
      for (let i = 0; i <= N; i++) {
        const t = i / N, J = solvePose(spec, t), opts = {...LB.hands(spec), ...handOpts(spec, t), rom: JOINT_LIMITS[sex]}, p = LB.solve(R, J, opts), res = measure(R, p, J, spec, opts), when = WHEN[Math.round(t * 4)];
        frames.push({J, R, p, k: p.k, res});
        for (const r of res) {
          const much = over(sex, r);
          if (r[0] === 'hand') { if (much > 0.04) fail('hand', `a hand can't reach where the pose puts it, ${Math.round(r[1] * 100)} cm short ${when}`); }
          else if (r[0] === 'foot') { if (much > 0.02) fail('foot', `a foot can't reach where the pose puts it ${when}`); }
          else if (much > (LOOSE.includes(r[0]) ? 20 : 8)) fail(r[0], `${SAID[r[0]] || r[0]} ${Math.round(much)} degrees past its limit ${when}`);
        }
        const shapes = bodyShapes(J);
        for (const q of shapes) if (Math.min(q.a[1] - q.ra, q.b[1] - q.rb) < -0.05) fail('floor', `part of the body is under the floor ${when}`);
        for (const s of J.side) for (const q of [VEC.mix(s.elbow, s.hand, 0.5), s.elbow, s.hand]) if (segPoint(q, J.p, VEC.mix(J.p, J.neck, 0.82)) < 0.06) fail('trunk', `an arm goes through the trunk ${when}`);
        if (J.side[0].hand[0] - J.side[1].hand[0] < -0.2) fail('arms', `the arms pass through each other ${when}`);
        if (J.side[0].knee[0] - J.side[1].knee[0] < 0.02 && Math.abs(J.side[0].knee[1] - J.side[1].knee[1]) < 0.05 && Math.abs(J.side[0].knee[2] - J.side[1].knee[2]) < 0.05) fail('legs', `the legs pass through each other ${when}`);
        if (last) p.Q.forEach((q, b) => { const o = last.Q[b]; if (2 * Math.acos(Math.min(1, Math.abs(q[0] * o[0] + q[1] * o[1] + q[2] * o[2] + q[3] * o[3]))) * deg > 90 || dist(VEC.mul(p.H[b], p.k), VEC.mul(last.H[b], last.k)) > 0.2) fail('jump', `the figure jumps ${when}`); });
        last = p;
      }
      stance(spec, frames, name, how, fail);
      travel(frames, name, still, fail);
      // nothing of what's drawn, the posts under a seat included, stands through the body at any moment
      if (spec.made || spec.bare) for (const {J} of frames) {
        const boxes = gearShapes(spec, J).filter(g => g.t === 'box' && g.c === 1);
        if (boxes.some(g => bodyShapes(J).some(q => [0, 0.5, 1].some(u => toBox(VEC.mix(q.a, q.b, u), g) < -0.07)))) fail('crosses', 'the seat or a post stands through the body');
      }
      // the support holds the body, and the body doesn't sink into it
      if (pads(spec, frames[0].J).length) {
        let nearest = 9, deepest = 0;
        for (const {J} of frames) { const here = pads(spec, J); for (const q of bodyShapes(J)) for (let u = 0; u <= 1; u += 0.25) { const c = VEC.mix(q.a, q.b, u), r = q.ra + (q.rb - q.ra) * u; for (const g of here) { const d = toBox(c, g); nearest = Math.min(nearest, d - r); deepest = Math.min(deepest, d); } } }
        if (nearest > 0.05) fail('float', `the body doesn't touch its support, ${Math.round(nearest * 100)} cm clear`);
        if (-deepest > 0.11) fail('sink', 'the body passes through its support');
      }
      const groups = main.filter(m => GROUPS.includes(m));
      if (!still && groups.length) {
        const by = groups.map(g => stretch(frames, g));
        if (by.every(d => d !== null && d < 0.05)) fail('muscle', `the main muscle (${groups.join(', ')}) doesn't change length between start and end`);
      }
    }
    return [...faults.values()];
  }
  return {measure, over, muscles, stretch, toBox, run};
})();
if (typeof module !== 'undefined') module.exports = {MoveChecks};
