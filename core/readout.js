'use strict';
/* What the strength model has learned, read out in plain words. No AI and no randomness: every sentence is picked by the numbers it states, so the
   same workouts, check-ins and settings on the same day always read the same. The model itself is in strength.js, and gym.js joins it to your workouts.

   Two limits decide what may be said:
   - A strong muscle, a lift that suits you and a light machine all look the same in one lift's numbers. So what you can lift, how a muscle has changed and how
     two machines of one kind compare are known well, while the level of a single muscle stays rough however much you train.
   - Everything starts from a typical person. Until your workouts have narrowed a number down, it is called the starting guess. */
const READ = {weeks: 12, narrowed: 0.8, sure: 2, stands: 1.3, minMachine: 3, // CHOICE, all of them
  trend: 0.0042}; // a muscle's own steady trend, a week, which the model's random walk leaves out. Set so that what's said fits simulated lifters over 3 to 26 weeks
const pct1 = v => `${(Math.abs(v) * 100).toFixed(1).replace(/\.0$/, '')}%`, pct0 = v => `${Math.round(Math.abs(v) * 100)}%`;
const howMany = (n, one) => `${n.toLocaleString('en-AU')} ${n === 1 ? one : `${one}s`}`;
const listOf = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);

/** Goes through the history with a frozen copy of every muscle beside it, taken after its first session or at `from`, whichever is later. Later sets correct
 *  the copy too, so what comes out is the change and how sure it is, free of the part about the level that never gets clearer. */
function muscleChange(exercises, shares, sessions, from, now) {
  const L0 = layout(exercises, shares), n0 = L0.n, L = {...L0, n: n0 + G}, at = new Array(G).fill(null);
  const freeze = (s, m, t) => { const {n} = L, c = n0 + m; at[m] = t; s.x[c] = s.x[m]; for (let j = 0; j < n; j++) s.P[c * n + j] = s.P[m * n + j]; for (let j = 0; j < n; j++) s.P[j * n + c] = s.P[j * n + m]; };
  let s = begin(L);
  for (const w of sessions) {
    // Trained before the window opens: the copy is how strong it was on the day the window opens.
    if (w.t > from && s.trained.some((t, m) => t !== null && at[m] === null)) { s = ahead(L, s, Math.max(from, s.t)); for (let m = 0; m < G; m++) if (s.trained[m] !== null && at[m] === null) freeze(s, m, s.t); }
    s = ahead(L, s, w.t); session(L, s, w.day, w.items);
    if (w.t > from) for (let m = 0; m < G; m++) if (s.trained[m] !== null && at[m] === null) freeze(s, m, w.t);
  }
  s = ahead(L, s, now);
  return at.map((t, m) => { if (t === null || !(s.trained[m] > t)) return null; const {n} = L, c = n0 + m; return {since: t, by: s.x[m] - s.x[c], sd: Math.sqrt(Math.max(0, s.P[m * n + m] + s.P[c * n + c] - 2 * s.P[m * n + c]) + (READ.trend * (now - t) / WEEK) ** 2)}; });
}
/** What a change and its uncertainty allow you to say. */
const changeText = c => (Math.abs(c.by) < c.sd ? 'No clear change' : `${c.by > 0 ? 'Up' : 'Down'} ${pct0(Math.exp(c.by) - 1)}, give or take ${pct0(c.sd)}`);

const DAY_READ = [ // z = how far the example moves the model's own scale (dayZ)
  {k: 'sleep', name: 'Sleep', z: -1, when: 'After 6 hours instead of 7.5', of: 'sleep the night before'},
  {k: 'energy', name: 'Energy', z: -2 / 1.5, when: 'On a Low energy day instead of a Good one', of: 'an energy check-in'},
  {k: 'soreness', name: 'Soreness', z: 2 / 1.5, when: 'When Sore instead of A little sore', of: 'a soreness check-in'},
  {k: 'set', name: 'Sets already done', z: 1, when: 'For each set you have already done of the same exercise', of: 'more than one set of an exercise'},
  {k: 'tired', name: 'Muscles already worked', z: 1, when: 'After 6 sets on the same muscles in other exercises', of: 'an earlier exercise for the same muscles'},
];
/** state: start (your workouts haven't narrowed it down), unclear (they have, and it's too close to nothing), likely, clear. */
function dayRead(L, s, sessions) {
  const group = ex => (L.row[ex] ? L.row[ex].w : []);
  const has = {sleep: w => w.day.sleep !== undefined, energy: w => !!w.day.energy, soreness: w => !!w.day.soreness, set: w => w.items.some(i => i.sets.filter(evidence).length > 1), tired: w => w.items.some((a, i) => w.items.slice(0, i).some(b => group(a.ex).some((v, m) => v && group(b.ex)[m])))};
  return DAY_READ.map(({k, name, z, when, of}, i) => {
    const at = L.B0 + i, sd = Math.sqrt(s.P[at * L.n + at]), x = s.x[at], n = sessions.filter(has[k]).length, by = Math.exp(x * z) - 1, give = Math.abs(sd * z), began = Math.exp(DAY_MEAN[i] * z) - 1;
    const state = !n || sd / DAY_SD[i] > READ.narrowed ? 'start' : Math.abs(x) < sd ? 'unclear' : Math.abs(x) < READ.sure * sd ? 'likely' : 'clear';
    const amount = `${pct1(by)} ${by <= 0 ? 'weaker' : 'stronger'}`;
    const text = state === 'start' ? `${when}, it allows for about ${amount}. ${n ? `That's still mostly its starting guess: ${howMany(n, 'workout')} with ${of} ${n === 1 ? "isn't" : "aren't"} enough to tell.` : `That's its starting guess: no workout has ${of} yet.`}`
      : state === 'unclear' ? `No clear effect across ${howMany(n, 'workout')} with ${of}. ${when}, it now allows for only ${amount}, give or take ${pct1(give)}.`
      : `${when}, you've been about ${amount}, give or take ${pct1(give)}. From ${howMany(n, 'workout')} with ${of}. It began by assuming ${pct1(began)} weaker.`;
    return {k, name, n, by, give, state, text};
  });
}
const DAY_STATE = {start: 'Starting guess', unclear: 'No clear effect', likely: 'Possible', clear: 'Clear'};

/** Two machines of one kind, once both have been used enough. Your muscles and the lift cancel out, so this is one of the surest things it learns. */
function machinePairs(L, s, list) {
  const out = [];
  list.forEach((a, i) => list.slice(i + 1).forEach(b => {
    const p = L.row[a.name], q = L.row[b.name];
    if (!p || !q || p.t !== q.t || p.free || q.free || Math.min(s.seen[a.name] || 0, s.seen[b.name] || 0) < READ.minMachine) return;
    // The starting weights may differ too, such as for a one-arm version, and are part of what the numbers on it do.
    const d = s.x[p.i] - s.x[q.i], sd = Math.sqrt(Math.max(0, s.P[p.i * L.n + p.i] + s.P[q.i * L.n + q.i] - 2 * s.P[p.i * L.n + q.i]));
    if (Math.abs(p.base - q.base) > 0.001) return;
    const [hi, lo, by] = d >= 0 ? [a, b, d] : [b, a, -d];
    out.push({hi: hi.name, lo: lo.name, by: Math.exp(by) - 1, sd, same: by < sd});
  }));
  return out;
}

/** Everything the page says. null before the first workout it can use. now is a time, so a test can fix it. */
function modelRead(now) {
  const S = modelSessions();
  if (!S.length) return null;
  const br = brain(), {L} = br.m, t = Math.max(now, S[S.length - 1].t), s = ahead(L, br.m.s, t), sd = i => Math.sqrt(Math.max(0, s.P[i * L.n + i])), sets = S.reduce((n, w) => n + w.items.reduce((k, i) => k + i.sets.filter(evidence).length, 0), 0);
  const p = person(), from = t - READ.weeks * WEEK, change = muscleChange(modelExercises(), learned.shares || {}, S, from, t);
  // ---- how good it is
  const {n, model, repeat} = br.score, enough = n >= 12;
  const lastDay = S[S.length - 1].t, guesses = br.m.first.filter(f => f.t === lastDay && f.seen > 0).map(f => { const g = gearOf(f.ex), extra = extraOn(g, f.t), off = Math.exp(f.was - f.said) - 1; return {ex: f.ex, floor: f.floor, off, said: g.kind === 'w' ? Math.exp(f.said) - extra : null, was: g.kind === 'w' ? Math.exp(f.was) - extra : null}; });
  const accuracy = {n, enough, model, repeat, trust: br.trust, guesses, at: lastDay,
    text: !enough ? `It checks itself each time you come back to an exercise. After ${howMany(12 - n, 'more check')} it can say how close it gets.`
      : `Before your first set of an exercise it works out what you could lift. Lately that has been off by ${pct1(model)} on average. Assuming you'd repeat last time would be off by ${pct1(repeat)}. ${br.trust ? (model < repeat * 0.95 ? 'So it knows more than your last workout does.' : 'So it does about as well as your last workout would.') : 'For now that makes it the worse guide, so your suggestions repeat your last weights instead.'}${br.score.quiet ? ' Most of your sets have no effort logged, so this is a rougher check.' : ''}`};
  // ---- muscles
  const met = GROUPS.map((m, i) => i).filter(i => s.trained[i] !== null), avg = met.reduce((v, i) => v + s.x[i], 0) / (met.length || 1);
  const stand = i => { let v = 0; const w = GROUPS.map((_, j) => (j === i ? 1 : 0) - (met.includes(j) ? 1 / met.length : 0)); for (let a = 0; a < G; a++) for (let b = 0; b < G; b++) v += w[a] * w[b] * s.P[a * L.n + b]; const d = s.x[i] - avg; return met.length > 3 && Math.abs(d) > READ.stands * Math.sqrt(Math.max(1e-12, v)) ? Math.sign(d) : 0; };
  const muscles = GROUPS.map((muscle, i) => {
    const weeks = s.trained[i] === null ? null : (t - s.trained[i]) / WEEK, lost = weeks === null ? 0 : Math.min(TUNE.lossMost, Math.max(0, weeks - TUNE.holdDays / 7) * TUNE.lossWeek), c = change[i];
    return {muscle, index: Math.round(Math.exp(s.x[i]) * 100), low: Math.exp(s.x[i] - sd(i)) * 100, high: Math.exp(s.x[i] + sd(i)) * 100, sd: sd(i), trained: weeks !== null, stands: weeks === null ? 0 : stand(i), change: c, lost,
      text: weeks === null ? 'Not trained yet. Worked out from your other muscles.' : [c ? changeText(c) : 'Too new to show a change', lost > 0.005 ? `includes ${pct0(1 - Math.exp(-lost))} for ${Math.floor(weeks)} weeks off` : ''].filter(Boolean).join(', ')};
  });
  const ahead1 = muscles.filter(m => m.stands > 0).map(m => m.muscle.toLowerCase()), behind = muscles.filter(m => m.stands < 0).map(m => m.muscle.toLowerCase());
  const balance = met.length < 4 ? '' : !ahead1.length && !behind.length ? 'No muscle clearly stands out from the rest. The levels are too rough to rank the ones that are close.' : `${ahead1.length ? `Your ${listOf(ahead1)} probably ${ahead1.length > 1 || /s$/.test(ahead1[0]) ? 'stand' : 'stands'} out as strong next to the rest of you.` : ''}${ahead1.length && behind.length ? ' ' : ''}${behind.length ? `Your ${listOf(behind)} probably ${behind.length > 1 || /s$/.test(behind[0]) ? 'lag' : 'lags'} behind.` : ''}`;
  // ---- exercises
  const used = gear.list.filter(g => L.row[g.name] && s.seen[g.name]), lifts = used.map(g => { const c = capacity(br.m, g.name, {t, day: {}, items: []}); return {ex: g.name, n: s.seen[g.name], max: g.kind === 'w' ? Math.exp(c.y) : null, sd: c.sd, times: Math.exp(c.y - L.row[g.name].base)}; }).sort((a, b) => b.n - a.n || (a.ex < b.ex ? -1 : 1));
  const moved = used.filter(g => (learned.shares || {})[g.name]).map(g => { const m = muscleMap(g), d = GROUPS.map(x => ({muscle: x, was: m.start[x] || 0, now: m.now[x] || 0})).filter(x => Math.abs(x.now - x.was) >= 0.03).sort((a, b) => Math.abs(b.now - b.was) - Math.abs(a.now - a.was) || (a.muscle < b.muscle ? -1 : 1)); return {ex: g.name, moves: d}; }).filter(x => x.moves.length);
  // ---- how you train
  const reps = repStyle(), styles = reps.styles.map(x => ({range: around(x.c), names: x.names}));
  const effort = typeof effortLearned === 'function' ? effortLearned() : null;
  return {workouts: S.length, sets, since: S[0].t, person: p, accuracy, muscles, balance, lifts, pairs: machinePairs(L, s, used), day: dayRead(L, s, S), moved, ready: used.filter(g => s.seen[g.name] >= TUNE.minSessions).length, styles, effort, weeks: READ.weeks};
}
if (typeof module !== 'undefined') module.exports = {muscleChange, dayRead, READ};
