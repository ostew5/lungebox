async () => {
  const you = lengths(YOU, 'm'), mid = lengths({...MEDIAN.m, height: 178, sit: 93.1, sitShoulder: 61.2, knee: 56.1, backKnee: 62.6, upper: 36.8, fore: 48.7}, 'm');
  console.log('mid', JSON.stringify(mid), squat(mid).lean, JSON.stringify(bench(you)), deadlift(you).lean, deadlift(mid).lean);
  for (const o of [{}, {heel: 2}, {out: 38}, {bar: 'low'}, {shin: 37}]) console.log(JSON.stringify(o), squat(you, o).lean);
  const v = {pose: 'squat', main: ['Quads', 'Glutes'], helping: ['Hamstrings', 'Lower back'], t: 1, w: 390, h: 400, az: 90, el: 2, target: [0, 0.6, 0.02], dist: 4.3}, out = {};
  for (const [n, o] of [['sq0', {}], ['sqheel', {heel: 2}], ['sqwide', {out: 38}]]) out[n] = await fig({...v, L: you, tune: SQ(o)});
  out.sqmid = await fig({...v, L: mid, tune: SQ({})});
  const s = {pose: 'squat', load: 'none', main: [], t: 0, w: 390, h: 400, az: -90, el: 0, target: [0, 0.68, 0.18], dist: 4.6, opts: {hands: 'rest', grip: 0.1}, L: you};
  out.sit = await fig({...s, tune: SIT(0)}); out.arm = await fig({...s, tune: SIT(1), target: [0, 0.95, 0.12], dist: 2.6});
  const B = {pose: 'bench_press', L: you, main: ['Chest'], helping: ['Triceps', 'Shoulders'], t: 0, w: 390, h: 330, az: 0, el: 62, target: [0, 0.6, -0.42], dist: 4.2};
  const G = tuck => (M, L) => { const h = bench(L, {tuck}); M.s = {h: [h.hands / 200 - LIMB.sh, -0.13, 0.17]}; M.e = {...M.e, h: [h.hands / 200 - LIMB.sh, 0, 0.5]}; };
  out.bench = await fig({...B, tune: G(50)});
  const D = L => ({pose: 'deadlift', L, main: ['Hamstrings', 'Glutes'], helping: ['Lower back', 'Quads'], t: 0, w: 390, h: 330, az: 90, el: 2, target: [0, 0.55, 0.05], dist: 3.9, tune: (M, L) => { const d = deadlift(L), w = L.half / 100 * 1.12 + 0.05; M.f = [0.11, L.ankleUp / 100, 0]; M.s = {a: d.lean, p: [0, d.hip[1] / 100, d.hip[0] / 100], hw: [w, 0.225, d.bar[0] / 100]}; }});
  out.dead = await fig(D(you)); out.deadmid = await fig(D(mid));
  out.stand = await fig({pose: 'stand', L: you, az: 20, el: 2, w: 390, h: 420, target: [0, 0.9, 0], dist: 5.6});
  return out;
}
