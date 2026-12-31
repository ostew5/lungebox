'use strict';
/* Looking back: which sets were PRs when they were done, which still stand, and putting one right. No screens in here. */
let prMemo = {};
/** {made: {workout id: its records}, best: [{ex, t, rows}]}, worked out again only when your workouts change. */
function prs() {
  const list = tracked();
  if (prMemo.list !== list) prMemo = {list, made: allRecords(list), best: standingPrs(list)};
  return prMemo;
}
/** The records a workout set. Worked out from all your workouts, so ones brought in from another app have theirs too. */
const prsIn = w => prs().made[w.id] || w.records || [];
/** Which sets of a block made them, as places in b.sets. */
const prSets = (w, b) => new Set(prsIn(w).filter(r => r.ex === b.ex).map(r => b.sets.indexOf(recordSet(b, [r]))).filter(i => i >= 0));

/* What can be a standing PR. score: bigger is better, compared in order, or null if a set can't count for it. A tie stays with whoever got there first. */
const PR_KINDS = [
  ['help', 'Least help', s => (s.reps > 0 ? [-(s.kg || 0), s.reps] : null)],
  ['weight', 'Heaviest', s => (s.kg > 0 && s.reps > 0 ? [s.kg, s.reps] : null)],
  ['e1rm', 'Best max for 1 rep', s => (s.type !== 'drop' && e1rm(s.kg, s.reps) > 0 ? [e1rm(s.kg, s.reps)] : null)],
  ['reps', 'Most reps', s => (!s.kg && s.reps > 0 ? [s.reps] : null)],
  ['time', 'Longest', s => (!s.kg && !s.km && s.secs > 0 ? [s.secs] : null)],
];
const beats = (a, b) => { const i = a.findIndex((v, k) => Math.abs(v - b[k]) > 0.001); return i >= 0 && a[i] > b[i]; };
/** Your best of each kind for every exercise, the most recently set first: [{ex, t (latest), rows: [{kinds, names, s, w, at: [block, set], side, value}]}].
 *  One set that is the best in two ways is one row. */
function standingPrs(list) {
  const by = {};
  for (const w of [...list].sort((a, b) => a.start - b.start)) blocksOf(w).forEach((b, bi) => b.sets.forEach((s, si) => {
    if (s.type === 'warmup') return;
    for (const [k, name, score] of PR_KINDS) {
      if (assisted(b.ex) !== (k === 'help')) continue;
      const v = score(s), x = by[b.ex] = by[b.ex] || {}; if (!v || (x[k] && !beats(v, x[k].v))) continue;
      x[k] = {k, name, v, s, w, at: [bi, si], side: b.side};
    }
  }));
  return Object.entries(by).map(([ex, x]) => {
    const rows = [];
    for (const [k] of PR_KINDS) { const y = x[k], same = y && rows.find(r => r.s === y.s); if (same) { same.kinds.push(k); same.names.push(y.name); } else if (y) rows.push({kinds: [k], names: [y.name], s: y.s, w: y.w, at: y.at, side: y.side, value: Math.abs(y.v[0])}); }
    return {ex, t: Math.max(...rows.map(r => r.w.start)), rows};
  }).filter(x => x.rows.length).sort((a, b) => b.t - a.t || a.ex.localeCompare(b.ex));
}

/** Where a set quoted somewhere else was done: {id, at: [block, set]}, or null once it's gone. t: when its workout started. */
function whereSet(ex, t, s) {
  const same = x => ['kg', 'reps', 'secs', 'type'].every(k => (x[k] ?? null) === (s[k] ?? null));
  for (const w of training.list) if (w.start === t) { const l = blocksOf(w); for (let bi = 0; bi < l.length; bi++) if (l[bi].ex === ex) { const si = l[bi].sets.findIndex(same); if (si >= 0) return {id: w.id, at: [bi, si]}; } }
  return null;
}
/** Is it open for editing right now? Two edits of one workout would undo each other. */
const beingEdited = id => !!active && active.editing === id;
/** Changes one saved set, or removes it (change null). Everything worked out from it follows: records, ranks and suggested weights.
 *  Returns 'fixed', 'gone' when that was the whole workout, or '' if it can't be done. */
function fixSet(id, [bi, si], change) {
  const old = training.list.find(w => w.id === id), b = old && blocksOf(old)[bi];
  if (!b || !b.sets[si] || beingEdited(id)) return '';
  const blocks = blocksOf(old).map((x, i) => (i !== bi ? x : {...x, sets: change ? x.sets.map((s, j) => { if (j !== si) return s; const {was, sug, bad, sure, ...rest} = s; return {...rest, ...change}; }) : x.sets.filter((s, j) => j !== si)})).filter(x => x.sets.length);
  if (!blocks.length && !old.sport) { removeWorkout(id); return 'gone'; }
  // From here it's kept like any workout edited in the app, so importing the same file again doesn't bring the old numbers back.
  const {sets, review, ...w} = old, now = {...w, from: 'forkcast', blocks};
  now.records = records(now, tracked().filter(x => x.id !== id && x.start < now.start));
  saveTraining(training.list.map(x => (x.id === id ? now : x)));
  rerecord(now.start);
  relearn();
  return 'fixed';
}
