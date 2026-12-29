'use strict';
/* A short summary for home screen widgets, sent whenever it changes. Widgets draw from this alone, so they work while the app is closed. */
/** The routine after the one you did last, in the order you keep them. */
function nextRoutine() {
  const l = routines.list, did = [...training.list].reverse().find(w => w.routine && l.some(r => r.id === w.routine));
  return l.length ? l[did ? (l.findIndex(r => r.id === did.routine) + 1) % l.length : 0] : null;
}
function glance() {
  const T = today(), d = loadDay(T), t = dayTotals(d), g = dayGoals(T), b = body.days[T] || {}, last = lastBody('kg'), r = nextRoutine();
  return {date: T, kcal: Math.round(t.energy_kcal), kcalGoal: Math.round(g.energy_kcal || 0), protein: Math.round(t.protein_g), proteinGoal: Math.round(g.protein_g || 0),
    // Where on target starts and ends, so a widget words it as the app does.
    kcalLo: g.energy_kcal ? goalRange('energy_kcal', g.energy_kcal).lo : 0, kcalHi: g.energy_kcal ? goalRange('energy_kcal', g.energy_kcal).hi : 0, proteinLo: g.protein_g ? Math.round(goalRange('protein_g', g.protein_g).lo) : 0, kj: !!settings.kj, from: minutes(settings.start), to: minutes(settings.end),
    next: r ? r.name : '', nextId: r ? r.id : '', weight: last ? `${last.v.toFixed(1)} kg` : '', checked: !!b.at, takesCreatine: settings.creatine > 0, creatine: creatineOf(d) > 0};
}
let glanced = '', glanceTimer = 0;
/** Called after every redraw, so it waits for a quiet moment and only speaks up if something changed. */
function tellGlance() {
  if (!EXTRA.widgets) return;
  clearTimeout(glanceTimer);
  glanceTimer = setTimeout(() => { const s = JSON.stringify(glance()); if (s !== glanced) { glanced = s; EXTRA.widgets.show(s); } }, 300);
}
