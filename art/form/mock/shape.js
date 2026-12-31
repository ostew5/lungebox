/* Gives the app's figure other bone lengths, for the mock-ups. want: metres between joint middles. Vertices follow their own bones. */
function reshapeBody(D, d, P, bone, weight, n, want) {
  const B = D.bones, J = d.joints.map(j => j.slice()), id = b => B.indexOf(b), sub = (a, b) => a.map((x, i) => x - b[i]), len = a => Math.hypot(...a), N = J.map(j => j.slice());
  const mid = id('hips'), y0 = J[id('thighL')][1], yS = J[id('uarmL')][1], kT = want.trunk / (yS - y0), kS = want.shoulder / J[id('uarmL')][0], kH = (want.hip || J[id('thighL')][0]) / J[id('thighL')][0];
  const leg = {}, S = {}; // S[bone] = {at, ax, l}: stretched along ax by l from its joint
  const kid = (b, p) => sub(J[id(b)], J[id(p)]);
  const segs = {thigh: ['thigh', 'shin'], shin: ['shin', 'foot'], uarm: ['uarm', 'fore'], fore: ['fore', 'hand']}, r = {};
  for (const s of ['L', 'R']) for (const k in segs) { const [a, b] = segs[k].map(x => x + s), v = kid(b, a); r[k + s] = {ax: v.map(x => x / len(v)), l: want[k] / len(v)}; }
  const trunk = p => [p[0] * (kH + (kS - kH) * Math.max(0, Math.min(1, (p[1] - y0 - 0.1) / (yS - y0 - 0.15)))), p[1] < y0 ? p[1] : p[1] < yS ? y0 + (p[1] - y0) * kT : y0 + (yS - y0) * kT + p[1] - yS, p[2]];
  const map = B.map(() => null), T = ['hips', 'spine1', 'chest'];
  const along = (p, a, na, q) => { const e = sub(p, a), h = e[0] * q.ax[0] + e[1] * q.ax[1] + e[2] * q.ax[2]; return na.map((x, i) => x + e[i] + q.ax[i] * h * (q.l - 1)); };
  T.forEach(b => { map[id(b)] = trunk; });
  const top = trunk([0, yS, 0])[1] - yS; for (const b of ['neck', 'head']) map[id(b)] = p => [p[0], p[1] + top, p[2]];
  for (const s of ['L', 'R']) {
    const shift = (a, na) => p => p.map((x, i) => x + na[i] - a[i]), J_ = b => J[id(b + s)];
    const sh = trunk(J_('uarm')); sh[0] = J_('uarm')[0] * kS; map[id('clav' + s)] = map[id('scap' + s)] = trunk;
    const ua = r['uarm' + s], fa = r['fore' + s], th = r['thigh' + s], sn = r['shin' + s], el = along(J_('fore'), J_('uarm'), sh, ua), wr = along(J_('hand'), J_('fore'), el, fa);
    map[id('uarm' + s)] = map[id('uarmT' + s)] = p => along(p, J_('uarm'), sh, ua); map[id('fore' + s)] = map[id('foreT' + s)] = p => along(p, J_('fore'), el, fa);
    for (const b of B) if (b.endsWith(s) && /^(hand|thumb|index|grip)/.test(b)) map[id(b)] = shift(J_('hand'), wr);
    const hp = trunk(J_('thigh')), kn = along(J_('shin'), J_('thigh'), hp, th), an = along(J_('foot'), J_('shin'), kn, sn);
    map[id('thigh' + s)] = map[id('thighT' + s)] = p => along(p, J_('thigh'), hp, th); map[id('shin' + s)] = p => along(p, J_('shin'), kn, sn); map[id('foot' + s)] = map[id('toes' + s)] = shift(J_('foot'), an);
  }
  for (let i = 0; i < P.length / 3; i++) { const p = [P[i * 3], P[i * 3 + 1], P[i * 3 + 2]], o = [0, 0, 0]; let w = 0; for (let c = 0; c < 4; c++) { const q = weight[i * 4 + c]; if (!q) continue; const m = map[bone[i * 4 + c]](p); w += q; for (let x = 0; x < 3; x++) o[x] += m[x] * q; } for (let x = 0; x < 3; x++) P[i * 3 + x] = o[x] / w; }
  const low = map[id('footL')](J[id('footL')])[1] - J[id('footL')][1], up = -low; J.forEach((j, i) => { N[i] = map[i](j); N[i][1] += up; }); for (let i = 1; i < P.length; i += 3) P[i] += up;
  return N;
}
