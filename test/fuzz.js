// Random good and broken data through import, the tracker, AI answers, tables, records, suggestions, carry-over and restore.
// Nothing may throw, nothing that isn't a real number may reach the output, and a backup restores to the same export.
// Seeded, so a failure repeats: node test/fuzz.js [seed]
const fs = require('fs'), vm = require('vm'), A = require('assert'), R = __dirname + '/../core/';
const FILES = ['connector', 'nutrition', 'providers', 'stats', 'weight', 'carry', 'body', 'exercises', 'strength', 'reps', 'gear', 'clip-match', 'moves', 'workout', 'training', 'import', 'coach', 'xlsx', 'diary', 'stages','stages-net','record','sleep', 'sport', 'gym', 'logged', 'place', 'next', 'glance', 'data', 'backup', 'pick'];
const CODE = FILES.map(f => new vm.Script(fs.readFileSync(R + f + '.js', 'utf8').replace("if (typeof module !== 'undefined') module.exports = {CONNECTOR, EXTRAS, missingFromConnector, missingFromExtras, findExtras};\nelse if", 'if'), {filename: f + '.js'}));
function app(files = {}) {
  const F = {...files}, calls = [], g = {console, URL, TextEncoder, btoa, Intl, Date, Math, JSON, setTimeout, Promise};
  g.window = g;
  g.Native = {read: n => F[n] ?? null, write: (n, j) => (F[n] = j, true), list: () => JSON.stringify(Object.keys(F)), hasKey: () => true, setKey: () => true, api: (i, j) => calls.push(i), takeQueue: () => JSON.stringify(g.q || []), hasPhoto: () => true, deletePhoto() {}, tab: () => 'me', tabBar() {}, lit() {}, go() {}, ask() {}, dictate() {}, backup: (n, j) => { g.out = j; }, restore() {}, locate() {}, country: () => 'AU', assist() {}, matches() {}, used() {}, crash: () => null, wipe() {}, compose() {}, exportFile() {}, workout() {}};
  vm.createContext(g);
  for (const s of CODE) s.runInContext(g);
  return {F, calls, g, run: c => vm.runInContext(c, g)};
}

let seed = 1;
const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647, int = n => Math.floor(rnd() * n), pick = l => l[int(l.length)], some = (p, a, b) => (rnd() < p ? a : b), list = (n, f) => Array.from({length: int(n) + 1}, f);
const day = n => { const d = new Date(); d.setDate(d.getDate() - n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
const ODD = ['', ' ', 'undefined', 'null', 'abc', '-3', '0', '-0', '1e999', 'NaN', '"', '\u0000\u0001', '\ufffd', '=1+1', '1,5', '99999999', '{}', '[]'];
const odd = () => pick([null, undefined, -1, -80, 0, NaN, Infinity, 1e12, '', 'x', '-3', {}, [], true, {toString: 1}]);
const value = good => some(0.8, good, odd());
const NAMES = ['Bench Press (Barbell)', 'Squat (Barbell)', 'Pull Up', 'Plank', 'Running', 'Assisted Pull Up (Machine)', 'My "odd", thing'];

/* ---------- random imports ---------- */
// A name someone really typed may say anything, so the checks on output can't use one that reads like a fault.
const NAMELIKE = ODD.filter(x => x !== 'NaN');
function csv() {
  const head = 'title,start_time,end_time,exercise_title,set_type,weight_kg,reps,distance_km,duration_seconds,rpe';
  const when = n => { const d = new Date(Date.now() - n * 86400000), p = x => String(x).padStart(2, '0'); return pick([`${d.getDate()} ${'Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec'.split(' ')[d.getMonth()]} ${d.getFullYear()}, 10:00`, `${p(d.getDate())}/${p(d.getMonth() + 1)}/${d.getFullYear()} 10:00`, `${day(n)} 10:00:00`]); };
  const q = v => `"${String(v).replace(/"/g, '""')}"`, num = good => some(0.75, good, pick(ODD));
  const rows = list(14, () => {
    const n = 1 + int(30), r = [some(0.9, 'Gym', pick(NAMELIKE)), some(0.85, when(n), pick([...ODD, '31/02/2026 10:00'])), some(0.7, when(n), ''), some(0.85, pick(NAMES), pick(NAMELIKE)), pick(['normal', 'warmup', 'dropset', 'failure', '']), num(int(150)), num(int(20)), some(0.8, '', num(int(10))), some(0.8, '', num(int(600))), some(0.7, '', num(int(14)))].map(q).join(',');
    return rnd() < 0.08 ? r.slice(0, int(r.length)) : r; // a line cut off
  });
  return [head, ...rows].join(some(0.5, '\n', '\r\n'));
}
/* ---------- random saved data, as an older version or a damaged file might leave it ---------- */
const set = () => some(0.93, {type: pick(['normal', 'warmup', 'drop', 'failure']), kg: value(int(120)), reps: value(int(15)), rpe: value(6 + int(5)), secs: value(some(0.3, int(300), null)), km: value(null), done: value(Date.now())}, pick([null, 7, 'x']));
const block = i => some(0.93, {id: 'b' + i, ex: some(0.9, pick(NAMES), odd()), note: '', rest: value(90), ss: '', sets: some(0.95, list(5, set), odd())}, odd());
const workout = i => { const start = new Date().setHours(3, 0, 0, 0) - (i + 1) * 86400000; /* apart, so restoring never takes two for one */ return some(0.93, {id: 'w' + i, start: some(0.95, start, odd()), end: value(start + 3600000), title: value('Legs'), type: value('strength'), from: pick(['forkcast', 'hevy', 'import']), note: value(''), ...(rnd() < 0.5 ? {blocks: some(0.95, list(3, block), odd())} : {sets: list(6, () => ({...set(), ex: some(0.9, pick(NAMES), odd())}))})}, odd()); };
const item = () => some(0.95, {name: value('Rice'), basis: value('1 cup'), quantity: value(1 + int(3)), source: pick(['usda', 'manual', 'label', 'estimate']), per_basis: some(0.9, {energy_kcal: value(int(600)), protein_g: value(int(40)), carbs_g: value(int(60)), fat_g: value(int(20)), fibre_g: value(null)}, odd())}, odd());
const meal = i => { const items = some(0.9, list(3, item), pick([null, undefined])); return {id: 'm' + i + int(1e6), time: some(0.9, `${10 + int(10)}:30`, odd()), name: value('Lunch'), note: some(0.9, '', odd()), photos: some(0.9, [], odd()), status: items ? 'done' : 'failed', items}; };
function saved() {
  const F = {
    settings: JSON.stringify({goals: {energy_kcal: value(2500), protein_g: value(150), carbs_g: value(300), fat_g: value(80)}, carry: true, lb: rnd() < 0.3, creatine: 5}),
    workouts: JSON.stringify({list: list(8, (_, i) => workout(i))}),
    gear: JSON.stringify({since: 0, gyms: [], gym: null, pending: [], list: list(4, (_, i) => some(0.85, {id: 'g' + i, name: NAMES[i], type: NAMES[i], equip: 'Barbell', kind: 'w', start: {Chest: 1}, step: 2.5, added: 1, photo: null}, {id: 'u' + i, name: some(0.5, 'undefined', odd()), kind: 'w', start: {}, photo: null}))}),
    routines: JSON.stringify({list: list(2, (_, i) => ({id: 'r' + i, name: value('Push'), blocks: list(2, block)}))}),
    body: JSON.stringify({days: Object.fromEntries(list(8, () => [day(int(30)), {kg: value(70 + int(20)), sleep: value(7), energy: value(3), fat: value({pct: 18, method: 'scale'}), tape: value({waist: 80})}])), skip: {}}),
  };
  for (let n = 0; n < 8; n++) if (rnd() < 0.8) F[day(n)] = JSON.stringify({date: day(n), creatine: value(5), meals: some(0.95, list(4, (_, i) => meal(i)), odd())});
  return F;
}
function aiAnswer() {
  const food = () => ({name: value('Stew'), count_seen: value(null), how_worked_out: value(''), basis: value('1 plate'), quantity: value(1), energy: value(500), energy_unit: pick(['kcal', 'kJ']), protein_g: value(30), carbs_g: value(40), fat_g: value(10), saturated_fat_g: value(3), sugar_g: value(4), fibre_g: value(5), sodium_mg: value(500), source: pick(['estimate', 'web', 'label']), source_detail: value(''), confidence: value('medium')});
  const text = some(0.85, JSON.stringify({meal_name: value('Stew'), description: value(''), items: some(0.95, list(3, food), odd()), meal_photo: value(null), creatine_g: value(null), could_hide_fat: rnd() < 0.3, problem: value('')}), pick(['', '{', 'sorry', 'null', '[]']));
  return some(0.9, JSON.stringify({stop_reason: 'end_turn', content: [{type: 'text', text}]}), pick(ODD));
}

/* ---------- what must be true of anything shown or saved ---------- */
const SIGNED = new Set(['goal_change_kcal', 'vs_usual_pct']);
function checkTables(a) {
  const sheets = a.run('tables()');
  for (const s of sheets) for (const row of s.rows) row.forEach((v, i) => {
    const h = `${s.name}.${s.cols[i].h}`;
    A.notStrictEqual(v, undefined, h);
    if (typeof v === 'number') A(Number.isFinite(v) && (v >= 0 || SIGNED.has(s.cols[i].h)), `${h} = ${v}`);
    else if (typeof v === 'string') A(!/\bNaN\b|^undefined$|\[object /.test(v), `${h} = ${v}`);
    else A(v === null, `${h} is ${typeof v}`);
  });
  a.g.sheets = sheets;
  a.run('csvZip(sheets); makeXlsx(sheets)');
  const said = a.run(`snapshot('how is my bench press and protein this month? all time weight')`);
  A(!/\bNaN\b|\bundefined\b|\[object /.test(said), said.match(/.{0,80}(NaN|undefined|\[object ).{0,40}/)?.[0]);
  return sheets;
}
/** Every number in a suggestion, record or goal is a real one from 0 up. */
function sound(v, where) {
  if (typeof v === 'number') A(Number.isFinite(v) && v >= 0, `${where} = ${v}`);
  else if (typeof v === 'string') A(!/\bNaN\b|\bundefined\b/.test(v), `${where} = ${v}`);
  // max is estimated added weight, which is below 0 for someone who can't yet lift themselves.
  else if (v && typeof v === 'object') for (const [k, x] of Object.entries(v)) if (!['change', 'gear', 'max'].includes(k)) sound(x, `${where}.${k}`);
}
function use(a) {
  checkTables(a);
  sound(a.run(`training.list.map(w => records(w, training.list.filter(x => x.start < w.start)))`), 'records');
  sound(a.run(`gear.list.map(g => nextTime(g.name))`), 'next time');
  sound(a.run(`training.list.flatMap(w => blocksOf(w).map(b => suggest1(lastTime(training.list, b.ex), b, findExercise(b.ex))))`), 'suggestion');
  sound(a.run(`[dayGoals(today()), shownGoals(today()), fuelledGoals(today())]`), 'goals with carry-over');
  a.run('allExercises(); trainingLog(); workoutsOn(today())');
  // The tracker: a workout from what's there, sets typed with anything a person can type, ticked and finished.
  if (a.run('active')) a.run('discardWorkout()');
  a.run(`startWorkout(routines.list[0] || null); if (!active.blocks.length && gear.list.length) saveActive({...active, blocks: gear.list.map(g => newBlock(g.name))})`);
  const n = a.run('active.blocks.length');
  for (let i = 0; i < n; i++) for (let j = 0, m = a.run(`active.blocks[${i}].sets.length`); j < m; j++) {
    a.g.typed = pick([{}, {kg: 0}, {reps: 0}, {kg: int(150), reps: int(20)}, {secs: 0}, {km: 0, secs: 0}, {bad: {reps: 'x'}, reps: null}]);
    a.run(`Object.assign(active.blocks[${i}].sets[${j}], typed)`);
    sound(a.run(`(({prev, advice, bad, ...h}) => h)(hintFor(active.blocks[${i}], ${j}))`), 'greyed numbers');
    if (rnd() < 0.7) { const ok = a.run(`logSet(${i}, ${j})`); if (a.g.typed.bad) A.equal(ok, false, 'a set with something unreadable in it was logged'); }
  }
  sound(a.run('upcoming()'), 'next sets');
  if (a.run('finished(active).length')) a.run('finishWorkout(rnd)'.replace('rnd', rnd() < 0.5)); else a.run('discardWorkout()');
}
/** The parts of a backup that are the person's records. Photos and service settings live on the phone. */
const exported = a => { a.run('exportAll()'); const d = JSON.parse(a.g.out); return {days: d.days.filter(x => x.meals.length || x.creatine).map(({date, creatine, meals}) => ({date, creatine: creatine > 0 ? creatine : 0, meals: meals.map(m => ({...m, note: m.note || ''})).sort((x, y) => x.id.localeCompare(y.id))})), body: d.body.days, workouts: d.workouts, routines: d.routines, gear: d.gear.list, goals: d.goals, profile: d.profile}; };

(async () => {
  const from = +process.argv[2] || 1, to = +process.argv[2] || 60, t0 = Date.now(), tick = () => new Promise(r => setTimeout(r, 1));
  for (let n = from; n <= to; n++) {
    seed = n * 7919;
    try {
      const a = app(saved());
      // An import, straight from the file.
      a.g.text = csv();
      a.run('startImport(text)');
      await tick();
      if (a.run('incoming && incoming.status') === 'ready') { if (a.run('!!incoming.redo') && rnd() < 0.3) a.run('incoming.redo(!incoming.dayFirst)'); if (a.run('incoming.status') === 'ready') a.run(`saveImport(${rnd() < 0.7})`); }
      // Answers from the AI, good and nonsense.
      for (let k = 0; k < 3; k++) {
        a.g.q = [{photos: [], note: 'stew', ask: false, at: Date.now() - int(3) * 86400000}];
        a.calls.length = 0;
        a.run('onQueue()');
        await tick();
        a.g.q = [];
        a.g.reply = aiAnswer();
        if (a.calls.length) a.run(`onApi('${a.calls[0]}', ${some(0.9, 200, pick([0, 400, 529]))}, reply)`);
        await tick();
      }
      use(a);
      // What was saved is as clean as what's in memory, and opening it again changes nothing.
      const b = app(a.F);
      checkTables(b);
      // A backup of it restored on a new phone exports the same records.
      const first = exported(b), c = app();
      c.g.text = b.g.out;
      c.run('restore(text)');
      const second = exported(c);
      for (const k of Object.keys(first)) if (k !== 'profile') A.deepStrictEqual(second[k], first[k], `restored ${k}`);
      // And random rubbish offered as a backup is turned down or cleaned, never a crash.
      c.g.junk = some(0.5, JSON.stringify({days: list(3, () => some(0.7, {date: day(int(5)), meals: list(3, (_, i) => meal(i))}, odd())), workouts: list(3, (_, i) => workout(i + 100)), routines: list(2, () => odd()), gear: some(0.5, {list: list(2, () => odd()), gyms: []}, odd()), body: {days: {[day(1)]: odd()}}, settings: odd(), goals: odd(), exercises: list(2, () => odd())}), pick(ODD));
      c.run('restore(junk)');
      checkTables(c);
    } catch (e) {
      console.error(`fuzz failed at seed ${n}`);
      throw e;
    }
  }
  A(from !== 1 || Date.now() - t0 < 20000, `too slow: ${Date.now() - t0} ms`);
  console.log('fuzz ok');
})();
