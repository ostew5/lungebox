'use strict';
/* Movements from talktofit-3d-exercises (MIT, licences in motion/): key poses of 684 exercises, turned into the same joints solvePose gives, on our
   own proportions. tools/motion/convert.py writes motion/*.js. Each file is only loaded when a figure asks for one of its movements.
   A movement is: [key poses, timing points, frames a second, [camera turn, camera height], how closed the hands are, hands lie flat, weight, data]. */
const LungeClips = (() => {
  const raw = {}, read = new Map(); let list = null;
  const node = typeof require === 'function' && typeof module !== 'undefined';
  /** In tests the files are read straight from disk. The apps load them with a script tag first (see loadClip in ui/figure.js). */
  const file = name => { if (node) try { require(`../motion/${name}.js`); } catch (e) { /* not there */ } };
  const catalog = () => { if (!list) file('catalog'); return list || {}; };
  const has = id => { if (!id) return false; if (!raw[id] && node) { const c = catalog()[id]; if (c) file('c-' + c[0]); } return !!raw[id]; };
  // the columns of a key pose: hips, neck anchor, three turns, then for each side shoulder, hand, elbow, hand's turn, ankle, knee, foot's turn
  const HEAD = 15, SIDE = 21, MIRROR = [-1, 1, 1, -1, 1, 1, -1, 1, 1, 1, -1, -1, -1, 1, 1, -1, 1, 1, 1, -1, -1];
  const TURNS = [6, 9, 12, HEAD + 9, HEAD + 18, HEAD + SIDE + 9, HEAD + SIDE + 18];
  function decode(id) {
    let m = read.get(id); if (m) return m; if (!has(id)) return null;
    const [nk, nt, fps, view, grip, flat, prop, text] = raw[id], s = atob(text), b = new DataView(new ArrayBuffer(s.length));
    for (let i = 0; i < s.length; i++) b.setUint8(i, s.charCodeAt(i));
    const mirror = b.getUint8(0), still = i => (b.getUint8(1 + (i >> 3)) >> (i & 7)) & 1, cols = mirror ? HEAD + SIDE : HEAD + SIDE * 2;
    let o = 9; const u = () => { const v = b.getUint16(o, true); o += 2; return v; }, n = () => { const v = b.getInt16(o, true); o += 2; return v; };
    const at = Array.from({length: nk}, () => u() / 65535), times = Array.from({length: nt}, () => [u(), u() / 65535]);
    const fixed = []; for (let i = 0; i < cols; i++) if (still(i)) fixed[i] = n();
    const keys = at.map((_, k) => {
      const q = []; for (let i = 0; i < cols; i++) q[i] = still(i) ? fixed[i] : n();
      if (mirror) for (let i = 0; i < SIDE; i++) q[HEAD + SIDE + i] = q[HEAD + i] * MIRROR[i];
      // to metres and quaternions: a turn's fourth number follows from the other three
      const v = []; for (let i = 0; i < HEAD + SIDE * 2; ) {
        if (TURNS.includes(i)) { const x = q[i] / 32767, y = q[i + 1] / 32767, z = q[i + 2] / 32767; v.push([x, y, z, Math.sqrt(Math.max(0, 1 - x * x - y * y - z * z))]); i += 3; }
        else { v.push([q[i] / 10000, q[i + 1] / 10000, q[i + 2] / 10000]); i += 3; }
      }
      return v;
    });
    m = {at, times, fps, view, grip, flat, prop, keys}; read.set(id, m); if (read.size > 60) read.delete(read.keys().next().value); return m;
  }
  /** Every number of the pose at t, the place on the path from 0 to 1. */
  function blend(m, t) {
    let i = 0; while (i < m.at.length - 2 && m.at[i + 1] < t) i++;
    const a = m.keys[i], b = m.keys[i + 1] || a, f = m.at.length < 2 ? 0 : Math.max(0, Math.min(1, (t - m.at[i]) / (m.at[i + 1] - m.at[i] || 1)));
    return a.map((x, j) => {
      const y = b[j], s = x.length === 4 && x[0] * y[0] + x[1] * y[1] + x[2] * y[2] + x[3] * y[3] < 0 ? -1 : 1, v = x.map((q, c) => q * (1 - f) + y[c] * s * f);
      if (v.length === 4) { const l = Math.hypot(...v) || 1; return v.map(q => q / l); }
      return v;
    });
  }
  /** The three axes of a turn: where x, y and z end up. */
  const axes = ([x, y, z, w]) => [[1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y)], [2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x)], [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]];

  /** Every joint at t, in the shape solvePose gives. Their directions, our lengths: hands stay where theirs hold, feet where theirs stand. */
  function pose(id, t, {VEC, LIMB, bendTo}) {
    const m = decode(id), v = blend(m, t), [p0, n, P, C, Hd] = v, {add, sub, mul, dot, len, norm} = VEC;
    const [lx, lowUp, low] = axes(P), [cx, up, front] = axes(C), [, hy, hz] = axes(Hd), p = add(p0, lowUp, 0.02), neck = add(n, up, 0.045);
    const J = {p, mid: add(neck, up, -LIMB.high), neck, up, front, blade: [0, 0], low, lowUp, a: Math.atan2(lowUp[2], lowUp[1]), b: Math.atan2(up[2], up[1]), head: add(add(neck, hy, 0.2), hz, 0.025), side: [], tilt: 0, seated: false, look: hz, grips: []};
    [1, -1].forEach((x, i) => {
      const [sh0, hand0, elbow0, G, ankle, knee0, F] = v.slice(5 + i * 7, 12 + i * 7), r = sub(sh0, n);
      const sh = add(add(add(n, cx, LIMB.sh * x), up, dot(r, up)), front, dot(r, front)), flat = !!m.flat && hand0[1] < 0.12;
      const pole = add(sub(elbow0, mul(add(sh0, hand0), 0.5)), front, -1e-4), arm = bendTo(sh, hand0, LIMB.arm, m.flat ? len(sub(hand0, elbow0)) : LIMB.fore, pole);
      const hip = add(add(p, lx, LIMB.hip * x), lowUp, -0.02), k = add(sub(knee0, mul(add(hip, ankle), 0.5)), low, 1e-3), leg = bendTo(hip, ankle, LIMB.thigh, LIMB.shin, k);
      const [fx, fy, fz] = axes(F), toe = add(add(add(leg.end, fx, 0.02 * x), fy, -0.045), fz, 0.135);
      J.side.push({x, sh, elbow: arm.mid, hand: arm.end, el: norm(pole), hip, knee: leg.mid, foot: leg.end, toe, k: norm(k)});
      const [axis, reach, side] = axes(G), palm = m.flat ? mul(side, -1) : side; // an open hand is measured from its back
      J.grips.push(m.grip >= 0.3 ? {hands: 'over', flat: false, grip: m.grip === 1 ? 1 : 0.3, axis, reach, palm} : flat ? {hands: 'rest', flat: true, grip: 0.05, palm, reach} : {hands: 'rest', flat: false, grip: 0.2, palm, reach});
    });
    return J;
  }
  /** Where on the path a movement is after so many seconds, in its own tempo. lifted: how firm the working muscles stay. */
  function at(id, clock) {
    const m = decode(id), last = m.times[m.times.length - 1][0] + 1, f = (((clock * m.fps) % last) + last) % last;
    let i = 0; while (i < m.times.length - 2 && m.times[i + 1][0] <= f) i++;
    const [a, x] = m.times[i], [b, y] = m.times[i + 1] || m.times[i], k = b > a ? Math.min(1, (f - a) / (b - a)) : 0;
    return {t: x + (y - x) * k, lifted: 0.7};
  }
  return {has, at, pose, catalog, info: decode, add: d => { Object.assign(raw, d); }, setCatalog: c => { list = c; }, setOf: id => (catalog()[id] || [])[0]};
})();
if (typeof module !== 'undefined') { globalThis.LungeClips = LungeClips; module.exports = {LungeClips}; }
