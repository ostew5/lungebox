'use strict';
/* Lungebox anatomical bodies. A classic script, no libraries. Load it, then

   const b = await LungeBody.create(canvas, {body: 'male', palette: 'app'});   null if the device has no WebGL
     more options: shadow: false; both: false loads the second body only when setBody first asks for it; preserve: true keeps the picture for screenshots
   b.setBody('female')                    'male' or 'female'
   b.setPalette('natural')                'app', 'natural', or an object with any of the keys in LungeBody.PALETTES
   b.setLevels({Chest: 1, Triceps: 0.4})  0 to 1 per group, anything left out is 0. An array of 15 in GROUPS order works too
   b.setPulse(['Chest'], 0.6)             mixes those groups towards white by 0 to 1, separate from their level. Cheap to call every frame
   b.setPose(J, opts)                     J is what solvePose(spec, t) in core/moves.js returns. Give LungeBody.hands(spec) as opts so the hands
                                          hold the equipment. All opts are listed at solve() below
   b.setGear(gearShapes(spec, J))         draws that equipment in the same scene; null removes it. Call it after setPose with the same J. One draw call
   b.setSplit(v)                          0 whole, 1 split into a front view (left) and a back view (right) of the same pose. The halves move apart along the
                                          screen's x axis; at 1 their centres are 2 x LungeBody.SPLIT = 0.96 m apart, so a relaxed pair is about 1.85 m wide and 1.8 m
                                          tall. Both keep standing where setCamera's target puts the whole body. Gear is hidden while v > 0
   b.setCamera({az, el, dist, target, fov})   degrees and metres, az/el as in MOVES[..].view. az turns the body, also both halves while split. fov is vertical
   b.setSize(null)                        null (default): the body is scaled so its legs match the pose's, use this with gear. 1: its own true height
   b.resize(w, h, ratio)                  canvas pixels = w x h x ratio. resize() alone reads the canvas's CSS size and the screen's ratio, at most 2; resize(ratio) caps it lower
   b.draw()                               body, gear, floor shadow: 3 draw calls at most, 4 while split
   b.pick(x, y)                           the group under a point (0..1 across and down), or null
   b.palm(1), b.palm(-1)                  middle of the left / right grip, in the pose's metres
   b.destroy()
   LungeBody.poses.relaxed(t), .point(t, amount, toward), .thumbsUp(..), .flex(t, amount), .wave(t, amount)
                                          ready poses for setPose. t is seconds, amount 0..1 blends in from relaxed
   Geometry is unpacked once and pictures are decoded once however many canvases there are. Needs WebGL1 and createImageBitmap; nothing is fetched, so it runs under
   default-src 'self' with connect-src 'none'. */
(function (root) {
const DATA = /*DATA*/null;
const GROUPS = ['Chest', 'Shoulders', 'Triceps', 'Lats', 'Upper back', 'Traps', 'Biceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves', 'Lower back', 'Core'];
const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
/* dark/light: the muscle, in its creases and on its belly. tendon: pale parts. dim/lit: a trained group at a low and at full level. */
const PALETTES = {
  app: {bg: '#1c1c1e', dark: '#33363d', light: '#767b86', tendon: '#b4b8bf', dim: '#1f4a7c', lit: '#0a8cff', rim: '#7f9cc4', sky: '#dfe6f2', ground: '#4a4c55', rimPower: 0.42, gloss: 0.3, shadow: 0.45, cut: '#46546c', steel: '#9a9da6', pad: '#2c2e34', rubber: '#1d1e22'},
  natural: {bg: '#f3f1ee', dark: '#761a0b', light: '#dd5b35', tendon: '#f1e7d2', dim: '#5a62a8', lit: '#1476ff', rim: '#ffd9c4', sky: '#fff8f2', ground: '#a87868', rimPower: 0.22, gloss: 0.34, shadow: 0.3, cut: '#f0c9b4', steel: '#a9adb5', pad: '#4a4d55', rubber: '#33353b'},
};
// ---------- small maths: vectors, quaternions [x, y, z, w]
const add = (a, b, s = 1) => [a[0] + b[0] * s, a[1] + b[1] * s, a[2] + b[2] * s], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len = a => Math.hypot(a[0], a[1], a[2]), mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], mix = (a, b, t) => [0, 1, 2].map(i => a[i] + (b[i] - a[i]) * t);
const unit = a => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; }, off = (v, ax) => add(v, ax, -dot(v, ax)), clamp = (x, a, b) => Math.min(b, Math.max(a, x)), ease = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const t = mul(cross(q, v), 2); return add(add(v, t, q[3]), cross(q, t)); }, qaxis = (ax, r) => { const s = Math.sin(r / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(r / 2)]; }, qinv = q => [-q[0], -q[1], -q[2], q[3]];
function qslerp(a, b, t) { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = 1; if (d < 0) { d = -d; s = -1; } let u = 1 - t, v = t; if (d < 0.9995) { const o = Math.acos(d), k = Math.sin(o); u = Math.sin(u * o) / k; v = Math.sin(v * o) / k; } const r = a.map((x, i) => x * u + b[i] * v * s), l = Math.hypot(...r); return r.map(x => x / l); }
/** Shortest turn that takes direction a to direction b. */
function qarc(a, b) { const d = dot(a, b); if (d < -0.9999) return qaxis(unit(cross(Math.abs(a[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], a)), Math.PI); const c = cross(a, b), q = [c[0], c[1], c[2], 1 + d], l = Math.hypot(...q); return q.map(x => x / l); }
/** The turn that takes axis a (with side direction p) to axis b (with side direction q). */
function qframe(a, p, b, q) { const s = qarc(a, b), u = unit(off(qrot(s, unit(off(p, a))), b)), v = unit(off(q, b)); return qmul(qaxis(b, Math.atan2(dot(cross(u, v), b), dot(u, v))), s); }
function bend(a, b, l1, l2, pole, most) { const d = sub(b, a), ax = unit(d); let n = clamp(len(d), Math.abs(l1 - l2) * 1.02 + 0.01, (l1 + l2) * 0.9995);
  if (most) { const f = Math.PI - Math.acos(clamp((l1 * l1 + l2 * l2 - n * n) / (2 * l1 * l2), -1, 1)); n = Math.sqrt(l1 * l1 + l2 * l2 + 2 * l1 * l2 * Math.cos(soft(f, most * RAD))); }
  const x = (l1 * l1 - l2 * l2 + n * n) / (2 * n), y = Math.sqrt(Math.max(0, l1 * l1 - x * x)); let q = off(pole, ax); if (len(q) < 1e-4) q = off([0.01, 0.02, 1], ax); return {mid: add(add(a, ax, x), unit(q), y), end: add(a, ax, n)}; }

const RAD = Math.PI / 180;
/** Free until 10 degrees short of the limit, then harder and harder to push, and never past it. */
const soft = (v, max, w = 10 * RAD) => (v <= max - w ? v : max - w + w * Math.tanh((v - max + w) / w));
/** How far the shoulder blade and collarbone have gone at an arm elevation of E degrees, 0 to 1. Still for the first 30 degrees. */
const share = E => (E < 20 ? 0 : E < 40 ? (E - 20) * (E - 20) / 40 : E - 30) / 150;
const HANG_AT = share(44); // the mesh was modelled with its arms 44 degrees out
/** Where the collarbone and shoulder blade sit for one arm, as turns from the chest. After bone-pin studies (Ludewig 2009, PMC2657311; McClure 2001):
 *  rest to overhead, the blade turns up about 5 to 50 degrees and tips back -13 to 8, the collarbone lifts 6 to 17, draws back 19 to 39 and rolls 0 to 31.
 *  hum: direction of the upper arm in the chest's axes. rise: how far the movement shrugs, metres. set: [drawn back, lifted] degrees held on purpose. */
function girdle(x, hum, rise, set) {
  const E = Math.acos(clamp(-hum[1], -1, 1)) / RAD, d = share(E) - HANG_AT, f = hum[2], pro = f > 0 ? 16 * f * Math.sin(E * RAD) : 20 * f; // reaching forward slides it round, elbows behind draw it back
  const back = 20 * d - pro + set[0], lift = 11 * d + 8 * ease(1.9, 3, E * RAD) /* the shrug that finishes a press or starts a hang */ + Math.asin(clamp(rise / 0.15, -0.5, 0.6)) / RAD + set[1], q = (ax, deg) => qaxis(ax, deg * RAD);
  return {clav: qmul(q([0, 1, 0], back * x), qmul(q([0, 0, 1], lift * x), q([1, 0, 0], -31 * d))),
    scap: qmul(q([0, 1, 0], (0.6 * (set[0] - pro) + 6 * d) * x), qmul(q(unit([-0.5 * x, 0, 0.87]), 48 * d * x), q(unit([0.87, 0, 0.5 * x]), -21 * d)))};
}
// ---------- data
const bytes = s => { const b = atob(s), a = new Uint8Array(b.length); for (let i = 0; i < a.length; i++) a[i] = b.charCodeAt(i); return a; };
let shared = null;
/** Unpacks the half body once and mirrors it. */
function unpack() {
  if (shared) return shared;
  const n = DATA.verts, B = DATA.bones, I16 = s => new Int16Array(bytes(s).buffer), swap = B.map(b => { const e = b.slice(-1), o = e === 'L' ? 'R' : e === 'R' ? 'L' : ''; const j = o ? B.indexOf(b.slice(0, -1) + o) : -1; return j < 0 ? B.indexOf(b) : j; });
  const f = new Uint16Array(bytes(DATA.index).buffer), index = new Uint16Array(f.length * 2); index.set(f); for (let i = 0; i < f.length; i += 3) { index[f.length + i] = f[i] + n; index[f.length + i + 1] = f[i + 2] + n; index[f.length + i + 2] = f[i + 1] + n; }
  const uv0 = new Uint16Array(bytes(DATA.uv).buffer), uv = new Uint16Array(n * 4); uv.set(uv0); uv.set(uv0, n * 2);
  const bi = bytes(DATA.bone), bone = new Uint8Array(n * 8), bw = bytes(DATA.weight), weight = new Uint8Array(n * 8); bone.set(bi); weight.set(bw); weight.set(bw, n * 4); const lb = bytes(DATA.lbs), lbs = new Uint8Array(n * 2); lbs.set(lb); lbs.set(lb, n); for (let i = 0; i < n * 4; i++) bone[n * 4 + i] = swap[bi[i]];
  const out = {n: n * 2, tris: index.length / 3, index, uv, bone, weight, lbs, swap, bodies: {}};
  for (const k of ['male', 'female']) {
    const d = DATA[k], q = I16(d.pos), m = new Int8Array(bytes(d.normal).buffer), P = new Float32Array(n * 6), N = new Float32Array(n * 6), T = new Float32Array(n * 8);
    for (let i = 0; i < n; i++) { const l = Math.hypot(m[i * 3], m[i * 3 + 1], m[i * 3 + 2]); for (let c = 0; c < 3; c++) { P[i * 3 + c] = q[i * 3 + c] / 32767 * d.scale; N[i * 3 + c] = m[i * 3 + c] / l; } }
    const t = new Float64Array(n * 3);
    for (let i = 0; i < f.length; i += 3) { const a = f[i], b = f[i + 1], c = f[i + 2], v1 = uv0[b * 2 + 1] - uv0[a * 2 + 1], v2 = uv0[c * 2 + 1] - uv0[a * 2 + 1]; for (let x = 0; x < 3; x++) { const g = (P[b * 3 + x] - P[a * 3 + x]) * v2 - (P[c * 3 + x] - P[a * 3 + x]) * v1; t[a * 3 + x] += g; t[b * 3 + x] += g; t[c * 3 + x] += g; } }
    for (let i = 0; i < n; i++) { const N1 = [N[i * 3], N[i * 3 + 1], N[i * 3 + 2]], u = unit(off([t[i * 3], t[i * 3 + 1], t[i * 3 + 2]], N1)); for (let x = 0; x < 3; x++) { const s = x ? 1 : -1; T[i * 4 + x] = u[x]; T[(n + i) * 4 + x] = u[x] * s; P[(n + i) * 3 + x] = P[i * 3 + x] * s; N[(n + i) * 3 + x] = N[i * 3 + x] * s; } T[i * 4 + 3] = 1; T[(n + i) * 4 + 3] = -1; }
    out.bodies[k] = {P, N, T, J: d.joints, height: d.height};
  }
  return (shared = out);
}
// ---------- pose
/** What the pose code needs to know about one body: joints at rest, limb lengths, rest directions of limbs and hands. */
function rig(name) {
  const B = DATA.bones, J = DATA[name].joints, at = k => J[B.indexOf(k)], r = {B, J, at, parent: DATA.parent, side: {}, id: k => B.indexOf(k)};
  const depth = i => (i < 0 ? 0 : 1 + depth(DATA.parent[i])); r.order = B.map((b, i) => i).sort((a, b) => depth(a) - depth(b));
  for (const [x, s] of [[1, 'L'], [-1, 'R']]) {
    const f = v => [v[0] * x, v[1], v[2]], H = DATA[name].hand, sh = at('uarm' + s), el = at('fore' + s), wr = at('hand' + s), hip = at('thigh' + s), kn = at('shin' + s), an = at('foot' + s), a1 = unit(sub(el, sh)), a2 = unit(sub(wr, el)), l1 = unit(sub(kn, hip)), l2 = unit(sub(an, kn));
    const across = unit(sub(at('grip1' + s), at('index1' + s))), reach = unit(sub(mix(at('grip1' + s), at('index1' + s), 0.5), wr)), palm = unit(off(f(H.palm), reach));
    r.side[s] = {x, s, ac: at('scap' + s), sh, el, wr, hip, kn, an, a1, a2, l1, l2, A1: len(sub(el, sh)), A2: len(sub(wr, el)), L1: len(sub(kn, hip)), L2: len(sub(an, kn)), an1: unit(cross(a1, a2)), ln: unit(cross(unit(sub(an, hip)), [0, 0, -1])), index: unit(sub(at('index3' + s), at('index1' + s))), across, reach, palm, foot: unit(f([0.028, -0.036, 0.146]))};
  }
  return r;
}
const GRIP = 0.082, DEEP = 0.03, SPLIT = 0.48; // from the wrist to the middle of a closed hand, how far off the palm a bar sits, how far each half moves
/** Turns a solved pose into one rotation (quaternion) and one position per bone. J is solvePose's result: positions in metres, body facing +z.
 *  The torso, hands and feet go where J says. Limbs that are longer or shorter than J's are eased by a few percent along their length, so hands still meet the bar
 *  and feet stay planted. The body is scaled so its legs match J's legs; the scale comes back as k.
 *  opts: hands 'over' | 'under' | 'in' (palms as on a bar from above, from below, or facing each other) | 'rest'; grip 0..1 how closed the fists are;
 *        left / right: {hands, grip, index, thumb, palm: [x, y, z], reach: [x, y, z]} for one hand (index 0 = straight, thumb 1 = up); look: [x, y, z] where the face points, lookAmount 0..1; tilt: head to one side, radians;
 *        axis: direction of the bar in the hand, or a function (forearm direction, side) that returns it; flat: true lays an open hand down at J.hand;
 *        point: 1 aims the straight index finger, not the whole hand, along the arm;
 *        free: true keeps the arm's angles instead of the hand's place. */
function solve(R, J, opts = {}) {
  const n = R.B.length, Q = new Array(n), H = new Array(n), S = J.side, k = (len(sub(S[0].knee, S[0].hip)) + len(sub(S[0].foot, S[0].knee))) / (R.side.L.L1 + R.side.L.L2), sc = v => mul(v, 1 / k), basis = (up, fw) => qframe([0, 1, 0], [0, 0, 1], unit(up), fw);
  const put = (b, q, h) => { const i = R.id(b); Q[i] = q; H[i] = h || add(H[R.parent[i]], qrot(Q[R.parent[i]], sub(R.J[i], R.J[R.parent[i]]))); };
  const qh = basis(J.lowUp, J.low), qc = basis(J.up, J.front), mid = mul(add(R.side.L.hip, R.side.R.hip), 0.5), hipMid = sc(mul(add(S[0].hip, S[1].hip), 0.5));
  put('hips', qh, add(hipMid, qrot(qh, sub(R.at('hips'), mid)))); put('spine1', qslerp(qh, qc, 0.5)); put('chest', qc);
  let hq = qc; if (opts.look) { const want = qframe([0, 0, 1], [0, 1, 0], unit(opts.look), opts.lookUp || (Math.abs(unit(opts.look)[1]) > 0.95 ? J.up : [0, 1, 0])), rel = qmul(qinv(qc), want), a = 2 * Math.acos(clamp(Math.abs(rel[3]), 0, 1)); hq = qslerp(qc, want, Math.min(1, 1.25 / Math.max(a, 1e-3)) * (opts.lookAmount === undefined ? 1 : opts.lookAmount)); } else { const f = J.front, lv = Math.hypot(f[0], f[2]); if (lv > 0.2) hq = qslerp(qc, basis([0, 1, 0], [f[0], 0, f[2]]), (opts.brace ? 0.1 : 0.6) * lv); }
  if (opts.tilt) hq = qmul(hq, qaxis([0, 0, 1], opts.tilt));
  put('neck', qslerp(qc, hq, 0.45)); put('head', hq);
  for (const j of S) {
    const s = j.x > 0 ? 'L' : 'R', D = R.side[s], o = {...opts, ...(j.x > 0 ? opts.left : opts.right)}, x = j.x;
    // shoulder girdle: the collarbone and shoulder blade follow the upper arm
    const rom = opts.rom || {}, rise = dot(sub(j.sh, J.neck), J.up) + 0.045, G = girdle(x, qrot(qinv(qc), unit(sub(j.elbow, j.sh))), rise, J.blade || [0, 0]), gr = o.flat ? 0 : GRIP;
    const J1 = len(sub(j.elbow, j.sh)) / k, J2 = len(sub(j.hand, j.elbow)) / k;
    put('clav' + s, qmul(qc, G.clav)); const qs = qmul(qc, G.scap), ac = add(H[R.id('clav' + s)], qrot(Q[R.id('clav' + s)], sub(D.ac, R.at('clav' + s))));
    let sh = add(ac, qrot(qs, sub(D.sh, D.ac)));
    // a hand on the gear that is just out of reach: the shoulder stretches after it
    const short = J.free || o.free ? 0 : Math.min(0.07, Math.max(0, len(sub(sc(j.hand), sh)) + 0.004 - (D.A1 + D.A2) * 1.099 - gr)), pull = mul(unit(sub(sc(j.hand), sh)), short);
    sh = add(sh, pull); put('scap' + s, qs, add(ac, pull));
    const mode = o.hands || 'rest', palmAt = d => { // which way the palm faces when the hand points along d
      if (o.palm) return o.palm; if (mode === 'rest') return null; const want = mode === 'in' ? mix([-x, 0, 0], mix([0, -1, 0], [0, 0, 1], ease(0.1, 0.5, d[1])) /* raised and out, as in a fly: facing the front */, ease(0.6, 0.9, Math.abs(d[0]))) : mul(cross([1, 0, 0], d), mode === 'under' ? -1 : 1) /* arm out to the side: palm down */, a = o.axis ? (typeof o.axis === 'function' ? o.axis(u2 || d, x) : o.axis) : null;
      // across the bar, on the side asked for. Where the bar is nearly along that side, leaning to it smoothly beats flipping over
      let c = want; if (a) { const q = cross(a, d), n = unit(q), t = dot(n, unit(want)) * ease(0.2, 0.6, len(q)); c = add(mul(n, t), unit(want), 1 - Math.abs(t)); }
      c = off(c, d); const l = len(c); // nearly along the forearm: lean to whatever is left, so there is always a palm to seat the bar in
      if (l < 0.4) c = add(c, off([0, -0.6, 0.8], d), 0.4 - l); return unit(c); };
    // the forearm only turns so far: past that the hand stays turned short of square to the bar
    const turned = (pl, d) => {
      if (!pl || !rom.pronation || !u1 || o.flat) return pl;
      const flex = Math.acos(clamp(dot(u1, d), -1, 1)), w = ease(20 * RAD, 45 * RAD, flex); if (!w) return pl;
      const n0 = mul(unit(cross(u1, d)), x), p = unit(off(pl, d)), mid = (rom.pronation - rom.supination) / 2 * RAD; let a = Math.atan2(dot(cross(n0, p), d), dot(n0, p)) * x;
      a -= 2 * Math.PI * Math.round((a - mid) / (2 * Math.PI));
      const keep = w * (1 - ease(155 * RAD, 180 * RAD, Math.abs(a - mid))); // turned right round, which way to stop is a toss-up: don't jump
      const to = a > 0 ? soft(a, rom.pronation * RAD) : -soft(-a, rom.supination * RAD); return to === a ? pl : qrot(qaxis(d, (to - a) * keep * x), pl);
    };
    let el, wr, u1 = null, u2, used = null, pole = off(sub(j.elbow, j.sh), unit(sub(j.hand, j.sh))); if (len(pole) < 0.03) pole = j.el || pole;
    if (J.free || o.free) { u1 = unit(sub(j.elbow, j.sh)); u2 = unit(sub(j.hand, j.elbow)); el = add(sh, u1, D.A1); wr = add(el, u2, D.A2); }
    else {
      // an arm the movement holds straight locks out on both bodies: its length is taken from the gap the shoulder really leaves
      const straight = 1 - ease(0.15, 0.45, Math.acos(clamp(dot(unit(sub(j.elbow, j.sh)), unit(sub(j.hand, j.elbow))), -1, 1))), far = len(sub(sc(j.hand), sh));
      const ks = clamp((Math.max(J1 + J2, far + 0.004) * (1 - straight) + (far - 0.002) * straight - gr) / (D.A1 + D.A2), 0.86, 1.1), l2 = D.A2 * ks, most = rom.elbowFlex; let to = sc(j.hand); u2 = unit(sub(j.hand, j.elbow));
      // which way the palm faces is settled from the arm reaching straight for the hand; then the arm is eased over to seat the bar just off that palm
      const arm = (t, r) => { const a = o.reach ? bend(sh, add(t, r, -gr), D.A1 * ks, l2, pole, most) : bend(sh, t, D.A1 * ks, l2 + gr, pole, most); el = a.mid; u1 = unit(sub(el, sh)); u2 = unit(sub(a.end, el)); wr = add(el, u2, l2); };
      arm(to, o.reach ? unit(o.reach) : u2);
      used = o.flat || mode === 'rest' ? null : turned(palmAt(o.reach ? unit(o.reach) : u2), o.reach ? unit(o.reach) : u2);
      if (used) for (let i = 0; i < 4; i++) { const r = o.reach ? unit(o.reach) : u2; arm(add(to, unit(off(used, r)), -DEEP), r); }
    }
    let c = cross(u1, u2); if (len(c) < 0.05) c = cross(u1, mul(unit(off(pole, u1)), -1)); c = unit(c);
    const qa = qframe(D.a1, D.an1, u1, c), qf = qframe(D.a2, D.an1, u2, c), swing = qmul(qarc(unit(qrot(qs, D.a1)), u1), qs), lenA = len(sub(el, sh));
    put('uarm' + s, qslerp(swing, qa, 0.5), sh); put('uarmT' + s, qa, add(sh, u1, lenA * len(sub(R.at('uarmT' + s), D.sh)) / D.A1)); put('fore' + s, qf, el);
    // hand
    const reach = o.reach ? unit(o.reach) : u2, pl = used ? unit(off(used, reach)) : turned(palmAt(reach), reach); // the palm the arm was solved for, so the grip stays put
    const hd0 = o.point ? unit(mix(D.reach, D.index, o.point)) : D.reach, qw = pl ? qframe(hd0, D.palm, reach, pl) : qmul(qarc(qrot(qf, D.reach), reach), qf), wlen = len(sub(wr, el));
    const tw = qmul(qinv(qf), qmul(qarc(reach, u2), qw)); put('foreT' + s, qmul(qf, qslerp([0, 0, 0, 1], tw, 0.6)), add(el, u2, wlen * len(sub(R.at('foreT' + s), D.el)) / D.A2)); put('hand' + s, qw, wr);
    // fingers curl about the line across the knuckles
    const g = o.grip === undefined ? 0.25 : o.grip, ix = o.index === undefined ? g : o.index, th = o.thumb || 0, ax = D.across, cs = dot(cross(ax, D.reach), D.palm) > 0 ? 1 : -1, C = [1.38, 1.62, 0.85], curl = (b, amt) => { for (let i = 0; i < 3; i++) { const p = R.parent[R.id(b + (i + 1) + s)]; put(b + (i + 1) + s, qmul(Q[p], qaxis(ax, C[i] * amt * cs))); } };
    curl('grip', g); curl('index', ix);
    const t0 = unit(sub(R.at('thumb2' + s), R.at('thumb1' + s))), tf = unit(cross(t0, D.palm)), fold = Math.max(0, g - 0.25) * (1 - th), hd = qw;
    let q1 = qmul(qaxis(D.reach, 1.42 * fold * x), qaxis(tf, -0.52 * fold)); if (th) { const up = unit(mix(mul(D.across, -1), D.reach, 0.18)); q1 = qslerp(q1, qarc(t0, up), th * 0.9); }
    put('thumb1' + s, qmul(hd, q1)); const bendT = qaxis(tf, 0.55 * fold); put('thumb2' + s, qmul(Q[R.id('thumb1' + s)], th ? qslerp(bendT, [0, 0, 0, 1], th) : bendT)); put('thumb3' + s, qmul(Q[R.id('thumb2' + s)], th ? qaxis(tf, -0.12 * th) : qaxis(tf, 0.7 * fold)));
    // leg
    const hip = add(H[0], qrot(qh, sub(D.hip, R.at('hips')))), kj = off(sub(j.knee, j.hip), unit(sub(j.foot, j.hip))), kp = len(kj) > 0.02 ? add(unit(kj), unit(j.k), 0.05) : j.k, L = bend(hip, sc(j.foot), D.L1, D.L2, kp, rom.kneeFlex), v1 = unit(sub(L.mid, hip)), v2 = unit(sub(L.end, L.mid)), ln = unit(cross(unit(sub(L.end, hip)), mul(unit(off(kp, unit(sub(L.end, hip)))), -1)));
    const qt = qframe(D.l1, D.ln, v1, ln), qn = qframe(D.l2, D.ln, v2, ln), sw = qmul(qarc(unit(qrot(qh, D.l1)), v1), qh), lt = len(sub(R.at('thighT' + s), D.hip)) / D.L1;
    put('thigh' + s, qslerp(sw, qt, 0.5), hip); put('thighT' + s, qt, add(hip, v1, D.L1 * lt)); put('shin' + s, qn, L.mid);
    const td = unit(sub(j.toe, j.foot)), planted = (1 - ease(0.05, 0.22, j.toe[1])) * (1 - ease(0.96, 1, Math.abs(td[1]))), hint = unit(add(mul(v2, -(1 - planted)), [0, 1, 0], planted + 0.01)), qft = qframe(D.foot, [0, 1, 0], td, hint);
    put('foot' + s, qft, L.end); const flat = planted * clamp(Math.asin(clamp(-td[1], -1, 1)) - Math.asin(-D.foot[1]), 0, 1.35); put('toes' + s, qmul(qaxis(unit(cross([0, 1, 0], [td[0], 0, td[2]])), -flat), qft));
  }
  return {Q, H, k};
}
/** How the hands hold what gearShapes draws for this exercise. Give the result to setPose as opts. */
function hands(spec) { return {...grips(spec), brace: true}; }
function grips(spec) {
  const m = spec.movement, L = spec.load || 'none', X = [1, 0, 0], Y = [0, 1, 0.01], Z = [0, 0, 1], curl = /^(curl|preacher_curl)$/.test(m), under = curl || spec.grip === 'narrow' && /^(pull_up|pulldown)$/.test(m), way = under ? 'under' : 'over', bar = {hands: way, axis: X, grip: 1}, inn = {hands: 'in', grip: 1}, open = {hands: 'rest', grip: 0.3}, floor = {flat: true, palm: [0, -1, 0], reach: [0, 0, 1], grip: 0.05};
  if (m === 'push_up') return floor; if (m === 'bench_dip') return {...floor, reach: [0, -0.25, 1], grip: 0.3};
  if (L === 'dumbbells') { const o = {grip: 1, hands: 'over', axis: X}; if (spec.palms_in || /carry|shrug|lunge|squat|step|calf|lateral/.test(m)) { o.hands = 'in'; o.axis = Z; } else o.hands = way; return m === 'one_arm_row' ? {left: {...o, hands: 'in', axis: spec.palms_in ? Z : X}, right: floor} : o; }
  if (m === 'one_arm_row') return {left: inn, right: floor};
  if ((L === 'barbell' || L === 'smith') && /^(calf_raise|lunge|rear_foot_split_squat)$/.test(m)) return open;
  if (L === 'barbell' || L === 'smith' || L === 'cable_bar' || L === 'kettlebell') return bar;
  if (m === 'swing') return {hands: 'over', axis: X, grip: 1}; // two hands on one handle, knuckles forward
  if (L === 'cable_rope') return {hands: 'in', grip: 1}; if (L === 'dumbbell') return {hands: 'in', grip: 0.8};
  if (L === 'handles' && m !== 'front_squat') return {hands: 'in', grip: 1, axis: f => unit(mix(Y, X, ease(0.65, 0.95, Math.abs(f[1])))), ...(/pulldown|press|shrug|dip/.test(m) ? {hands: 'over'} : {})};
  if (/^(pull_up|dead_hang|hanging_|inverted_row|ab_wheel|glute_kickback)/.test(m)) return bar; if (m === 'dip') return {...inn, axis: Z};
  if (/^(leg_|lying_leg|seated_leg|hip_a|hack|squat|good_morning|machine_crunch|plank|front_squat)/.test(m)) return {hands: /^(squat|good_morning)$/.test(m) ? 'over' : 'in', grip: 0.75};
  return open;
}
/** Rotation and position per bone, packed as dual quaternions for the shader. */
function pack(R, p, out) {
  for (const i of R.order) { let q = p.Q[i]; const a = R.parent[i]; if (a >= 0) { const r = [out[a * 8], out[a * 8 + 1], out[a * 8 + 2], out[a * 8 + 3]]; if (q[0] * r[0] + q[1] * r[1] + q[2] * r[2] + q[3] * r[3] < 0) q = q.map(v => -v); } const t = sub(p.H[i], qrot(q, R.J[i])), d = qmul([t[0] / 2, t[1] / 2, t[2] / 2, 0], q); out.set(q, i * 8); out.set(d, i * 8 + 4); }
  return out;
}
// ---------- ready poses, in the same form solvePose returns
const LIMB = {thigh: 0.44, shin: 0.43, hip: 0.09, sh: 0.198};
/** arm: {up: direction of the upper arm, fore: direction of the forearm} for a body facing +z, x outwards. hip: pelvis tilt, shift: weight to one side. */
function standing(o) {
  const a = o.lean || 0, up = unit([o.tilt || 0, Math.cos(a), Math.sin(a)]), front = unit(off([o.turn || 0, 0, 1], up)), lowUp = unit([o.hip || 0, 1, 0]), p = [o.shift || 0, 0.962 - (o.drop || 0), 0], mid = add(p, lowUp, 0.22), neck = add(mid, up, 0.28), J = {p, mid, neck, up, front, low: unit(off([(o.turn || 0) * 0.4, 0, 1], lowUp)), lowUp, side: [], free: true}, X = cross(up, front), Xl = cross(lowUp, J.low);
  for (const x of [1, -1]) {
    const f = x > 0 ? [0.120, 0.08, -0.01] : [-0.150, 0.08, 0.035], hip = add(add(p, Xl, LIMB.hip * x), lowUp, -0.02), arm = x > 0 ? o.left : o.right, sh = add(add(neck, X, LIMB.sh * x), up, -0.045 + (arm.rise || 0)), w = v => unit(add(add(mul(X, v[0] * x), up, v[1]), front, v[2])), elbow = add(sh, w(arm.up), 0.29), hand = add(elbow, arm.aim ? unit(mix(w(arm.fore), arm.aim, arm.aimed)) : w(arm.fore), 0.3), leg = bend(hip, f, LIMB.thigh, LIMB.shin, [0.16 * x, 0, 1]);
    J.side.push({x, sh, elbow, hand, el: [0.2 * x, 0, -1], hip, knee: leg.mid, foot: leg.end, toe: add(leg.end, [0.045 * x, -0.036, 0.135]), k: [0.16 * x, 0, 1]});
  }
  return J;
}
const HANG = {up: [0.31, -1, -0.03], fore: [0.2, -1, 0.3], rise: 0}, mixArm = (a, b, t) => ({up: mix(unit(a.up), unit(b.up), t), fore: mix(unit(a.fore), unit(b.fore), t), rise: (a.rise || 0) * (1 - t) + (b.rise || 0) * t});
const REST = x => ({hands: 'rest', palm: [-0.93 * x, 0.05, -0.32], grip: 0.27, index: 0.2, thumb: 0}), mixHand = (x, b, t) => { const a = REST(x), u = clamp(t, 0, 1), n = k => a[k] + ((b[k] === undefined ? a[k] : b[k]) - a[k]) * u; return {hands: 'rest', palm: mix(a.palm, b.palm || a.palm, u), grip: n('grip'), index: a.index + ((b.index === undefined ? b.grip === undefined ? a.index : b.grip : b.index) - a.index) * u, thumb: n('thumb'), point: (b.point || 0) * u}; };
/** The arm swings a little past its mark and settles. */
const land = v => { const t = clamp(v, 0, 1), u = t - 1; return 1 + 2.4 * u * u * u + 1.4 * u * u; }, breath = t => 0.0022 * Math.sin(t * 1.5);
/** Proud, easy stand: chest up, weight on the left leg, so that hip rides higher and the shoulders tip the other way. */
const BASE = {shift: 0.011, hip: -0.03, lean: -0.032, tilt: 0.015, turn: 0, drop: 0.003};
const emote = (t, amount, body, arms, holds, cam, tilt) => { const a = ease(0, 1, amount), s = land(amount), r = breath(t), b = {}; for (const k in BASE) { const to = body[k] === undefined ? BASE[k] : body[k]; b[k] = BASE[k] + (to - BASE[k]) * (k === 'drop' ? a : s); } const J = standing({...b, lean: b.lean + r, left: {...mixArm(HANG, arms[0] || HANG, s), rise: r + ((arms[0] || HANG).rise || 0) * a}, right: {...mixArm(HANG, arms[1] || HANG, s), rise: r + ((arms[1] || HANG).rise || 0) * a, aim: (arms[1] || HANG).aim, aimed: a}}); return {J, opts: {left: mixHand(1, holds[0] || {}, a), right: mixHand(-1, holds[1] || {}, a), look: cam, lookAmount: 0.8 + 0.2 * a, tilt: tilt * s}}; };
const poses = {
  relaxed: (t = 0) => emote(t, 0, {}, [], [], [0, 0, 1], 0),
  /** Points at the viewer: toward is the direction from the body to the camera. */
  point: (t = 0, amount = 1, toward = [0, 0, 1]) => { const jab = Math.max(0, Math.sin(t * 4.2)) ** 3 * 0.05, d = unit(toward); return emote(t, amount, {shift: -0.02, hip: 0.05, turn: 0.30, lean: 0.13, tilt: -0.05, drop: 0.012}, [{up: [0.62, -1, -0.28], fore: [-0.55, -0.75, 0.5]}, {up: [0.42, -0.10 + jab, 1], fore: [0, 0, 1], aim: unit([d[0] + 0.06, d[1] + 0.07 + jab, d[2]]), rise: 0.012}], [{palm: [-0.5, 0.2, -0.8], grip: 0.6}, {palm: [0.85, -0.5, 0], grip: 1.05, index: 0, thumb: 0, point: 1}], d, -0.16); },
  thumbsUp: (t = 0, amount = 1, toward = [0, 0, 1]) => { const bob = Math.sin(t * 4.5) * 0.035; return emote(t, amount, {shift: 0.024, hip: -0.06, turn: 0.1, lean: -0.03, tilt: 0.03, drop: 0.005}, [{up: [0.33, -1, -0.1], fore: [0.12, -1, 0.35]}, {up: [0.4, -0.92, 0.42], fore: [-0.02, 0.5 + bob, 1]}], [{}, {palm: [1, 0, 0.12], grip: 0.97, thumb: 1}], unit(toward), 0.15); },
  /** Front double biceps with a chest lift, the arms squeezing slowly. */
  flex: (t = 0, amount = 1, toward = [0, 0, 1]) => { const q = 0.5 + 0.5 * Math.sin(t * 3.4), arm = {up: [1, 0.13 + 0.05 * q, 0.10], fore: [-0.30 - 0.16 * q, 1, 0.06], rise: 0.006 + 0.006 * q}, h = x => ({palm: [-1 * x, -0.15, 0.1], grip: 1}); return emote(t, amount, {lean: -0.075 - 0.015 * q, shift: 0.012, hip: -0.03, tilt: 0}, [arm, arm], [h(1), h(-1)], unit(add(toward, [0, 0.06, 0])), 0.05); },
  /** A relaxed wave of the right hand. */
  wave: (t = 0, amount = 1, toward = [0, 0, 1]) => { const w = Math.sin(t * 6.2); return emote(t, amount, {shift: 0.02, hip: -0.05, tilt: 0.03, turn: 0.04}, [HANG, {up: [0.78, -0.42 + 0.03 * w, 0.42], fore: [0.16 + 0.30 * w, 1, 0.24]}], [{}, {palm: [0.1, 0, 1], grip: 0.06, index: 0.03}], unit(toward), 0.12 + 0.02 * w); },
};
// ---------- shaders
const BONES = DATA ? DATA.bones.length : 47;
const VERT = `attribute vec2 aC;uniform vec4 spin;uniform vec3 slide;varying float vC;
attribute vec3 aP,aN;attribute vec4 aT;attribute vec2 aU;attribute vec4 aB,aW;
uniform vec4 dq[${BONES * 2}];uniform mat4 VP;uniform float K;
varying vec3 vN,vT,vB,vP;varying vec2 vU;
#ifdef LOOK
varying vec3 vR;uniform highp float shell;
#endif
vec3 rot(vec4 q,vec3 v){return v+2.*cross(q.xyz,cross(q.xyz,v)+q.w*v);}
vec3 at(int i){vec4 q=dq[i],e=dq[i+1];return rot(q,aP)+2.*(q.w*e.xyz-e.w*q.xyz+cross(q.xyz,e.xyz));}
void main(){
  // dual quaternion skinning: joints keep their volume when they bend and twist
  int a=int(aB.x)*2,b=int(aB.y)*2,c=int(aB.z)*2,d=int(aB.w)*2;vec4 q0=dq[a],q1=dq[b],q2=dq[c],q3=dq[d];
  float w1=aW.y*(dot(q0,q1)<0.?-1.:1.),w2=aW.z*(dot(q0,q2)<0.?-1.:1.),w3=aW.w*(dot(q0,q3)<0.?-1.:1.);
  vec4 r=q0*aW.x+q1*w1+q2*w2+q3*w3,e=dq[a+1]*aW.x+dq[b+1]*w1+dq[c+1]*w2+dq[d+1]*w3;float l=1./length(r);r*=l;e*=l;
  vec3 p=rot(r,aP)+2.*(r.w*e.xyz-e.w*r.xyz+cross(r.xyz,e.xyz));
  vN=rot(r,aN);vT=rot(r,aT.xyz);
  // over the shoulder the skin follows its muscles, which pull in straight lines: blend the bones' own places there, not their turns
  if(aC.y>0.){vec3 lp=aW.x*at(a)+aW.y*at(b)+aW.z*at(c)+aW.w*at(d);
    p=mix(p,lp,aC.y);vN=normalize(mix(vN,aW.x*rot(q0,aN)+aW.y*rot(q1,aN)+aW.z*rot(q2,aN)+aW.w*rot(q3,aN),aC.y));vT=normalize(mix(vT,aW.x*rot(q0,aT.xyz)+aW.y*rot(q1,aT.xyz)+aW.z*rot(q2,aT.xyz)+aW.w*rot(q3,aT.xyz),aC.y));}
  vB=cross(vN,vT)*aT.w;vP=p*K;vU=aU;vC=aC.x;
#ifdef SPLIT
  vec3 o=vec3(spin.z,0.,spin.w);vP-=o;
#define SP(v) v=vec3(spin.x*v.x+spin.y*v.z,v.y,spin.x*v.z-spin.y*v.x)
  SP(vP);SP(vN);SP(vT);SP(vB);vP+=o+slide;
#endif
#ifdef LOOK
  vR=aP;vP+=normalize(vN)*shell;
#endif
  gl_Position=VP*vec4(vP,1.);}`;
const FRAG = `#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec3 vN,vT,vB,vP;varying vec2 vU;uniform sampler2D map,lev;uniform vec3 eye,L,cD,cL,cT,cA,cB,cR,cS,cG;uniform vec2 kn;uniform float pulse,side,lap;uniform vec3 cut;varying float vC;
#ifdef LOOK
varying vec3 vR;uniform highp float shell;uniform float time,cell;
/*TOOLS*/
#endif
void main(){
#ifdef SPLIT
  // looking through the cut at the inside of the far surface: painting it one flat colour closes the half exactly
  if(vC*side<-lap)discard;
#endif
#ifdef LOOK
  if(shell>0.){float edge=abs(dot(normalize(vN),normalize(eye-vP)));gl_FragColor=vec4(HALO,1.);return;}
#endif
#ifdef SPLIT
  if(!gl_FrontFacing){gl_FragColor=vec4(cut,1.);return;}
#endif
  vec4 m=texture2D(map,vU);vec2 lp=texture2D(lev,vU).rg;vec2 t=m.xy*2.-1.;vec3 n0=normalize(vN);
  vec3 n=normalize(normalize(vT)*t.x+normalize(vB)*t.y+n0*sqrt(max(.04,1.-dot(t,t)))),v=normalize(eye-vP);
  float shade=m.z,tone=m.w,meat=1.-smoothstep(.35,.8,tone),nv=max(dot(n,v),0.);
  // colour: crease to belly, then towards tendon; trained groups replace the muscle colour only
  float body=smoothstep(.2,.9,shade);vec3 c=mix(cD,cL,body);
  float on=smoothstep(.0,.12,lp.r)*meat;vec3 lit=mix(cA,cB,smoothstep(.1,1.,lp.r));lit=mix(lit*.34,lit*1.12,body);c=mix(c,lit,on);
  c=mix(c,cT*min(.55+.5*shade,.04+2.3*shade),smoothstep(.05,1.,tone));c=mix(c,vec3(1.),pulse*lp.g*meat*(.35+.65*body)*.75);
  // light: soft wrap key, sky and ground fill, occlusion, broad sheen, rim
  float d=dot(n,L),w=max((d+.28)/1.28,0.);w*=w*.35+.65;float occ=.35+.65*shade;
  vec3 fill=mix(cG,cS,n.y*.5+.5);vec3 h=normalize(L+v);float nh=max(dot(n,h),0.);
  float sp=(pow(nh,16.)*.45+pow(nh,56.)*.55*(.5+tone))*kn.y*max(d+.1,0.)*shade;float rim=pow(1.-nv,3.2)*kn.x*(.45+.55*smoothstep(-.4,.7,n.y))*smoothstep(.2,.9,shade);
  vec3 o=c*(cS*w*1.18+fill*.40*occ)+c*c*max(0.,.32-abs(d))*.35+sp*cS+rim*cR;
  vec3 q=sqrt(max(o,0.));
#ifdef LOOK
  // a look paints over the usual colour. white: a muscle that's pulsing or picked out
  float lv=smoothstep(.1,1.,lp.r),f=pow(1.-nv,2.6);vec3 rf=reflect(-v,n);
  /*PAINT*/
  q=mix(q,vec3(1.),pulse*lp.g*meat*(.35+.65*body)*.6);
#endif
  gl_FragColor=vec4(q,1.);}`;
const QUAD = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const JOIN = 'precision mediump float;varying vec2 u;uniform sampler2D a,b,c,d;void main(){gl_FragColor=vec4(texture2D(a,u).r,texture2D(b,u).r,texture2D(c,u).r,texture2D(d,u).r);}';
// group ids to levels, softened over a 3x3 neighbourhood
const LEVEL = `precision highp float;varying vec2 u;uniform sampler2D ids,val;vec2 g(float x,float y){float i=floor(texture2D(ids,u+vec2(x,y)/1024.).r*255./16.+.5);return texture2D(val,vec2((i+.5)/16.,.5)).ra;}
void main(){vec2 s=g(0.,0.)*.25+(g(1.,0.)+g(-1.,0.)+g(0.,1.)+g(0.,-1.))*.125+(g(1.,1.)+g(-1.,1.)+g(1.,-1.)+g(-1.,-1.))*.0625;gl_FragColor=vec4(s,0.,1.);}`;
const PICK = 'precision highp float;varying vec2 vU;varying float vC;uniform float side,lap;uniform sampler2D ids,map;void main(){\n#ifdef SPLIT\nif(vC*side<-lap)discard;\n#endif\ngl_FragColor=vec4(texture2D(ids,vU).r,texture2D(map,vU).a,1.,1.);}';
const SH_V = 'attribute vec2 p;uniform mat4 VP;uniform vec4 box;varying vec2 g;void main(){g=box.xy+p*box.zw;gl_Position=VP*vec4(g.x,0.,g.y,1.);}';
const SH_F = 'precision highp float;varying vec2 g;uniform vec4 f1,f2,bd;uniform float s;float b(vec4 f){vec2 d=(g-f.xy)/f.zw;return exp(-dot(d,d));}void main(){float k=max(b(f1),b(f2))*.75+b(bd)*.55;gl_FragColor=vec4(0.,0.,0.,min(k*s,.8));}';

// Steel is lit at its corners, not at every point: a machine covers most of the picture, several deep, and on a phone that was where a frame's time went
const GEAR_V = `attribute vec3 aP;attribute vec4 aN;uniform mat4 VP;uniform float K;uniform mat3 R;uniform vec3 T,eye,L,c0,c1,c2,cS,cG,cR;varying vec3 vC,vP;varying float vK;
void main(){vP=(R*aP+T)*K;gl_Position=VP*vec4(vP,1.);vK=aN.w;vec3 n=normalize(R*aN.xyz),v=normalize(eye-vP),h=normalize(L+v);float k=vK>2.5?vK-3.:vK;vec3 c=k<.5?c0:k<1.5?c1:c2;float m=k<.5?1.:.22,w=max((dot(n,L)+.25)/1.25,0.);
  float f=pow(1.-max(dot(n,v),0.),4.);vec3 o=c*(cS*w*1.05+mix(cG,cS,n.y*.5+.5)*.38)+cS*pow(max(dot(n,h),0.),mix(18.,60.,m))*mix(.07,.55,m)+cR*f*.22;vC=sqrt(max(o,0.));}`;
const GEAR_F = `precision mediump float;varying vec3 vC,vP;varying float vK;uniform vec3 see;uniform vec4 fade;
  // a machine part, or a plate, between the eye and the body turns see through, so the working muscle is never hidden
  void main(){float a=1.;if(vK>2.5||fade.w>1.5){vec3 e=normalize(see-fade.xyz),d=vP-fade.xyz;float ahead=dot(d,e);vec3 side=d-ahead*e;side.y*=.55;a=1.-.82*smoothstep(-.02,.14,ahead)*(1.-smoothstep(.22,.5,length(side)));}gl_FragColor=vec4(vC,a);}`;
/** Turns gearShapes' list into one triangle list: rods as round-ended cylinders, discs with a softened edge, boxes with rounded edges. */
const CIRCLE = n => Array.from({length: n + 1}, (_, i) => [Math.cos(i / n * 2 * Math.PI), Math.sin(i / n * 2 * Math.PI)]), C10 = CIRCLE(12), C28 = CIRCLE(36);
const BOX = (() => { const o = [], T = [-1, -0.999, 0.999, 1]; for (let f = 0; f < 6; f++) { const a = f >> 1, s = f & 1 ? 1 : -1, b = (a + 1) % 3, c = (a + 2) % 3; for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { const q = [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]].map(([u, v]) => { const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s; p[b] = u < 2 ? -1 : 1; p[c] = v < 2 ? -1 : 1; n[a] = s; n[b] = u === 0 ? -1 : u === 3 ? 1 : 0; n[c] = v === 0 ? -1 : v === 3 ? 1 : 0; const l = Math.hypot(...n); return {p, n: n.map(x => x / l)}; }), t = s > 0 ? [0, 1, 2, 0, 2, 3] : [0, 2, 1, 0, 3, 2]; for (const k of t) o.push(q[k]); } } return o; })();
function gearMesh(list) {
  const o = [], v = (p, n, c) => o.push(p[0], p[1], p[2], n[0], n[1], n[2], c), lathe = (a, ax, prof, ring, c) => { // prof: [distance along ax, radius, normal along, normal out]
    const u = unit(cross(ax, Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])), w = cross(ax, u), at = (p, r) => { const d = add(mul(u, r[0]), w, r[1]); return [add(add(a, ax, p[0]), d, p[1]), add(mul(ax, p[2]), d, p[3])]; };
    for (let i = 0; i < prof.length - 1; i++) for (let j = 0; j < ring.length - 1; j++) { const A = at(prof[i], ring[j]), B = at(prof[i + 1], ring[j]), C = at(prof[i + 1], ring[j + 1]), D = at(prof[i], ring[j + 1]); for (const q of [A, C, B, A, D, C]) v(q[0], q[1], c); } };
  const cap = (z, r, s) => [0, 1, 2, 3].map(i => { const g = i / 3 * Math.PI / 2; return s < 0 ? [z - r * Math.cos(g), r * Math.sin(g), -Math.cos(g), Math.sin(g)] : [z + r * Math.sin(g), r * Math.cos(g), Math.sin(g), Math.cos(g)]; });
  for (const g of list) {
    if (g.t === 'rod') { const d = sub(g.b, g.a), l = len(d), r = g.r; lathe(g.a, l > 1e-6 ? mul(d, 1 / l) : [0, 1, 0], [...cap(0, r, -1), ...cap(l, r, 1)], r > 0.05 ? C28 : C10, g.c); }
    else if (g.t === 'disc') { const e = Math.min(0.007, g.w * 0.6), w = g.w, r = g.r, k = 0.7071; lathe(g.a, unit(g.b), [[-w, 0, -1, 0], [-w, r - e, -1, 0], [-w, r - e, -k, k], [-w + e, r, -k, k], [-w + e, r, 0, 1], [w - e, r, 0, 1], [w - e, r, k, k], [w, r - e, k, k], [w, r - e, 1, 0], [w, 0, 1, 0]], C28, g.c); }
    else { const s = Math.sin(g.r), k = Math.cos(g.r), h = g.b, e = Math.min(0.018, h[0] * 0.6, h[1] * 0.6, h[2] * 0.6), R = q => [q[0], k * q[1] - s * q[2], s * q[1] + k * q[2]]; for (const q of BOX) v(add(g.a, R([0, 1, 2].map(i => q.p[i] * (h[i] - e) + q.n[i] * e))), R(q.n), g.c); }
  }
  return new Float32Array(o);
}
/** Decoded pictures are shared between canvases and dropped a while after the last one asked. */
const pics = new Map(); let sweep = 0;
function picture(key, s) {
  if (!pics.has(key)) { const by = bytes(s); pics.set(key, createImageBitmap(new Blob([by], {type: by[0] === 0x89 ? 'image/png' : 'image/webp'}), {premultiplyAlpha: 'none', colorSpaceConversion: 'none'})); }
  clearTimeout(sweep); sweep = setTimeout(() => { for (const p of pics.values()) p.then(im => im.close && im.close(), () => 0); pics.clear(); }, 20000); return pics.get(key);
}
/** Per point: how far it lies in front of (+) or behind (-) the plane that parts front from back when the body stands relaxed, and its share of linear blending. */
function coronal(g, U, r) {
  const p = solve(r, ...(q => [q.J, q.opts])(poses.relaxed(0))), n = U.n, F = r.B.map((b, i) => qrot(qinv(p.Q[i]), [0, 0, 1])), A = r.J.map((h, i) => { const b = r.B[i], s = b.slice(-1); return /^toes/.test(b) ? r.at('foot' + s) : /^(index|grip)/.test(b) ? r.at('hand' + s) : h; });
  r.B.forEach((b, i) => { const s = b.slice(-1), D = r.side[s]; if (!D) { if (b === 'head') A[i] = add(A[i], [0, 0, 1], -0.012); return; } const ax = /^uarm/.test(b) ? D.a1 : /^fore/.test(b) ? D.a2 : /^thigh/.test(b) ? D.l1 : /^shin/.test(b) ? D.l2 : /^(hand|index|grip)/.test(b) ? D.reach : null; if (ax) F[i] = unit(off(F[i], ax)); });
  const two = new Float32Array(n * 2), whole = r.B.map(b => /^(hand|thumb|index|grip|foot|toes)/.test(b)); // hands and feet stay whole and go with both halves
  for (let v = 0; v < n; v++) { let c = 0; for (let k = 0; k < 4; k++) { const w = U.weight[v * 4 + k]; if (!w) continue; const i = U.bone[v * 4 + k]; if (whole[i]) continue; const a = A[i], f = F[i]; c += w * ((g.P[v * 3] - a[0]) * f[0] + (g.P[v * 3 + 1] - a[1]) * f[1] + (g.P[v * 3 + 2] - a[2]) * f[2]); } two[v * 2] = c / 255; two[v * 2 + 1] = U.lbs[v] / 255; }
  return two;
}

// ---------- muscles that thicken as they shorten and work
/** Two small corrections to the skinning, and the swell itself. All of it moves points before skinning, so the shader does not change. The data
 *  (DATA.swell, made by src/s11_swell.py) says which muscles lie under each point, how thick they are there and the line each pulls along.
 *  rest() gives the standing pose every length is measured against; apply() returns the body's positions and normals for a pose, with levels
 *  by group name. */
function swelling(data, mesh) {
  const raw = s => bytes(s).buffer, bones = mesh.bones, id = b => bones.indexOf(b), swap = bones.map(b => { const e = b.slice(-1), j = e === 'L' || e === 'R' ? id(b.slice(0, -1) + (e === 'L' ? 'R' : 'L')) : -1; return j < 0 ? id(b) : j; });
  const M = data.meta, nm = M.names.length, index = mesh.index, bodies = {};
  const AR = [['uarmL', 'foreL', 'handL'], ['uarmR', 'foreR', 'handR']].map(a => a.map(id)), chest = id('chest');
  function prepare(k) {
    const d = data[k], g = mesh.bodies[k], P = g.P, N = g.N, J = g.J, n = P.length / 3, h = n / 2, weld = new Uint16Array(h), key = new Map();
    for (let v = 0; v < h; v++) { const s = Math.round(P[v * 3] * 1e5) + ',' + Math.round(P[v * 3 + 1] * 1e5) + ',' + Math.round(P[v * 3 + 2] * 1e5); let u = key.get(s); if (u === undefined) { u = key.size; key.set(s, u); } weld[v] = u; }
    const nu = key.size, NU = new Float32Array(nu * 3), mid = new Uint8Array(nu);
    for (let v = 0; v < h; v++) { const u = weld[v]; for (let c = 0; c < 3; c++) NU[u * 3 + c] += N[v * 3 + c]; if (P[v * 3] < 2e-4) mid[u] = 1; }
    for (let u = 0; u < nu; u++) { if (mid[u]) NU[u * 3] = 0; const l = Math.hypot(NU[u * 3], NU[u * 3 + 1], NU[u * 3 + 2]) || 1; for (let c = 0; c < 3; c++) NU[u * 3 + c] /= l; }
    // one normal slot per welded point and side, shared along the middle
    const slot = new Uint16Array(n); for (let v = 0; v < n; v++) { const u = weld[v % h]; slot[v] = v < h || mid[u] ? u : u + nu; }
    const f = new Float32Array(raw(d.paths)), plen = new Uint8Array(raw(d.plen)), paths = []; let o = 0;
    for (let m = 0; m < nm; m++) { const pts = []; for (let i = 0; i < plen[m]; i++, o += 5) pts.push([f[o], f[o + 1], f[o + 2], f[o + 3], f[o + 4]]); paths.push(pts); }
    // what every frame needs, worked out once: each corner's place in the position and normal lists, which way each point moves out and
    // where its amount is found (left side first, then right), and the points on the middle line, which take both sides' average
    // only triangles with a corner that can move are gone through again: the rest keep their normals
    const moves = new Uint8Array(nu), near = []; for (const list of [d.idx, d.eidx, d.nidx]) for (const u of new Uint16Array(raw(list))) moves[u] = 1;
    for (let i = 0; i < index.length; i += 3) if (moves[weld[index[i] % h]] || moves[weld[index[i + 1] % h]] || moves[weld[index[i + 2] % h]]) near.push(index[i], index[i + 1], index[i + 2]);
    const iv = new Uint32Array(near.length), is = new Uint32Array(near.length), dir = new Float32Array(n * 3), from = new Uint16Array(n), mids = [], all = new Float32Array(nu * 2);
    for (let i = 0; i < near.length; i++) { iv[i] = near[i] * 3; is[i] = slot[near[i]] * 3; }
    for (let v = 0; v < n; v++) { const u = weld[v % h]; dir[v * 3] = v < h ? NU[u * 3] : -NU[u * 3]; dir[v * 3 + 1] = NU[u * 3 + 1]; dir[v * 3 + 2] = NU[u * 3 + 2]; from[v] = v < h ? u : u + nu; }
    for (let u = 0; u < nu; u++) if (mid[u]) mids.push(u);
    const b = {P, N, J, n, h, nu, weld, NU, mid, paths, iv, is, dir, from, mids, all, idx: new Uint16Array(raw(d.idx)), mus: new Uint8Array(raw(d.mus)), w: new Uint8Array(raw(d.w)), eidx: new Uint16Array(raw(d.eidx)), ew: new Uint8Array(raw(d.ew)), nidx: new Uint16Array(raw(d.nidx)), nd: new Int8Array(raw(d.nd)),
      P1: new Float32Array(P), N1: new Float32Array(N), g0: new Float32Array(nu * 6), g1: new Float32Array(nu * 6), d: [all.subarray(0, nu), all.subarray(nu)], s: [new Float32Array(nm), new Float32Array(nm)], slot, L0: null, flex0: 0};
    faces(b, P, b.g0); return b;
  }
  /** Each welded point's normal from the triangles around it, to unit length. Written out long: it runs every frame. */
  function faces(b, P, out) {
    const {iv, is} = b; out.fill(0);
    for (let i = 0; i < iv.length; i += 3) {
      const a = iv[i], c = iv[i + 1], e = iv[i + 2], ax = P[a], ay = P[a + 1], az = P[a + 2], ux = P[c] - ax, uy = P[c + 1] - ay, uz = P[c + 2] - az, vx = P[e] - ax, vy = P[e + 1] - ay, vz = P[e + 2] - az;
      const x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx, j = is[i], k = is[i + 1], l = is[i + 2];
      out[j] += x; out[j + 1] += y; out[j + 2] += z; out[k] += x; out[k + 1] += y; out[k + 2] += z; out[l] += x; out[l + 1] += y; out[l + 2] += z;
    }
    for (let j = 0; j < out.length; j += 3) { const x = out[j], y = out[j + 1], z = out[j + 2], r = 1 / (Math.sqrt(x * x + y * y + z * z) || 1); out[j] = x * r; out[j + 1] = y * r; out[j + 2] = z * r; }
  }
  // where a rest point of a bone is in this pose
  const pt = (b, p, i, x, y, z, out) => { const q = p.Q[i], H = p.H[i], J = b.J[i], vx = x - J[0], vy = y - J[1], vz = z - J[2], tx = 2 * (q[1] * vz - q[2] * vy), ty = 2 * (q[2] * vx - q[0] * vz), tz = 2 * (q[0] * vy - q[1] * vx);
    out[0] += H[0] + vx + q[3] * tx + q[1] * tz - q[2] * ty; out[1] += H[1] + vy + q[3] * ty + q[2] * tx - q[0] * tz; out[2] += H[2] + vz + q[3] * tz + q[0] * ty - q[1] * tx; };
  function length(b, p, m, side) {
    let L = 0, a = null;
    for (const [i, j, x, y, z] of b.paths[m]) { const o = [0, 0, 0], sx = side ? -x : x; pt(b, p, side ? swap[i] : i, sx, y, z, o); if (j !== i) { pt(b, p, side ? swap[j] : j, sx, y, z, o); o[0] /= 2; o[1] /= 2; o[2] /= 2; }
      if (a) L += Math.hypot(o[0] - a[0], o[1] - a[1], o[2] - a[2]); a = o; }
    return L;
  }
  const angle = (a, b) => Math.acos(clamp((a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1), -1, 1)), sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
  const bent = (p, side) => { const [s, e, w] = AR[side]; return angle(sub(p.H[e], p.H[s]), sub(p.H[w], p.H[e])); };
  /** how high the upper arm is, from hanging (0) to straight up (PI), seen from the chest */
  const lifted = (p, side) => { const [s, e] = AR[side], q = p.Q[chest], d = sub(p.H[e], p.H[s]), x = -q[0], y = -q[1], z = -q[2], w = q[3], tx = 2 * (y * d[2] - z * d[1]), ty = 2 * (z * d[0] - x * d[2]), tz = 2 * (x * d[1] - y * d[0]);
    return angle([d[0] + w * tx + y * tz - z * ty, d[1] + w * ty + z * tx - x * tz, d[2] + w * tz + x * ty - y * tx], [0, -1, 0]); };
  const self = {
    rest(k, p) { const b = bodies[k] || (bodies[k] = prepare(k)); b.L0 = [0, 1].map(side => M.names.map((_, m) => length(b, p, m, side))); b.flex0 = bent(p, 0); return self; },
    apply(k, p, levels, amount = 1, turn = true) {
      const b = bodies[k], {h, nu, mid, d, all, from, dir, P, P1, N, N1} = b;
      for (let side = 0; side < 2; side++) {
        const s = b.s[side], out = d[side]; out.fill(0);
        for (let m = 0; m < nm; m++) { const a = clamp(levels[M.group[m]] || 0, 0, 1), f = (1 - Math.exp(-8 * a)) / (1 - Math.exp(-8)), // most of the change has come by a third of full effort (Hodges 2003)
          e = clamp(1 + M.gain[m] * (0.5 + 0.5 * f) * (length(b, p, m, side) / b.L0[side][m] - 1), 0.72, 1.2); // a slack muscle gathers less than a working one
          s[m] = (clamp((1 + M.act[m] * f) / Math.sqrt(e), 0.85, 1.45) - 1) * amount; }
        for (let i = 0; i < b.idx.length; i++) { const j = i * 3; out[b.idx[i]] = (b.w[j] * s[b.mus[j]] + b.w[j + 1] * s[b.mus[j + 1]] + b.w[j + 2] * s[b.mus[j + 2]]) / 4000; }
        for (let u = 0; u < nu; u++) if (out[u] > 0) { const t = out[u] / 0.016; out[u] = t < 3 ? 0.016 * t * (27 + t * t) / (27 + 9 * t * t) : 0.016; } // no point of skin moves out more than 16 mm (near enough tanh, far cheaper)
        const bend = clamp((bent(p, side) - b.flex0) / (1.9 - b.flex0 * 0.5), 0, 1) * amount; if (bend) for (let i = 0; i < b.eidx.length; i++) out[b.eidx[i]] += b.ew[i] / 20000 * bend;
      }
      for (const u of b.mids) d[0][u] = d[1][u] = (d[0][u] + d[1][u]) / 2;
      for (let v = 0, j = 0; v < h * 2; v++, j += 3) { const a = all[from[v]]; P1[j] = P[j] + dir[j] * a; P1[j + 1] = P[j + 1] + dir[j + 1] * a; P1[j + 2] = P[j + 2] + dir[j + 2] * a; }
      const up = [0, 1].map(side => ease(1.65, 2.9, lifted(p, side)) * amount);
      if (up[0] || up[1]) { if (!b.byWeld) { b.byWeld = Array.from({length: nu}, () => []); for (let v = 0; v < h; v++) b.byWeld[b.weld[v]].push(v); }
        for (let i = 0; i < b.nidx.length; i++) { const u = b.nidx[i], x = b.nd[i * 3] / 2500, y = b.nd[i * 3 + 1] / 2500, z = b.nd[i * 3 + 2] / 2500;
          for (const v of b.byWeld[u]) for (let side = 0; side < 2; side++) { const j = (v + side * h) * 3, a = mid[u] ? (up[0] + up[1]) / 2 : up[side]; P1[j] += (side ? -x : x) * a; P1[j + 1] += y * a; P1[j + 2] += z * a; } } }
      if (!turn) return {P: P1, N: null};
      faces(b, P1, b.g1);
      // the drawn normal turns by as much as the surface did. The shader brings it back to unit length
      const {slot, g0, g1} = b;
      for (let v = 0, j = 0; v < h * 2; v++, j += 3) { const s = slot[v] * 3; N1[j] = N[j] + g1[s] - g0[s]; N1[j + 1] = N[j + 1] + g1[s + 1] - g0[s + 1]; N1[j + 2] = N[j + 2] + g1[s + 2] - g0[s + 2]; }
      return {P: P1, N: N1};
    },
  };
  return self;
}
/** One for both bodies and every canvas, set up the first time a figure works. */
let swells = null;
function swellFor(name, R) {
  if (!swells) { const U = unpack(); swells = {s: swelling(DATA.swell, {bones: DATA.bones, index: U.index, bodies: U.bodies}), rested: {}}; }
  if (!swells.rested[name]) { const q = poses.relaxed(0); swells.s.rest(name, solve(R, q.J, q.opts)); swells.rested[name] = true; }
  return swells.s;
}

async function create(canvas, opt = {}) {
  const gl = canvas.getContext('webgl', {antialias: true, alpha: false, preserveDrawingBuffer: !!opt.preserve, powerPreference: 'low-power'}); if (!gl) return null;
  const U = unpack(), prog = (v, f, attrs) => { const p = gl.createProgram(); for (const [t, s] of [[gl.VERTEX_SHADER, v], [gl.FRAGMENT_SHADER, f]]) { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(x)); gl.attachShader(p, x); } attrs.forEach((a, i) => gl.bindAttribLocation(p, i, a)); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(p)); const c = {}; return {p, u: n => (n in c ? c[n] : (c[n] = gl.getUniformLocation(p, n)))}; };
  const ATT = ['aP', 'aN', 'aT', 'aU', 'aB', 'aW', 'aC'], CUT = '#define SPLIT\n', main = prog(VERT, FRAG, ATT), pickP = prog(VERT, PICK, ATT), lazy = {}, join = prog(QUAD, JOIN, ['p']), level = prog(QUAD, LEVEL, ['p']), shadowP = prog(SH_V, SH_F, ['p']), gearP = prog(GEAR_V, GEAR_F, ['aP', 'aN']);
  /** The program for one look (see setPalette), made the first time it's drawn. */
  const styled = (k, cut) => { const id = `look ${k.id} ${cut}`, top = (cut ? CUT : '') + '#define LOOK\n'; return lazy[id] || (lazy[id] = prog(top + VERT, top + `#define HALO ${k.halo ? k.halo.colour : 'vec3(0.)'}\n` + FRAG.replace('/*TOOLS*/', () => k.tools || '').replace('/*PAINT*/', () => k.paint), ATT)); };
  const most = gl.getExtension('EXT_blend_minmax');
  const buf = (d, t = gl.ARRAY_BUFFER) => { const b = gl.createBuffer(); gl.bindBuffer(t, b); gl.bufferData(t, d, gl.STATIC_DRAW); return b; }, B = {uv: buf(U.uv), bone: buf(U.bone), weight: buf(U.weight), quad: buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])), index: buf(U.index, gl.ELEMENT_ARRAY_BUFFER)}, geo = {};
  const tex = (min, mag) => { const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, min], [gl.TEXTURE_MAG_FILTER, mag], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); return t; };
  const target = s => { const t = tex(gl.LINEAR_MIPMAP_LINEAR, gl.LINEAR); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, s, s, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return {t, f, s}; };
  const load = async (k, s) => { const im = await picture(k, s); const t = tex(gl.NEAREST, gl.NEAREST); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, im); return t; };
  const bind = (p, list) => list.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(p.u(n), i); });
  const only = n => { for (let i = 0; i < 7; i++) i < n ? gl.enableVertexAttribArray(i) : gl.disableVertexAttribArray(i); };
  const quad = (p, tg, list) => { gl.useProgram(p.p); gl.bindFramebuffer(gl.FRAMEBUFFER, tg.f); gl.viewport(0, 0, tg.s, tg.s); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); bind(p, list); only(1); gl.bindBuffer(gl.ARRAY_BUFFER, B.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, tg.t); gl.generateMipmap(gl.TEXTURE_2D); gl.bindFramebuffer(gl.FRAMEBUFFER, null); };
  const [shade, tone, ids] = await Promise.all([load('shade', DATA.shade), load('tone', DATA.tone), load('ids', DATA.ids)]), maps = {}, rigs = {}, lev = target(512), valT = tex(gl.NEAREST, gl.NEAREST), vals = new Uint8Array(32), aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  const st = {body: opt.body || 'male', pal: null, cam: null, dq: new Float32Array(BONES * 8), dirty: true, pulse: 0, pose: null, shadow: opt.shadow !== false, k: 1, split: 0, gear: 0, gearBuf: null, machine: null, machineBufs: new Map(), swell: 0, swelled: null};
  async function need(b) {
    if (maps[b]) return; const g = U.bodies[b], [x, y] = await Promise.all([load(b + 'x', DATA[b].nx), load(b + 'y', DATA[b].ny)]), m = target(1024); quad(join, m, [['a', x], ['b', y], ['c', shade], ['d', tone]]); gl.deleteTexture(x); gl.deleteTexture(y);
    if (aniso) { gl.bindTexture(gl.TEXTURE_2D, m.t); gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, 4); }
    rigs[b] = rig(b); g.C = g.C || coronal(g, U, rigs[b]); geo[b] = {P: buf(g.P), N: buf(g.N), T: buf(g.T), C: buf(g.C)}; maps[b] = m;
  }
  await need(st.body); if (opt.both !== false) await need(st.body === 'male' ? 'female' : 'male');
  const api = {gl, GROUPS, tris: U.tris, verts: U.n,
    async setBody(b) { await need(b); st.body = b; if (st.last) api.setPose(...st.last); return api; },
    /** A palette can carry a look: {id, paint, tools, halo}. paint is GLSL that sets q, the colour, from what the body's shader already worked out,
     *  tools is GLSL to go before it. halo {size, colour, solid} is drawn round the outline: a glow, or a line of ink if solid. */
    setPalette(p) { const q = typeof p === 'string' ? PALETTES[p] : {...PALETTES.app, ...p}; st.pal = {}; for (const k in q) st.pal[k] = typeof q[k] === 'string' ? hex(q[k]) : q[k]; return api; },
    setLevels(l) { GROUPS.forEach((g, i) => { vals[(i + 1) * 2] = 255 * clamp(+(Array.isArray(l) ? l[i] : l[g]) || 0, 0, 1); }); st.dirty = true; return api; },
    setPulse(groups, amount) { GROUPS.forEach((g, i) => { const v = groups && groups.includes(g) ? 255 : 0; if (vals[(i + 1) * 2 + 1] !== v) { vals[(i + 1) * 2 + 1] = v; st.dirty = true; } }); st.pulse = clamp(amount || 0, 0, 1); return api; },
    setPose(J, opts) { if (J.J) { opts = J.opts; J = J.J; } st.last = [J, opts]; const p = solve(rigs[st.body], J, opts); st.pose = p; st.k = st.size || p.k; pack(rigs[st.body], p, st.dq); return api; },
    /** 0 to 1: how much of the working muscles' swell shows. 0, the default, is the body at rest. The muscles are those given to setLevels. */
    setSwell(v) { st.swell = clamp(+v || 0, 0, 1); return api; },
    /** Seconds, for a look that moves. */
    setTime(v) { st.time = v % 1000; return api; },
    setSplit(v) { st.split = clamp(+v || 0, 0, 1); return api; },
    /** The machine an imported movement stands among, or null. {still, moving: [{data, key, r, t}], at: the middle of the body}. Each is triangles as
     *  gearMesh gives them, kept by its key; r (3 by 3, by columns) and t move one. One draw call each. */
    setMachine(m) { st.machine = m || null; return api; },
    setGear(list) { st.gear = 0; if (list && list.length) { const m = gearMesh(list); st.gearBuf = st.gearBuf || gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, st.gearBuf); gl.bufferData(gl.ARRAY_BUFFER, m, gl.DYNAMIC_DRAW); st.gear = m.length / 7; } return api; },
    /** null: the body is scaled so it fits the pose's metres (use this with gear). A number: that scale instead, 1 is the body's own height. */
    setSize(s) { st.size = s; if (st.pose) st.k = s || st.pose.k; return api; },
    setCamera(c) { st.cam = {az: 0, el: 4, dist: 6, target: [0, 0.92, 0], fov: 20, ...c}; return api; },
    setShadow(v) { st.shadow = v; return api; },
    palm(x) { const r = rigs[st.body], s = x > 0 ? 'L' : 'R', i = r.id('hand' + s); return mul(add(st.pose.H[i], qrot(st.pose.Q[i], r.side[s].reach), GRIP), st.k); },
    resize(a, b, c) { const own = b === undefined, ratio = (own ? a : c) || Math.min(root.devicePixelRatio || 1, 2), w = Math.round((own ? canvas.clientWidth : a) * ratio), h = Math.round((own ? canvas.clientHeight : b) * ratio); if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; } return api; },
    draw() { frame(canvas.width, canvas.height, false); return api; },
    pick(x, y) { const f = pickT || (pickT = pickTarget()); gl.bindFramebuffer(gl.FRAMEBUFFER, f); const w = canvas.width, h = canvas.height, o = new Uint8Array(4); frame(w, h, true, -Math.round(x * w), -Math.round((1 - y) * h)); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, o); gl.bindFramebuffer(gl.FRAMEBUFFER, null); return o[2] ? GROUPS[Math.round(o[0] / 16) - 1] || null : null; },
    destroy() { const e = gl.getExtension('WEBGL_lose_context'); if (e) e.loseContext(); }};
  let pickT = null;
  function pickTarget() { const t = tex(gl.NEAREST, gl.NEAREST); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, null); const f = gl.createFramebuffer(), d = gl.createRenderbuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); gl.bindRenderbuffer(gl.RENDERBUFFER, d); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, 1, 1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, d); return f; }
  /** The position and normal buffers for the pose with its swell, worked out again only when the pose or what's lit changes. */
  function swollen() {
    const w = st.swelled || (st.swelled = {P: null, N: null, pose: null, key: '', lit: '', frames: 0}), key = st.body + st.swell + vals.join();
    if (w.pose !== st.pose || w.key !== key) {
      // while a figure moves, the normals are redone every other frame: they change far more slowly than the pose. A picture that's kept gets them every time
      const lit = st.body + vals.join(); w.frames = lit === w.lit ? w.frames + 1 : 0; w.lit = lit;
      const m = swellFor(st.body, rigs[st.body]).apply(st.body, st.pose, Object.fromEntries(GROUPS.map((g, i) => [g, vals[(i + 1) * 2] / 255])), st.swell, !!opt.preserve || w.frames % 2 === 0);
      for (const [k, d] of [['P', m.P], ['N', m.N]]) if (!d) continue; else if (w[k]) { gl.bindBuffer(gl.ARRAY_BUFFER, w[k]); gl.bufferSubData(gl.ARRAY_BUFFER, 0, d); } else { w[k] = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, w[k]); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); }
      w.pose = st.pose; w.key = key;
    }
    return {P: w.P, N: w.N};
  }
  function view(w, h) {
    const c = st.cam, a = c.az * Math.PI / 180, e = c.el * Math.PI / 180, F = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], X = [Math.cos(a), 0, -Math.sin(a)], Y = cross(X, F), E = add(c.target, F, -c.dist), f = 1 / Math.tan(c.fov * Math.PI / 360), n = Math.max(0.1, c.dist - 2.5), z = c.dist + 3, A = (z + n) / (n - z), D = 2 * z * n / (n - z), s = c.shift || [0, 0], r = f * h / w, k = v => [X[0] * v[0] + X[1] * v[1] + X[2] * v[2]];
    const M = new Float32Array(16), t = [-dot(X, E), -dot(Y, E), dot(F, E)]; for (let i = 0; i < 4; i++) { const x = i < 3 ? X[i] : t[0], y = i < 3 ? Y[i] : t[1], q = i < 3 ? -F[i] : t[2]; M[i * 4] = x * r - q * s[0]; M[i * 4 + 1] = y * f - q * s[1]; M[i * 4 + 2] = q * A + (i === 3 ? D : 0); M[i * 4 + 3] = -q; }
    return {M, E, X, Y, F};
  }
  function frame(w, h, pick, ox = 0, oy = 0) {
    const P = st.pal, V = view(w, h), cut = st.split > 0.0005, key = pick ? 'pick' : 'main', look = !pick && P.look, p = look ? styled(look, cut) : cut ? lazy[key] || (lazy[key] = prog(CUT + VERT, CUT + (pick ? PICK : FRAG), ATT)) : pick ? pickP : main, L = unit(add(add(mul(V.X, -0.5), V.Y, 0.62), V.F, -0.72)), r = rigs[st.body], at = b => mul(st.pose.H[r.id(b)], st.k);
    if (!pick && st.dirty) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, valT); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE_ALPHA, 16, 1, 0, gl.LUMINANCE_ALPHA, gl.UNSIGNED_BYTE, vals); quad(level, lev, [['ids', ids], ['val', valT]]); st.dirty = false; }
    gl.viewport(ox, oy, w, h); if (pick) gl.clearColor(0, 0, 0, 0); else gl.clearColor(...P.bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    // one part, or two halves: how far each has turned and moved
    const hip = at('hips'), far = SPLIT * ease(0, 0.8, st.split), turn = Math.PI * ease(0.42, 1, st.split), parts = cut ? [{s: 1, c: 1, n: 0, d: mul(V.X, -far)}, {s: -1, c: Math.cos(turn), n: Math.sin(turn), d: mul(V.X, far)}] : [{s: 0, c: 1, n: 0, d: [0, 0, 0]}];
    if (!pick && st.shadow && st.cam.el > 0.5) { // soft contact shadow on the floor
      const q = shadowP; gl.useProgram(q.p); gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); only(1); gl.bindBuffer(gl.ARRAY_BUFFER, B.quad); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); gl.uniformMatrix4fv(q.u('VP'), false, V.M);
      for (const m of parts) { const g = v => { const x = v[0] - hip[0], z = v[2] - hip[2]; return [hip[0] + m.c * x + m.n * z + m.d[0], v[1], hip[2] + m.c * z - m.n * x + m.d[2]]; }, a = g(at('toesL')), b = g(at('toesR')), c = g(hip), lo = v => 0.10 + Math.max(0, v[1] - 0.05) * 0.6; gl.uniform4f(q.u('box'), c[0], c[2], 1.6, 1.6); gl.uniform4f(q.u('f1'), a[0], a[2], lo(a), lo(a) * 1.4); gl.uniform4f(q.u('f2'), b[0], b[2], lo(b), lo(b) * 1.4); gl.uniform4f(q.u('bd'), (a[0] + b[0] + c[0]) / 3, (a[2] + b[2] + c[2]) / 3, 0.38, 0.34); gl.uniform1f(q.u('s'), P.shadow / Math.sqrt(parts.length)); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
      gl.disable(gl.BLEND);
    }
    gl.enable(gl.DEPTH_TEST);
    const lights = q => { const m3 = (n, c) => gl.uniform3fv(q.u(n), c.map(v => v * v)); gl.uniform3fv(q.u('eye'), V.E); gl.uniform3fv(q.u('see'), V.E); gl.uniform3fv(q.u('L'), L); m3('cS', P.sky); m3('cG', P.ground); m3('cR', P.rim); return m3; };
    const still = () => { gl.uniformMatrix3fv(gearP.u('R'), false, [1, 0, 0, 0, 1, 0, 0, 0, 1]); gl.uniform3f(gearP.u('T'), 0, 0, 0); };
    gl.useProgram(p.p); if (cut) gl.disable(gl.CULL_FACE); else gl.enable(gl.CULL_FACE); only(7); const g = st.swell > 0 ? {...geo[st.body], ...swollen()} : geo[st.body];
    [[g.P, 3, gl.FLOAT, false], [g.N, 3, gl.FLOAT, false], [g.T, 4, gl.FLOAT, false], [B.uv, 2, gl.UNSIGNED_SHORT, true], [B.bone, 4, gl.UNSIGNED_BYTE, false], [B.weight, 4, gl.UNSIGNED_BYTE, true], [g.C, 2, gl.FLOAT, false]].forEach(([b, n, t, z], i) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.vertexAttribPointer(i, n, t, z, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, B.index); gl.uniform4fv(p.u('dq'), st.dq); gl.uniformMatrix4fv(p.u('VP'), false, V.M); gl.uniform1f(p.u('K'), st.k);
    if (pick) bind(p, [['ids', ids], ['map', maps[st.body].t]]);
    else { bind(p, [['map', maps[st.body].t], ['lev', lev.t]]); const m3 = lights(p); m3('cD', P.dark); m3('cL', P.light); m3('cT', P.tendon); m3('cA', P.dim); m3('cB', P.lit); gl.uniform2f(p.u('kn'), P.rimPower, P.gloss); gl.uniform1f(p.u('pulse'), st.pulse); if (cut) gl.uniform3fv(p.u('cut'), P.cut); }
    const half = m => { if (cut) { gl.uniform1f(p.u('side'), m.s); gl.uniform1f(p.u('lap'), 0.08 * ease(0.35, 0.9, st.split)); // each half keeps a little more than its share as they part, so both outlines end up complete
      gl.uniform4f(p.u('spin'), m.c, m.n, hip[0], hip[2]); gl.uniform3fv(p.u('slide'), m.d); } gl.drawElements(gl.TRIANGLES, U.index.length, gl.UNSIGNED_SHORT, 0); };
    if (look) {
      gl.uniform1f(p.u('time'), st.time || 0); gl.uniform1f(p.u('cell'), clamp(h / 100, 3, 9));
      if (look.halo) { // the body again, a little bigger and inside out, before the body itself. A glow keeps the brightest, so where limbs overlap it doesn't pile up
        const soft = !look.halo.solid; if (soft) { gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); if (most) gl.blendEquation(most.MAX_EXT); gl.depthMask(false); }
        gl.enable(gl.CULL_FACE); gl.cullFace(gl.FRONT); gl.uniform1f(p.u('shell'), look.halo.size); parts.forEach(half); gl.cullFace(gl.BACK); if (cut) gl.disable(gl.CULL_FACE);
        if (soft) { gl.blendEquation(gl.FUNC_ADD); gl.disable(gl.BLEND); gl.depthMask(true); }
      }
      gl.uniform1f(p.u('shell'), 0);
    }
    parts.forEach(half);
    if (!pick && st.gear && !cut) { // after the body too: a plate between the eye and the body turns see through, like a machine
      const k = st.k / st.pose.k, c = mix(at('hips'), at('head'), 0.5); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(gearP.p); gl.disable(gl.CULL_FACE); only(2); gl.bindBuffer(gl.ARRAY_BUFFER, st.gearBuf); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.uniformMatrix4fv(gearP.u('VP'), false, V.M); gl.uniform1f(gearP.u('K'), st.k / st.pose.k); still(); gl.uniform4f(gearP.u('fade'), c[0], c[1], c[2], 1); const m3 = lights(gearP); m3('c0', P.steel); m3('c1', P.pad); m3('c2', P.rubber); gl.drawArrays(gl.TRIANGLES, 0, st.gear); gl.disable(gl.BLEND);
    }
    if (!pick && st.machine && !cut) { // after the body, so what's in front of it can be seen through
      const M = st.machine, k = st.k / st.pose.k; gl.useProgram(gearP.p); gl.enable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); only(2);
      gl.uniformMatrix4fv(gearP.u('VP'), false, V.M); gl.uniform1f(gearP.u('K'), k); gl.uniform4f(gearP.u('fade'), M.at[0] * k, M.at[1] * k, M.at[2] * k, 2); const m3 = lights(gearP); m3('c0', hex('#656a77')); m3('c1', hex('#3d414c')); m3('c2', hex('#828894'));
      for (const part of [M.still, ...M.moving]) {
        if (!part || !part.data.length) continue; let buf = st.machineBufs.get(part.key);
        if (!buf) { buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf); gl.bufferData(gl.ARRAY_BUFFER, part.data, gl.STATIC_DRAW); st.machineBufs.set(part.key, buf); if (st.machineBufs.size > 24) { const [old, b] = st.machineBufs.entries().next().value; st.machineBufs.delete(old); gl.deleteBuffer(b); } } else gl.bindBuffer(gl.ARRAY_BUFFER, buf);
        gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 28, 0); gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 28, 12); gl.uniformMatrix3fv(gearP.u('R'), false, part.r || [1, 0, 0, 0, 1, 0, 0, 0, 1]); gl.uniform3fv(gearP.u('T'), part.t || [0, 0, 0]); gl.drawArrays(gl.TRIANGLES, 0, part.data.length / 7);
      }
      gl.disable(gl.BLEND);
    }
  }
  api.setPalette(opt.palette || 'app').setCamera({}).setLevels({}).setPose(poses.relaxed(0)); return api;
}
root.LungeBody = {create, GROUPS, PALETTES, poses, solve, rig, hands, unpack, SPLIT};
if (typeof module !== 'undefined') module.exports = root.LungeBody;
})(typeof window !== 'undefined' ? window : globalThis);
