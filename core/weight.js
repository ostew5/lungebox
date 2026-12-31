'use strict';
/* Pure weight maths. Entries are {'2026-12-28': 81.2}, in kg. */
const DAY = 86400000, WEIGHT_STEP = 150;
const dayNo = k => Math.round(Date.UTC(+k.slice(0, 4), +k.slice(5, 7) - 1, +k.slice(8, 10)) / DAY);
const weighIns = entries => Object.keys(entries).sort().map(k => ({k, d: dayNo(k), kg: entries[k]}));

/** Average of the weigh-ins in the 7 days ending on day number d, or null. One reading swings too much to use alone. */
function weekAverage(list, d) {
  const w = list.filter(x => x.d <= d && x.d > d - 7);
  return w.length ? w.reduce((s, x) => s + x.kg, 0) / w.length : null;
}

/** Straight-line fit over the last four weeks: kg a week, or what is still needed before that means anything. */
function weightTrend(entries, today, since) {
  const t = dayNo(today), from = Math.max(t - 27, since ? dayNo(since) : -Infinity), w = weighIns(entries).filter(x => x.d >= from && x.d <= t);
  const span = w.length ? w[w.length - 1].d - w[0].d : 0;
  if (w.length < 6 || span < 13) return {ready: false, count: w.length, span, needCount: Math.max(0, 6 - w.length), needDays: Math.max(0, 13 - span)};
  const md = w.reduce((s, x) => s + x.d, 0) / w.length, mk = w.reduce((s, x) => s + x.kg, 0) / w.length;
  const slope = w.reduce((s, x) => s + (x.d - md) * (x.kg - mk), 0) / w.reduce((s, x) => s + (x.d - md) ** 2, 0);
  return {ready: true, perWeek: slope * 7, percent: slope * 7 / mk * 100, avg: mk, count: w.length, span};
}

/** Weekly change to aim for, in kg, lowest first. Negative is losing. */
const weightTarget = (aim, kg) => aimOf(aim).rate.map(r => r * kg);

/** What to do about it: {kind, to?}. eaten is the average intake over logged days, days is how many there were.
 *  profile: someone under 18 or light for their height is never told to eat less, and nobody is told to go under what starting goals would allow. */
function weightAdvice({trend, aim, goal, eaten, days, creatineNew, profile}) {
  if (!trend.ready) return {kind: 'wait'};
  const [lo, hi] = weightTarget(aim, trend.avg);
  if (trend.perWeek >= lo && trend.perWeek <= hi) return {kind: 'good'};
  if (!goal) return {kind: trend.perWeek < lo ? 'slow' : 'fast'};
  // Changing the goal is pointless until the current one is being eaten, and unknowable without enough logging.
  if (days < 8) return {kind: 'log', days};
  if (trend.perWeek < lo) return eaten < goal * 0.93 ? {kind: 'eat', eaten} : {kind: 'raise', to: goal + WEIGHT_STEP};
  const p = profile || {}, why = p.age > 0 && p.age < 18 ? 'young' : p.height && tooLight(aim, trend.avg, p.height) ? 'light' : '';
  if (why) return {kind: 'held', why};
  if (creatineNew) return {kind: 'water'};
  if (eaten > goal * 1.07) return {kind: 'over', eaten};
  const least = Math.max(aim === 'lose' ? LEAST : 1800, p.age && p.height ? restEnergy({...p, weight: trend.avg}) : 0);
  return goal - WEIGHT_STEP >= least ? {kind: 'lower', to: goal - WEIGHT_STEP} : {kind: 'fast'};
}

/* ---------- cheat days: what one did, worked out from the weigh-ins after it ----------
   What was eaten on a cheat day is unknown. The scale before and after it says something about it, in two parts that look alike at first:
   water and food in the gut, which jump overnight and drain away within a week, and energy that was stored, which stays. A Kalman filter
   over the mornings tells them apart as the days go by, so the answer starts as a guess and firms up. Several cheat days share one average of your own,
   so each one makes the next guess better. No AI, and the same weigh-ins always give the same answer.
   One reading swings by about half a kilo, and 1,000 kcal is only 0.13 kg, so a single day is never known closely. That's why there's always a range. */
const CHEAT = {perKg: 7700, noise: 0.5, drain: 0.6, // drain: share of the water still there a day later. CHOICE, as are the starting guesses below
  kcal: 1500, kcalShared: 800, kcalOwn: 1100, water: 0.9, waterShared: 0.4, waterOwn: 0.6, // kcal over a usual day, and kg on the scale the next morning
  link: 0.6, // how closely the two go together: a bigger day leaves more water and food behind, so the first jump already hints at its size
  slope: 0.1, bend: 0.007, wobble: 0.03, wobbleUnlogged: 0.05, before: 28, most: 12, needBefore: 4, needAfter: 4, needDays: 6};
/** entries = weigh-ins, taken before eating, so one on the day itself is from before it. cheats = the days. eaten = {day: kcal} for the other days that were logged in full.
 *  Returns {days: [{k, kcal over a usual day, sd, water (kg the next morning), before, after (weigh-ins), needBefore, needAfter, needDays, ready}], usual: {kcal, sd, n} or null}, oldest first. */
function cheatEffects(entries, cheats, eaten = {}) {
  const list = [...new Set(cheats)].sort().slice(-CHEAT.most), C = CHEAT;
  if (!list.length) return {days: [], usual: null};
  const J = list.length, at = list.map(dayNo), from = at[0] - C.before, w = weighIns(entries).filter(x => x.d >= from), on = new Map(w.map(x => [x.d, x.kg]));
  const fed = Object.entries(eaten).map(([k, v]) => [dayNo(k), v]).filter(([d]) => d >= from && !at.includes(d)), mean = fed.length ? fed.reduce((s, x) => s + x[1], 0) / fed.length : 0, food = new Map(fed.map(([d, v]) => [d, v - mean]));
  // What's being worked out: weight, its daily drift, water left, your own average cheat day, then each day's extra kcal and water.
  const N = 4 + 2 * J, S = j => 4 + j, W = j => 4 + J + j, x = new Float64Array(N), P = Array.from({length: N}, () => new Float64Array(N));
  x[0] = w.length ? w[0].kg : 0; P[0][0] = 9; P[1][1] = C.slope ** 2; x[3] = C.kcal; P[3][3] = C.kcalShared ** 2;
  for (let i = 0; i < J; i++) {
    x[S(i)] = C.kcal; x[W(i)] = C.water; P[3][S(i)] = P[S(i)][3] = C.kcalShared ** 2;
    for (let j = 0; j < J; j++) { P[S(i)][S(j)] = C.kcalShared ** 2 + (i === j ? C.kcalOwn ** 2 : 0); P[W(i)][W(j)] = C.waterShared ** 2 + (i === j ? C.waterOwn ** 2 : 0); P[S(i)][W(j)] = P[W(j)][S(i)] = C.link * (C.kcalShared * C.waterShared + (i === j ? C.kcalOwn * C.waterOwn : 0)); }
    P[3][W(i)] = P[W(i)][3] = C.link * C.kcalShared * C.waterShared;
  }
  /** Overnight: weight takes on the drift and the day's stored energy, and water drains and takes on the day's. Rows and then columns. */
  const night = j => { for (const v of [...P, ...P[0].keys()]) {
    const get = typeof v === 'number' ? i => P[i][v] : i => v[i], put = typeof v === 'number' ? (i, y) => { P[i][v] = y; } : (i, y) => { v[i] = y; };
    put(0, get(0) + get(1) + (j < 0 ? 0 : get(S(j)) / C.perKg)); put(2, get(2) * C.drain + (j < 0 ? 0 : get(W(j)))); } };
  const last = w.length ? w[w.length - 1].d : from;
  for (let d = w.length ? w[0].d : from; d <= last; d++) {
    if (on.has(d)) {
      const g = Array.from(P, r => r[0] + r[2]), v = g[0] + g[2] + C.noise ** 2, miss = on.get(d) - x[0] - x[2];
      for (let i = 0; i < N; i++) { x[i] += g[i] * miss / v; for (let j = 0; j < N; j++) P[i][j] -= g[i] * g[j] / v; }
    }
    if (d === last) break;
    const j = at.indexOf(d);
    x[0] += x[1] + (food.get(d) || 0) / C.perKg + (j < 0 ? 0 : x[S(j)] / C.perKg); x[2] = x[2] * C.drain + (j < 0 ? 0 : x[W(j)]);
    night(j); P[0][0] += (food.has(d) ? C.wobble : C.wobbleUnlogged) ** 2; P[1][1] += C.bend ** 2;
  }
  const days = list.map((k, i) => {
    const before = w.filter(y => y.d <= at[i] && y.d > at[i] - 21).length, late = w.filter(y => y.d > at[i] && y.d <= at[i] + 21), gone = late.length ? late[late.length - 1].d - at[i] : 0;
    return {k, kcal: x[S(i)], sd: Math.sqrt(P[S(i)][S(i)]), water: Math.max(0, x[W(i)]), before, after: late.length, needBefore: Math.max(0, C.needBefore - before), needAfter: Math.max(0, C.needAfter - late.length), needDays: Math.max(0, C.needDays - gone),
      ready: before >= C.needBefore && late.length >= C.needAfter && gone >= C.needDays};
  });
  const n = days.filter(y => y.ready).length;
  return {days, usual: n >= 3 ? {kcal: x[3], sd: Math.sqrt(P[3][3]), n} : null};
}
/** Weigh-ins without the water that cheat days put on them, so a trend isn't bent by it. kept: also without the weight that stayed, which leaves what your usual days are doing. */
function withoutCheats(entries, effects, kept = false) {
  const l = effects.map(e => ({...e, d: dayNo(e.k)}));
  return Object.fromEntries(Object.entries(entries).map(([k, kg]) => { const d = dayNo(k); return [k, kg - l.reduce((s, e) => s + (d <= e.d ? 0 : e.water * CHEAT.drain ** (d - e.d - 1) + (kept ? e.kcal / CHEAT.perKg : 0)), 0)]; }));
}

if (typeof module !== 'undefined' && typeof aimOf === 'undefined') for (const k of ['aimOf', 'restEnergy', 'tooLight', 'LEAST']) global[k] = require('./body.js')[k];
if (typeof module !== 'undefined') module.exports = {weighIns, weekAverage, weightTrend, weightTarget, weightAdvice, CHEAT, cheatEffects, withoutCheats};
