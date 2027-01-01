'use strict';
/* Pure workout logic. Weights are always kg.
   block = {id, ex, note, rest (seconds, 0 = off), ss (superset letter or ''), lo, hi (rep range), sets: [set]}
   set = {type: normal|warmup|drop|failure, kg, reps, rpe, secs, km, done (time logged) or absent}
   Done one side at a time (block.side), the sides can be logged apart (block.split). A set where they differ also has l and r, each {kg, reps, secs},
   and its own kg, reps and secs are the weaker side's. So everything that reads a set still sees one set, and one that both sides managed. */
if (typeof countOf === 'undefined' && typeof require !== 'undefined') Object.assign(globalThis, require('./common.js'));
const SET_TYPES = [['normal', 'Normal'], ['warmup', 'Warm-up'], ['drop', 'Drop set'], ['failure', 'To failure']];
/** Emoji whose bytes were read as Chinese text (GBK) somewhere before they got here, put back: "\u9983\u5f38\u9514\ufffd" is a weightlifter. Text that isn't that is returned as it was. */
let gbkBytes = null;
function unscramble(s) {
  if (typeof s !== 'string' || !/[\u9983\u9514]/.test(s) || typeof TextDecoder === 'undefined') return s;
  try {
    if (!gbkBytes) {
      gbkBytes = new Map();
      const d = new TextDecoder('gbk');
      for (let a = 0x81; a < 0xff; a++) for (let b = 0x40; b < 0xff; b++) { const c = b === 0x7f ? '' : d.decode(new Uint8Array([a, b])); if (c.length === 1 && c !== '\ufffd') gbkBytes.set(c, [a, b]); }
      gbkBytes.set('\u20ac', [0x80]); // a lone 80 is read as the euro sign
    }
    const bytes = [];
    for (const c of s) { if (c < '\x80') bytes.push(c.charCodeAt(0)); else if (c === '\ufffd') bytes.push(-1); else if (gbkBytes.has(c)) bytes.push(...gbkBytes.get(c)); else return s; }
    let out = '';
    for (let i = 0; i < bytes.length;) {
      const b = bytes[i];
      if (b < 0) { i++; continue; }
      const n = b < 0x80 ? 1 : b >= 0xf0 && b < 0xf5 ? 4 : b >= 0xe0 && b < 0xf0 ? 3 : b >= 0xc2 && b < 0xe0 ? 2 : 0, part = bytes.slice(i, i + n);
      if (!n) return s;
      let whole = 1; while (whole < n && part[whole] >= 0x80 && part[whole] < 0xc0) whole++;
      // The odd byte at the end was lost. After EF B8 it can only have been the one that asks for a colour emoji.
      if (whole === n) out += new TextDecoder('utf-8', {fatal: true}).decode(new Uint8Array(part));
      else if (i + whole < bytes.length && bytes[i + whole] >= 0) return s;
      else if (n === 3 && whole === 2 && b === 0xef && part[1] === 0xb8) out += '\ufe0f';
      i += whole;
    }
    return /\p{Extended_Pictographic}/u.test(out) ? out.trim() : s;
  } catch (e) { return s; }
}
/** A name as safe text: control characters from a damaged file are dropped. Empty when there is no real name. */
const named = v => { const n = typeof v === 'string' || typeof v === 'number' ? unscramble(String(v)).replace(/[\u0000-\u001f\u007f-\u009f\ufffd]+/g, ' ').trim() : ''; return n === 'undefined' || n === 'null' ? '' : n; };
const isObj = v => !!v && typeof v === 'object' && !Array.isArray(v);
/** A stored number, or null if it is anything but a number from 0 up. */
const storedNum = v => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : null);
function tidySet(s) {
  const out = {...s};
  for (const k of ['kg', 'reps', 'secs', 'km', 'rpe', 'done', 'left']) if (out[k] !== undefined && out[k] !== null && storedNum(out[k]) === null) out[k] = null;
  if (out.l !== undefined || out.r !== undefined) {
    const side = x => ({kg: storedNum(x.kg), reps: storedNum(x.reps), secs: storedNum(x.secs)}), both = isObj(out.l) && isObj(out.r) && [side(out.l), side(out.r)];
    delete out.l; delete out.r;
    if (both && !sameSide(...both)) Object.assign(out, {l: both[0], r: both[1]});
  }
  // What it said before it was rewritten (core/logged.js)
  if (out.was !== undefined) { if (isObj(out.was)) out.was = {kg: storedNum(out.was.kg), reps: storedNum(out.was.reps), secs: storedNum(out.was.secs), ...(isObj(out.was.sug) ? {sug: out.was.sug} : {})}; else delete out.was; }
  if (out.rpe !== undefined && out.rpe !== null && !(out.rpe >= 1 && out.rpe <= 10)) out.rpe = null;
  return out;
}
/** A saved workout or routine with nothing in it that can break a screen. Sets and blocks without an exercise name go. */
function tidyShape(w) {
  const out = {...w};
  for (const k of ['title', 'type', 'name', 'note']) if (out[k] !== undefined) out[k] = typeof out[k] === 'string' ? unscramble(out[k]) : named(out[k]);
  if (w.sets !== undefined) out.sets = (Array.isArray(w.sets) ? w.sets : []).filter(s => isObj(s) && named(s.ex)).map(s => ({...tidySet(s), ex: named(s.ex)}));
  if (w.blocks !== undefined) out.blocks = (Array.isArray(w.blocks) ? w.blocks : []).filter(b => isObj(b) && named(b.ex)).map(({said, ...b}) => ({...b, ...(['each', 'weight', 'reps', 'both', 'unsure'].includes(said) ? {said} : {}), ex: named(b.ex), sets: (Array.isArray(b.sets) ? b.sets : []).filter(isObj).map(tidySet)}));
  return out;
}
/** Saved workouts as they should have been. An import with no set left is dropped altogether. */
function tidyWorkouts(list) {
  return (Array.isArray(list) ? list : []).filter(w => isObj(w) && w.id && Number.isFinite(w.start)).map(w => {
    const t = tidyShape(w);
    if (!Number.isFinite(t.end)) t.end = t.start;
    return (t.from === 'hevy' || t.from === 'import') && (t.sets || []).length === 0 && (w.sets || []).length > 0 ? null : t;
  }).filter(Boolean);
}
/** A set that counts as one: not a warm-up, and not a drop from the set before. */
const mainSet = s => s.type === 'normal' || s.type === 'failure';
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
const flatSets = w => blocksOf(w).flatMap(b => b.sets.map(s => ({...s, ex: b.ex, warm: s.type === 'warmup', ...(b.side ? {side: true} : {}), ...(b.split ? {split: true} : {})})));

/* ---------- left and right ---------- */
const SIDES = [['l', 'left'], ['r', 'right']];
const sameSide = (a, b) => ['kg', 'reps', 'secs'].every(k => (a[k] ?? null) === (b[k] ?? null));
/** One side of a set. Where the sides match, both are the set itself. */
const sideOf = (s, k) => s[k] || {kg: s.kg ?? null, reps: s.reps ?? null, secs: s.secs ?? null};
/** Is this set shown and logged as two sides? */
const twoSides = (b, s) => !!s.l || !!(b.side && b.split);
/** The side that did less. help: the weight is assistance, so more of it is less. */
function weakerSide(l, r, help) {
  const n = x => x.reps ?? x.secs ?? -1, a = l.kg || 0, b = r.kg || 0;
  if (!(n(l) > 0) || !(n(r) > 0) || a === b) return n(r) < n(l) ? r : l;
  if (help) return b > a ? r : l;
  return a && b && l.reps && r.reps ? (b * (1 + r.reps / 30) < a * (1 + l.reps / 30) ? r : l) : b < a ? r : l;
}
/** What to store for two sides: l and r only while they differ. */
const joinSides = (l, r, help) => { const w = weakerSide(l, r, help), pick = x => ({kg: x.kg ?? null, reps: x.reps ?? null, secs: x.secs ?? null}); return {...pick(w), ...(sameSide(l, r) ? {l: undefined, r: undefined} : {l: pick(l), r: pick(r)})}; };
/** Turns logging the sides apart on or off for a block. Off, a logged set whose sides differ stays as it was done. */
const splitBlock = (b, on) => ({...b, split: on, sets: on ? b.sets : b.sets.map(s => (s.done || !s.l ? s : {...s, l: undefined, r: undefined}))});
/** Weight times reps for a set, both sides or both hands counted once each. both: the numbers stand for two of them. */
const setVolume = (s, both) => (s.l ? [s.l, s.r].reduce((t, x) => t + (x.kg || 0) * (x.reps || 0), 0) : (s.kg || 0) * (s.reps || 0) * (both ? 2 : 1));
/** How far apart your sides are, from the last four workouts where they were logged apart: {pct, weak: 'left' | 'right' | '', n (sets), l, r (best of each)}.
 *  Null with fewer than three sets to go on. Under 3% is called even. */
function balance(list, ex, kind) {
  if (assisted(ex)) return null;
  const by = list.map(w => flatSets(w).filter(s => s.ex === ex && s.split && !s.warm && s.type !== 'drop')).filter(s => s.length).slice(-4), one = x => (kind === 'w' ? (x.kg || 0) * (1 + (x.reps || 0) / 30) : kind === 't' ? x.secs || 0 : x.reps || 0);
  const pairs = by.flat().map(s => [sideOf(s, 'l'), sideOf(s, 'r')]).filter(([l, r]) => one(l) > 0 && one(r) > 0 && (kind === 't' || (l.reps > 0 && r.reps > 0)) && (kind === 'w' || (l.kg || 0) === (r.kg || 0)));
  if (pairs.length < 3) return null;
  const d = pairs.reduce((t, [l, r]) => t + Math.log(one(l) / one(r)), 0) / pairs.length, pct = Math.round((1 - Math.exp(-Math.abs(d))) * 100), top = i => pairs.map(p => p[i]).reduce((a, b) => (one(b) > one(a) ? b : a));
  return {pct, weak: pct < 3 ? '' : d < 0 ? 'left' : 'right', n: pairs.length, l: top(0), r: top(1)};
}
/** Worked one side at a time, so reps are counted for each side. Blocks saved without the mark keep their old meaning. */
const oneSided = name => /split squat|lunge|step[ -]?up|single[ -](leg|arm)|one[ -](leg|arm)|unilateral|copenhagen|pistol|alternat(e|ing)|^dumbbell row|concentration curl|side plank/i.test(name || '');
/* During a workout a routine's note is held as the pinned one. */
const planNote = b => `${b.pin || ''} ${b.note || ''}`;
/** A routine's own weight instruction, as a share of your usual weight: its load field, else "lighter" or "bodyweight" written in its note. */
const loadOf = b => (b.load >= 0 && b.load < 1 ? b.load : b.load ? 1 : /\blighter\b/i.test(planNote(b)) ? 0.8 : /\bbodyweight\b/i.test(planNote(b)) ? 0 : 1);
/** Jumps, power, prehab and bodyweight work: a rep range for building muscle says nothing about these. */
const offRangeFine = (name, kind) => kind !== 'w' || /jump|hop\b|bound|throw|slam|swing|clean|snatch|jerk|plyo|sprint|nordic|copenhagen|calf raise|band|face pull|bird dog|dead bug|pall?off|monster walk|clamshell/i.test(name);
const hasSets = w => blocksOf(w).length > 0;
/** How long a session really was: one typed in afterwards has a clock of a minute or two, so its timed sets count. */
const sessionMinutes = w => Math.round(Math.max(w.end - w.start, blocksOf(w).reduce((t, b) => t + b.sets.reduce((s, x) => s + (x.secs || 0), 0), 0) * 1000) / 60000);
/** Epley, only where it holds up: one to fifteen reps. */
const e1rm = (kg, reps) => (kg > 0 && reps > 0 && reps <= 15 ? (reps === 1 ? kg : kg * (1 + reps / 30)) : 0);

/** On an assisted machine the number is help, so less of it is better and none of it is weight lifted. */
const assisted = name => /\bassist(ed|ance)?\b/i.test(name || '');

/** The last time this exercise was done: {w, block}, or null. */
function lastTime(list, ex) {
  for (let i = list.length - 1; i >= 0; i--) { const b = blocksOf(list[i]).filter(x => x.ex === ex && x.sets.length); if (b.length) return {w: list[i], block: {...b[0], sets: b.flatMap(x => x.sets)}}; }
  return null;
}
/** What to show greyed out for set n: the matching set last time (warm-ups with warm-ups), then the set above, then nothing. */
function hint(block, n, last) {
  const s = block.sets[n], same = x => (x.type === 'warmup') === (s.type === 'warmup'), nth = block.sets.slice(0, n).filter(same).length;
  const old = last ? last.block.sets.filter(same) : [], prev = old[nth] || null, above = block.sets.slice(0, n).filter(x => same(x) && x.done).pop();
  // A missed set says nothing about what to do next: its zero is never copied, and nor is the weight that was missed.
  const pick = k => { for (const src of [above && k === 'kg' ? above : null, prev, old[old.length - 1], above]) if (src && src[k] !== null && src[k] !== undefined && (k === 'kg' ? src.reps !== 0 : src[k] !== 0)) return src[k]; return null; };
  const missed = (above || prev || {}).reps === 0 ? above || prev : null, down = missed && missed.kg > 0 ? Math.max(0, missed.kg + (assisted(block.ex) ? 5 : -2.5)) : null;
  return {prev, ...(s.bad ? {bad: s.bad} : {}), kg: s.kg ?? down ?? pick('kg'), reps: s.reps ?? (block.hi && !prev ? block.hi : pick('reps')), secs: s.secs ?? pick('secs'), km: s.km ?? pick('km')};
}
/** Enough to log this set without opening the app? */
const complete = (h, kind) => { const n = Number.isFinite; return !h.bad && (kind === 'w' ? n(h.kg) && n(h.reps) : kind === 'b' ? n(h.reps) : kind === 't' ? n(h.secs) : n(h.secs) || n(h.km)); };

/** The exercise you're on: the one you picked, until you log a set somewhere else. at is {id, t}, the block picked and when. */
function currentBlock(blocks, at) {
  let from = 0, latest = 0;
  blocks.forEach((b, i) => b.sets.forEach(s => { if (s.done && s.done >= latest) { latest = s.done; from = i; } }));
  const picked = at && at.t >= latest ? blocks.findIndex(b => b.id === at.id) : -1;
  return picked < 0 ? from : picked;
}
/** The set to do next: stays with the exercise you're on, then carries on down the list and back to anything skipped.
 *  Supersets take turns. Returns [block index, set index] or null. */
function nextSet(blocks, at) {
  const from = currentBlock(blocks, at);
  for (let k = 0; k < blocks.length; k++) {
    const i = (from + k) % blocks.length, b = blocks[i], group = b.ss ? blocks.map((x, j) => [x, j]).filter(([x]) => x.ss === b.ss) : [[b, i]];
    const open = group.map(([x, j]) => [j, x.sets.findIndex(s => !s.done)]).filter(([, n]) => n >= 0);
    if (open.length) return open.reduce((a, x) => (x[1] < a[1] ? x : a));
  }
  return null;
}

/** What a set is called: the number the table shows, with warm-ups and drop sets named. {warm, name, n, of} where n of of counts its own kind. */
function setName(sets, i) {
  const warm = sets[i].type === 'warmup', same = s => (s.type === 'warmup') === warm, n = sets.slice(0, i + 1).filter(same).length, of = sets.filter(same).length;
  const name = warm ? (of > 1 ? `warm-up ${n}` : 'warm-up') : sets[i].type === 'drop' ? 'drop set' : `set ${sets.slice(0, i + 1).filter(mainSet).length}`;
  return {warm, name, n, of};
}
/** A barbell weight that the plates can make: down to the nearest one, and never under the bar. kg and the result in the unit shown. */
const loadable = (w, lb) => { const step = lb ? 5 : 2.5, bar = lb ? 45 : 20; return Math.max(bar, Math.floor(w / step + 1e-6) * step); };
/** The best and the latest estimated max for 1 rep from exerciseHistory(), so every screen shows the same two numbers. */
function maxes(history) { const h = history.filter(x => x.e1rm > 0); return h.length ? {best: Math.max(...h.map(x => x.e1rm)), latest: h[h.length - 1].e1rm} : null; }

/** Double progression: reach the top of the rep range on every set, then add weight. ex.fail: you train to failure, where later sets always fall short,
 *  so the first set decides and RPE 10 is no reason to hold back. */
function suggest1(last, block, ex) {
  if (last && assisted(ex.name)) {
    // Step the help down once every set reaches the top of the range.
    const work = last.block.sets.filter(s => s.type !== 'warmup' && s.type !== 'drop' && s.reps >= 0 && s.reps !== null), hi = block.hi || 12;
    if (!work.length) return null;
    const least = Math.min(...work.map(s => s.kg || 0)), at = work.filter(s => (s.kg || 0) === least).map(s => s.reps), low = ex.fail ? at[0] : Math.min(...at), up = least > 0 && low >= hi && (ex.fail || !work.some(s => s.rpe >= 10));
    // Missed altogether: take more help.
    if (!low) return {kg: least + (ex.step || 5), reps: block.lo || Math.max(5, hi - 4), up: false};
    return up ? {kg: Math.max(0, Math.round((least - (ex.step || 5)) * 1000) / 1000), reps: block.lo || Math.max(5, hi - 4), up} : {kg: least, reps: Math.min(hi, low + 1), up};
  }
  if (!last || ex.kind !== 'w') return null;
  const work = last.block.sets.filter(s => s.type !== 'warmup' && s.type !== 'drop' && s.kg > 0 && s.reps >= 0 && s.reps !== null);
  if (!work.length) return null;
  const top = Math.max(...work.map(s => s.kg)), at = work.filter(s => s.kg === top), hi = block.hi || 12, step = ex.step || (['Quads', 'Hamstrings', 'Glutes', 'Lower back'].includes(ex.muscle) && ex.equip === 'Barbell' ? 5 : 2.5);
  const low = ex.fail ? at[0].reps : Math.min(...at.map(s => s.reps)), hard = !ex.fail && at.some(s => s.rpe >= 10);
  if (!low) return {kg: Math.max(0, top - step), reps: block.lo || Math.max(5, hi - 4), up: false};
  return low >= hi && !hard ? {kg: top + step, reps: block.lo || Math.max(5, hi - 4), up: true} : {kg: top, reps: Math.min(hi, low + 1), up: false};
}

/* One dumbbell held by both hands, or one at a time: the number is just that dumbbell. */
const ONE_DUMBBELL = /goblet|pullover|russian twist|triceps extension|\bsingle\b|one[- ]?(arm|hand)/i;
/** Is the weight written for this one dumbbell of a pair? It is shown as "each hand", and totals count both. */
const eachHand = name => ((typeof findExercise === 'function' && findExercise(name).equip === 'Dumbbell') || /\(dumbbell\)/i.test(name)) && !ONE_DUMBBELL.test(name);
/** A lift usually done for more than 15 reps, where an estimated max means little and reps at a weight say more. */
function highReps(history) {
  const r = history.flatMap(x => x.sets.filter(s => !s.warm && s.type !== 'drop' && s.reps > 0 && s.kg > 0).map(s => s.reps));
  return r.length > 0 && midOf(r) > 15;
}
/** Best reps at the weight used most recently, now and at the last session up to `then` (or the first that used it). {kg, now, was} or null. */
function repsAtWeight(history, then = 0) {
  const at = (x, kg) => Math.max(0, ...x.sets.filter(s => !s.warm && s.type !== 'drop' && s.kg === kg).map(s => s.reps || 0));
  const work = x => x.sets.filter(s => !s.warm && s.type !== 'drop' && s.kg > 0 && s.reps > 0), h = history.filter(x => work(x).length), last = h[h.length - 1];
  if (!last) return null;
  const kg = Math.max(...work(last).map(s => s.kg)), had = h.filter(x => x !== last && at(x, kg)), old = had.filter(x => x.t < then).pop() || had[0];
  return {kg, now: at(last, kg), best: Math.max(...h.map(x => at(x, kg))), was: old ? at(old, kg) : null};
}
/** Warm-ups before a heavy barbell set, in the unit shown: about 40%, 65% and 85%, in weights the plates make. None for lighter work. */
const warmupRamp = (w, lb) => (w >= (lb ? 135 : 60) ? [[0.4, 8], [0.65, 5], [0.85, 2]].map(([share, reps]) => ({kg: Math.round(w * share / (lb ? 10 : 5)) * (lb ? 10 : 5), reps})) : []);
/** A drop set's weight: about a quarter less, at the step the weights come in, and always less. */
const dropWeight = (kg, step) => Math.max(step, Math.round(Math.min(Math.round(kg * 0.75 / step), Math.ceil(kg / step) - 1) * step * 100) / 100);
/** The most of each thing a record can be for, in some sets of one exercise. */
function mostOf(sets) {
  const r = {weight: 0, e1rm: 0, volume: 0, reps: 0, time: 0};
  for (const s of sets) if (!s.warm) { r.weight = Math.max(r.weight, s.reps > 0 ? s.kg || 0 : 0); if (s.type !== 'drop') r.e1rm = Math.max(r.e1rm, e1rm(s.kg, s.reps)); r.volume = Math.max(r.volume, (s.kg || 0) * (s.reps || 0)); if (!s.kg) { r.reps = Math.max(r.reps, s.reps || 0); r.time = Math.max(r.time, s.km ? 0 : s.secs || 0); } }
  return r;
}
/** Records in one workout's sets. old(ex) is what came before: {most: mostOf() its sets, sets}, or nothing if it's the first go. */
function recordsOver(sets, old) {
  const out = [];
  for (const ex of new Set(sets.map(s => s.ex))) {
    const was = old(ex), mine = sets.filter(s => s.ex === ex);
    if (!was) continue;
    if (assisted(ex)) { out.push(...helpRecords(ex, mine, was.sets)); continue; }
    const a = mostOf(mine), b = was.most;
    for (const k of Object.keys(a)) if (b[k] > 0 && a[k] > b[k] + 0.001) out.push({ex, kind: k, value: a[k], old: b[k]});
  }
  return out;
}
/** Records in w against everything before it. The first go at an exercise sets a baseline and isn't a record. */
function records(w, before) {
  const old = {};
  for (const x of before) for (const s of flatSets(x)) (old[s.ex] = old[s.ex] || []).push(s);
  return recordsOver(flatSets(w), ex => old[ex] && {sets: old[ex], most: mostOf(old[ex])});
}
/** Only the most reps at each amount of help, which is all helpRecords() looks at. */
const mostHelp = sets => { const by = new Map(); for (const s of sets) if (!s.warm && s.reps > 0) { const k = s.kg || 0, o = by.get(k); if (!o || s.reps > o.reps) by.set(k, s); } return [...by.values()]; };
/** The same for every workout at once, oldest first, in one pass: {workout id: records}. */
function allRecords(list) {
  const old = {}, out = {};
  for (const w of [...list].sort(byStart)) {
    const sets = flatSets(w), by = {};
    out[w.id] = recordsOver(sets, ex => old[ex]);
    for (const s of sets) (by[s.ex] = by[s.ex] || []).push(s);
    for (const ex in by) { const most = mostOf(by[ex]), o = old[ex]; if (!o) old[ex] = {most, sets: by[ex]}; else { for (const k in most) o.most[k] = Math.max(o.most[k], most[k]); if (assisted(ex)) o.sets = mostHelp([...o.sets, ...by[ex]]); } }
  }
  return out;
}

/** With help, a record is less of it, or more reps with the same amount. */
function helpRecords(ex, now, before) {
  const work = l => l.filter(s => !s.warm && s.reps > 0), a = work(now), b = work(before), help = s => s.kg || 0;
  if (!a.length || !b.length) return [];
  const least = Math.min(...a.map(help)), was = Math.min(...b.map(help));
  if (least < was - 0.01) return [{ex, kind: 'help', value: least, old: was}];
  for (const kg of [...new Set(a.map(help))].sort((x, y) => x - y)) {
    const reps = l => Math.max(0, ...l.filter(s => Math.abs(help(s) - kg) < 0.01).map(s => s.reps)), old = reps(b);
    if (old && reps(a) > old) return [{ex, kind: 'helpreps', value: reps(a), old}];
  }
  return [];
}

/** The set in a block that made one of the workout's records, or null. */
function recordSet(b, records) {
  const near = (x, y) => Math.abs(x - y) < 0.001, made = {weight: (s, v) => near(s.kg || 0, v), help: (s, v) => near(s.kg || 0, v), e1rm: (s, v) => near(e1rm(s.kg, s.reps), v), volume: (s, v) => near((s.kg || 0) * (s.reps || 0), v), reps: (s, v) => !s.kg && s.reps === v, helpreps: (s, v) => s.reps === v, time: (s, v) => !s.km && s.secs === v};
  for (const r of records || []) if (r.ex === b.ex) { const s = b.sets.find(x => x.type !== 'warmup' && x.reps !== 0 && made[r.kind](x, r.value)); if (s) return s; }
  return null;
}

/** The sets in the workout so far that hold a record against `before`, worked out by records() so the set line and the summary always agree. */
function bestSets(blocks, before) {
  const done = {};
  for (const b of blocks) done[b.ex] = [...(done[b.ex] || []), ...b.sets.filter(s => s.done)];
  const list = Object.entries(done).filter(([, sets]) => sets.length).map(([ex, sets]) => ({ex, sets}));
  return new Set(records({blocks: list}, before).map(r => recordSet(list.find(b => b.ex === r.ex), [r])).filter(Boolean));
}

/** Warm-ups don't count as sets, here or anywhere a count is shown. */
const working = sets => sets.filter(s => s.type !== 'warmup').length;
/** "3 sets", "3 sets, plus 1 warm-up". */
function countText(sets) {
  const n = working(sets), warm = sets.length - n;
  return `${countOf(n, 'set')}${warm ? `, plus ${countOf(warm, 'warm-up')}` : ''}`;
}

/** Which routine block each block of a workout came from. Workouts started before blocks remembered it are matched by name. */
function fromRoutine(routine, blocks) {
  if (blocks.some(b => b.from)) return blocks;
  const left = [...routine.blocks];
  return blocks.map(b => { const i = left.findIndex(r => r.ex === b.ex); return i < 0 ? b : {...b, from: left.splice(i, 1)[0].id}; });
}
/** The blocks that count towards the routine: its own, and anything added that was actually done. */
const forRoutine = (routine, blocks) => fromRoutine(routine, blocks).filter(b => routine.blocks.some(r => r.id === b.from) || b.sets.some(s => s.done));
/** What the routine asked for against what was ticked, by exercise: [{ex, sets, did}], warm-ups left out. Unticked sets aren't saved with a workout, so this is
 *  the only trace of what was skipped. A swapped exercise counts for the one it stood in for, and sets beyond the plan aren't extra credit. */
function planKept(routine, blocks) {
  const now = fromRoutine(routine, blocks);
  return routine.blocks.map(r => { const b = now.find(x => x.from === r.id), sets = working(r.sets); return {ex: r.ex, sets, did: Math.min(sets, b ? working(b.sets.filter(s => s.done)) : 0)}; }).filter(x => x.sets);
}
/** What a workout changed about how its routine is put together, in plain words. Weights and reps don't count. */
function routineChanges(routine, blocks) {
  const now = forRoutine(routine, blocks), mine = r => now.find(b => b.from === r.id), kept = routine.blocks.filter(mine), out = [], kinds = l => l.sets.map(s => s.type).join();
  for (const r of routine.blocks) {
    const b = mine(r);
    if (!b) { out.push(`Removed ${r.ex}`); continue; }
    if (b.ex !== r.ex) out.push(`Swapped ${r.ex} for ${b.ex}`);
    if (working(b.sets) !== working(r.sets)) out.push(`${b.ex}: ${countOf(working(b.sets), 'set')}, not ${working(r.sets)}`);
    else if (kinds(b) !== kinds(r)) out.push(`${b.ex}: set types changed`);
  }
  for (const b of now) if (!routine.blocks.some(r => r.id === b.from)) out.push(`Added ${b.ex}`);
  const order = now.map(b => b.from).filter(id => kept.some(r => r.id === id));
  if (order.join() !== kept.map(r => r.id).join()) out.push('Changed the order');
  // Who is paired with whom, whatever letter the superset has.
  const pairs = (l, id) => kept.map(r => r.id).filter(x => { const a = l(id), b = l(x); return x !== id && a.ss && a.ss === b.ss; }).join();
  if (kept.some(r => pairs(id => routine.blocks.find(x => x.id === id), r.id) !== pairs(id => now.find(x => x.from === id), r.id)) || now.some(b => b.ss && !kept.some(r => r.id === b.from))) out.push('Changed a superset');
  return out;
}

/** Every session of one exercise, oldest first. */
function exerciseHistory(list, ex) {
  const help = assisted(ex);
  return list.map(w => { const s = flatSets(w).filter(x => x.ex === ex), all = s.filter(x => !x.warm), work = all.filter(x => x.reps !== 0); return (help ? work : all).length ? {w, t: w.start, sets: s, top: help ? 0 : Math.max(0, ...work.map(x => x.kg || 0)), e1rm: help ? 0 : Math.max(0, ...work.filter(x => x.type !== 'drop').map(x => e1rm(x.kg, x.reps))),
    ...(help ? {help: Math.min(...work.map(x => x.kg || 0))} : {}), volume: help ? 0 : work.reduce((t, x) => t + setVolume(x, x.side || eachHand(ex)), 0), reps: Math.max(0, ...work.map(x => x.reps || 0)), secs: Math.max(0, ...work.map(x => x.secs || 0))} : null; }).filter(Boolean);
}

/** Hard sets per muscle. Helping muscles count half. find(name) looks up an exercise. */
function muscleSets(list, from, to, find) {
  const out = {};
  for (const w of list) if (w.start >= from && w.start < to) for (const s of flatSets(w)) {
    const e = find(s.ex);
    if (s.warm || s.reps === 0 || !e || e.muscle === 'Cardio') continue;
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

if (typeof module !== 'undefined') module.exports = {planKept, SIDES, sideOf, twoSides, weakerSide, joinSides, splitBlock, setVolume, balance, unscramble, eachHand, highReps, repsAtWeight, warmupRamp, dropWeight, named, isObj, storedNum, tidySet, tidyShape, tidyWorkouts, oneSided, loadOf, offRangeFine, SET_TYPES, mainSet, setName, loadable, maxes, newSet, working, countText, blocksOf, flatSets, hasSets, e1rm, assisted, lastTime, hint, complete, currentBlock, nextSet, suggest1, records, allRecords, recordSet, bestSets, fromRoutine, forRoutine, routineChanges, exerciseHistory, muscleSets, plates, finished};
