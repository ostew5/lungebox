'use strict';
/* Shows people what they're missing: one feature they haven't used yet, on one line of a page, at most once a day. No screens in here.
   Every line has to be true of the person reading it, with their own numbers. Nothing here pushes weight, body fat or eating less.
   To add a feature, add it to TIPS. Anything else that wants to suggest something unasked calls claimTip first, so there is only ever one a day. */
const TIP = {again: 14, most: 2, watch: 14, gap: 7, unseen: 2}; // days, except most: times a tip is shown before it's dropped

let tips = (t => ({since: isDay(t.since) ? t.since : '', day: isObj(t.day) && isDay(t.day.k) ? t.day : null, up: isObj(t.up) ? t.up : null, idle: storedNum(t.idle) || 0, on: isObj(t.on) ? t.on : {}, used: isObj(t.used) ? t.used : {}}))(readJson('tips', {}));
const saveTips = o => { tips = {...tips, ...o}; Native.write('tips', JSON.stringify(tips)); };
if (!tips.since) saveTips({since: today()});

/* ---------- what there is to go on ---------- */
const ownLifts = () => tracked().filter(hasSets);
const anySet = test => ownLifts().some(w => blocksOf(w).some(b => b.sets.some(s => test(s, b))));
const tipDays = (n = 45) => allDays().filter(k => k <= today()).slice(-n);
const readMeals = () => tipDays().reduce((n, k) => n + loadDay(k).meals.filter(m => (m.items || []).length).length, 0);
const tipCount = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;
/** Muscle groups with nothing in the last 7 days, not even as a helper. */
const missedMuscles = () => { const s = muscleSets(tracked(), Date.now() - 7 * 86400000, Date.now() + 1, findExercise); return GROUPS.filter(m => !s[m]); };
/** The heaviest barbell set of the last workout that had one. */
const lastBar = () => { for (const w of [...ownLifts()].reverse()) { const kg = Math.max(0, ...flatSets(w).filter(s => !s.warm && findExercise(s.ex).equip === 'Barbell').map(s => s.kg || 0)); if (kg) return kg; } return 0; };
/** Something done one side at a time that was last logged as one entry for both. */
const oneEntry = () => { const w = [...ownLifts()].reverse().find(x => blocksOf(x).some(b => b.side && !b.split && !b.sets.some(s => s.l))); return w && blocksOf(w).find(b => b.side && !b.split && !b.sets.some(s => s.l)).ex; };
const onlyHere = () => (Native.web ? 'in this browser' : 'on this phone');

/* ---------- the features, most useful first, with the pages taking turns ----------
   used: have they used it, from what's saved. ready: can they, and is it any use to them yet. say: [what they're missing, what a tap does].
   watch: names of screens that leave no trace when used. They're noted from now on (noteUse), and someone who had the app before that isn't told
   about them until it has watched for two weeks, as they may well know them already. fresh: it arrived with or after the tips, so there was no before.
   open: [screen, what it needs], or [name] of something in TIP_ACTS (ui-home.js). */
const TIPS = [
  {id: 'routine', page: 'train', used: () => routines.list.length > 0, ready: () => toRepeat(training.list).length > 0, say: () => { const r = toRepeat(training.list)[0]; return [`You've done ${r.name} ${r.times} times without a routine`, 'Save it once and start it in one tap']; }, open: () => ['tip', {id: 'routine'}]},
  {id: 'report', page: 'train', watch: ['report'], fresh: true, ready: () => ownLifts().length >= 3, say: () => { const n = reportState().next, left = n && n.need - n.have; return !n ? ['Your training has a verdict you haven\'t read', 'See where you push and where you coast'] : [n.q, n.unit === 'sets' ? `It needs effort logged on ${tipCount(left, 'more set')}` : `${n.have} of ${n.need} weeks of effort logged so far`]; }, open: () => ['report', {}]},
  {id: 'ideas', page: 'eat', used: () => !!plan, ready: () => aiReady() && readMeals() >= 5, say: () => ["Your fridge hasn't been asked for a meal yet", 'Photograph it for ideas that fit your day'], open: () => ['ask']},
  {id: 'muscles', page: 'train', watch: ['muscles'], ready: () => { const n = missedMuscles().length; return ownLifts().length >= 3 && n > 0 && n < GROUPS.length; }, say: () => { const n = missedMuscles().length; return [`${tipCount(n, 'muscle group')} got nothing in the last 7 days`, 'See which on the body map']; }, open: () => ['muscles', {}]},
  {id: 'stages', page: 'train', used: () => settings.sleepMic || Object.values(sleepLog.nights).some(n => n.sound), ready: () => canRecord() && ownLifts().length >= 2, say: () => { const n = Object.keys(sleepLog.nights).length; return [n ? `${tipCount(n, 'night')} logged, none with sleep stages` : `${tipCount(ownLifts().length, 'workout')} logged, and no sleep to go with them`, 'Your phone can estimate deep and REM sleep']; }, open: () => ['sleeprec', {}]},
  {id: 'rpe', page: 'train', used: () => settings.rpe || settings.rpeSaid, ready: () => typeof readyForRpe === 'function' && readyForRpe(), say: () => ["You know your reps left. RPE is finer", 'It counts in half steps. Tap to turn it on'], open: () => ['rpe']},
  {id: 'ranks', page: 'train', watch: ['ranks'], fresh: true, ready: () => ownLifts().length >= 3 && Object.keys(ranksNow().saved).length >= 3, say: () => { const r = ranksNow().saved, l = GROUPS.filter(m => r[m]).sort((a, b) => r[b].p - r[a].p); return [`${tipCount(l.length, 'muscle group')} ranked, and you haven't looked yet`, `${l[0]} is at ${rankName(r[l[0]].p)}. See the rest`]; }, open: () => ['muscles', {view: 'rank'}]},
  {id: 'cheat', page: 'eat', used: () => cheatDays().length > 0, watch: ['cheat'], fresh: true, ready: () => settings.weight && Object.keys(weights()).length >= 4 && tipDays(14).filter(k => isLogged(loadDay(k))).length >= 7 && !lowFuel(), say: () => { const n = tipDays(14).filter(k => isLogged(loadDay(k))).length; return [`${n} of your last 14 days logged, and no cheat day`, 'Mark one and Lungebox works out what it did']; }, open: () => ['cheat', {}]},
  {id: 'prs', page: 'train', watch: ['past'], fresh: true, ready: () => ownLifts().length >= 5 && prs().best.length >= 3, say: () => { const n = Object.values(prs().made).filter(l => l.length).length; return [n ? `${tipCount(n, 'workout')} with a PR in ${n === 1 ? 'it' : 'them'}. Remember which?` : `${tipCount(prs().best.length, 'exercise')} with a best set to beat`, 'See each PR and when you set it']; }, open: () => ['past', {view: 'prs'}]},
  {id: 'mealreview', page: 'eat', used: () => tipDays().some(k => loadDay(k).review), ready: () => aiReady() && readMeals() >= 6 && loadDay(today()).meals.filter(m => m.items).length >= 2, say: () => [`${tipCount(readMeals(), 'meal')} logged lately, none of those days reviewed`, 'See what today did well and what it lacks'], open: () => ['review']},
  {id: 'workreview', page: 'train', used: () => training.list.some(w => w.review), ready: () => aiReady() && ownLifts().some(w => w.from === 'forkcast'), say: () => [`${tipCount(ownLifts().length, 'workout')} in, and none reviewed yet`, 'Ask how your last one went'], open: () => ['workout', {id: ownLifts().filter(w => w.from === 'forkcast').pop().id}]},
  {id: 'week', page: 'eat', watch: ['week'], ready: () => settings.carry && !!settings.goals.energy_kcal && tipDays(14).filter(k => k < today() && looksWhole(loadDay(k))).length >= 4, say: () => ["One big day doesn't undo your week", 'See how Lungebox evens it out'], open: () => ['week', {}]},
  {id: 'askdata', page: 'train', watch: ['ask'], ready: () => aiReady() && ownLifts().length >= 5, say: () => [`${tipCount(ownLifts().length, 'workout')} here can answer your questions`, 'Ask which lift has stalled, or anything else'], open: () => ['ask', {}]},
  {id: 'import', page: 'train', used: () => training.list.some(w => w.from !== 'forkcast' && w.from !== 'phone'), ready: () => ownLifts().length > 0 && ownLifts().length < 10, say: () => [`Your suggestions rest on only ${tipCount(ownLifts().length, 'workout')}`, 'Used another app before? Bring that history in'], open: () => ['import', {}]},
  {id: 'diet', page: 'eat', used: () => (settings.diet || []).length > 0 || !!settings.avoid, ready: () => aiReady() && !!plan, say: () => ["Meal ideas don't know what you don't eat", 'Set halal, vegetarian, no dairy and more'], open: () => ['setgroup', {id: 'food'}]},
  {id: 'traingoal', page: 'train', used: () => !!settings.trainGoal, ready: () => ownLifts().length >= 4, say: () => [`Your rep ranges follow a guess: ${trainGoal().name.toLowerCase()}`, 'Pick your own training goal'], open: () => ['traingoal', {}]},
  {id: 'plates', page: 'train', watch: ['plates'], ready: () => lastBar() > 40, say: () => [`Which plates make ${kgText(lastBar())}?`, 'The plate calculator works it out'], open: () => ['plates', {kg: lastBar()}]},
  {id: 'plan', page: 'train', watch: ['coach'], ready: () => aiReady() && !routines.list.length && ownLifts().length >= 2 && gear.list.length >= 5, say: () => [`${tipCount(gear.list.length, 'exercise')} saved, and no plan using them`, 'Have one written for your goal and days'], open: () => ['coach', {}]},
  {id: 'creatine', page: 'eat', used: () => settings.creatine > 0 || !!settings.creatineChosen, ready: () => readMeals() >= 10, say: () => ['Take creatine? None of it is counted here', 'Turn on a daily tick in food settings'], open: () => ['setgroup', {id: 'food'}]},
  {id: 'super', page: 'train', used: () => ownLifts().some(w => blocksOf(w).some(b => b.ss)), ready: () => ownLifts().length >= 6, say: () => [`${tipCount(ownLifts().length, 'workout')} and not one superset`, 'Pair two exercises and rest less often'], open: () => ['tip', {id: 'super'}]},
  {id: 'widgets', page: 'train', watch: ['widget'], ready: () => !!EXTRA.widgets && EXTRA.widgets.canAdd() && ownLifts().length >= 3, say: () => ['Your next set could be on your home screen', 'Add a widget for workouts, food or mornings'], open: () => ['setgroup', {id: 'units'}]},
  {id: 'gyms', page: 'train', used: () => gear.gyms.length > 0, ready: () => gear.list.length >= 5 && ownLifts().length >= 5, say: () => ["Lungebox doesn't know which gym you're at", 'Name yours, as the same machine can differ'], open: () => ['gyms', {}]},
  {id: 'foodlist', page: 'eat', watch: ['find'], ready: () => aiReady() && readMeals() >= 8, say: () => ["Simple foods don't need a photo", 'Pick them from the food list instead'], open: () => ['find', {photos: []}]},
  {id: 'sides', page: 'train', used: () => anySet(s => !!s.l), ready: () => !!oneEntry(), say: () => ['Is one side of you weaker? You can\'t tell yet', `${oneEntry()} is logged as one for both`], open: () => ['tip', {id: 'sides'}]},
  {id: 'drops', page: 'train', used: () => anySet(s => s.type === 'drop' || s.type === 'failure'), ready: () => ownLifts().length >= 8, say: () => [`${tipCount(ownLifts().reduce((n, w) => n + blocksOf(w).reduce((m, b) => m + working(b.sets), 0), 0), 'set')} logged, none marked as a drop set`, 'Mark drop sets and sets to failure'], open: () => ['tip', {id: 'drops'}]},
  {id: 'machine', page: 'train', used: () => gear.list.some(g => g.photo || g.brand) || gear.pending.length > 0, ready: () => aiReady() && gear.list.length >= 4 && gear.list.some(g => g.equip === 'Machine' || g.equip === 'Cable'), say: () => ['None of your machines has its make and model', 'Photograph the sticker on one to add it'], open: () => ['machine']},
  {id: 'watch', page: 'train', used: () => !!EXTRA.health && EXTRA.health.status() === 'on', ready: () => canUseWatch() && ownLifts().length >= 3, say: () => ["Wear a watch? None of its workouts are here", `Connect ${EXTRA.health.name()} to bring them in`], open: () => ['health']},
  {id: 'sport', page: 'train', used: () => training.list.some(w => w.sport), ready: () => ownLifts().length >= 5, say: () => ['Played any sport? None is counted yet', settings.fuel ? 'Log it, and food goals can allow for it' : 'Log a match, run or class'], open: () => ['sport', {}]},
  {id: 'next', page: 'train', watch: ['next'], ready: () => ownLifts().length >= 6 && gear.list.length >= 5, say: () => ['Bench taken? You don\'t have to guess', 'See how to have your next exercise picked'], open: () => ['tip', {id: 'next'}]},
  {id: 'aiadd', page: 'train', watch: ['aiadd'], fresh: true, ready: () => aiReady() && ownLifts().length >= 4 && gear.list.length >= 4, say: () => ['Time for one more exercise, but not sure which?', 'See how AI can add one that fits'], open: () => ['tip', {id: 'aiadd'}]},
  {id: 'looks', page: 'train', used: () => settings.look !== 'classic', watch: ['looks'], ready: () => ownLifts().length >= 4, say: () => ["You've only seen your body in one style", 'Try heat camera, hologram, lava and more'], open: () => ['looks', {}]},
  {id: 'icon', page: 'train', used: () => !!settings.icon, watch: ['icon'], ready: () => !!EXTRA.icon && (settings.look !== 'classic' || plateRank() !== null), say: () => ["Your app icon doesn't know it's yours yet", plateRank() === null ? 'Give it your look' : 'Give it your look, and plates for your rank'], open: () => ['icon', {}]},
  {id: 'backup', page: 'train', watch: ['backup'], ready: () => ownLifts().length >= 10, say: () => [`${tipCount(ownLifts().length, 'workout')} live ${onlyHere()}, with no recent backup`, "Make one, so losing it doesn't lose them"], open: () => ['setgroup', {id: 'data'}]},
  {id: 'excel', page: 'train', watch: ['export', 'excel'], ready: () => ownLifts().length >= 15, say: () => ['Every set you\'ve done fits in one spreadsheet', 'Export it to Excel, ready for any AI'], open: () => ['setgroup', {id: 'data'}]},
];
/** The ones about something inside a workout say how to get there: a workout is no place to learn it. */
const TIP_HOW = {
  super: ['Supersets', "In a workout, tap the three dots beside an exercise, then Superset with the next exercise. Lungebox takes you from one to the other, and the rest timer starts after both."],
  drops: ['Drop sets and failure', "In a workout, tap a set's number to say what kind it was. A drop set comes straight after the last one with less weight. A set to failure tells Lungebox you had nothing left, which sharpens its suggestions."],
  sides: ['Left and right', 'On an exercise you do one side at a time, tap L/R above the ticks. Each side gets its own weight and reps, and Lungebox tells you when one is behind.'],
  aiadd: ['Have AI add an exercise', "In a workout, tap AI between any two exercises still to come. It picks one that fits there, and you can ask for something else."],
  next: ['What to do next', 'In a workout, tap the three dots at the top, then What should I do next?'],
};

/* ---------- which one, and when ---------- */
const tipById = id => TIPS.find(t => t.id === id);
const tipUsed = t => !!((t.used && t.used()) || (t.watch || []).some(x => tips.used[x]));
/** Something was logged here before tips were. */
const hadBefore = () => (allDays()[0] || '9') < tips.since || training.list.some(w => w.from !== 'phone' && dayKey(new Date(w.start)) < tips.since);
const tipOpen = t => { const o = tips.on[t.id] || {}; return !o.off && (o.n || 0) < TIP.most && (!o.last || today() >= shift(o.last, TIP.again)) && !(t.watch && !t.fresh && hadBefore() && today() < shift(tips.since, TIP.watch)) && !tipUsed(t); };
/** How many in a row were left alone. Each one makes the next wait a day longer, up to a week. */
const leftAlone = () => { const d = tips.day, t = d && tipById(d.id); return !d || d.did || (t && tipUsed(t)) ? 0 : tips.idle + 1; };
/** A new one can come: not on someone's first day, and not in a workout or overnight. */
const tipDue = () => settings.tips !== false && !active && !(canRecord() && recorderState().running) && (hadBefore() || today() > tips.since) && (!tips.day || today() >= shift(tips.day.k, Math.max(1, Math.min(TIP.gap, leftAlone()))));
let tipMemo = {on: []};
/** Today's tip as {id, page, say, open}, or null. It stays for the day it was first seen, until it's tapped, closed or done. */
function todayTip() {
  const on = [today(), Math.floor(Date.now() / 60000), tips, training, routines, gear, settings, plan, sleepLog, active];
  if (on.every((x, i) => x === tipMemo.on[i])) return tipMemo.out;
  const seen = tips.day && tips.day.k === today(), mine = seen && tipById(tips.day.id);
  const t = seen ? (mine && !tips.day.did && !tips.day.shut && settings.tips !== false && !active && !tipUsed(mine) && mine.ready() ? mine : null) : tipDue() ? TIPS.find(x => tipOpen(x) && x.ready()) : null;
  // One for a page that's never opened moves to Train, where the app opens.
  const out = t ? {id: t.id, page: tips.up && tips.up.id === t.id && today() >= shift(tips.up.k, TIP.unseen) ? 'train' : t.page, say: t.say(), open: t.open()} : null;
  tipMemo = {on, out};
  return out;
}
/** It's next, though perhaps on a page that isn't open. */
const tipWaits = id => { if (!tips.up || tips.up.id !== id) saveTips({up: {id, k: today()}}); };
/** It was on the screen, so today's turn is taken. */
function tipSeen(id) {
  if (tips.day && tips.day.k === today()) return;
  const o = tips.on[id] || {};
  saveTips({idle: leftAlone(), day: {k: today(), id}, on: {...tips.on, [id]: {...o, n: (o.n || 0) + 1, last: today()}}});
}
/** Tapped or closed. Either way it isn't shown again, but only a tap says more are welcome. */
const tipDone = (id, tapped) => saveTips({on: {...tips.on, [id]: {...tips.on[id], off: 1}}, ...(tips.day && tips.day.id === id ? {day: {...tips.day, [tapped ? 'did' : 'shut']: 1}} : {})});
/** For a suggestion made somewhere else, such as after a workout: true if today's turn is free, which takes it. */
function claimTip(id) { const t = tipById(id); if (!tipDue() || (tips.day && tips.day.k === today()) || (t ? !tipOpen(t) : (tips.on[id] || {}).off)) return false; tipSeen(id); return true; }
const WATCHED = new Set(TIPS.flatMap(t => t.watch || []));
/** A screen that leaves no other trace was opened. */
const noteUse = name => { if (WATCHED.has(name) && !tips.used[name]) saveTips({used: {...tips.used, [name]: 1}}); };
