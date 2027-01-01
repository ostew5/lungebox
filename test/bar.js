// Rep speed from the camera (core/bar.js), on made-up sets where the truth is known. node test/bar.js [v] runs more of them and prints the numbers.
// The real recordings it was tuned on show a person in a gym, so they stay out of the repo.
const A = require('assert'), B = require('../core/bar.js'), {BAR} = B, loud = process.argv[2];
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const ease = u => u * u * u * (10 - 15 * u + 6 * u * u);
/** A set: where the weight is at any time, 0 at the top and -1 at the bottom, with the true time each rep took over its middle 80%. lead: seconds of walking back and setting up first. */
function makeSet(r, {n = 8, lead = 8} = {}) {
  const parts = []; let t = lead; const go = (d, a, b, f = ease) => { parts.push([t, t + d, a, b, f]); t += d; }, truth = [];
  for (let i = 0; i < n; i++) {
    const left = n - 1 - i, secs = 0.45 / ((0.17 + 0.38 * (1 - Math.exp(-left / 4))) * (0.97 + 0.06 * r())), up = u => 0.5 * ease(u) + 0.5 * u;
    go(1 + 0.25 * r(), 0, -1); go(0.1 + 0.1 * r(), -1, -1);
    let p = 0, q = 0; for (let u = 0; u < 1; u += 0.001) { if (up(u) < 0.1) p = u; if (up(u) < 0.9) q = u; }
    truth.push({a: t, b: t + secs, secs: (q - p) * secs}); go(secs, -1, 0, up); go(0.3 + 0.4 * r(), 0, 0);
  }
  const at = s => { for (const [a, b, x, y, f] of parts) if (s >= a && s < b) return x + (y - x) * f((s - a) / (b - a)); return 0; };
  return {at, truth, end: t + 6, lead};
}
/** Smooth random texture, the same wherever it is looked up. */
function texture(r) { const g = Float32Array.from({length: 64 * 64}, () => r()); return (x, y) => { const X = Math.floor(x), Y = Math.floor(y), a = x - X, b = y - Y, q = (i, j) => g[((j % 64) + 64) % 64 * 64 + ((i % 64) + 64) % 64]; return (q(X, Y) * (1 - a) + q(X + 1, Y) * a) * (1 - b) + (q(X, Y + 1) * (1 - a) + q(X + 1, Y + 1) * a) * b; }; }
/** Pictures of someone squatting, with a wall behind, noise, a shaky start as they walk away, and perhaps someone walking past or lifting further back. */
function film(seed, {walker = false, other = false, fps = 30, size = 0.17, noise = 10} = {}) {
  const r = rng(seed), s = makeSet(r), wall = texture(r), body = texture(r), man = texture(r), w = B.barWatcher(), {W, H} = BAR, second = makeSet(rng(seed + 99), {n: 9, lead: 3});
  for (let t = 0; t < s.end; t += 1 / fps * (0.9 + 0.2 * r())) {
    const px = new Uint8Array(W * H), d = s.at(t) * size * H, away = t < s.lead - 3 ? (s.lead - 3 - t) * 14 : t > s.end - 4 ? (t - s.end + 4) * 20 : 0, cx = W * 0.5 + away, top = H * 0.25 - d, px2 = -20 + (t * 23 + seed * 17) % (W + 60), d2 = second.at(t) * 0.07 * H;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 60 + 90 * wall(x / 7, y / 7);
      if (other && Math.abs(x - 14) < 7 && y > 50 - d2 && y < 88) v = 40 + 150 * man(x / 3, (y + d2) / 3);
      if (walker && Math.abs(x - px2) < 9 && y > 30 && y < 120) v = 30 + 170 * man((x - px2) / 4, (y + 2 * Math.sin(t * 6)) / 4);
      if (Math.abs(x - cx) < 14 && y > top && y < H * 0.9) v = 30 + 190 * body((x - cx) / 4, y < H * 0.6 - d / 2 ? (y + d) / 4 : y / 4); // above the hips moves, the feet don't
      if (Math.abs(y - top - 9) < 2.5 && Math.abs(x - cx) < 34) v = 220 - 60 * (Math.abs(x - cx) > 27);                          // the bar
      px[y * W + x] = Math.max(0, Math.min(255, v + noise * (r() + r() - 1)));
    }
    w.add(t, px);
  }
  return {s, set: B.barSet(w, {down: true})};
}
/** The other places a phone goes. side: a weight sliding sideways. near: one coming at the lens from above. ride: the phone is on the seat, so the room moves. slant: something crossing at an angle. */
function placed(seed, how, {noise = 12, fps = 30} = {}) {
  const r = rng(seed), s = makeSet(r), wall = texture(r), body = texture(r), w = B.barWatcher(), {W, H} = BAR;
  for (let t = 0; t < s.end; t += 1 / fps * (0.9 + 0.2 * r())) {
    const px = new Uint8Array(W * H), h = s.at(t) + 1, sh = how === 'ride' ? h * 18 : 0, k = how === 'near' ? 1 / (1 - 0.55 * (1 - h)) : 1, cx = W / 2 + (how === 'side' ? (h - 0.5) * 34 : how === 'slant' ? (h - 0.5) * 24 : 0), cy = H / 2 - (how === 'slant' ? (h - 0.5) * 24 : 0), R = 17 * k, light = how === 'near' ? 1 - 0.25 * (k - 1) : 1, start = t < 4 ? (4 - t) * 25 : t > s.end - 3 ? (t - s.end + 3) * 30 : 0;
    for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
      let v = 50 + 110 * wall((x + sh + start) / 7, (y + start) / 7); // the phone is being put down at the start and picked up at the end
      if (how === 'ride' ? y > 95 : (x - cx) ** 2 + (y - cy) ** 2 < R * R) v = how === 'ride' ? 40 + 120 * body(x / 5, y / 5) : 30 + 190 * body((x - cx) / 4.5 / k, (y - cy) / 4.5 / k);
      px[y * W + x] = Math.max(0, Math.min(255, v * light + noise * (r() + r() - 1)));
    }
    w.add(t, px);
  }
  return {s, set: B.barSet(w, {down: true})};
}
/** Counted right, and how far off each rep's share of the quickest was. */
function mark(s, reps) { const ok = reps.length === s.truth.length && reps.every((q, i) => Math.min(q.b, s.truth[i].b) > Math.max(q.a, s.truth[i].a)); if (!ok) return {ok, n: reps.length}; const k = reps.reduce((t, q) => t + q.secs, 0) / s.truth.reduce((t, q) => t + q.secs, 0); return {ok, off: reps.reduce((t, q, i) => t + Math.abs(q.secs / k / s.truth[i].secs - 1), 0) / reps.length, n: reps.length}; }
function many(name, f, seeds, need, off) { const m = []; for (let i = 1; i <= seeds; i++) m.push(f(i)); const good = m.filter(x => x.ok), e = good.reduce((t, x) => t + x.off, 0) / (good.length || 1); if (loud) console.log(name.padEnd(34), `${good.length}/${seeds} counted right, ${(e * 100).toFixed(1)}% off`, m.map(x => x.n).join(' ')); if (need !== null) { A(good.length >= need, `${name}: ${good.length} of ${seeds}`); A(e < off, `${name}: ${e}`); } }
const eye = o => i => { const {s, set} = film(i * 31, o); return mark(s, set.reps); }, all = loud ? 3 : 1;
many('squat, filmed from in front', eye({}), all, all, 0.1); many('15 a second', eye({fps: 15}), all, all, 0.1); many('far away and dim', eye({size: 0.09, noise: 30}), all, null); many('someone walking past', eye({walker: true}), all, loud ? null : 1, 0.15); many('another lifter behind', eye({other: true}), all, loud ? null : 1, 0.15);
for (const how of ['side', 'slant', 'near', 'ride']) many('phone placed: ' + how, i => { const {s, set} = placed(i * 31, how); return mark(s, set.reps); }, all, loud ? null : 1, 0.15);
const wave = every => B.barRun(Float32Array.from({length: 400}, (_, i) => Math.sin(i / BAR.hz * 2 * Math.PI / every))).ups.length;
A.equal(wave(0.7), 0, 'a shake is not a set'); A(wave(2) >= 9);
{ const r = rng(3), w = B.barWatcher(); for (let t = 0; t < 20; t += 1 / 15) w.add(t, new Uint8Array(BAR.W * BAR.H).map(() => 90 + 30 * r())); A.equal(B.barSet(w).reps.length, 0, 'an empty room has no set'); }
A.deepEqual(B.barSet(B.barWatcher()).reps, []);
A.equal(B.slowedBy([{secs: 1}, {secs: 2}]), null); A.equal(B.slowedBy([{secs: 1}, {secs: 1}, {secs: 2}, {secs: 9, part: true}]), 0.5);
A.deepEqual(['Squat (Barbell)', 'Leg Press', 'Lat Pulldown (Cable)', 'Forearm curl', 'Pullover (Dumbbell)'].map(B.barDown), [true, true, false, false, null]);
// Put down, ridden, knocked, and picked up.
{
  const go = (h, t, secs, g, spin) => { for (let i = 0; i < secs * 4; i++) { t += 0.25; h.add(t, g(i / 4), spin); } return t; }, h = B.barHand();
  let t = go(h, 0, 3, i => [0, 7 + Math.sin(i), 7], 0.5); A(!h.down && h.held, 'in a hand');
  t = go(h, t, 3, () => [0, 9, 3], 0.01); A(h.down, 'put down');
  t = go(h, t, 40, i => [0.4 * Math.sin(3 * i), 9 + 2 * Math.sin(3 * i), 3], 0.3); A(h.down, 'riding on a seat');
  t = go(h, t, 0.5, () => [0, 5, 8], 3); t = go(h, t, 6, () => [0, 6, 7.5], 0.01); A(h.down, 'knocked, and settled');
  t = go(h, t, 2, () => [0, 9, 3], 0.3); A(!h.down, 'picked up');
  t = go(h, t, 1, () => [0, 9, 3], 0.01); t = go(h, t + 60, 1, () => [0, 9, 3], 0.01); A(!h.down, 'time away is not stillness');
  A.deepEqual([B.barDoubt(9, [9, 8, 9, 9]), B.barDoubt(9, [8, 8, 9, 9]), B.barDoubt(9, [0, 0, 9, 9])], [null, [8, 9], [9]]);
  const reps = l => l.map(secs => ({secs})); A.equal(B.barEffort(reps([0.8, 0.8, 0.9, 1.1])), null); A.deepEqual(B.barEffort(reps([0.8, 0.8, 1.4, 5.9])), [9, 9.5, 10]);
}
console.log('bar ok');
