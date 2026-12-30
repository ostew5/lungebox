'use strict';
/* Movements from talktofit-3d-exercises (MIT, licences in motion/): key poses of 684 exercises, turned into the same joints solvePose gives, on our
   own proportions. tools/motion/convert.py writes motion/*.js. Each file is only loaded when a figure asks for one of its movements.
   A movement is: [key poses, timing points, frames a second, [camera turn, camera height], how closed the hands are, hands lie flat, weight, data]. */
const LungeClips = (() => {
  const raw = {}, meshes = {}, read = new Map(); let list = null;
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
    const [nk, nt, fps, view, grip, flat, prop, text, gear] = raw[id], s = atob(text), b = new DataView(new ArrayBuffer(s.length));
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
    const [stays = [], moving = [], cables = []] = gear || [];
    m = {at, times, fps, view, grip, flat, prop, keys, still: stays, moving: moving.map(([name, t]) => [name, track(t, 7, [10000, 10000, 10000, 32767, 32767, 32767, 32767])]), cables: cables.map(([r, t]) => [r, track(t, 6, [10000, 10000, 10000, 10000, 10000, 10000])])}; read.set(id, m); if (read.size > 60) read.delete(read.keys().next().value); return m;
  }
  const bytes = text => { const s = atob(text), a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  /** The key frames of one moving thing: where they are on the path, and its numbers at each. */
  function track(text, n, scale) {
    const b = new DataView(bytes(text).buffer), nk = b.getUint16(0, true), at = [], keys = [];
    for (let k = 0; k < nk; k++) { at.push(b.getUint16(2 + k * 2, true) / 65535); keys.push(scale.map((s, c) => b.getInt16(2 + nk * 2 + (k * n + c) * 2, true) / s)); }
    return {at, keys};
  }
  function along({at, keys}, t) {
    let i = 0; while (i < at.length - 2 && at[i + 1] < t) i++;
    const a = keys[i], b = keys[i + 1] || a, f = at.length < 2 ? 0 : Math.max(0, Math.min(1, (t - at[i]) / (at[i + 1] - at[i] || 1)));
    return a.map((x, c) => x + (b[c] - x) * f);
  }
  /** Every mesh a movement stands among. */
  const needs = id => { const m = decode(id); return m ? [...new Set([...m.still.map(p => p[0]), ...m.moving.map(p => p[0])])] : []; };
  /** Where the machine is at t: still parts [name, x, y, z, turn], moving parts the same, cables [from, to, radius]. */
  function gearAt(id, t) {
    const m = decode(id);
    return {still: m.still, moving: m.moving.map(([name, k]) => [name, ...along(k, t)]), cables: m.cables.map(([r, k]) => { const v = along(k, t); return {a: v.slice(0, 3), b: v.slice(3), r}; })};
  }
  /** One mesh as triangles: metres, three corners each, with a shade. */
  function shape(name) {
    const m = meshes[name]; if (!m) return null; if (m.flat) return m.flat;
    return (m.flat = m.list.map(([shade, p, i]) => { const P = new Int16Array(bytes(p).buffer), I = bytes(i), out = new Float32Array(I.length * 3); for (let k = 0; k < I.length; k++) for (let c = 0; c < 3; c++) out[k * 3 + c] = P[I[k] * 3 + c] / 1000; return {shade, p: out}; }));
  }
  /** Corners with their face's normal and shade, seven numbers each, as the renderer takes them. turn and at move them first (the still parts). */
  function solid(list, turn, at) {
    const out = new Float32Array(list.reduce((n, x) => n + x.p.length / 3, 0) * 7); let o = 0;
    const R = turn && axes(turn), move = v => (R ? [0, 1, 2].map(i => R[0][i] * v[0] + R[1][i] * v[1] + R[2][i] * v[2] + at[i]) : v);
    for (const {shade, p} of list) for (let k = 0; k + 8 < p.length; k += 9) {
      const [a, b, c] = [0, 3, 6].map(j => move([p[k + j], p[k + j + 1], p[k + j + 2]])), u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], v = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], l = Math.hypot(...n) || 1;
      for (const q of [a, b, c]) { out.set([q[0], q[1], q[2], n[0] / l, n[1] / l, n[2] / l, shade], o); o += 7; }
    }
    return out;
  }
  const built = new Map(), keep = (key, make) => { let v = built.get(key); if (!v) { v = make(); built.set(key, v); if (built.size > 24) built.delete(built.keys().next().value); } return v; };
  /** What the renderer's setMachine takes at t, or null where the movement has no machine or its meshes aren't loaded. middle: of the body. */
  function machine(id, t, middle) {
    const names = needs(id); if (!names.length || !names.every(n => meshes[n])) return null;
    const g = gearAt(id, t), still = keep('s ' + id, () => { const parts = g.still.map(([n, x, y, z, ...q]) => solid(shape(n), q, [x, y, z])), all = new Float32Array(parts.reduce((n, p) => n + p.length, 0)); let o = 0; for (const p of parts) { all.set(p, o); o += p.length; } return all; });
    return {at: middle, still: {key: 's ' + id, data: still}, moving: g.moving.map(([n, x, y, z, ...q]) => { const l = Math.hypot(...q) || 1, r = axes(q.map(v => v / l)); return {key: n, data: keep(n, () => solid(shape(n))), r: r.flat(), t: [x, y, z]}; })};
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
  return {has, at, pose, catalog, info: decode, needs, gearAt, machine, mesh: (name, list) => { meshes[name] = {list}; }, add: d => { Object.assign(raw, d); }, setCatalog: c => { list = c; }, setOf: id => (catalog()[id] || [])[0]};
})();
if (typeof module !== 'undefined') { globalThis.LungeClips = LungeClips; module.exports = {LungeClips}; }
