'use strict';
/* The app's memory and jobs: saved days, settings, reading meals, ideas. Same on every platform.
   No screens in here. Platform work goes through `Native` (see connector.js), and the screens listen through `redraw`, `showPlan` and `showWorkout`. */

/* ---------- storage: one JSON file per day, plus settings ---------- */
const DEFAULTS = {goals: {}, start: '07:00', end: '21:00', kj: false, clock: '', search: true, model: MODELS[0].id, endpoint: 'anthropic', endpoints: {}, rapid: null, review: null, notice: 0, avatar: '', look: 'classic', icon: '', creatine: 0, avoid: '', diet: [], weight: true, aim: 'gain', goalSince: '', goalLog: [],
  rpe: false, rpeSaid: false, setupDone: false, aiCardOff: false, edits: {}, askLeft: true, locate: false, lb: false, rest: 120, autoRest: true, nudge: true, nudgeMins: 3, glow: true, carry: true, fuel: true, tips: true, cycle: false, sleepFrom: '', sleepStep: '', sleepSince: '', sleepCardOff: false, sleepMic: false, recRead: 0, recRule: 0, freeAsked: false, alarmMode: 'easy', alarmAt: '06:30', alarmWindow: 30, alarmSnooze: 9, alarmQuiet: true, alarmVibrate: true};
const readJson = (n, d) => { try { return JSON.parse(Native.read(n)) || d; } catch (e) { return d; } };
let settings = {...DEFAULTS, ...readJson('settings', {})}; // clock: '12', '24', or '' to follow the phone
/** Goals that are real numbers above 0. */
const tidyGoals = g => Object.fromEntries(Object.entries(isObj(g) ? g : {}).filter(([, v]) => storedNum(v) > 0));
settings.goals = tidyGoals(settings.goals);
const pad = n => String(n).padStart(2, '0');
const dayKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const keyDate = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
const shift = (k, n) => { const d = keyDate(k); d.setDate(d.getDate() + n); return dayKey(d); };
const today = () => dayKey(new Date());
/** The name of any file saved from the app, such as "Lungebox backup 2027-01-01.zip". */
const fileName = (what, type, day = today()) => `Lungebox ${what} ${day}.${type}`;
const cache = {};
const loadDay = k => cache[k] || (cache[k] = tidyDay(k, readJson(k, {date: k, meals: []})));
/** A day made safe to read: only meals and foods, and every number a real one from 0 up. */
function tidyDay(k, d) {
  if (!isObj(d)) return {date: k, meals: []};
  d.meals = (Array.isArray(d.meals) ? d.meals : []).filter(isObj);
  if (d.cheat !== true) delete d.cheat;
  if ('creatine' in d && storedNum(d.creatine) === null) delete d.creatine;
  for (const m of d.meals) {
    if (typeof m.time !== 'string' || !/^\d\d?:\d\d/.test(m.time)) m.time = '12:00';
    if (!Array.isArray(m.photos)) m.photos = [];
    if ('creatine_g' in m && storedNum(m.creatine_g) === null) delete m.creatine_g;
    for (const x of ['name', 'note', 'description']) if (x in m && typeof m[x] !== 'string') m[x] = '';
    if (!m.items) continue;
    m.items = (Array.isArray(m.items) ? m.items : []).filter(isObj);
    for (const i of m.items) {
      if (storedNum(i.quantity) === null) i.quantity = 0;
      i.name = named(i.name) || 'Food';
      for (const x of ['basis', 'source', 'source_detail', 'confidence']) if (x in i && typeof i[x] !== 'string') i[x] = '';
      i.per_basis = Object.fromEntries(Object.entries(isObj(i.per_basis) ? i.per_basis : {}).map(([n, v]) => [n, storedNum(v)]));
    }
  }
  return d;
}
const isDay = k => typeof k === 'string' && /^\d{4}-\d\d-\d\d$/.test(k);
const allDays = () => JSON.parse(Native.list()).filter(isDay).sort();
/** Photos with the meal shot first. Entries from version 1 have no cover, so they use their first photo. */
const shots = m => { const c = m.photos.includes(m.cover) ? m.cover : m.photos[0]; return m.photos.length ? [c, ...m.photos.filter(p => p !== c)] : []; };
const hhmm = d => `${pad(d.getHours())}:${pad(d.getMinutes())}`;
/** Saved and sent to the AI as 18:05. Shown the way the phone writes times, unless they've picked one in Settings. */
let phone24 = false, toldClock = null;
function readClock() {
  phone24 = EXTRA.clock ? EXTRA.clock.is24() : new Intl.DateTimeFormat(undefined, {hour: 'numeric'}).resolvedOptions().hour12 === false;
  if (EXTRA.clock && toldClock !== settings.clock) EXTRA.clock.set(toldClock = settings.clock);
}
readClock();
const is24 = () => settings.clock === '24' || (settings.clock !== '12' && phone24);
const clock = (t, h24 = is24()) => { const [h, m] = t.split(':').map(Number); return h24 ? `${pad(h)}:${pad(m)}` : `${h % 12 || 12}:${pad(m)} ${h < 12 ? 'am' : 'pm'}`; };
/** A whole hour in a sentence: "6 pm" or "18:00". */
const clockHour = h => (is24() ? `${pad(h)}:00` : `${h % 12 || 12} ${h < 12 ? 'am' : 'pm'}`);
/** For the AI, which is given 24-hour times and would repeat them. */
const clockAsk = () => `If you mention a time of day, write it like ${clock('18:05')}`;
/** A typed time as 18:05, or '' if it isn't one. Without am or pm, a 12-hour one stays in the half of the day it was in. */
function typedTime(text, was = '') {
  const m = /^\s*(\d{1,2})(?:\s*[:.h]?\s*(\d\d))?\s*(?:([ap])\.?\s*(?:m\.?)?)?\s*$/i.exec(text);
  if (!m) return '';
  let h = +m[1]; const mi = +(m[2] || 0), half = m[3] ? m[3].toLowerCase() : '';
  if (h > 23 || mi > 59 || (half && (h < 1 || h > 12))) return '';
  if (half) h = h % 12 + (half === 'p' ? 12 : 0); else if (!is24() && h >= 1 && h <= 12 && m[1][0] !== '0' && was) h = h % 12 + (+was.slice(0, 2) >= 12 ? 12 : 0);
  return `${pad(h)}:${pad(mi)}`;
}
const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);

/* Everything you change is marked with when, so that bringing a file in from another copy of the app can keep the newer version.
   Things only added have no mark, and nor does what was changed before 2.30. What the app works out by itself isn't marked. */
const inOrder = x => (Array.isArray(x) ? x.map(inOrder) : isObj(x) ? Object.fromEntries(Object.keys(x).sort().filter(k => x[k] !== undefined).map(k => [k, inOrder(x[k])])) : x);
const sameEntry = (a, b) => a === b || JSON.stringify(inOrder({...a, edited: 0})) === JSON.stringify(inOrder({...b, edited: 0}));
/** One entry about to replace another. One that comes with a mark of its own keeps it. */
const marked = (was, now) => (!was || was === now || (now.edited && now.edited !== was.edited) ? now : sameEntry(was, now) ? (was.edited && !now.edited ? {...now, edited: was.edited} : now) : {...now, edited: Date.now()});
const markAll = (was, now) => { const old = new Map(was.map(x => [x.id, x])); return now.map(x => marked(old.get(x.id), x)); };

let redraw = () => {}, showPlan = () => {}, showWorkout = () => {}, showFind = () => {}, showWaiting = () => {}, added = () => {};
/** Creatine used to be on for everyone. Now it's off until turned on, and stays on where any has been logged. */
function creatineDefault() {
  if (settings.creatineChosen) return;
  const was = readJson('settings', {}).creatine, used = allDays().some(k => creatineOf(loadDay(k)) > 0);
  settings.creatine = used ? was ?? 5 : was && was !== 5 ? was : 0;
}
creatineDefault();
/** Goals are kept with the date they changed, so past days can be judged against the goals of the time. */
const saveSettings = p => {
  if (p.goals) p = {...p, goalLog: [...((settings.goalLog || []).length || !Object.values(settings.goals).some(Boolean) || !allDays().length || allDays()[0] >= today() ? settings.goalLog || [] : [{date: allDays()[0], goals: settings.goals}]).filter(x => x.date !== today()), {date: today(), goals: p.goals}]};
  if ((p.goals || 'carry' in p || 'fuel' in p) && Object.values(settings.goals).some(Boolean)) keepShownGoals();
  const now = Date.now(), changed = Object.keys(p).filter(k => k !== 'edits' && JSON.stringify(p[k]) !== JSON.stringify(settings[k]));
  settings = {...settings, ...p, edits: {...settings.edits, ...Object.fromEntries(changed.map(k => [k, now])), ...p.edits}}; Native.write('settings', JSON.stringify(settings)); redraw(); };
/** Before the goals change, past days keep the ones they were shown with. */
function keepShownGoals() {
  for (const k of allDays().filter(k => k < today())) {
    const d = loadDay(k);
    if (!d.shown) { d.shown = shownGoals(k); Native.write(k, JSON.stringify(d, null, 1)); }
  }
}
/** asIs: what it changes isn't marked, for entries that come from a file. */
function editDay(k, fn, asIs) {
  const day = loadDay(k), was = asIs ? null : new Map(day.meals.map(m => [m.id, JSON.stringify(m)])), creatine = day.creatine, cheat = day.cheat;
  fn(day);
  if (!asIs) {
    for (const m of day.meals) if (was.has(m.id) && was.get(m.id) !== JSON.stringify(m)) m.edited = Date.now();
    if (day.creatine !== creatine) day.creatineEdited = Date.now();
    if (day.cheat !== cheat) day.cheatEdited = Date.now();
  }
  day.meals.sort((a, b) => a.time.localeCompare(b.time));
  day.totals = {...dayTotals(day), creatine_g: creatineOf(day)};
  Native.write(k, JSON.stringify(day, null, 1));
  redraw();
}
const editMeal = (k, id, fn) => editDay(k, d => { const m = d.meals.find(m => m.id === id); if (m) fn(m, d); });

/* ---------- cheat days ---------- */
/** On a cheat day nothing needs logging and what was eaten counts as unknown. What it did is worked out from the weigh-ins after it (weight.js).
 *  Anything already logged stays on the day, so taking the mark off brings it all back. */
const isCheat = k => loadDay(k).cheat === true;
const setCheat = (k, on) => editDay(k, d => { if (on) d.cheat = true; else delete d.cheat; });
const cheatDays = () => allDays().filter(k => k <= today() && isCheat(k));
let cheatMemo = {key: ''};
/** What each cheat day of the last half year did. See cheatEffects. */
function cheatFacts() {
  const from = shift(today(), -182), list = cheatDays().filter(k => k >= from);
  if (!list.length) return {days: [], usual: null};
  const kg = weights(), eaten = Object.fromEntries(allDays().filter(k => k >= shift(list[0], -CHEAT.before) && k < today()).map(k => [k, loadDay(k)]).filter(([k, d]) => fullDay(d, goalsOn(k).energy_kcal)).map(([k, d]) => [k, Math.round(dayTotals(d).energy_kcal)]));
  const key = JSON.stringify([list, kg, eaten]);
  if (key !== cheatMemo.key) cheatMemo = {key, facts: cheatEffects(kg, list, eaten)};
  return cheatMemo.facts;
}
/** Weigh-ins for a trend: exact ones, without the water a cheat day leaves for a few days. */
const steadyWeights = kept => withoutCheats(weights(), cheatFacts().days, kept);
/** The likely range of extra kcal, 4 times in 5, to the nearest 100. Never under nothing. */
function cheatRange(e) {
  const r = v => Math.round(v / 100) * 100, lo = Math.max(0, r(e.kcal - 1.28 * e.sd));
  return {lo, hi: Math.max(lo + 100, r(e.kcal + 1.28 * e.sd)), mid: Math.max(lo, r(e.kcal))};
}

/* ---------- talking to Claude through the native side ---------- */
const waiting = {}, running = new Set();
window.onApi = (id, status, body) => { const w = waiting[id]; delete waiting[id]; if (w) w({status, body}); };
const call = req => new Promise(ok => { const id = uid(); waiting[id] = ok; Native.api(id, JSON.stringify(req)); });
/** A service, with its address and format. */
const endpointOf = id => { const mine = (settings.endpoints || {})[id] || {}, type = mine.type || id; return {...PROVIDERS[type], ...mine, id, type}; };
/* Two models, each from any service. A pick is {id: the service, model, name, blind: true if it can't see photos}.
   rapid reads photos and does the small jobs. review does day and workout reviews, plans and questions. */
function savedPick(kind) {
  if (settings[kind]) return settings[kind].same ? savedPick('rapid') : settings[kind];
  const id = settings.endpoint, old = (settings.endpoints || {})[id] || {}, main = old.model || (id === 'anthropic' ? settings.model : ''); // how it was saved up to 2.9, with both from one service
  return {id, model: (kind === 'review' && old.smart) || main};
}
const connected = id => { const e = endpointOf(id); return !!e.url && (!!e.keyless || Native.hasKey(id)); };
const works = p => !!p.model && connected(p.id);
const rapid = () => { const a = savedPick('rapid'), b = savedPick('review'); return !works(a) && works(b) && !b.blind ? b : a; };
const review1 = () => { const b = savedPick('review'); return works(b) ? b : rapid(); };
const aiReady = () => works(rapid());
const samePick = (a, b) => a.id === b.id && a.model === b.model;
const modelName = id => ((MODELS.find(m => m.id === id) || {}).name) || (id || '').replace(/^.*\//, '');
const pickName = p => p.name || modelName(p.model);
/** Something to try after the model that read this, or null. service is missing on entries from before 2.10. */
function stronger({model, service}, photos = false) {
  const b = review1(), same = b.model === model && (!service || service === b.id), i = MODELS.findIndex(m => m.id === model);
  if (!same && works(b) && !(photos && b.blind)) return b;
  return (service || 'anthropic') === 'anthropic' && i >= 0 && MODELS[i + 1] && connected('anthropic') ? {id: 'anthropic', model: MODELS[i + 1].id} : null;
}
const sendTo = p => async body => { const e = endpointOf(p.id); if (!p.model || !e.url) return {status: 0, body: 'nomodel', name: e.name}; return {...(await askEndpoint(e, body, call)), name: e.name}; };
/** The first pick also pins the other model, so it doesn't move by itself. */
const setPick = (kind, p) => { const a = savedPick('rapid'), b = savedPick('review'); saveSettings({rapid: a, review: samePick(a, b) ? {same: true} : b, [kind]: p}); };
const saveEndpoint = (id, o) => saveSettings({endpoints: {...settings.endpoints, [id]: {...(settings.endpoints || {})[id], ...o}}});
const removeEndpoint = id => { Native.setKey(id, '', ''); const {[id]: gone, ...rest} = settings.endpoints || {}, off = k => (settings[k] && settings[k].id === id ? {[k]: null} : {}); saveSettings({endpoints: rest, ...off('rapid'), ...off('review'), ...(settings.endpoint === id ? {endpoint: 'anthropic'} : {})}); };
/** Another window of the same app saved something. */
window.onStored = (name, json) => {
  if (name === 'settings') { settings = {...DEFAULTS, ...JSON.parse(json)}; creatineDefault(); }
  else if (name === 'body') body = JSON.parse(json);
  else if (name === 'routines') routines = JSON.parse(json);
  else if (name === 'exercises') custom = JSON.parse(json);
  else if (name === 'active') active = JSON.parse(json);
  else if (name === 'workouts') training = JSON.parse(json);
  else if (name === 'profile') profile = JSON.parse(json);
  else if (name === 'gear') gear = JSON.parse(json);
  else if (name === 'model') learned = JSON.parse(json);
  else if (name === 'tips') tips = JSON.parse(json);
  else if (isDay(name)) delete cache[name];
  redraw();
};

/** A re-check keeps an earlier answer about oil, unless this time Claude has counted the fat itself. */
function keepFat(before, r) {
  const old = (before.items || []).find(i => i.hidden_fat);
  return !r.could_hide_fat ? {fat: ''} : old ? {items: [...r.items, old], fat: before.fat} : {fat: before.fat || ''};
}
const asksFat = m => !!(m.could_hide_fat && !m.fat && m.status === 'done');
const answerFat = (k, id, f) => editMeal(k, id, m => { m.fat = f.id; if (f.g) m.items.push(fatItem(f)); });

const OFFLINE = "No internet. It will try again when you're back online";
/** The connection is back: what was waiting for it has another go. */
window.onOnline = () => { retryMoves(); for (const k of allDays().slice(-3)) for (const m of loadDay(k).meals) if (m.offline && aiReady()) work(k, m.id); };
async function work(k, id, pick = rapid()) {
  const meal = loadDay(k).meals.find(m => m.id === id);
  if (!meal || running.has(id)) return;
  running.add(id);
  editMeal(k, id, m => { m.status = 'working'; m.error = ''; delete m.offline; delete m.wait; });
  try {
    const r = await analyse(meal, {model: pick.model, search: settings.search && endpointOf(pick.id).search, country: Native.country(),
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone}, sendTo(pick));
    running.delete(id);
    const read = {at: Date.now(), model: pick.model, service: pick.id, by: endpointOf(pick.id).name, searches: r.searches};
    editMeal(k, id, m => Object.assign(m, r, {status: 'done', reads: [...(m.reads || []), read], model: read.model, service: read.service, cover: m.coverPicked ? m.cover : r.cover, name: m.named ? m.name : r.name}, keepFat(m, r)));
  } catch (e) {
    running.delete(id);
    // A failed re-check keeps the numbers that were already there.
    const offline = /^No internet/.test(e.message);
    editMeal(k, id, m => { m.status = m.items ? 'done' : 'failed'; m.error = offline ? OFFLINE : e.message; if (offline) m.offline = true; });
  }
}

/** Entries saved with photos while there was no AI service to read them. */
const waitingMeals = () => allDays().slice(-14).flatMap(k => loadDay(k).meals.filter(m => m.wait && !m.items).map(m => ({k, id: m.id})));
let hadAi = false;
/** Once there is a service they're read, one at a time and once each. */
async function readWaiting() {
  const now = aiReady(), start = now && !hadAi;
  hadAi = now;
  if (start) for (const {k, id} of waitingMeals()) await work(k, id);
}

const asSuggested = i => ({status: 'done', error: '', name: i.title, description: (i.portions || []).join(', '), items: [ideaItem(i)]});
/** Opens the add screen with a suggestion attached, ready for photos and changes. */
const eatIdea = n => { const idea = plan.result.ideas[n]; Native.compose(idea.title, (idea.portions || []).join(', '), JSON.stringify({idea, n, plan: plan.id}), 'Anything different? Add photos too if you like', 'Log it'); };
window.onQueue = () => {
  for (const q of JSON.parse(Native.takeQueue())) {
    if (q.ask && !aiReady()) { q.photos.forEach(p => Native.deletePhoto(p)); showFind({ask: true}); continue; }
    if (q.ask) { startPlan(q); continue; }
    const from = q.tag ? JSON.parse(q.tag) : null;
    if (from && from.gear) { gearCaptured(q, from); continue; }
    if (from && from.creatine) { const k = dayKey(new Date(q.at)); if (!creatineOf(loadDay(k))) editDay(k, d => { d.creatine = settings.creatine; }); continue; }
    if (from && from.workout) { workoutCaptured(q, from.workout); continue; }
    // With nothing to read it, words alone go to the food list. Photos are kept on an entry that's read once there is a service.
    if (!from && !aiReady() && !q.photos.length) { showFind({q: q.note, photos: q.photos, ...(q.ago ? {day: shift(dayKey(new Date(q.at)), -q.ago)} : {})}); continue; }
    const at = new Date(q.at), made = dayKey(at), k = q.ago ? shift(made, -q.ago) : dayOfNote(q.note, made) || made, id = uid(), idea = from && from.idea;
    const meal = {id, time: k === made ? hhmm(at) : timeOfNote(q.note) || hhmm(at), note: q.note, photos: q.photos, ...(idea ? {idea} : {})};
    if (k !== made) added(k);
    if (idea && plan && plan.id === from.plan) savePlan({...plan, eaten: [...plan.eaten, from.n]});
    // A suggestion eaten exactly as written already has its numbers, so there's nothing to ask.
    if (idea && !q.note && !q.photos.length) { editDay(k, d => d.meals.push({...meal, ...asSuggested(idea)})); continue; }
    if (!aiReady()) { const first = !waitingMeals().length; editDay(k, d => d.meals.push({...meal, status: 'failed', error: '', wait: true})); if (first) showWaiting(k, id); continue; }
    editDay(k, d => d.meals.push({...meal, status: 'working'}));
    work(k, id);
  }
  redraw();
};

/* ---------- what should I eat? Only the latest answer is kept. ---------- */
let plan = readJson('plan', null);
const savePlan = p => { plan = p; Native.write('plan', JSON.stringify(p)); redraw(); };
function startPlan(q) {
  if (plan) plan.photos.forEach(p => q.photos.includes(p) || Native.deletePhoto(p));
  savePlan({id: uid(), day: ideaDay(q.note), at: q.at, photos: q.photos, note: q.note, status: 'working', eaten: []});
  showPlan();
  runPlan();
}
/** Food preferences: the ones offered as buttons, then whatever was typed. A preference, not an allergy check. */
const DIETS = [['vegetarian', 'Vegetarian'], ['vegan', 'Vegan'], ['halal', 'Halal'], ['nopork', 'No pork'], ['nodairy', 'No dairy'], ['nogluten', 'No gluten'], ['nonuts', 'No nuts']];
/** The same, said so a model can't read "vegetarian" as something not eaten. */
const dietText = () => [(settings.diet || []).length && `Diet: ${DIETS.filter(([id]) => settings.diet.includes(id)).map(x => x[1].toLowerCase()).join(', ')}.`, settings.avoid && `Avoids: ${settings.avoid}.`].filter(Boolean).join(' ');
const avoidText = () => [...DIETS.filter(([id]) => (settings.diet || []).includes(id)).map(x => x[1]), settings.avoid].filter(Boolean).join(', ');
/** The day a request for ideas is about: tomorrow or a weekday named in the note, otherwise today. A day that only names the
 *  event ("Saturday match") gives way to the day actually asked about ("what on Friday?"). */
function ideaDay(note) {
  const t = today(), text = String(note || '').toLowerCase(), D = '(sunday|monday|tuesday|wednesday|thursday|friday|saturday)', E = "(?:'s)? (?:football |soccer |netball |footy )?(?:match|game|race|comp)";
  const on = d => shift(t, (['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].indexOf(d) - keyDate(t).getDay() + 7) % 7);
  const asked = new RegExp(`(last )?\\b${D}\\b(?!${E})`).exec(text.replace(new RegExp(`(match|game|race|comp) (on )?${D}`, 'g'), '$1'));
  if (asked && !asked[1]) return on(asked[2]);
  if (/\btomorrow\b/.test(text)) return shift(t, 1);
  const m = new RegExp(`(last )?\\b${D}\\b`).exec(text);
  return !m || m[1] ? t : on(m[2]);
}
const goalsOn = k => { const log = (settings.goalLog || []).filter(x => x.date <= k); return log.length ? log[log.length - 1].goals : (settings.goalLog || []).length ? settings.goalLog[0].goals : settings.goals; };
/** What the last few days ask of this one. */
function carryFor(k) {
  // Match day is already fuelled for the match; the last few days don't move it.
  if (!settings.carry || matchOn(k)) return {kcal: 0, from: []};
  const past = [1, 2, 3, 4, 5, 6, 7].map(ago => { const p = shift(k, -ago), d = loadDay(p); return {k: p, ago, kcal: d.cheat ? 0 : dayTotals(d).energy_kcal, /* unknown, and nothing is taken off the days after it */ goal: fuelledGoals(p).energy_kcal, whole: looksWhole(d), hard: hardOn(p), train: Math.max(0, trainedKcal(p) - fuelFor(p).kcal)}; });
  return carryOver(past, fuelledGoals(k).energy_kcal, {aim: settings.aim, hard: hardOn(k), floor: myFloor()});
}
/** That day's goals after any carry-over. */
const dayGoals = k => shiftGoals(fuelledGoals(k), carryFor(k).kcal);
/** A day's goals as they were shown: kept on the day once a later settings change would alter them. change = the carry-over in it. */
const shownGoals = k => (k < today() && loadDay(k).shown) || {...dayGoals(k), change: carryFor(k).kcal};
const goalRange = (n, goal) => rangeOf(n, goal, (Object.entries(weights()).sort().pop() || [0, (profile || {}).weight])[1], n === 'energy_kcal' ? myFloor() : 0);
const myProfile = () => ({...profile, weight: kgNow(), aim: settings.aim, fat: (lastBody('fat') || {}).v || (profile || {}).fat});
/** The least this person should be eating. */
const myFloor = () => calorieFloor(myProfile());
/** The daily average of the goals those days were shown, so days are compared with their own goals and not today's. */
function meanGoals(keys) {
  const all = keys.map(shownGoals);
  return Object.fromEntries(NUTRIENTS.map(({k}) => { const v = all.map(g => g[k]).filter(Boolean); return [k, v.length ? v.reduce((s, x) => s + x, 0) / v.length : settings.goals[k]]; }));
}
function todayStatus() {
  const now = new Date(), day = loadDay(dayKey(now)), frac = dayFraction(now, settings.start, settings.end);
  return {time_now: `${pad(now.getHours())}:${pad(now.getMinutes())}`, usually_stops_eating: settings.end, writing_times: clockAsk(), nutrients: paceStatus(dayTotals(day), dayGoals(today()), frac),
    eaten_today: day.meals.filter(m => m.items).map(m => `${m.time} ${m.name}`), ...(fuelFor(today()).kcal ? {goals_raised_for_training_kcal: fuelFor(today()).kcal} : {}), avoid: avoidText() || 'nothing listed', workouts_today: workoutsOn(today()), country: Native.country(), ...(day.complete ? {that_was_everything_today: true} : {}), ...bigDay(today())};
}
/** Another day has no pace to be on: it gets that day's goals. */
const bigDay = k => (carbDay(k) ? {before_a_big_day: 'A match or long session that day or the next'} : {});
const planStatus = k => (k > today() ? {...bigDay(k), planning_for_another_day: namedDay(keyDate(k)), daily_goals: dayGoals(k), avoid: avoidText() || 'nothing listed', country: Native.country()} : todayStatus());
async function runPlan() {
  const id = plan.id, pick = rapid();
  savePlan({...plan, status: 'working', error: ''});
  let done;
  try { done = {status: 'done', result: await suggest(plan, planStatus(plan.day || today()), pick.model, sendTo(pick))}; }
  catch (e) { done = {status: 'failed', error: e.message}; }
  if (plan && plan.id === id) savePlan({...plan, ...done});
}


/** Sets today's creatine to the full dose, or clears it, including any that came from a logged entry. */
function toggleCreatine() {
  editDay(today(), d => {
    const had = creatineOf(d) > 0;
    if (had) d.meals.forEach(m => { delete m.creatine_g; });
    d.creatine = had ? 0 : settings.creatine;
  });
}

/* ---------- log it again ---------- */
/** Meals worth offering again: eaten often, recently, or around this time of day. */
function repeats(now = new Date(), most = 8) {
  const mins = now.getHours() * 60 + now.getMinutes(), by = {};
  for (const k of allDays().slice(-45)) for (const m of loadDay(k).meals) {
    if (m.status !== 'done' || !m.items || !m.items.length) continue;
    const id = (m.name || '').trim().toLowerCase(), e = by[id] || (by[id] = {n: 0, near: 0});
    e.n++; e.near = Math.max(e.near, 1 - Math.min(180, Math.abs(minutes(m.time) - mins)) / 180); e.day = k; e.meal = m;
  }
  const t = dayNo(today());
  return Object.values(by).map(e => ({...e, rank: Math.min(e.n, 6) + e.near * 3 - (t - dayNo(e.day)) / 10})).sort((a, b) => b.rank - a.rank).slice(0, most);
}
/** Copies a meal to now. No photo to take and no request to Claude. Returns the new id. */
function logAgain(m) {
  const now = new Date(), id = uid();
  editDay(today(), d => d.meals.push({id, time: `${pad(now.getHours())}:${pad(now.getMinutes())}`, note: '', photos: m.photos.length ? [shots(m)[0]] : [], status: 'done', name: m.name, named: true,
    description: m.description || '', items: JSON.parse(JSON.stringify(m.items)), again: true}));
  return id;
}
/** Removes an entry, and its photos unless a copy of the meal still uses them. */
function removeMeal(k, id) {
  const m = loadDay(k).meals.find(x => x.id === id);
  if (!m) return;
  editDay(k, d => { d.meals = d.meals.filter(x => x.id !== id); });
  const used = new Set(allDays().flatMap(d => loadDay(d).meals.flatMap(x => x.photos)));
  m.photos.forEach(p => used.has(p) || Native.deletePhoto(p));
}

/* ---------- reviewing a whole day ---------- */
const daySign = d => JSON.stringify(d.meals.map(m => [m.id, (m.items || []).map(i => [i.quantity, i.per_basis.energy_kcal, i.per_basis.protein_g])]));
async function review(k, pick = review1()) {
  if (running.has('review' + k)) return;
  running.add('review' + k);
  const day = loadDay(k), sign = daySign(day), t = dayTotals(day), over = k !== today(), now = new Date();
  editDay(k, d => { d.review = {...(d.review || {}), status: 'working', error: ''}; });
  const status = {date: k, day_is_over: over, writing_times: clockAsk(), ...(day.complete ? {that_was_everything: true} : {}), ...(over ? {} : {time_now: `${pad(now.getHours())}:${pad(now.getMinutes())}`}), aim: aimOf(settings.aim).words, avoid: avoidText() || 'nothing listed',
    ...(shownGoals(k).energy_kcal && shownGoals(k).energy_kcal < myFloor() ? {calorie_goal_is_very_low: 'The calorie goal is under what this body uses at rest. Never praise meeting it or eating less, and suggest talking to a doctor or dietitian.'} : {}),
    totals: Object.fromEntries(NUTRIENTS.map(n => [n.k, {eaten: Math.round(t[n.k]), ...(shownGoals(k)[n.k] ? {goal: Math.round(shownGoals(k)[n.k]), type: {target: 'aim for', flex: 'flexible guide', reach: 'at least', limit: 'no more than'}[n.kind]} : {})}])),
    creatine_g: creatineOf(day), workouts: workoutsOn(k), ...(Object.keys(checkInBrief(k)).length ? {morning_check_in: checkInBrief(k)} : {})};
  try {
    const r = await reviewDay(day, status, pick.model, sendTo(pick));
    editDay(k, d => { d.review = {...r, status: 'done', at: Date.now(), sign, model: pick.model, service: pick.id}; });
  } catch (e) { editDay(k, d => { d.review = {...(d.review || {}), status: d.review && d.review.verdict ? 'done' : 'failed', error: e.message}; }); }
  running.delete('review' + k);
}
const reviewStale = d => !!(d.review && d.review.sign && d.review.sign !== daySign(d));
function applyFix(k, n) {
  editDay(k, d => {
    const f = d.review.fixes[n], m = d.meals.find(x => x.id === f.meal), i = m && m.items[f.food];
    if (i && i.name === f.name) { i.quantity = f.quantity; Object.assign(i.per_basis, f.to); i.source_detail = 'Corrected in a day review'; }
    f.done = true;
    d.review.sign = daySign(d);
  });
}

/* ---------- workouts ---------- */
let training = readJson('workouts', {list: []}), healthNote = '';
const saveTraining = (list, asIs) => { training = {...training, list: asIs ? list : markAll(training.list, list)}; Native.write('workouts', JSON.stringify(training)); redraw(); };
const isActive = () => !!active;
/** One line per exercise, for Claude: "Bench Press (Barbell): 3 sets, best 80 kg x 8". */
const briefSets = w => blocksOf(w).map(b => { const added = findExercise(b.ex).kind === 'b', help = assisted(b.ex), heavy = s => (help ? -1 : 1) * (s.kg || 0), x = b.sets.filter(s => s.type !== 'warmup'), t = x.filter(s => s.reps !== 0).reduce((m, s) => (!m || heavy(s) > heavy(m) || (heavy(s) === heavy(m) && (s.reps || 0) > (m.reps || 0)) ? s : m), null);
  return `${b.ex}: ${x.length} ${x.length === 1 ? 'set' : 'sets'}${t ? `, best ${t.kg ? `${added && !help ? '+' : ''}${t.kg} kg ${help ? 'of help ' : added ? 'added to bodyweight ' : eachHand(b.ex) ? 'each hand ' : ''}x ` : ''}${t.reps ?? (t.secs ? `${t.secs} s` : `${t.km} km`)}${t.l ? ` on the weaker side (left ${t.l.reps ?? t.l.secs}${t.l.kg ? ` at ${t.l.kg} kg` : ''}, right ${t.r.reps ?? t.r.secs}${t.r.kg ? ` at ${t.r.kg} kg` : ''})` : b.side ? ' each side' : ''}` : ''}`; });
const workoutsOn = k => training.list.filter(w => dayKey(new Date(w.start)) === k).map(w => { const d = new Date(w.start); return {name: w.title || w.type.replace(/_/g, ' '), started: hhmm(d), minutes: sessionMinutes(w), ...(w.start > Date.now() ? {planned: true} : {}), ...(w.sport ? {kind: 'sport', effort_how_it_felt: w.sport.effort, session_load: sessionLoad(Math.round((w.end - w.start) / 60000), w.sport.effort)} : {}), ...(hasSets(w) ? {exercises: briefSets(w)} : {})}; });
const syncHealth = () => { if (EXTRA.health && EXTRA.health.status() === 'on') EXTRA.health.read(30); };
let found = {}; // body numbers the phone knows, offered during setup
window.onHealth = (status, json) => {
  if (!json) { if (status === 'on') syncHealth(); else if (settings.sleepStep === 'watch') saveSettings({sleepStep: ''}); return redraw(); }
  const h = JSON.parse(json);
  if (h.error) { if (settings.sleepStep === 'watch') saveSettings({sleepStep: ''}); healthNote = `Couldn't read ${EXTRA.health.name()}. ${h.error}`; return redraw(); }
  healthNote = h.allowed ? '' : `${EXTRA.health.name()} is on, but Lungebox can't see workouts. Allow Exercise there.`;
  const since = Date.now() - 30 * 86400000, ids = new Set(h.workouts.map(w => w.id));
  // Drop phone workouts that were deleted at the source, then add what's new.
  const keep = training.list.filter(w => w.from !== 'phone' || w.start < since || ids.has(w.id));
  const list = mergeWorkouts(keep, h.workouts.filter(w => !(training.hidden || []).includes(w.id) && !keep.some(x => x.phone === w.id || (x.timed && x.id === w.id))).map(w => ({id: w.id, start: w.start, end: w.end, title: unscramble(w.title), type: w.type, from: 'phone'})));
  if (JSON.stringify(list) !== JSON.stringify(training.list)) saveTraining(list, true);
  for (const w of h.weights) { const k = dayKey(new Date(w.t)); if (settings.weight && !weights()[k] && !body.skip[k] && okWeight(w.kg)) editBody(k, {kg: Math.round(w.kg * 10) / 10, approx: false}, true); }
  healthSleep(!!h.sleepAllowed, h.sleep);
  const last = a => a.reduce((m, x) => (!m || x.t > m.t ? x : m), null), w = last(h.weights), f = last(h.fat);
  found = {...(w ? {weight: Math.round(w.kg * 10) / 10} : {}), ...(h.height ? {height: Math.round(h.height)} : {}), ...(f ? {fat: Math.round(f.pct * 10) / 10} : {})};
  redraw();
};
/** Every workout with what was eaten before it and how it went. Newest first. */
function trainingLog() {
  const perf = performance(training.list), cacheMeals = {};
  const mealsOn = k => cacheMeals[k] || (cacheMeals[k] = loadDay(k).meals.filter(m => m.items && m.items.length).map(m => { const d = keyDate(k), [h, mi] = m.time.split(':').map(Number); d.setHours(h, mi); return {t: d.getTime(), ...totals(m.items)}; }));
  return training.list.map(w => { const k = dayKey(new Date(w.start)); return {w, perf: w.id in perf ? perf[w.id] : null, fuel: isCheat(k) || isCheat(shift(k, -1)) ? null : fuel(w, [...mealsOn(shift(k, -1)), ...mealsOn(k)])}; }).reverse();
}

/* ---------- about you ---------- */
let profile = readJson('profile', null);
/** weighs: false when the weight in it is only the one already on record, so changing your age doesn't log a weigh-in. */
function saveProfile(p, weighs = true) {
  profile = p = marked(profile, p);
  Native.write('profile', JSON.stringify(p));
  // An exact weight is a weigh-in. An approximate one would spoil the trend.
  if (weighs && !p.approx && settings.weight && okWeight(p.weight) && !weights()[today()]) editBody(today(), {kg: p.weight, approx: false});
  redraw();
}

/* ---------- body log: one record a day for everything measured about you ---------- */
/* {days: {'2026-12-28': {kg, approx, height, fat: {pct, method}, tape: {neck, waist, hip, chest, arm, thigh}, energy, soreness, note, at}}, skip: {}}. Sleep is in sleep.js */
function migrateBody() {
  // Before 2.0 weigh-ins, body fat and tape readings lived in separate files. Those files are left where they are.
  const old = readJson('weight', {entries: {}}), days = {};
  for (const [k, kg] of Object.entries(old.entries || {})) days[k] = {kg, approx: false};
  for (const [k, f] of Object.entries((profile && profile.fatLog) || {})) days[k] = {...days[k], fat: f, ...(f.method === 'tape' && profile.tape ? {tape: profile.tape} : {})};
  const b = {days, skip: old.skip || {}};
  if (Object.keys(days).length) Native.write('body', JSON.stringify(b));
  return b;
}
/** Check-ins with anything that isn't a number from 0 up left out. */
function tidyBody(b) {
  const days = {}, numbers = o => Object.fromEntries(Object.entries(o).filter(([, v]) => storedNum(v) !== null));
  for (const [k, d] of Object.entries(isObj(b) && isObj(b.days) ? b.days : {})) if (isObj(d)) {
    const out = {...d};
    for (const x of ['kg', 'height', 'sleep', 'energy', 'soreness', 'cycleDay']) if (x in out && storedNum(out[x]) === null) delete out[x];
    if ('kg' in out && !(out.kg >= 30 && out.kg <= 300)) delete out.kg; // as a weigh-in or a backup would refuse it
    if ('fat' in out && !(isObj(out.fat) && storedNum(out.fat.pct) !== null)) delete out.fat;
    if ('tape' in out) out.tape = numbers(isObj(out.tape) ? out.tape : {});
    days[k] = out;
  }
  return {days, skip: isObj(b) && isObj(b.skip) ? b.skip : {}};
}
let body = tidyBody(readJson('body', null) || migrateBody());
const okWeight = v => typeof v === 'number' && v >= 30 && v <= 300;
/** Exact weigh-ins only: approximate ones are kept but never used for a trend. */
const weights = () => Object.fromEntries(Object.entries(body.days).filter(([, d]) => d.kg && !d.approx).map(([k, d]) => [k, d.kg]));
function editBody(k, change, asIs) {
  if (change.kg) change = {...change, kg: Math.round(change.kg * 10) / 10};
  const d = {...(body.days[k] || {}), ...change, ...(asIs ? {} : {edited: Date.now()})};
  for (const x of Object.keys(d)) if (d[x] === null || d[x] === undefined || d[x] === '') delete d[x];
  const days = {...body.days, [k]: d}, skip = {...body.skip};
  if (change.kg === null) skip[k] = 1; // so a deleted weigh-in isn't brought back by the phone
  if (!Object.keys(d).filter(x => !['at', 'approx', 'edited'].includes(x)).length) delete days[k];
  body = {days, skip};
  Native.write('body', JSON.stringify(body));
  if (change.height && profile) saveProfile({...profile, height: change.height});
  redraw();
}
const lastBody = (key, before = '9999') => { const k = Object.keys(body.days).filter(k => k <= before && body.days[k][key] !== undefined).sort().pop(); return k ? {k, v: body.days[k][key]} : null; };
const checkInBrief = k => { const d = body.days[k] || {}; return {...(d.kg ? {weight_kg: d.kg} : {}), ...(sleptOn(k) !== undefined ? {sleep_hours: Math.round(sleptOn(k) * 10) / 10} : {}), ...(d.energy ? {energy_1_to_5: d.energy} : {}), ...(d.soreness ? {soreness_1_to_5: d.soreness} : {}), ...(d.note ? {note: d.note} : {})}; };

/* ---------- workout tracker ---------- */
let routines = readJson('routines', {list: []}), custom = readJson('exercises', {list: []}), active = readJson('active', null);
const saveRoutines = (list, asIs) => { routines = {list: asIs ? list : markAll(routines.list, list)}; Native.write('routines', JSON.stringify(routines)); redraw(); };
/** Your equipment first, then the library and older exercises, which only old workouts use. */
const findExercise = name => (gearOf(name) ? asExercise(gearOf(name)) : null) || LIBRARY.find(e => e.name === name) || custom.list.find(e => e.name === name) || {name, muscle: 'Other', equip: 'Other', kind: guessKind(name), more: [], unknown: true};
const guessKind = name => { const s = training.list.flatMap(w => flatSets(w).filter(x => x.ex === name)); return s.some(x => x.kg > 0) || !s.length ? 'w' : s.some(x => x.reps > 0) ? 'b' : s.some(x => x.km > 0) ? 'd' : 't'; };
/** Everything you've added, with how often and when you last did it. */
function allExercises() {
  const used = {};
  // One workout counts once, however many times the exercise is in it.
  for (const w of tracked()) for (const ex of new Set(blocksOf(w).map(b => b.ex))) used[ex] = {n: ((used[ex] || {}).n || 0) + 1, t: w.start};
  return gear.list.map(g => ({...asExercise(g), used: used[g.name] || null}));
}
/** Only used to bring old exercises back from a backup. */
function addExercise(e) { if (![...LIBRARY, ...custom.list].some(x => x.name.toLowerCase() === e.name.toLowerCase())) { custom = {list: [...custom.list, {more: [], ...e}]}; Native.write('exercises', JSON.stringify(custom)); } redraw(); }
/** Your choice for this exercise, else by its name. */
const sideFor = ex => (gearOf(ex) || {}).side ?? oneSided(ex);
/** Seconds to rest after each set. A rest of 0 means none was chosen, so the usual one applies. Only picking Off (off: true) is off. */
const restOf = b => (b.off ? 0 : b.rest > 0 ? b.rest : settings.autoRest ? usualRest(b.ex) : 0);
/** Heavy barbell lifts rest longer, unless you've chosen your own usual rest. */
const usualRest = ex => (settings.rest === DEFAULTS.rest && findExercise(ex).equip === 'Barbell' && /\b(squat|deadlift|bench press|overhead press)\b/i.test((gearOf(ex) || {}).type || ex) ? 180 : settings.rest);
/** Whether the sides are logged apart: as you last left it for this exercise, and apart to begin with. */
const splitFor = ex => { const last = lastTime(tracked(), ex); return (last && last.block.split) ?? true; };
const newBlock = (ex, o = {}) => { const last = lastTime(tracked(), ex), n = last ? Math.max(1, last.block.sets.length) : 3; return {id: uid(), ex, note: '', rest: 0, ss: '', ...(sideFor(ex) ? {side: true, split: splitFor(ex)} : {}), sets: last && !o.sets ? last.block.sets.map(s => newSet(s.type)) : [...Array(n)].map(() => newSet()), ...o}; };

function saveActive(a) {
  active = a;
  Native.write('active', JSON.stringify(a));
  tellPlatform();
  redraw();
}
function startWorkout(routine) {
  if (active) return;
  saveActive({id: uid(), start: Date.now(), gym: gear.gym, title: routine ? routine.name : defaultTitle(), note: '', routine: routine ? routine.id : null, last: Date.now(), restUntil: 0,
    blocks: routine ? routine.blocks.map(b => ({...b, id: uid(), side: b.side ?? sideFor(b.ex), ...((b.side ?? sideFor(b.ex)) ? {split: splitFor(b.ex)} : {}), from: b.id, pin: b.note || '', note: '', sets: b.sets.map(s => ({...newSet(s.type), kg: modelled(gearOf(b.ex)) && s.type !== 'warmup' ? null : s.type === 'warmup' && s.kg > 0 ? warmupKg(b.ex, s.kg) : s.kg ?? null, reps: null, target: s.reps ?? null}))})) : []});
  if (settings.locate) locateGym();
}
/** A workout done earlier: you give the time and length, so it isn't timed by your typing. */
function startPast(start, mins) {
  if (active) return;
  const h = new Date(start).getHours();
  saveActive({id: uid(), start, past: mins, gym: gear.gym, title: `${h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'} workout`, note: '', routine: null, last: Date.now(), restUntil: 0, blocks: []});
}
const defaultTitle = () => { const h = new Date().getHours(); return `${h < 12 ? 'Morning' : h < 17 ? 'Afternoon' : 'Evening'} workout`; };
const warmupKg = (ex, kg) => { if (findExercise(ex).equip !== 'Barbell') return kg; const f = settings.lb ? 2.20462 : 1, w = loadable(kg * f, settings.lb); return Math.abs(w - kg * f) < 0.05 ? kg : Math.round(w / f * 1000) / 1000; };
/** A warm-up needs about a minute, not the full rest. */
const restAfter = (b, s) => (s.type === 'warmup' ? Math.min(restOf(b), 60) : restOf(b));
/** Greyed-out numbers for a set: the model's suggestion if it has one, else last time's. */
const hintOne = (b, n) => { const h = hint(b, n, lastTime(tracked(), b.ex)), s = b.sets[n], a = !s.done && (s.type === 'normal' || s.type === 'failure') ? adviceFor(b) : null, kind = findExercise(b.ex).kind;
  // A warm-up copied from last time may be a weight the plates can't make.
  if (s.type === 'warmup' && s.kg === null && h.kg > 0) h.kg = warmupKg(b.ex, h.kg);
  // A drop set is lighter than the set it drops from. Last time's drop is kept if it was.
  if (s.type === 'drop' && s.kg === null && !s.done && !assisted(b.ex)) {
    const above = b.sets.slice(0, n).filter(x => x.type !== 'warmup' && x.done && x.kg > 0).pop(), from = above ? above.kg : n ? hintFor(b, n - 1).kg : null, g = gearOf(b.ex), prev = h.prev && h.prev.kg;
    if (from > 0) h.kg = prev >= from * 0.65 && prev <= from * 0.85 ? prev : dropWeight(from, g ? stepOf(g) : usualStep(findExercise(b.ex).equip));
  }
  if (a) return {...h, kg: s.kg ?? a.kg, reps: s.reps ?? (a.open ? s.target ?? null : (s.kg !== null && s.kg !== a.kg && repsWith(b, s.kg)) || laterReps(b, n, a)), advice: a};
  // A routine's own time or reps come before last time's. For timed moves the planned number is seconds.
  if (kind === 't' || kind === 'd') return s.secs === null && s.target ? {...h, secs: s.target} : h;
  return s.reps === null && s.target ? {...h, reps: s.target} : h; };
/** The same for a set logged as two sides, as h.l and h.r where they differ. Type one side and the other follows it, keeping the gap there was
 *  on the set before, so most sets need one side typed at most. */
function hintFor(b, n) {
  const s = b.sets[n];
  if (!twoSides(b, s)) return hintOne(b, n);
  const at = x => hintOne({...b, sets: b.sets.map((y, i) => (i === n ? {...s, l: undefined, r: undefined, ...x} : y))}, n), blank = {kg: null, reps: null, secs: null};
  const first = at(blank), warm = x => x.type === 'warmup', above = b.sets.slice(0, n).filter(x => x.done && warm(x) === warm(s)).pop(), was = above || first.prev || {}, own = {l: sideOf(s, 'l'), r: sideOf(s, 'r')};
  const gap = (k, f, from) => (was.l && ['l', 'r'].every(x => was[x].reps !== 0) ? (was[k][f] || 0) - (from[f] || 0) : 0);
  const side = (k, o) => {
    const fill = (f, base, least) => own[k][f] ?? (own[o][f] !== null ? Math.max(least, own[o][f] + (own[o][f] ? gap(k, f, was[o] || {}) : 0)) : base === null || base === undefined ? null : Math.max(least, base + gap(k, f, was)));
    const kg = fill('kg', first.kg, 0), h = at({...blank, kg: own.l.kg !== null || own.r.kg !== null ? kg : null});
    return {kg: kg === null ? null : Math.round(kg * 1000) / 1000, reps: fill('reps', h.reps, 1), secs: fill('secs', h.secs, 1)};
  };
  return {...first, ...joinSides(side('l', 'r'), side('r', 'l'), assisted(b.ex))};
}
/** Ticks a set, filling anything left blank from the greyed-out numbers. False if there's nothing to log. */
/** Can this be logged as it stands, on both sides if it has them? */
const ready = (h, kind) => (h.l ? [h.l, h.r].every(x => complete({...h, ...x}, kind)) : complete(h, kind));
function logSet(bi, si, at = Date.now()) {
  const b = active.blocks[bi], h = hintFor(b, si), kind = findExercise(b.ex).kind;
  if (!ready(h, kind)) return false;
  const keep = {...(kind === 'w' || kind === 'b' ? {kg: h.kg, reps: h.reps} : {secs: h.secs, km: h.km}), ...(twoSides(b, b.sets[si]) ? {l: h.l, r: h.r} : {}), ...(h.advice && !h.advice.open ? {sug: {kg: h.advice.kg, reps: h.advice.reps, low: h.advice.low, high: h.advice.high, rest: h.advice.rest, fresh: h.advice.fresh}} : {}), ...((h.advice && h.advice.fast) || loadOf(b) < 1 ? {fast: true} : {})};
  const blocks = active.blocks.map((x, i) => (i !== bi ? x : {...x, sets: x.sets.map((s, j) => (j !== si ? s : {...s, ...keep, done: at}))}));
  // In a superset, rest comes after the last exercise of the round.
  const group = b.ss ? blocks.filter(x => x.ss === b.ss) : [], round = !b.ss || group.every(x => x.sets.length <= si || x.sets[si].done), rest = active.editing || active.past || !round ? 0 : restAfter(b, b.sets[si]);
  saveActive({...active, blocks, last: at, restUntil: rest && at + rest * 1000 > Date.now() ? at + rest * 1000 : 0});
  return true;
}
const kgText = kg => `${(settings.lb ? Math.round(kg * 2.20462 * 10) / 10 : Math.round(kg * 100) / 100).toLocaleString('en-AU', {maximumFractionDigits: 2})} ${settings.lb ? 'lb' : 'kg'}`;
/** help: the number is assistance, not load. */
const setText = (s, kind, help, side, each) => { if (s.l) return SIDES.map(([k]) => `${k.toUpperCase()} ${oneSideText(s[k], kind, help)}`).join(', '); const t = each && kind === 'w' ? oneSideText(s, kind, help).replace(' × ', ' each hand × ') : oneSideText(s, kind, help); return !side ? t : (kind === 'b' && !s.kg ? `${s.reps} each side` : `${t} each side`); };
const oneSideText = (s, kind, help) => (help && s.kg && (kind === 'w' || kind === 'b') ? `${kgText(s.kg)} help × ${s.reps}` : kind === 'w' ? `${kgText(s.kg || 0)} × ${s.reps}` : kind === 'b' ? `${s.kg ? `+${kgText(s.kg)} × ` : ''}${s.reps} reps` : [s.km || s.km === 0 ? `${s.km} km` : '', s.secs || s.secs === 0 ? `${Math.floor(s.secs / 60)}:${pad(Math.round(s.secs % 60))}` : ''].filter(Boolean).join(' in '));
/** The next sets in order, worked out as if each goes to plan, so the phone can carry on without the app being open. */
function upcoming(max = 12) {
  const out = [], a = {...active, blocks: active.blocks.map(b => ({...b, sets: b.sets.map(s => ({...s}))}))};
  while (out.length < max) {
    const at = nextSet(a.blocks, a.at);
    if (!at) break;
    const b = a.blocks[at[0]], s = b.sets[at[1]], kind = findExercise(b.ex).kind, h = hintFor(b, at[1]), ok = ready(h, kind);
    Object.assign(s, {kg: h.kg, reps: h.reps, secs: h.secs, km: h.km, l: h.l, r: h.r, done: 1});
    const round = !b.ss || a.blocks.every(x => x.ss !== b.ss || x.sets.length <= at[1] || x.sets[at[1]].done);
    out.push({exercise: b.ex, set: `${s.type === 'warmup' ? 'Warm-up' : 'Set'} ${setName(b.sets, at[1]).n} of ${setName(b.sets, at[1]).of}`, plan: ok ? setText(h, kind, assisted(b.ex), b.side, eachHand(b.ex)) : '', ok, reps: kind === 'w' || kind === 'b', rest: round ? restAfter(b, s) : 0});
  }
  return out;
}
/** Tells the phone what the workout is up to, so it can show the next set, time the rest and remind you to log. */
function tellPlatform() {
  if (!active || active.editing || active.past) return Native.workout('');
  Native.workout(JSON.stringify({title: active.title, start: active.start, last: active.last, restUntil: active.restUntil, next: upcoming(), nudge: settings.nudge, minutes: settings.nudgeMins, glow: settings.glow}));
}
/** Reads a quick reply: "7" is seven reps, "82.5 x 7" is weight and reps. Null if it is neither. */
function readReply(said) {
  const m = /^\s*(?:(\d+(?:[.,]\d+)?)\s*(?:kg|lb|lbs)?\s*(?:x|×|\*|for|by)\s*)?(\d{1,3})\s*(?:reps?)?\s*$/i.exec(said || '');
  if (!m || !+m[2]) return null;
  const w = m[1] ? parseFloat(m[1].replace(',', '.')) : null;
  return {reps: +m[2], ...(w === null ? {} : {kg: settings.lb ? Math.round(w / 2.20462 * 1000) / 1000 : w})};
}
const setSet = (bi, si, change) => saveActive({...active, blocks: active.blocks.map((b, i) => (i !== bi ? b : {...b, sets: b.sets.map((s, j) => (j !== si ? s : {...s, ...change}))}))});
/** What was done from the notification or a widget: sets [{at, said}], said being what was typed, if anything, and changes to the rest [{rest}]. */
window.onLogged = () => {
  for (const {at, said, rest} of EXTRA.reminders ? JSON.parse(EXTRA.reminders.takeLogged()) : []) {
    if (rest !== undefined) { if (active && !active.editing) saveActive({...active, restUntil: rest}); continue; }
    const n = active && !active.editing && nextSet(active.blocks, active.at), r = said ? readReply(said) : {};
    if (!n || !r) continue;
    if (said) setSet(n[0], n[1], {...r, l: undefined, r: undefined}); // one number typed is for both sides
    logSet(n[0], n[1], at);
  }
};
/** One line that says what a just finished workout meant. w is that workout, list every saved one. */
function finishLine(w, list) {
  const before = list.filter(x => x.id !== w.id && x.start < w.start && hasSets(x));
  if (!before.length) return 'First one done.';
  const records = new Set((w.records || []).map(r => r.ex)).size;
  if (records) return `New records on ${records} ${records === 1 ? 'exercise' : 'exercises'}.`;
  // Compared with the last of the same routine or name, or else the last time you did exactly these exercises.
  const own = /^((morning|afternoon|evening) )?workout$/i, names = x => [...new Set(blocksOf(x).map(b => b.ex))].sort().join(), newest = test => [...before].reverse().find(test);
  const same = newest(x => (w.routine && x.routine === w.routine) || (x.title === w.title && !own.test(w.title))), like = same || newest(x => names(x) === names(w)), diff = like && volume(like) > 0 && volume(w) > 0 ? Math.round(volume(w) - volume(like)) : null;
  if (diff !== null) { const than = same && !own.test(w.title) ? `last ${w.title}` : 'last time'; return diff ? `${kgText(Math.abs(diff))} ${diff > 0 ? 'more' : 'less'} than ${than}.` : `The same total as ${than}.`; }
  const week = list.filter(x => x.start > w.start - 7 * 86400000 && x.start <= w.start).length;
  return week > 1 ? `${week} workouts in the last 7 days.` : 'Your first workout in 7 days.';
}
/** Saves the workout. Returns its id, or null if no sets were ticked. */
function finishWorkout(updateRoutine) {
  const blocks = finished(active).map(b => ({...b, sets: b.sets.map(({seen, ...s}) => s)})); // what the camera saw stays with its recording
  if (!blocks.length) return null;
  const old = active.editing && training.list.find(w => w.id === active.editing);
  const w = {...(old || {}), id: old ? old.id : active.id, start: active.start, end: old ? old.end : active.past ? active.start + active.past * 60000 : Math.max(active.start + 60000, Date.now() - active.last > 2 * 3600000 ? active.last : Date.now()), title: active.title.trim() || 'Workout', type: 'strength', from: 'forkcast', note: active.note, routine: active.routine, gym: active.gym || null, blocks, ...(active.past ? {timed: true, ...(active.start < gear.since ? {learn: true} : {})} : {})};
  delete w.sets; delete w.review;
  w.records = records(w, tracked().filter(x => x.id !== w.id && x.start < w.start));
  const rest = training.list.filter(x => x.id !== w.id);
  const r = !old && routines.list.find(x => x.id === active.routine), own = withoutRamp(active.blocks);
  if (r) w.plan = planKept(r, own);
  // New weights and reps are kept without asking. A change to the exercises or sets only goes into the routine if you said so.
  if (r && (updateRoutine || !routineChanges(r, own).length)) saveRoutines(routines.list.map(x => (x !== r ? x : {...r, blocks: updatedRoutine(r, own, !routineChanges(r, own).length)})));
  active = null;
  Native.write('active', 'null');
  Native.workout('');
  saveTraining(old ? [...rest, w].sort((a, b) => a.start - b.start) : mergeWorkouts(rest, [w]));
  if (!old && active === null && w.timed) rerecord(w.start);
  if (old) rerecord(Math.min(old.start, w.start));
  relearn();
  return w.id;
}
/** Records compare with what came before, so changing an earlier workout changes them on later ones. */
function rerecord(from) {
  const mine = tracked(), ours = new Set(mine);
  let changed = false;
  const list = training.list.map(w => { if (w.from !== 'forkcast' || w.start < from || !ours.has(w)) return w; const r = records(w, mine.filter(x => x.id !== w.id && x.start < w.start)); if (JSON.stringify(r) === JSON.stringify(w.records || [])) return w; changed = true; return {...w, records: r}; });
  if (changed) saveTraining(list, true);
}
/** Offered warm-ups are for the day, not a change to the routine. */
const withoutRamp = blocks => blocks.map(b => ({...b, sets: b.sets.filter(s => !s.ramp)}));
/** Workouts done three times or more under one name (or, unnamed, with the same exercises), newest of each, ready to save as routines. */
function toRepeat(list) {
  const plain = /^((morning|afternoon|evening|night) )?workout\W*$/i, by = {};
  for (const w of list.filter(hasSets)) { const k = w.title && !plain.test(w.title) ? w.title.trim().toLowerCase() : [...new Set(blocksOf(w).map(b => b.ex))].sort().join(); (by[k] = by[k] || []).push(w); }
  return Object.values(by).filter(l => l.length >= 3).sort((a, b) => b.length - a.length).slice(0, 6).map(l => { const w = l.reduce((a, b) => (b.start > a.start ? b : a)); return {name: w.title && !plain.test(w.title) ? w.title.trim() : blocksOf(w).slice(0, 2).map(b => b.ex.replace(/ \(.*\)$/, '')).join(' and '), times: l.length, blocks: toRoutine(blocksOf(w))}; }).filter(r => !routines.list.some(x => x.name.toLowerCase() === r.name.toLowerCase()));
}
/** A routine's note is the pinned one. What was typed during a workout stays with that workout. */
const toRoutine = blocks => blocks.map(b => ({id: b.from || uid(), ex: b.ex, note: b.pin || '', rest: b.rest, ...(b.off ? {off: true} : {}), ss: b.ss, ...(b.side === undefined ? {} : {side: b.side}), ...(b.load === undefined ? {} : {load: b.load}), ...(b.hi ? {lo: b.lo, hi: b.hi} : {}), sets: b.sets.map(s => ({type: s.type, kg: s.kg, reps: s.reps || null}))}));
/** The routine after a workout. Sets that weren't ticked keep what the routine had. same: only weights and reps are taken. */
function updatedRoutine(r, blocks, same) {
  const now = forRoutine(r, blocks), had = b => r.blocks.find(x => x.id === b.from);
  const sets = b => b.sets.map((s, i) => { const o = had(b) && had(b).ex === b.ex ? had(b).sets[i] : null; const did = s.done && s.reps !== 0; // a missed set changes nothing about the plan
    return {type: s.type, kg: did ? s.kg : o ? o.kg ?? null : null, reps: did ? s.reps : o ? o.reps ?? null : null}; });
  return same ? r.blocks.map(x => { const b = now.find(y => y.from === x.id); return {...x, sets: sets(b)}; }) : toRoutine(now).map((x, i) => ({...x, sets: sets(now[i])}));
}
function discardWorkout() { active = null; Native.write('active', 'null'); Native.workout(''); redraw(); }
function editWorkout(w) { if (active) return false; saveActive({id: uid(), editing: w.id, start: w.start, title: w.title, note: w.note || '', gym: w.gym || null, routine: null, last: w.end, restUntil: 0, blocks: blocksOf(w).map(b => ({...b, id: uid(), sets: b.sets.map(s => ({...s, done: s.done || w.end}))}))}); return true; }
const editSaved = (id, fn) => saveTraining(training.list.map(w => { if (w.id !== id) return w; const c = {...w}; fn(c); return c; }));
/* ---------- photos of a session ---------- */
/** Opens the camera for one workout. What it takes comes back through onQueue. */
const snapWorkout = w => Native.compose(w.title || 'Workout', 'Your photo for this session', JSON.stringify({workout: w.id}), 'Anything to remember?', 'Save');
function workoutCaptured(q, id) {
  if (!training.list.some(w => w.id === id)) return q.photos.forEach(p => Native.deletePhoto(p));
  editSaved(id, w => { if (q.photos.length) w.photos = [...(w.photos || []), ...q.photos]; if (q.note) w.note = [w.note, q.note].filter(Boolean).join('. '); });
  showWorkout(id);
}
const dropWorkoutPhoto = (id, p) => { editSaved(id, w => { w.photos = (w.photos || []).filter(x => x !== p); }); Native.deletePhoto(p); };
const removeWorkout = id => { const old = training.list.find(w => w.id === id) || {}; (old.photos || []).forEach(p => Native.deletePhoto(p)); training = {...training, hidden: [...(training.hidden || []), id, ...(old.phone ? [old.phone] : [])]}; saveTraining(training.list.filter(w => w.id !== id)); rerecord(old.start); relearn(); };

function weightStatus() {
  const t = today(), since = settings.goalSince, trend = weightTrend(steadyWeights(), t, since), logged = [...Array(14)].map((_, i) => loadDay(shift(t, -1 - i))).filter(d => fullDay(d, goalsOn(d.date).energy_kcal) && (!since || d.date >= since));
  const eaten = logged.length ? logged.reduce((s, d) => s + dayTotals(d).energy_kcal, 0) / logged.length : 0;
  // Creatine holds water in muscle, so the first month of taking it can look like fast gain.
  const doses = allDays().filter(k => creatineOf(loadDay(k)) > 0), creatineNew = doses.length > 0 && dayNo(t) - dayNo(doses[0]) < 28;
  const advise = trend => weightAdvice({trend, aim: settings.aim, goal: settings.goals.energy_kcal, eaten, days: logged.length, creatineNew, profile}), out = {trend, eaten, advice: advise(trend)};
  // The goal is for usual days. If it's the cheat days that add the weight, the goal isn't what's wrong.
  if (out.advice.kind === 'lower' && cheatFacts().days.length && advise(weightTrend(steadyWeights(true), t, since)).kind !== 'lower') out.advice = {kind: 'cheat'};
  // Never suggests a cut to under the floor.
  if (out.advice.kind === 'lower' && out.advice.to < myFloor()) out.advice = {kind: 'fast'};
  return out;
}
/** Changing the goal restarts the trend, so the next suggestion judges the new goal only. */
/** What the last 7 finished days held, for "How you're going". */
function goingFacts() {
  const t = today(), keys = span(shift(t, -1), 7), mine = training.list.filter(w => isDone(w) && keys.includes(dayKey(new Date(w.start))));
  const full = keys.filter(k => fullDay(loadDay(k), goalsOn(k).energy_kcal)), pro = full.filter(k => { const g = shownGoals(k).protein_g; return g && dayTotals(loadDay(k)).protein_g >= goalRange('protein_g', g).lo; });
  const older = allDays().some(k => k < keys[0]) || training.list.some(w => dayKey(new Date(w.start)) < keys[0]);
  return {gym: mine.filter(w => !w.sport).length, sport: mine.filter(w => w.sport).length, logged: keys.filter(k => isLogged(loadDay(k))).length, fullDays: full.length, proteinDays: pro.length,
    records: mine.reduce((s, w) => s + (w.records || []).length, 0), first: !older, aim: settings.aim, trend: settings.weight ? weightTrend(steadyWeights(), t, settings.goalSince) : null,
    low: !!lowKind(), underFloor: !!settings.goals.energy_kcal && settings.goals.energy_kcal < myFloor(), lowOk: settings.lowOk === settings.goals.energy_kcal, planned: training.list.some(w => w.planned && w.start > Date.now())};
}
/** The Monday that began this week. */
const thisMonday = () => shift(today(), -((keyDate(today()).getDay() + 6) % 7));
/** The card shows once a week, on Monday or the first open after, once there are a few days to speak of. */
function goingDue() {
  if ((settings.goingSeen || '') >= thisMonday()) return false;
  const from = shift(today(), -3);
  return allDays().some(k => k <= from && isLogged(loadDay(k))) || training.list.some(w => isDone(w) && dayKey(new Date(w.start)) <= from);
}
/** Moves an entry to another day. */
function moveMeal(from, id, to) {
  const m = loadDay(from).meals.find(x => x.id === id);
  if (!m || to === from || to > today()) return;
  editDay(to, d => d.meals.push({...JSON.parse(JSON.stringify(m)), edited: Date.now()}));
  editDay(from, d => { d.meals = d.meals.filter(x => x.id !== id); });
}

const setCalories = kcal => saveSettings({goals: fitMacros(settings.goals, kcal), goalSince: today()});

/* ---------- starting up ---------- */
if (plan && plan.status === 'working') savePlan({...plan, status: 'failed', error: 'Interrupted before it finished.'});
// Anything left half-done by the app being closed becomes retryable, never silently re-billed.
for (const k of allDays().slice(-3)) {
  if (loadDay(k).meals.some(m => m.status === 'working')) editDay(k, d => d.meals.forEach(m => { if (m.status === 'working') { m.status = m.items ? 'done' : 'failed'; m.error = 'Interrupted before it finished.'; } }));
}
for (const k of allDays().slice(-3)) if ((loadDay(k).review || {}).status === 'working') editDay(k, d => { d.review.status = d.review.verdict ? 'done' : 'failed'; d.review.error = 'Interrupted before it finished.'; });
syncHealth();
