'use strict';
/* How older sets were written down. An imported file, or a workout from before the app said "each side" and "each hand", may hold one arm's numbers
   or both added together, and only the person knows which. They're asked once per exercise, and the sets are then rewritten to what the app means:
   one side's reps, and one hand's weight.
   A block that has been answered says so (said), and one marked as one-sided here is flagged (sided). A set whose numbers changed keeps the old ones (was),
   so an answer can be taken back at any time, also after a restart or in another copy of the app. */
const SAID = ['each', 'weight', 'reps', 'both', 'unsure'];
/** When the app began to say "each hand" and "each side" next to what you type. */
const LABELLED = Date.UTC(2026, 11, 29, 21);

const halfKg = kg => (kg > 0 ? Math.round(kg / 2 * 1000) / 1000 : kg ?? null);
/** Reps go down to a whole one, and never to none. */
const halfReps = n => (n > 0 ? Math.max(1, Math.floor(n / 2)) : n ?? null);
/** One set's numbers under an answer. */
const saidNumbers = (s, how) => { const kg = how === 'weight' || how === 'both', reps = how === 'reps' || how === 'both'; return {kg: kg ? halfKg(s.kg) : s.kg ?? null, reps: reps ? halfReps(s.reps) : s.reps ?? null, secs: reps ? halfReps(s.secs) : s.secs ?? null}; };
/** A set rewritten. The weight suggested for it was for the old numbers, so it goes too. */
function saySet(s, how) {
  const now = saidNumbers(s, how);
  if (s.l || sameSide(s, now)) return s;
  const {sug, ...rest} = s;
  return {...rest, ...now, was: {kg: s.kg ?? null, reps: s.reps ?? null, secs: s.secs ?? null, ...(sug ? {sug} : {})}};
}
/** The set as it was first logged. One you have edited since keeps your edit. */
function unsaySet(s, how) {
  if (!s.was) return s;
  const {was, ...rest} = s;
  return !s.l && sameSide(s, saidNumbers(was, how)) ? {...rest, ...was} : rest;
}
function unsayBlock(b) {
  if (!b.said) return b;
  const {said, sided, ...rest} = b;
  if (sided) delete rest.side;
  return {...rest, sets: b.sets.map(s => unsaySet(s, said))};
}
function sayBlock(b, how) {
  const x = unsayBlock(b);
  return {...x, said: how, ...(how !== 'unsure' && x.side === undefined && sideFor(x.ex) ? {side: true, sided: true} : {}), sets: x.sets.map(s => saySet(s, how))};
}
/** Is it unclear what this block's numbers were for? */
function unsaid(w, b) {
  if (b.said || b.split !== undefined || b.sets.some(s => s.l)) return false;
  return (b.side === undefined && sideFor(b.ex)) || (eachHand(b.ex) && (w.from !== 'forkcast' || w.start < LABELLED));
}
/** What could have been added up for this exercise: its weight, its reps (or time). */
function couldAdd(ex, sets) {
  const one = sideFor(ex);
  return {weight: (one || eachHand(ex)) && sets.some(s => s.kg > 0), reps: one && sets.some(s => s.reps > 0 || s.secs > 0)};
}
const askable = (ex, blocks) => { const c = couldAdd(ex, blocks.flatMap(b => b.sets)); return findExercise(ex).kind !== 'd' && (c.weight || c.reps); };

let loggedMemo = {};
/** Exercises still to ask about, most often done first: [{ex, n (workouts), t (latest)}]. */
function toAsk() {
  if (loggedMemo.list === training.list && loggedMemo.gear === gear.list) return loggedMemo.out;
  const by = {};
  for (const w of training.list) for (const b of blocksOf(w)) if (unsaid(w, b)) { const x = by[b.ex] = by[b.ex] || {ex: b.ex, ids: new Set(), t: 0, blocks: []}; x.ids.add(w.id); x.t = Math.max(x.t, w.start); x.blocks.push(b); }
  const out = Object.values(by).filter(x => askable(x.ex, x.blocks)).map(x => ({ex: x.ex, n: x.ids.size, t: x.t})).sort((a, b) => b.n - a.n || b.t - a.t);
  loggedMemo = {list: training.list, gear: gear.list, out};
  return out;
}
/** The latest answer given for an exercise, or ''. */
function saidOf(ex) { for (let i = training.list.length - 1; i >= 0; i--) { const b = blocksOf(training.list[i]).find(x => x.ex === ex && x.said); if (b) return b.said; } return ''; }
/** The workouts an answer is about, as they'd be after it. how: one of SAID, or '' to put them back as they were first logged. */
function resaid(ex, how) {
  const mine = (w, b) => b.ex === ex && (b.said || (how && unsaid(w, b)));
  return training.list.filter(w => blocksOf(w).some(b => mine(w, b))).map(w => ({was: w, now: {...w, blocks: blocksOf(w).map(b => (!mine(w, b) ? b : how ? sayBlock(b, how) : unsayBlock(b)))}}));
}
/** What an answer would do, before it's done: {n (workouts), sets (that change), from, to, was, now (total lifted for this exercise), rows: latest three as {t, was, now}}. */
function saidPreview(ex, how) {
  const all = resaid(ex, how), of = w => blocksOf(w).filter(b => b.ex === ex), first = w => unsayAll(of(w)), total = l => l.reduce((t, b) => t + b.sets.filter(s => s.type !== 'warmup' && !assisted(ex)).reduce((n, s) => n + setVolume(s, b.side || eachHand(ex)), 0), 0);
  const rows = all.map(({was, now}) => { const a = first(was), b = of(now), top = Math.max(0, a.flatMap(x => x.sets).findIndex(s => s.type !== 'warmup')); return {t: was.start, was: a.flatMap(x => x.sets)[top], now: b.flatMap(x => x.sets)[top], n: b.flatMap(x => x.sets).filter(s => s.was).length, sum: [total(a), total(b)]}; }).filter(r => r.was);
  return {n: all.length, sets: rows.reduce((t, r) => t + r.n, 0), from: all.length ? all[0].was.start : 0, to: all.length ? all[all.length - 1].was.start : 0, was: rows.reduce((t, r) => t + r.sum[0], 0), now: rows.reduce((t, r) => t + r.sum[1], 0), rows: rows.slice(-3).reverse()};
}
const unsayAll = l => l.map(unsayBlock);
/** Rewrites every past set of an exercise to match the answer, or with '' puts them back. Records, ranks and the model follow. Returns how many workouts it touched. */
function sayLogged(ex, how) {
  const all = resaid(ex, how), next = new Map(all.map(x => [x.was.id, x.now]));
  if (!all.length) return 0;
  saveTraining(training.list.map(w => next.get(w.id) || w));
  rerecord(all[0].was.start);
  relearn();
  return all.length;
}
/** A workout imported again takes the answers its earlier copy already had. */
function keepSaid(old, w) {
  const said = Object.fromEntries(blocksOf(old).filter(b => b.said).map(b => [b.ex, b.said]));
  return Object.keys(said).length && blocksOf(w).some(b => said[b.ex] && unsaid(w, b)) ? {...w, blocks: blocksOf(w).map(b => (said[b.ex] && unsaid(w, b) ? sayBlock(b, said[b.ex]) : b))} : w;
}
