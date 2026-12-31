'use strict';
/* A rank for each muscle, from your best recent set. Pure maths at the top, joined to your workouts below.

   Every set becomes "times what a beginner your size would lift once", then is placed between published levels for that kind of lift. So a rank means the
   same thing for everyone and doesn't move when other people join or leave.
   - Reps count in full: 20 light reps can rank as high as 5 heavy ones. Lifters manage about 5 reps at 90% of their max and 15 at 70%
     (Nuzzo et al. 2024, PMC10933212), which is close to the 1 + reps / 30 used here.
   - Bodyweight moves are ranked by reps against levels of their own, with any added weight counted. A pull-up never needs a plate to count.

   Where the levels come from: tables of beginner, novice, intermediate, advanced and elite lifts for men and women (setforset.com and strengthlevel.com, read 2026-12).
   For bench, overhead press, squat and deadlift the steps between levels are nearly the same shape, so one set of steps is used for every weight.
   CHOICE: that single set for lifts with no table of their own, three steps inside each rank, and three months for "recent". */
const RANKS = ['Iron', 'Bronze', 'Silver', 'Gold', 'Platinum', 'Diamond'];
const RANK_MEANS = ['Just starting', 'Beginner', 'Novice', 'Intermediate', 'Advanced', 'Elite'];
/** Multiples of baseOf() (weights) or of the weight moved (bodyweight) where Bronze, Silver, Gold, Platinum and Diamond begin. */
const LEVELS = {
  weight: {m: [1, 1.37, 1.83, 2.35, 2.9], f: [0.78, 1.24, 1.86, 2.6, 3.4]},
  pull: {m: [1, 1.2, 1.43, 1.73, 2.03], f: [0.75, 0.92, 1.2, 1.4, 1.67]},
  dip: {m: [1.03, 1.3, 1.63, 2.03, 2.43], f: [0.85, 1.03, 1.33, 1.67, 2.03]},
  push: {m: [1.1, 1.6, 2.3, 3.13, 4.07], f: [0.9, 1.2, 1.6, 2.1, 2.67]},
  squat: {m: [1.05, 1.63, 2.73, 4.1, 5.67], f: [1, 1.33, 2.27, 3.5, 4.9]},
};
function levelsFor(g, sex) {
  const t = g.kind !== 'b' ? 'weight' : /pull ?up|chin ?up/i.test(g.type || g.name) ? 'pull' : /dip/i.test(g.type || g.name) ? 'dip' : /push ?up/i.test(g.type || g.name) ? 'push' : /squat/i.test(g.type || g.name) ? 'squat' : 'weight';
  const l = LEVELS[t], by = l[sex] || l.m.map((v, i) => Math.sqrt(v * l.f[i]));
  return g.kind === 'b' && t === 'weight' ? by.map(v => v * 1.2) : by;
}
/** Where a lift's own table puts a beginner, as a share of bodyweight for a man, for lifts whose first-weight guess (RATIO in gear.js) is well below it, which
 *  made them rank too easily. Each is the lift's intermediate weight at 80 kg on strengthlevel.com (read 2026-12), over 80 kg and the 1.83 above. The ones
 *  marked ~ have no table read for them and follow their nearest relation. Dumbbells are per hand. */
const RANK_FROM = {'Overhead Press (Dumbbell)': 0.21, 'Shoulder Press (Dumbbell)': 0.21, 'Arnold Press (Dumbbell)': 0.19 /* ~ */, 'Lateral Raise (Dumbbell)': 0.11, 'Bench Press (Dumbbell)': 0.27, 'Incline Bench Press (Dumbbell)': 0.25 /* ~ */,
  'Bicep Curl (Dumbbell)': 0.15, 'Hammer Curl (Dumbbell)': 0.16 /* ~ */, 'Triceps Pushdown': 0.38, 'Triceps Rope Pushdown': 0.34 /* ~ */, 'Bulgarian Split Squat': 0.225, 'Lunge (Dumbbell)': 0.225 /* ~ */, 'Walking Lunge (Dumbbell)': 0.225 /* ~ */, 'Reverse Lunge (Dumbbell)': 0.225 /* ~ */};
const rankBase = (g, kg, sex) => Math.exp(baseOf(g, kg, sex)) * (RANK_FROM[g.type] ? RANK_FROM[g.type] / (RATIO[g.type] || RATIO_BY[byShare(g.start)[0][0]][g.equip === 'Dumbbell' ? 2 : 0]) : 1);
const RANK_FLOOR = 0.6, RANK_TOP = 1.3, MOST_REPS = 30;
/** How far up the ranks a multiple is, 0 to 6. Whole numbers are where a rank begins. */
function rankAt(x, levels) {
  const l = [levels[0] * RANK_FLOOR, ...levels, levels[4] * RANK_TOP];
  if (!(x > l[0])) return 0;
  const i = l.findIndex((v, k) => k < 6 && x < l[k + 1]);
  return i < 0 ? 5.999 : i + Math.log(x / l[i]) / Math.log(l[i + 1] / l[i]);
}
/** The multiple needed for a place, the other way round. */
function rankNeeds(p, levels) { const l = [levels[0] * RANK_FLOOR, ...levels, levels[4] * RANK_TOP], i = Math.min(5, Math.floor(p)); return l[i] * Math.pow(l[i + 1] / l[i], p - i); }
const stepAt = p => Math.min(17, Math.floor(p * 3 + 1e-9));
/** "Silver 2". There are three steps in each rank, 3 the highest. */
const stepName = n => `${RANKS[Math.floor(n / 3)]} ${n % 3 + 1}`;
const rankName = p => stepName(stepAt(p));
if (typeof module !== 'undefined') module.exports = {RANKS, LEVELS, levelsFor, rankAt, rankNeeds, stepAt, stepName, rankName};

/* ---------- from your workouts ---------- */
const RANK_DAYS = 90;
/** The best set of each exercise in one workout: {name: {g, s, t, x, p, levels, own}}. own = what one rep at the beginner's level weighs. */
function liftsIn(w, kit, sex) {
  const out = {};
  for (const s of flatSets(w)) {
    const g = kit[s.ex] === undefined ? (kit[s.ex] = gearOf(s.ex) || null) : kit[s.ex];
    if (!modelled(g) || s.warm || s.type === 'drop' || !(s.reps > 0) || (g.kind === 'w' && !(s.kg > 0))) continue;
    const kg = kgOn(w.start), own = g.kind === 'b' ? kg * bodyPart(g) : rankBase(g, kg, sex), left = Math.min(3, leftOf(s).rir || 0), n = s.reps + left;
    const load = (s.kg || 0) + (g.kind === 'b' ? own : 0), x = load * (1 + (g.kind === 'b' ? n : Math.min(MOST_REPS, n)) / 30) / own, levels = levelsFor(g, sex);
    if (!out[s.ex] || x > out[s.ex].x) out[s.ex] = {g, s, t: w.start, x, left, levels, own, p: rankAt(x, levels)};
  }
  return out;
}
/** The best of several workouts' lifts. */
const bestLifts = all => { const out = {}; for (const l of all) for (const ex in l) if (!out[ex] || l[ex].x > out[ex].x) out[ex] = l[ex]; return out; };
/** {muscle: {p, lift, helps, rough}}. The best lift that mainly trains it sets the rank, free weights and bodyweight first as those weigh the same in
 *  every gym. With none, the best lift it helps in stands in. */
function muscleRanks(list, now = Date.now()) {
  const kit = {}, sex = (profile || {}).sex; return ranksFrom(bestLifts(list.filter(w => w.start > now - RANK_DAYS * 86400000).map(w => liftsIn(w, kit, sex))));
}
function ranksFrom(best) {
  const lifts = Object.values(best), out = {};
  for (const m of GROUPS) {
    const main = lifts.filter(l => byShare(l.g.start)[0][0] === m), free = main.filter(l => isFree(l.g)), helps = lifts.filter(l => (l.g.start[m] || 0) >= 0.12);
    const pool = free.length ? free : main.length ? main : helps; if (!pool.length) continue;
    const lift = pool.reduce((a, b) => (b.p > a.p ? b : a)); out[m] = {p: lift.p, lift, helps: !main.length, rough: !isFree(lift.g)};
  }
  return out;
}
/** What would reach the next step on the same lift: a bit more weight for the same reps, or more reps. */
function nextRank({p, lift: l}) {
  const to = stepAt(p) + 1; if (to > 17) return null;
  const need = rankNeeds(to / 3, l.levels) * l.own, n = l.s.reps + l.left, body = l.g.kind === 'b' ? l.own : 0, step = stepOf(l.g), load = (l.s.kg || 0) + body;
  const reps = Math.max(l.s.reps + 1, Math.ceil((need / load - 1) * 30 - l.left - 1e-6)), kg = Math.max(Math.floor((l.s.kg || 0) / step + 1 + 1e-6), Math.ceil((need / (1 + n / 30) - body) / step - 1e-6)) * step;
  return {to: stepName(to), reps: body || reps + l.left <= MOST_REPS ? reps : null, kg: Math.round(kg * 100) / 100};
}
/** Muscles whose rank went up between two sets of ranks. */
const rankUps = (was, now) => GROUPS.filter(m => now[m] && was[m] && stepAt(now[m].p) > stepAt(was[m].p)).map(m => ({m, from: was[m].p, to: now[m].p}));
/** The workout in progress as a saved one, with only what's ticked. */
const activeAsDone = () => (active ? {id: active.id, start: active.start, end: Date.now(), from: 'forkcast', blocks: finished(active)} : null);
let rankMemo = {on: []};
/** Ranks from saved workouts, and with the one in progress. Worked out again only when something changes. */
function ranksNow() {
  const on = [training.list, gear.list, body.days, profile, active];
  if (on.some((x, i) => x !== rankMemo.on[i])) { const list = tracked().filter(w => !active || w.id !== active.editing); rankMemo = {on, saved: muscleRanks(list), live: active && !active.editing ? muscleRanks([...list, activeAsDone()]) : null}; }
  return rankMemo;
}
/** The average over the muscles that have a rank, or null while fewer than half do. */
const averageRank = ranks => { const p = GROUPS.filter(m => ranks[m]).map(m => ranks[m].p); return p.length * 2 < GROUPS.length ? null : p.reduce((a, b) => a + b, 0) / p.length; };
/** The highest your average has been after any workout. Worked out from the workouts themselves, so it never drops with time or a break, comes back with a
 *  backup, and puts itself right if a mistyped set is fixed. */
function highestRank(list) {
  const kit = {}, sex = (profile || {}).sex, all = [...list].sort((a, b) => a.start - b.start), lifts = all.map(w => liftsIn(w, kit, sex)); let from = 0, top = null;
  all.forEach((w, i) => { while (all[from].start <= w.start - RANK_DAYS * 86400000) from++; const p = averageRank(ranksFrom(bestLifts(lifts.slice(from, i + 1)))); if (p !== null && (top === null || p > top)) top = p; });
  return top;
}
let overallMemo = {on: []};
/** Your overall rank, 0 (Iron) to 5 (Diamond), from saved workouts. Null until half the muscle groups have a rank. The app icon's plates show it. */
function overallRank() {
  const on = [training.list, gear.list, body.days, profile, active && active.editing];
  if (on.some((x, i) => x !== overallMemo.on[i])) { const top = highestRank(tracked().filter(w => !active || w.id !== active.editing)); overallMemo = {on, rank: top === null ? null : Math.min(5, Math.floor(top + 1e-9))}; }
  return overallMemo.rank;
}
