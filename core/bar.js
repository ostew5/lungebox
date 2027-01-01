'use strict';
/* Rep speed from the camera. In dev builds only so far (ui/ui-count.js in a workout, ui/ui-bar.js to test it). Pure maths, no AI.

   Nothing here looks for a person or a weight, and nothing follows a moving thing from picture to picture. A set takes the picture through the same states over and
   over, so each picture is compared with all the others, and the question is only how far along the repeated movement it is. That works for a weight stack in a
   corner, a plate filling the view, a lifter, or a phone that rides on the seat, and it can't drift, since the bottom of every rep looks like the bottom of every other.

   1. Small pictures with the lighting evened out (barWatcher).
   2. The few ways they differ most over the set (barWays), and which of those repeats best (barRun).
   3. The movement laid out straight: each picture's distance from the start of the movement, going only through pictures that look alike (barPath).
   4. Each trip along it is a rep. Trips that end somewhere no other rep goes are the weight being picked up or put back.

   A rep travels the same path each time, so how long the lift takes says how fast it was, with nothing to calibrate.
   Tuned on 16 sets Oliver filmed on 1 January 2027 and on made-up ones (test/bar.js). One gym, one lifter. */
const BAR = { // CHOICE, all of them
  W: 96, H: 128, w: 48, h: 64, hz: 20,   // the pictures that arrive, the size they're compared at, and how many places a second are worked out
  least: 3, quick: 1.1, gap: 12,         // reps that make a set; the fewest seconds from one to the next, on average; the longest wait between two
  like: [0.5, 1.7], part: 0.6,           // how alike in size reps are; below this much of a usual one it was only part of a rep
};

/** Each point against its surroundings, so a lamp coming into view or the camera adjusting itself doesn't look like movement. */
function barPicture(px) {
  const {W, w, h} = BAR, a = new Float32Array(w * h), k = 4, n = 2 * k + 1;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = 2 * y * W + 2 * x; a[y * w + x] = (px[i] + px[i + 1] + px[i + W] + px[i + W + 1]) / 4; }
  const box = s => {
    const t = new Float32Array(w * h), o = new Float32Array(w * h), in1 = (v, m) => (v < 0 ? 0 : v > m ? m : v);
    for (let y = 0; y < h; y++) { let q = 0; for (let x = -k; x <= k; x++) q += s[y * w + in1(x, w - 1)]; for (let x = 0; x < w; x++) { t[y * w + x] = q / n; q += s[y * w + in1(x + k + 1, w - 1)] - s[y * w + in1(x - k, w - 1)]; } }
    for (let x = 0; x < w; x++) { let q = 0; for (let y = -k; y <= k; y++) q += t[in1(y, h - 1) * w + x]; for (let y = 0; y < h; y++) { o[y * w + x] = q / n; q += t[in1(y + k + 1, h - 1) * w + x] - t[in1(y - k, h - 1) * w + x]; } }
    return o;
  };
  const mean = box(a), spread = box(a.map((v, i) => (v - mean[i]) ** 2));
  return Int16Array.from(a, (v, i) => 1000 * (v - mean[i]) / (Math.sqrt(Math.max(0, spread[i])) + 4)); // half the room, as five minutes is 9,000 of them
}
/** Takes grey pictures one at a time: when, in seconds, and W x H bytes. */
function barWatcher() { const times = [], pics = []; return {times, pics, add(t, px) { if (times.length && t <= times[times.length - 1]) return; times.push(t); pics.push(barPicture(px)); }}; }

const barMid = l => [...l].sort((a, b) => a - b)[l.length >> 1];
const barApart = (a, b) => { let s = 0; for (let k = 0; k < a.length; k++) s += (a[k] - b[k]) ** 2; return Math.sqrt(s); };
/** Evenly spaced values from ones at uneven times. */
function barEven(times, vals, from, to, hz) { const n = Math.max(0, Math.floor((to - from) * hz)), o = new Float32Array(n); for (let i = 0, k = 0; i < n; i++) { const t = from + i / hz; while (k < times.length - 2 && times[k + 1] < t) k++; const f = Math.max(0, Math.min(1, (t - times[k]) / (times[k + 1] - times[k] || 1))); o[i] = vals[k] * (1 - f) + vals[k + 1] * f; } return o; }
function barSmooth(v, r) { return Float32Array.from(v, (_, i) => { let s = 0, w = 0; for (let k = -r; k <= r; k++) if (i + k >= 0 && i + k < v.length) { const q = r + 1 - Math.abs(k); s += q * v[i + k]; w += q; } return s / w; }); }

/** The five ways pictures a to b differ most (principal components, found by repeated multiplying), and where every picture is along each. */
function barWays(pics, a, b, start = null) {
  const D = pics[0].length, K = 5, step = Math.max(1, Math.round((b - a) / 250)), rows = []; for (let i = a; i < b; i += step) rows.push(pics[i]);
  const mean = new Float32Array(D); for (const r of rows) for (let j = 0; j < D; j++) mean[j] += r[j] / rows.length;
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5;
  let V = start || Array.from({length: K}, () => Float32Array.from({length: D}, rnd));
  const along = (r, v) => { let c = 0; for (let i = 0; i < D; i++) c += (r[i] - mean[i]) * v[i]; return c; };
  const square = () => { for (let k = 0; k < K; k++) { for (let j = 0; j < k; j++) { let c = 0; for (let i = 0; i < D; i++) c += V[k][i] * V[j][i]; for (let i = 0; i < D; i++) V[k][i] -= c * V[j][i]; } let n = 0; for (const x of V[k]) n += x * x; n = Math.sqrt(n) || 1; for (let i = 0; i < D; i++) V[k][i] /= n; } };
  square();
  for (let it = 0; it < (start ? 6 : 12); it++) { const N = V.map(() => new Float32Array(D)); for (const r of rows) for (let k = 0; k < K; k++) { const c = along(r, V[k]), n = N[k]; for (let i = 0; i < D; i++) n[i] += c * (r[i] - mean[i]); } V = N; square(); }
  return {V, at: pics.map(p => V.map(v => along(p, v)))};
}
/** Every rise and fall bigger than need: [where, 1 at a top or -1 at a bottom]. */
function barTurns(pos, need) {
  const turns = []; let lo = 0, hi = 0, dir = 0;
  for (let i = 1; i < pos.length; i++) { if (pos[i] > pos[hi]) hi = i; if (pos[i] < pos[lo]) lo = i; if (dir >= 0 && pos[hi] - pos[i] > need) { turns.push([hi, 1]); dir = -1; lo = hi = i; } else if (dir <= 0 && pos[i] - pos[lo] > need) { turns.push([lo, -1]); dir = 1; lo = hi = i; } }
  turns.push(dir > 0 ? [hi, 1] : [lo, -1]);
  return turns;
}
const barRises = turns => { const o = []; for (let i = 1; i < turns.length; i++) if (turns[i][1] > 0) o.push({a: turns[i - 1][0], b: turns[i][0], next: i + 1 < turns.length ? turns[i + 1][0] : -1}); return o; };
/** The longest run of rises of about the same size, one after another. same: 0 to 1, how much a run comes back to the same pictures. */
function barRun(pos, same = () => 1, hz = BAR.hz) {
  let lo = Infinity, hi = -Infinity, best = {worth: 0, ups: []}; for (const p of pos) { lo = Math.min(lo, p); hi = Math.max(hi, p); }
  for (let need = (hi - lo) * 0.6; need > (hi - lo) * 0.1; need *= 0.8) { // how big a rep is isn't known, so several sizes are tried
    const ups = barRises(barTurns(pos, need)).map(u => ({...u, size: pos[u.b] - pos[u.a]}));
    for (let i = 0; i < ups.length; i++) {
      const run = [ups[i]];
      for (let j = i + 1; j < ups.length; j++) { const q = ups[j].size / barMid(run.map(u => u.size)); if (q < BAR.like[0] || q > BAR.like[1] || (ups[j].a - run[run.length - 1].b) / hz > BAR.gap) break; run.push(ups[j]); }
      if (run.length < BAR.least || (run[run.length - 1].a - run[0].a) / hz / (run.length - 1) < BAR.quick) continue; // too quick for a weight: a shaking picture, or a fan
      const worth = run.reduce((s, u) => s + Math.sqrt(u.size), 0) * same(run); if (worth > best.worth) best = {worth, ups: run};
    }
  }
  return best;
}
/** How far along the movement each moment is: the shortest way to it from any of the starts, stepping only between pictures that look alike. Something crossing the view makes the same
 *  mark coming and going, so looking at one number can show two swings for one rep. Laid out like this it can't. */
function barPath(P, starts) {
  const n = P.length, K = 7, links = P.map(() => []), D = new Float32Array(n).fill(Infinity), done = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const c = []; for (let j = 0; j < n; j++) if (j !== i) { const d = barApart(P[i], P[j]); if (c.length < K || d < c[c.length - 1][1]) { let k = c.length; while (k && c[k - 1][1] > d) k--; c.splice(k, 0, [j, d]); if (c.length > K) c.pop(); } }
    if (i) c.push([i - 1, barApart(P[i], P[i - 1])]);
    for (const [j, d] of c) { links[i].push([j, d]); links[j].push([i, d]); }
  }
  for (const s of starts) D[s] = 0;
  for (let k = 0; k < n; k++) { let m = -1; for (let i = 0; i < n; i++) if (!done[i] && (m < 0 || D[i] < D[m])) m = i; done[m] = 1; for (const [j, d] of links[m]) if (D[m] + d < D[j]) D[j] = D[m] + d; }
  return D;
}

/** From putting the phone down to picking it up: the longest stretch without the whole picture jumping about. [first, last + 1] */
function barStill({pics}) {
  const n = pics.length, jump = [0], across = BAR.w / 8;
  for (let i = 1; i < n; i++) { const a = pics[i], b = pics[i - 1], tile = new Float32Array(across * BAR.h / 8); for (let j = 0; j < a.length; j++) tile[(j / BAR.w / 8 | 0) * across + (j % BAR.w >> 3)] += Math.abs(a[j] - b[j]) / 64; jump.push(tile.sort()[tile.length / 3 | 0]); } // a third of the picture stays put even when a big plate goes by
  const s = barSmooth(jump, 3), most = 4 * barMid(s) + 50; let a = 0, b = 0;
  for (let i = 0, from = 0; i <= n; i++) if (i === n || s[i] > most) { if (i - from > b - a) { a = from; b = i; } from = i + 1; }
  return [a, b];
}
/** The trips one way along the path that are reps. pic(i): the picture at place i. */
function barLifts(pos, pic, hz = BAR.hz) {
  const usual = barMid(barRun(pos).ups.map(u => u.size)); if (!usual) return [];
  const sized = u => ({...u, size: (pos[u.b] - pos[u.a]) / usual, back: u.next < 0 ? 0 : (pos[u.b] - pos[u.next]) / usual}), ups = barRises(barTurns(pos, usual * 0.3)).map(sized);
  // A wobble while it's held, or a pause half way, isn't another rep: it goes only part of the way down and part of the way up again.
  for (let i = 0; i < ups.length - 1; i++) { const u = ups[i], o = ups[i + 1]; if (u.back < 0.65 && o.size < 0.65 && u.back < 0.65 * u.size && o.size < 0.65 * Math.max(o.back, 0.01)) { ups.splice(i, 2, sized({a: u.a, b: pos[o.b] > pos[u.b] ? o.b : u.b, next: o.next})); i--; } }
  if (ups.length > BAR.least && ups[0].back < 0.6 && ups[1].size > 0.65) ups.shift(); // picking the weight up to start: it isn't let down all the way again
  // The first can start from the rack, and the last can end there. Only the usual distance of it is the rep.
  const first = ups[0], last = ups[ups.length - 1];
  if (first.size > BAR.like[1]) { while (first.a < first.b && pos[first.a] < pos[first.b] - usual) first.a++; first.size = 1; }
  if (last.size > BAR.like[1] && last !== first && !last.back) { let b = last.a; while (b < last.b && pos[b] < pos[last.a] + usual) b++; last.b = b; last.size = 1; }
  // How near each end is to a picture from any other rep: beside how near they usually are, and beside how far a rep goes.
  const near = (p, i) => { let m = Infinity; ups.forEach((o, k) => { if (k !== i) for (let q = o.a; q <= o.b; q += 2) m = Math.min(m, barApart(p, pic(q))); }); return m; };
  const A = ups.map((u, i) => near(pic(u.a), i)), B = ups.map((u, i) => near(pic(u.b), i)), ma = barMid(A), mb = barMid(B), far = barMid(ups.map(u => barApart(pic(u.a), pic(u.b))));
  ups.forEach((u, i) => { u.offA = A[i] / far * (A[i] / ma); u.offB = B[i] / far * (B[i] / mb); });
  // Outwards from a normal one, for as long as they look like reps. A tired set's reps get shorter and shorter, so each is held against the one before.
  const core = ups.findIndex((u, i) => u.size > BAR.part && i >= (ups.length - 1) / 2), keep = [ups[core < 0 ? 0 : core]];
  const fine = (u, by) => u.size >= BAR.like[0] * by.size && (u.a > by.b ? u.a - by.b : by.a - u.b) / hz <= BAR.gap;
  for (let i = ups.indexOf(keep[0]) - 1; i >= 0; i--) { const u = ups[i]; if (fine(u, keep[0])) keep.unshift(u); else if (u.size > BAR.part) break; }
  for (let i = ups.indexOf(keep[keep.length - 1]) + 1; i < ups.length; i++) { const u = ups[i]; if (fine(u, keep[keep.length - 1])) keep.push(u); else if (u.size > BAR.part) break; }
  while (keep.length && (keep[0].offB > 2.5 || keep[0].offA > 5)) keep.shift();
  while (keep.length && keep[keep.length - 1].offB > (keep[keep.length - 1].back >= 0.5 ? 2.5 : 1.2)) keep.pop(); // one that isn't let down again has to end just where the others do
  while (keep.length > BAR.least && keep[0].size < 0.72 * keep[1].size) keep.shift(); // reps get shorter as a set goes on, so a short one before the first is settling in
  return keep.map(u => { // waiting at either end doesn't count, so it's timed over the middle 80%, from when it last left the bottom
    const at = f => { const y = pos[u.a] + f * (pos[u.b] - pos[u.a]); let i = f < 0.5 ? u.b - 1 : u.a; if (f < 0.5) while (i > u.a && pos[i] > y) i--; else while (i < u.b - 1 && pos[i + 1] < y) i++; return i + (y - pos[i]) / (pos[i + 1] - pos[i] || 1); }, p = at(0.1), q = at(0.9);
    return {a: p / hz, b: q / hz, secs: (q - p) / hz, size: u.size, part: u.size < BAR.part};
  });
}
/** The set in what was watched: {reps: [{a, b: when the lift began and ended, secs, size: 1 is usual, part: only part of a rep}], line: the place along the movement over time, sure: how clearly one half is the
 *  lift}. turned: the person said it timed the wrong half. down: whether this exercise begins by lowering, if that's known. */
function barSet(w, {turned = false, down = null} = {}) {
  const {times, pics} = w, none = {reps: [], line: null, sure: 0}; if (pics.length < 40) return none;
  const [a, b] = barStill(w); if (b - a < 40) return none;
  const from = times[a], to = times[b - 1], hz = BAR.hz, at = t => { let i = a; while (i < b - 1 && times[i] < t) i++; return i; }, T = times.slice(a, b);
  let p = a, q = b, best = null, V = null;
  for (let round = 0; round < 3; round++) { // once to find the set, then again on the set alone, so what's around it has no say
    const ways = barWays(pics, p, q, V), C = [0, 1, 2, 3, 4].map(k => barSmooth(barEven(T, ways.at.slice(a, b).map(y => y[k]), from, to, hz), 2)); V = ways.V; let top = null;
    const apart = (i, j) => Math.sqrt(C.reduce((s, c) => s + (c[i] - c[j]) ** 2, 0));
    const same = run => { const over = barMid(run.map(u => apart(u.a, u.b))), ends = f => barMid(run.slice(1).map((u, i) => apart(f(u), f(run[i])))); return Math.max(0, 1 - Math.max(ends(u => u.a), ends(u => u.b)) / over); };
    for (let k = 0; k < (round ? 2 : 4); k++) for (const g of [1, -1]) { const r = barRun(C[k].map(x => x * g), same); if (r.worth && (!top || r.worth > top.worth * (round ? 1.15 : 1))) top = {...r, at: ways.at, same: same(r.ups)}; }
    if (!top || (best && top.ups.length > best.ups.length && top.worth < best.worth)) break; // more reps on less evidence: it has split them
    best = top; best.A = from + top.ups[0].a / hz; best.B = from + top.ups[top.ups.length - 1].b / hz; p = Math.max(a, at(best.A - 1)); q = Math.min(b, at(best.B + 1) + 1);
  }
  if (!best) return none;
  // A set comes back to the same pictures, and gets there in small steps. Noise in an empty view does neither.
  const steps = []; for (let i = p + 1; i < q; i++) steps.push(barApart(best.at[i], best.at[i - 1]));
  const jumpy = barMid(steps) / barMid(best.ups.map(u => barApart(best.at[at(from + u.a / hz)], best.at[at(from + u.b / hz)])));
  if (best.same < 0.42 || jumpy > 0.35) return none;
  // Laid out straight, with a little before and after for the reps at the edges.
  const wp = Math.max(a, at(best.A - 9)), wq = Math.min(b, at(best.B + 5) + 1), t0 = times[wp], t1 = times[wq - 1], slow = Math.min(10, 900 / (t1 - t0)), W = times.slice(wp, wq);
  const cols = [0, 1, 2, 3, 4].map(k => barSmooth(barEven(W, best.at.slice(wp, wq).map(y => y[k]), t0, t1, slow), 1)), P = Array.from(cols[0], (_, i) => cols.map(c => c[i])), ix = s => Math.max(0, Math.min(P.length - 1, Math.round((from + s / hz - t0) * slow)));
  const lo = ix(best.ups[0].a), hi = ix(best.ups[best.ups.length - 1].b); let line = null;
  for (const end of ['a', 'b']) { const D = barPath(P, best.ups.map(u => ix(u[end]))), far = [...D.slice(lo, hi)].sort((x, y) => x - y)[(hi - lo) * 0.9 | 0]; if (!line || far > line.far) line = {D, far}; } // from the middle of the movement everything is only half as far
  const v = barSmooth(barEven(P.map((_, i) => t0 + i / slow), line.D, t0, t0 + (P.length - 1) / slow, hz), 2), where = new Int32Array(v.length); for (let i = 0, k = wp; i < v.length; i++) { while (k < wq - 1 && times[k] < t0 + i / hz) k++; where[i] = k; }
  const pic = i => pics[where[i]], ways = [v, v.map(x => -x)].map(x => barLifts(x, pic));
  // Which half is the lift. A fresh rep goes up quicker than it's let down, so the quickest third of each half are compared, and the half that slows more as the set goes on gets some say.
  const third = r => r.map(x => x.secs).sort((x, y) => x - y)[(r.length - 1) / 3 | 0] || 9, tires = r => (r.length < BAR.least ? 0 : Math.log(barMid(r.slice(-3).map(x => x.secs)) / barMid(r.slice(0, 3).map(x => x.secs))));
  // Where it began settles most of the rest: a squat's first movement is down, a pulldown's is the lift.
  const began = ways[0].length && ways[1].length && down !== null ? Math.sign(ways[1][0].a - ways[0][0].a) * (down ? -0.4 : 0.4) : 0;
  const sure = Math.log(third(ways[1]) / third(ways[0])) + 0.2 * (tires(ways[0]) - tires(ways[1])) + began, up = (sure > 0) !== turned;
  const reps = ways[up ? 0 : 1].map(x => ({...x, a: x.a + t0, b: x.b + t0}));
  return {reps: reps.length < BAR.least ? [] : reps, line: {v: up ? v : v.map(x => -x), from: t0}, sure: Math.abs(sure)};
}
/** How much slower the last whole rep was than the quickest, 0 to 1. */
const slowedBy = reps => { const r = reps.filter(x => !x.part); return r.length < BAR.least ? null : 1 - Math.min(...r.map(x => x.secs)) / r[r.length - 1].secs; };
/** Whether an exercise starts at the top, by its name: true, false, or null where it can go either way. */
const barDown = name => (/squat|bench|chest press|push.?up|\bdips?\b|leg press|hack|lunge|romanian|good morning|stiff/i.test(name) ? true : /curl|row|pull.?(down|up)|chin.?up|raise|deadlift|extension|pushdown|shrug|crunch|thrust/i.test(name) ? false : null);
/** The same set seen through four smaller windows. A count that depends on which part of the picture is looked at can't be trusted. */
function barCrops({times, pics}) {
  const {w, h} = BAR, half = i => i % 2 === 0, cut = (x0, x1, y0, y1) => p => { const o = new Int16Array((x1 - x0) * (y1 - y0)); for (let y = y0; y < y1; y++) o.set(p.subarray(y * w + x0, y * w + x1), (y - y0) * (x1 - x0)); return o; }, T = times.filter((_, i) => half(i)), P = pics.filter((_, i) => half(i));
  return [cut(0, w, 0, h * 0.75), cut(0, w, h * 0.25, h), cut(0, w * 0.75, 0, h), cut(w * 0.25, w, 0, h)].map(f => ({times: T, pics: P.map(f)}));
}
/** What the four made of it, beside the whole picture's count: null if it can be trusted, or the counts it might have been, smallest first. Two of them have to disagree. On 128 altered copies of
 *  the real sets that caught 18 of 19 wrong counts, and questioned 18 of 109 right ones. */
function barDoubt(n, others) {
  if (others.filter(x => x !== n).length < 2) return null;
  const votes = {[n]: 3}; for (const x of others) if (x >= BAR.least && Math.abs(x - n) <= 3) votes[x] = (votes[x] || 0) + 1;
  return Object.keys(votes).map(Number).sort((a, b) => votes[b] - votes[a] || Math.abs(a - n) - Math.abs(b - n)).slice(0, 3).sort((a, b) => a - b);
}
/** RPEs that fit how much the last rep slowed, or null. Only a big slowdown says anything: in Oliver's sets, 2.5 times as long or more meant 1 rep left or none in 6 of the 7 he rated. */
const barEffort = reps => { const s = slowedBy(reps); return s !== null && s >= 0.6 ? [9, 9.5, 10] : null; };

/** Is the phone lying or standing somewhere, or in a hand? Fed a few times a second: seconds, which way is down (three numbers), and how fast it turned at most since last time, in radians a second.
 *  Put down is a second and a half of stillness. Picked up is a tilt that lasts while it keeps turning a little, as a hand can't hold it dead still. A knock settles again, and a phone that rides
 *  on a seat or a sled moves without tilting, so neither counts. */
function barHand() {
  const o = {down: false, held: false, at: 0}; let ref = null, still = null, tilted = null; // held: it has been in a hand at some point
  const angle = (a, b) => Math.acos(Math.max(-1, Math.min(1, (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (Math.hypot(...a) * Math.hypot(...b) || 1)))) * 57.3;
  o.add = (t, g, spin) => {
    if (t - o.at > 2) still = tilted = null; o.at = t; // the app was away for a while
    if (!o.down && still !== null && angle(g, ref) > 3) still = null; // sliding slowly to a new angle isn't still
    if (spin >= 0.06) still = null; else if (still === null) { still = t; if (!o.down) ref = g; }
    if (!o.down) { if (still === null) o.held = true; else if (t - still >= 1.5) { o.down = true; ref = g; tilted = null; } return o; }
    if (angle(g, ref) < 15) tilted = null;
    else if (still !== null && t - still >= 1.5) { ref = g; tilted = null; }                       // knocked over, or settled at a new angle
    else if (tilted === null) tilted = t;
    else if (t - tilted >= 0.6) { o.down = false; o.held = true; still = tilted = ref = null; }
    return o;
  };
  return o;
}

// Counting takes a few seconds, so the screen hands it to a worker, which loads this file alone.
if (typeof importScripts === 'function' && typeof document === 'undefined') onmessage = e => { const {reps, sure} = barSet(e.data.w, e.data.o); postMessage({reps, sure}); };
if (typeof module !== 'undefined') module.exports = {BAR, barWatcher, barSet, barRun, barDown, barCrops, barDoubt, barEffort, barHand, slowedBy};
