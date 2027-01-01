// Bar speed from the camera and from echoes (core/bar.js), on made-up sets where the truth is known. node test/bar.js [v] prints the numbers.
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
  return {s, eye: B.sharedSpeed(w)};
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
  return {s, eye: B.sharedSpeed(w)};
}
/** What the phone keeps of its five tones with that set going on above it. db: how much quieter the bar's echo is than the tone itself. */
function echoes(seed, {db = -45, walker = false} = {}) {
  const r = rng(seed), s = makeSet(r), K = BAR.tones.length, n = Math.floor(s.end * BAR.iq), iq = new Float32Array(n * K * 2), a = 10 ** (db / 20), ph = BAR.tones.map(() => [r() * 6, r() * 6, r() * 6, r() * 6]), gain = BAR.tones.map(() => 0.2 + 0.8 * r());
  for (let i = 0; i < n; i++) { const t = i / BAR.iq, h = s.at(t) * 0.45, walk = 2.5 + 1.2 * Math.sin(t / 7 * 6.28);
    for (let k = 0; k < K; k++) { let x = 1, y = 0; for (const [j, d, g] of [[0, 1.3 + h, 1], [1, 0.95 + h * 0.5, 0.6], [2, 0.6 + h * 0.15, 0.6], ...(walker ? [[3, walk, 0.5]] : [])]) { const p = -4 * Math.PI * BAR.tones[k] * d / 343 + ph[k][j]; x += a * g * Math.cos(p); y += a * g * Math.sin(p); }
      iq[2 * (i * K + k)] = gain[k] * x + 0.0006 * (r() + r() + r() - 1.5); iq[2 * (i * K + k) + 1] = gain[k] * y + 0.0006 * (r() + r() + r() - 1.5); } }
  return {s, ear: B.echoSpeed(iq)};
}
/** Counted right, and how far off each rep's share of the quickest was. */
function mark(s, reps) { const ok = reps.length === s.truth.length && reps.every((q, i) => Math.min(q.b, s.truth[i].b) > Math.max(q.a, s.truth[i].a)); if (!ok) return {ok, n: reps.length}; const k = reps.reduce((t, q) => t + q.secs, 0) / s.truth.reduce((t, q) => t + q.secs, 0); return {ok, off: reps.reduce((t, q, i) => t + Math.abs(q.secs / k / s.truth[i].secs - 1), 0) / reps.length, n: reps.length}; }
function many(name, f, seeds, need, off) { const m = []; for (let i = 1; i <= seeds; i++) m.push(f(i)); const good = m.filter(x => x.ok), e = good.reduce((t, x) => t + x.off, 0) / (good.length || 1); if (loud) console.log(name.padEnd(34), `${good.length}/${seeds} counted right, ${(e * 100).toFixed(1)}% off`, m.map(x => x.n).join(' ')); if (need !== null) { A(good.length >= need, `${name}: ${good.length} of ${seeds}`); A(e < off, `${name}: ${e}`); } }
const eye = o => i => { const {s, eye} = film(i * 31, o); return mark(s, B.repsIn(B.liftHalf(eye))); }, ear = o => i => { const {s, ear} = echoes(i * 31, o); return mark(s, B.repsIn(ear)); };
// What it has to manage. Someone pacing all set long still beats the echo, and nothing here claims otherwise.
many('camera', eye({}), 2, 2, 0.05); many('camera, 15 a second', eye({fps: 15}), 1, 1, 0.06); many('camera, far away and dim', eye({size: 0.09, noise: 30}), 1, 1, 0.08); many('camera, someone walking past', eye({walker: true}), 1, 1, 0.08); many('camera, another lifter behind', eye({other: true}), 1, 1, 0.08);
for (const how of ['side', 'slant', 'near', 'ride']) many('phone placed: ' + how, i => { const {s, eye} = placed(i * 31, how); if (loud) console.log(how, eye.way, eye.rides, eye.blocks.length); return mark(s, B.repsIn(B.liftHalf(eye))); }, loud ? 4 : 1, loud ? null : 1, 0.1);
many('echo', ear({}), 4, 4, 0.06); if (loud) { many('echo, faint', ear({db: -58}), 4, null); many('echo, someone pacing', ear({walker: true}), 4, null); }
A.equal(B.repsIn({v: Float32Array.from({length: 400}, (_, i) => Math.sin(i / 20 * 2 * Math.PI / 0.7)), from: 0}).length, 0, 'a shake is not a set'); A.equal(B.repsIn({v: Float32Array.from({length: 400}, (_, i) => Math.sin(i / 20 * 2 * Math.PI / 2)), from: 0}).length, 10);
{ const {iq} = {iq: new Float32Array(400 * 10 * 20).map((_, i) => Math.sin(i * 12.9898) * 1e-4)}; A.equal(B.repsIn(B.echoSpeed(iq)).length > 20, false); } // noise doesn't crash it

// ---- the recorder's own maths (BarTest.java): real 48 kHz sound in, the same set out, and a voice left behind
const fs = require('fs'), os = require('os'), path = require('path'), {execFileSync: run} = require('child_process'), R = __dirname + '/../', T = fs.mkdtempSync(path.join(os.tmpdir(), 'bar-'));
if (true) {
  const env = {...process.env}; delete env.JAVA_TOOL_OPTIONS;
  // Only Shift is needed, and it touches nothing of Android's, so it's lifted out to run anywhere.
  const java = fs.readFileSync(R + 'connectors/android/src/app/servings/BarTest.java', 'utf8'), a = java.indexOf('    static final class Shift {'), b = java.indexOf('    // ---- what has been kept');
  fs.writeFileSync(T + '/BarTest.java', `package app.servings; import java.io.*; final class BarTest { static final int RATE = 48000, DOWN = 10, MIDDLE = 19800;\n${java.slice(a, b)}}`);
  run('javac', ['-nowarn', '-d', T, T + '/BarTest.java', R + 'test/android/BarShiftTest.java'], {env, stdio: 'pipe'});
  const shift = s => { fs.writeFileSync(T + '/s', Buffer.from(s.buffer)); const level = +run('java', ['-cp', T, 'app.servings.BarShiftTest', T + '/s', T + '/o'], {env, stdio: ['pipe', 'pipe', 'pipe']}).toString(); return {level, iq: new Uint8Array(fs.readFileSync(T + '/o'))}; };
  const r = rng(5), set = makeSet(r, {n: 5, lead: 2}), N = Math.floor(set.end * 48000 / 2400) * 2400, s = new Int16Array(N), ph = BAR.tones.map(() => [r() * 6, r() * 6, r() * 6]), sz = 10 ** (-45 / 20);
  for (let i = 0; i < N; i++) { const t = i / 48000, h = set.at(t) * 0.45; let v = 0; BAR.tones.forEach((f, k) => { v += 1500 * Math.cos(2 * Math.PI * f * t + ph[k][0]); for (const [j, d, g] of [[1, 1.3 + h, 1], [2, 0.95 + h / 2, 0.6]]) v += 1500 * sz * g * Math.cos(2 * Math.PI * f * (t - 2 * d / 343) + ph[k][j]); }); s[i] = Math.round(v + 3000 * Math.sin(2 * Math.PI * 300 * t) + 40 * (r() - 0.5)); }
  const got = shift(s), m = mark(set, B.repsIn(B.echoSpeed(B.tonesIn(got.iq))));
  if (loud) console.log('through the recorder', m, got.level, 'dB');
  A(m.ok && m.off < 0.08, 'through the recorder: ' + JSON.stringify(m)); A(got.level > 20, 'it hears its tone: ' + got.level);
  const talk = shift(Int16Array.from({length: 48000}, (_, i) => 12000 * Math.sin(2 * Math.PI * 300 * i / 48000) + 9000 * Math.sin(2 * Math.PI * 3000 * i / 48000) + 6000 * Math.sin(2 * Math.PI * 8000 * i / 48000))), v = new Int16Array(talk.iq.buffer.slice(talk.iq.byteOffset + 400));
  A(Math.max(...v.map(Math.abs)) < 12, 'speech is left out: ' + Math.max(...v.map(Math.abs)));
}
fs.rmSync(T, {recursive: true});
console.log('bar ok');
