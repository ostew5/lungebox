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
/** Saved data as it should have been: an older version could save an exercise called "undefined" from a damaged file. Written back only when something changes. */
function tidySaved() {
  const list = l => (Array.isArray(l) ? l : []), write = (name, was, now) => { if (JSON.stringify(was) !== JSON.stringify(now)) Native.write(name, JSON.stringify(now)); return now; };
  const names = l => list(l).filter(x => isObj(x) && named(x.name)).map(x => ({...x, name: named(x.name)}));
  training = write('workouts', training, {...training, list: tidyWorkouts(training.list)});
  routines = write('routines', routines, {...routines, list: list(routines.list).filter(isObj).map(r => ({r, t: tidyShape(r)})).filter(({r, t}) => t.blocks && (t.blocks.length || !list(r.blocks).length)).map(x => ({...x.t, name: x.t.name || 'Routine'}))});
  custom = write('exercises', custom, {...custom, list: names(custom.list)});
  if (active) active = write('active', active, isObj(active) && Number.isFinite(active.start) ? {...tidyShape(active), blocks: tidyShape(active).blocks || []} : null);
  gear = write('gear', gear, {...gear, gyms: list(gear.gyms).filter(isObj), list: names(gear.list), pending: list(gear.pending).filter(isObj)});
}
tidySaved();
const saveGear = (c, asIs) => { gear = {...gear, ...c, ...(asIs ? {} : {...(c.list ? {list: markAll(gear.list, c.list)} : {}), ...(c.gyms ? {gyms: markAll(gear.gyms, c.gyms)} : {})})}; Native.write('gear', JSON.stringify(gear)); redraw(); };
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
  const item = {id: uid(), name, type: d.type || null, equip: d.equip, kind: d.kind, gym, photo: d.photo || null, ...(d.whole ? {whole: d.whole} : {}), brand: d.brand || '', model: d.model || '', ...(d.setup ? {setup: d.setup} : {}), start: startMap(d.main || [], d.help || [], d.type), step: d.step > 0 ? d.step : usualStep(d.equip), ...(typeof d.side === 'boolean' ? {side: d.side} : {}), added: Date.now(), by: d.by || 'text'};
  saveGear({list: [...gear.list, item]});
  if (needsMove(item)) askPose(item.id); // not in the library and no name match, so ask how it moves
  // Adding a machine mid-workout says which gym this is, unless you've already said.
  if (gym && !(training1() && active.gymPicked)) pickGym(gym);
  return name;
}
/** Typed as done on a machine you have here ("calf raise on leg press"): the same sled, so it takes that machine's gym and weight jumps. */
function onMine(d) {
  const here = gymNow(), mine = d.on ? gear.list.filter(g => g.type === d.on && (!g.gym || !here || g.gym === here)).sort((a, b) => (b.gym === here) - (a.gym === here) || b.added - a.added)[0] : null;
  return mine ? {...d, mine: mine.name, step: stepOf(mine), ...(mine.gym ? {gym: gymName(mine.gym)} : {})} : d;
}
/** Carries an exercise's new name through your workouts, routines and what has been learned about it. */
function renameEverywhere(was, name, asIs) {
  const swap = l => l.map(b => (b.ex === was ? {...b, ex: name} : b));
  if (active) saveActive({...active, blocks: swap(active.blocks)});
  if (routines.list.some(r => r.blocks.some(b => b.ex === was))) saveRoutines(routines.list.map(r => ({...r, blocks: swap(r.blocks)})), asIs);
  if (tracked().some(w => blocksOf(w).some(b => b.ex === was))) { const mine = new Set(tracked()); saveTraining(training.list.map(w => (mine.has(w) && blocksOf(w).some(b => b.ex === was) ? {...w, blocks: swap(blocksOf(w)), ...(w.records ? {records: w.records.map(r => (r.ex === was ? {...r, ex: name} : r))} : {})} : w)), asIs); }
  const {[was]: s, ...rest} = learned.shares || {};
  saveLearned({...learned, shares: s ? {...rest, [name]: s} : rest});
}
/** Changes an item. A new name is carried through your workouts and routines, so its history stays together. */
function editGear(id, c) {
  const old = gear.list.find(g => g.id === id);
  if (!old) return;
  const before = sideFor(old.name);
  if (c.name && c.name !== old.name) {
    c = {...c, name: uniqueName(c.name, gear.list.filter(g => g.id !== id).map(g => g.name))};
    renameEverywhere(old.name, c.name);
  }
  if (c.start) { const {[c.name || old.name]: gone, ...rest} = learned.shares || {}; saveLearned({...learned, shares: rest}); }
  saveGear({list: gear.list.map(g => (g.id === id ? {...g, ...c} : g))});
  const name = c.name || old.name, side = sideFor(name);
  if (side !== before) sideChanged(name, side);
  if (c.start) relearn();
}
/** One side at a time was turned on or off, so the workout under way and your routines follow. Sets already done stay as they were. */
function sideChanged(ex, side) {
  const off = b => b.ex === ex && !!b.side !== side;
  if (active && !active.editing && active.blocks.some(off)) saveActive({...active, blocks: active.blocks.map(b => (off(b) ? {...splitBlock(b, side), side} : b))});
  if (routines.list.some(r => r.blocks.some(b => off(b) && b.side !== undefined))) saveRoutines(routines.list.map(r => (r.blocks.some(off) ? {...r, blocks: r.blocks.map(b => (off(b) && b.side !== undefined ? {...b, side} : b))} : r)));
}
/** How close one exercise is to another, for replacing: 0 same main muscle and kind of movement, 1 same muscle, 2 anything else. */
function likeness(of, name) {
  const a = findExercise(of), b = findExercise(name), kind = e => movement((e.gear && e.gear.type) || e.name);
  return a.muscle !== b.muscle ? 2 : kind(a) && kind(a) === kind(b) ? 0 : 1;
}
/** A first session from a few common machines. Adds what it uses to your equipment and starts it, or joins the workout in progress. */
function startStarter(picked) {
  const names = starterPlan(picked).map(n => { const have = gear.list.find(x => x.type === n && sameSides(x.name, n)); return have ? have.name : addGear({...fromLibrary(LIBRARY.find(e => e.name === n)), by: 'starter'}); });
  if (!active) { startWorkout(null); saveActive({...active, title: 'First full-body session'}); }
  saveActive({...active, blocks: [...active.blocks, ...names.filter(n => !active.blocks.some(b => b.ex === n)).map(n => newBlock(n, {...(findExercise(n).kind === 't' ? {} : {lo: 8, hi: 12}), starter: true, sets: [newSet(), newSet()]}))]});
}
/** Takes it off your list. Anything logged on it stays, and adding the same name again picks its history back up. */
function removeGear(id) { const g = gear.list.find(x => x.id === id); saveGear({list: gear.list.filter(x => x.id !== id)}); for (const x of g ? [g.photo, g.whole] : []) if (x) Native.deletePhoto(x); }

let showGear = () => {}, showEdit = () => {};
const setPending = (id, c) => saveGear({pending: gear.pending.map(p => (p.id === id ? {...p, ...c} : p))});
const dropPending = (id, keep) => { const p = gear.pending.find(x => x.id === id); if (p) [...p.photos, p.whole].forEach(x => !x || [].concat(keep).includes(x) || Native.deletePhoto(x)); saveGear({pending: gear.pending.filter(x => x.id !== id)}); };
/** Opens the camera for a machine's sticker. */
const snapMachine = () => Native.compose('Photo of a machine', 'Photograph the sticker that says what it is', JSON.stringify({gear: true, live: !!(active && !active.editing)}), 'Anything to add? e.g. the brand', 'Next');
/** Opens the camera for a second photo, of the whole machine. to: {id} an item of yours, or {pending}. */
const snapWhole = to => Native.compose('The whole machine', 'Stand back so the seat, pads and handles are all in the picture', JSON.stringify({gear: true, ...to}), 'Anything to add?', 'Next');
/** The second photo came in: it joins what it was taken for, and only the last one is kept. */
function wholeCaptured(q, from) {
  const [whole, ...spare] = q.photos; spare.forEach(x => Native.deletePhoto(x));
  const old = from.pending ? gear.pending.find(x => x.id === from.pending) : gear.list.find(x => x.id === from.id);
  if (!whole || !old) return q.photos.forEach(x => Native.deletePhoto(x));
  if (old.whole) Native.deletePhoto(old.whole);
  if (from.pending) { setPending(old.id, {whole}); showGear(old.id); }
  else { editGear(old.id, {whole}); showEdit(old.id); }
}
/** Photos of a machine came in. Works without AI too: then you type what it is. */
function gearCaptured(q, from) {
  if (from.pending || from.id) return wholeCaptured(q, from);
  const p = {id: uid(), photos: q.photos, note: q.note, status: 'typed', live: !!from.live};
  saveGear({pending: [...gear.pending, p]});
  showGear(p.id);
  if (q.photos.length && aiReady()) identify(p.id);
}
/* ---------- pictures ---------- */
const aboutMove = e => ({name: e.gear && e.gear.type ? e.gear.type : e.gear && !/\(/.test(e.name) ? `${e.name} (${e.equip})` : e.name, equipment: e.equip, muscle: e.muscle, others: e.more || []});
/** What an exercise is drawn from. Its library match says how it moves, but not that you do it one arm or leg at a time: when your own name for it
 *  says so and the match doesn't, your name decides, and the match only helps where the name means nothing by itself. */
function nameSpec(e) {
  const x = aboutMove(e), g = e.gear, limb = oneLimb(e.name);
  if (!g || !g.type || !limb) return matchSpec(x);
  const kit = e.name.match(/ \(([^)]*)\)$/), own = !kit || movement(kit[1]) ? `${plainName(e.name)} (${e.equip})` : e.name; // "(Leg Press)" is where it's done, not how it moves
  if (clipFor(own, e.equip) || moveNamed(plainSide(own))) return matchSpec({...x, name: own});
  return matchSpec(oneLimb(g.type) ? x : {...x, name: `Single ${limb === 'arm' ? 'Arm' : 'Leg'} ${g.type}`});
}
/** No library exercise shows how it moves, so its animation can be made or changed. */
const ownMove = g => !g.type || (!!oneLimb(g.name) && !nameSpec(asExercise(g)));
/** What to draw for an exercise: {spec, fits}. An answer saved on the equipment wins, then its name. spec is null if there's nothing to draw. */
function pictureOf(name) {
  const e = findExercise(name), g = e.gear, saved = g && g.pose;
  if (saved) return {fits: saved.fits, spec: saved.fits === 'none' ? null : cleanSpec({...saved.spec, main: [e.muscle], helping: e.more})};
  const spec = nameSpec(e);
  return {spec, fits: spec ? 'name' : 'unknown'};
}
const drawing = new Set(); let drawError = '';
const setPose = (id, pose) => saveGear({list: gear.list.map(g => (g.id === id ? {...g, pose, poseWait: undefined} : g))});
const setWait = (id, poseWait) => saveGear({list: gear.list.map(g => (g.id === id ? {...g, poseWait} : g))});
/* Making a movement needs the body, to check it, and the imported movements. The screens say how to load them (ui/figure.js). */
let moveKit = null;
/** Nothing here matches it well, so it's worth asking AI how it moves. */
const needsMove = g => !!g && ownMove(g) && ['w', 'b'].includes(g.kind) && !clipFor(g.name, g.equip);
/** What AI is told about an item: its name, what the sticker said and up to two photos of it. */
function moveFacts(g) {
  const e = asExercise(g), photos = [['sticker', g.photo], ['whole', g.whole]].filter(([, id]) => id && Native.hasPhoto(id)).map(([what, id]) => ({what, id}));
  return {name: g.name, equipment: g.equip, muscle: e.muscle, others: e.more, brand: g.brand, model: g.model, setup: g.setup, photos: rapid().blind ? [] : photos};
}
/** Has AI match or make the movement for something typed or photographed. words: what the person said wasn't right about the one shown.
 *  A new one waits to be looked at (pose.check). Offline it's left to try again when the connection is back. */
async function askPose(id, words = '') {
  const g = gear.list.find(x => x.id === id);
  if (!g || drawing.has(id) || !aiReady() || !moveKit) return;
  drawing.add(id); drawError = ''; redraw();
  try {
    const kit = await moveKit(), x = moveFacts(g), who = p => ({model: p.model, send: sendTo(p)});
    const r = await NewMove.make(x, {...kit, words, current: words ? pictureOf(g.name).spec : null,
      rapid: {...who(rapid()), search: settings.search !== false && endpointOf(rapid().id).search && !!(g.brand || g.model)}, review: who(review1()),
      eye: [rapid(), review1()].filter(p => !p.blind).map(who)[0] || null});
    if (words && r.fits === 'none') { drawError = "That change didn't pass the checks, so the animation is as it was."; setWait(id, undefined); }
    else setPose(id, {fits: r.fits, spec: r.spec, at: Date.now(), ...(r.spec ? {check: true, source: NewMove.source(r, x), how: r.how, links: r.links, checked: r.checked, ...(r.question ? {question: r.question} : {})} : {})});
  } catch (e) {
    if (/^No internet/.test(e.message) && !words) setWait(id, true);
    else drawError = e.message;
  }
  drawing.delete(id); redraw();
}
/** Anything left waiting for a connection has another go. */
function retryMoves() { if (moveKit && aiReady()) for (const g of gear.list) if (g.poseWait) askPose(g.id); }
async function identify(id) {
  const p = gear.pending.find(x => x.id === id);
  if (!p || running.has(id)) return;
  running.add(id);
  setPending(id, {status: 'working', error: ''});
  try { const r = await readGear({photos: p.photos, text: p.note}, rapid().model, sendTo(rapid())); setPending(id, r.clear ? {status: 'read', read: onMine(r)} : {status: 'typed', error: "Couldn't tell what this is. Type it below, or take a closer photo of the sticker."}); }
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
  const redo = dayFirst => setIncoming({status: 'ready', app: 'Hevy', ...parseHevy(text, dayFirst), dayFirst, redo});
  if (hevy && hevy.list.length) setIncoming({status: 'ready', app: 'Hevy', ...hevy, dayFirst: !!hevy.order && hevy.order.dayFirst, redo});
  else if (hevy && hevy.unread) setIncoming({status: 'failed', error: `None of the rows could be read: each needs an exercise name, a date and a number. ${hevy.unread} left out.`});
  else {
    const known = knownFile(text);
    if (!known) readOther(text); else if (needsUnit(known.table, known.map)) setIncoming({status: 'unit', ...known}); else finishRead(known.table, known.map, 'kg');
  }
  return true;
}
async function readOther(text) {
  const table = readTable(text), fail = error => setIncoming({status: 'failed', error});
  if (!table) return fail("This file can't be read as a table. Export your workouts as CSV or JSON.");
  if (!aiReady()) return fail(`The headings in this file aren't ones Lungebox knows, so it needs an AI service to work out what each column means. Files from ${IMPORT_APPS.map(a => a.app).join(', ').replace(/, (?=[^,]*$)/, ' and ')} work without one.`);
  setIncoming({status: 'working'});
  try { const map = await mapColumns(table, rapid().model, sendTo(rapid())); needsUnit(table, map) ? setIncoming({status: 'unit', table, map}) : finishRead(table, map, 'kg'); } catch (e) { fail(e.message); }
}
function finishRead(table, map, unit, dayFirst) {
  const order = dateOrder(table.rows.map(r => r[table.head.indexOf(map.date)]));
  if (dayFirst === undefined && order) dayFirst = order.dayFirst;
  const r = convertRows(table, dayFirst === undefined ? map : {...map, day_first: dayFirst}, unit);
  setIncoming(r.list.length ? {status: 'ready', app: map.app, ...r, order, dayFirst, redo: d => finishRead(table, map, unit, d)} : {status: 'failed', error: "None of the rows had a date and exercise that could be read."});
}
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
      return {id: uid(), name: x.ex, type: a && LIBRARY.includes(x.as) ? a.type : null, equip, kind, gym: null, photo: null, brand: '', model: '', start: a ? startMap(a.main, a.help, a.type) : {}, step: usualStep(equip), added: Date.now(), by: 'import'}; });
    saveGear({list: [...gear.list, ...more]});
  }
  const mark = w => (learn ? {...w, learn: true} : w);
  saveTraining(here ? training.list.map(w => (ids.has(w.id) ? mark(w) : w)) : mergeWorkouts(training.list, list.map(w => { const old = training.list.find(x => sameImport(x, w)), next = old ? keepSaid(old, w) : w; return old && old.learn ? {...next, learn: true} : mark(next); })));
  if (learn) relearn();
  if (settings.loggedOff && toAsk().length) saveSettings({loggedOff: false});
  // History with RPE means you track it. Said once, and if you turn it off again it stays off.
  const rpe = !settings.rpe && !settings.rpeSaid && list.some(w => flatSets(w).some(s => s.rpe > 0));
  if (rpe) saveSettings({rpe: true, rpeSaid: true});
  incoming = null; redraw();
  const added = training.list.length - before;
  return `${here ? 'Learning from' : 'Brought in'} ${list.length} ${list.length === 1 ? 'workout' : 'workouts'}${!here && added < list.length ? `, ${added} new` : ''}.${rpe ? " Your history records effort (RPE), so each set now has an RPE box. To hide it, turn RPE off in Settings." : ''}`;
}

/* ---------- feeding the model ---------- */
/** Your weight and sex as they were first known. Only the first guess on new equipment uses them, so they stay fixed. */
function person() { const k = Object.keys(body.days).filter(x => okWeight(body.days[x].kg)).sort()[0]; return {kg: k ? body.days[k].kg : (profile || {}).weight || 75, sex: (profile || {}).sex, known: !!(k || (profile || {}).weight)}; }
const kgOn = t => { const b = lastBody('kg', dayKey(new Date(t))); return b ? b.v : person().kg; };
// Assisted machines are left out, as the number on them is help rather than load.
const modelled = g => !!g && (g.kind === 'w' || g.kind === 'b') && Object.keys(g.start).length > 0 && !assisted(g.name);
const extraOn = (g, t) => (g.kind === 'b' ? kgOn(t) * bodyPart(g) : 0);
/** Reps you had left: the quick question after a set, or RPE. */
const leftOf = s => (s.left !== null && s.left !== undefined ? {rir: s.left, more: s.left >= 12} : s.rpe ? {rir: 10 - s.rpe, more: s.rpe <= 6} : {rir: null});
/** The suggestion it was done with asked for a set to failure. */
const aimedFail = s => !!s.sug && s.sug.rest === 0;
/** Clearly more reps in hand than planned. When the plan is failure, RPE 9.5 is close enough to it. */
const spare = (left, rest) => left !== null && left > (rest || 0.5);
const dayOf = t => { const d = body.days[dayKey(new Date(t))] || {}; return {sleep: sleptOn(dayKey(new Date(t))), energy: d.energy, soreness: d.soreness}; };
const asItems = (blocks, t) => blocks.map(b => { const g = gearOf(b.ex); return modelled(g) ? {ex: b.ex, sets: b.sets.filter(s => s.done !== null && s.reps > 0 && !(s.fast && leftOf(s).rir === null)).map(s => ({load: (s.kg || 0) + extraOn(g, t), reps: s.reps, type: s.type, ...(s.sure ? {sure: true} : {}), ...(aimedFail(s) ? {aim: 0} : {}), ...leftOf(s)}))} : null; }).filter(x => x && x.sets.length);
const modelSessions = () => tracked().map(w => ({t: w.start, day: dayOf(w.start), items: asItems(blocksOf(w), w.start)})).filter(s => s.items.length).sort((a, b) => a.t - b.t);
const modelExercises = () => { const p = person(); return Object.fromEntries(gear.list.filter(modelled).map(g => [g.name, {type: g.type || `own ${g.id}`, muscles: g.start, base: onCurve(baseOf(g, p.kg, p.sex)), free: isFree(g)}])); };
let brainMemo = null, suggestMemo = {};
/** The model after everything saved so far. Rebuilt only when something it depends on changes. */
function brain() {
  const on = [training.list, gear.list, body.days, sleepLog.nights, learned, profile];
  if (!brainMemo || on.some((x, i) => x !== brainMemo.on[i])) {
    const m = strengthNow(modelExercises(), learned.shares || {}, modelSessions()), score = scoreModel(m.first);
    // Where it has been a worse guide than simply repeating last time, it steps aside.
    brainMemo = {on, m, score, trust: !score.worse};
  }
  return brainMemo;
}
/* ---------- maturity: how well the model knows a machine and a muscle ---------- */
/* Read from the model's own uncertainty, so nothing extra is stored. CHOICE: where 0, 1 and "known" sit. */
const RIPE = {machine: {none: 0.3, full: 0.05, known: 0.08, sessions: 2}, muscle: {none: 0.32, full: 0.15, known: 0.2}};
const ripeness = (sd, r) => Math.max(0, Math.min(1, Math.log(r.none / sd) / Math.log(r.none / r.full)));
/** {score 0 to 1, known, sd, sessions, muscle: {score, known, sd}, fresh} for an exercise, as it stood before today's workout, so it doesn't change
 *  halfway through one. sd = how far off a prediction for it could be (0.1 is about 10%). muscle is about the mix of muscles it uses.
 *  fresh = either one isn't known yet, so a surprise says the model is wrong and not that you've changed. Null for what isn't modelled. */
function maturity(name) {
  const br = brain(), {L, s} = br.m, r = L.row[name], t = active && !active.editing ? active.start : Date.now(), day = dayKey(new Date(t));
  if (!r) return null;
  if (!br.ripe || br.ripe.day !== day) br.ripe = {day, by: {}};
  if (br.ripe.by[name]) return br.ripe.by[name];
  const c = capacity(br.m, name, {t, day: {}, items: []}), sessions = s.seen[name] || 0, sd = c.sd, known = sessions >= RIPE.machine.sessions && sd <= RIPE.machine.known;
  const now = ahead(L, s, t);
  let v = 0; for (let i = 0; i < GROUPS.length; i++) for (let j = 0; j < GROUPS.length; j++) v += r.w[i] * r.w[j] * now.P[i * L.n + j];
  const msd = Math.sqrt(v), muscle = {score: ripeness(msd, RIPE.muscle), known: msd <= RIPE.muscle.known, sd: msd};
  return (br.ripe.by[name] = {score: sessions ? ripeness(sd, RIPE.machine) : 0, known, sd, sessions, muscle, fresh: !known || !muscle.known});
}
/** The same for one muscle by itself, such as 'Chest': {score, known, sd, trained (when last, or null)}. */
function muscleMaturity(group) {
  const {L, s} = brain().m, i = GROUPS.indexOf(group), now = ahead(L, s, active && !active.editing ? active.start : Date.now()), sd = Math.sqrt(now.P[i * L.n + i]);
  return {score: s.trained[i] === null ? 0 : ripeness(sd, RIPE.muscle), known: s.trained[i] !== null && sd <= RIPE.muscle.known, sd, trained: s.trained[i]};
}
/** Was this set's suggestion made while the machine was new? Sets from before that was noted go by how many sessions (n) came before. */
const wasFresh = (s, n) => !!s.sug && s.sug.kg !== null && (s.sug.fresh ?? n < RIPE.machine.sessions);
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
  if (suggestMemo.a !== active || suggestMemo.br !== br || suggestMemo.set !== settings) suggestMemo = {a: active, br, set: settings, by: {}};
  const key = b.id;
  if (key in suggestMemo.by) return suggestMemo.by[key];
  return (suggestMemo.by[key] = br.trust || !lastTime(tracked(), b.ex) || loadOf(b) < 1 ? planned(g, b, advise(g, b, br, active)) : null);
}
/** The last time at your usual weight: a planned lighter day says nothing about what you can do. */
const lastUsual = ex => lastTime(tracked().filter(w => !blocksOf(w).some(x => x.ex === ex && loadOf(x) < 1)), ex);
/** A routine's own reps and weight come first: the model only fills in inside them. A first go at a bodyweight move is left open. */
function planned(g, b, a) {
  if (!a) return a;
  const load = loadOf(b), own = rangeFor(g.name, b).how === 'routine', never = g.kind === 'b' && !lastTime(tracked(), g.name), did = b.sets.filter(s => s.done && s.reps > 0 && s.type !== 'warmup').pop();
  let p = a;
  // First time: no number until you've done a set, then build from that one, leaving 2 in the tank.
  if (never) { const lf = did ? leftOf(did).rir : null; p = did ? {...p, kg: did.kg || null, reps: Math.max(1, did.reps + (a.rest === 0 ? tired(did, lf ?? 0, b.sets.filter(s => s.done && s.reps > 0 && s.type !== 'warmup'), b) : 0) + (lf === null ? 0 : Math.min(lf, 6) - (a.rest === 0 ? 0 : 2)))} : {...p, kg: null, open: true}; }
  if (own && !p.open) p = {...p, reps: g.kind === 'b' ? ((never || a.rest === 0) && did ? Math.min(a.hi, p.reps) : a.hi) : Math.max(did ? a.least : a.lo, Math.min(a.hi, p.reps))};
  if (load < 1) {
    const last = lastUsual(g.name), usual = last ? Math.max(0, ...last.block.sets.filter(s => s.type !== 'warmup').map(s => s.kg || 0)) : a.kg || 0, step = stepOf(g);
    const kg = inUnit(Math.round(Math.max(load ? barOf(g) || (g.kind === 'w' ? step : 0) : 0, Math.round(usual * load / step) * step) * 100) / 100);
    p = {...p, kg: g.kind === 'b' ? kg || null : kg, reps: p.open ? p.reps : a.hi, open: p.open && !own, lighter: true, fast: false};
  }
  return p;
}
/** The same, for an exercise when no workout is running: what to try next time. */
function nextTime(name) {
  const g = gearOf(name);
  return !g || !modelled(g) || !lastTime(tracked(), name) ? null : advise(g, newBlock(name), brain(), {start: Date.now(), blocks: []});
}
/* ---------- rep ranges ---------- */
const trainGoal = () => goalById(settings.trainGoal || ({gain: 'muscle', recomp: 'muscle', lose: 'cut'}[settings.aim] || 'general'));
/** A new goal starts every range again from what suits it, except the ones you fixed. */
const setTrainGoal = id => { if (id !== trainGoal().id || !settings.trainGoal) saveSettings({trainGoal: id, ...(id !== trainGoal().id ? {repGoalAt: Date.now()} : {})}); };
/** A big lift: works more than one muscle, led by a large one. */
const SMALL = ['Biceps', 'Triceps', 'Forearms', 'Calves', 'Core', 'Adductors', 'Traps'];
const isBig = g => !!g && Object.keys(g.start).length >= 2 && !SMALL.includes(mainOf(g));
/** Did you choose this set's weight or reps yourself? True for sets with no suggestion. */
const ownWeight = s => { const q = s.sug; return !q || q.kg === null || (s.kg > 0 && q.kg > 0 && Math.abs(Math.log(s.kg / q.kg)) > 0.07); };
function ownChoice(s) { return ownWeight(s) || (s.reps < s.sug.reps - 2 && leftOf(s).rir >= 2); }
function repSessions() {
  const before = {}, count = blocks => { for (const ex of new Set(blocks.map(b => b.ex))) before[ex] = (before[ex] || 0) + 1; };
  // While a machine is new, any gap between you and the suggestion is the model being wrong, so it says nothing about the reps you like.
  const items = blocks => blocks.map(b => { const g = gearOf(b.ex), sets = modelled(g) ? b.sets.filter(s => !wasFresh(s, before[b.ex] || 0) && s.done !== null && s.reps > 0 && !s.fast && (s.type === 'normal' || s.type === 'failure')) : [], own = sets.some(ownChoice), fail = sets.length > 0 && sets.every(s => { const l = saidLeft(s); return l === null ? aimedFail(s) : l < 1; });
    // Reps fall from set to set at failure, so the first set says what you were after. Going all out on a suggestion says nothing about the reps you like.
    const reps = (fail ? sets.slice(0, 1) : sets).map(s => s.reps).sort((x, y) => x - y); return sets.length && !(fail && !own) ? {ex: b.ex, z: Math.log((reps[Math.floor((reps.length - 1) / 2)] + reps[Math.floor(reps.length / 2)]) / 2), reps, own} : null; }).filter(Boolean);
  const all = [...tracked()].sort((a, b) => a.start - b.start).map(w => { const x = {t: w.start, items: items(blocksOf(w))}; count(blocksOf(w)); return x; });
  if (training1()) all.push({t: active.start, items: items(active.blocks.map(b => ({...b, sets: b.sets.filter(s => s.done)})))});
  return all.filter(s => s.items.length && s.t >= (settings.repGoalAt || 0)).sort((a, b) => a.t - b.t);
}
let repMemo = {on: []};
function repStyle() {
  const on = [active, training.list, gear.list, settings];
  if (on.some((x, i) => x !== repMemo.on[i])) {
    const kit = gear.list.filter(modelled), goal = trainGoal(), by = Object.fromEntries(kit.map(g => [g.name, g]));
    repMemo = {on, m: learnReps({sessions: repSessions(), traits: Object.fromEntries(kit.map(g => [g.name, {big: isBig(g), lower: LOWER.includes(mainOf(g)), free: isFree(g)}])), start: ex => goalPick(goal, isBig(by[ex])), picks: Object.fromEntries(kit.filter(g => g.range && (g.range.lock || g.range.t >= (settings.repGoalAt || 0))).map(g => [g.name, g.range]))})};
  }
  return repMemo.m;
}
/** {lo, hi, how} for an exercise. how = lock (you fixed it), routine, you (you set it, still learning), learned, style or goal. b = the block, if in a workout. */
function rangeFor(name, b = null) {
  const g = gearOf(name);
  if (g && g.range && g.range.lock) return {lo: g.range.lo, hi: g.range.hi, how: 'lock'};
  // 8 to 12 is what routines were given before ranges were learned, so it counts as not set.
  if (b && b.hi && (b.starter || !(b.lo === 8 && b.hi === 12))) return {lo: b.lo || b.hi, hi: b.hi, how: b.starter ? 'starter' : 'routine'};
  if (!modelled(g)) return {lo: 8, hi: 12, how: 'goal'};
  const x = repStyle().get(name); return {lo: x.range[0], hi: x.range[1], how: x.how};
}
/** Sets a range by hand. lock keeps it there. Otherwise it's a strong hint that later sets can still move. null goes back to automatic. */
function setRange(name, range, lock = false) {
  const g = gearOf(name);
  if (!g) return;
  if (active && active.blocks.some(b => b.ex === name && b.hi)) saveActive({...active, blocks: active.blocks.map(b => (b.ex === name ? {...b, lo: null, hi: null} : b))});
  saveGear({list: gear.list.map(x => (x.id !== g.id ? x : range ? {...x, range: {lo: range[0], hi: range[1], t: training1() ? active.start : Date.now(), lock}} : {...x, range: undefined}))});
}
/** A warning for a range outside what's studied for your goal. A range learned from you is judged by its middle, so a set or two at one end don't raise it. */
const rangeNote = (g, lo, hi, how) => { const mid = how === 'learned' || how === 'style' ? Math.round(Math.sqrt(lo * hi)) : null; return rangeWarning(trainGoal(), isBig(g), mid || lo, mid || hi); };
let effortMemo = {on: []};
/** How close to failure you train, learned from every working set with an RPE or reps left. Planned lighter days don't count, nor does doing just
 *  what was suggested on a new machine, as how hard that was is down to the guess. */
function effortModel() {
  const on = [active, training.list, gear.list, settings];
  if (on.some((x, i) => x !== effortMemo.on[i])) {
    const goal = trainGoal(), usual = [leftFor(goal, true, 12), leftFor(goal, false, 12)], by = Object.fromEntries(gear.list.map(g => [g.name, isBig(g)])), out = [], before = {};
    const add = (blocks, t) => { for (const b of blocks) if (b.ex in by && loadOf(b) === 1) for (const s of b.sets) { const left = saidLeft(s); if (left !== null && s.reps > 0 && !s.fast && (s.type === 'normal' || s.type === 'failure') && !(wasFresh(s, before[b.ex] || 0) && !ownWeight(s) && s.reps <= s.sug.reps)) out.push({t, big: by[b.ex], left, own: ownEffort(s)}); } };
    for (const w of [...tracked()].sort((a, b) => a.start - b.start)) { if (!active || w.id !== active.editing) add(blocksOf(w), w.start); for (const ex of new Set(blocksOf(w).map(b => b.ex))) before[ex] = (before[ex] || 0) + 1; }
    // Supersets are logged in turns, so today's sets go in the order they were done.
    if (training1()) for (const {b, s} of active.blocks.flatMap(b => b.sets.filter(s => s.done).map(s => ({b, s}))).sort((x, y) => x.s.done - y.s.done)) add([{...b, sets: [s]}], active.start);
    effortMemo = {on, m: learnEffort(out, usual)};
  }
  return effortMemo.m;
}
/** Did how hard this set was come from you, rather than from doing what was suggested? Falling short counts too: you stopped early, or
 *  kept going until nothing was left when you'd been asked to hold some back. New machines, where the weight was just wrong, are left out in effortModel. */
const ownEffort = s => ownWeight(s) || s.reps !== s.sug.reps;
/** What has been learned about it, for reading out: {left, sd, n, start, settled, by: {big, small}}, in reps left. Null before three sets say anything. */
function effortLearned() {
  const m = effortModel(), both = k => (m.big[k] * m.big.n + m.small[k] * m.small.n) / m.n;
  return m.n < 3 ? null : {left: both('left'), sd: both('sd'), n: m.n, start: both('start'), settled: !m.wake && both('sd') < 0.35, by: {big: m.big, small: m.small}};
}
/** Is it known well enough to stop asking after every set? One surprising answer is enough to start asking again. */
const effortKnown = () => { const m = effortModel(), e = effortLearned(); return m.n >= 12 && !m.off && e.settled; };
/** What an RPE means in reps you had left. A half step is the lower number for sure, and maybe one more. */
function rpeTip(v) {
  const sure = Math.floor(10 - v), more = `${sure} more`;
  return v >= 10 ? 'Nothing left. Not one more rep.' : v === 9.5 ? 'Maybe 1 more, but not for sure.' : v <= 6 ? `Definitely ${more}, probably others too.` : v % 1 ? `Definitely ${more}. Maybe ${sure + 1}.` : `Definitely ${more}.`;
}
/** Ready to be told about RPE: once the reps-left question has been answered on 20 sets over 3 workouts. CHOICE: both numbers. */
function readyForRpe() {
  if (settings.rpe || settings.rpeSaid) return false;
  const n = tracked().map(blocksOf).map(l => l.reduce((t, b) => t + b.sets.filter(s => s.left !== undefined && s.left !== null).length, 0)).filter(Boolean);
  return n.length >= 3 && n.reduce((a, b) => a + b, 0) >= 20;
}
/** Reps to keep back: the goal's usual number, moved by how you train. Power stays well short of failure, and so do someone's first two sessions. */
function restFor(g, hi) {
  const goal = trainGoal(), big = isBig(g), usual = leftFor(goal, big, hi);
  if ((goal.fast && big) || newToLifting()) return usual;
  const m = effortModel()[big ? 'big' : 'small'];
  return Math.max(0, Math.min(ET.aim, usual + m.aim - m.start));
}
/** The smallest gap that turns up more than once between the weights used, or null. It takes three different weights, unless two are 2.5 apart. */
function gapIn(kgs) {
  const w = [...new Set(kgs.filter(k => k > 0).map(k => Math.round(k * 100) / 100))].sort((a, b) => a - b);
  // Two weights 2.5 apart already show half steps.
  if (w.length === 2 && Math.abs(w[1] - w[0] - 2.5) < 0.05) return 2.5;
  if (w.length < 3) return null;
  const gaps = w.slice(1).map((v, i) => Math.round((v - w[i]) * 100) / 100).filter(g => g >= 0.5).sort((a, b) => a - b);
  return gaps.find((g, i) => Math.abs(gaps[i + 1] - g) < 0.05) || null;
}
let gapMemo = {};
/** The gap this person's own working sets on it show. */
function ownGap(name) {
  const list = tracked();
  if (gapMemo.list !== list) gapMemo = {list, by: {}};
  if (!(name in gapMemo.by)) gapMemo.by[name] = gapIn(list.flatMap(w => flatSets(w).filter(s => s.ex === name && (s.type === 'normal' || s.type === 'failure')).map(s => s.kg)));
  return gapMemo.by[name];
}
/** The gap between weights, in kg. One you set or that was read off the machine stays. Otherwise your history can show a finer one than usual,
 *  never a coarser one, which would make for big jumps. With pounds showing, the usual gaps are those that exist in pounds. */
function stepOf(g) {
  if (g.stepSet || g.step !== usualStep(g.equip)) return g.step;
  const usual = settings.lb ? (g.equip === 'Machine' || g.equip === 'Cable' ? 10 : 5) / 2.20462 : g.step, seen = ownGap(g.name);
  return seen && seen < usual - 0.05 ? seen : usual;
}
/** The lightest the bar itself can be, in kg. */
const barOf = g => { const kg = lightest(g); return settings.lb && kg ? (kg === 20 ? 45 : 25) / 2.20462 : kg; };
/** A weight that reads cleanly in pounds, stored the way a typed one is, so the two compare as equal. */
const inUnit = kg => (settings.lb && kg ? Math.round(Math.round(kg * 2.20462 * 10) / 10 / 2.20462 * 1000) / 1000 : kg);
/** modelAdvice() with a ceiling: never far past what the model reckons you can do for those reps, whatever was typed last time. */
function advise(g, b, br, a) {
  let p = modelAdvice(g, b, br, a);
  if (!p) return null;
  const extra = extraOn(g, a.start), reps = Math.max(p.lo, Math.min(p.hi, p.reps)), est = loadFor(p.max + extra, reps + p.rest) - extra, step = stepOf(g);
  if (!p.fast && p.kg > 0 && p.kg > Math.max(est * 1.1, barOf(g) || step)) {
    let kg = Math.round(est / step) * step;
    if (kg > est * 1.1) kg -= step;
    kg = Math.max(barOf(g) || (g.kind === 'b' ? 0 : step), Math.round(kg * 100) / 100);
    // What you've just lifted today, and one step more if you had reps to spare, isn't far past what you can do.
    if (p.here && slip(b, p.was) === null) kg = Math.max(kg, Math.min(p.kg, p.was.kg + (spare(leftOf(p.was).rir, p.rest) ? step : 0)));
    if (kg !== p.kg) p = {...p, kg: g.kind === 'b' ? kg || null : kg, reps, same: !!p.was && p.was.kg === kg, low: Math.min(p.low ?? kg, kg), high: Math.min(p.high ?? kg, Math.max(kg, est * 1.1))};
  }
  if (!b.starter) p = nearRelative(g, p, br, a); // a first session stays light
  p = withinShown(g, b, p, extra);
  p = comeDown(g, b, p);
  p = goEasy(g, b, p);
  // The range is said in weights that exist, not to two decimals.
  const round = (v, keep) => (Number.isFinite(v) && Number.isFinite(p.kg) ? keep(toStep(Math.floor(v / step + 1e-6) * step), p.kg) : v);
  return {...p, kg: inUnit(p.kg), low: inUnit(round(p.low, Math.min)), high: inUnit(round(p.high, Math.max))};
}
/** Fewer than two sessions with sets behind them, imports included. */
const newToLifting = () => training.list.filter(w => hasSets(w) && !(active && w.id === active.id)).length < 2;
const OLDER = 50; // CHOICE: from this age the weight goes up one step a set at most
/** Someone new, or older, goes up gently however easy it felt: from 50 one step a set, and in the first two sessions about 20% or one step. */
function goEasy(g, b, p) {
  const older = (profile || {}).age >= OLDER, fresh = newToLifting(), here = b.sets.filter(s => s.done && (s.type === 'normal' || s.type === 'failure') && s.reps > 0 && s.kg > 0).pop();
  if (!(older || fresh) || !here || g.kind !== 'w' || p.fast || p.lighter) return p;
  const step = stepOf(g), one = toStep(here.kg + step), most = older ? one : Math.max(one, toStep(Math.floor(here.kg * 1.2 / step) * step)), easy = spare(saidLeft(here), p.rest);
  if (!(p.kg > most)) return easy ? {...p, gentle: true} : p;
  // The reps were worked out for the heavier weight, so with reps to spare they are worked out again for this one.
  const reps = easy ? Math.max(p.reps, Math.min(p.hi, Math.round(repsFor(liftOnce(here.kg, here.reps + saidLeft(here)), most) - p.rest))) : p.reps;
  return {...p, kg: most, reps, low: Math.min(p.low, most), high: most, same: false, gentle: true};
}
/** The last working set, today or last time, was missed (0 reps): ask for less weight, or fewer reps where there is none. */
function comeDown(g, b, p) {
  const work = s => s.type === 'normal' || s.type === 'failure', last = lastUsual(g.name), set = b.sets.filter(s => s.done && work(s)).pop() || (last && last.block.sets.filter(work).pop());
  if (!set || set.reps !== 0 || p.open) return p;
  if (g.kind === 'b' && !set.kg) return {...p, kg: null, reps: Math.max(1, p.reps - 2), missed: true};
  const step = stepOf(g), kg = Math.round(Math.max(g.kind === 'b' ? 0 : barOf(g) || step, Math.min(p.kg || set.kg, set.kg - step)) * 100) / 100;
  return {...p, kg: g.kind === 'b' ? kg || null : kg, reps: Math.max(p.lo, Math.min(p.hi, p.reps)), low: Math.min(p.low ?? kg, kg), high: set.kg, same: false, missed: true};
}
/** Once a set is logged today, never ask for more than the best of them showed. A set with no word on reps left is compared rep for rep;
 *  one you answered for (or gave RPE) counts those reps, against the usual reserve on the suggestion. Weight comes down first only if fewer reps in range won't do. */
function withinShown(g, b, p, extra) {
  const done = b.sets.filter(s => s.done && s.reps > 0 && (s.type === 'normal' || s.type === 'failure') && (s.kg || 0) + extra > 0);
  if (!done.length || p.fast) return p;
  const max = (kg, reps) => liftOnce(kg + extra, reps), said = s => (s.type === 'failure' ? 0 : leftOf(s).rir);
  const fits = (kg, reps) => done.some(s => { const left = said(s); return max(kg || 0, reps + (left === null ? 0 : p.rest)) <= max(s.kg || 0, s.reps + (left || 0)) * 1.0005; });
  // Reps to spare on the last set are the reason to go past it, so the model's own step up stands.
  if (spare(said(done[done.length - 1]), p.rest) || fits(p.kg, p.reps)) return p;
  const step = stepOf(g), floor = g.kind === 'b' ? 0 : barOf(g) || step, fewest = Math.min(p.lo, p.reps);
  let kg = p.kg || 0, reps = p.reps;
  for (;;) {
    while (reps > fewest && !fits(kg, reps)) reps--;
    if (fits(kg, reps) || kg <= floor) break;
    kg = Math.max(floor, Math.round((kg - step) * 100) / 100); reps = Math.min(p.reps, p.lo + 1);
  }
  while (reps > 1 && !fits(kg, reps)) reps--; // nothing lighter to go to
  return {...p, kg: g.kind === 'b' ? kg || null : kg, reps, same: !!p.was && p.was.kg === kg, low: Math.min(p.low ?? kg, kg), high: Math.min(p.high ?? kg, Math.max(kg, p.kg || 0))};
}
/** New to a free-weight lift, but well practised at a close one (same tool, main muscle and movement): the guess from muscles alone runs far too light,
 *  so start no lower than 85% of what the close one suggests. CHOICE: 85%, and three sessions to count as well known. */
function nearRelative(g, p, br, a) {
  if (p.before + p.done > 0 || p.fast || g.kind !== 'w' || !isFree(g) || !RATIO[g.type]) return p;
  const close = gear.list.filter(x => x.id !== g.id && RATIO[x.type] && x.equip === g.equip && x.kind === 'w' && mainOf(x) === mainOf(g) && movement(x.type) === movement(g.type) && exerciseHistory(tracked(), x.name).length >= 3);
  let best = null;
  for (const x of close) { const c = capacity(br.m, x.name, {t: a.start, day: dayOf(a.start), items: []}), max = c && Math.exp(c.y) * Math.min(1, RATIO[g.type] * sideShare(g) / (RATIO[x.type] * sideShare(x))) * 0.85; if (max && (!best || max > best.max)) best = {max, x}; }
  if (!best) return p;
  const step = stepOf(g), reps = Math.round((p.lo + p.hi) / 2), kg = Math.round(Math.floor(loadFor(best.max, reps + p.rest) / step) * step * 100) / 100;
  return kg > (p.kg || 0) ? {...p, kg, reps, low: Math.min(p.low ?? kg, kg), high: Math.max(p.high ?? kg, kg), relative: best.x.name} : p;
}
function modelAdvice(g, b, br, a) {
  const live = {t: a.start, day: dayOf(a.start), items: asItems(a.blocks.map(x => ({...x, sets: x.sets.filter(s => s.done)})), a.start)}, c = capacity(br.m, g.name, live);
  if (!c) return null;
  const step = stepOf(g), extra = extraOn(g, a.start), work = s => s.type === 'normal' || s.type === 'failure', here = b.sets.filter(s => s.done && work(s) && s.reps > 0).pop(), last = lastUsual(g.name), old = last && last.block.sets.filter(s => work(s) && s.reps > 0), was = here || (old && old[old.length - 1]), {lo, hi} = rangeFor(g.name, b), rest = restFor(g, hi);
  const out = {before: c.before, done: c.done, sd: c.sd, max: Math.exp(c.y) - extra, lo, hi, rest, fresh: maturity(g.name).fresh, was: was || null, here: !!here, least: rest === 0 ? Math.max(1, Math.round(lo * 0.75)) : lo};
  // To failure, a set you said nothing about was taken there if that's what was asked for, and the next one gets fewer reps.
  const lf = here ? saidLeft(here) ?? (rest === 0 && aimedFail(here) ? 0 : null) : null, worn = here && rest === 0 && lf !== null ? tired(here, lf, b.sets.filter(s => s.done && work(s) && s.reps > 0), b, old) : 0;
  // Power: a set share of your max, moved fast. The weight doesn't climb set by set.
  if (trainGoal().fast && isBig(g) && g.kind === 'w') { const top = out.max * Math.exp(c.before < 1 ? -0.8 * c.sd : 0), at = f => Math.max(barOf(g) || step, Math.round(top * f / step) * step); return {...out, kg: at(0.5), reps: Math.round((lo + hi) / 2), low: at(0.3), high: at(0.7), same: !!was && was.kg === at(0.5), fast: true}; }
  if (g.kind === 'b') {
    const added = (was && was.kg) || 0, r = Math.floor(repsAt(c, extra + added, rest));
    if (worn) return {...out, kg: added || null, reps: Math.max(1, Math.min(30, Math.round(here.reps + lf + worn))), same: true};
    return r > hi + 2 && added > 0 ? {...out, ...pickWeight(c, {lo, hi, step, was: added, extra, rest})} : {...out, kg: added || null, reps: Math.max(1, Math.min(30, c.before + c.done ? r : Math.floor(r * 0.7))), same: true};
  }
  let p = pickWeight(c, {lo, hi, step, was: was && was.kg > 0 ? was.kg : null, did: was && !here && leftOf(was).rir === null && a.start - last.w.start < 28 * 86400000 ? was.reps : null, rest}), min = barOf(g) || step;
  // A set at or next to failure inside your range is never a reason to add weight, whatever the average says. steady() sees to it when failure is the plan.
  if (rest > 0 && lf !== null && lf < 1 && here.reps <= hi && p.kg > here.kg) return {...out, kg: here.kg, reps: Math.max(1, Math.min(hi, here.reps)), low: p.low, high: p.high, same: true};
  const recent = !here && was && was.kg > 0 && a.start - last.w.start < 28 * 86400000;
  // The first set of the day goes by the same set last time. A first session on a routine's starter stays with the model.
  if (recent && !b.starter) p = again(p, old.filter(s => s.kg > 0), {lo, hi, rest, step});
  if (here && here.kg > 0) {
    // Set for set with last time: how many reps this one had over or under the one before it.
    const n = b.sets.filter(s => s.done && work(s) && s.reps > 0).length, was2 = old && old[n], before = old && old[n - 1], same = was2 && before && was2.kg === before.kg;
    p = steady(p, here, lf, {lo, hi, rest, step, least: out.least, drop: worn || (same ? Math.max(-1, Math.min(0, Math.round(shown(was2) - shown(before)))) : 0),
      match: same && was2.kg === here.kg ? Math.min(here.reps, was2.reps + here.reps - before.reps) : null,
      // Something new that turned out very easy is worth two steps, not one.
      leap: c.before < 1 && !b.starter,
      // While it's new, a set with reps to spare goes straight to where the model now puts you, not a step at a time.
      catchUp: out.fresh && !b.starter ? Math.floor((loadFor(Math.exp(c.y), (lo + hi) / 2 + rest) - extra) / step + 1e-6) * step : 0});
  }
  // A first session starts lighter than the model's own careful guess. The reps-left answer takes it from there.
  if (b.starter && !here && !last) { const kg = Math.max(min, Math.floor(p.kg * 0.7 / step) * step); p = {...p, kg, reps: Math.round((lo + hi) / 2), low: Math.min(p.low, kg)}; }
  return {...out, ...p, kg: Math.max(min, p.kg), low: Math.max(min, p.low), high: Math.max(min, p.high), ...(p.kg < min ? {reps: Math.max(1, Math.min(hi, Math.round(repsAt(c, min, rest))))} : {})};
}
/** Reps left as said for a set, where one taken to failure had none. Null if not said. */
const saidLeft = s => (s.type === 'failure' ? 0 : leftOf(s).rir);
/** Reps a set showed you could do: what you did, and what you said was left. */
const shown = s => s.reps + (saidLeft(s) || 0);
const toStep = v => Math.round(v * 100) / 100;
/** What to do first today, from the same exercise last time. The weight holds unless its reps would now leave the range,
 *  judged over all the sets at that weight, so one odd set doesn't move it. old = last time's working sets. */
function again(p, old, {lo, hi, rest, step}) {
  const used = kg => old.filter(s => s.kg === kg).length;
  let kg = old.reduce((m, s) => (m === null || used(s.kg) >= used(m) ? s.kg : m), null);
  if (kg === null) return p;
  if (rest === 0 && old[0].kg > kg) kg = old[0].kg; // to failure, later sets may have come down, and the first is the one to match
  const at = old.filter(s => s.kg === kg), can = s => (saidLeft(s) === null ? s.reps + (s.reps >= hi ? 1 : 0) : shown(s) - rest), all = at.map(can).sort((a, b) => a - b), mid = (all[Math.floor((all.length - 1) / 2)] + all[Math.floor(all.length / 2)]) / 2;
  // Far outside the range means the range has changed, which the model handles better than a step at a time.
  if (mid > hi + 3 || all[all.length - 1] < lo - 3) return p;
  const first = at[0], end = at[at.length - 1], left = saidLeft(first), up = mid > hi || (end.reps >= hi && saidLeft(end) >= rest + 1) || (rest === 0 && can(first) >= hi), down = all[all.length - 1] < lo - 0.5;
  const next = toStep(up ? kg + step : down ? Math.max(step, kg - step) : kg);
  // At the same weight: what you did then, plus any reps beyond the usual reserve, or one more if you didn't say.
  const reps = next === kg ? first.reps + (left === null ? 1 : Math.max(0, left - rest)) : repsFor(liftOnce(kg, shown(first)), next) - (left === null ? 0 : rest);
  return {...p, kg: next, reps: Math.max(lo, Math.min(hi, Math.round(reps))), low: Math.min(p.low, next), high: Math.max(p.high, next), same: next === kg, up: next > kg};
}
/** Reps to expect to lose on the next set after one taken this close to failure, as 0 or less. Your own drop, from today or last time, counts as much
 *  as the usual one for the rest you take. CHOICE: the usual one is about 26% after a minute, 18% after two and 15% after three.
 *  today and old = working sets with reps, in order. */
function tired(s, left, today, b, old = []) {
  const near = Math.max(0, 1 - left / 2), usual = s.reps * 0.26 / Math.sqrt(Math.max(30, restOf(b) || settings.rest || 120) / 60);
  if (!near) return 0;
  const pairs = l => (l || []).slice(1).map((x, i) => [l[i], x]).filter(([a, c]) => a.kg === c.kg && [a, c].every(y => (saidLeft(y) ?? (aimedFail(y) ? 0 : 9)) <= 1)).map(([a, c]) => Math.max(0, Math.min(0.4, 1 - shown(c) / shown(a))) * s.reps), mine = [...pairs(today), ...pairs(old)];
  return -near * (mine.length ? (usual + mine.reduce((t, v) => t + v, 0) / mine.length) / 2 : usual);
}
/** Reps for set n when the sets before it aren't done yet: at failure, each takes some off the next. */
function laterReps(b, n, a) {
  const work = s => s.type === 'normal' || s.type === 'failure', wait = b.sets.slice(0, n).filter(s => !s.done && work(s)).length;
  if (a.rest !== 0 || a.fast || a.lighter || a.open || !wait) return a.reps;
  const last = lastUsual(b.ex), old = last ? last.block.sets.filter(s => work(s) && s.reps > 0) : [];
  let reps = a.reps;
  for (let i = 0; i < wait; i++) reps += tired({reps}, 0, [], b, old);
  return Math.max(Math.min(a.reps, a.least), Math.round(reps));
}
/** Within a session your last set counts most. The weight only moves when its reps would leave the range, one step at a time, so it
 *  can't swing back and forth. lf = reps you said were left, or null. can = reps you could have done with the usual reserve kept back.
 *  drop = reps lost between these two sets last time, match = reps for this set going by last time (only used when lf is null). */
function steady(p, here, lf, {lo, hi, rest, step, drop = 0, match = null, leap = false, least = lo, catchUp = 0}) {
  const can = lf === null ? here.reps : here.reps + lf - rest, near = d => toStep(here.kg + d), within = r => Math.max(least, Math.min(hi, Math.round(r))), fail = rest === 0 && lf !== null;
  const easy = lf === null ? here.reps >= hi : can >= hi + 2 || (here.reps >= hi && spare(lf, rest)), heavy = fail ? can + drop < least - 0.5 : can < lo - 0.5;
  let kg = p.kg;
  if (kg > here.kg) kg = !easy ? here.kg : lf !== null && lf >= rest + 3 ? kg : Math.min(kg, near(step));
  else if (kg < here.kg) kg = !heavy ? here.kg : can >= lo - 2 ? Math.max(kg, near(-step)) : kg;
  if (fail && heavy) kg = Math.min(kg, near(-step)); // later sets may dip a little under the range before the weight comes down
  if (easy && kg <= here.kg && lf !== null && spare(lf, rest)) kg = near(step);
  if (leap && can >= hi && lf !== null && lf >= rest + 2) kg = Math.max(kg, near(2 * step));
  // CHOICE: at most 15% past what that set shows you'd do for the bottom of the range, as people often have more left than they say.
  if (catchUp > kg && lf !== null && lf >= rest + 1) kg = Math.max(kg, near(Math.floor((Math.min(catchUp, loadFor(liftOnce(here.kg, here.reps + lf), lo + rest) * 1.15) - here.kg) / step + 1e-6) * step));
  const reps = kg > here.kg ? (lf === null ? lo : within(repsFor(liftOnce(here.kg, here.reps + lf), kg) - rest + drop))
    : kg < here.kg ? (fail && kg > 0 ? within(repsFor(liftOnce(here.kg, here.reps + lf), kg) + drop) : Math.round((lo + hi) / 2)) : lf !== null ? within(can + drop) : match !== null ? within(match) : kg === p.kg ? p.reps : within(can);
  return {...p, kg, reps, low: Math.min(p.low, kg), high: Math.max(p.high, kg), same: kg === here.kg};
}
/** The weight you usually use, when a typed one is so far above what you can do that it's probably a slip. Null otherwise. */
function slip(b, s) {
  const g = gearOf(b.ex);
  if (!active || !(s.kg > 0) || s.sure || s.type === 'warmup' || !modelled(g) || g.kind !== 'w') return null;
  const past = exerciseHistory(tracked().filter(w => w.id !== active.editing), b.ex);
  if (past.length < 2) {
    // Too new to have a usual weight: only what's far past even the top of the model's guess. Saying how hard it was means you did lift it.
    if (s.done && saidLeft(s) !== null) return null;
    const c = capacity(brain().m, b.ex, {t: active.start, day: dayOf(active.start), items: []}), at = k => loadFor(Math.exp(c.y + k * c.sd), (s.reps || 8) + REST), step = stepOf(g);
    return c && s.kg > Math.max(at(0) * 2, at(2) * 1.25) ? toStep(Math.max(1, Math.round(at(0) / step)) * step) : null;
  }
  const middle = l => l.sort((x, y) => x - y)[Math.floor((l.length - 1) / 2)], usual = middle(past.slice(-3).map(x => middle(x.sets.filter(y => !y.warm).map(y => y.kg || 0))));
  if (!(usual > 0 && s.kg > usual * 1.5)) return null;
  const c = capacity(brain().m, b.ex, {t: active.start, day: dayOf(active.start), items: []});
  return c && s.kg > loadFor(Math.exp(c.y), (s.reps || 8) + REST) * 1.5 ? usual : null;
}
/** Reps to expect at a weight you chose yourself. While the machine is new and the weight is one the model thinks possible, you're taken to know best:
 *  it's a weight for your usual range. */
function repsWith(b, kg) {
  const a = adviceFor(b), g = gearOf(b.ex);
  if (!a || a.fast || !(kg > 0) || g.kind !== 'w') return null;
  const n = Math.max(1, Math.min(40, Math.round(repsFor(a.max, kg) - a.rest)));
  return a.fresh && !a.lighter && kg >= a.low && kg <= a.high ? Math.max(a.lo, Math.min(a.hi, n)) : n;
}
/** If you've picked a weight that doesn't fit the range, the reps it does fit. Null otherwise, and while the machine is new. */
function offRange(b) {
  const a = adviceFor(b);
  if (!a || a.fresh || a.fast || a.lighter || a.open) return null;
  const typed = b.sets.find(s => !s.done && s.type === 'normal' && s.kg > 0 && slip(b, s) === null), done = b.sets.filter(s => s.done && s.type === 'normal' && s.reps > 0 && ownChoice(s) && s.sug && s.sug.kg).pop(), n = typed ? repsWith(b, typed.kg) : done ? done.reps : null;
  return n !== null && a.before + a.done > 0 && (n < a.lo - 1 || n > a.hi + 2) ? n : null;
}
/** Plain reason for the suggestion. */
const adviceWhy = (b, a) => `${a.gentle && !b.sets.some((s, i) => asksLeft(b, i)) ? 'Easy is right for today. ' : ''}${whyNumbers(b, a)}`;
function whyNumbers(b, a) {
  const g = gearOf(b.ex), m = mainOf(g).toLowerCase(), known = brain().m.first.length > 0;
  if (a.lighter) return `This routine asks for a lighter one${b.load > 0 ? `, about ${Math.round(b.load * 100)}% of your usual` : ''}.`;
  if (a.missed) return 'The last set was missed, so come down a little.';
  if (a.open) return 'First time here, so there is no number yet. The next set builds on this one.';
  if (b.sets.some((s, i) => asksLeft(b, i))) return 'Answer below to fine-tune this.';
  if (settings.rpe && !a.before && b.sets.some(s => s.done && s.type === 'normal' && !s.rpe)) return 'Add your RPE to fine-tune this.';
  if (a.fast) return 'About half your max. Move it as fast as you can, and stop before you slow down.';
  const lf = a.here ? leftOf(a.was) : {rir: null}, had = lf.rir === null ? '' : a.was.rpe ? `RPE ${a.was.rpe}` : `${lf.rir}${lf.more ? ' or more' : ''} left`, aim = a.was && a.was.rpe ? `RPE ${10 - a.rest}` : `${a.rest} left`, goal = a.rest === 0 ? 'failure' : `about ${aim}`;
  if (had && g.kind === 'w') {
    if (a.kg > a.was.kg) return `${had} on that set, and the aim is ${goal}. ${a.gentle ? 'Up a little.' : 'Time to go up.'}`;
    if (a.kg < a.was.kg) return a.was.reps < a.lo ? `That set fell short of ${a.lo} reps, so come down a little.` : a.rest === 0 ? 'Reps fall quickly after a set to failure, so come down a little.' : lf.rir < a.rest ? `${had} on that set, harder than the ${aim} to aim for. Come down a little.` : 'That was well above what you usually manage. Come down a little.';
    return lf.rir > a.rest + 0.5 ? `${had}, so there's room.${a.gentle ? '' : ' Add reps before adding weight.'}` : lf.rir < a.rest - 0.5 ? `${had}, a bit harder than the ${aim} to aim for. Stay here.` : `${had}, right on target. ${a.rest === 0 && a.reps < a.was.reps ? 'Same weight, and expect fewer reps now.' : 'Stay here.'}`;
  }
  if (a.done) return a.before ? 'From your sets today.' : 'From the sets you just did.';
  if (!a.before && a.relative) return `First time here. Based on your ${a.relative.replace(/ \(.*\)$/, '').toLowerCase()}, starting on the light side.`;
  const both = !a.before && sideShare(g) < 1 && gear.list.find(x => x.id !== g.id && x.type && x.type === g.type && sideShare(x) === 1 && lastTime(tracked(), x.name));
  if (both) return `First time here. Based on your ${(g.type || '').replace(/ \(.*\)$/, '').toLowerCase()} with both ${oneLimb(g.name)}s, starting light.`;
  if (!a.before) return gear.list.some(x => x.id !== g.id && x.type && x.type === g.type && lastTime(tracked(), x.name)) ? `First time here. Based on your other ${(g.type || '').replace(/ \(.*\)$/, '').toLowerCase()}, starting light.` : known && brain().m.s.trained[GROUPS.indexOf(mainOf(g))] !== null ? `First time here. Based on how strong your ${m} ${/s$/.test(m) ? 'are' : 'is'} on other machines and weights, starting light.` : 'First time here, so this is a light guess. Your first three sets will set it.';
  const last = lastTime(tracked(), g.name), days = Math.round((active.start - last.w.start) / 86400000), mixed = last.block.sets.some(s => s.type === 'normal' && s.kg !== a.kg);
  // Say so when the target has moved to how you train, and why the weight went up after a set at failure.
  const usual = leftFor(trainGoal(), isBig(g), a.hi), learnt = a.rest === usual ? '' : a.rest === 0 ? ' You usually train to failure, so this aims there.' : ` You usually stop with about ${a.rest} left, so this does too.`;
  return (a.rest === 0 && a.up && days <= 28 ? 'You reached the top of your range last time, so go up.' : days > 28 ? `It's been ${Math.round(days / 7)} weeks, so this allows for some lost strength.` : a.same ? (mixed ? 'Same weight as your last sets last time.' : 'Same weight as last time.') : 'From your recent sessions.') + learnt;
}
/** Should the app ask how many more reps you had? Never if you track RPE, which says the same thing. Otherwise on every set while a machine is new or how hard you train is still being learned, then on the last set only. */
function asksLeft(b, si) {
  const g = gearOf(b.ex), s = b.sets[si];
  if (settings.rpe || s.rpe || settings.askLeft === false || !active || active.editing || !modelled(g) || !s.done || s.reps === 0 || s.left !== undefined || s.type === 'warmup' || s.type === 'drop' || s.type === 'failure') return false;
  const c = (brain().m.s.seen[b.ex] || 0), newest = b.sets.reduce((m, x, i) => (x.done && (m < 0 || x.done >= b.sets[m].done) ? i : m), -1);
  return newest === si && (c < 1 || si === b.sets.length - 1 || !effortKnown());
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

/* ---------- starting up ---------- */
/** Equipment added before a lift had its own shares gets them, unless you've changed its muscles. */
function newShares() {
  const had = {'Deadlift (Barbell)': [['Lower back'], ['Glutes', 'Hamstrings', 'Traps']], 'Squat (Barbell)': [['Quads'], ['Glutes', 'Lower back']], 'Overhead Press (Barbell)': [['Shoulders'], ['Triceps']],
    'Seated Overhead Press (Barbell)': [['Shoulders'], ['Triceps']], 'Bent Over Row (Barbell)': [['Upper back'], ['Lats', 'Biceps']], 'Hip Thrust (Barbell)': [['Glutes'], ['Hamstrings']], 'Hip Adduction (Machine)': [['Adductors'], []]};
  const flat = m => JSON.stringify(Object.entries(m).sort()), moved = [];
  const list = gear.list.map(g => {
    const lib = SHARES[g.type] && LIBRARY.find(e => e.name === g.type);
    if (!lib || flat(g.start) !== flat(startMap(...(had[g.type] || [[lib.muscle], lib.more])))) return g;
    moved.push(g.name); return {...g, start: {...SHARES[g.type]}};
  });
  if (!moved.length) return;
  saveLearned({...learned, shares: Object.fromEntries(Object.entries(learned.shares || {}).filter(([n]) => !moved.includes(n)))});
  saveGear({list}, true);
  relearn();
}
newShares();
