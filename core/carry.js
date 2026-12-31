'use strict';
/* How one day affects the next, and how close is close enough. Pure maths.
   What it rests on (see README, "How days follow on"):
   - People don't make up for a big day by themselves the next day, and only partly over the following few, so a plan helps.
   - Results follow the average over days. Uneven days with the same average gave similar fat and muscle results in lifters.
   - Protein is a daily job. Extra yesterday doesn't cover a low day, so it is never moved.
   - Strict make-up rules go with more overeating, so changes are small, spread out and capped, and can be turned off.
   The exact numbers (10% range, 4 days, 10% cap) are our own practical choices, not figures from a study. */
const NEAR = 0.1, SPREAD = 4, CAP = 0.1;

/** The range that counts as hitting a goal. hi null = more is fine. */
function rangeOf(k, goal, weight, floor = 0) {
  if (!goal) return null;
  // A calorie goal under the person's floor is never something to be "on target" for, or to be told you're over.
  if (k === 'energy_kcal' && goal < floor) return {lo: Math.round(goal * (1 - NEAR) / 10) * 10, hi: null, low: true};
  if (k === 'energy_kcal') return {lo: Math.round(goal * (1 - NEAR) / 10) * 10, hi: Math.round(goal * (1 + NEAR) / 10) * 10};
  if (k === 'protein_g') return {lo: weight ? Math.min(goal, Math.max(1.6 * weight, goal * 0.85)) : goal * 0.9, hi: null}; // 1.6 g per kg a day is where more stops adding much
  if (k === 'carbs_g' || k === 'fat_g') return {lo: goal * 0.8, hi: goal * 1.2};
  if (k === 'fibre_g') return {lo: goal * 0.85, hi: null};
  return {lo: 0, hi: goal};
}
/** What was eaten on a cheat day isn't known, whatever was logged, so it never counts as whole.
 *  A low day only counts as low if it looks fully logged. Otherwise the rest was probably just not entered. */
const unread = day => day.meals.some(m => m.status === 'working' || (m.status === 'failed' && !m.items && !day.complete));
const looksWhole = day => { if (day.cheat || unread(day)) return false; if (day.complete) return true; const m = day.meals.filter(x => x.items && x.items.length); return m.length >= 3 && m.some(x => x.time >= '16:00'); };

/** Whether a day's log is complete enough to average: it looks whole, or it already adds up to most of the calorie goal. */
const fullDay = (day, goal) => !day.cheat && !unread(day) && (looksWhole(day) || (!!goal && day.meals.reduce((s, m) => s + (m.items || []).reduce((t, i) => t + (i.per_basis.energy_kcal || 0) * i.quantity, 0), 0) >= goal * 0.75));
/** Where an amount sits against the range that counts. With the goal given, "to go" and "over" are counted from the goal,
 *  the one number shown everywhere; without it, from the edge of the range. */
function standing(have, z, goal) {
  const got = Math.round(have), from = v => Math.round(goal || v);
  if (z.hi !== null && got > Math.round(z.hi)) return {state: 'over', by: got - from(z.hi)};
  return got < Math.round(z.lo) ? {state: 'togo', by: from(z.lo) - got} : {state: z.low ? 'low' : 'in', by: 0};
}
/** An average over several days hides a steady shortfall inside the 10%, so for someone who isn't losing weight it allows 5% under. */
const averageRange = (z, goal, aim) => (z && !z.low && goal && aim !== 'lose' && aim !== 'recomp' ? {...z, lo: Math.round(goal * 0.95 / 10) * 10} : z);
/* Someone losing weight is meant to be under, so only a real shortfall adds food back: more than 30% under the goal, or short on a hard training day. CHOICE. */
const SHORT_BY = 0.3;
/** past = finished days, any order: [{k, ago (1 = yesterday), kcal, goal, whole, train (kcal the day's training used)}]. Returns the change to today's calories and
 *  which days caused it. opts: aim (not given = lose), hard (today has a hard session, so it is never lowered), floor (never lowered under this).
 *  Unless you're losing weight, eating more on a training day is on target, and nothing is lowered while the last 7 days as a whole aren't over. */
function carryOver(past, goal, {aim = 'lose', hard = false, floor = 0} = {}) {
  const from = [];
  if (!goal) return {kcal: 0, from};
  const offBy = d => { const off = d.kcal - d.goal; return off > 0 && d.train ? (aim === 'lose' ? Math.max(0, off - d.train) : 0) : off; };
  // A part-logged day counts here too: it's the benefit of the doubt before lowering anything.
  const week = past.filter(d => d.ago >= 1 && d.ago <= 7 && d.goal && d.kcal).reduce((t, d) => t + offBy(d), 0);
  for (const d of past) {
    if (d.ago < 1 || d.ago > SPREAD || !d.goal || !d.kcal) continue;
    const off = offBy(d), beyond = Math.sign(off) * Math.max(0, Math.abs(off) - d.goal * NEAR);
    if (!beyond || (off < 0 && !d.whole)) continue;
    if (off < 0 && (aim === 'lose' || aim === 'recomp') && !d.hard && -off <= d.goal * SHORT_BY) continue;
    from.push({k: d.k, off, share: -beyond / SPREAD});
  }
  let kcal = Math.max(-goal * CAP, Math.min(goal * CAP, from.reduce((s, x) => s + x.share, 0)));
  if (kcal < 0 && (goal < 1600 || hard || (aim !== 'lose' && week <= goal * NEAR))) kcal = 0; // low enough already, a hard day, or nothing to make up
  if (kcal < 0) kcal = Math.max(kcal, Math.min(0, floor - goal));
  kcal = Math.round(kcal / 10) * 10;
  return Math.abs(kcal) < 50 ? {kcal: 0, from: []} : {kcal, from};
}
/** Calories move, carbs and fat move with them. Protein, fibre and the limits stay put. */
function shiftGoals(goals, kcal) {
  if (!kcal) return goals;
  return {...goals, energy_kcal: goals.energy_kcal + kcal, ...(goals.carbs_g ? {carbs_g: Math.max(0, goals.carbs_g + Math.round(kcal * 0.7 / 4))} : {}), ...(goals.fat_g ? {fat_g: Math.max(0, goals.fat_g + Math.round(kcal * 0.3 / 9))} : {})};
}
if (typeof module !== 'undefined') module.exports = {averageRange, rangeOf, looksWhole, fullDay, standing, carryOver, shiftGoals};
