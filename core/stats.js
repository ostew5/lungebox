'use strict';
/* Pure analytics over diary days. No UI in here. */
if (typeof require !== 'undefined') Object.assign(globalThis, require('./nutrition.js'));

const creatineOf = day => (day.creatine || 0) + day.meals.reduce((s, m) => s + (m.creatine_g || 0), 0);
const isLogged = day => day.meals.some(m => m.items && m.items.length);

/** 1 = on track, 0 = nowhere near. frac is the share of the eating day gone, or null for a finished day. */
function score(kind, have, goal, frac) {
  if (kind === 'limit') return have <= goal ? 1 : Math.max(0, 1 - (have - goal) / goal);
  const want = frac === null ? goal : goal * frac;
  if (kind === 'flex') return Math.max(0, 1 - Math.max(0, Math.abs(have - want) / (want || goal) - 0.3));
  if (kind === 'reach') return want ? Math.min(1, have / (want * 0.9)) : 1;
  if (!want) return have <= goal ? 1 : 0;
  return Math.max(0, 1 - Math.max(0, Math.abs(have - want) / want - 0.1));
}

/** One row per goal: average intake, average score, days on track. */
function track(days, {goals, creatine}, frac = null) {
  const avg = a => a.reduce((s, x) => s + x, 0) / a.length;
  const rows = NUTRIENTS.filter(n => goals[n.k]).map(n => ({n, goal: goals[n.k], vals: days.map(d => dayTotals(d)[n.k])}));
  if (creatine) rows.push({n: {k: 'creatine', name: 'Creatine', unit: 'g', kind: 'reach'}, goal: creatine, vals: days.map(creatineOf), once: true});
  return !days.length ? [] : rows.map(r => {
    const s = r.vals.map(v => score(r.n.kind, v, r.goal, r.once ? null : frac));
    return {n: r.n, goal: r.goal, avg: avg(r.vals), pct: avg(r.vals) / r.goal, score: avg(s), hits: s.filter(x => x >= 0.95).length, days: days.length};
  });
}

/** Average energy per logged day by time of day. */
const PARTS = [['Before 11 am', 0, 11], ['11 am to 3 pm', 11, 15], ['3 to 6 pm', 15, 18], ['After 6 pm', 18, 24]];
function byTime(days) {
  return PARTS.map(([name, a, b]) => ({name, v: days.length ? days.reduce((s, d) => s + d.meals.filter(m => m.items && +m.time.slice(0, 2) >= a && +m.time.slice(0, 2) < b)
    .reduce((t, m) => t + totals(m.items).energy_kcal, 0), 0) / days.length : 0}));
}

/** Foods that gave the most of one nutrient. */
function sources(days, k) {
  const by = {};
  for (const i of days.flatMap(d => d.meals.flatMap(m => m.items || []))) {
    const name = i.name || 'Food', id = name.trim().toLowerCase();
    (by[id] = by[id] || {name, v: 0}).v += (i.per_basis[k] || 0) * i.quantity;
  }
  const all = Object.values(by).filter(x => x.v > 0).sort((a, b) => b.v - a.v), sum = all.reduce((s, x) => s + x.v, 0);
  return all.slice(0, 5).map(x => ({...x, share: x.v / sum}));
}

/** Energy share of each macro (4/4/9 kcal per gram). */
function macroSplit(days) {
  const t = totals(days.flatMap(d => d.meals.flatMap(m => m.items || [])));
  const parts = [['Protein', t.protein_g, 4], ['Carbs', t.carbs_g, 4], ['Fat', t.fat_g, 9]].map(([name, g, e]) => ({name, g: g / (days.length || 1), e: g * e}));
  const sum = parts.reduce((s, p) => s + p.e, 0);
  return sum ? parts.map(p => ({...p, share: p.e / sum})) : [];
}

/** Days in a row. Not having taken it yet today doesn't break the run. */
function streak(today, prev, taken) {
  let k = taken(today) ? today : prev(today), n = 0;
  while (taken(k) && n < 5000) { n++; k = prev(k); }
  return n;
}

/** Up to three plain findings, only where there is enough data to say so. */
function findings(days, rows, fmt, weekend, aim = r => fmt(r.n, r.goal), six = '6 pm') {
  const out = [], avg = (ds, k) => ds.reduce((s, d) => s + dayTotals(d)[k], 0) / ds.length;
  if (days.length < 3) return out;
  const firm = rows.filter(r => r.n.kind !== 'flex'), worst = [...firm].sort((a, b) => a.score - b.score)[0], best = [...firm].sort((a, b) => b.score - a.score)[0];
  if (worst && worst.score < 0.9) out.push(`${worst.n.name} is furthest off track, averaging ${fmt(worst.n, worst.avg)} against a goal of ${aim(worst)}.`);
  if (best && best !== worst && best.hits / best.days >= 0.7) out.push(`${best.n.name} was on track ${best.hits} of ${best.days} days.`);
  const we = days.filter(d => weekend(d.date)), wd = days.filter(d => !weekend(d.date));
  if (we.length >= 2 && wd.length >= 2) for (const n of NUTRIENTS.slice(0, 2)) {
    const a = avg(we, n.k), b = avg(wd, n.k);
    if (b && Math.abs(a - b) / b > 0.12) { out.push(`You average ${fmt(n, Math.abs(a - b))} ${a > b ? 'more' : 'less'} ${n.name === 'Calories' ? '' : n.name.toLowerCase() + ' '}on weekends.`); break; }
  }
  const t = byTime(days), sum = t.reduce((s, x) => s + x.v, 0);
  if (sum && t[3].v / sum > 0.45) out.push(`${Math.round(t[3].v / sum * 100)}% of your calories come after ${six}.`);
  return out.slice(0, 3);
}

/* ---------- how you're going: 2 to 4 plain sentences made by rules ---------- */
const tallyOf = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
/** f covers the last 7 finished days: {gym, sport (session counts), logged (days with food), records, proteinDays, fullDays, first (nothing older than these
 *  days), aim, trend (from weightTrend, or null when weight isn't tracked), low (eating far under), underFloor (the calorie goal is under what the body uses at rest), lowOk (a doctor set it), planned (a session is coming up)}.
 *  What you did, what changed, what went well, one thing for next week. Never scolding, and nothing that praises eating less. */
function goingWords(f) {
  const done = [f.gym && tallyOf(f.gym, 'gym session'), f.sport && tallyOf(f.sport, 'sport session')].filter(Boolean).join(' and '), some = done || f.logged;
  const out = [!some ? `${f.first ? "You're just getting started" : 'Nothing was logged in the last 7 days'}. That's fine, today is a good place to ${f.first ? 'begin' : 'pick it up'}.`
    : `In the last 7 days you ${[done && `did ${done}`, f.logged && `logged food on ${tallyOf(f.logged, 'day')}`].filter(Boolean).join(' and ')}.`];
  const t = f.trend, losing = f.aim === 'lose';
  let pace = '';
  if (t && t.ready) {
    const [lo, hi] = weightTarget(f.aim, t.avg), by = Math.abs(t.perWeek).toFixed(1), way = +by === 0 ? 'holding steady' : `${t.perWeek < 0 ? 'down' : 'up'} about ${by} kg a week`;
    pace = t.perWeek >= lo && t.perWeek <= hi ? 'good' : t.perWeek < lo ? 'fast' : 'slow';
    // "fast" means falling faster than the aim, "slow" rising more, or falling less, than it.
    out.push(`Your weight is ${way}${pace === 'good' ? ', which is in the range you\'re after' : losing && t.perWeek > 0 && +by ? ', and your aim is to lose' : pace === 'fast' ? (losing ? ', faster than is wise for keeping muscle' : ', which is below your aim') : losing ? ', a bit slower than your aim' : ', which is above your aim'}.`);
  } else if (t && !f.first && some) out.push("It's too early to tell which way your weight is going.");
  const good = f.records ? `You set ${tallyOf(f.records, 'record')} in the gym` : f.sport && f.gym ? 'You fitted in both gym and sport' : f.fullDays >= 3 && f.proteinDays >= f.fullDays * 0.7 ? `You got your protein on ${f.proteinDays} of ${f.fullDays} full days`
    : f.gym >= 2 ? 'You kept up your gym sessions' : f.sport ? 'You got out and played' : f.gym ? 'You got to the gym' : f.logged >= 5 ? 'You logged most days, which makes all of this more useful' : '';
  if (good && !f.low) out.push(`${good}.`);
  out.push(`Next week: ${f.low ? 'eat regular meals, with a snack around any training. A doctor or dietitian can help if that is hard'
    : !some ? 'log one day of food, or one session'
    : f.underFloor ? (f.lowOk ? 'check in with your doctor or dietitian about your calorie goal' : 'check your calorie goal first, in Settings under Goals')
    : pace === 'fast' && f.aim !== 'gain' && f.aim !== 'same' ? 'add a small snack each day, so you lose a little more slowly'
    : pace === 'fast' ? 'add a small snack each day'
    : pace === 'slow' ? 'log every meal for a few days, so the numbers can be trusted'
    : f.logged < 4 ? 'try logging food on 4 days, including one weekend day'
    : f.fullDays >= 3 && f.proteinDays < f.fullDays / 2 ? 'put a protein food in breakfast, such as eggs, yoghurt or milk'
    : !done && !f.planned ? "if you're able to, fit in one short session or walk. If you're injured or resting, that's fine too"
    : t && !t.ready ? 'weigh in on a few mornings, so the trend can be read'
    : 'more of the same is a good plan'}.`);
  return out.slice(0, 4);
}

if (typeof module !== 'undefined' && typeof weightTarget === 'undefined') globalThis.weightTarget = require('./weight.js').weightTarget;
if (typeof module !== 'undefined') module.exports = {goingWords, creatineOf, isLogged, score, track, byTime, sources, macroSplit, streak, findings};
