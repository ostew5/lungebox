'use strict';
/* A short summary for home screen widgets, sent whenever it changes. Widgets draw from this alone, so they work while the app is closed. */
/** The routine after the one you did last, in the order you keep them. */
function nextRoutine() {
  const l = routines.list, did = [...training.list].reverse().find(w => w.routine && l.some(r => r.id === w.routine));
  return l.length ? l[did ? (l.findIndex(r => r.id === did.routine) + 1) % l.length : 0] : null;
}
/** What you'd most likely do today: the next routine, or else whichever repeated session you've gone longest without. {name, routine} or null. */
function likelyNext() {
  const r = nextRoutine();
  if (r) return {name: r.name, routine: r};
  const done = training.list.filter(w => isDone(w) && hasSets(w)).slice(-20), by = {};
  // "Evening workout" is the app's own name for one, so two of them needn't be alike.
  for (const w of done) if (w.title && !/^((morning|afternoon|evening) )?workout$/i.test(w.title)) (by[w.title] = by[w.title] || []).push(w);
  const due = Object.values(by).filter(l => l.length > 1).map(l => l[l.length - 1]).sort((a, b) => a.start - b.start)[0], w = due || done[done.length - 1];
  return w ? {name: due ? w.title : 'last workout', routine: {id: null, name: due ? w.title : defaultTitle(), blocks: toRoutine(blocksOf(w))}} : null;
}
function glance() {
  const T = today(), d = loadDay(T), t = dayTotals(d), g = dayGoals(T), b = body.days[T] || {}, last = lastBody('kg'), r = nextRoutine();
  return {date: T, kcal: Math.round(t.energy_kcal), kcalGoal: g.energy_kcal && !goalRange('energy_kcal', g.energy_kcal).low ? Math.round(g.energy_kcal) : 0, protein: Math.round(t.protein_g), proteinGoal: Math.round(g.protein_g || 0),
    // Where on target starts and ends, so a widget words it as the app does.
    kcalLo: g.energy_kcal ? goalRange('energy_kcal', g.energy_kcal).lo : 0, kcalHi: g.energy_kcal ? goalRange('energy_kcal', g.energy_kcal).hi : 0, proteinLo: g.protein_g ? Math.round(goalRange('protein_g', g.protein_g).lo) : 0, kj: !!settings.kj, from: minutes(settings.start), to: minutes(settings.end),
    cheat: !!d.cheat, next: r ? r.name : '', nextId: r ? r.id : '', weight: last ? `${last.v.toFixed(1)} kg` : '', checked: !!b.at, takesCreatine: settings.creatine > 0, creatine: creatineOf(d) > 0};
}
/** Overall rank, 0 for Iron to 5 for Diamond, or null without one. */
const plateRank = () => (typeof overallRank === 'function' ? overallRank() : null);
/** The app icon for what they picked: 'look' is made of the body's look, 'rank' of the rank's metal, and '' is the one the app comes with. The plates always show the rank, and are the usual four until there is one. */
function iconFor(pick, look) {
  const r = plateRank();
  if (!pick) return 'classic_3';
  return `${pick === 'rank' && r !== null ? 'rank' : ['classic', 'pop', 'lava', 'thermal', 'holo'].includes(look) ? look : 'classic'}_${r ?? 3}`;
}
let glanced = '', glanceTimer = 0;
/** Called after every redraw, so it waits for a quiet moment and only speaks up if something changed. */
function tellGlance() {
  if (!EXTRA.widgets && !EXTRA.icon) return;
  clearTimeout(glanceTimer);
  glanceTimer = setTimeout(() => { if (EXTRA.icon) EXTRA.icon.want(iconFor(settings.icon, settings.look)); if (!EXTRA.widgets) return; const s = JSON.stringify(glance()); if (s !== glanced) { glanced = s; EXTRA.widgets.show(s); } }, 300);
}
