'use strict';
/* Pure workout logic. Weights are always kg.
   block = {id, ex, note, rest (seconds, 0 = off), ss (superset letter or ''), lo, hi (rep range), sets: [set]}
   set = {type: normal|warmup|drop|failure, kg, reps, rpe, secs, km, done (time logged) or absent} */
const SET_TYPES = [['normal', 'Normal'], ['warmup', 'Warm-up'], ['drop', 'Drop set'], ['failure', 'To failure']];
const newSet = (type = 'normal') => ({type, kg: null, reps: null, rpe: null, secs: null, km: null});

/** Imported workouts hold a flat list of sets, so group them the way the tracker shows them. */
function blocksOf(w) {
  if (w.blocks) return w.blocks;
  const out = [];
  for (const s of w.sets || []) {
    if (!out.length || out[out.length - 1].ex !== s.ex) out.push({id: 'b' + out.length, ex: s.ex, note: '', rest: 0, ss: '', sets: []});
    out[out.length - 1].sets.push({...newSet(s.type || (s.warm ? 'warmup' : 'normal')), kg: s.kg, reps: s.reps, rpe: s.rpe ?? null, secs: s.secs ?? null, km: s.km ?? null, ...(s.left === undefined ? {} : {left: s.left})});
  }
  return out;
}
const flatSets = w => blocksOf(w).flatMap(b => b.sets.map(s => ({...s, ex: b.ex, warm: s.type === 'warmup'})));
const hasSets = w => blocksOf(w).length > 0;
/** Epley, only where it holds up: one to fifteen reps. */
const e1rm = (kg, reps) => (kg > 0 && reps > 0 && reps <= 15 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);

/** The last time this exercise was done: {w, block}, or null. */
function lastTime(list, ex) {
  for (let i = list.length - 1; i >= 0; i--) { const b = blocksOf(list[i]).filter(x => x.ex === ex && x.sets.length); if (b.length) return {w: list[i], block: {...b[0], sets: b.flatMap(x => x.sets)}}; }
  return null;
}
/** What to show greyed out for set n: the matching set last time (warm-ups with warm-ups), then the set above, then nothing. */
function hint(block, n, last) {
  const s = block.sets[n], same = x => (x.type === 'warmup') === (s.type === 'warmup'), nth = block.sets.slice(0, n).filter(same).length;
  const old = last ? last.block.sets.filter(same) : [], prev = old[nth] || null, above = block.sets.slice(0, n).filter(x => same(x) && x.done).pop();
  const pick = k => { for (const src of [above && k === 'kg' ? above : null, prev, old[old.length - 1], above]) if (src && src[k] !== null && src[k] !== undefined) return src[k]; return null; };
  return {prev, kg: s.kg ?? pick('kg'), reps: s.reps ?? (block.hi && !prev ? block.hi : pick('reps')), secs: s.secs ?? pick('secs'), km: s.km ?? pick('km')};
}
/** Enough to log this set without opening the app? */
const complete = (h, kind) => (kind === 'w' ? h.kg !== null && h.reps > 0 : kind === 'b' ? h.reps > 0 : kind === 't' ? h.secs > 0 : h.secs > 0 || h.km > 0);

/** The set to do next: supersets take turns, everything else goes top to bottom. Returns [block index, set index] or null. */
function nextSet(blocks) {
  for (let i = 0; i < blocks.length; i++) {
    const b = blocks[i], group = b.ss ? blocks.map((x, j) => [x, j]).filter(([x]) => x.ss === b.ss) : [[b, i]];
    const open = group.map(([x, j]) => [j, x.sets.findIndex(s => !s.done)]).filter(([, n]) => n >= 0);
    if (open.length) return open.reduce((a, x) => (x[1] < a[1] ? x : a));
  }
  return null;
}

/** Double progression: reach the top of the rep range on every set, then add weight. */
function suggest1(last, block, ex) {
  if (!last || ex.kind !== 'w') return null;
  const work = last.block.sets.filter(s => s.type !== 'warmup' && s.type !== 'drop' && s.kg > 0 && s.reps > 0);
  if (!work.length) return null;
  const top = Math.max(...work.map(s => s.kg)), at = work.filter(s => s.kg === top), hi = block.hi || 12, step = ['Quads', 'Hamstrings', 'Glutes', 'Lower back'].includes(ex.muscle) && ex.equip === 'Barbell' ? 5 : 2.5;
  const low = Math.min(...at.map(s => s.reps)), hard = at.some(s => s.rpe >= 10);
  return low >= hi && !hard ? {kg: top + step, reps: block.lo || Math.max(5, hi - 4), up: true} : {kg: top, reps: Math.min(hi, low + 1), up: false};
}

/** Records in w against everything before it. The first go at an exercise sets a baseline and isn't a record. */
function records(w, before) {
  const best = sets => { const r = {weight: 0, e1rm: 0, volume: 0, reps: 0, time: 0}; for (const s of sets) if (!s.warm) { r.weight = Math.max(r.weight, s.reps > 0 ? s.kg || 0 : 0); r.e1rm = Math.max(r.e1rm, e1rm(s.kg, s.reps)); r.volume = Math.max(r.volume, (s.kg || 0) * (s.reps || 0)); if (!s.kg) { r.reps = Math.max(r.reps, s.reps || 0); r.time = Math.max(r.time, s.km ? 0 : s.secs || 0); } } return r; };
  const old = {}, out = [];
  for (const x of before) for (const s of flatSets(x)) (old[s.ex] = old[s.ex] || []).push(s);
  for (const ex of new Set(flatSets(w).map(s => s.ex))) {
    if (!old[ex]) continue;
    const a = best(flatSets(w).filter(s => s.ex === ex)), b = best(old[ex]);
    for (const k of Object.keys(a)) if (b[k] > 0 && a[k] > b[k] + 0.001) out.push({ex, kind: k, value: a[k], old: b[k]});
  }
  return out;
}

/** Every session of one exercise, oldest first. */
function exerciseHistory(list, ex) {
  return list.map(w => { const s = flatSets(w).filter(x => x.ex === ex), work = s.filter(x => !x.warm); return work.length ? {w, t: w.start, sets: s, top: Math.max(0, ...work.map(x => x.kg || 0)), e1rm: Math.max(0, ...work.map(x => e1rm(x.kg, x.reps))),
    volume: work.reduce((t, x) => t + (x.kg || 0) * (x.reps || 0), 0), reps: Math.max(0, ...work.map(x => x.reps || 0)), secs: Math.max(0, ...work.map(x => x.secs || 0))} : null; }).filter(Boolean);
}

/** Hard sets per muscle. Helping muscles count half. find(name) looks up an exercise. */
function muscleSets(list, from, to, find) {
  const out = {};
  for (const w of list) if (w.start >= from && w.start < to) for (const s of flatSets(w)) {
    const e = find(s.ex);
    if (s.warm || !e || e.muscle === 'Cardio') continue;
    out[e.muscle] = (out[e.muscle] || 0) + 1;
    for (const m of e.more || []) out[m] = (out[m] || 0) + 0.5;
  }
  return out;
}
/** Plates for each side of the bar, largest first, and what can't be made. */
function plates(total, bar = 20, sizes = [25, 20, 15, 10, 5, 2.5, 1.25]) {
  let left = (total - bar) / 2;
  const out = [];
  for (const p of sizes) while (left >= p - 1e-9) { out.push(p); left -= p; }
  return {each: out, short: left > 0.001 ? Math.round(left * 2 * 100) / 100 : 0, under: total < bar};
}
/** Keeps only what was logged. */
const finished = a => a.blocks.map(b => ({...b, sets: b.sets.filter(s => s.done)})).filter(b => b.sets.length);

if (typeof module !== 'undefined') module.exports = {SET_TYPES, newSet, blocksOf, flatSets, hasSets, e1rm, lastTime, hint, complete, nextSet, suggest1, records, exerciseHistory, muscleSets, plates, finished};
