'use strict';
/* "Your training": how hard you train, what you do, whether it fits your goal, and what to fix, said straight. No AI and no randomness: every sentence is picked by
   the numbers in it, so the same workouts always read the same. What the strength model knows comes from readout.js. The page is ui/ui-report.js.

   Being blunt has to be earned:
   - A muscle is only called out against your own other muscles, with numbers shown, after four weeks and once effort is logged on enough of its sets.
   - Blunt about training only. Food, weight and sleep are stated plainly, never as a telling-off.
   - Nothing is said about sets on a machine the model doesn't know yet: a wrong weight there was the model's fault.
   - Sets with no effort logged aren't proof of anything. They're shown as what's missing.
   - "Your ratings don't add up" comes last, after everything honest that could explain a stall, and never rests on the model alone, as its own estimate uses those ratings. */
const REPORT = { // CHOICE, all of them, except where a source is named
  weeks: 4, effort: 12, total: 24, behind: 2, // a muscle needs 12 sets with effort, the report 24, and a call-out two measures out of five
  gap: 0.8, over: 0.5, took: 0.15, kept: 0.1, volume: 0.7,
  sets: 10, // a week for each muscle, for growth: ACSM position stand, 2026
  hard: 2, stall: 8, up: 0.02, flat: 0.01, flatMost: 0.025, tells: 3, // for the ratings check: 8 weeks, and no more than 1% up, surely under 2.5%. Even competing powerlifters gain about that in 12 weeks (Latella, 2020)
  sleep: 6.5, off: 14, few: 5, many: 25, years: 3, // honest reasons for a stall
};
const AREAS = [
  {id: 'Legs', adj: 'leg', one: 'legs', many: true, day: 'leg day', muscles: ['Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves']},
  {id: 'Chest', adj: 'chest', one: 'chest', many: false, day: 'chest day', muscles: ['Chest']},
  {id: 'Back', adj: 'back', one: 'back', many: false, day: 'back day', muscles: ['Lats', 'Upper back', 'Traps', 'Lower back']},
  {id: 'Shoulders', adj: 'shoulder', one: 'shoulders', many: true, day: 'shoulder day', muscles: ['Shoulders']},
  {id: 'Arms', adj: 'arm', one: 'arms', many: true, day: 'arm day', muscles: ['Biceps', 'Triceps', 'Forearms']},
  {id: 'Core', adj: 'core', one: 'core', many: false, day: 'time you train core', muscles: ['Core']},
];
const areaOf = muscle => AREAS.find(a => a.muscles.includes(muscle)) || null;
const SPLIT = [['Push', ['Chest', 'Shoulders', 'Triceps']], ['Pull', ['Lats', 'Upper back', 'Traps', 'Biceps', 'Forearms', 'Lower back']], ['Legs', AREAS[0].muscles], ['Core', ['Core']]];
/** Reps to have left when you stop, for each goal. Closer than this is never called a fault. */
const effortBand = goal => ({muscle: [1, 2], cut: [1, 2], endurance: [0, 2], power: [3, 6]}[goal.id] || [1, 3]);
const bandText = ([lo, hi]) => (hi - lo === 1 ? `${lo} or ${hi}` : `${lo} to ${hi}`);
const num1 = v => v.toFixed(1).replace(/\.0$/, ''), meanOf = l => l.reduce((t, v) => t + v, 0) / l.length, midOf = l => [...l].sort((a, b) => a - b)[Math.floor(l.length / 2)];
const liftName = n => n.replace(/ \((Barbell|Dumbbell|Machine|Cable|Bodyweight|Smith Machine)\)$/, ''), lowerFirst = s => s[0].toLowerCase() + s.slice(1);
const setWords = s => (s.kg > 0 ? `${kgText(s.kg)}${eachHand(s.ex) ? ' each hand' : ''} for ${s.reps}` : plainReps(s.reps)), plainReps = n => howMany(n, 'rep');
/** 1 rep left, 1.2 reps left. */
const repsLeft = v => (num1(v) === '1' ? '1 rep left' : `${num1(v)} reps left`), doWord = a => (a.many ? 'are' : 'is'), needWord = l => (l.length > 1 || /s$/.test(l[0]) ? 'need' : 'needs');

/* ---------- the sets ---------- */
/** Every working set of a list of workouts, in order, with what the checks need. n counts earlier sessions of that exercise. */
function reportSets(list) {
  const seen = {}, top = {}, out = [];
  for (const w of [...list].sort((a, b) => a.start - b.start)) {
    const blocks = blocksOf(w), mine = {};
    blocks.forEach((b, at) => {
      const e = findExercise(b.ex), g = gearOf(b.ex), light = loadOf(b) < 1;
      if (e.muscle === 'Cardio' || e.muscle === 'Other') return;
      let nth = 0;
      for (const s of b.sets) {
        if (s.type === 'warmup' || s.done === null || !(s.reps > 0 || s.secs > 0)) continue;
        const plain = (s.type === 'normal' || s.type === 'failure') && s.reps > 0 && !s.fast && !light && modelled(g), fresh = wasFresh(s, seen[b.ex] || 0), asked = plain && s.sug && s.sug.kg > 0 && s.kg > 0 && !fresh ? s.sug.kg : null;
        // On a new machine, doing just what it asked says nothing: how hard that was is down to its guess.
        const left = plain ? saidLeft(s) : null, counts = left !== null && !(fresh && !ownWeight(s) && s.reps <= s.sug.reps);
        out.push({w, t: w.start, block: b, at, of: blocks.length, ex: b.ex, muscle: e.muscle, kind: e.kind, kg: s.kg, reps: s.reps, done: s.done, type: s.type, plain, said: left !== null, left: counts ? Math.min(left, 8) : null, asked, sug: s.sug, n: seen[b.ex] || 0, offered: nth === 0 && asked && top[b.ex] && asked > top[b.ex] * 1.001 ? asked : null, fresh});
        nth++;
        if (plain) mine[b.ex] = Math.max(mine[b.ex] || 0, s.kg || 0);
      }
    });
    for (const ex of new Set(blocks.map(b => b.ex))) seen[ex] = (seen[ex] || 0) + 1;
    Object.assign(top, mine);
  }
  return out;
}
const withLeft = l => l.filter(s => s.left !== null), leftMean = l => { const x = withLeft(l); return x.length ? meanOf(x.map(s => Math.min(5, s.left))) : null; };

/* ---------- do your ratings add up? ---------- */
/** How the weights and reps themselves have moved, leaving every rating out: a straight line through each exercise's best set, on a log scale, and all of
 *  them together. {by, sd, weeks, sessions} or null. The first two sessions on something are finding the weight, so they don't count. */
function plainGrowth(sets) {
  const by = {};
  for (const s of sets) if (s.plain && s.n >= 2 && s.reps <= 30) { const load = s.kind === 'b' ? (s.kg || 0) + extraOn(gearOf(s.ex), s.t) : s.kg; if (!(load > 0)) continue; const d = by[s.ex] || (by[s.ex] = {}), v = Math.log(load * (1 + s.reps / 30)); d[s.t] = Math.max(d[s.t] ?? -9, v); }
  let W = 0, X = 0, first = Infinity, last = 0, n = 0;
  for (const d of Object.values(by)) {
    const p = Object.entries(d).map(([t, v]) => [t / WEEK, v]), N = p.length, long = N ? p[N - 1][0] - p[0][0] : 0;
    if (N < 5 || long < REPORT.stall - 2.5) continue;
    const mt = meanOf(p.map(x => x[0])), mv = meanOf(p.map(x => x[1])), tt = p.reduce((s, x) => s + (x[0] - mt) ** 2, 0), slope = p.reduce((s, x) => s + (x[0] - mt) * (x[1] - mv), 0) / tt;
    const wide = Math.max(0.02, Math.sqrt(p.reduce((s, x) => s + (x[1] - mv - slope * (x[0] - mt)) ** 2, 0) / (N - 2))), se = wide / Math.sqrt(tt);
    W += 1 / se ** 2; X += slope / se ** 2; n += N; first = Math.min(first, p[0][0]); last = Math.max(last, p[N - 1][0]);
  }
  return W ? {by: X / W * (last - first), sd: Math.sqrt(1 / W + 0.0008 ** 2) * (last - first), weeks: last - first, sessions: n} : null;
}
/** Sets that contradict their own rating, going only by weight and reps.
 *  beat: said n reps with L left, then did more than n + L later in the same exercise that day, no lighter. People undercount by about one rep (Halperin, 2021), so it takes at least one more than that.
 *  held: three sets in a row at one weight with nothing left, and the third matched the first. Reps fall by the third set even with five minutes' rest (Senna, 2011). */
function ratingTells(sets) {
  const blocks = new Map(), beat = [], held = []; let could = 0;
  for (const s of sets) if (s.plain) blocks.set(s.block, [...(blocks.get(s.block) || []), s]);
  for (const l of blocks.values()) {
    const taken = new Set();
    l.forEach((s, i) => {
      if (s.left === null || s.left > 3) return;
      const later = l.slice(i + 1).filter(x => (x.kg || 0) >= (s.kg || 0));
      if (!later.length) return;
      could++;
      const best = later.reduce((m, x) => (x.reps > m.reps ? x : m));
      if (best.reps >= s.reps + s.left + 1) { beat.push({ex: s.ex, t: s.t, kg: s.kg, reps: s.reps, left: s.left, then: best.reps, thenKg: best.kg}); taken.add(s); }
    });
    for (let i = 0; i + 2 < l.length; i++) { const x = l.slice(i, i + 3); if (x.every(s => s.left !== null && s.left <= 0.5 && (s.kg || 0) === (x[0].kg || 0)) && x[2].reps >= x[0].reps && x[0].reps >= 4 && !x.some(s => taken.has(s))) { held.push({ex: x[0].ex, t: x[0].t, kg: x[0].kg, reps: x.map(s => s.reps)}); i += 2; } }
  }
  return {beat, held, could, n: beat.length + held.length};
}
const nothingLeft = v => (v < 0.75 ? 'nothing left' : `${num1(v)} left`);
const tellText = t => { const x = t.beat[t.beat.length - 1], h = t.held[t.held.length - 1]; return x ? `On ${liftName(x.ex)} you did ${setWords(x)} and said ${nothingLeft(x.left)}. Then you did ${x.then}${x.thenKg > x.kg ? ` at ${kgText(x.thenKg)}` : ' at the same weight'}.` : h ? `On ${liftName(h.ex)} you said nothing left three sets in a row, at ${listOf(h.reps.map(String))} reps. Real failure costs you reps by the third set.` : ''; };
/** What you log beyond training, as reasons a muscle may stall, and what isn't logged and so can't be ruled out. */
function lifeFacts(now, from) {
  const T = dayKey(new Date(now)), days = n => [...Array(n)].map((_, i) => shift(T, -1 - i)), nights = Object.keys(sleepLog.nights).filter(k => k <= T && k >= dayKey(new Date(from))).map(k => sleepLog.nights[k].h), month = days(28);
  const full = month.filter(k => fullDay(loadDay(k), goalsOn(k).energy_kcal)), pg = full.filter(k => shownGoals(k).protein_g), protein = pg.filter(k => dayTotals(loadDay(k)).protein_g >= goalRange('protein_g', shownGoals(k).protein_g).lo).length;
  const trend = weightTrend(steadyWeights(), T, settings.goalSince), recent = month.map(sleptOn).filter(h => h !== undefined), low = !!lowKind();
  const oldest = training.list.filter(hasSets).reduce((m, w) => Math.min(m, w.start), now);
  return {sleep: nights.length >= 10 ? meanOf(nights) : null, recent: recent.length >= 7 ? meanOf(recent) : null, full: full.length, pg: pg.length, protein, trend, low, years: (now - oldest) / WEEK / 52};
}
/** One area over the last 12 weeks: {state, ...}. States: need (not enough to say), easy (not logged as hard), grows, close, reason (an honest explanation), unsure (can't rule some out), off (nothing else explains it). */
function ratingsCheck(area, sets, now, change, life) {
  const mine = sets.filter(s => area.muscles.includes(s.muscle) && s.plain), rated = withLeft(mine), out = {area: area.id, n: rated.length, left: leftMean(mine)};
  if (!mine.length) return null;
  const span = rated.length ? (rated[rated.length - 1].t - rated[0].t) / WEEK : 0;
  // Only from when you began saying how hard it was.
  const since = rated.length ? mine.filter(s => s.t >= rated[0].t) : [], growth = plainGrowth(since), tells = ratingTells(since);
  Object.assign(out, {span, growth, tells, tell: tellText(tells)});
  if (rated.length < REPORT.effort || rated.length < since.length / 2) return {...out, state: 'need', have: rated.length, needs: Math.max(REPORT.effort, Math.ceil(since.length / 2)), unit: 'sets with effort'};
  if (out.left > REPORT.hard + 0.25) return {...out, state: 'easy'};
  if (span < REPORT.stall - 0.5) return {...out, state: 'need', have: Math.floor(span), needs: REPORT.stall, unit: 'weeks of effort'};
  if (!growth || growth.weeks < REPORT.stall - 2.5 || !change) return {...out, state: 'need', have: 0, needs: 0, unit: ''};
  const up = growth.by > growth.sd && growth.by >= REPORT.up, flat = growth.by < REPORT.flat && growth.by + growth.sd < REPORT.flatMost && change.by < Math.max(REPORT.up, change.sd);
  if (up) return {...out, state: 'grows'};
  if (!flat) return {...out, state: 'close'};
  const weeks = Math.max(1, (now - since[0].t) / WEEK), main = area.muscles.filter(m => PLAN_MUSCLES.includes(m)), week = muscleSets(tracked(), since[0].t, now + 1, findExercise), used = main.filter(m => week[m] > 0), a = meanOf(used.map(m => week[m] / weeks));
  const days = [...new Set(since.map(s => s.t)), now], gap = Math.max(...days.slice(1).map((t, i) => (t - days[i]) / 864e5)), why = [];
  if (gap >= REPORT.off) why.push(`You had ${Math.round(gap)} days off ${area.one}.`);
  if (a < REPORT.few) why.push(`You only do about ${num1(a)} sets a week${used.length > 1 ? ' for each muscle' : ''}, which may be too few to grow on.`);
  if (a > REPORT.many) why.push(`You do about ${Math.round(a)} sets a week${used.length > 1 ? ' for each muscle' : ''}, which may be more than you recover from.`);
  if (life.sleep !== null && life.sleep < REPORT.sleep) why.push(`You've slept ${num1(life.sleep)} hours a night.`);
  if (settings.aim === 'lose' || (life.trend.ready && life.trend.percent < -0.2)) why.push("You're losing weight, and gains are often slower then.");
  else if (life.low) why.push('Your food log is lower than training needs.');
  if (growth.by < -REPORT.up && growth.by < -growth.sd) why.push("You're getting weaker, which more often comes from being run down, unwell or short on rest than from easy sets.");
  if (life.years >= REPORT.years) why.push(`You've logged ${Math.floor(life.years)} years of lifting, and gains slow down with years.`);
  const unseen = [life.sleep === null && 'sleep', !life.trend.ready && life.full < 7 && 'food or body weight'].filter(Boolean), sure = tells.n >= REPORT.tells && tells.n >= tells.could * 0.1;
  return {...out, state: why.length ? 'reason' : unseen.length && !sure ? 'unsure' : 'off', why, unseen, sure, sets: a, weeks: Math.round(growth.weeks)};
}
/** One set that settles it: on a machine if you use one, as that's the safe place to fail. */
function provingSet(area, sets) {
  const l = sets.filter(s => area.muscles.includes(s.muscle) && s.left !== null && s.left <= 3 && s.reps >= 4), n = {};
  for (const s of l) n[s.ex] = (n[s.ex] || 0) + (['Machine', 'Cable'].includes(findExercise(s.ex).equip) ? 1000 : 1);
  const ex = Object.keys(n).sort((a, b) => n[b] - n[a] || (a < b ? -1 : 1))[0], s = l.filter(x => x.ex === ex).pop();
  if (!s) return null;
  const e = findExercise(ex), most = s.reps + Math.ceil(s.left), guard = e.equip === 'Barbell' || e.equip === 'Dumbbell' ? ' Use safety bars or have someone spot you.' : '';
  return {t: 'Take one set to real failure', s: `Last set of ${liftName(ex)}, ${s.kg > 0 ? `${kgText(s.kg)}, ` : ''}until it won't move. Last time you did ${s.reps} and said ${nothingLeft(s.left)}, so it should end around ${most}. Get ${most + 2} or more and your ratings are off.${guard}`};
}

/* ---------- the whole report ---------- */
let reportMemo = {on: []};
/** Everything the page shows, as words and numbers. now is a time, so a test can fix it. */
function trainingReport(now = Date.now()) {
  const T = dayKey(new Date(now)), goal = trainGoal(), band = effortBand(goal), list = tracked().filter(w => hasSets(w) && w.start <= now);
  const on = [T, training.list, gear.list, learned, body.days, sleepLog.nights, settings, profile];
  if (on.some((x, i) => x !== reportMemo.on[i])) reportMemo = {on, all: reportSets(list), model: list.length ? modelRead(now) : null, ripe: Object.fromEntries(GROUPS.map(m => [m, muscleMaturity(m)]))};
  const {all, model, ripe} = reportMemo;
  if (!all.length) return {state: 'empty', goal: goal.name, weeks: REPORT.weeks, head: 'Nothing to judge yet.', lead: 'Log a workout and this starts working out how you train.', levels: {}, locks: [], can: []};
  const from = now - REPORT.weeks * WEEK, first = all[0].t, age = (now - first) / WEEK, span = Math.max(1, Math.min(REPORT.weeks, age)), sets = all.filter(s => s.t >= from), quarter = all.filter(s => s.t >= now - READ.weeks * WEEK), works = list.filter(w => w.start >= from);
  const weekly = muscleSets(list, from, now + 1, findExercise), per = m => (weekly[m] || 0) / span, trained = PLAN_MUSCLES.filter(m => all.some(s => s.muscle === m) || per(m) > 0), life = lifeFacts(now, now - READ.weeks * WEEK);
  const rated = withLeft(sets), said = sets.filter(s => s.said).length, could = sets.filter(s => s.plain).length, inArea = (l, a) => l.filter(s => a.muscles.includes(s.muscle)), notIn = (l, a) => l.filter(s => !a.muscles.includes(s.muscle));
  // ---- strength over the last weeks, where both the muscle and the change are known
  const changes = Object.fromEntries((model ? model.muscles : []).map(x => [x.muscle, x.change && ripe[x.muscle].known && (now - x.change.since) / WEEK >= 4 ? {...x.change, weeks: (now - x.change.since) / WEEK} : null]));
  const together = ms => { const l = ms.map(m => changes[m]).filter(Boolean); return l.length ? {by: meanOf(l.map(c => c.by)), sd: meanOf(l.map(c => c.sd)), weeks: Math.max(...l.map(c => c.weeks))} : null; };
  // How much stronger some muscles got: the model's answer or the weights and reps themselves, whichever is surer.
  const rise = ms => { const c = together(ms), g = plainGrowth(quarter.filter(s => ms.includes(s.muscle))); return g && (!c || g.sd < c.sd) ? g : c; };
  const changeShort = c => (!c ? 'Not yet' : Math.abs(c.by) < c.sd ? 'No clear change' : `${c.by > 0 ? 'Up' : 'Down'} ${pct0(Math.exp(c.by) - 1)}`), grew = c => !!c && c.by >= c.sd;
  // ---- an area against everything else, on five measures
  const share = (l, ok) => (l.length ? l.filter(ok).length / l.length : null), plans = works.flatMap(w => (Array.isArray(w.plan) ? w.plan : []).map(p => ({...p, w, muscle: findExercise(p.ex).muscle}))), kept = l => { const n = l.reduce((t, p) => t + p.sets, 0); return {n, v: n ? l.reduce((t, p) => t + p.did, 0) / n : null}; };
  const compare = a => {
    const mine = inArea(sets, a), rest = notIn(sets, a), L = leftMean(mine), R = leftMean(rest), took = l => { const x = l.filter(s => s.asked); return {n: x.length, v: share(x, s => s.kg >= s.asked * 0.985)}; }, t1 = took(mine), t2 = took(rest), k1 = kept(plans.filter(p => a.muscles.includes(p.muscle))), k2 = kept(plans.filter(p => !a.muscles.includes(p.muscle)));
    const main = a.muscles.filter(m => trained.includes(m)), others = trained.filter(m => !a.muscles.includes(m)), v1 = main.length ? meanOf(main.map(per)) : 0, v2 = others.length ? meanOf(others.map(per)) : 0, c1 = rise(main), c2 = rise(others), n1 = withLeft(mine).length, n2 = withLeft(rest).length, of = v => (v === null ? 'Not yet' : pct0(v)), top = Math.max(12, v1, v2);
    const rows = [
      {k: 'left', name: 'Reps left when you stop', a: L === null ? 'Not yet' : num1(L), pa: (L || 0) / 5, b: R === null ? 'Not yet' : num1(R), pb: (R || 0) / 5, behind: n1 >= REPORT.effort && n2 >= REPORT.effort && L - R >= REPORT.gap && L > band[1] + REPORT.over},
      {k: 'took', name: 'Took the weight it suggested', a: of(t1.v), pa: t1.v || 0, b: of(t2.v), pb: t2.v || 0, behind: t1.n >= 6 && t2.n >= 6 && t2.v - t1.v >= REPORT.took},
      {k: 'kept', name: 'Planned sets you did', a: of(k1.v), pa: k1.v || 0, b: of(k2.v), pb: k2.v || 0, behind: k1.n >= 8 && k2.n >= 8 && k2.v - k1.v >= REPORT.kept},
      {k: 'sets', name: 'Sets a week for each muscle', a: num1(v1), pa: v1 / top, b: num1(v2), pb: v2 / top, behind: others.length > 0 && v1 < REPORT.sets && v1 < v2 * REPORT.volume},
      {k: 'up', name: `Stronger over ${Math.round(Math.max(c1 ? c1.weeks : 0, c2 ? c2.weeks : 0)) || READ.weeks} weeks`, a: changeShort(c1), pa: c1 && grew(c1) ? Math.min(1, c1.by * 10) : 0, b: changeShort(c2), pb: c2 && grew(c2) ? Math.min(1, c2.by * 10) : 0, behind: !!c1 && grew(c2) && !grew(c1) && c2.by - c1.by >= Math.max(c1.sd, 0.02)},
    ];
    return {area: a, rows, n: n1, rest: n2, left: L, other: R, judged: n1 >= REPORT.effort && n2 >= REPORT.effort, behind: rows.filter(r => r.behind).map(r => r.k), kept: k1, took: t1, weekly: v1, weeklyRest: v2, change: c1};
  };
  const versus = AREAS.map(compare), about = id => versus.find(v => v.area.id === id), called = age >= REPORT.weeks - 0.3 ? versus.filter(v => v.judged && v.behind.length >= REPORT.behind).sort((x, y) => y.behind.length - x.behind.length || (y.left - y.other) - (x.left - x.other)) : [], slack = called[0] || null;
  const checks = AREAS.map(a => ratingsCheck(a, quarter, now, together(a.muscles), life)).filter(Boolean), sinking = checks.filter(c => c.state === 'reason' && c.growth.by < -REPORT.up && c.growth.by < -c.growth.sd);
  // When half of you is getting weaker, you're run down, and a flat area next to it is no sign of easy sets.
  if (sinking.length * 2 >= checks.length) for (const c of checks) if (['off', 'unsure'].includes(c.state) && !c.sure) { c.state = 'reason'; c.why = ['The rest of you is getting weaker too, which more often comes from being run down, unwell or short on rest than from easy sets.']; }
  const off = checks.filter(c => c.state === 'off').sort((x, y) => y.tells.n - x.tells.n || y.n - x.n), unsure = checks.filter(c => c.state === 'unsure'), held = checks.filter(c => c.state === 'reason');
  /** The areas a finding covers, as they're said: "back and arms", or none when it's most of you. */
  const covers = l => (l.length > 2 ? null : l.map(c => AREAS.find(a => a.id === c.area)));
  const none = AREAS.slice(0, 4).filter(a => sets.length >= 40 && !inArea(sets, a).length && meanOf(a.muscles.filter(m => PLAN_MUSCLES.includes(m)).map(per)) < 1)[0], overall = leftMean(sets), early = age < REPORT.weeks - 0.3 || list.length < 6;
  const state = none && !early ? 'none' : early ? 'early' : rated.length < REPORT.total ? 'locked' : slack ? 'slack' : off.length ? 'off' : overall > band[1] + REPORT.over ? 'easy' : unsure.length ? 'unsure' : held.length ? 'held' : 'good';
  const isAim = goal.id === 'muscle' || goal.id === 'cut', aimed = {muscle: 'build muscle', strength: 'get stronger', general: 'stay fit', cut: 'keep your muscle', endurance: 'last longer', power: 'get more powerful', bone: 'build bone'}[goal.id], reach = trained.filter(m => per(m) >= REPORT.sets - 0.25), twice = trained.filter(m => new Set(sets.filter(s => { const e = findExercise(s.ex); return e.muscle === m || (e.more || []).includes(m); }).map(s => s.t)).size / span >= 1.75);
  // ---- the headline
  const legs = slack && slack.area, offA = off[0] && AREAS.find(a => a.id === off[0].area), missed = could - said;
  const offLead = c => { const a = AREAS.find(x => x.id === c.area); return `You log ${a.adj} sets with ${nothingLeft(c.left)}, but you're lifting about the same as ${c.weeks} weeks ago. ${life.sleep !== null || life.trend.ready || life.full >= 7 ? `${[life.sleep !== null && 'Sleep', (life.trend.ready || life.full >= 7) && 'food', 'time off', 'how many sets you do'].filter(Boolean).reduce((s, x, i, l) => s + (i ? (i === l.length - 1 ? ' and ' : ', ') : '') + (i ? x : upWord(x)), '')} don't explain it.` : "Time off and how many sets you do don't explain it."} ${c.sure ? "And some sets beat their own rating." : "Most likely you have more in you than you're saying. If you've lifted for years, though, gains this slow can be normal."}`; };
  const upWord = s => s[0].toUpperCase() + s.slice(1);
  const words = {
    none: () => [`You don't train ${none.one}.`, `Not one set in ${REPORT.weeks} weeks, next to ${howMany(sets.length, 'set')} for the rest of you. If that's an injury, ignore this. If not, there's your answer.`],
    early: () => [`${howMany(list.length, 'workout')} in. You're not getting judged yet.`, `Straight answers need ${REPORT.weeks} weeks of training and at least 6 workouts. You've done ${age < 1 ? howMany(Math.max(1, Math.ceil(age * 7)), 'day') : howMany(Math.floor(age), 'week')}.`],
    locked: () => [missed === could ? `All ${could.toLocaleString('en-AU')} of your sets are a mystery.` : `${missed.toLocaleString('en-AU')} of your ${could.toLocaleString('en-AU')} sets are a mystery.`, `You logged the weight and reps, but not how hard they were. So this can't tell you if you're pushing hard enough to ${aimed}.`],
    slack: () => [slack.behind.includes('left') ? `Your ${legs.one} ${doWord(legs)} getting the easy version of you.` : slack.behind.includes('kept') ? `You keep skipping ${legs.one}.` : `Your ${legs.one} ${doWord(legs)} an afterthought.`,
      `${slack.behind.includes('left') ? `You stop ${legs.adj} sets with ${repsLeft(slack.left)}. Everywhere else you stop with ${num1(slack.other)}.` : slack.behind.includes('kept') ? `You did ${pct0(slack.kept.v)} of your planned ${legs.adj} sets.` : `Each muscle there gets ${num1(slack.weekly)} sets a week. The rest get ${num1(slack.weeklyRest)}.`}${overall !== null && slack.other <= band[1] + REPORT.over ? ` The rest of you is trained hard enough to ${aimed}. Your ${legs.one} ${legs.many ? "aren't" : "isn't"}.` : ''}`],
    off: () => [`Your ${covers(off) ? listOf(covers(off).map(a => a.adj)) : 'hard'} sets ${off[0].sure ? '' : 'probably '}aren't as hard as you say.`, offLead(off[0])],
    unsure: () => { const l = covers(unsure), c = unsure[0], a = AREAS.find(x => x.id === c.area); return [`You say it's hard. Your ${l ? listOf(l.map(x => x.one)) : 'strength'} ${l && (l.length > 1 || l[0].many) ? "aren't" : "isn't"} moving.`, `You log ${a.adj} sets with ${nothingLeft(c.left)}, but you're lifting about the same as ${c.weeks} weeks ago. Either you have more in you than you're saying, or it's something you don't log yet: ${listOf(c.unseen)}.`]; },
    held: () => { const c = held[0], a = AREAS.find(x => x.id === c.area); return ['Your effort looks fine. Something else is holding you back.', `Your ${a.one} ${a.many ? "haven't" : "hasn't"} got stronger in ${c.weeks} weeks. ${c.why.join(' ')}`]; },
    easy: () => ["You're leaving too much in the tank.", `You stop with ${repsLeft(overall)} on average. To ${aimed}, stop with ${bandText(band)}.`],
    good: () => { const v = versus.filter(x => x.n || inArea(sets, x.area).length), every = v.every(x => x.judged); return [every ? 'You push every muscle. Keep it up.' : "You're pushing hard. Keep it up.", `You stop with ${repsLeft(overall)} on average, which is hard enough to ${aimed}.${every ? '' : ` Not enough effort logged yet to judge your ${listOf(v.filter(x => !x.judged).map(x => x.area.one))}.`}${checks.some(c => c.state === 'close') && !checks.some(c => c.state === 'grows') ? " It isn't clear yet that you're getting stronger, so keep rating your sets." : ''}`]; },
  }, [head, lead] = words[state]();
  // ---- the comparison: whoever was called out, or else the area furthest behind
  const show = state === 'slack' ? slack : state === 'good' || state !== 'none' && state !== 'early' && state !== 'locked' ? versus.filter(v => v.judged).sort((x, y) => (y.left - y.other) - (x.left - x.other))[0] || null : null;
  const hintLeft = show && `From ${howMany(show.n, 'set')} for your ${show.area.one} and ${show.rest} others with effort logged. In studies, people usually had about 1 more rep in them than they thought.`;
  // ---- what to do about it
  const fixes = [], fix = (t, s) => fixes.push({t, s});
  if (state === 'none') fix(`Do ${howMany(2, 'exercise')} for your ${none.one} this week`, `Three sets of each is a start. Pick any you like.`);
  if (state === 'slack') {
    const mine = inArea(sets, legs), easy = [...mine].reverse().find(s => s.left !== null && s.left > band[1] && s.reps > 0), shy = [...mine].reverse().find(s => s.asked && s.kg < s.asked * 0.985), skipped = plans.filter(p => legs.muscles.includes(p.muscle) && p.did < p.sets), bySkip = {}, short = legs.muscles.filter(m => PLAN_MUSCLES.includes(m) && per(m) < REPORT.sets - 0.5);
    if (slack.behind.includes('left') && easy) fix(`Stop with ${bandText(band)} left`, `Your last easy one was ${liftName(easy.ex)}, ${setWords(easy)} with ${num1(easy.left)} left. You had ${Math.floor(easy.reps + easy.left)} or so in you.`);
    if (slack.behind.includes('took') && shy) fix('Take the weight it gives you', `It asked for ${kgText(shy.asked)} on ${liftName(shy.ex)}. You did ${kgText(shy.kg)}.`);
    for (const p of skipped) { const x = bySkip[p.ex] || (bySkip[p.ex] = {n: 0, of: 0}); x.n += p.sets - p.did; }
    for (const p of plans) if (bySkip[p.ex]) bySkip[p.ex].of += p.sets;
    const worst = Object.entries(bySkip).sort((a, b) => b[1].n - a[1].n || (a[0] < b[0] ? -1 : 1))[0];
    if (slack.behind.includes('kept') && worst) fix(`Don't skip ${liftName(worst[0])}`, `You left out ${worst[1].n} of its ${howMany(worst[1].of, 'planned set')}.`);
    if (slack.behind.includes('sets') && isAim && short.length) { const days = new Set(mine.map(s => s.t)).size / span, l = short.sort((a, b) => per(a) - per(b)).slice(0, 2); fix(days < 1.5 ? `Train ${legs.one} twice a week` : `Add sets for your ${legs.one}`, `${listOf(l.map((m, i) => `${i ? m.toLowerCase() : m} ${needWord([m])} ${Math.ceil(REPORT.sets - per(m))} more`))} sets a week to reach ${REPORT.sets}.`); }
  }
  if (state === 'easy') { const x = [...sets].reverse().find(s => s.left !== null && s.left > band[1]); if (x) fix(`Stop with ${bandText(band)} left`, `Your last easy one was ${liftName(x.ex)}, ${setWords(x)} with ${num1(x.left)} left. You had ${Math.floor(x.reps + x.left)} or so in you.`); const shy = [...sets].reverse().find(s => s.asked && s.kg < s.asked * 0.985); if (shy) fix('Take the weight it gives you', `It asked for ${kgText(shy.asked)} on ${liftName(shy.ex)}. You did ${kgText(shy.kg)}.`); }
  if (state === 'off') { const p = provingSet(offA, quarter); if (p) fixes.push(p); fix('Then rate your sets against that', 'If it was further than you thought, take a rep or two off what you call your limit.'); }
  if (state === 'unsure') { const p = provingSet(AREAS.find(a => a.id === unsure[0].area), quarter), l = unsure[0].unseen; if (p) fixes.push(p); fix(`Log ${listOf(l)}`, `Then ${l.length > 1 ? 'they' : 'it'} can be ruled out, or blamed.`); }
  // ---- ratings against growth
  const RATE = {grows: ['Adds up', 'good'], easy: ['Not logged as hard', ''], close: ['Too close to call', 'grey'], need: ['Not yet', 'grey'], reason: ['Honest reason', ''], unsure: ["Doesn't add up yet", 'warn'], off: ["Doesn't add up", 'warn']};
  const moved = g => `${g.by < -g.sd ? 'Weights and reps are down' : g.by > g.sd ? `Weights and reps are up ${pct0(Math.exp(g.by) - 1)}` : 'Weights and reps are flat'} over ${Math.round(g.weeks)} weeks`;
  const truthRow = c => ({name: c.area, tone: RATE[c.state][1], value: RATE[c.state][0], small: c.state === 'need' ? (c.needs ? `${c.have} of ${c.needs} ${c.unit}` : 'Needs more sessions of the same exercises') : `You say ${nothingLeft(c.left)}. ${c.state === 'easy' ? `That's not a hard set, so there's nothing to check.` : `${moved(c.growth)}.`}${c.state === 'reason' ? ` ${c.why.join(' ')}` : c.state === 'unsure' ? ` Log ${listOf(c.unseen)} too, so ${c.unseen.length > 1 ? 'they' : 'it'} can be ruled out.` : ''}`});
  const tells = checks.filter(c => c.tells.n), worstTell = [...tells].sort((a, b) => b.tells.n - a.tells.n)[0], count = tells.reduce((n, c) => n + c.tells.n, 0);
  const truth = {rows: checks.map(truthRow), on: rated.length > 0, tell: count ? `${howMany(count, 'time')} in ${READ.weeks} weeks a set did better than its own rating allowed. ${worstTell.tell}` : '', fix: off.length && state !== 'off' ? provingSet(AREAS.find(a => a.id === off[0].area), quarter) : null, also: off.length && state !== 'off' ? `Your ${covers(off) ? listOf(covers(off).map(a => a.adj)) : 'hard'} sets ${off[0].sure ? '' : 'probably '}aren't as hard as you say. ${offLead(off[0])}` : ''};
  // ---- on track for the goal
  const track = [], add = (name, small, value, tone) => track.push({name, small, value, tone}), upper = {id: 'Upper body', muscles: AREAS.slice(1, 5).flatMap(a => a.muscles)}, halves = [upper, AREAS[0]], starts = works.map(w => w.start), gaps = [...starts, now].slice(1).map((t, i) => (t - starts[i]) / 864e5), longest = gaps.length ? Math.floor(Math.max(...gaps)) : null, aWeek = works.length / span;
  add('Turning up', `${howMany(works.length, 'workout')} in ${howMany(Math.max(1, Math.round(span)), 'week')}`, aWeek >= 2 ? 'On track' : aWeek >= 1 ? 'Half way' : 'Low', aWeek >= 2 ? 'good' : 'warn');
  for (const h of halves) { const l = inArea(sets, h), n = withLeft(l).length, v = leftMean(l); if (l.length) add(`${h.id === 'Legs' ? 'Leg' : 'Upper body'} effort`, n >= REPORT.effort ? `${repsLeft(v)}${off.some(c => (c.area === 'Legs') === (h.id === 'Legs')) ? ', if your ratings are right' : ''}. Aim for ${bandText(band)}` : `Effort logged on ${n} of ${REPORT.effort} sets needed`, ...(n < REPORT.effort ? ['Not yet', 'grey'] : v > band[1] + REPORT.over ? ['Too easy', 'warn'] : off.some(c => (c.area === 'Legs') === (h.id === 'Legs')) ? ['In doubt', 'warn'] : ['On track', 'good'])); }
  const rung = (n, of) => (n >= of * 0.8 ? ['On track', 'good'] : n >= of * 0.4 ? ['Half way', 'warn'] : ['Low', 'warn']);
  if (isAim) add('Weekly sets', `${reach.length} of ${PLAN_MUSCLES.length} muscles reach ${REPORT.sets} a week`, ...rung(reach.length, PLAN_MUSCLES.length)); else add('Twice a week', `${twice.length} of ${PLAN_MUSCLES.length} muscles are trained about twice a week`, ...rung(twice.length, PLAN_MUSCLES.length));
  { const l = halves.map(h => [h.id, rise(h.muscles)]).filter(x => x[1]), n = l.filter(x => grew(x[1])).length; add('Getting stronger', l.length ? l.map(([id, c]) => `${id}: ${changeShort(c).toLowerCase()}`).join('. ') : 'Needs a few more weeks of the same exercises', !l.length ? 'Not yet' : n === l.length ? 'On track' : n ? 'Half way' : 'Flat', !l.length ? 'grey' : n === l.length ? 'good' : 'warn'); }
  if (!life.low && life.pg >= 5) add('Protein', `In your range on ${life.protein} of ${howMany(life.pg, 'full day')}`, life.protein >= life.pg * 0.7 ? 'On track' : 'Under your goal', life.protein >= life.pg * 0.7 ? 'good' : ''); else if (!life.low) add('Protein', 'Needs 5 full days of food in 4 weeks', 'Not yet', 'grey');
  if (!life.low && settings.weight && settings.aim && life.trend.ready) { const [lo, hi] = weightTarget(settings.aim, life.trend.avg), v = life.trend.perWeek, near = Math.abs(v) < 0.05; add('Body weight', near ? 'Holding steady' : `${v > 0 ? 'Up' : 'Down'} ${Math.abs(v).toFixed(1)} kg a week`, v >= lo && v <= hi ? 'On track' : v < lo ? 'Below your aim' : 'Above your aim', v >= lo && v <= hi ? 'good' : ''); }
  if (life.recent !== null) add('Sleep', `${Math.floor(life.recent)} h ${Math.round(life.recent % 1 * 60)} min a night. Adults need 7 or more`, life.recent >= 7 ? 'On track' : 'Short', life.recent >= 7 ? 'good' : ''); else add('Sleep', 'Needs 7 nights in 4 weeks', 'Not yet', 'grey');
  // ---- how hard, muscle by muscle
  const dots = trained.map(m => { const l = withLeft(sets.filter(s => s.muscle === m)); return {name: m, n: l.length, v: l.length ? leftMean(l) : null}; }).filter(x => x.n >= 3).sort((a, b) => a.v - b.v);
  const levels = Object.fromEntries(dots.map(x => [x.name, Math.max(0.12, 1 - Math.max(0, x.v - 0.5) / 4)]));
  // ---- what you do
  const long = works.filter(w => w.end > w.start).map(sessionMinutes).filter(m => m >= 5 && m < 300), parts = SPLIT.map(([name, ms]) => ({name, n: sets.filter(s => ms.includes(s.muscle)).length})), use = {}, reps = sets.filter(s => s.plain).map(s => s.reps).sort((a, b) => a - b), rests = [];
  for (const s of sets) use[s.ex] = (use[s.ex] || 0) + 1;
  const go = Object.entries(use).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
  sets.forEach((s, i) => { const p = sets[i - 1]; if (p && p.block === s.block && p.done > 1e9 && s.done > p.done) { const r = (s.done - p.done) / 1000; if (r >= 20 && r <= 900) rests.push(r); } });
  const does = {sets: sets.length, workouts: works.length, minutes: long.length ? Math.round(meanOf(long)) : null, parts, week: trained.map(m => ({name: m, v: per(m)})).sort((a, b) => b.v - a.v || (a.name < b.name ? -1 : 1)), line: isAim ? REPORT.sets : null, rows: []};
  if (go) does.rows.push({name: 'Your go-to', small: `${howMany(go[1], 'set')} in ${howMany(Math.max(1, Math.round(span)), 'week')}`, value: liftName(go[0])});
  if (reps.length >= 8) { const lo = reps[Math.floor(reps.length * 0.25)], hi = reps[Math.floor(reps.length * 0.75)], [a, b] = goal.ok; does.rows.push({name: 'Usual reps', small: lo >= a && hi <= b ? `Fits your goal, ${lowerFirst(goal.name)}` : `Your goal, ${lowerFirst(goal.name)}, suits ${a} to ${b}`, value: lo === hi ? `${lo}` : `${lo} to ${hi}`}); }
  if (rests.length >= 10) { const r = midOf(rests); does.rows.push({name: 'From one set to the next', small: 'Tick to tick, so it includes doing the set', value: r < 60 ? `${Math.round(r)} s` : `${Math.floor(r / 60)} min ${Math.round(r % 60 / 5) * 5 % 60} s`}); }
  // ---- habits
  const habits = [], habit = (name, small, value, tone = '') => habits.push({name, small, value, tone});
  if (longest !== null && works.length > 1) habit(longest <= 5 ? 'You turn up' : longest >= 10 ? 'You disappear' : 'You mostly turn up', `The longest you went without a workout in ${REPORT.weeks} weeks`, howMany(longest, 'day'), longest <= 5 ? 'good' : longest >= 10 ? 'warn' : '');
  { const multi = rated.filter(s => s.of >= 3), a = multi.filter(s => s.at === 0), b = multi.filter(s => s.at === s.of - 1); if (a.length >= 8 && b.length >= 8) { const x = leftMean(a), y = leftMean(b), d = y - x; habit(d >= 0.7 ? 'You coast at the end' : d <= -0.7 ? 'You start slow' : "You don't fade", `${repsLeft(x)} on your first exercise, ${num1(y)} on your last`, d >= 0.7 ? 'Fades' : d <= -0.7 ? 'Finishes harder' : 'No fade', d >= 0.7 ? 'warn' : 'good'); } }
  for (const h of halves) { const o = inArea(sets, h).filter(s => s.offered), n = o.filter(s => s.kg >= s.offered * 0.985).length, name = h.id === 'Legs' ? 'legs' : 'upper body'; if (o.length >= 4) habit(n >= o.length * 0.75 ? `You back yourself on ${name}` : n <= o.length * 0.5 ? `You play it safe on ${name}` : `You sometimes go up on ${name}`, 'Times you took a heavier weight when offered one', `${n} of ${o.length}`, n >= o.length * 0.75 ? 'good' : n <= o.length * 0.5 ? 'warn' : ''); }
  { const lost = plans.map(p => ({a: areaOf(p.muscle), n: p.sets - p.did})).filter(x => x.a && x.n > 0), all1 = lost.reduce((t, x) => t + x.n, 0), planned = plans.reduce((t, p) => t + p.sets, 0), by = {}; for (const x of lost) by[x.a.id] = (by[x.a.id] || 0) + x.n; const w = Object.entries(by).sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))[0];
    if (planned >= 20) { if (!all1) habit('You finish what you plan', 'Sets in your routines that you did', 'All of them', 'good'); else if (all1 >= 5 && w[1] >= all1 * 0.5) habit(`${w[0]} ${AREAS.find(a => a.id === w[0]).many ? 'are' : 'is'} what you skip`, `Of the ${all1} planned sets you skipped`, `${w[1]}`, 'warn'); else habit(all1 < planned * 0.1 ? 'You finish what you plan' : 'You cut workouts short', 'Planned sets you did', `${planned - all1} of ${planned}`, all1 < planned * 0.1 ? 'good' : 'warn'); } }
  // ---- what the model knows
  const day = model ? model.day.map(d => ({name: d.name, small: d.text, value: DAY_STATE[d.state], tone: d.state === 'start' ? 'grey' : ''})) : [];
  const knows = model ? {accuracy: model.accuracy.text, lifts: model.lifts.filter(l => l.max && !maturityFresh(l.ex)).slice(0, 4).map((l, i) => ({name: liftName(l.ex), small: i ? '' : 'What you could lift once today', value: `${kgText(roundKg(l.max))} ± ${kgText(Math.max(1, Math.round(l.max * l.sd)))}`})),
    pairs: model.pairs.filter(p => !p.same).sort((a, b) => b.by / b.sd - a.by / a.sd).slice(0, 3).map(p => ({name: p.hi, small: `Than ${p.lo}, give or take ${pct0(p.sd)}. The same you, a different machine`, value: `${pct0(1 - 1 / (1 + p.by))} lighter`})),
    muscles: (() => {
      const met = PLAN_MUSCLES.filter(m => trained.includes(m)), clear = met.filter(m => changes[m] && Math.abs(changes[m].by) >= changes[m].sd), close = met.filter(m => changes[m] && !clear.includes(m)), early = met.filter(m => !changes[m]), names = l => { const t = listOf(l.map(lowerFirst)); return t[0].toUpperCase() + t.slice(1); };
      return [...clear.map(m => ({name: m, small: `Over ${Math.round(changes[m].weeks)} weeks, give or take ${pct0(changes[m].sd)}`, value: changeShort(changes[m]), tone: grew(changes[m]) ? 'good' : ''})),
        ...(close.length ? [{name: 'Growth too close to call', small: `${names(close)}. A single muscle has to change by about ${pct0(meanOf(close.map(m => changes[m].sd)))} before the model is sure`, value: '', tone: ''}] : []), ...(early.length ? [{name: 'Not known yet', small: `${names(early)}. Needs a few more weeks`, value: '', tone: 'grey'}] : [])];
    })(),
    moved: model.moved.slice(0, 2).map(x => ({name: liftName(x.ex), small: `For you it works ${x.moves[0].muscle.toLowerCase()} ${x.moves[0].now > x.moves[0].was ? 'more' : 'less'} than it does for most people`, value: `${pct0(x.moves[0].was)} to ${pct0(x.moves[0].now)}`})), balance: model.balance} : null;
  // ---- what's locked, by true counts
  const locks = reportLocks(sets, quarter, rated, works, trained, checks);
  const can = [track[0], track.find(x => x.name === 'Weekly sets' || x.name === 'Twice a week'), sets.length >= 20 && (() => { const v = parts[2].n / sets.length; return {name: 'Legs', small: `${pct0(v)} of your sets`, value: v < 0.2 ? 'Low' : 'Fine', tone: v < 0.2 ? 'warn' : 'good'}; })()].filter(Boolean);
  const weak = ['Sleep', 'Protein', 'Weekly sets', 'Twice a week', 'Getting stronger', 'Turning up'].map(n => track.find(x => x.name === n)).find(x => x && !['On track', 'Not yet'].includes(x.value)), sleepy = model && model.day.find(d => d.k === 'sleep' && (d.state === 'clear' || d.state === 'likely'));
  const watch = state === 'good' && weak ? `${weak.name}: ${lowerFirst(weak.small)}.${weak.name === 'Sleep' && sleepy ? ` ${sleepy.text}` : ''}` : '';
  return {state, area: legs ? legs.id : off.length && state === 'off' ? offA.id : null, goal: goal.name, weeks: REPORT.weeks, head, lead, levels, compare: show && {name: show.area.id, rows: show.rows, hint: hintLeft, bad: state === 'slack'}, fixTitle: state === 'slack' ? `Fix it next ${legs.day}` : state === 'off' || state === 'unsure' ? 'Prove it' : 'Fix it', fixes, truth, track, trackTitle: `Are you on track to ${aimed}?`,
    dots: {rows: dots, band, text: `${bandText(band)} left`, hint: `You logged effort on ${said} of ${howMany(could, 'set')}.`}, does, habits, day, knows, locks, can, watch, said, could, missed: missed > could * 0.4 ? missed : 0, line: reportLine(state, slack, off[0] || unsure[0] || held[0], {said, could, overall, none, list, weak})};
}
const roundKg = kg => (settings.lb ? Math.round(kg * 2.20462) / 2.20462 : Math.round(kg)), maturityFresh = ex => { const m = maturity(ex); return !m || !m.known; };
/** The one line under the headline on Train. */
function reportLine(state, slack, off, {said, could, overall, none, list, weak}) {
  return state === 'slack' ? (slack.behind.includes('left') ? `${repsLeft(slack.left)} on ${slack.area.one}, ${num1(slack.other)} everywhere else` : `${num1(slack.weekly)} sets a week for each muscle there, ${num1(slack.weeklyRest)} elsewhere`)
    : state === 'off' || state === 'unsure' ? `Logged as hard, but flat for ${off.weeks} weeks` : state === 'held' ? `${off.area} flat for ${off.weeks} weeks` : state === 'locked' ? `Effort logged on ${said} of ${could}` : state === 'none' ? `0 sets in ${REPORT.weeks} weeks` : state === 'early' ? `See what it has worked out from ${howMany(list.length, 'workout')}` : state === 'easy' ? `${repsLeft(overall)} on average` : weak ? `One thing to watch: ${weak.name.toLowerCase()}` : 'Everything it can check is on track';
}
/** The questions effort answers, with how close each one is. Counts are real, and one that's answered drops out. */
function reportLocks(sets, quarter, rated, works, trained, checks) {
  const out = [], n = a => withLeft(sets.filter(s => a.muscles.includes(s.muscle))).length, need = REPORT.effort;
  const open = AREAS.filter(a => n(a) < need && sets.filter(s => a.muscles.includes(s.muscle) && s.plain).length >= 3).sort((a, b) => (b.id === 'Legs') - (a.id === 'Legs') || n(b) - n(a));
  if (open.length) { const a = open[0], mine = works.map(w => sets.filter(s => s.w === w && s.plain && a.muscles.includes(s.muscle)).length).filter(Boolean), days = Math.ceil((need - n(a)) / Math.max(1, meanOf(mine))); out.push({q: `Are you slacking on ${a.one}?`, s: `The straight answer, ${a.one} against everything else. About ${days === 1 ? 'one' : days} ${a.id === 'Core' ? 'core session' : a.day}${days === 1 ? '' : 's'} away.`, have: n(a), need, unit: 'sets'}); }
  const each = trained.filter(m => sets.some(s => s.muscle === m && s.plain)).map(m => ({m, n: withLeft(sets.filter(s => s.muscle === m)).length})), ready = each.filter(x => x.n >= need).map(x => x.m.toLowerCase());
  if (ready.length < each.length) out.push({q: 'Which muscles do you really push?', s: ready.length ? `${ready.length} of ${each.length} ready so far: ${listOf(ready.slice(0, 3))}${ready.length > 3 ? ' and more' : ''}.` : `None of ${each.length} ready yet.`, have: each.reduce((t, x) => t + Math.min(need, x.n), 0), need: need * each.length, unit: 'sets'});
  const furthest = checks.reduce((m, c) => (['need', 'easy'].includes(c.state) ? Math.max(m, Math.min(REPORT.stall, c.span || 0)) : REPORT.stall), 0);
  if (furthest < REPORT.stall - 0.5) out.push({q: 'Are your hard sets really hard?', s: 'Checks what you say against whether you get stronger.', have: Math.floor(furthest), need: REPORT.stall, unit: 'weeks of effort'});
  return out;
}
/** For whatever else wants to mention the report: what's true right now, cheaply. {workouts, sets, said, next: {q, have, need, unit} or null}. The page is the sheet 'report'. */
function reportState(now = Date.now()) {
  const list = tracked().filter(w => hasSets(w) && w.start <= now), all = reportSets(list.filter(w => w.start > now - READ.weeks * WEEK)), sets = all.filter(s => s.t >= now - REPORT.weeks * WEEK), plain = sets.filter(s => s.plain), rated = withLeft(sets);
  const locks = reportLocks(sets, all, rated, list.filter(w => w.start >= now - REPORT.weeks * WEEK), PLAN_MUSCLES.filter(m => sets.some(s => s.muscle === m)), AREAS.map(a => { const l = withLeft(all.filter(s => a.muscles.includes(s.muscle))); return {state: 'need', span: l.length ? (l[l.length - 1].t - l[0].t) / WEEK : 0}; }));
  return {workouts: list.length, sets: plain.length, said: plain.filter(s => s.said).length, next: locks[0] || null};
}
