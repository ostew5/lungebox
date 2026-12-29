'use strict';
/* "What should I do next?" Fills out the rest of a session from your own equipment. Plain rules, no AI.
   It looks for muscles short of their weekly sets, stays with what today's session is about, leaves out muscles trained yesterday,
   and leans towards exercises you usually do together. */
const WEEK_SETS = 10, TODAY_MOST = 9, EACH = 3; // 10 hard sets a week for each muscle is the research. CHOICE: the most sets for one muscle in a day, and sets per exercise
const FAMILY = {Chest: 'push', Shoulders: 'push', Triceps: 'push', Lats: 'pull', 'Upper back': 'pull', Traps: 'pull', Biceps: 'pull', Forearms: 'pull', Quads: 'legs', Hamstrings: 'legs', Glutes: 'legs', Adductors: 'legs', Calves: 'legs', 'Lower back': 'legs', Core: 'core'};
const FAMILY_NAME = {push: 'pushing', pull: 'pulling', legs: 'legs', core: 'core'};
const setSecs = b => ((b && restOf(b)) || settings.rest || 90) + 40;
/** Minutes you usually train for, from your last 10 workouts. */
function usualMinutes() { const m = tracked().filter(w => w.from === 'forkcast' && !w.sport).slice(-10).map(w => (w.end - w.start) / 60000).filter(x => x >= 15 && x <= 240).sort((a, b) => a - b); return m.length >= 3 ? Math.round(m[Math.floor(m.length / 2)] / 5) * 5 : 60; }
/** Returns {finish, items: [{name, sets, why, mins}], gaps, focus, minutes, mins}. minutes = time left, or null to work it out. */
function planNext(minutes = null) {
  const now = Date.now(), D = 86400000, blocks = active ? active.blocks : [], here = gymNow(), list = tracked();
  const finish = blocks.map(b => ({name: b.ex, sets: b.sets.filter(s => !s.done && s.type !== 'warmup').length, b})).filter(x => x.sets), todo = finish.reduce((t, x) => t + x.sets * setSecs(x.b), 0) / 60;
  const time = minutes === null ? Math.max(0, usualMinutes() - (active ? (now - active.start) / 60000 : 0)) : minutes;
  const count = muscleSets([...list, {start: now, end: now, from: 'forkcast', blocks: blocks.map(b => ({...b, sets: b.sets.map(s => ({...s, reps: s.reps || 1}))}))}], now - 7 * D, now + 1, findExercise);
  const todaySets = muscleSets([{start: now, end: now, from: 'forkcast', blocks: blocks.map(b => ({...b, sets: b.sets.map(s => ({...s, reps: s.reps || 1}))}))}], 0, now + 1, findExercise), before = dayKey(new Date(now)), last = {};
  for (const w of list) for (const b of blocksOf(w)) { const m = findExercise(b.ex).muscle; last[m] = Math.max(last[m] || 0, w.start); }
  const daysOff = m => (last[m] ? Math.round((keyDate(before) - keyDate(dayKey(new Date(last[m])))) / D) : 99), need = m => Math.max(0, WEEK_SETS - (count[m] || 0)) / WEEK_SETS;
  const cand = allExercises().filter(e => FAMILY[e.muscle] && (e.kind === 'w' || e.kind === 'b' || e.kind === 't') && (!e.gear.gym || !here || e.gear.gym === here) && !blocks.some(b => b.ex === e.name || (e.gear.type && gearOf(b.ex) && gearOf(b.ex).type === e.gear.type)));
  const fam = {}; blocks.forEach(b => { const f = FAMILY[findExercise(b.ex).muscle]; if (f && f !== 'core') fam[f] = (fam[f] || 0) + 1; });
  // With nothing logged yet, the session goes to whichever group has waited longest and is furthest behind.
  if (!Object.keys(fam).length) { const pts = f => { const ms = Object.keys(FAMILY).filter(m => FAMILY[m] === f && cand.some(e => e.muscle === m)); return ms.length ? ms.reduce((t, m) => t + need(m) * (daysOff(m) < 2 ? 0.2 : Math.min(1.5, 0.7 + daysOff(m) / 10)), 0) / ms.length : -1; }, top = ['push', 'pull', 'legs'].map(f => [f, pts(f)]).sort((a, b) => b[1] - a[1])[0]; if (top[1] > 0) fam[top[0]] = 1; }
  const mine = blocks.map(b => b.ex), seen = list.map(w => new Set(blocksOf(w).map(b => b.ex))).filter(s => mine.some(n => s.has(n)));
  const together = n => (seen.length >= 3 ? seen.filter(s => s.has(n)).length / seen.length : 0);
  const items = [], types = new Set();
  let left = Math.max(0, time - todo) * 60;
  while (items.length < 7) {
    const scored = cand.filter(e => !items.some(i => i.name === e.name) && !(e.gear.type && types.has(e.gear.type))).map(e => {
      const m = e.muscle, f = FAMILY[m], gap = need(m) + 0.25 * e.more.reduce((t, x) => t + (FAMILY[x] ? need(x) : 0), 0) / Math.max(1, e.more.length);
      const v = gap * (fam[f] ? 1 : f === 'core' ? 0.6 : 0.2) * (daysOff(m) === 1 ? 0.25 : 1) * ((todaySets[m] || 0) + EACH > TODAY_MOST ? 0.1 : 1) * (1 + together(e.name)) * (isBig(e.gear) && blocks.length + items.length < 3 ? 1.25 : 1) * (e.used ? 1.1 : 1);
      return {e, v};
    }).sort((a, b) => b.v - a.v || (a.e.name < b.e.name ? -1 : 1));
    const best = scored[0], secs = EACH * setSecs() + 60;
    if (!best || best.v < 0.12 || left < secs * 0.7) break;
    const {e} = best, had = +((count[e.muscle] || 0)).toFixed(1), t = together(e.name);
    items.push({name: e.name, sets: EACH, mins: Math.round(secs / 60), big: isBig(e.gear), on: !!fam[FAMILY[e.muscle]], why: `${e.muscle}: ${had ? `${had} of ${WEEK_SETS} sets this week` : 'nothing yet this week'}${t >= 0.5 ? '. You usually do this one today' : ''}`});
    if (e.gear.type) types.add(e.gear.type);
    count[e.muscle] = (count[e.muscle] || 0) + EACH; todaySets[e.muscle] = (todaySets[e.muscle] || 0) + EACH; for (const x of e.more) { count[x] = (count[x] || 0) + EACH / 2; }
    left -= secs;
  }
  // What today is about comes first, and big lifts before small ones, while you're fresh. Anything else fills the time after.
  items.sort((a, b) => b.on - a.on || b.big - a.big);
  const gaps = Object.keys(FAMILY).filter(m => fam[FAMILY[m]] && need(m) >= 0.8 && daysOff(m) !== 1 && !allExercises().some(e => (e.muscle === m || e.more.includes(m)) && (!e.gear.gym || !here || e.gear.gym === here)));
  return {finish: finish.map(({name, sets}) => ({name, sets})), items, gaps, focus: Object.keys(fam), minutes: Math.round(time), mins: Math.round(todo + items.reduce((t, i) => t + i.mins, 0))};
}
/** Adds them to the workout in progress. */
function addNext(items) { saveActive({...active, blocks: [...active.blocks, ...items.map(i => newBlock(i.name))]}); }
