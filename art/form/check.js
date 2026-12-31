'use strict';
/* How much the answers move with the body, and with a slip of the tape. node art/form/check.js */
const {MEDIAN, lengths, squat, bench, deadlift} = require('./lifts.js'), r = x => Math.round(x * 10) / 10;
const P = {m: {thigh: 2.6, shin: 2.4, trunk: 3.1, uarm: 1.8, fore: 1.3}}; // spread (1 SD) from the 5th to 95th percentiles of ANSUR II
for (const s of ['m', 'f']) {
  const L = lengths(MEDIAN[s], s), show = (n, o) => console.log(s, n.padEnd(34), o);
  show('joint lengths', Object.entries(L).map(([k, v]) => k + ' ' + (Array.isArray(v) ? v.map(r) : r(v))).join('  '));
  const base = squat(L).lean; show('squat lean', r(base)); const sq = (n, l, o) => show('squat ' + n, `${r(squat({...L, ...l}, o).lean)}  (${r(squat({...L, ...l}, o).lean - base)})`);
  sq('thigh +1 cm', {thigh: L.thigh + 1}); sq('thigh +4 cm', {thigh: L.thigh + 4}); sq('thigh -4 cm', {thigh: L.thigh - 4}); sq('trunk -4 cm', {trunk: L.trunk - 4}); sq('thigh +4 trunk -4', {thigh: L.thigh + 4, trunk: L.trunk - 4}); sq('thigh -4 trunk +4', {thigh: L.thigh - 4, trunk: L.trunk + 4});
  sq('shin tips 5 less', {}, {shin: 27}); sq('shin tips 5 more', {}, {shin: 37}); sq('knees out 10 more', {}, {out: 38}); sq('heel 2 cm', {}, {heel: 2}); sq('low bar', {}, {bar: 'low'});
  // a tape 1.5 cm out (1 SD) on every reading
  let seed = 7; const u = () => (seed = (seed * 16807) % 2147483647) / 2147483647, g = () => Math.sqrt(-2 * Math.log(u())) * Math.cos(2 * Math.PI * u()), out = {lean: [], hands: [], dl: [], thigh: [], apart: []};
  for (let i = 0; i < 4000; i++) { const m = {...MEDIAN[s]}; for (const k of ['sit', 'sitShoulder', 'knee', 'backKnee', 'upper', 'fore', 'width']) m[k] += 1.5 * g(); m.height += 0.7 * g(); const l = lengths(m, s); out.lean.push(squat(l).lean); out.hands.push(bench(l).hands); const d = deadlift(l); if (d) out.dl.push(d.lean); out.thigh.push(l.thigh); out.apart.push(l.apart); }
  for (const [k, v] of Object.entries(out)) { v.sort((a, b) => a - b); show('tape 1.5 cm out: ' + k, `middle ${r(v[v.length >> 1])}, 9 in 10 between ${r(v[Math.floor(v.length * 0.05)])} and ${r(v[Math.floor(v.length * 0.95)])}`); }
  for (const t of [30, 45, 60, 70]) { const b = bench(L, {tuck: t}); show(`bench elbows ${t} out`, `hands ${r(b.hands)}, travel ${r(b.travel)}`); } show('bench 1.5 shoulder widths', r(bench(L).narrow));
  show('bench arm +4 cm', r(bench({...L, uarm: L.uarm + 2, grip: L.grip + 2}).travel - bench(L).travel) + ' cm more travel');
  const d0 = deadlift(L); show('deadlift lean', r(d0.lean)); show('deadlift arms +4', r(deadlift({...L, uarm: L.uarm + 2, grip: L.grip + 2}).lean - d0.lean)); show('deadlift thigh +4', r(deadlift({...L, thigh: L.thigh + 4}).lean - d0.lean)); show('deadlift trunk +4', r(deadlift({...L, trunk: L.trunk + 4}).lean - d0.lean));
}
