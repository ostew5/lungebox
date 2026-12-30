'use strict';
/* Movements from talktofit-3d-exercises (MIT, licences in motion/): key poses of 684 exercises, turned into the same joints solvePose gives, on our
   own proportions. tools/motion/convert.py writes motion/*.js. Each file is only loaded when a figure asks for one of its movements.
   A movement is: [key poses, timing points, frames a second, [camera turn, camera height], how closed the hands are, hands lie flat, weight, data]. */
const LungeClips = (() => {
  const raw = {}, meshes = {}, fixes = {}, read = new Map(); let list = null, female = false;
  const node = typeof require === 'function' && typeof module !== 'undefined';
  /** In tests the files are read straight from disk. The apps load them with a script tag first (see loadClip in ui/figure.js). */
  const file = name => { if (node) try { require(`../motion/${name}.js`); } catch (e) { /* not there */ } };
  const catalog = () => { if (!list) { file('catalog'); file('fix'); } return list || {}; };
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
    m = {at, times, fps, view, grip, flat, prop, keys, still: stays, moving: moving.map(([name, t]) => [name, track(t, 7, [10000, 10000, 10000, 32767, 32767, 32767, 32767])]), cables: cables.map(([r, t]) => [r, track(t, 6, [10000, 10000, 10000, 10000, 10000, 10000])])};
    // which way each upper arm points on average, in the chest's axes
    m.rest = [0, 1].map(i => { const sum = [0, 0, 0]; for (const v of keys) { const [cx, cy, cz] = axes(v[3]), d = [0, 1, 2].map(c => v[7 + i * 7][c] - v[5 + i * 7][c]), l = Math.hypot(...d) || 1; [cx, cy, cz].forEach((a, n) => { sum[n] += (d[0] * a[0] + d[1] * a[1] + d[2] * a[2]) / l; }); } const l = Math.hypot(...sum) || 1; return sum.map(q => q / l); }); read.set(id, m); if (read.size > 60) read.delete(read.keys().next().value); return m;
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
  // Theirs steps into a lunge in an eighth of the rep, faster than any joint of ours is allowed to travel between two moments. So the step gets
  // more of the time and the holds less, the path itself unchanged.
  const EVEN = /lunge/;
  /** Where on their path the moment t is. */
  function when(id, m, t) {
    if (!EVEN.test(id)) return t;
    if (!m.even) { const far = m.keys.slice(1).map((key, i) => Math.max(...key.map((q, k) => (q.length === 3 ? Math.hypot(q[0] - m.keys[i][k][0], q[1] - m.keys[i][k][1], q[2] - m.keys[i][k][2]) : 0)))), all = far.reduce((a, b) => a + b, 0) || 1; let sum = 0; m.even = [0, ...far.map((d, i) => (sum += 0.5 * (m.at[i + 1] - m.at[i]) + 0.5 * d / all))]; }
    let i = 0; while (i < m.at.length - 2 && m.even[i + 1] < t) i++;
    return m.at[i] + (m.at[i + 1] - m.at[i]) * Math.max(0, Math.min(1, (t - m.even[i]) / (m.even[i + 1] - m.even[i] || 1)));
  }
  /** Every mesh a movement stands among. */
  const needs = id => { const m = decode(id); return m ? [...new Set([...m.still.map(p => p[0]), ...m.moving.map(p => p[0])])] : []; };
  /** Where the machine is at t: still parts [name, x, y, z, turn], moving parts the same, cables [from, to, radius]. */
  function gearAt(id, at) {
    const m = decode(id), t = when(id, m, at), drop = (fixes[id] || [])[7], sunk = drop ? drop * pulled(m, t) : 0, went = sunk ? blend(m, 0.5)[6][1] - blend(m, 0)[6][1] : 0;
    // whatever of the machine travels with the hands (the bar, the cable's end) comes down with them, and back with them in a row
    const low = (k, i) => { const y = along(k, t)[i]; return sunk && went < -0.1 && Math.abs(along(k, 0.5)[i] - along(k, 0)[i] - went) < 0.2 ? y - sunk : y; };
    const {draw, lower = 0} = LIFTS[id] || {}, far = draw ? blend(m, 0.5)[6][2] - blend(m, 0)[6][2] : 0, pull = draw ? draw * drawn(m, t) : 0, dip = draw ? lower * drawn(m, t) : 0;
    const held = (k, i) => pull && Math.abs(along(k, 0.5)[i] - along(k, 0)[i] - far) < 0.2, near = (k, i) => along(k, t)[i] - (held(k, i) ? pull : 0), under = (k, i) => low(k, i - 1) - (held(k, i) ? dip : 0);
    // a machine's own bar goes where ours rests on the trunk
    const rack = m.moving.length && rackOf(id), shift = rack ? racked(id, m, t, rack) : [0, 0, 0];
    return {still: m.still, moving: m.moving.map(([name, k]) => { const v = along(k, t); v[1] = under(k, 2) + shift[1]; v[2] = near(k, 2) + shift[2]; return [name, ...v]; }), cables: m.cables.map(([r, k]) => { const v = along(k, t); return {a: [v[0], under(k, 2), near(k, 2)], b: [v[3], under(k, 5), near(k, 5)], r}; })};
  }
  /** One mesh as triangles: metres, three corners each, with a shade. */
  function shape(name) {
    const m = meshes[name]; if (!m) return null; if (m.flat) return m.flat;
    return (m.flat = m.list.map(([shade, corner, step, p, i]) => { const P = bytes(p), I = bytes(i), out = new Float32Array(I.length * 3); for (let k = 0; k < I.length; k++) for (let c = 0; c < 3; c++) out[k * 3 + c] = corner[c] + P[I[k] * 3 + c] * step; return {shade, p: out}; }));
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

  /** v turned about the unit axis k by a radians. */
  const spin = (v, k, a) => { const c = Math.cos(a), s = Math.sin(a), d = (v[0] * k[0] + v[1] * k[1] + v[2] * k[2]) * (1 - c); return [v[0] * c + (k[1] * v[2] - k[2] * v[1]) * s + k[0] * d, v[1] * c + (k[2] * v[0] - k[0] * v[2]) * s + k[1] * d, v[2] * c + (k[0] * v[1] - k[1] * v[0]) * s + k[2] * d]; };
  /** How far down its travel a pull is at t: 0 with the hands at their highest, 1 at their lowest. */
  function pulled(m, t) {
    if (!m.span) { const y = m.keys.map(v => v[6][1]); m.span = [Math.min(...y), Math.max(...y)]; }
    return Math.max(0, Math.min(1, (m.span[1] - blend(m, t)[6][1]) / (m.span[1] - m.span[0] || 1)));
  }
  // What our body needs that theirs doesn't, for the big lifts (metres). sink: a squat goes this much deeper, to put our longer thigh at parallel.
  // hips and ahead: a deadlift starts with the hips this much higher and further forward, so ours doesn't fold past our hip limit. mid: the hands
  // stay this close to mid-foot, so the bar goes straight up. draw: a row finishes with the hands this much nearer, our body being thinner than
  // theirs, so the elbows get behind the ribs; lower: and this much lower, to the stomach.
  const LIFTS = {'machine-seated-cable-row': {draw: 0.14, lower: 0.06}, 'dumbbell-goblet-squat': {sink: 0.035}, 'barbell-squat': {sink: 0.065}, 'smith-machine-squat': {sink: 0.1}, 'front-squat': {sink: 0.065}, 'barbell-deadlift': {hips: 0.08, ahead: 0.14, mid: 0.11}};
  /** How far through its pull a row is at t: 0 with the arms out, 1 with the hands in. */
  function drawn(m, t) {
    if (!m.reach) { const z = m.keys.map(v => v[6][2]); m.reach = [Math.min(...z), Math.max(...z)]; }
    return Math.max(0, Math.min(1, (m.reach[1] - blend(m, t)[6][2]) / (m.reach[1] - m.reach[0] || 1)));
  }
  /** How far our racked bar is from where their hands hold theirs. */
  function racked(id, m, t, rack) {
    const v = blend(m, t), [, up, front] = axes(v[3]), sink = (LIFTS[id] || {}).sink || 0, down = sink ? sink * depth(m, t) : 0;
    return [1, 2].reduce((out, c) => { out[c] = v[1][c] + up[c] * (0.045 + rack.u) + front[c] * rack.f - (v[6][c] + v[13][c]) / 2 - (c === 1 ? down : 0); return out; }, [0, 0, 0]);
  }
  /** How far down the hips are at t: 0 standing, 1 at the bottom. */
  function depth(m, t) {
    if (!m.hips) { const y = m.keys.map(v => v[0][1]); m.hips = [Math.min(...y), Math.max(...y)]; }
    return Math.max(0, Math.min(1, (m.hips[1] - blend(m, t)[0][1]) / (m.hips[1] - m.hips[0] || 1)));
  }
  // Where a bar rests on our body, from the base of the neck: across the upper back, or on the front of the shoulders. u up, f forward, half: from
  // the middle to each hand. pole: which way the elbow points, [out, up, forward].
  const RACKS = {back: {u: -0.05, f: -0.078, half: 0.33, pole: [0.1, -1, -0.9]}, front: {u: -0.045, f: 0.095, half: 0.372, pole: [0.15, -0.2, 1]}};
  const rackOf = id => (/^(front-squat|smith-machine-front-squat)$/.test(id) ? RACKS.front
    : /^(barbell-squat|pause-squat|barbell-banded-back-squat|barbell-box-squats|smith-machine-squat|good-mornings|barbell-split-squat|barbell-reverse-lunge|alternating-barbell-forward-lunges|barbell-walking-lunge|barbell-bulgarian-split-squat|smith-machine-bulgarian-split-squat|single-leg-barbell-squat-low-box)$/.test(id) ? RACKS.back : null);
  /** Every joint at t, in the shape solvePose gives. Their directions, our lengths: hands stay where theirs hold, feet where theirs stand. */
  function pose(id, t, {VEC, LIMB, bendTo, NEAREST}) {
    const m = decode(id);
    t = when(id, m, t);
    const big = LIFTS[id] || {}, down = big.sink || big.hips ? depth(m, t) : 0, sunkHips = (big.sink || 0) * down, {add, sub, mul, dot, len, norm} = VEC;
    // a deeper squat: everything above the knees comes down together, the feet staying put
    const v = blend(m, t).map((q, k) => (sunkHips && q.length === 3 && (k < 2 || (k - 5) % 7 < 3) ? [q[0], q[1] - sunkHips, q[2]] : q)), [p0, n, P, C, Hd] = v;
    const [lx, lowUp, low] = axes(P), [cx, up, front] = axes(C), head = axes(Hd), p = add(p0, lowUp, 0.02), neck = add(n, up, 0.045);
    // the neck only bends so far from the chest
    let [, hy, hz] = head; const nod = Math.acos(Math.max(-1, Math.min(1, dot(hy, up)))), NECK = 43 * Math.PI / 180;
    if (nod > NECK) { const about = norm([hy[1] * up[2] - hy[2] * up[1], hy[2] * up[0] - hy[0] * up[2], hy[0] * up[1] - hy[1] * up[0]]); hy = spin(hy, about, nod - NECK); hz = spin(hz, about, nod - NECK); }
    const J = {p, mid: add(neck, up, -LIMB.high), neck, up, front, blade: [0, 0], low, lowUp, a: Math.atan2(lowUp[2], lowUp[1]), b: Math.atan2(up[2], up[1]), head: add(add(neck, hy, 0.2), hz, 0.025), side: [], tilt: 0, seated: false, look: hz, lookUp: hy, grips: []};
    // our body is thinner than theirs: hips and chest are each moved until the skin meets the seat or pad (found by tools/motion/settle.js)
    let [seat = [0, 0, 0], back = [0, 0, 0]] = (fixes[id] || []).slice(female ? 10 : 8);
    const was = norm(sub(J.neck, J.p));
    // hips higher with the shoulders at the same height: the trunk tips further forward and keeps its length
    if (big.hips) { const up2 = big.hips * down, on = (big.ahead || 0) * down, d = sub(J.neck, add(J.p, [0, 0, on])), far = Math.sqrt(Math.max(0, len(d) ** 2 - (d[1] - up2) ** 2)); seat = [0, up2, on]; back = [0, 0, Math.sign(d[2]) * (far - Math.abs(d[2]))]; }
    J.p = add(J.p, seat); J.neck = add(J.neck, back); J.head = add(J.head, back); J.mid = add(J.mid, add(mul(seat, 0.5), back, 0.5));
    // the trunk itself tilts when the two ends move differently
    const is = norm(sub(J.neck, J.p)), tilt = Math.acos(Math.max(-1, Math.min(1, dot(was, is))));
    if (tilt > 1e-4) { const about = norm([was[1] * is[2] - was[2] * is[1], was[2] * is[0] - was[0] * is[2], was[0] * is[1] - was[1] * is[0]]); for (const k of ['up', 'front', 'low', 'lowUp']) J[k] = spin(J[k], about, tilt); J.a = Math.atan2(J.lowUp[2], J.lowUp[1]); J.b = Math.atan2(J.up[2], J.up[1]); }
    // a bar pulled down comes further down: by drop metres at the bottom, nothing at the top
    const lower = (fixes[id] || [])[7] || 0, sunk = lower ? lower * pulled(m, t) : 0;
    const rack = rackOf(id);
    [1, -1].forEach((x, i) => {
      const [sh0, hand0, elbow0, G, ankle0, knee0, F] = v.slice(5 + i * 7, 12 + i * 7), r = sub(sh0, n);
      let sh = add(add(add(add(n, back), cx, LIMB.sh * x), J.up, dot(r, up)), J.front, dot(r, front)), flat = !!m.flat && hand0[1] < 0.12; let ankle = ankle0;
      // under a racked bar the shoulders sit the same way on the trunk whoever's movement it is
      if (rack) sh = add(add(add(n, back), cx, LIMB.sh * x), J.up, -0.012);
      let hand = sunk ? add(hand0, [0, -sunk, 0]) : hand0, pole = add(sub(elbow0, mul(add(sh0, hand0), 0.5)), front, -1e-4);
      if (big.mid) { const mid = ankle0[2] + 0.06; hand = [hand[0], hand[1], Math.max(mid - big.mid, Math.min(mid + big.mid, hand[2]))]; }
      if (big.draw) hand = add(hand, [0, -(big.lower || 0) * drawn(m, t), -big.draw * drawn(m, t)]);
      const d = sub(hand, sh), high = dot(d, up), ahead = dot(d, front), wide = dot(d, cx) * x;
      // a bar across the back: our arms reach it with a wider grip and the elbows under it, without wringing the shoulder
      if (ahead < 0.02 && Math.abs(high) < 0.16 && wide > 0 && !m.flat) { hand = add(hand, cx, x * Math.max(0, 0.3 - wide)); pole = add(add(mul(up, -1), front, -0.25), cx, x * 0.35); }
      // a hand can't come closer to its shoulder than the elbow folds: it goes out wider
      else { const near = len(sub(hand, sh)); if (near < NEAREST) hand = add(hand, cx, x * (Math.sqrt(Math.max(0, NEAREST * NEAREST - near * near + wide * wide)) - wide)); }
      // small corrections that keep the joints inside their limits, found by tools/motion/fit.js: elbow swung round, hand rolled, hands wider, shoulder raised
      // (a racked bar says where the arms go by itself: of the corrections only the knees apply)
      const [swing = 0, roll = 0, out = 0, lift = 0, pin = 0, , bend = 0] = rackOf(id) ? [0, 0, 0, 0, 0, 0, (fixes[id] || [])[6]] : fixes[id] || [];
      sh = add(sh, up, lift); hand = add(hand, cx, out * x);
      // an upper arm that should stay still is held towards where it is on average, and the forearm moves from there as theirs does
      if (pin) { const [a, b, c] = m.rest[i], ua = norm(add(mul(norm(sub(elbow0, sh0)), 1 - pin), add(add(mul(cx, a), up, b), front, c), pin)), elbow = add(sh, ua, LIMB.arm); hand = add(elbow, norm(sub(hand0, elbow0)), LIMB.fore); pole = sub(elbow, mul(add(sh, hand), 0.5)); }
      if (swing) pole = spin(pole, norm(sub(hand, sh)), swing * x);
      // a bar held on the trunk: it lies where our skin is, and the arms go to it
      if (rack) { hand = add(add(add(J.neck, J.up, rack.u), J.front, rack.f), cx, rack.half * x); pole = add(add(mul(cx, rack.pole[0] * x), J.up, rack.pole[1]), J.front, rack.pole[2]); }
      const arm = bendTo(sh, hand, LIMB.arm, m.flat ? len(sub(hand0, elbow0)) : LIMB.fore, pole);
      const hip = add(add(J.p, lx, LIMB.hip * x), lowUp, -0.02);
      // lying on a bench, hips let down onto the pad would fold the knees up: the foot goes out until the leg is as long from hip to ankle as before
      if (front[1] > 0.7 && seat[1] < -0.02 && ankle[1] < 0.2) { const was = len(sub(ankle, sub(hip, seat))), dx = ankle[0] - hip[0], dy = ankle[1] - hip[1], z = Math.sqrt(Math.max(0, was * was - dx * dx - dy * dy)); if (z > Math.abs(ankle[2] - hip[2])) ankle = [ankle[0], ankle[1], hip[2] + z * Math.sign(ankle[2] - hip[2])]; }
      let k = add(sub(knee0, mul(add(hip, ankle), 0.5)), low, 1e-3), leg = bendTo(hip, ankle, LIMB.thigh, LIMB.shin, k);
      if (bend) { k = spin(k, norm(sub(ankle, hip)), bend * x); leg = bendTo(hip, ankle, LIMB.thigh, LIMB.shin, k); }
      // the ankle only bends so far: past that the foot comes along with the shin
      const [fx, fy, fz] = axes(F), shin = norm(sub(leg.mid, leg.end)); let way = add(add(mul(fx, 0.02 * x), fy, -0.045), fz, 0.135);
      const knees = Math.acos(Math.max(-1, Math.min(1, dot(norm(sub(leg.mid, hip)), norm(sub(leg.end, leg.mid)))))) * 180 / Math.PI, loaded = Math.max(0, Math.min(1, (knees - 10) / 50)), least = (108 - 12 - 26 * loaded * loaded * (3 - 2 * loaded)) * Math.PI / 180;
      const size = len(way), lean = Math.acos(Math.max(-1, Math.min(1, dot(shin, way) / size))), held = Math.max(least, Math.min(158 * Math.PI / 180, lean));
      if (held !== lean) { const across = norm(sub(way, mul(shin, dot(way, shin)))); way = mul(add(mul(shin, Math.cos(held)), across, Math.sin(held)), size); }
      const toe = add(leg.end, way);
      // our own shoulder blade: it reaches forward with the elbow in front and draws back as the elbow goes behind
      J.blade[i] = Math.max(-12, Math.min(14, -dot(sub(arm.mid, sh), front) / LIMB.arm * 18));
      J.side.push({x, sh, elbow: arm.mid, hand: arm.end, el: norm(pole), hip, knee: leg.mid, foot: leg.end, toe, k: norm(k)});
      let [axis, reach, side] = axes(G); if (roll) { axis = spin(axis, reach, roll * x); side = spin(side, reach, roll * x); }
      let palm = m.flat ? mul(side, -1) : side;
      // round a racked bar: the wrist straight on the forearm, the palm towards the bar
      if (rack) { reach = norm(sub(arm.end, arm.mid)); axis = cx; const to = rack === RACKS.front ? mul(J.front, -1) : J.front; palm = norm(sub(to, mul(reach, dot(to, reach)))); } // an open hand is measured from its back
      // a wrist only bends so far: past that the hand comes round towards the forearm
      const fore = norm(sub(arm.end, arm.mid)), bent = Math.acos(Math.max(-1, Math.min(1, dot(fore, reach)))), MOST = 32 * Math.PI / 180;
      if (!flat && bent > MOST) { const about = norm([reach[1] * fore[2] - reach[2] * fore[1], reach[2] * fore[0] - reach[0] * fore[2], reach[0] * fore[1] - reach[1] * fore[0]]); axis = spin(axis, about, bent - MOST); palm = spin(palm, about, bent - MOST); reach = spin(reach, about, bent - MOST); }
      J.grips.push(m.grip >= 0.3 ? {hands: 'over', flat: false, grip: m.grip === 1 ? 1 : 0.3, axis, reach, palm} : flat ? {hands: 'rest', flat: true, grip: 0.05, palm, reach} : {hands: 'rest', flat: false, grip: 0.2, palm, reach});
    });
    // a body that lies on the floor is set on it, not in it
    const rise = (fixes[id] || [])[5] || 0; if (rise) { for (const q of [J.p, J.mid, J.neck, J.head, ...J.side.flatMap(s => [s.sh, s.elbow, s.hand, s.hip, s.knee, s.foot, s.toe])]) q[1] += rise; }
    return J;
  }
  /** Where on the path a movement is after so many seconds, in its own tempo. lifted: how firm the working muscles stay. */
  function at(id, clock) {
    const m = decode(id), last = m.times[m.times.length - 1][0] + 1, f = (((clock * m.fps) % last) + last) % last;
    let i = 0; while (i < m.times.length - 2 && m.times[i + 1][0] <= f) i++;
    const [a, x] = m.times[i], [b, y] = m.times[i + 1] || m.times[i], k = b > a ? Math.min(1, (f - a) / (b - a)) : 0;
    return {t: x + (y - x) * k, lifted: 0.7};
  }
  return {has, at, pose, racks: id => !!rackOf(id), catalog, info: decode, needs, gearAt, machine, shape, /** Which body is about to be posed: it decides how deep each sits on a seat. */ body: kind => { female = kind === 'female'; }, fix: d => { Object.assign(fixes, d); }, setFix: (id, v) => { if (v) fixes[id] = v; else delete fixes[id]; }, mesh: (name, list) => { meshes[name] = {list}; }, add: d => { Object.assign(raw, d); }, setCatalog: c => { list = c; }, setOf: id => (catalog()[id] || [])[0]};
})();
if (typeof module !== 'undefined') { globalThis.LungeClips = LungeClips; module.exports = {LungeClips}; }
