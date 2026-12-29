'use strict';
/* Sport and other sessions, joined to the diary: saving them, fuelling hard days, and noticing when an active person is eating far too little.
   A session is a workout with no sets: {..., type: 'sport', from: 'forkcast', blocks: [], sport: {kind, effort}, phone (id of the phone's copy)} */
const isDone = w => w.start <= Date.now();
const minutesOf = w => Math.round((w.end - w.start) / 60000);
const sessionsOn = k => training.list.filter(w => dayKey(new Date(w.start)) === k);
const kgNow = () => (lastBody('kg') || {}).v || (profile || {}).weight;
function sportTitle(kind, name) {
  const n = (name || '').trim(), k = SPORT_KINDS.find(x => x.id === kind) || SPORT_KINDS.find(x => x.id === 'other');
  if (kind === 'match') return n ? `${n} match` : 'Match';
  if (kind === 'field') return n ? `${n} training` : 'Field session';
  return (kind === 'class' || kind === 'other') && n ? n : kind === 'other' ? 'Session' : k.name;
}
/** A typed activity as a session to start from: {kind, name}. A null name leaves the usual one. */
function sportGuess(text) {
  const t = String(text || '').trim(), kind = (/\b(match|game)\b/i.test(t) && 'match') || (/\b(training|practice)\b/i.test(t) && 'field') || (/\b(class|yoga|pilates|spin)\b/i.test(t) && 'class') || (/\b(run|running|jog)\b/i.test(t) && 'run') || (/\b(walk|walking)\b/i.test(t) && 'walk') || (/\b(ride|riding|cycling|bike)\b/i.test(t) && 'ride') || (/\bswim(ming)?\b/i.test(t) && 'swim') || 'other';
  const name = kind === 'match' || kind === 'field' ? t.replace(/\b(match|game|training|practice)\b/gi, '').trim() : kind === 'class' || kind === 'other' ? t : '';
  return {kind, name: name ? name[0].toUpperCase() + name.slice(1) : null};
}
/** Saves a new or edited session. If the phone already brought the same one in, the two become one. d = {id, kind, effort, start, mins, name, note} */
function saveSession(d) {
  const old = training.list.find(w => w.id === d.id), name = d.kind === 'match' || d.kind === 'field' ? (d.name || '').trim() : d.name;
  const w = {...(old || {}), id: old ? old.id : uid(), start: d.start, end: d.start + d.mins * 60000, title: sportTitle(d.kind, name), type: 'sport', from: 'forkcast', blocks: [], note: d.note ?? ((old || {}).note || ''), sport: {kind: d.kind, effort: d.effort, ...(name ? {name: name.trim()} : {})}, timed: true};
  // The phone's copy: the one picked on screen, else one at the same time.
  const twin = !w.phone && training.list.find(x => x.from === 'phone' && (x.id === d.phone || sameSession(w, x)));
  if (twin) { w.phone = twin.id; if ((twin.photos || []).length) w.photos = [...(w.photos || []), ...twin.photos]; }
  saveTraining([...training.list.filter(x => x.id !== w.id && !(twin && x.id === twin.id)), w].sort((a, b) => a.start - b.start));
  if (name && (d.kind === 'match' || d.kind === 'field') && profile && !profile.sportName) saveProfile({...profile, sportName: name});
  return w.id;
}
/** Moves a finished workout or session. */
function setTimes(id, start, mins) {
  const old = training.list.find(w => w.id === id);
  if (!old) return;
  const moved = {...old, start, end: start + mins * 60000, timed: true, ...(old.from === 'forkcast' && start < gear.since ? {learn: true} : {})};
  delete moved.untimed;
  saveTraining(training.list.map(w => (w.id === id ? moved : w)).sort((a, b) => a.start - b.start));
  rerecord(Math.min(old.start, start));
  relearn();
}

/** When to suppose an untimed session was: just finished, or before a workout it would otherwise overlap. {start, before: that workout} */
function likelyStart(mins, list = training.list, now = Date.now()) {
  let start = now - mins * 60000, before = null;
  for (const w of [...list].sort((a, b) => b.start - a.start)) if (w.start < start + mins * 60000 && w.end > start) { before = w; start = w.start - mins * 60000; }
  return {start, before};
}

/* ---------- fuel follows training ---------- */
const sportList = k => sessionsOn(k).filter(w => w.sport).map(w => ({kind: w.sport.kind, effort: w.sport.effort, mins: minutesOf(w), title: w.title}));
/** Extra energy for a day with a hard session, logged or planned: {kcal, what}. */
const fuelFor = k => (settings.fuel === false ? {kcal: 0, what: ''} : fuelBoost(sportList(k), {...profile, weight: kgNow()}, settings.aim, goalsOn(k).energy_kcal));
/** The goals of that day with its training on top, before any carry-over. */
function fuelledGoals(k) {
  const g = goalsOn(k), {kcal} = g.energy_kcal ? fuelFor(k) : {kcal: 0};
  return kcal ? {...g, energy_kcal: g.energy_kcal + kcal, ...(g.carbs_g ? {carbs_g: g.carbs_g + Math.round(kcal * 0.8 / 4)} : {}), ...(g.fat_g ? {fat_g: g.fat_g + Math.round(kcal * 0.2 / 9)} : {})} : g;
}
/** Roughly what a day's finished training used. Lifting at 3.5 MET. */
const trainedKcal = k => sessionsOn(k).filter(isDone).reduce((t, w) => t + (w.sport ? sportKcal(w.sport.kind, w.sport.effort, kgNow() || 70, minutesOf(w)) : netKcal(3.5, kgNow() || 70, Math.min(150, minutesOf(w)))), 0);
/** CHOICE: a hard day is a hard or all out session, or 12 or more working sets. */
const hardOn = k => sessionsOn(k).some(w => (w.sport ? w.sport.effort === 'hard' || w.sport.effort === 'allout' : flatSets(w).filter(s => !s.warm).length >= 12));

/* ---------- eating far under what training needs ---------- */
/** True after 4 fully logged days in a row with energy availability under 30 kcal per kg of lean mass (IOC consensus, see body.js), for someone who trains. */
function lowFuel() {
  const p = {...profile, weight: kgNow(), fat: (lastBody('fat') || {}).v || (profile || {}).fat}, t = today();
  if (!p.weight || (settings.lowFuelSeen && dayNo(t) - dayNo(settings.lowFuelSeen) < 28)) return false;
  const active = (p.sessions || 0) + (p.sport || 0) >= 3 || training.list.filter(w => isDone(w) && w.start > Date.now() - 7 * 86400000).length >= 3;
  return active && [1, 2, 3, 4].every(ago => { const k = shift(t, -ago), d = loadDay(k); return looksWhole(d) && dayTotals(d).energy_kcal - trainedKcal(k) < 30 * leanKg(p); });
}
