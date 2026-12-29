'use strict';
/* Your equipment and the strength model, joined to your saved workouts. Everything the tracker suggests comes from here.
   gear.json  = {since, gyms: [{id, name}], gym (the last one used), list: [item], pending: [{id, photos, note, status, error, read, live}]}
   model.json = {shares: {exercise: [15 shares]}, at} : muscle shares learned from your own training */
let gear = readJson('gear', null), learned = readJson('model', {shares: {}});
if (!gear) {
  // The tracker starts blank. Routines and exercises from before are kept in a file of their own, and old workouts stay in the feed.
  if (routines.list.length || custom.list.length) Native.write('before-gear', JSON.stringify({routines: routines.list, exercises: custom.list}));
  if (routines.list.length) saveRoutines([]);
  gear = {since: active ? active.start : Date.now(), gyms: [], gym: null, list: [], pending: []};
  Native.write('gear', JSON.stringify(gear));
}
const saveGear = c => { gear = {...gear, ...c}; Native.write('gear', JSON.stringify(gear)); redraw(); };
const gearOf = name => gear.list.find(g => g.name === name) || null;
const gymName = id => (gear.gyms.find(g => g.id === id) || {}).name || '';
/** Workouts the tracker and the model learn from: logged here since the equipment list began, and imports you chose to learn from. */
let trackedMemo = {};
const tracked = () => (trackedMemo.list === training.list && trackedMemo.since === gear.since ? trackedMemo.out : (trackedMemo = {list: training.list, since: gear.since, out: training.list.filter(w => w.learn || (w.from === 'forkcast' && w.start >= gear.since))}).out);

/* ---------- adding equipment ---------- */
const mainOf = g => (byShare(g.start)[0] || [g.kind === 'd' ? 'Cardio' : 'Other'])[0];
const asExercise = g => ({name: g.name, muscle: mainOf(g), more: byShare(g.start).slice(1).map(x => x[0]), equip: g.equip, kind: g.kind, gear: g});
/** d = {name, type, equip, kind, main, help, step, brand, model, gym (typed name), photo, by}. Returns the name it was saved under. */
function addGear(d) {
  const at = (d.gym || '').trim(), gym = !isFree(d) && at ? gymNamed(at) : null;
  const name = uniqueName(d.name.trim() || 'Machine', gear.list.map(g => g.name), d.brand, at);
  const item = {id: uid(), name, type: d.type || null, equip: d.equip, kind: d.kind, gym, photo: d.photo || null, brand: d.brand || '', model: d.model || '', start: startMap(d.main || [], d.help || []), step: d.step > 0 ? d.step : usualStep(d.equip), added: Date.now(), by: d.by || 'text'};
  saveGear({list: [...gear.list, item]});
  // Adding a machine mid-workout says which gym this is, unless you've already said.
  if (gym && !(training1() && active.gymPicked)) pickGym(gym);
  return name;
}
/** Changes an item. A new name is carried through your workouts and routines, so its history stays together. */
function editGear(id, c) {
  const old = gear.list.find(g => g.id === id);
  if (!old) return;
  if (c.name && c.name !== old.name) {
    c = {...c, name: uniqueName(c.name, gear.list.filter(g => g.id !== id).map(g => g.name))};
    const swap = l => l.map(b => (b.ex === old.name ? {...b, ex: c.name} : b));
    if (active) saveActive({...active, blocks: swap(active.blocks)});
    if (routines.list.some(r => r.blocks.some(b => b.ex === old.name))) saveRoutines(routines.list.map(r => ({...r, blocks: swap(r.blocks)})));
    if (tracked().some(w => blocksOf(w).some(b => b.ex === old.name))) { const mine = new Set(tracked()); saveTraining(training.list.map(w => (mine.has(w) ? {...w, blocks: swap(blocksOf(w)), ...(w.records ? {records: w.records.map(r => (r.ex === old.name ? {...r, ex: c.name} : r))} : {})} : w))); }
    const {[old.name]: s, ...rest} = learned.shares || {};
    saveLearned({...learned, shares: s ? {...rest, [c.name]: s} : rest});
  }
  if (c.start) { const {[c.name || old.name]: gone, ...rest} = learned.shares || {}; saveLearned({...learned, shares: rest}); }
  saveGear({list: gear.list.map(g => (g.id === id ? {...g, ...c} : g))});
  if (c.start) relearn();
}
/** Takes it off your list. Anything logged on it stays, and adding the same name again picks its history back up. */
function removeGear(id) { const g = gear.list.find(x => x.id === id); saveGear({list: gear.list.filter(x => x.id !== id)}); if (g && g.photo) Native.deletePhoto(g.photo); }

let showGear = () => {};
const setPending = (id, c) => saveGear({pending: gear.pending.map(p => (p.id === id ? {...p, ...c} : p))});
const dropPending = (id, keep) => { const p = gear.pending.find(x => x.id === id); if (p) p.photos.forEach(x => x === keep || Native.deletePhoto(x)); saveGear({pending: gear.pending.filter(x => x.id !== id)}); };
/** Opens the camera for a machine's sticker. */
const snapMachine = () => Native.compose('Add a machine', 'Photograph the sticker that says what it is', JSON.stringify({gear: true, live: !!(active && !active.editing)}), 'Anything to add? e.g. the brand', 'Next');
/** Photos of a machine came in. Works without AI too: then you type what it is. */
function gearCaptured(q, from) {
  const p = {id: uid(), photos: q.photos, note: q.note, status: 'typed', live: !!from.live};
  saveGear({pending: [...gear.pending, p]});
  showGear(p.id);
  if (q.photos.length && aiReady()) identify(p.id);
}
async function identify(id) {
  const p = gear.pending.find(x => x.id === id);
  if (!p || running.has(id)) return;
  running.add(id);
  setPending(id, {status: 'working', error: ''});
  try { const r = await readGear({photos: p.photos, text: p.note}, mainModel(), send); setPending(id, r.clear ? {status: 'read', read: r} : {status: 'typed', error: "Couldn't tell what this is. Type it below, or take a closer photo of the sticker."}); }
  catch (e) { setPending(id, {status: 'typed', error: e.message}); }
  running.delete(id);
}
if (gear.pending.some(p => p.status === 'working')) saveGear({pending: gear.pending.map(p => (p.status === 'working' ? {...p, status: 'typed', error: 'Interrupted before it finished.'} : p))});

/* ---------- bringing in workouts from other apps ---------- */
let incoming = null; // {status: working | unit | ready | failed, list, unread, app, error, table, map}
const setIncoming = o => { incoming = o; redraw(); };
/** Starts reading a file of workouts. False if it's a Lungebox backup, which restore() handles. */
function startImport(text) {
  if (/^\s*\{/.test(text)) { try { if (Array.isArray(JSON.parse(text).days)) return false; } catch (e) { /* not a backup */ } }
  const hevy = /^\s*[{[]/.test(text) ? null : parseHevy(text);
  if (hevy && hevy.list.length) setIncoming({status: 'ready', app: 'Hevy', ...hevy});
  else readOther(text);
  return true;
}
async function readOther(text) {
  const table = readTable(text), fail = error => setIncoming({status: 'failed', error});
  if (!table) return fail("This file can't be read as a table. Export your workouts as CSV or JSON.");
  if (!aiReady()) return fail('Reading files from other apps needs an AI service, to work out what each column means. Hevy files work without one.');
  setIncoming({status: 'working'});
  try { const map = await mapColumns(table, mainModel(), send); needsUnit(table, map) ? setIncoming({status: 'unit', table, map}) : finishRead(table, map, 'kg'); } catch (e) { fail(e.message); }
}
function finishRead(table, map, unit) { const r = convertRows(table, map, unit); setIncoming(r.list.length ? {status: 'ready', app: map.app, ...r} : {status: 'failed', error: "None of the rows had a date and exercise that could be read."}); }
/** Workouts with sets that are only in the feed, such as an earlier import. */
const feedOnly = () => { const t = new Set(tracked()); return training.list.filter(w => hasSets(w) && !t.has(w)); };
const useFeed = () => setIncoming({status: 'ready', app: '', list: feedOnly(), unread: 0, here: true});
/** What an imported exercise is: {ex, n (sets), as (matching library exercise or null)}. Most used first. */
function importedExercises(list) {
  const n = {};
  for (const w of list) for (const s of flatSets(w)) n[s.ex] = (n[s.ex] || 0) + 1;
  return Object.entries(n).sort((a, b) => b[1] - a[1]).map(([ex, sets]) => ({ex, sets, as: LIBRARY.find(e => e.name === ex) || custom.list.find(e => e.name === ex) || matchText(ex)[0] || null}));
}
/** Saves what was read. learn: add its exercises to your equipment and let the model use it. Returns what happened. */
function saveImport(learn) {
  const {list, here} = incoming, before = training.list.length, ids = new Set(list.map(w => w.id));
  if (learn) {
    const more = importedExercises(list).filter(x => !gearOf(x.ex)).map(x => { const sets = list.flatMap(w => flatSets(w).filter(s => s.ex === x.ex)), a = x.as && fromLibrary(x.as), kind = sets.some(s => s.kg > 0) ? (a && a.kind === 'b' ? 'b' : 'w') : sets.some(s => s.reps > 0) ? 'b' : sets.some(s => s.km > 0) ? 'd' : 't', equip = a ? a.equip : 'Other';
      return {id: uid(), name: x.ex, type: a && LIBRARY.includes(x.as) ? a.type : null, equip, kind, gym: null, photo: null, brand: '', model: '', start: a ? startMap(a.main, a.help) : {}, step: usualStep(equip), added: Date.now(), by: 'import'}; });
    saveGear({list: [...gear.list, ...more]});
  }
  const mark = w => (learn ? {...w, learn: true} : w);
  saveTraining(here ? training.list.map(w => (ids.has(w.id) ? mark(w) : w)) : mergeWorkouts(training.list, list.map(w => { const old = training.list.find(x => x.id === w.id); return old && old.learn ? {...w, learn: true} : mark(w); })));
  if (learn) relearn();
  incoming = null; redraw();
  const added = training.list.length - before;
  return `${here ? 'Learning from' : 'Brought in'} ${list.length} ${list.length === 1 ? 'workout' : 'workouts'}${!here && added < list.length ? `, ${added} new` : ''}.`;
}

/* ---------- feeding the model ---------- */
/** Your weight and sex as they were first known. Only the first guess on new equipment uses them, so they stay fixed. */
function person() { const k = Object.keys(body.days).filter(x => okWeight(body.days[x].kg)).sort()[0]; return {kg: k ? body.days[k].kg : (profile || {}).weight || 75, sex: (profile || {}).sex, known: !!(k || (profile || {}).weight)}; }
const kgOn = t => { const b = lastBody('kg', dayKey(new Date(t))); return b ? b.v : person().kg; };
const modelled = g => !!g && (g.kind === 'w' || g.kind === 'b') && Object.keys(g.start).length > 0;
const extraOn = (g, t) => (g.kind === 'b' ? kgOn(t) * bodyPart(g) : 0);
/** Reps you had left: the quick question after a set, or RPE. */
const leftOf = s => (s.left !== null && s.left !== undefined ? {rir: s.left, more: s.left >= 12} : s.rpe ? {rir: 10 - s.rpe, more: s.rpe <= 6} : {rir: null});
const dayOf = t => { const d = body.days[dayKey(new Date(t))] || {}; return {sleep: d.sleep, energy: d.energy, soreness: d.soreness}; };
const asItems = (blocks, t) => blocks.map(b => { const g = gearOf(b.ex); return modelled(g) ? {ex: b.ex, sets: b.sets.filter(s => s.done !== null && s.reps > 0).map(s => ({load: (s.kg || 0) + extraOn(g, t), reps: s.reps, type: s.type, ...leftOf(s)}))} : null; }).filter(x => x && x.sets.length);
const modelSessions = () => tracked().map(w => ({t: w.start, day: dayOf(w.start), items: asItems(blocksOf(w), w.start)})).filter(s => s.items.length).sort((a, b) => a.t - b.t);
const modelExercises = () => { const p = person(); return Object.fromEntries(gear.list.filter(modelled).map(g => [g.name, {type: g.type || `own ${g.id}`, muscles: g.start, base: baseOf(g, p.kg, p.sex), free: isFree(g)}])); };
let brainMemo = null, suggestMemo = {};
/** The model after everything saved so far. Rebuilt only when something it depends on changes. */
function brain() {
  const on = [training.list, gear.list, body.days, learned, profile];
  if (!brainMemo || on.some((x, i) => x !== brainMemo.on[i])) {
    const m = strengthNow(modelExercises(), learned.shares || {}, modelSessions()), score = scoreModel(m.first);
    // Where it has been a worse guide than simply repeating last time, it steps aside.
    brainMemo = {on, m, score, trust: !(score.n >= 12 && score.model > score.repeat * 1.1)};
  }
  return brainMemo;
}
const saveLearned = o => { learned = o; Native.write('model', JSON.stringify(o)); };
let learning = 0;
/** Refits the muscle shares in the background. The same workouts always give the same shares. */
async function relearn() {
  const mine = ++learning, S = modelSessions(), ex = modelExercises(), names = new Set(S.flatMap(s => s.items.map(i => i.ex)));
  const shares = await learnShares(Object.fromEntries(Object.entries(ex).filter(([n]) => names.has(n))), S, () => new Promise(ok => setTimeout(ok, 0)));
  if (mine === learning) { saveLearned({shares, at: Date.now(), sessions: S.length}); redraw(); }
}

/** What to try next on block b of the workout in progress: {kg, reps, low, high, same, before, done, sd} or null. */
function adviceFor(b) {
  const g = gearOf(b.ex);
  if (!active || active.editing || !modelled(g)) return null;
  const br = brain();
  if (suggestMemo.a !== active || suggestMemo.br !== br) suggestMemo = {a: active, br, by: {}};
  const key = b.id;
  if (key in suggestMemo.by) return suggestMemo.by[key];
  return (suggestMemo.by[key] = br.trust || !lastTime(tracked(), b.ex) ? advise(g, b, br, active) : null);
}
/** The routine's rep range if it has one. Otherwise 8 to 12, unless you usually train this one lower or higher. */
function repRange(b, old) {
  const goal = (b.sets.find(s => s.target) || {}).target, reps = (old || []).map(s => s.reps).sort((x, y) => x - y), mid = reps[Math.floor(reps.length / 2)];
  return b.hi ? [b.lo || b.hi, b.hi] : goal ? [Math.max(1, goal - 3), goal] : mid && mid < 7 ? [Math.max(1, mid - 1), mid + 2] : mid > 13 ? [mid - 2, mid + 3] : [8, 12];
}
function advise(g, b, br, a) {
  const live = {t: a.start, day: dayOf(a.start), items: asItems(a.blocks.map(x => ({...x, sets: x.sets.filter(s => s.done)})), a.start)}, c = capacity(br.m, g.name, live);
  if (!c) return null;
  const extra = extraOn(g, a.start), work = s => s.type === 'normal' || s.type === 'failure', here = b.sets.filter(s => s.done && work(s) && s.reps > 0).pop(), last = lastTime(tracked(), g.name), old = last && last.block.sets.filter(s => work(s) && s.reps > 0), was = here || (old && old[old.length - 1]), [lo, hi] = repRange(b, old);
  const out = {before: c.before, done: c.done, sd: c.sd, max: Math.exp(c.y) - extra};
  if (g.kind === 'b') {
    const added = (was && was.kg) || 0, r = Math.floor(repsAt(c, extra + added));
    return r > hi + 2 && added > 0 ? {...out, ...pickWeight(c, {lo, hi, step: g.step, was: added, extra})} : {...out, kg: added || null, reps: Math.max(1, Math.min(30, c.before + c.done ? r : Math.floor(r * 0.7))), same: true};
  }
  const p = pickWeight(c, {lo, hi, step: g.step, was: was && was.kg > 0 ? was.kg : null, did: was && !here && leftOf(was).rir === null && a.start - last.w.start < 28 * 86400000 ? was.reps : null}), min = lightest(g) || g.step;
  return {...out, ...p, kg: Math.max(min, p.kg), low: Math.max(min, p.low), high: Math.max(min, p.high), ...(p.kg < min ? {reps: Math.max(1, Math.min(hi, Math.round(repsAt(c, min))))} : {})};
}
/** Reps to expect at a weight you chose yourself. */
const repsWith = (b, kg) => { const a = adviceFor(b), g = gearOf(b.ex); return a && kg > 0 && g.kind === 'w' ? Math.max(1, Math.min(b.hi || 30, Math.round((a.max / kg - 1) * 30 - 2))) : null; };
/** Plain reason for the suggestion. */
function adviceWhy(b, a) {
  const g = gearOf(b.ex), m = mainOf(g).toLowerCase(), known = brain().m.first.length > 0;
  if (b.sets.some((s, i) => asksLeft(b, i))) return 'Answer below to fine-tune this.';
  if (settings.rpe && !a.before && b.sets.some(s => s.done && s.type === 'normal' && !s.rpe)) return 'Add your RPE to fine-tune this.';
  if (a.done) return a.before ? 'From your sets today.' : 'From the sets you just did.';
  if (!a.before) return gear.list.some(x => x.id !== g.id && x.type && x.type === g.type && lastTime(tracked(), x.name)) ? `First time here. Based on your other ${(g.type || '').replace(/ \(.*\)$/, '').toLowerCase()}, starting light.` : known && brain().m.s.trained[GROUPS.indexOf(mainOf(g))] !== null ? `First time here. Based on how strong your ${m} ${/s$/.test(m) ? 'are' : 'is'} on other equipment, starting light.` : 'First time here, so this is a light guess. Your first three sets will set it.';
  const days = Math.round((active.start - lastTime(tracked(), g.name).w.start) / 86400000);
  return days > 28 ? `It's been ${Math.round(days / 7)} weeks, so this allows for some lost strength.` : a.same ? 'Same weight as last time.' : 'From your recent sessions.';
}
/** Should the app ask how many more reps you had? Never if you track RPE, which says the same thing. Otherwise on every set while a machine is new, then on the last set only. */
function asksLeft(b, si) {
  const g = gearOf(b.ex), s = b.sets[si];
  if (settings.rpe || s.rpe || settings.askLeft === false || !active || active.editing || !modelled(g) || !s.done || s.left !== undefined || s.type === 'warmup' || s.type === 'drop' || s.type === 'failure') return false;
  const c = (brain().m.s.seen[b.ex] || 0), newest = b.sets.reduce((m, x, i) => (x.done && (m < 0 || x.done >= b.sets[m].done) ? i : m), -1);
  return newest === si && (c < 1 || si === b.sets.length - 1);
}

/* ---------- what has been learned ---------- */
/** {start, now, moved}: the muscle map it began with, and what your training suggests. */
function muscleMap(g) { const l = (learned.shares || {})[g.name], now = l ? Object.fromEntries(GROUPS.map((m, i) => [m, l[i]]).filter(([, v]) => v >= 0.02)) : g.start; return {start: g.start, now, moved: !!l}; }
/** How a machine compares with a typical one of its kind, after three sessions. + means the numbers on it feel lighter. */
function machineFeel(g) { const {L, s} = brain().m, r = L.row[g.name]; return !r || r.free || (s.seen[g.name] || 0) < 3 ? null : {by: Math.exp(s.x[r.i]) - 1, sd: Math.sqrt(s.P[r.i * L.n + r.i])}; }
/** Strength of each muscle after every session, on a scale where 100 is a typical beginner of your size. */
function strengthHistory() {
  const S = modelSessions();
  if (!S.length) return [];
  const L = layout(modelExercises(), learned.shares || {}), {steps} = run(L, S, true), met = new Set();
  return steps.map((st, k) => { st.used.forEach(u => L.row[u.ex].w.forEach((w, m) => { if (w > 0.1) met.add(m); })); return {t: S[k].t, by: [...met].sort((a, b) => a - b).map(m => ({muscle: GROUPS[m], index: Math.exp(st.x[m]) * 100, sd: Math.sqrt(st.P[m * L.n + m])}))}; });
}
tellPlatform();
onLogged();
