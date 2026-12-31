'use strict';
/* Simulated lifters with a known truth, to see whether the strength model finds it. Seeded, so results repeat. */
const S = require('../core/strength.js'), Gp = S.GROUPS;
const rng = a => () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
const LIFTS = {'Leg Extension A': ['le', {Quads: 1}, .55], 'Leg Press': ['lp', {Quads: .77, Glutes: .23}, 1.8], 'Leg Curl': ['lc', {Hamstrings: 1}, .45], Bench: ['be', {Chest: .62, Triceps: .19, Shoulders: .19}, .7, 1], Row: ['ro', {'Upper back': .62, Lats: .19, Biceps: .19}, .7], Pulldown: ['pd', {Lats: .62, Biceps: .19, 'Upper back': .19}, .7], Curl: ['cu', {Biceps: 1}, .18, 1], Pushdown: ['pu', {Triceps: 1}, .4], Crunch: ['cr', {Core: 1}, .5], 'Leg Extension B': ['le', {Quads: 1}, .55]};
/** sleepBy = how much 1.5 hours of sleep changes a session, on the log scale. lean = how much of Leg Extension A is really core. swing = how differently muscles progress. */
function lifter(seed, {weeks = 26, lean = 0, swing = 0.006, coreGain = 0, sleepBy = 0} = {}) {
  const u = rng(seed), N = () => Math.sqrt(-2 * Math.log(u() + 1e-12)) * Math.cos(2 * Math.PI * u()), ex = {}, truth = {}, typ = {}, off = {};
  for (const [k, [type, muscles, b, free]] of Object.entries(LIFTS)) { ex[k] = {type, muscles, base: Math.log(b * 78), free: !!free}; truth[k] = S.shareRow(muscles); typ[type] = typ[type] ?? N() * .18; off[k] = free ? 0 : N() * .15; }
  truth['Leg Extension A'] = truth['Leg Extension A'].map((v, i) => v * (1 - lean) + (Gp[i] === 'Core' ? lean : 0));
  const p = N() * .25, s = Gp.map(() => p + N() * .1), rate = Gp.map(g => Math.max(0, .006 + N() * swing) + (g === 'Core' ? coreGain : 0)), hist = [], real = [];
  let t = 1.8e12;
  for (let w = 0; w < weeks * 3; w++) {
    const gap = w % 3 === 2 ? 3 : 2; t += gap * 864e5; s.forEach((_, i) => { s[i] += rate[i] * gap / 7 + N() * .006; });
    const h = sleepBy ? 7.5 + Math.max(-3, Math.min(1.5, N() * 1.2)) : undefined, day = N() * .02 + (sleepBy ? sleepBy * (h - 7.5) / 1.5 : 0), list = w % 2 ? ['Leg Extension A', 'Leg Press', 'Leg Curl', 'Pulldown', 'Crunch'] : ['Bench', 'Row', 'Curl', 'Pushdown', 'Crunch'];
    real.push(s.slice()); hist.push({t, day: h === undefined ? {} : {sleep: h}, items: list.map((k, li) => ({ex: k, sets: [0, 1, 2].map(j => { const cap = truth[k].reduce((a, v, i) => a + v * s[i], 0) + typ[ex[k].type] + off[k] + ex[k].base + day - .02 * j + N() * .015, reps = 8 + Math.floor(u() * 4), rir = Math.floor(u() * 4), load = Math.exp(cap) / (1 + (reps + rir + (u() - .5)) / 30); return {load, reps, rir, type: 'normal'}; })}))});
  }
  return {ex, truth, hist, real, off, typ}; // real: every muscle's true strength at each session
}
module.exports = {lifter, S, Gp};
