// Where our body meets the seat, bench or pad of an imported movement. Used to seat it there (settle.js) and to check it (test/clips-rules.js).
const root = require('path').join(__dirname, '..', '..');
const M = require(root + '/core/moves.js'), L = require(root + '/ui/person.js'), C = require(root + '/core/clips.js').LungeClips, {VEC: V} = M;
const body = L.unpack(), rigs = {male: L.rig('male'), female: L.rig('female')};
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const qrot = (q, v) => { const t = V.mul(cross(q, v), 2); return V.add(V.add(v, t, q[3]), cross(q, t)); };
/** The skin of each part that rests on things, as vertex numbers. front: which way it faces on the body at rest. */
const PARTS = {};
for (const sex of ['male', 'female']) {
  const {P, N} = body.bodies[sex], names = L.rig(sex).B, main = i => { let best = 0; for (let k = 1; k < 4; k++) if (body.weight[i * 4 + k] > body.weight[i * 4 + best]) best = k; return names[body.bone[i * 4 + best]]; };
  const parts = PARTS[sex] = {seat: [], back: [], low: [], front: []};
  for (let i = 0; i < body.n; i++) {
    const b = main(i), back = N[i * 3 + 2] < -0.4, front = N[i * 3 + 2] > 0.4;
    if (b === 'hips' || (/^thigh/.test(b) && back && P[i * 3 + 1] > 0.68)) parts.seat.push(i);
    if (/^(chest|spine1)$/.test(b) && back) parts.back.push(i);
    if (b === 'spine1' && back) parts.low.push(i);   // the middle of the back: a trunk that only touches at the shoulders and hips isn't lying on its pad
    if (/^(chest|spine1)$/.test(b) && front) parts.front.push(i);
  }
}
/** Where those vertices are in a solved pose, in the pose's metres. */
function skin(sex, p, list) {
  const R = rigs[sex], {P} = body.bodies[sex];
  return list.filter((_, n) => n % 2 === 0).map(i => {
    const v = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], out = [0, 0, 0]; let sum = 0;
    for (let k = 0; k < 4; k++) { const w = body.weight[i * 4 + k]; if (!w) continue; const b = body.bone[i * 4 + k], q = V.add(qrot(p.Q[b], V.sub(v, R.J[b])), p.H[b]); sum += w; for (let c = 0; c < 3; c++) out[c] += q[c] * w; }
    return V.mul(out, p.k / sum);
  });
}
const meshes = {}, PRESS = 0.025;   // a padded back rest gives this much under the shoulders
/** The triangles that stand still, in place. */
function standing(id) {
  if (meshes[id]) return meshes[id];
  const out = [];
  for (const [name, x, y, z, ...q] of C.info(id).still) {
    if (!C.shape(name)) require(`${root}/motion/m-${name}.js`);
    for (const {p} of C.shape(name)) for (let i = 0; i + 8 < p.length; i += 9) out.push([0, 3, 6].map(j => V.add(qrot(q, [p[i + j], p[i + j + 1], p[i + j + 2]]), [x, y, z])));
  }
  return (meshes[id] = out);
}
/** How far the skin is from the first surface along dir: negative where it has sunk in. 9 where there's nothing near. */
function gap(points, tris, dir) {
  const REACH = 0.14, lo = [9, 9, 9], hi = [-9, -9, -9];
  for (const p of points) for (const q of [V.add(p, dir, -REACH), V.add(p, dir, REACH)]) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], q[c]); hi[c] = Math.max(hi[c], q[c]); }
  const near = [];
  for (const [a, b, c] of tris) {
    if ([0, 1, 2].some(i => Math.max(a[i], b[i], c[i]) < lo[i] || Math.min(a[i], b[i], c[i]) > hi[i])) continue;
    const e1 = V.sub(b, a), e2 = V.sub(c, a), n = V.norm(cross(e1, e2));
    if (V.dot(n, dir) < -0.6) near.push([a, e1, e2]); // a face turned to meet the skin
  }
  const found = [];
  for (const p of points) {
    let best = 9; const o = V.add(p, dir, -REACH);
    for (const [a, e1, e2] of near) {
      const h = cross(dir, e2), det = V.dot(e1, h); if (Math.abs(det) < 1e-9) continue;
      const s = V.sub(o, a), u = V.dot(s, h) / det; if (u < 0 || u > 1) continue;
      const q = cross(s, e1), v = V.dot(dir, q) / det; if (v < 0 || u + v > 1) continue;
      const t = V.dot(e2, q) / det - REACH; if (t >= -REACH && t < best) best = t;
    }
    if (best < 9) found.push(best);
  }
  // a few points alone are an edge or a strut: a support holds a patch of skin
  if (found.length < 6) return 9;
  return found.sort((x, y) => x - y)[3];
}
/** The gap under each part that has something to rest on, for one body at t: {seat: {gap, dir}, back: ..} */
function contact(id, t, sex) {
  C.body(sex);
  const spec = M.cleanSpec({clip: id, movement: 'curl', main: ['Chest']}), J = M.solvePose(spec, t), p = L.solve(rigs[sex], J, {...M.handOpts(spec, t), rom: M.JOINT_LIMITS[sex]}), tris = standing(id), out = {};
  const down = [0, -1, 0], behind = V.mul(J.front, -1), ways = {seat: [down], back: [behind, down], low: [behind], front: [J.front]};
  for (const part in ways) {
    const points = skin(sex, p, PARTS[sex][part]);
    for (const dir of ways[part]) { if (ways[part].length > 1 && dir === down && V.dot(behind, down) > 0.99) continue; let g = gap(points, tris, dir); if (part === 'back' && g < 9 && -dir[1] > 0.5) g += PRESS; if (g < 9 && (!out[part] || Math.abs(g) < Math.abs(out[part].gap))) out[part] = {gap: g, dir}; }
  }
  return out;
}
/** The parts that rest on something: close to it at the start and the support stays put under them half way through. Call with no fix set. */
function supports(id) {
  C.has(id); if (!C.info(id).still.length) return [];
  const a = contact(id, 0, 'male'), b = contact(id, 0.5, 'male');
  return Object.keys(a).filter(k => (k !== 'low' || (a.back && a.back.dir[1] < -0.5)) && Math.abs(a[k].gap) < (k === 'front' ? 0.045 : 0.135) && b[k] && Math.abs(b[k].gap - a[k].gap) < 0.07);
}
module.exports = {contact, supports};
