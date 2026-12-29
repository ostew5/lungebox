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
  // Saved ahead of time it's a plan, and you're asked afterwards whether it happened.
  if (d.start > Date.now()) w.planned = true; else delete w.planned;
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
  const out = kcal ? {...g, energy_kcal: g.energy_kcal + kcal, ...(g.carbs_g ? {carbs_g: g.carbs_g + Math.round(kcal * 0.8 / 4)} : {}), ...(g.fat_g ? {fat_g: g.fat_g + Math.round(kcal * 0.2 / 9)} : {})} : g;
  return carbDay(k) ? carbForward(out) : out;
}

/* ---------- planned sessions and big days ---------- */
/** Planned sessions whose time has passed, still waiting for "Did you play?". */
const toConfirm = () => training.list.filter(w => w.planned && w.end <= Date.now());
function confirmPlanned(id, effort) {
  saveTraining(training.list.map(w => { if (w.id !== id) return w; const x = {...w, sport: {...w.sport, effort}}; delete x.planned; return x; }));
}
const matchOn = k => sessionsOn(k).some(w => w.sport && w.sport.kind === 'match');
/** A match, or a sport session over 90 minutes. */
const bigSession = k => sessionsOn(k).find(w => w.sport && (w.sport.kind === 'match' || (w.sport.kind !== 'walk' && minutesOf(w) > 90)));
/** A big day, or the day before one that's still planned. */
const carbDay = k => !!(bigSession(k) || (bigSession(shift(k, 1)) || {}).planned);
/* Team sport: 6 to 8 g of carbs per kg on the day before a match and on match day (UEFA expert group statement, Collins et al. 2021,
   Br J Sports Med 55:416; see also Thomas et al. 2016 for events over 90 minutes). */
const CARBS_PER_KG = [6, 8];
/** For someone who plays sport, carbs move up towards 6 g per kg by taking from fat, down to a fifth of calories. Calories don't change. */
function carbForward(g) {
  const kg = kgNow();
  if (!(profile || {}).sport || !kg || !g.carbs_g || !g.fat_g || !g.energy_kcal) return g;
  // Macros that already add up to more than the calories (a very low goal set by hand) are left alone.
  if (4 * (g.protein_g || 0) + 4 * g.carbs_g + 9 * g.fat_g > g.energy_kcal * 1.1) return g;
  const spare = Math.max(0, g.fat_g - g.energy_kcal * 0.2 / 9), add = Math.round(Math.max(0, Math.min(CARBS_PER_KG[0] * kg - g.carbs_g, spare * 9 / 4)));
  return add ? {...g, carbs_g: g.carbs_g + add, fat_g: Math.round(g.fat_g - add * 4 / 9)} : g;
}
/** Roughly what a day's finished training used. Lifting at 3.5 MET. */
const trainedKcal = k => sessionsOn(k).filter(isDone).reduce((t, w) => t + (w.sport ? sportKcal(w.sport.kind, w.sport.effort, kgNow() || 70, minutesOf(w)) : netKcal(3.5, kgNow() || 70, Math.min(150, minutesOf(w)))), 0);
/** CHOICE: a hard day is a hard or all out session, or 12 or more working sets. */
const hardOn = k => sessionsOn(k).some(w => (w.sport ? w.sport.effort === 'hard' || w.sport.effort === 'allout' : flatSets(w).filter(s => !s.warm).length >= 12));

/* ---------- eating far under what training needs ---------- */
/** Eating far under what's needed, going by fully logged days only. {kind, k (the latest such day)} or null.
 *  hard: one very low day with hard training, in the last 2. low: 4 of the last 7 days well under need. long: 7 of the last 14.
 *  Well under need is under 85% of the floor, or for someone who trains, energy availability under 30 kcal per kg of lean mass (IOC, see body.js), and for
 *  someone not losing weight also under 70% of what keeps them steady. Being a little under while losing weight is fine. */
function lowKind() {
  const p = myProfile(), t = today(), floor = myFloor(), plan = startingGoals(p);
  const active = (p.sessions || 0) + (p.sport || 0) >= 3 || training.list.filter(w => isDone(w) && w.start > Date.now() - 7 * 86400000).length >= 3;
  const losing = settings.aim === 'lose' || settings.aim === 'recomp', need = plan && !losing ? plan.maintain * 0.7 : 0;
  const days = [...Array(14)].map((_, i) => { const k = shift(t, -1 - i), d = loadDay(k); return looksWhole(d) ? {k, ago: i + 1, kcal: dayTotals(d).energy_kcal} : null; }).filter(Boolean);
  const low = days.filter(d => d.kcal < Math.max(floor * 0.85, need) || (active && p.weight && d.kcal - trainedKcal(d.k) < 30 * leanKg(p)));
  const seen = settings.lowFuelSeen, since = seen ? dayNo(t) - dayNo(seen) : Infinity;
  const hard = days.find(d => d.ago <= 2 && d.kcal < floor * 0.6 && (hardOn(d.k) || trainedKcal(d.k) >= 300));
  if (hard && (!seen || hard.k >= seen)) return {kind: 'hard', k: hard.k};
  const long = low.length >= 7, week = low.filter(d => d.ago <= 7).length >= 4;
  return (long && since >= 14) || (week && since >= 28) ? {kind: long ? 'long' : 'low', k: low[0].k} : null;
}
const lowFuel = () => !!lowKind();
