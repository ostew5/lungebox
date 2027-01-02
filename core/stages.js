'use strict';
/* Light, deep and REM sleep, estimated from how loud the room was. The phone turns sound into ten loudness readings a second (in decibels) and drops the sound; everything here works from those.
   Breathing is steady in deep sleep, uneven in REM, and lost under movement when awake. breathing() measures that for each half minute and stagesOf() turns a night of it into stages, with a small
   network trained by art/sleep on sleep-lab nights (PhysioNet 2018 challenge, Massachusetts General Hospital, ODC-By 1.0)
   and on real sound from a microphone over the bed (PSG-Audio, Korompili et al., CC BY 4.0). How well it did on people it hadn't seen is in art/sleep/README.md. */
const STAGES = ['awake', 'light', 'deep', 'rem'], EPOCH = 300; // readings in half a minute
const FEATURES = 10, MOVED = 5;
const rankOf = (sorted, p) => sorted[Math.min(sorted.length - 1, Math.max(0, Math.floor(p * sorted.length)))];
const sortedNums = a => Float32Array.from(a).sort();
/** loud: decibels, ten a second, NaN where nothing was recorded. Returns {n, x: n rows of FEATURES, clear: how plainly breathing was heard, 0 to 1, for each half minute}. */
function breathing(loud) {
  const N = loud.length, n = Math.floor(N / EPOCH), floor = new Float32Array(n), mid = new Float32Array(n), have = new Uint8Array(n);
  // The quiet level of the room and the usual level, over five minutes, so a fan or a far-off phone cancels out.
  for (let e = 0; e < n; e++) {
    const s = []; let ok = 0;
    for (let i = Math.max(0, (e - 5) * EPOCH); i < Math.min(N, (e + 6) * EPOCH); i += 4) if (loud[i] === loud[i]) s.push(loud[i]);
    for (let i = e * EPOCH; i < (e + 1) * EPOCH; i++) if (loud[i] === loud[i]) ok++;
    const q = sortedNums(s); have[e] = ok > EPOCH * 0.8 && q.length > 50 ? 1 : 0;
    floor[e] = q.length ? rankOf(q, 0.1) : 0; mid[e] = q.length ? rankOf(q, 0.5) : 0;
  }
  // Loudness above the room, lightly smoothed, with bursts cut off so one thump doesn't drown the breaths around it.
  const x = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const e = Math.min(n - 1, Math.floor(i / EPOCH)); if (e < 0) break;
    let s = 0, c = 0; for (let j = Math.max(0, i - 2); j <= Math.min(N - 1, i + 2); j++) if (loud[j] === loud[j]) { s += loud[j]; c++; }
    x[i] = c ? Math.max(-3, Math.min(mid[e] - floor[e] + 12, s / c - floor[e])) : 0;
  }
  /** The strongest repeat between 1.6 and 8 seconds, in the len readings from a: [strength, seconds, how sure it's a rhythm]. */
  const LO = 16, HI = 80, beat = (a, len) => {
    a = Math.max(0, Math.min(N - len, a)); let m = 0; for (let i = a; i < a + len; i++) m += x[i]; m /= len;
    const y = new Float32Array(len); let p = 0;
    for (let i = 0; i < len; i++) { y[i] = x[a + i] - m; p += y[i] * y[i]; }
    if (p < 1e-6) return [0, 0, 0];
    const r = new Float32Array(HI + 2);
    for (let l = 6; l <= HI + 1; l++) { let s = 0; for (let i = l; i < len; i++) s += y[i] * y[i - l]; r[l] = s / p * len / (len - l); }
    let best = 0, at = 0;
    for (let l = LO; l <= HI; l++) if (r[l] > best && r[l] >= r[l - 1] && r[l] >= r[l + 1]) { best = r[l]; at = l; }
    if (!at) return [0, 0, 0];
    // A real rhythm dips before it comes back round. A slow drift in loudness doesn't.
    let dip = best; for (let l = 6; l < at; l++) dip = Math.min(dip, r[l]);
    // Between the readings, by fitting a curve through the top three.
    const a1 = r[at - 1], c1 = r[at + 1], d = a1 - 2 * best + c1; return [Math.min(1, best), (at + (d < 0 ? 0.5 * (a1 - c1) / d : 0)) / 10, Math.min(1, best, best - dip)];
  };
  const strong = new Float32Array(n), sure = new Float32Array(n), period = new Float32Array(n), small = [];
  for (let e = 0; e < n; e++) { const [s, t, c] = have[e] ? beat(e * EPOCH - 150, 600) : [0, 0, 0]; strong[e] = s; sure[e] = c; period[e] = t; small.push(have[e] ? [0, 1, 2].map(j => beat(e * EPOCH + j * 100 - 50, 200)) : []); }
  const usual = (q => (q.length ? rankOf(q, 0.5) : 4))(sortedNums(period.filter((t, e) => strong[e] > 0.3)));
  // Breathing in and out can each be heard, so the beat may be half a breath one minute and a whole one the next.
  const fold = t => { let v = Math.log(t / usual); while (v > 0.45) v -= Math.LN2; while (v < -0.45) v += Math.LN2; return v; };
  const out = new Float32Array(n * FEATURES), clear = new Float32Array(n), rise = new Float32Array(n), burst = new Float32Array(n), uneven = new Float32Array(n);
  for (let e = 0; e < n; e++) {
    if (!have[e]) continue;
    let s = 0, b = 0; const tops = [];
    for (let i = e * EPOCH; i < (e + 1) * EPOCH; i++) { s += x[i]; if (loud[i] > mid[e] + 12) b++; }
    for (let i = e * EPOCH; i < (e + 1) * EPOCH; i += 30) { let m = -99; for (let j = i; j < Math.min(N, i + 40); j++) m = Math.max(m, x[j]); tops.push(m); }
    const t = tops.reduce((a, v) => a + v, 0) / tops.length;
    rise[e] = s / EPOCH; burst[e] = b / EPOCH; uneven[e] = Math.sqrt(tops.reduce((a, v) => a + (v - t) ** 2, 0) / tops.length);
  }
  const level = (q => (q.length ? rankOf(q, 0.5) : 0))(sortedNums(rise.filter((v, e) => have[e])));
  for (let e = 0; e < n; e++) {
    if (!have[e]) continue;
    // How much the breath length changes from one 20 seconds to the next, over this epoch and over five minutes.
    const spread = k => { const v = []; for (let j = Math.max(0, e - k); j <= Math.min(n - 1, e + k); j++) for (const [s, t] of small[j]) if (s > 0.25) v.push(fold(t)); if (v.length < 2) return 0.35; const m = v.reduce((a, b) => a + b, 0) / v.length; return Math.sqrt(v.reduce((a, b) => a + (b - m) ** 2, 0) / v.length); };
    const o = e * FEATURES, near = small[e].length ? small[e].reduce((a, [s]) => a + s, 0) / 3 : 0;
    clear[e] = sure[e];
    out.set([strong[e] * 2 - 1, near * 2 - 1, period[e] ? fold(period[e]) * 5 : 0, spread(1) * 6 - 1, spread(5) * 6 - 1, (rise[e] - level) / 3, uneven[e] / 2 - 1, Math.min(1, burst[e] * 5) * 2, Math.min(e / 960, 1.5), 1], o);
  }
  // The loudness itself, five readings a second, on a scale the network can use.
  const wave = new Int8Array(n * EPOCH / 2);
  for (let e = 0; e < n; e++) if (have[e]) for (let i = 0; i < EPOCH / 2; i++) { const j = e * EPOCH + i * 2; wave[e * EPOCH / 2 + i] = Math.max(-127, Math.min(127, Math.round(((x[j] + x[j + 1]) / 2 - level) * 8))); }
  return {n, x: out, clear, have, wave};
}

/** How much the person moved in each half minute, from a phone that lies on the bed: n rows of MOVED, or null without it. moves: x, y, z ten times a second, in thousandths of a metre per second squared.
 *  Only whether it moved in a second counts, not how hard, so a soft mattress, a wrist and a belt round the chest all say much the same. */
function movedOf(moves, n) {
  const secs = Math.floor(moves.length / 30), f = new Float32Array(n), had = new Float32Array(n), s = new Float32Array(secs).fill(-1);
  for (let t = 0; t < secs; t++) {
    let top = 0, blank = 0;
    for (let a = 0; a < 3; a++) { let m = 0, v = 0; for (let i = 0; i < 10; i++) m += moves[(t * 10 + i) * 3 + a]; m /= 10; for (let i = 0; i < 10; i++) v += (moves[(t * 10 + i) * 3 + a] - m) ** 2; top = Math.max(top, v / 10); }
    for (let i = 0; i < 10; i++) { const j = (t * 10 + i) * 3; if (!moves[j] && !moves[j + 1] && !moves[j + 2]) blank++; }
    if (!blank) s[t] = Math.sqrt(top);
  }
  const q = sortedNums(s.filter(v => v >= 0)); if (q.length < secs / 2 || q.length < 3600) return null;
  // The sensor's own hiss sets how small a movement can be told from none.
  const least = Math.max(8, rankOf(q, 0.5) * 3.5);
  for (let e = 0; e < n; e++) for (let t = e * 30; t < Math.min(secs, e * 30 + 30); t++) { if (s[t] >= 0) had[e]++; if (s[t] > least) f[e] += 1 / 30; }
  // Nobody lies still all night: a phone on a table feels nothing.
  if (f.filter(v => v > 0).length < n * 0.02) return null;
  const o = new Float32Array(n * MOVED), sum = new Float64Array(n + 1); for (let e = 0; e < n; e++) sum[e + 1] = sum[e] + f[e];
  for (let e = 0, k = 40; e < n; e++) { k = f[e] > 0 ? 0 : k + 1; o[e * MOVED + 2] = Math.tanh(k / 20); }
  for (let e = n - 1, k = 40; e >= 0; e--) { k = f[e] > 0 ? 0 : k + 1; o[e * MOVED + 3] = Math.tanh(k / 20); }
  for (let e = 0; e < n; e++) {
    if (had[e] < 15) { o.fill(0, e * MOVED, e * MOVED + MOVED); continue; }
    const a = Math.max(0, e - 5), b = Math.min(n, e + 6); o[e * MOVED] = Math.min(1, f[e] * 4) * 2; o[e * MOVED + 1] = Math.min(1, 5 * (sum[b] - sum[a]) / (b - a)) * 2; o[e * MOVED + 4] = 1;
  }
  return o;
}

/* ---------- the network ----------
   Three small filters look at each half minute of loudness, then two layers read the whole night forwards and backwards, so what came before and after counts too. STAGE_NET (core/stages-net.js) is written by art/sleep/train.py. */
const netOf = raw => Object.fromEntries(Object.entries(raw).map(([k, {shape, by, w}]) => { const b = atob(w), a = new Float32Array(b.length); for (let i = 0; i < a.length; i++) a[i] = (b.charCodeAt(i) << 24 >> 24) * by; return [k, {shape, a}]; }));
function filterOver(x, chans, len, {shape: [out, , size], a}, bias, step, edge) {
  const n = Math.floor((len + 2 * edge - size) / step) + 1, y = new Float32Array(out * n);
  for (let o = 0; o < out; o++) for (let i = 0; i < n; i++) {
    let s = bias[o];
    for (let c = 0; c < chans; c++) for (let k = 0; k < size; k++) { const j = i * step - edge + k; if (j >= 0 && j < len) s += x[c * len + j] * a[(o * chans + c) * size + k]; }
    y[o * n + i] = s > 0 ? s : 0;
  }
  return [y, n];
}
/** One layer over n rows, both ways (a GRU). */
function readBothWays(net, name, x, n, size) {
  const H = net[`${name}.bias_ih_l0`].shape[0] / 3, y = new Float32Array(n * 2 * H), sig = v => 1 / (1 + Math.exp(-v));
  for (const back of [0, 1]) {
    const q = back ? '_reverse' : '', wi = net[`${name}.weight_ih_l0${q}`].a, wh = net[`${name}.weight_hh_l0${q}`].a, bi = net[`${name}.bias_ih_l0${q}`].a, bh = net[`${name}.bias_hh_l0${q}`].a;
    let h = new Float32Array(H), next = new Float32Array(H); const i3 = new Float32Array(3 * H), h3 = new Float32Array(3 * H);
    for (let t = 0; t < n; t++) {
      const e = back ? n - 1 - t : t;
      for (let r = 0; r < 3 * H; r++) { let s = bi[r], u = bh[r]; for (let c = 0; c < size; c++) s += wi[r * size + c] * x[e * size + c]; for (let c = 0; c < H; c++) u += wh[r * H + c] * h[c]; i3[r] = s; h3[r] = u; }
      for (let j = 0; j < H; j++) { const z = sig(i3[H + j] + h3[H + j]); next[j] = (1 - z) * Math.tanh(i3[2 * H + j] + sig(i3[j] + h3[j]) * h3[2 * H + j]) + z * h[j]; y[e * 2 * H + back * H + j] = next[j]; }
      [h, next] = [next, h];
    }
  }
  return y;
}
/** The chance of each of STAGES in each half minute, n rows of four. heard is what breathing() gave, and moved what movedOf() did. */
function stageChances(raw, {n, x, wave}, moved = null) {
  const net = netOf(raw), W = EPOCH / 2, H = net['f.bias'].shape[0], rows = new Float32Array(n * H), out = new Float32Array(n * 4);
  for (let e = 0; e < n; e++) {
    let y = new Float32Array(W), len = W; for (let i = 0; i < W; i++) y[i] = wave[e * W + i] / 24;
    [y, len] = filterOver(y, 1, len, net['c1.weight'], net['c1.bias'].a, 3, 4);
    [y, len] = filterOver(y, 16, len, net['c2.weight'], net['c2.bias'].a, 2, 3);
    [y, len] = filterOver(y, 24, len, net['c3.weight'], net['c3.bias'].a, 5, 0);
    const w = net['f.weight'].a, size = w.length / H;
    for (let h = 0; h < H; h++) { let s = net['f.bias'].a[h]; for (let i = 0; i < y.length; i++) s += w[h * size + i] * y[i]; for (let i = 0; i < FEATURES; i++) s += w[h * size + y.length + i] * x[e * FEATURES + i]; if (moved) for (let i = 0; i < MOVED; i++) s += w[h * size + y.length + FEATURES + i] * moved[e * MOVED + i]; rows[e * H + h] = s > 0 ? s : 0; }
  }
  const y = readBothWays(net, 'b', readBothWays(net, 'a', rows, n, H), n, 2 * H), w = net['o.weight'].a, b = net['o.bias'].a;
  for (let e = 0; e < n; e++) { const v = [0, 1, 2, 3].map(j => { let s = b[j]; for (let i = 0; i < 2 * H; i++) s += w[j * 2 * H + i] * y[e * 2 * H + i]; return Math.exp(s); }), sum = v[0] + v[1] + v[2] + v[3]; for (let j = 0; j < 4; j++) out[e * 4 + j] = v[j] / sum; }
  return out;
}
