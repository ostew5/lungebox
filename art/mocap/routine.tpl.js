'use strict';
/* What John and Jane do when you pick them, and now and then on Me. Real people recorded in the CMU Graphics Lab Motion Capture Database (mocap.cs.cmu.edu),
   which is free to use. Built by art/mocap/make.py. Only directions are kept, so the figures keep their own proportions.
   dirs, per frame: pelvis up and front, chest up and front, upper arm and forearm left then right, thigh and shin left then right, both feet, face. root: how the hips drift. */
const ROUTINE = __DATA__;
const routineLong = kind => (ROUTINE[kind].n - 1) / ROUTINE.fps;
/** The pose t seconds in, for LungeBody's setPose. It eases out of and back into rest, which is what LungeBody.poses.relaxed gives. */
function routinePose(kind, t, rest) {
  const c = ROUTINE[kind], raw = s => new Int8Array(Uint8Array.from(atob(s), x => x.charCodeAt(0)).buffer); if (!c.d) { c.d = raw(c.dirs); c.r = raw(c.root); }
  const {add, sub, mul, dot, cross, unit, off, mix, bend} = RIG, long = routineLong(kind), amount = Math.min(soft(t / 0.7), soft((long - t) / 0.9)); if (amount <= 0) return rest;
  const f = Math.max(0, Math.min(c.n - 1.001, t * ROUTINE.fps)), i = Math.floor(f), u = f - i, w = c.d.length / c.n, A = rest.J, S = A.side;
  const dir = (k, was) => { const v = unit([0, 1, 2].map(x => c.d[i * w + k * 3 + x] * (1 - u) + c.d[(i + 1) * w + k * 3 + x] * u)); return unit(mix(was, v, amount)); }, at = x => (c.r[i * 2 + x] * (1 - u) + c.r[(i + 1) * 2 + x] * u) / 200 * amount;
  const lowUp = dir(0, A.lowUp), low = unit(off(dir(1, A.low), lowUp)), up = dir(2, A.up), front = unit(off(dir(3, A.front), up)), X = cross(up, front), Xl = cross(lowUp, low);
  let p = [A.p[0] + at(0), 0, A.p[2] + at(1)], floor = 9; const legs = {};
  for (const x of [1, -1]) {
    const s = S.find(q => q.x === x), k = x > 0 ? 0 : 2, hip = add(add(p, Xl, 0.09 * x), lowUp, -0.02), knee = add(hip, dir(8 + k, unit(sub(s.knee, s.hip))), 0.44), foot = add(knee, dir(9 + k, unit(sub(s.foot, s.knee))), 0.43), toe = add(foot, dir(x > 0 ? 12 : 13, unit(sub(s.toe, s.foot))), 0.147);
    legs[x] = {hip, knee: bend(hip, foot, knee, unit(off(sub(toe, foot), [0, 1, 0]))), foot, toe}; floor = Math.min(floor, foot[1] - 0.08, toe[1] - 0.044);
  }
  const raise = v => [v[0], v[1] - floor, v[2]]; p = raise(p);
  const mid = add(p, lowUp, 0.22), neck = add(mid, up, 0.28), opts = {look: dir(14, unit(rest.opts.look || [0, 0, 1]))};
  const side = [1, -1].map(x => {
    const s = S.find(q => q.x === x), k = x > 0 ? 4 : 6, L = legs[x], hip = raise(L.hip), knee = raise(L.knee), foot = raise(L.foot), sh = add(add(neck, X, 0.198 * x), up, -0.045), elbow = add(sh, dir(k, unit(sub(s.elbow, s.sh))), 0.29); let hand = add(elbow, dir(k + 1, unit(sub(s.hand, s.elbow))), 0.3);
    // these two are broader than the people recorded, so keep the hands outside the trunk
    const clear = (m, half, rx, rz) => { const d = sub(hand, m), dy = Math.abs(dot(d, up)) / half; if (dy >= 1) return; const e = Math.sqrt(1 - dy ** 4), a = dot(d, X) / (rx * e), b = dot(d, front) / (rz * e), n = Math.hypot(a, b); if (n < 1 && n > 0.01) hand = add(add(hand, X, a * rx * e * (1 / n - 1)), front, b * rz * e * (1 / n - 1)); };
    clear(add(mid, up, 0.12), 0.3, kind === 'male' ? 0.225 : 0.19, 0.17); clear(p, 0.24, 0.235, 0.18); hand = add(elbow, unit(sub(hand, elbow)), 0.3);
    const bent = soft((1 - dot(unit(sub(elbow, sh)), unit(sub(hand, elbow)))) / 0.5), h = rest.opts[x > 0 ? 'left' : 'right'], high = soft((unit(sub(hand, elbow))[1] + 0.2) / 0.8), tight = Math.max(bent, high) * amount;
    const hang = add(add(mul(X, -0.93 * x), front, -0.32), up, 0.05), raised = add(mul(X, -x), front, 0.1);
    opts[x > 0 ? 'left' : 'right'] = {hands: 'rest', palm: unit(mix(hang, raised, high * amount)), grip: h.grip * (1 - tight) + tight, index: h.index * (1 - tight) + tight};
    return {x, sh, elbow, hand, el: [0.2 * x, 0, -1], hip, knee, foot, toe: raise(L.toe), k: unit(off(sub(L.toe, L.foot), [0, 1, 0]))};
  });
  return {J: {p, mid, neck, up, front, low, lowUp, side, free: true}, opts};
}
const RIG = (() => {
  const add = (a, b, s = 1) => a.map((x, i) => x + b[i] * s), sub = (a, b) => add(a, b, -1), mul = (a, s) => a.map(x => x * s), dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => mul(a, 1 / (Math.hypot(...a) || 1)), off = (a, n) => add(a, n, -dot(a, n)), cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], mix = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t);
  /** Where the knee goes: straight legs bend towards the toes, bent ones the way they were recorded. */
  const bend = (h, f, was, toes) => { const l1 = 0.44, l2 = 0.43, d = sub(f, h), n = Math.min(Math.hypot(...d), (l1 + l2) * 0.9995), ax = unit(d), x = (l1 * l1 - l2 * l2 + n * n) / (2 * n), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)), seen = off(sub(was, h), ax), pole = unit(off(mix(toes, unit(seen), 0.5 * soft((Math.hypot(...seen) - 0.06) / 0.1)), ax)); return add(add(h, ax, x), pole, y); };
  return {add, sub, mul, dot, cross, unit, off, mix, bend};
})();
