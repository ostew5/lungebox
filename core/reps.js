'use strict';
/* Rep ranges: what research supports for each training goal, and a small model that learns how you like to train.
   Plain maths, no AI, no randomness. Like the strength model, it replays your workouts in order, so the same workouts give the same ranges.

   Each exercise has a centre on a log scale and how sure it is of it (a one-number Kalman filter). It starts at your goal's usual range.
   - The first few sessions move it a lot, then it settles.
   - A weight or reps you chose yourself counts for much more than following the suggestion, which would only confirm what it already thought.
   - One odd session barely moves it. Two in a row in the same direction mean you've changed, so it becomes unsure again and moves fast.
   - Exercises are sorted into one to three styles by their centres (heavier, lighter), only when they're clearly different. A new exercise
     starts on the style that exercises like it belong to. */

/* pick = the starting range. ok = the range the research covers for the goal. left = reps to keep in the tank.
   Percentages of your max become reps with Epley and about two reps left: 80% is about 6 reps, 70% about 10, 30% past 30. */
const TRAIN_GOALS = [
  {id: 'muscle', name: 'Build muscle', pick: [8, 12], ok: [5, 30], left: 2,
    about: 'Muscle grows about equally across a wide range of weights, so 8 to 12 is a practical middle rather than a magic number. Stopping close to failure matters more, especially with light weights. Aim for 10 or more sets a week, not counting warm-ups, for each muscle.',
    low: 'Sets under 5 reps can build muscle too, but in one study it took 7 sets to match 3 sets of 10, and the heavy group had more joint trouble.', high: 'Past about 30 reps the weight nears 30% of your max, roughly the lightest that builds muscle reliably. Sets that light also need to end close to failure.',
    from: [['ACSM position stand, 2026', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823'], ['Repetition continuum review, 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7927075/'], ['Closeness to failure, 2024', 'https://sportrxiv.org/index.php/server/preprint/view/295']]},
  {id: 'strength', name: 'Get stronger', pick: [4, 6], ok: [1, 6], left: 2,
    about: 'Heavier is better for strength: 80% of your max or more, which is about 6 reps or fewer, for 2 or 3 sets at the start of a session. Going to failure adds nothing clear, so keep a couple of reps back.',
    low: '', high: 'More than about 6 reps usually means under 80% of your max. You will still get stronger, just more slowly than with heavier weights.',
    from: [['ACSM position stand, 2026', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823'], ['Loads compared, 2021', 'https://pubmed.ncbi.nlm.nih.gov/33433148/']]},
  {id: 'general', name: 'General fitness', pick: [8, 12], ok: [5, 20], left: 2,
    about: 'Nearly any lifting you keep doing works. Training every major muscle twice a week matters more than the exact reps. 8 to 12 builds both strength and size.',
    low: 'Fewer than 5 reps is fine if you enjoy it, but it leans towards maximum strength and needs more care with form.', high: 'Over 20 reps still builds muscle if the sets are hard, but gains less strength.',
    from: [['ACSM guideline summary, 2026', 'https://acsm.org/resistance-training-guideline/'], ['Repetition continuum review, 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7927075/']]},
  {id: 'cut', name: 'Lose fat, keep muscle', pick: [8, 12], ok: [5, 20], left: 2,
    about: 'Food drives the fat loss and lifting protects the muscle. In a four-week trial, heavier sets of up to 10 and lighter sets of up to 20 worked about the same. The evidence here is thin. Keep your weekly sets up rather than cutting them.',
    low: 'Sets under 5 reps have not been compared while dieting. They also give fewer reps in total for the same number of sets.', high: 'Sets over 20 reps have not been compared while dieting.',
    from: [['Training load while dieting, 2022', 'https://pubmed.ncbi.nlm.nih.gov/35998256/'], ['Keeping muscle while dieting, 2022', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9012799']]},
  {id: 'endurance', name: 'Muscular endurance', pick: [15, 20], ok: [15, 40], left: 1,
    about: 'Lighter sets of 15 or more are the usual advice for repeating an effort for longer. The evidence is mixed, and seems clearest for legs and very light weights.',
    low: 'Under 15 reps leans towards strength and size. It still helps endurance, just less specifically.', high: 'Sets over 40 reps are very light, and there is little research on them.',
    from: [['Repetition continuum review, 2021', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC7927075/']]},
  {id: 'power', name: 'Power and speed', pick: [3, 5], ok: [1, 8], left: 5, fast: true,
    about: 'Move a lighter weight, 30 to 70% of your max, as fast as you can, and stop well before you slow down. Keep each exercise to about 24 reps in total. This applies to big lifts, so smaller exercises stay at 8 to 12.',
    low: '', high: 'Over 8 reps, three sets goes past the 24 total reps the guidance suggests, and later reps get slow.',
    from: [['ACSM position stand, 2026', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC12965823'], ['Loads for power and strength, 2024', 'https://link.springer.com/content/pdf/10.1007/s40279-024-02006-3.pdf']]},
  {id: 'bone', name: 'Bone strength', pick: [6, 10], ok: [3, 10], left: 2,
    about: 'Heavier lifting, 70% of your max or more, three times a week, is linked to denser hips. Most studies are in women after menopause, and some found moderate weights did as well. If you have osteoporosis, check your plan with a doctor or physio first.',
    low: 'Fewer than 3 reps is close to your max, and has little research behind it for bone.', high: 'More than about 10 reps usually means under 70% of your max, below the level most often linked to denser hips.',
    from: [['Bone density review, 2025', 'https://pubmed.ncbi.nlm.nih.gov/40420105/'], ['Weights compared, 2023', 'https://pmc.ncbi.nlm.nih.gov/articles/PMC9941565']]},
];
const goalById = id => TRAIN_GOALS.find(g => g.id === id) || TRAIN_GOALS[0];
/** Where an exercise starts for a goal. */
const goalPick = (goal, big) => (goal.fast && !big ? [8, 12] : goal.pick);
/** Reps to keep back. Light sets, and small exercises when building muscle, go closer to failure. */
const leftFor = (goal, big, hi) => (goal.fast && big ? goal.left : hi > 15 || (goal.id === 'muscle' && !big) ? 1 : 2);
/** A plain warning if a range is outside what's been studied for the goal, or ''. */
const rangeWarning = (goal, big, lo, hi) => { const ok = goal.fast && !big ? goalById('muscle') : goal; return lo < ok.ok[0] ? ok.low : hi > ok.ok[1] ? ok.high : ''; };

const RT = { // CHOICE: practical settings on a log scale, so 0.1 is about 10%
  start: 0.3, styled: 0.22, drift: 0.03, own: 0.15, followed: 0.45, odd: 1.7, wake: 0.3, show: 0.1, // show: how far the centre moves before the range on screen changes
  within: 0.16, apart: 0.3, styles: 3, recent: 30, spread: 0.2, // a learned range takes in all but the lowest and highest fifth of your last 30 sets
};
const centreOf = (lo, hi) => Math.log(Math.sqrt(lo * hi)), around = c => { const lo = Math.max(1, Math.round(Math.exp(c) * 0.8)); return [lo, Math.max(lo + 1, Math.round(Math.exp(c) * 1.2))]; };
/** The best split of the centres into one to three groups. More groups have to earn their place. */
function findStyles(items) {
  const x = [...items].sort((a, b) => a.c - b.c || (a.ex < b.ex ? -1 : 1)), n = x.length;
  if (!n) return [];
  const sum = [0], sq = [0]; x.forEach((v, i) => { sum.push(sum[i] + v.c); sq.push(sq[i] + v.c * v.c); });
  const mean = (i, j) => (sum[j] - sum[i]) / (j - i), cost = (i, j) => (sq[j] - sq[i] - (sum[j] - sum[i]) ** 2 / (j - i)) / (2 * RT.within ** 2);
  let best = {v: cost(0, n), cuts: [0, n]};
  const consider = cuts => { const parts = cuts.slice(1).map((e, i) => [cuts[i], e]); if (parts.some(([i, j]) => j - i < 2) || parts.some(([i, j], k) => k && mean(i, j) - mean(...parts[k - 1]) < RT.apart)) return; const v = parts.reduce((t, [i, j]) => t + cost(i, j), 0) + (parts.length - 1) * (1 + Math.log(n)); if (v < best.v) best = {v, cuts}; };
  for (let a = 2; a <= n - 2; a++) { consider([0, a, n]); if (RT.styles > 2) for (let b = a + 2; b <= n - 2; b++) consider([0, a, b, n]); }
  return best.cuts.slice(1).map((e, i) => ({c: mean(best.cuts[i], e), names: x.slice(best.cuts[i], e).map(v => v.ex)}));
}
/** The style a new exercise most likely belongs to, from exercises like it. Null if it isn't clear. */
function likelyStyle(styles, traits, ex) {
  if (!styles.length || !traits[ex]) return null;
  if (styles.length === 1) return styles[0].names.length >= 3 ? styles[0] : null;
  const all = styles.reduce((n, s) => n + s.names.length, 0), keys = ['big', 'lower', 'free'];
  const p = styles.map(s => (s.names.length + 0.5) / (all + 0.5 * styles.length) * keys.reduce((v, k) => v * (s.names.filter(n => traits[n] && traits[n][k] === traits[ex][k]).length + 0.5) / (s.names.length + 1), 1)), t = p.reduce((a, b) => a + b, 0), top = p.indexOf(Math.max(...p));
  return p[top] / t > 0.6 ? styles[top] : null;
}
/** sessions = [{t, items: [{ex, z (log of typical reps), own (you chose it, rather than following a suggestion)}]}] in order.
 *  An item may list its reps, so a learned range covers what you usually do, not only the middle of it.
 *  traits = {ex: {big, lower, free}}. start(ex) = the goal's range. picks = {ex: {lo, hi, t}} ranges you set by hand. */
function learnReps({sessions, traits, start, picks = {}}) {
  const by = {};
  let styles = [];
  const begin2 = ex => { const [lo, hi] = start(ex), c = centreOf(lo, hi), s = likelyStyle(styles, traits, ex); return s && Math.abs(s.c - c) > RT.show ? {c: s.c, P: RT.styled ** 2, n: 0, off: 0, wake: 0, range: around(s.c), at: s.c, how: 'style'} : {c, P: RT.start ** 2, n: 0, off: 0, wake: 0, range: [lo, hi], at: c, how: 'goal'}; };
  const picked = p => { const c = centreOf(p.lo, p.hi); return {c, P: 0.08 ** 2, n: 1, off: 0, wake: 0, range: [p.lo, p.hi], at: c, how: 'you', t: p.t}; };
  for (const s of sessions) {
    for (const it of s.items) {
      const p = picks[it.ex];
      let x = by[it.ex] || (by[it.ex] = begin2(it.ex));
      if (p && p.t <= s.t && x.t !== p.t) x = by[it.ex] = picked(p);
      let R = (it.own ? RT.own : RT.followed) ** 2;
      x.P += RT.drift ** 2;
      const v = it.z - x.c, side = Math.abs(v) > RT.odd * Math.sqrt(x.P + R) ? Math.sign(v) : 0;
      if (side && side === x.off) { x.P += RT.wake ** 2; x.wake = 3; } else if (side && x.n >= 3) R *= 6;
      x.off = side; if (x.wake) x.wake--;
      if (it.reps) x.done = [...(x.done || []), ...it.reps].slice(-RT.recent);
      const K = x.P / (x.P + R); x.c += K * v; x.P *= 1 - K; x.n++;
      if (Math.abs(x.c - x.at) > RT.show) { x.range = around(x.c); x.at = x.c; x.how = 'learned'; }
    }
    styles = findStyles(Object.keys(by).filter(ex => by[ex].n >= 2).map(ex => ({ex, c: by[ex].c})));
  }
  const covering = x => { if (x.how !== 'learned' || !x.done || x.n < 4) return x; const s = [...x.done].sort((a, b) => a - b), at = (q, f) => s[f(q * (s.length - 1))]; return {...x, range: [Math.min(x.range[0], at(RT.spread, Math.floor)), Math.max(x.range[1], at(1 - RT.spread, Math.ceil))]}; };
  const get = ex => { const p = picks[ex], x = by[ex]; return p && (!x || x.t !== p.t) ? picked(p) : x ? covering(x) : begin2(ex); };
  return {styles, get, settled: ex => { const x = get(ex); return x.n >= 4 && !x.wake; }, style: ex => styles.findIndex(s => s.names.includes(ex))};
}

/* ---------- how close to failure you like to train ---------- */
/* Learned the same way, from the reps left you log (RPE 9 is one left). Two numbers, one for big lifts and one for small, because their usual
   advice differs. They're tied together, so what you do on one mostly teaches the other. Every set counts, so a change is followed within a workout. */
const ET = { // CHOICE: practical settings, in reps left
  start: 0.9, tie: 0.85, stay: 0.97, drift: 0.15, own: 0.7, followed: 1.4, // own: you went past the suggestion, stopped short of it, or picked your own weight. Doing just what was suggested says less
  odd: 1.3, wake: 0.9, most: 5, aim: 4,
  down: 0.4, up: 0.75, // how far it moves before the whole number the suggestions use changes. Half a rep left (RPE 9.5) counts as failure
};
/** sets = [{t (its workout's start), big, left, own}] in order. start = [big, small], the usual reps left for the goal.
 *  Returns {n, wake (still following a change), off (the last set was a surprise), big, small}, each group {left, sd, n, start, aim}. aim = the whole number to plan with. */
function learnEffort(sets, start) {
  const x = [...start], V = ET.start ** 2, P = [[V, V * ET.tie], [V * ET.tie, V]], aim = [...start], seen = [0, 0];
  let off = 0, wake = 0, n = 0, at = null;
  const widen = q => { for (const i of [0, 1]) for (const j of [0, 1]) P[i][j] += i === j ? q : q * ET.stay; }; // when you change how hard you train, you mostly change it everywhere
  for (const s of sets) {
    if (at !== null && s.t !== at) widen(ET.drift ** 2);
    at = s.t;
    const i = s.big ? 0 : 1;
    let R = (s.own ? ET.own : ET.followed) ** 2;
    const v = Math.min(ET.most, s.left) - x[i], side = Math.abs(v) > ET.odd * Math.sqrt(P[i][i] + R) ? Math.sign(v) : 0;
    // One odd set barely counts. Two in a row the same way mean you've changed.
    if (side && side === off) { widen(ET.wake ** 2); wake = 6; } else if (side && n >= 3) R *= 6;
    off = side; if (wake) wake--;
    const S = P[i][i] + R, K = [P[0][i] / S, P[1][i] / S], row = [...P[i]];
    for (const a of [0, 1]) { x[a] = Math.max(0, x[a] + K[a] * v); for (const b of [0, 1]) P[a][b] -= K[a] * row[b]; }
    n++; seen[i]++;
    for (const a of [0, 1]) if (x[a] < aim[a] - ET.down || x[a] > aim[a] + ET.up) aim[a] = Math.max(0, Math.min(ET.aim, Math.round(x[a] - 0.15)));
  }
  const of = i => ({left: x[i], sd: Math.sqrt(P[i][i]), n: seen[i], start: start[i], aim: aim[i]});
  return {n, wake, off, big: of(0), small: of(1)};
}
if (typeof module !== 'undefined') module.exports = {learnEffort, TRAIN_GOALS, goalById, goalPick, leftFor, rangeWarning, findStyles, learnReps, around, centreOf};
