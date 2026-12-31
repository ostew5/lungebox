// draws a lift with somebody's lengths. o: {L, kind, pose, look, az, el, w, h, target, dist, levels}
async function fig(o) {
  const L = o.L, m = x => x / 100; LungeBody_reset();
  window.WANT = {thigh: m(L.thigh), shin: m(L.shin), uarm: m(L.uarm), fore: m(L.fore), trunk: m(L.trunk), shoulder: m(L.half) * 1.12, hip: 0.1};
  Object.assign(LIMB, {thigh: m(L.thigh), shin: m(L.shin), arm: m(L.uarm), fore: m(L.fore) + 0.082, sh: m(L.half) * 1.12, hip: 0.1, low: m(L.trunk) * 0.44 + 0.015, high: m(L.trunk) * 0.56 + 0.03});
  const c = document.createElement('canvas'), b = await LungeBody.create(c, {body: o.kind || 'male', palette: paletteFor(LungeBody, o.look || 'thermal', '#000000'), both: false, preserve: true, shadow: o.shadow !== false});
  b.resize(o.w, o.h, 2); b.setSize(null); b.setSwell && b.setSwell(1);
  let J, spec = null;
  if (o.pose === 'stand') { J = LungeBody.poses.relaxed(0); b.setSize(1); b.setLevels(o.levels || {}); const q = J; b.setPose(...(Array.isArray(q) ? q : q.J ? [q.J, q.opts] : [q])); J = Array.isArray(q) ? q[0] : q.J || q; if (!J.side) console.log(Object.keys(J).join()); }
  else {
    spec = cleanSpec({movement: o.pose, load: o.load || 'barbell', bench: o.pose === 'bench_press' ? 'flat' : 'default', main: o.main, helping: o.helping || []});
    const M = MOVES[o.pose], keep = JSON.stringify(M), t = o.t; o.tune && o.tune(M, L); J = solvePose(spec, t); o.after && o.after(J);
    b.setLevels(Object.fromEntries(GROUPS.map(g => [g, spec.main.includes(g) ? 1 : spec.helping.includes(g) ? 0.35 : 0]))); b.setPose(J, {...LungeBody.hands(spec), ...handOpts(spec, t), rom: JOINT_LIMITS[o.kind || 'male'], ...(o.opts || {})}); b.setGear(gearShapes(spec, J, t));
    const old = JSON.parse(keep); for (const k in M) delete M[k]; Object.assign(M, old);
  }
  b.setCamera({az: o.az, el: o.el, fov: 20, target: o.target, dist: o.dist}); b.setTime && b.setTime(0); b.draw();
  const url = c.toDataURL('image/png');
  // where joints land on the picture, 0..1
  const a = o.az * Math.PI / 180, e = o.el * Math.PI / 180, F = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], X = [Math.cos(a), 0, -Math.sin(a)], Y = [X[1] * F[2] - X[2] * F[1], X[2] * F[0] - X[0] * F[2], X[0] * F[1] - X[1] * F[0]], eye = VEC.add(o.target, F, -o.dist), T = Math.tan(10 * Math.PI / 180);
  const at = p => { if (!p) return null; const d = VEC.sub(p, eye), z = VEC.dot(d, F); return [0.5 + VEC.dot(d, X) / z / T / 2 * o.h / o.w, 0.5 - VEC.dot(d, Y) / z / T / 2].map(v => +v.toFixed(4)); };
  const pts = {p: at(J.p), neck: at(J.neck), head: at(J.head || J.neck)}; J.side.forEach((s, i) => { for (const k of ['sh', 'elbow', 'hand', 'hip', 'knee', 'foot', 'toe']) pts[k + i] = at(s[k]); }); if (o.marks) for (const k in o.marks) pts[k] = at(o.marks[k]);
  b.destroy(); return {url, pts, J: JSON.parse(JSON.stringify(J))};
}
