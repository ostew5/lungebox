'use strict';
/* Backing up, and moving to another copy of the app: one file with every entry, photo and saved chat. Bringing one in adds what's missing, keeps the newer
   version of anything that is in both, and never removes an entry. AI keys are never in it. */

/** The photos anything saved here still shows. Ids are the only 36-character strings of this shape. */
const photosIn = (...x) => [...new Set((JSON.stringify(x) || '').match(/"[a-f0-9]{8}-[a-f0-9-]{27}"/g) || [])].map(p => p.slice(1, -1));
const savedPhotos = () => photosIn(allDays().map(k => loadDay(k).meals), training.list, gear.list, gear.pending, plan);
function exportAll() {
  const before = readJson('before-gear', null);
  const data = {app: 'lungebox', version: 3, goals: settings.goals, settings, profile, body, sleep: {nights: sleepLog.nights, auto: sleepLog.auto, skip: sleepLog.skip}, workouts: training.list, hidden: training.hidden || [], routines: routines.list, exercises: custom.list,
    gear: {since: gear.since, gyms: gear.gyms, list: gear.list, pending: gear.pending}, ...(before ? {before} : {}), asks: asks.list, days: allDays().map(loadDay)};
  Native.backup(`Lungebox backup ${today()}.zip`, JSON.stringify(data), JSON.stringify(photosIn(data).filter(p => Native.hasPhoto(p))));
}
const exportXlsx = () => Native.exportFile(`lungebox-${today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toBase64(makeXlsx(tables())));
const validItem = i => i && typeof i.quantity === 'number' && i.per_basis && typeof i.per_basis === 'object';
const webLink = l => !!l && typeof l.url === 'string' && /^https?:\/\//i.test(l.url);
/** A meal from a file: foods get a name, and only web links are kept. */
const tidyMeal = m => ({...m, photos: Array.isArray(m.photos) ? m.photos : [], ...(m.items ? {items: m.items.map(({link, ...i}) => ({...i, name: i.name || 'Food', ...(webLink(link) ? {link} : {})}))} : {}),
  ...(m.story ? {story: {...m.story, links: (Array.isArray(m.story.links) ? m.story.links : []).filter(webLink), queries: m.story.queries || [], photos_show: m.story.photos_show || []}} : {})});
const goalEntry = x => !!x && isDay(x.date) && !!x.goals && typeof x.goals === 'object';
/** Nothing logged, built or set here yet. What the phone's health app shares doesn't count. */
const nothingHere = () => !training.list.some(w => w.from !== 'phone') && !gear.list.length && !routines.list.length && !Object.keys(body.days).length && !Object.values(sleepLog.nights).some(n => n.by === 'you') && !Object.values(settings.goals).some(Boolean) && !allDays().some(k => loadDay(k).meals.length || creatineOf(loadDay(k)) || isCheat(k));
/** Settings from a backup, on a new install. Keys are never in one. Anything of the wrong shape is left out. */
function restoreSettings(from) {
  const fits = (k, v) => k !== 'notice' && (!(k in DEFAULTS) || DEFAULTS[k] === null || (v !== null && typeof v === typeof DEFAULTS[k] && Array.isArray(v) === Array.isArray(DEFAULTS[k])));
  const next = Object.fromEntries(Object.entries(from).filter(([k, v]) => fits(k, v)));
  if (next.goalLog) next.goalLog = next.goalLog.filter(goalEntry);
  // A server's address has to pass the same checks as one typed in.
  if (next.endpoints) next.endpoints = Object.fromEntries(Object.entries(next.endpoints).filter(([, e]) => e && (!e.url || !checkUrl(String(e.url)).error)));
  settings = {...settings, ...next};
  Native.write('settings', JSON.stringify(settings));
}
/** Settings a person picks, that mean the same in another copy of the app. Not the AI service, which needs a key that isn't in the file. */
const NOT_MOVED = ['notice', 'edits', 'goals', 'goalLog', 'goalSince', 'model', 'endpoint', 'endpoints', 'rapid', 'review', 'setupDone', 'aiCardOff', 'rpeSaid', 'sleepStep', 'sleepSince', 'sleepCardOff', 'recRead', 'recRule'];
const isChoice = (k, v) => k in DEFAULTS && !NOT_MOVED.includes(k) && v !== null && typeof v === typeof DEFAULTS[k] && Array.isArray(v) === Array.isArray(DEFAULTS[k]);
/** When something was last changed, 0 if it isn't known. A time still to come is from a clock that was wrong, so it can't make an entry win. */
const at1 = v => (storedNum(v) > Date.now() + 86400000 ? 0 : storedNum(v) || 0), changedAt = x => at1(x.edited), editedAt = k => at1((settings.edits || {})[k]);
/** Files from 2.30 on say when things changed. In an older one nothing does, so it only ever adds. */
const kept = data => data.version >= 3;
/** Should the file's version replace the one here? Where neither says when it changed, both are from before 2.30, and the file's is taken: it comes from the copy being moved from. */
const wins = (data, file, here) => kept(data) && !sameEntry(file, here) && (changedAt(file) > changedAt(here) || (!changedAt(file) && !changedAt(here)));
/** What a backup has set differently from here, where it isn't known which is newer. Null if there's nothing to offer. */
function otherSettings(text) {
  let data;
  try { data = JSON.parse(text); } catch (e) { return null; }
  if (!isObj(data) || !Array.isArray(data.days) || !isObj(data.settings)) return null;
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const set = Object.fromEntries(Object.entries(data.settings).filter(([k, v]) => isChoice(k, v) && !same(v, settings[k]) && !(kept(data) && editedAt(k) > 0)));
  const goals = tidyGoals(data.settings.goals || data.goals), order = o => Object.entries(o).sort(([a], [b]) => a.localeCompare(b));
  const next = {...set, ...(Object.keys(goals).length && !same(order(goals), order(settings.goals)) && !(kept(data) && editedAt('goals') > 0) ? {goals} : {})}, who = isObj(data.profile) && data.profile.age && !sameEntry(data.profile, profile || {}) && !(kept(data) && profile && changedAt(profile) > 0) ? data.profile : null;
  return Object.keys(next).length || who ? {settings: next, profile: who} : null;
}
/** Goals a backup had for days before any this install knows about. */
function restoreGoals(log) {
  const have = settings.goalLog || [], first = [...have.map(x => x.date), ...allDays().slice(0, 1), today()].sort()[0], older = log.filter(x => goalEntry(x) && x.date < first);
  if (!older.length) return false;
  // Without a history of its own, today's goals must still take over where the older ones end.
  const now = !have.length && Object.values(settings.goals).some(Boolean) ? [{date: first, goals: settings.goals}] : [];
  settings = {...settings, goalLog: [...older, ...now, ...have].sort((a, b) => a.date.localeCompare(b.date))};
  Native.write('settings', JSON.stringify(settings));
  return true;
}
const listed = l => (l.length > 1 ? `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}` : l[0]);
/** Brings a backup in. came: ids of the photos that arrived with it. Returns what happened, in words. */
function restore(text, came = []) {
  const drop = ids => { const used = new Set(savedPhotos()); for (const p of ids) if (!used.has(p)) Native.deletePhoto(p); };
  let data;
  try { data = JSON.parse(text); } catch (e) { drop(came); return "That file isn't a Lungebox backup."; }
  if (!data || !Array.isArray(data.days)) { drop(came); return "That file isn't a Lungebox export."; }
  const blank = nothingHere(), before = {settings: JSON.stringify(settings), profile: JSON.stringify(profile), workouts: training.list.length, routines: routines.list.length, gear: gear.list.length, exercises: custom.list.length};
  const list = l => (Array.isArray(l) ? l : []), here = ids => list(ids).filter(p => typeof p === 'string' && Native.hasPhoto(p)), left = []; // left: photos of versions that were replaced
  let added = 0, creatine = 0, cheats = 0, newer = 0, olderGoals = false;
  /** The file's version, ready to take the place of the one here. If neither says when it changed, the photos of both are kept. */
  const over = (file, mine) => { const extra = changedAt(file) ? [] : list(mine.photos).filter(p => !list(file.photos).includes(p)); return extra.length ? {...file, photos: [...list(file.photos), ...extra]} : file; };
  const replaced = (file, mine) => { newer++; left.push(...photosIn(mine).filter(p => !photosIn(file).includes(p))); return file; };

  // Food. An entry may have been moved to another day in one of the copies, so it's looked for everywhere, unless its id was used twice.
  const home = new Map(), twice = new Set(), seen = new Set();
  for (const k of allDays()) for (const m of loadDay(k).meals) { if (home.has(m.id)) twice.add(m.id); home.set(m.id, k); }
  for (const d of data.days) if (isObj(d)) for (const m of list(d.meals)) if (isObj(m)) { if (seen.has(m.id)) twice.add(m.id); seen.add(m.id); }
  for (const d of data.days) {
    if (!isObj(d) || !isDay(d.date) || !Array.isArray(d.meals)) continue;
    const theirs = d.meals.filter(m => m && m.id && typeof m.time === 'string' && /^\d\d:\d\d$/.test(m.time) && (!m.items || (Array.isArray(m.items) && m.items.every(validItem))))
      .map(m => ({...tidyMeal(m), note: m.note || '', photos: here(tidyMeal(m).photos), status: m.items ? 'done' : 'failed'}));
    tidyDay(d.date, {meals: theirs}); // the same care as a day read from the phone
    const now = loadDay(d.date), fresh = [];
    for (const m of theirs) {
      const day = now.meals.some(x => x.id === m.id) ? d.date : twice.has(m.id) ? null : home.get(m.id), mine = day && loadDay(day).meals.find(x => x.id === m.id);
      if (!mine) { fresh.push(m); continue; }
      const file = over(m, mine), moved = day !== d.date;
      if (!wins(data, file, mine) && !(moved && kept(data) && changedAt(m) > changedAt(mine))) continue;
      if (!changedAt(file) && mine.items && !file.items) continue; // one that was read beats one that wasn't
      replaced(file, mine);
      if (moved) { editDay(day, x => { x.meals = x.meals.filter(y => y.id !== m.id); }, true); editDay(d.date, x => x.meals.push(file), true); }
      else editDay(day, x => { x.meals = x.meals.map(y => (y.id === m.id ? file : y)); }, true);
    }
    if (fresh.length) { editDay(d.date, x => x.meals.push(...fresh), true); added += fresh.length; }
    const dose = storedNum(d.creatine), had = creatineOf(loadDay(d.date)), said = at1(d.creatineEdited), mine = at1(now.creatineEdited);
    if (dose !== null && (dose > 0 && !had && !mine || kept(data) && said > mine && dose !== now.creatine)) { editDay(d.date, x => { x.creatine = dose; if (said) x.creatineEdited = said; }, true); creatine++; }
    const saidCheat = at1(d.cheatEdited), cheat = d.cheat === true;
    if (cheat !== isCheat(d.date) && saidCheat > at1(loadDay(d.date).cheatEdited)) { editDay(d.date, x => { if (cheat) x.cheat = true; else delete x.cheat; x.cheatEdited = saidCheat; }, true); cheats++; }
    if (kept(data) && isObj(d.review) && d.review.status === 'done' && (!isObj(now.review) || at1(d.review.at) > at1(now.review.at))) editDay(d.date, x => { x.review = d.review; }, true);
    if (kept(data) && isObj(d.shown) && !now.shown && d.date < today()) editDay(d.date, x => { x.shown = tidyGoals(d.shown); }, true);
  }

  // Check-ins. One day is one record, so what only one side has is kept from both.
  let kilos = 0;
  const bodyDays = isObj(data.body) && isObj(data.body.days) ? data.body.days : Object.fromEntries(Object.entries(isObj(data.weight) ? data.weight : {}).map(([k, kg]) => [k, {kg}])), days = {...body.days}, skip = {...body.skip};
  for (const [k, v] of Object.entries(bodyDays)) {
    if (!isDay(k) || !isObj(v) || !(v.kg === undefined || okWeight(v.kg))) continue;
    const {sleep: typed, ...file} = tidyBody({days: {[k]: v}}).days[k] || {}, mine = days[k], said = x => at1(x.edited || x.at);
    if (!Object.keys(file).some(x => x !== 'at' && x !== 'edited')) continue;
    if (!mine) { days[k] = file; kilos++; continue; }
    if (!kept(data)) continue;
    const both = said(file) >= said(mine) ? {...mine, ...file} : {...file, ...mine};
    if (!sameEntry(both, mine)) { days[k] = both; newer++; }
  }
  if (kept(data)) for (const k of Object.keys(isObj(data.body) && isObj(data.body.skip) ? data.body.skip : {})) if (isDay(k) && !days[k]) skip[k] = 1;
  if (JSON.stringify([days, skip]) !== JSON.stringify([body.days, body.skip])) { body = {days, skip}; Native.write('body', JSON.stringify(body)); }

  // Sleep. Older backups keep the hours in the check-in.
  const log = isObj(data.sleep) ? data.sleep : {}, nights = {...tidyNights(Object.fromEntries(Object.entries(bodyDays).filter(([, v]) => isObj(v)).map(([k, v]) => [k, {h: v.sleep, by: 'you'}]))), ...tidyNights(log.nights)}, missing = Object.keys(nights).filter(k => !sleepLog.nights[k] && !sleepLog.skip[k]);
  saveSleep({auto: {...tidyNights(log.auto), ...sleepLog.auto}, skip: {...Object.fromEntries(Object.keys(isObj(log.skip) ? log.skip : {}).filter(k => isDay(k) && !sleepLog.nights[k]).map(k => [k, 1])), ...sleepLog.skip}});
  if (missing.length) saveSleep({nights: {...Object.fromEntries(missing.map(k => [k, nights[k]])), ...sleepLog.nights}});
  const worth = n => (n.by === 'you' ? 2 : 0) + (n.sound ? 1 : 0), swapped = {}, found = {};
  for (const [k, n] of Object.entries(nights)) {
    const mine = sleepLog.nights[k], file = mine && mine.sound && !n.sound ? {...n, sound: mine.sound} : n;
    if (!mine || missing.includes(k) || !wins(data, file, mine) || (!changedAt(file) && worth(file) < worth(mine))) continue;
    swapped[k] = file; newer++;
    if (mine.by !== 'you' && file.by === 'you' && !sleepLog.auto[k]) found[k] = mine;
  }
  if (Object.keys(swapped).length) saveSleep({nights: {...sleepLog.nights, ...swapped}, auto: {...sleepLog.auto, ...found}});

  // Training
  const fresh = (now, more) => list(more).filter(x => x && named(x.name) && !now.some(y => (x.id ? y.id === x.id : y.name === x.name)));
  /** The list with the file's newer versions in it. */
  const update = (now, more, ready = x => x) => { const by = new Map(list(more).filter(x => isObj(x) && x.id && named(x.name)).map(x => [x.id, x])); return now.map(mine => { const x = by.get(mine.id), file = x && ready({...x, name: named(x.name)}, mine); return file && wins(data, file, mine) ? replaced(file, mine) : mine; }); };
  if (isObj(data.gear) && Array.isArray(data.gear.list)) {
    const g = data.gear, pic = (p, mine) => (p && here([p]).length ? p : mine || null), sound = x => x.start && x.kind;
    const ready = (x, mine = {}) => ({...x, photo: pic(x.photo, mine.photo), ...(x.whole || mine.whole ? {whole: pic(x.whole, mine.whole)} : {})});
    // Renamed in the other copy: the name is carried through what only this one has.
    for (const x of update(gear.list, g.list.filter(x => x && sound(x)), ready)) {
      const mine = gear.list.find(y => y.id === x.id);
      if (x === mine) continue;
      const file = x.name !== mine.name && gearOf(x.name) ? {...x, name: mine.name} : x;
      if (file.name !== mine.name) renameEverywhere(mine.name, file.name, true);
      saveGear({list: gear.list.map(y => (y.id === x.id ? file : y))}, true);
    }
    const more = fresh(gear.list, g.list).filter(x => sound(x) && !gearOf(x.name)).map(x => ready(x));
    const waits = list(g.pending).filter(p => isObj(p) && p.id && !gear.pending.some(y => y.id === p.id)).map(p => ({...p, photos: here(p.photos), ...(p.whole ? {whole: pic(p.whole)} : {}), live: false, ...(p.status === 'working' ? {status: 'typed', error: 'Interrupted before it finished.'} : {})})).filter(p => p.photos.length || p.note || p.read);
    saveGear({since: Math.min(gear.since, storedNum(g.since) || gear.since), gyms: [...update(gear.gyms, g.gyms), ...fresh(gear.gyms, g.gyms)], list: [...gear.list, ...more], pending: [...gear.pending, ...waits]}, true);
  }
  // Routines from before the equipment list name exercises you haven't added, so they stay out.
  if (data.gear) {
    const theirs = list(data.routines).filter(isObj).map(tidyShape).filter(r => Array.isArray(r.blocks)), next = [...update(routines.list, theirs), ...fresh(routines.list, theirs)];
    if (JSON.stringify(next) !== JSON.stringify(routines.list)) saveRoutines(next, true);
  }
  fresh(custom.list, data.exercises).forEach(addExercise);
  const theirs = tidyWorkouts(list(data.workouts).filter(w => w && w.id && isFinite(w.start) && isFinite(w.end)).map(w => (Array.isArray(w.photos) ? {...w, photos: here(w.photos)} : w)));
  const mine = new Map(training.list.map(w => [w.id, w])), more = theirs.filter(w => !mine.has(w.id)), better = new Map();
  for (const w of theirs) { const old = mine.get(w.id), file = old && over(w, old); if (old && wins(data, file, old) && !(!changedAt(file) && hasSets(old) && !hasSets(file))) better.set(w.id, replaced(file, old)); }
  if (more.length || better.size) {
    saveTraining(mergeWorkouts(training.list.map(w => better.get(w.id) || w), more).sort((a, b) => a.start - b.start), true);
    if (better.size) rerecord(Math.min(...[...better.values()].map(w => w.start)));
    relearn();
  }
  const gone = list(data.hidden).filter(id => typeof id === 'string' && !(training.hidden || []).includes(id) && !training.list.some(w => w.id === id || w.phone === id));
  if (gone.length) { training = {...training, hidden: [...(training.hidden || []), ...gone]}; Native.write('workouts', JSON.stringify(training)); }
  if (isObj(data.before) && !readJson('before-gear', null)) Native.write('before-gear', JSON.stringify(data.before));

  // Saved questions and answers. The newest 20 are kept, as always.
  const chats = list(data.asks).filter(a => isObj(a) && a.id && typeof a.q === 'string' && a.status === 'done' && !asks.list.some(x => x.id === a.id));
  if (chats.length) saveAsks([...asks.list, ...chats].sort((a, b) => at1(a.at) - at1(b.at)));

  // Goals, choices and details about you
  const from = isObj(data.settings) ? data.settings : {}, marks = isObj(from.edits) ? from.edits : {};
  if (blank) restoreSettings({...from, ...(data.goals && !from.goals ? {goals: data.goals} : {})});
  else {
    const goals = tidyGoals(from.goals || data.goals), later = k => kept(data) && at1(marks[k]) > editedAt(k);
    olderGoals = restoreGoals(list(from.goalLog));
    const next = Object.fromEntries(Object.entries(from).filter(([k, v]) => isChoice(k, v) && later(k) && JSON.stringify(v) !== JSON.stringify(settings[k])));
    if (Object.keys(goals).length && later('goals') && JSON.stringify(inOrder(goals)) !== JSON.stringify(inOrder(settings.goals))) {
      const theirs = list(from.goalLog).filter(goalEntry), dates = new Set(theirs.map(x => x.date));
      Object.assign(next, {goals, ...(isDay(from.goalSince) ? {goalSince: from.goalSince} : {})});
      if (theirs.length) next.goalLog = [...(settings.goalLog || []).filter(x => !dates.has(x.date) && x.date < theirs[theirs.length - 1].date), ...theirs].sort((a, b) => a.date.localeCompare(b.date));
    }
    if (Object.keys(next).length) {
      if (next.goals) keepShownGoals();
      settings = {...settings, ...next, edits: {...settings.edits, ...Object.fromEntries(Object.keys(next).filter(k => marks[k]).map(k => [k, at1(marks[k])]))}};
      Native.write('settings', JSON.stringify(settings)); olderGoals = false;
    }
  }
  if (isObj(data.profile)) {
    if (blank || (kept(data) && profile && changedAt(data.profile) > changedAt(profile) && !sameEntry(data.profile, profile))) { profile = data.profile; Native.write('profile', JSON.stringify(profile)); }
    else if (!(profile && profile.age)) saveProfile({...data.profile, approx: true});
  }
  if (data.goals && !Object.values(settings.goals).some(Boolean)) saveSettings({goals: tidyGoals(data.goals)});
  const lost = kept(data) ? photosIn(data).filter(p => !Native.hasPhoto(p)).length : 0;
  drop([...came, ...left]);
  tellPlatform(); redraw();

  const count = (n, one, many = `${one}s`) => n > 0 && `${n} ${n === 1 ? one : many}`, used = new Set(savedPhotos());
  const main = [count(added, 'entry', 'entries'), count(kilos, 'check-in')].filter(Boolean);
  const also = [count(training.list.length - before.workouts, 'workout'), count(routines.list.length - before.routines, 'routine'), count(gear.list.length - before.gear, 'exercise in My exercises', 'exercises in My exercises'), count(custom.list.length - before.exercises, 'older exercise'),
    count(missing.length, 'night of sleep', 'nights of sleep'), count(creatine, 'day of creatine', 'days of creatine'), count(cheats, 'cheat day'), count(came.filter(p => used.has(p)).length, 'photo'), count(chats.length, 'saved chat'),
    JSON.stringify(settings) !== before.settings && (olderGoals ? 'your older goals' : 'your settings'), JSON.stringify(profile) !== before.profile && 'your profile'].filter(Boolean);
  const swaps = newer > 0 && `${newer} ${newer === 1 ? 'entry' : 'entries'} here ${newer === 1 ? 'was' : 'were'} older, so ${newer === 1 ? 'it was' : 'they were'} brought up to date.`;
  const absent = lost ? ` ${lost === 1 ? "1 photo wasn't" : `${lost} photos weren't`} in the file.` : '';
  if (!main.length && !also.length) return (swaps ? `Restored the newest versions. ${swaps}` : 'Everything in that file is already here.') + absent;
  return `${main.length ? `Restored ${listed(main)}.${also.length ? ` Also ${listed(also)}.` : ''}` : `Restored ${listed(also)}.`}${swaps ? ` ${swaps}` : ''}${absent}`;
}
