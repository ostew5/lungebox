'use strict';
/* Works out how strong each muscle is, what each machine really feels like, and which muscles it leans on. Pure maths, no AI, no randomness:
   the same workouts always give the same answer.

   One model (a Bayesian state-space, or dynamic factor, model) on a log scale. For every set:
     log(what you could lift once) = machine's base + type factor + machine factor + sum of (muscle share x muscle strength) + the day + noise
   The day covers sleep, energy, soreness, earlier sets and how you were in general.

   - A Kalman filter goes through the sets in order and keeps an estimate, and how sure it is, for every strength and factor.
   - EM then adjusts the shares: smooth the strengths over the whole history, refit each machine's shares pulled towards its starting map, repeat.

   Numbers marked CHOICE are practical settings, not measurements from a study. */
const GROUPS = ['Chest', 'Shoulders', 'Triceps', 'Lats', 'Upper back', 'Traps', 'Biceps', 'Forearms', 'Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves', 'Lower back', 'Core'];
const G = GROUPS.length, WEEK = 7 * 86400000;
const TUNE = { // CHOICE, all of them. sd = standard deviation on the log scale, so 0.1 is about 10%
  personSd: 0.3, muscleSd: 0.12,           // how far a person can be from a typical beginner, overall and muscle by muscle
  typeSd: 0.22, machineSd: 0.18, freeSd: 0.03, // how far one kind of exercise, and one machine of that kind, can be from typical
  growAll: 0.01, growOne: 0.011,           // how much strength may wander in a week, all together and one muscle
  settle: [0, 0.08, 0.04], settled: 0.012, // how much a machine's factor may still move before its 1st, 2nd, 3rd and later sessions
  daySd: 0.025, holdDays: 21, lossWeek: 0.012, lossMost: 0.2, // strength holds about 3 weeks without training, then slips
  shareSd: 0.15, newShareSd: 0.12, minSessions: 6, rounds: 6, proof: 1,
};
const DAY_KEYS = ['sleep', 'energy', 'soreness', 'set', 'tired'], DAY_MEAN = [0.01, 0.01, -0.01, -0.02, -0.02], DAY_SD = [0.008, 0.008, 0.008, 0.012, 0.015];
const dayZ = d => [d.sleep === undefined ? 0 : Math.max(-3, Math.min(1.5, d.sleep - 7.5)) / 1.5, d.energy ? (d.energy - 3) / 1.5 : 0, d.soreness ? (d.soreness - 2) / 1.5 : 0];

/* ---------- reps to weight ----------
   What a weight done for n reps says you could lift once. Light lifts gain far more reps for each kilo taken off than heavy ones, so the curve depends on the weight.
   The formula is from 303,494 near-failure sets in the Fitbod app (arXiv 2603.17495, 2026, a preprint with no lab check). On two public gym logs it got the weight for a
   different number of reps closer than 1 + reps / 30: 15% out instead of 19 to 24% under 25 kg, and about the same over 60 kg.
   CHOICE: under 5 kg it bends as it does at 5 kg. Lower than that, the formula would have a heavier weight mean less strength.
   Ranks (ranks.js) and record maxes (e1rm in workout.js) keep 1 + reps / 30, as the published levels and other apps' numbers do. */
const curveAt = load => -2.55 + 4.58 * Math.log(Math.max(5, load)), signPow = (v, p) => Math.sign(v) * Math.abs(v) ** p;
const liftOnce = (load, n) => load * (1 + signPow(n - 1, 0.85) / curveAt(load));
/** The reps, to failure, that this weight would allow. */
const repsFor = (max, load) => 1 + signPow((max / load - 1) * curveAt(load), 1 / 0.85);
/** The weight that would allow this many reps to failure. */
function loadFor(max, n) {
  if (!(max > 0)) return 0;
  let lo = 0, hi = max * 2;
  for (let i = 0; i < 50; i++) { const m = (lo + hi) / 2; if (liftOnce(m, n) < max) lo = m; else hi = m; }
  return (lo + hi) / 2;
}
/** A starting one-rep max from a table made with 1 + reps / 30, moved onto this curve so that the weight it gives for a usual set (10 reps, 2 left) stays the same. */
const onCurve = logMax => Math.log(liftOnce(Math.exp(logMax) / (1 + 12 / 30), 12));

/** A set as evidence: the log of the most you could have lifted once, and how much to trust it.
 *  rir = reps left in the tank, null if not said, when aim (what was asked for) or 2 stands in. more = true if it was "that many or more". */
function evidence(s) {
  if (!(s.load > 0) || !(s.reps > 0) || s.type === 'warmup' || s.type === 'drop') return null;
  const said = s.type === 'failure' ? 0 : s.rir, quiet = said === null || said === undefined, left = quiet ? s.aim ?? 2 : said + (s.more ? 2 : 0), n = s.reps + left;
  if (n > 40) return null;
  return {y: Math.log(liftOnce(s.load, n)), sd: 0.03 + 0.004 * Math.max(0, n - 6) + (quiet ? 0.045 : 0.008 * left + (s.more ? 0.03 : 0)), floor: quiet || !!s.more, least: !!s.more, quiet: quiet && s.reps >= 8}; // floor: could easily have been stronger
}

const shareRow = m => { const v = GROUPS.map(g => (m || {})[g] || 0), t = v.reduce((a, b) => a + b, 0); return t ? v.map(x => x / t) : null; };
/** exercises = {name: {type, muscles: {group: share}, base (log kg), free}}. shares = learned rows by name, if any. */
function layout(exercises, shares = {}) {
  const names = Object.keys(exercises).filter(n => shareRow(exercises[n].muscles)).sort(), types = [...new Set(names.map(n => exercises[n].type))].sort(), T0 = G, E0 = G + types.length, B0 = E0 + names.length, D = B0 + DAY_KEYS.length, n = D + 1;
  const row = {};
  names.forEach((nm, i) => { row[nm] = {i: E0 + i, t: T0 + types.indexOf(exercises[nm].type), w: shares[nm] || shareRow(exercises[nm].muscles), start: shareRow(exercises[nm].muscles), base: exercises[nm].base, free: !!exercises[nm].free}; });
  return {names, row, n, B0, D};
}
function begin(L) {
  const {n} = L, x = new Float64Array(n), P = new Float64Array(n * n), sq = v => v * v;
  for (let i = 0; i < G; i++) for (let j = 0; j < G; j++) P[i * n + j] = sq(TUNE.personSd) + (i === j ? sq(TUNE.muscleSd) : 0);
  for (const nm of L.names) { const r = L.row[nm]; P[r.t * n + r.t] = sq(TUNE.typeSd); P[r.i * n + r.i] = sq(r.free ? TUNE.freeSd : TUNE.machineSd); }
  DAY_KEYS.forEach((_, k) => { x[L.B0 + k] = DAY_MEAN[k]; P[(L.B0 + k) * n + L.B0 + k] = sq(DAY_SD[k]); });
  return {x, P, t: null, seen: {}, odd: {}, trained: new Array(G).fill(null)};
}
/** Lets time pass up to t: strength may wander, and slips after a few weeks off. */
function ahead(L, s, t) {
  const {n, D} = L, x = s.x.slice(), P = s.P.slice(), weeks = s.t === null ? 0 : Math.max(0, t - s.t) / WEEK;
  for (let i = 0; i < G; i++) {
    for (let j = 0; j < G; j++) P[i * n + j] += TUNE.growAll ** 2 * weeks;
    P[i * n + i] += TUNE.growOne ** 2 * weeks;
    if (s.trained[i] !== null) { const lost = at => Math.min(TUNE.lossMost, Math.max(0, (at - s.trained[i]) / WEEK - TUNE.holdDays / 7) * TUNE.lossWeek), d = lost(t) - lost(s.t); if (d > 0) { x[i] -= d; P[i * n + i] += (d * 0.6) ** 2; } }
  }
  for (let j = 0; j < n; j++) P[D * n + j] = P[j * n + D] = 0; // each session is its own day
  x[D] = 0; P[D * n + D] = TUNE.daySd ** 2;
  return {x, P, t, seen: {...s.seen}, odd: {...s.odd}, trained: s.trained.slice()};
}
/** How a set of this exercise looks at the state: [index, weight] pairs. */
function look(L, r, z) { const h = []; for (let m = 0; m < G; m++) if (r.w[m]) h.push([m, r.w[m]]); h.push([r.t, 1], [r.i, 1], [L.D, 1]); z.forEach((v, k) => { if (v) h.push([L.B0 + k, v]); }); return h; }
const guess = (L, s, h) => { let y = 0, v = 0; for (const [i, a] of h) { y += a * s.x[i]; for (const [j, b] of h) v += a * b * s.P[i * L.n + j]; } return {y, v: Math.max(0, v)}; };
function update(L, s, h, y, sd) {
  const {n} = L, {x, P} = s, K = new Float64Array(n);
  for (let i = 0; i < n; i++) { let t = 0; for (const [j, b] of h) t += P[i * n + j] * b; K[i] = t; }
  let v = sd * sd, e = y;
  for (const [i, a] of h) { v += a * K[i]; e -= a * x[i]; }
  for (let i = 0; i < n; i++) { if (!K[i]) continue; const k = K[i] / v; x[i] += k * e; for (let j = 0; j < n; j++) P[i * n + j] -= k * K[j]; }
}
/** Before a machine's own 1st, 2nd, 3rd... session its factor is loosened by less and less, so it settles. */
function loosen(L, s, r, nm) { const k = s.seen[nm] || 0, q = r.free ? TUNE.settled : TUNE.settle[k] ?? TUNE.settled; s.P[r.i * L.n + r.i] += q * q; }

const LEAP = Math.log(1.25), AGREES = 0.1; // CHOICE: a set this far above expected needs another within about 10% of it to count

/** Goes through one session's sets. Returns the evidence rows used and the first prediction for each exercise. */
function session(L, s, day, items) {
  const z3 = dayZ(day || {}), tired = new Array(G).fill(0), used = [], first = [], met = new Set();
  for (const it of items) {
    const r = L.row[it.ex];
    if (!r) continue;
    if (!met.has(it.ex)) { loosen(L, s, r, it.ex); met.add(it.ex); }
    let k = 0;
    for (const set of it.sets) {
      const ev = evidence(set);
      if (!ev) continue;
      const z = [...z3, k, Math.min(3, r.w.reduce((t, w, m) => t + w * tired[m], 0) / 6)], h = look(L, r, z), g = guess(L, s, h), y = ev.y - r.base;
      // Doing less than expected without saying it was hard mostly means you stopped early, so it counts for less.
      // "12 or more" on a weight already thought easy says nothing new.
      // Nor does a full set on new equipment, until you say how it felt.
      if (y < g.y && (ev.least || (ev.quiet && !s.seen[it.ex]))) { k++; continue; }
      // Far above anything expected, on its own, is more likely a slip of the thumb than new strength. Another set, a later session or "it's right" counts it.
      if (y > g.y + LEAP && s.seen[it.ex] >= 2 && !set.sure && !(s.odd[it.ex] >= ev.y - AGREES) && !it.sets.some(o => o !== set && (evidence(o) || {}).y >= ev.y - AGREES)) { s.odd[it.ex] = ev.y; k++; continue; }
      const sd = ev.floor && y < g.y - 0.02 ? ev.sd * 2.5 : ev.sd;
      if (!k) first.push({ex: it.ex, seen: s.seen[it.ex] || 0, said: g.y + r.base, sure: Math.sqrt(g.v), was: ev.y, floor: ev.floor, least: ev.least});
      update(L, s, h, y, sd);
      const v = g.v + sd * sd;
      used.push({ex: it.ex, y, sd, z, fit: -0.5 * (Math.log(v) + (y - g.y) ** 2 / v)});
      k++;
    }
    if (k) r.w.forEach((w, m) => { tired[m] += w * k; if (w > 0.1) s.trained[m] = s.t; });
  }
  for (const nm of met) s.seen[nm] = (s.seen[nm] || 0) + 1;
  return {used, first};
}

function run(L, sessions, keep) {
  let s = begin(L);
  const steps = [], first = [];
  for (const w of sessions) {
    const p = ahead(L, s, w.t);
    for (const nm of new Set(w.items.map(i => i.ex))) if (L.row[nm]) { /* loosened inside session() */ }
    const before = keep ? {x: p.x.slice(), P: p.P.slice()} : null, r = session(L, p, w.day, w.items);
    s = p;
    first.push(...r.first.map(f => ({...f, t: w.t})));
    if (keep) steps.push({before, x: p.x.slice(), P: p.P.slice(), used: r.used});
  }
  return {s, steps, first};
}

/** Solves A X = B for a symmetric positive A (Cholesky). B is n x n, both row-major. */
function solve(A, B, n) {
  const C = A.slice(), X = B.slice();
  for (let j = 0; j < n; j++) {
    let d = C[j * n + j]; for (let k = 0; k < j; k++) d -= C[j * n + k] ** 2;
    const c = Math.sqrt(Math.max(d, 1e-14)); C[j * n + j] = c;
    for (let i = j + 1; i < n; i++) { let v = C[i * n + j]; for (let k = 0; k < j; k++) v -= C[i * n + k] * C[j * n + k]; C[i * n + j] = v / c; }
  }
  for (let i = 0; i < n; i++) { const d = C[i * n + i]; for (let k = 0; k < i; k++) { const f = C[i * n + k]; if (f) for (let q = 0; q < n; q++) X[i * n + q] -= f * X[k * n + q]; } for (let q = 0; q < n; q++) X[i * n + q] /= d; }
  for (let i = n - 1; i >= 0; i--) { const d = C[i * n + i]; for (let k = i + 1; k < n; k++) { const f = C[k * n + i]; if (f) for (let q = 0; q < n; q++) X[i * n + q] -= f * X[k * n + q]; } for (let q = 0; q < n; q++) X[i * n + q] /= d; }
  return X;
}
const times = (A, B, n) => { const C = new Float64Array(n * n); for (let i = 0; i < n; i++) for (let k = 0; k < n; k++) { const a = A[i * n + k]; if (a) for (let j = 0; j < n; j++) C[i * n + j] += a * B[k * n + j]; } return C; };
/** Looks back over the whole history, so early estimates also use what came later. */
function smooth(L, steps) {
  const {n, D} = L, out = new Array(steps.length);
  let x = steps[steps.length - 1].x, P = steps[steps.length - 1].P;
  out[steps.length - 1] = {x, P};
  for (let k = steps.length - 2; k >= 0; k--) {
    const f = steps[k], p = steps[k + 1].before, FP = f.P.slice();
    for (let j = 0; j < n; j++) FP[D * n + j] = 0; // the day doesn't carry over
    const Jt = solve(p.P, FP, n), dx = new Float64Array(n), dP = new Float64Array(n * n), J = new Float64Array(n * n);
    for (let i = 0; i < n; i++) { dx[i] = x[i] - p.x[i]; for (let j = 0; j < n; j++) { dP[i * n + j] = P[i * n + j] - p.P[i * n + j]; J[i * n + j] = Jt[j * n + i]; } }
    const nx = f.x.slice(), nP = times(times(J, dP, n), Jt, n);
    for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < n; j++) v += J[i * n + j] * dx[j]; nx[i] += v; }
    for (let i = 0; i < n * n; i++) nP[i] += f.P[i];
    x = nx; P = nP; out[k] = {x, P};
  }
  return out;
}
/** Nearest set of shares that are never negative and add up to 1. */
function simplex(v) { const u = [...v].sort((a, b) => b - a); let c = 0, t = 0; u.forEach((x, i) => { c += x; const k = (c - 1) / (i + 1); if (x > k) t = k; }); return v.map(x => Math.max(0, x - t)); }
/** One refit of every machine's shares, given the smoothed strengths. */
function refit(L, steps, S) {
  const {n} = L, acc = {}, next = {};
  steps.forEach((st, k) => { const {x, P} = S[k]; for (const u of st.used) {
    const r = L.row[u.ex], a = acc[u.ex] || (acc[u.ex] = {A: new Float64Array(G * G), b: new Float64Array(G), on: new Set()}), q = 1 / (u.sd * u.sd), rest = look(L, r, u.z).filter(([i]) => i >= G);
    a.on.add(k);
    let y = u.y; for (const [i, c] of rest) y -= c * x[i];
    for (let m = 0; m < G; m++) { let cov = 0; for (const [i, c] of rest) cov += c * P[m * n + i]; a.b[m] += q * (x[m] * y - cov); for (let j = 0; j < G; j++) a.A[m * G + j] += q * (x[m] * x[j] + P[m * n + j]); }
  } });
  for (const [ex, a] of Object.entries(acc)) {
    const r = L.row[ex];
    if (a.on.size < TUNE.minSessions) continue;
    const pr = r.start.map(v => 1 / (v > 0 ? TUNE.shareSd : TUNE.newShareSd) ** 2);
    let w = r.w.slice(), big = 0;
    for (let m = 0; m < G; m++) { let t = pr[m]; for (let j = 0; j < G; j++) t += Math.abs(a.A[m * G + j]); big = Math.max(big, t); }
    for (let it = 0; it < 400; it++) { const g = w.map((_, m) => { let t = pr[m] * (w[m] - r.start[m]) - a.b[m]; for (let j = 0; j < G; j++) t += a.A[m * G + j] * w[j]; return t; }); w = simplex(w.map((v, m) => v - g[m] / big)); }
    next[ex] = w.map(v => (v < 0.01 ? 0 : v)); const t = next[ex].reduce((p, q2) => p + q2, 0); next[ex] = next[ex].map(v => v / t);
  }
  return next;
}
/** How well each exercise's sets were predicted before they happened, using these shares. Later sessions only. */
function fits(exercises, shares, sessions) { const L = layout(exercises, shares), {steps} = run(L, sessions, true), out = {}; steps.forEach(st => st.used.forEach(u => { out[u.ex] = (out[u.ex] || 0) + u.fit; })); out.all = Object.values(out).reduce((a, b) => a + b, 0); return out; }
/** Learns every machine's shares from the whole history. A machine keeps its starting map unless the learned one
 *  would have predicted your sets clearly better. rest is awaited between rounds, so a phone stays responsive. */
async function learnShares(exercises, sessions, rest = async () => {}) {
  let shares = {};
  const S = sessions.slice(-200);
  if (S.length < TUNE.minSessions) return shares;
  for (let k = 0; k < TUNE.rounds; k++) { const L = layout(exercises, shares), {steps} = run(L, S, true); shares = {...shares, ...refit(L, steps, smooth(L, steps))}; await rest(); }
  const keep = {}, order = Object.keys(shares).sort();
  let best = fits(exercises, keep, S).all;
  for (const ex of order) { const now = fits(exercises, {...keep, [ex]: shares[ex]}, S).all; if (now > best + TUNE.proof) { keep[ex] = shares[ex]; best = now; } await rest(); }
  return keep;
}

/** Everything known after these sessions. live = {t, day, items} adds the workout in progress. */
function strengthNow(exercises, shares, sessions) { const L = layout(exercises, shares), r = run(L, sessions, false); return {L, s: r.s, first: r.first}; }
function withLive(m, live) { const s = ahead(m.L, m.s, live.t); session(m.L, s, live.day, live.items); return s; }

/** What you could lift once on ex right now, as a log, and how sure. sets = working sets of it already done today, tired by group. */
function capacity(m, ex, live) {
  const L = m.L, r = L.row[ex];
  if (!r) return null;
  const s = ahead(L, m.s, live.t), before = s.seen[ex] || 0; session(L, s, live.day, live.items);
  const done = live.items.filter(i => i.ex === ex).reduce((n, i) => n + i.sets.filter(evidence).length, 0), tired = new Array(G).fill(0);
  if (!done) loosen(L, s, r, ex);
  for (const i of live.items) if (i.ex !== ex && L.row[i.ex]) { const k = i.sets.filter(evidence).length; L.row[i.ex].w.forEach((w, g) => { tired[g] += w * k; }); }
  const z = [...dayZ(live.day || {}), done, Math.min(3, r.w.reduce((t, w, g) => t + w * tired[g], 0) / 6)], g = guess(L, s, look(L, r, z));
  return {y: g.y + r.base, sd: Math.sqrt(g.v), before, done};
}
const REST = 2; // aim to finish a set with about two reps left, unless the goal says otherwise
const repsAt = (c, load, rest = REST) => repsFor(Math.exp(c.y), load) - rest;
/** The weight for the next set. was = the weight last used, extra = bodyweight already being lifted.
 *  did = reps done with it last time, if you didn't say how hard it was. Then the only way to find out is to ask for one more. */
function pickWeight(c, {lo, hi, step, was = null, extra = 0, did = null, rest = REST}) {
  const care = c.before < 1 ? 0.8 : c.before < 2 ? 0.4 : 0, // CHOICE: how far below its best guess to stay while a machine is new
     at = (k, reps) => loadFor(Math.exp(c.y + k * c.sd), reps + rest) - extra;
  const snap = (v, f = Math.round) => Math.max(0, Math.round(f(v / step) * step * 100) / 100), low = snap(at(-1, hi)), high = snap(at(1, lo));
  if (was !== null) { const r = repsAt(c, was + extra, rest), more = did === null ? r : Math.max(r, did + 1); if ((r >= lo - 0.5 || (did !== null && did >= lo)) && r < hi + 1 && more < hi + 1) return {kg: was, reps: Math.max(lo, Math.min(hi, Math.round(more))), low, high, same: true}; }
  // Moving up starts at the bottom of the rep range, moving down or starting out in the middle of it.
  const up = was !== null && Math.max(repsAt(c, was + extra, rest), did === null ? 0 : did + 1) >= hi + 1, reps = up ? lo : Math.round((lo + hi) / 2);
  let kg = snap(at(-care, reps), care ? Math.floor : Math.round);
  if (up && kg <= was) kg = snap(was + step);
  const r = repsAt({...c, y: c.y - care * c.sd}, Math.max(step, kg + extra), rest);
  return {kg, reps: Math.max(1, up ? lo : lo - 3, Math.min(hi, Math.round(r))), low, high, same: false};
}

/** Checks itself: on machines used before, was the first guess of the day closer than just assuming last time?
 *  Sets you said the effort of decide it. Without 12 of those, sets with no word on effort do: both guesses are then held to the same reading of them, so it is
 *  still fair. Otherwise someone who never logs effort would never be checked. quiet = it went by those. */
function scoreModel(first) {
  const check = (counts, sets) => {
    const last = {}, me = [], same = [], avg = a => (a.length ? a.slice(-40).reduce((x, y) => x + y, 0) / Math.min(40, a.length) : null);
    for (const f of sets) { if (last[f.ex] !== undefined && f.seen >= 2 && counts(f)) { me.push(Math.abs(f.said - f.was)); same.push(Math.abs(last[f.ex] - f.was)); } if (counts(f) || last[f.ex] === undefined) last[f.ex] = f.was; }
    return {n: me.length, model: avg(me), repeat: avg(same)};
  };
  // CHOICE: judged on sets with no effort logged, it also has to be 5% off, about one weight step. Those sets show what you chose to do, so repeating yourself
  // would otherwise win for anyone who keeps to the same weights, however close the model was.
  const result = (r, quiet) => ({...r, quiet, worse: r.n >= 12 && r.model > Math.max(r.repeat * 1.1, quiet ? 0.05 : 0)});
  const rated = check(f => !f.floor, first);
  if (rated.n >= 12) return result(rated, false);
  const all = check(f => !f.least, first); // "that many or more" says too little to check against
  return all.n >= 12 ? result(all, true) : result(rated, false);
}
if (typeof module !== 'undefined') module.exports = {liftOnce, repsFor, loadFor, onCurve, GROUPS, TUNE, evidence, shareRow, layout, run, smooth, learnShares, strengthNow, withLive, capacity, pickWeight, repsAt, scoreModel};
