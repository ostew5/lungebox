'use strict';
/* Bar speed, two ways: from the camera and from echoes of a tone. An experiment, in dev builds only (ui/ui-bar.js). Pure maths, no AI.

   Both end in the same place, a speed over time, and the same code then finds the set in it: the longest run of movements that are about the same
   size, one after another. Whoever is doing that is taken to be the lifter, so nothing here looks for a person or a barbell.

   Camera: each small grey picture is cut into blocks, and each block's movement since the last picture is measured (Lucas-Kanade). Blocks that go
   back and forth in a rhythm, in any direction, are kept, and added up into one speed. So the phone can be anywhere that sees movement, or ride on what moves.
   Echo: the phone plays five steady tones, too high for most people to hear. Sound bouncing off something moving comes back at a slightly different
   pitch, lower when it moves away. The average shift is its speed along the line to the phone.

   Every weight travels the same distance each rep, so how long a rep takes to go up says how fast it was, with nothing to calibrate. */
const BAR = { // CHOICE, all of them
  W: 96, H: 128, block: 12, hz: 20,          // the pictures looked at, and how many speeds a second are kept
  tones: [19000, 19400, 19800, 20200, 20600], iq: 400, // the tones, and how many numbers a second are kept of each
  lag: [1.1, 7], least: 3, like: [0.6, 1.6], gap: 9,   // a rep with its way down takes this many seconds; reps that make a set; how alike in size; the longest wait between two
};

/* ---------- camera ---------- */
const halved = (a, w, h) => { const W = w >> 1, H = h >> 1, o = new Float32Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = 2 * y * w + 2 * x; o[y * W + x] = (a[i] + a[i + 1] + a[i + w] + a[i + w + 1]) / 4; } return o; };
/** Movement of one block from a to b, starting from a guess. {x, y, ok}: ok false where there is nothing to hold on to. */
function blockMove(a, b, w, h, bx, by, n, gx, gy) {
  let xx = 0, xy = 0, yy = 0;
  const x0 = Math.max(1, bx), y0 = Math.max(1, by), x1 = Math.min(w - 2, bx + n - 1), y1 = Math.min(h - 2, by + n - 1);
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { const i = y * w + x, dx = (a[i + 1] - a[i - 1]) / 2, dy = (a[i + w] - a[i - w]) / 2; xx += dx * dx; xy += dx * dy; yy += dy * dy; }
  const soft = n * n * 1.5; // flat or noisy blocks stay near the guess instead of jumping
  xx += soft; yy += soft;
  const det = xx * yy - xy * xy;
  let u = gx, v = gy;
  for (let k = 0; k < 4; k++) {
    let p = 0, q = 0;
    for (let y = y0; y <= y1; y++) { let Y = y + v; Y = Y < 0 ? 0 : Y > h - 1.001 ? h - 1.001 : Y; const j = Y | 0, fy = Y - j;
      for (let x = x0; x <= x1; x++) {
        let X = x + u; X = X < 0 ? 0 : X > w - 1.001 ? w - 1.001 : X;
        const i = y * w + x, l = X | 0, fx = X - l, m = j * w + l, s = (b[m] * (1 - fx) + b[m + 1] * fx) * (1 - fy) + (b[m + w] * (1 - fx) + b[m + w + 1] * fx) * fy, e = a[i] - s;
        p += e * (a[i + 1] - a[i - 1]) / 2; q += e * (a[i + w] - a[i - w]) / 2;
      } }
    const du = (yy * p - xy * q) / det, dv = (xx * q - xy * p) / det;
    u += du; v += dv;
    if (Math.abs(du) + Math.abs(dv) < 0.02) break;
  }
  const most = n * 0.6;
  return {x: Math.max(-most, Math.min(most, u)), y: Math.max(-most, Math.min(most, v)), ok: yy > soft * 6, okx: xx > soft * 6};
}
/** Takes grey pictures one at a time, {t in seconds, px: W x H bytes}, and keeps how fast each block moved, in picture heights a second: every block's speed up, then every block's speed to the right. */
function barWatcher() {
  const {W, H, block: n} = BAR, cols = W / n | 0, rows = H / n | 0, times = [], speeds = [];
  let last = null;
  return {cols, rows, times, speeds,
    add(t, px) {
      let mean = 0; for (const x of px) mean += x; const gain = 100 / Math.max(20, mean / px.length); // a phone brightens and darkens its picture as it goes, which would look like movement
      const a = Float32Array.from(px, x => x * gain), one = halved(a, W, H), two = halved(one, W >> 1, H >> 1), now = {t, a, one, two};
      if (last && t > last.t) {
        const v = new Float32Array(2 * cols * rows), dt = t - last.t;
        // Coarse first, so a fast bar isn't lost between two pictures. Each coarse block covers a 4th of the detail, over a wider patch.
        for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
          const x = c * n, y = r * n, far = blockMove(last.two, two, W >> 2, H >> 2, (x >> 2) - 2, (y >> 2) - 2, (n >> 2) + 4, 0, 0), mid = blockMove(last.one, one, W >> 1, H >> 1, (x >> 1) - 1, (y >> 1) - 1, (n >> 1) + 2, far.x * 2, far.y * 2), near = blockMove(last.a, a, W, H, x, y, n, mid.x * 2, mid.y * 2);
          v[r * cols + c] = near.ok ? -near.y / H / dt : 0; v[(rows + r) * cols + c] = near.okx ? near.x / H / dt : 0;
        }
        times.push((t + last.t) / 2); speeds.push(v);
      }
      last = now;
    }};
}
/** Evenly spaced values from readings at uneven times. */
function evenly(times, get, from, to, hz = BAR.hz) {
  const n = Math.max(0, Math.floor((to - from) * hz)), out = new Float32Array(n);
  for (let i = 0, k = 0; i < n; i++) { const t = from + i / hz; while (k < times.length - 2 && times[k + 1] < t) k++; const a = times[k], b = times[k + 1], f = b > a ? Math.max(0, Math.min(1, (t - a) / (b - a))) : 0; out[i] = get(k) * (1 - f) + (k + 1 < times.length ? get(k + 1) : 0) * f; }
  return out;
}
function smoothSpeed(v, r) { const o = new Float32Array(v.length); for (let i = 0; i < v.length; i++) { let s = 0, w = 0; for (let k = -r; k <= r; k++) if (i + k >= 0 && i + k < v.length) { const q = r + 1 - Math.abs(k); s += q * v[i + k]; w += q; } o[i] = s / w; } return o; }
/** How much a speed repeats itself around each moment, 0 to 1: the best match with itself one rep later, in windows of about two reps. */
function rhythmOf(v, hz = BAR.hz) {
  const win = Math.round(6 * hz), hop = hz, out = [];
  for (let s = 0; s + win <= v.length; s += hop) {
    let best = 0, dipped = false;
    for (let lag = Math.round(0.5 * hz); lag <= BAR.lag[1] * hz && s + win + lag <= v.length; lag += 2) {
      let ab = 0, aa = 1e-9, bb = 1e-9;
      for (let i = s; i < s + win; i++) { const a = v[i], b = v[i + lag]; ab += a * b; aa += a * a; bb += b * b; }
      const c = ab / Math.sqrt(aa * bb); if (c < 0) dipped = true;
      if (dipped && lag >= BAR.lag[0] * hz && c > best) best = c; // it has to go the other way in between, or anything slow would match itself
    }
    out.push(best);
  }
  return out;
}
/** One speed from everything in the picture that shares the strongest rhythm, whichever way it goes. Something coming at the lens spreads out, so its left side goes left as its right side
 *  goes right: parts that move exactly against the rest are turned round and count too. way: 'up' if that is up in the picture and the phone is still, otherwise which half is the lift isn't
 *  known from this. blocks: where it was seen. rides: most of the picture moved as one, so it's the phone that moved. */
function sharedSpeed(w) {
  const {times, speeds, cols, rows} = w, none = {v: new Float32Array(0), from: 0, blocks: [], way: 'up', rides: false};
  if (times.length < 20) return none;
  const from = times[0], to = times[times.length - 1], B = cols * rows, all = [], size = v => { let e = 0; for (const x of v) e += x * x; return Math.sqrt(e); };
  for (let c = 0; c < 2 * B; c++) { // every block twice: up, then sideways
    const v = smoothSpeed(evenly(times, k => speeds[k][c], from, to), 2), r = rhythmOf(v); let score = 0;
    r.forEach((q, i) => { let e = 0; for (let k = i * BAR.hz; k < (i + 6) * BAR.hz; k++) e += v[k] * v[k]; score += Math.max(0, q - 0.4) * Math.sqrt(e); });
    all.push({b: c % B, up: c < B, v, score, e: size(v)});
  }
  const like = (p, q) => { let ab = 0, aa = 1e-9, bb = 1e-9; for (let i = 0; i < p.length; i++) { ab += p[i] * q[i]; aa += p[i] * p[i]; bb += q[i] * q[i]; } return ab / Math.sqrt(aa * bb); };
  // Neighbours that move with a block back it up, so a patch of the picture wins over one lucky block.
  let best = null;
  for (const p of all) { if (!p.score) continue; let s = p.score; for (const q of all) if (q !== p && q.score && Math.abs(q.b % cols - p.b % cols) <= 1 && Math.abs((q.b / cols | 0) - (p.b / cols | 0)) <= 2) s += q.score * Math.max(0, Math.abs(like(p.v, q.v)) - 0.3); if (!best || s > best.s) best = {s, p}; }
  if (!best) return none;
  let ref = best.p.v, used = [];
  for (let round = 0; round < 2; round++) {
    const sum = new Float32Array(ref.length); let W = 0; used = [];
    for (const q of all) { const c = like(ref, q.v); if (Math.abs(c) < 0.6) continue; const g = c * Math.abs(c) * q.e; for (let i = 0; i < sum.length; i++) sum[i] += g * q.v[i]; W += Math.abs(g); used.push({...q, c}); }
    if (!W) return none;
    ref = sum.map(x => x / W);
  }
  // Is it mostly up and down, and all one way?
  let up = 0, down = 0, side = 0; for (const q of used) { const g = q.c * q.c * q.e; if (!q.up) side += g; else if (q.c > 0) up += g; else down += g; }
  if (down > up) { ref = ref.map(x => -x); [up, down] = [down, up]; }
  const blocks = [...new Set(used.map(q => q.b))], alive = new Set(all.filter(q => q.e > 0.02 * best.p.e).map(q => q.b)).size, rides = blocks.length > 0.7 * B && blocks.length > 0.7 * alive;
  return {v: ref, from, blocks, rides, way: !rides && up > 1.5 * (side + down) ? 'up' : 'either'};
}
/** Which half is the lift, when the picture can't say: the one that slows down more as the set goes on. */
function liftHalf(eye) {
  if (!eye || eye.way === 'up') return eye;
  const back = {...eye, v: eye.v.map(x => -x)}, tires = e => { const r = repsIn(e), mid = l => l.map(x => x.secs).sort((a, b) => a - b)[l.length >> 1]; return r.length < BAR.least ? -9 : mid(r.slice(-3)) / mid(r.slice(0, 3)); }; // the middle of three, as one odd rep is often the phone being picked up
  return tires(back) > tires(eye) ? back : eye;
}

/* ---------- echo ---------- */
/** Speed from the tones. iq = for each moment, each tone's two numbers in turn, BAR.iq moments a second. Away from the phone is up. In metres a second along the line to the phone. */
function echoSpeed(iq, tones = BAR.tones) {
  const K = tones.length, n = Math.floor(iq.length / 2 / K), N = 128, hop = BAR.iq / BAR.hz, win = Float32Array.from({length: N}, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N)), rows = [], count = Math.max(0, Math.floor((n - N) / hop) + 1);
  const re = new Float32Array(N), im = new Float32Array(N), P = [];
  for (let s = 0; s < count; s++) {
    const p = new Float32Array(N * K);
    for (let k = 0; k < K; k++) {
      let mr = 0, mi = 0; const at = i => 2 * ((s * hop + i) * K + k);
      for (let i = 0; i < N; i++) { mr += iq[at(i)]; mi += iq[at(i) + 1]; }
      mr /= N; mi /= N; // what doesn't move: the tone straight from the speaker, and the walls
      for (let i = 0; i < N; i++) { re[i] = (iq[at(i)] - mr) * win[i]; im[i] = (iq[at(i) + 1] - mi) * win[i]; }
      barFft(re, im); for (let i = 0; i < N; i++) p[k * N + i] = re[i] * re[i] + im[i] * im[i];
    }
    P.push(p);
  }
  // The steady noise in each tone and pitch is its quiet level over the recording.
  const quiet = new Float32Array(N * K); for (let j = 0; j < N * K; j++) { const c = P.map(p => p[j]).sort((a, b) => a - b); quiet[j] = c[c.length * 0.2 | 0] || 0; }
  let most = []; const sums = P.map(p => { let e = 0, m = 0; for (let k = 0; k < K; k++) for (let i = 0; i < N; i++) { const f = (i < N / 2 ? i : i - N) * BAR.iq / N; if (Math.abs(f) < 9 || Math.abs(f) > 150) continue; const q = Math.max(0, p[k * N + i] - 3 * quiet[k * N + i]); e += q; m -= q * f * 343 / 2 / tones[k]; } most.push(e); return [e, m]; });
  most = most.sort((a, b) => a - b)[most.length * 0.9 | 0] || 1;
  return {v: smoothSpeed(Float32Array.from(sums, ([e, m]) => m / (e + 0.03 * most + 1e-12)), 2), from: N / 2 / BAR.iq};
}
function barFft(re, im) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; } }
  for (let len = 2; len <= n; len <<= 1) { const a = -2 * Math.PI / len; for (let i = 0; i < n; i += len) for (let k = 0; k < len / 2; k++) { const c = Math.cos(a * k), s = Math.sin(a * k), p = i + k, q = p + len / 2, x = re[q] * c - im[q] * s, y = re[q] * s + im[q] * c; re[q] = re[p] - x; im[q] = im[p] - y; re[p] += x; im[p] += y; } }
}

/** What the recorder keeps (4,800 pairs a second around 19.8 kHz) as the five tones echoSpeed wants. Twelve at a time is exactly long enough for each tone to cancel the others. */
function tonesIn(bytes, tones = BAR.tones) {
  const d = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), N = 12, n = Math.floor(bytes.byteLength / 4 / N), K = tones.length, out = new Float32Array(n * K * 2);
  const turn = tones.map(f => Array.from({length: N}, (_, i) => { const p = -2 * Math.PI * (f - 19800) * i / 4800; return [Math.cos(p), Math.sin(p)]; })); // each tone also fits whole turns into twelve
  for (let m = 0; m < n; m++) for (let k = 0; k < K; k++) { let x = 0, y = 0; for (let i = 0; i < N; i++) { const o = 4 * (m * N + i), a = d.getInt16(o, true), b = d.getInt16(o + 2, true), [c, s] = turn[k][i]; x += a * c - b * s; y += a * s + b * c; } out[2 * (m * K + k)] = x / N / 32768; out[2 * (m * K + k) + 1] = y / N / 32768; }
  return out;
}

/* ---------- the set ---------- */
/** The reps in a speed: [{a, b: when it went up and stopped, secs: how long the middle of the way up took, size}]. */
function repsIn({v, from}, hz = BAR.hz) {
  const pos = new Float32Array(v.length + 1); for (let i = 0; i < v.length; i++) pos[i + 1] = pos[i] + v[i] / hz;
  const swings = need => { // every rise and fall bigger than need
    const turns = []; let lo = 0, hi = 0, dir = 0;
    for (let i = 1; i < pos.length; i++) {
      if (pos[i] > pos[hi]) hi = i; if (pos[i] < pos[lo]) lo = i;
      if (dir >= 0 && pos[hi] - pos[i] > need) { turns.push([hi, 1]); dir = -1; lo = i; hi = i; } else if (dir <= 0 && pos[i] - pos[lo] > need) { turns.push([lo, -1]); dir = 1; hi = i; lo = i; }
    }
    turns.push(dir > 0 ? [hi, 1] : [lo, -1]);
    return turns;
  };
  const range = pos.reduce((m, p) => [Math.min(m[0], p), Math.max(m[1], p)], [Infinity, -Infinity]), all = range[1] - range[0];
  let best = [];
  // How big a rep is isn't known, so several sizes are tried and the longest run of alike ones wins.
  for (let need = all * 0.5; need > all * 0.04; need *= 0.75) {
    const turns = swings(need), ups = [];
    for (let i = 1; i < turns.length; i++) if (turns[i][1] > 0 && turns[i - 1][1] < 0) ups.push({a: turns[i - 1][0], b: turns[i][0], size: pos[turns[i][0]] - pos[turns[i - 1][0]], back: i + 1 < turns.length ? pos[turns[i][0]] - pos[turns[i + 1][0]] : null});
    for (let i = 0; i < ups.length; i++) {
      const run = [ups[i]];
      for (let j = i + 1; j < ups.length; j++) { const mid = run.map(u => u.size).sort((p, q) => p - q)[run.length >> 1], r = ups[j].size / mid; if (r < BAR.like[0] || (ups[j].a - run[run.length - 1].b) / hz > BAR.gap) break;
        if (r > BAR.like[1]) { // the last rep can run on into walking off or picking the phone up. It counts, up to its usual size, if the way down before it was a normal one
          const fell = run[run.length - 1].back / mid; if (fell > BAR.like[0] && fell < BAR.like[1]) { let b = ups[j].a; while (b < ups[j].b && pos[b] < pos[ups[j].a] + mid) b++; run.push({...ups[j], b, size: pos[b] - pos[ups[j].a]}); }
          break;
        }
        run.push(ups[j]); }
      const worth = r => r.reduce((s, u) => s + Math.sqrt(u.size), 0);
      if (run.length < BAR.least || (run[run.length - 1].a - run[0].a) / hz / (run.length - 1) < BAR.lag[0]) continue; // too quick for a weight: a shaking picture, or a fan
      if (worth(run) > worth(best)) best = run;
    }
  }
  /** Without the wait before or after it. Standing still for over a second and a half isn't part of a rep, even a slow one. */
  const tight = u => {
    let most = 0; for (let i = u.a; i < u.b; i++) most = Math.max(most, v[i]);
    const parts = []; let a = -1, still = 0;
    for (let i = u.a; i <= u.b; i++) { if (i < u.b && v[i] > 0.1 * most) { if (a < 0) a = i; still = 0; } else if (a >= 0 && (++still > 1.5 * hz || i === u.b)) { parts.push([a, i - still + 1]); a = -1; still = 0; } }
    if (!parts.length) return u;
    const [p, q] = parts.reduce((m, x) => (pos[x[1]] - pos[x[0]] > pos[m[1]] - pos[m[0]] ? x : m)); return {...u, a: p, b: q, size: pos[q] - pos[p]};
  };
  const took = best.map(tight); if (took.length > BAR.least && took[0].b - took[0].a > 2 * (took[1].b - took[1].a)) took.shift(); // the phone being put down. A first rep is never the slowest
  return took.map(u => { // waiting at the top and bottom doesn't count, so it's timed over the middle 80%, from when it last left the bottom
    const at = f => { const y = pos[u.a] + f * u.size; let i = f < 0.5 ? u.b - 1 : u.a; if (f < 0.5) while (i > u.a && pos[i] > y) i--; else while (i < u.b && pos[i + 1] < y) i++; return i + (y - pos[i]) / (pos[i + 1] - pos[i] || 1); };
    const p = at(0.1), q = at(0.9); return {a: from + u.a / hz, b: from + u.b / hz, secs: (q - p) / hz, size: u.size};
  });
}
/** How much slower the last rep was than the quickest, 0 to 1. */
const slowedBy = reps => (reps.length < BAR.least ? null : 1 - Math.min(...reps.map(r => r.secs)) / reps[reps.length - 1].secs);
/** Both answers side by side. The echo can't tell up from down when the phone is above the bar, so the camera settles it. */
/** turned: the person said the camera timed the wrong half. */
function compareBar(eye, ear, turned = false) {
  eye = liftHalf(eye); if (eye && turned) eye = {...eye, v: eye.v.map(x => -x)};
  const seen = eye ? repsIn(eye) : []; let heard = ear ? repsIn(ear) : [], flipped = false;
  if (eye && ear && seen.length) {
    const at = t => ear.v[Math.round((t - ear.from) * BAR.hz)] || 0; let c = 0;
    eye.v.forEach((x, i) => { const t = eye.from + i / BAR.hz; if (t >= seen[0].a && t <= seen[seen.length - 1].b) c += x * at(t); });
    if (c < 0) { flipped = true; ear = {...ear, v: ear.v.map(x => -x)}; heard = repsIn(ear); }
  }
  // The same rep is one that overlaps.
  const pairs = seen.map(s => [s, heard.find(h => Math.min(h.b, s.b) - Math.max(h.a, s.a) > 0.4 * Math.min(h.b - h.a, s.b - s.a)) || null]), both = pairs.filter(p => p[1]);
  return {seen, heard, pairs, flipped, eye, ear, apart: both.length ? both.reduce((s, [p, q]) => s + Math.abs(p.secs - q.secs), 0) / both.length : null};
}
if (typeof module !== 'undefined') module.exports = {BAR, barWatcher, sharedSpeed, echoSpeed, tonesIn, repsIn, liftHalf, slowedBy, compareBar, rhythmOf};
