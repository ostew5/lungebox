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

if (typeof module !== 'undefined' && typeof aimOf === 'undefined') for (const k of ['aimOf', 'restEnergy', 'tooLight', 'LEAST']) global[k] = require('./body.js')[k];
if (typeof module !== 'undefined') module.exports = {weighIns, weekAverage, weightTrend, weightTarget, weightAdvice};
