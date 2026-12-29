'use strict';
/* The one place that joins food, training and body data into tidy tables. The Excel export, "Ask about your data" and any future
   connection (such as an MCP server) all read from here, so they can never disagree. One row per thing, one column per fact,
   blank for not recorded. Weights in kg, energy in kcal, times local. */
const round = (v, p = 1) => (v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 10 ** p) / 10 ** p);

/** A total is unknown, not zero, when no food in it has a number. */
const sumOf = (items, k) => { const v = items.filter(i => i.per_basis[k] !== null && i.per_basis[k] !== undefined); return v.length ? round(v.reduce((t, i) => t + i.per_basis[k] * i.quantity, 0)) : null; };
const EXPORTS = {food: ['Meals', 'Foods', 'Goals'], training: ['Workouts', 'Sets', 'Equipment', 'Muscle maps'], body: ['Body'], strength: ['Strength']};
/** Which part of the export a column of Days or Workouts belongs to. */
const partOf = (sheet, h) => (sheet === 'Days' ? (/^(date|weekday)$/.test(h) ? '' : /^(workouts|training_|hard_sets|goal_training)/.test(h) ? 'training' : /^(weight_kg|body_fat|sleep|energy_1|soreness)/.test(h) ? 'body' : 'food') : sheet === 'Workouts' && /carbs_|kcal_|since_meal/.test(h) ? 'food' : '');
/** from, to: first and last day to include, or '' for no limit. parts: which of EXPORTS to include, or null for all. */
function tables(from = '', to = '', parts = null) {
  const keys = allDays().filter(k => k >= from), N = NUTRIENTS, log = Object.fromEntries(trainingLog().map(x => [x.w.id, x])), lifts = training.list.filter(w => isDone(w) && dayKey(new Date(w.start)) >= from); // planned sessions haven't happened
  const every = [...new Set([...keys, ...Object.keys(body.days).filter(k => k >= from), ...lifts.map(w => dayKey(new Date(w.start)))])].sort();
  const c = (h, t, d, w) => ({h, t, d, w});
  const sheet = (name, about, cols, rows) => ({name, about, cols, rows});
  const src = {label: 'label', web: 'web', estimate: 'estimate', usda: 'usda', manual: 'manual'};
  const days = sheet('Days', 'One row per day, joining food, training and the morning check-in. Start here.', [c('date', 'date', 'Calendar day', 12), c('weekday', 'text', 'Mon to Sun'), c('meals_logged', 'int', 'Entries with food. A low number means the day is probably incomplete'),
    ...N.map(n => c(n.k, 'num', `${n.name} eaten`)), ...N.slice(0, 5).map(n => c(`goal_${n.k}`, 'num', `${n.name} goal on that day`)), c('goal_change_kcal', 'int', 'How much the calorie goal moved that day because of the days before. Already included in goal_energy_kcal'), c('goal_training_kcal', 'int', 'Extra calories that day for a hard session. Already included in goal_energy_kcal'), c('first_meal', 'time', 'Time of the first entry'), c('last_meal', 'time', 'Time of the last entry'), c('creatine_g', 'num', 'Creatine taken'),
    c('workouts', 'int', 'Number of workouts'), c('training_minutes', 'int', 'Total workout time'), c('training_volume_kg', 'num', 'Weight times reps over working sets'), c('hard_sets', 'int', 'Working sets, warm-ups excluded'), c('training_load', 'int', 'Sport sessions: minutes times effort (session-RPE)'),
    c('weight_kg', 'num', 'Exact morning weight'), c('body_fat_pct', 'num', 'Body fat'), c('sleep_hours', 'num', 'Sleep the night before'), c('energy_1_5', 'int', 'Self-rated, 5 is best'), c('soreness_1_5', 'int', 'Self-rated, 5 is most sore')],
  every.map(k => { const d = loadDay(k), m = d.meals.filter(x => x.items && x.items.length), b = body.days[k] || {}, ws = lifts.filter(w => dayKey(new Date(w.start)) === k), g = shownGoals(k);
    return [k, keyDate(k).toLocaleDateString('en-AU', {weekday: 'short'}), m.length, ...N.map(n => sumOf(m.flatMap(x => x.items), n.k)), ...N.slice(0, 5).map(n => g[n.k] || null), g.change || null, fuelFor(k).kcal || null, m.length ? m[0].time : null, m.length ? m[m.length - 1].time : null, creatineOf(d) || null,
      ws.length, ws.length ? ws.reduce((s, w) => s + Math.round((w.end - w.start) / 60000), 0) : null, ws.some(hasSets) ? round(ws.reduce((s, w) => s + volume(w), 0)) : null, ws.some(hasSets) ? ws.reduce((s, w) => s + flatSets(w).filter(x => !x.warm).length, 0) : null, ws.some(w => w.sport) ? ws.reduce((s, w) => s + (w.sport ? sessionLoad(minutesOf(w), w.sport.effort) : 0), 0) : null,
      b.approx ? null : b.kg, b.fat && b.fat.pct, b.sleep, b.energy, b.soreness]; }));
  const each = keys.flatMap(k => loadDay(k).meals.filter(m => m.items && m.items.length).map(m => ({k, m})));
  const meals = sheet('Meals', 'One row per logged meal.', [c('meal_id', 'text', 'Joins to Foods', 16), c('date', 'date', 'Day eaten', 12), c('time', 'time', 'Time eaten'), c('name', 'text', 'Title', 34), c('description', 'text', 'What was eaten', 46), ...N.map(n => c(n.k, 'num', `${n.name} in the meal`)),
    c('foods', 'int', 'Number of foods'), c('photos', 'int', 'Number of photos'), c('sources', 'text', 'label, web, estimate, usda (food list), manual (typed in), or a mix', 18), c('repeat', 'text', 'yes if copied from an earlier meal'), c('read_by', 'text', 'Claude model', 18), c('note', 'text', 'What you typed or said', 40)],
  each.map(({k, m}) => [m.id, k, m.time, m.name, m.description || '', ...N.map(n => sumOf(m.items, n.k)), m.items.length, m.photos.length, [...new Set(m.items.map(i => src[i.source] || i.source))].join(', '), m.again ? 'yes' : 'no', m.model || '', m.note || '']));
  const foods = sheet('Foods', 'One row per food in a meal, with where its numbers came from.', [c('meal_id', 'text', 'Joins to Meals', 16), c('date', 'date', 'Day eaten', 12), c('time', 'time', 'Time eaten'), c('food', 'text', 'Food or product', 34), c('basis', 'text', 'What one unit is', 22), c('quantity', 'num', 'How many units'), ...N.map(n => c(n.k, 'num', `${n.name} eaten (already multiplied by quantity). Blank if unknown`)),
    c('source', 'text', 'label = read from a photo, web = found online, estimate = best guess, usda = from the food list (USDA food data), manual = typed in'), c('source_detail', 'text', 'What the source was', 44), c('source_url', 'text', 'Web page used', 40), c('confidence', 'text', 'high, medium or low'), c('edited', 'text', 'yes if you changed the numbers')],
  each.flatMap(({k, m}) => m.items.map(i => [m.id, k, m.time, i.name, i.basis, i.quantity, ...N.map(n => (i.per_basis[n.k] === null || i.per_basis[n.k] === undefined ? null : round(i.per_basis[n.k] * i.quantity))), src[i.source] || i.source, i.source_detail || '', i.link ? i.link.url : '', i.confidence || '', i.edited ? 'yes' : 'no'])));
  const workouts = sheet('Workouts', 'One row per workout, with what was eaten before it.', [c('workout_id', 'text', 'Joins to Sets', 16), c('date', 'date', 'Day', 12), c('start', 'datetime', 'Start', 17), c('minutes', 'int', 'Length'), c('title', 'text', 'Name', 26), c('gym', 'text', 'Where, if set', 18), c('from', 'text', 'lungebox, hevy, import or phone'), c('hard_sets', 'int', 'Working sets'), c('volume_kg', 'num', 'Weight times reps'), c('records', 'int', 'Personal records set'),
    c('vs_usual_pct', 'num', 'Best efforts compared with the last three goes at the same exercises'), c('carbs_4h_before_g', 'num', 'Carbs in the 4 hours before'), c('kcal_4h_before', 'num', 'Energy in the 4 hours before'), c('kcal_24h_before', 'num', 'Energy in the 24 hours before'), c('hours_since_meal', 'num', 'Since the last meal of 100 kcal or more'), c('note', 'text', 'Your note', 36), c('kind', 'text', 'gym, or the kind of sport session'), c('effort', 'text', 'Sport only: easy, moderate, hard or all out, by how you felt'), c('session_load', 'int', 'Sport only: minutes times effort out of 10 (session-RPE)')],
  lifts.map(w => { const x = log[w.id] || {}, f = x.fuel || {}, on = hasSets(w); return [w.id, dayKey(new Date(w.start)), w.start, Math.round((w.end - w.start) / 60000), w.title || w.type, gymName(w.gym), w.from === 'forkcast' ? 'lungebox' : w.from, on ? flatSets(w).filter(s => !s.warm).length : null, on ? round(volume(w)) : null, w.records ? w.records.length : null, x.perf === null || x.perf === undefined ? null : round(x.perf * 100), round(f.carbs4), round(f.kcal4, 0), round(f.kcal24, 0), round(f.since), w.note || '', w.sport ? w.sport.kind : 'gym', w.sport ? w.sport.effort : '', w.sport ? sessionLoad(minutesOf(w), w.sport.effort) : null]; }));
  const sets = sheet('Sets', 'One row per set.', [c('workout_id', 'text', 'Joins to Workouts', 16), c('date', 'date', 'Day', 12), c('exercise', 'text', 'Exercise', 34), c('muscle', 'text', 'Main muscle', 13), c('equipment', 'text', 'Equipment', 13), c('exercise_order', 'int', 'Position in the workout'), c('set_number', 'int', 'Position in the exercise'), c('set_type', 'text', 'normal, warmup, drop or failure'), c('weight_kg', 'num', 'Load. Blank for bodyweight. On assisted exercises, the help given'), c('reps', 'int', 'Repetitions'), c('rpe', 'num', 'Effort out of 10'), c('seconds', 'int', 'Time'), c('distance_km', 'num', 'Distance'), c('est_1rm_kg', 'num', 'Estimated one-rep max (Epley), sets of 1 to 15 reps'), c('superset', 'text', 'Same letter = done together'), c('reps_left', 'int', 'How many more you said you could have done. 12 means 12 or more'), c('suggested_kg', 'num', 'Weight the strength model suggested for this set'), c('suggested_reps', 'int', 'Reps it expected at that weight'), c('per_side', 'text', 'yes if reps are for each side'), c('note', 'text', 'Your note on this exercise, on its first set', 36)],
  lifts.flatMap(w => blocksOf(w).flatMap((b, i) => { const e = findExercise(b.ex); return b.sets.map((s, j) => [w.id, dayKey(new Date(w.start)), b.ex, e.muscle, e.equip, i + 1, j + 1, s.type, s.kg, s.reps, s.rpe, s.secs, s.km, s.type === 'warmup' || assisted(b.ex) ? null : round(e1rm(s.kg, s.reps)) || null, b.ss || '', s.left, s.sug ? s.sug.kg : null, s.sug ? s.sug.reps : null, b.side ? 'yes' : '', j ? '' : b.note || '']); })));
  const kit = gear.list, feel = Object.fromEntries(kit.map(g => [g.name, modelled(g) ? machineFeel(g) : null])), pc = v => round(v * 100);
  const equip = sheet('Equipment', 'One row per machine or exercise you added.', [c('exercise', 'text', 'Joins to exercise in Sets', 34), c('gym', 'text', 'Where the machine is. Blank for free weights', 18), c('kind_of', 'text', 'The library exercise it matches. Machines that share one are compared', 30), c('equipment', 'text', 'Equipment', 13), c('brand', 'text', 'From the sticker', 16), c('model', 'text', 'From the sticker', 16), c('step_kg', 'num', 'Gap between weights'), c('reps_from', 'int', 'Rep range now'), c('reps_to', 'int', 'Rep range now'), c('range_from', 'text', 'Where the range came from: goal, style (similar exercises), learned, you or lock (fixed by you)'), c('added', 'datetime', 'When you added it', 17), c('sessions', 'int', 'Workouts it was used in'),
    c('machine_factor_pct', 'num', 'How much more weight you move on it than on a typical one of its kind. Blank until three sessions'), c('factor_uncertainty_pct', 'num', 'One standard deviation')],
  allExercises().map(e => { const g = e.gear, f = feel[g.name]; return [g.name, gymName(g.gym), g.type || '', g.equip, g.brand, g.model, g.kind === 'w' ? round(g.stepSet ? g.step : stepOf(g), 2) : null, ...(modelled(g) ? (r => [r.lo, r.hi, r.how])(rangeFor(g.name)) : [null, null, '']), g.added, e.used ? e.used.n : 0, f ? pc(f.by) : null, f ? pc(f.sd) : null]; }));
  const maps = sheet('Muscle maps', 'How each exercise is split across muscles: where it started, and what your training suggests now.', [c('exercise', 'text', 'Joins to Equipment', 34), c('muscle', 'text', 'Muscle', 13), c('start_pct', 'num', 'Share it began with'), c('now_pct', 'num', 'Share now. The same until there is good evidence it differs'), c('learned', 'text', 'yes if your training changed it')],
  kit.flatMap(g => { const m = muscleMap(g); return [...new Set([...Object.keys(m.start), ...Object.keys(m.now)])].map(x => [g.name, x, pc(m.start[x] || 0), pc(m.now[x] || 0), m.moved ? 'yes' : 'no']); }));
  const power = sheet('Strength', 'Estimated strength of each muscle after each workout, from the strength model.', [c('date', 'date', 'Day', 12), c('muscle', 'text', 'Muscle', 13), c('strength_index', 'num', '100 = a typical beginner of your size. Changes over time mean more than the level'), c('uncertainty_pct', 'num', 'One standard deviation')],
  strengthHistory().filter(x => dayKey(new Date(x.t)) >= from).flatMap(x => x.by.map(m => [dayKey(new Date(x.t)), m.muscle, round(m.index), pc(m.sd)])));
  const T = ['neck', 'waist', 'hip', 'chest', 'arm', 'thigh'];
  const bodySheet = sheet('Body', 'One row per check-in.', [c('date', 'date', 'Day', 12), c('weight_kg', 'num', 'Weight'), c('approximate', 'text', 'yes if the weight was a rough number'), c('height_cm', 'num', 'Height'), c('body_fat_pct', 'num', 'Body fat'), c('body_fat_method', 'text', 'dexa, tape, calipers, scale or look. Only compare the same method', 16), ...T.map(x => c(`${x}_cm`, 'num', `${x[0].toUpperCase()}${x.slice(1)} measurement`)), c('sleep_hours', 'num', 'Sleep the night before'), c('energy_1_5', 'int', '5 is best'), c('soreness_1_5', 'int', '5 is most sore'), c('note', 'text', 'Your note', 36), ...(cycled() ? [c('period_started', 'text', 'yes on the day a period started, as they noted it'), c('cycle_day', 'int', 'Day of their cycle, as they noted it')] : [])],
  Object.keys(body.days).filter(k => k >= from).sort().map(k => { const b = body.days[k], tp = b.tape || {}; return [k, b.kg, b.kg ? (b.approx ? 'yes' : 'no') : '', b.height, b.fat && b.fat.pct, b.fat ? b.fat.method : '', ...T.map(x => tp[x]), b.sleep, b.energy, b.soreness, b.note || '', ...(cycled() ? [b.period ? 'yes' : null, b.cycleDay] : [])]; }));
  const goalSheet = sheet('Goals', 'Every goal, with the date it was set.', [c('set_on', 'date', 'Day the goal was set', 12), c('nutrient', 'text', 'Column name in Days', 18), c('goal', 'num', 'Daily amount'), c('kind', 'text', 'target = land near it, reach = at least, limit = at most, flex = a guide')],
  ((settings.goalLog || []).length ? settings.goalLog : [{date: today(), goals: settings.goals}]).flatMap(x => N.filter(n => x.goals[n.k]).map(n => [x.date, n.k, round(x.goals[n.k]), n.kind])));
  const wanted = s => !parts || s.name === 'Days' || parts.some(p => EXPORTS[p].includes(s.name));
  const data = [days, meals, foods, workouts, sets, equip, maps, power, bodySheet, goalSheet].filter(wanted).map(s => {
    const d = s.cols.findIndex(x => x.h === 'date'), keep = s.cols.map((x, i) => i).filter(i => { const p = partOf(s.name, s.cols[i].h); return !parts || !p || parts.includes(p); });
    return {...s, cols: keep.map(i => s.cols[i]), rows: s.rows.filter(r => !to || d < 0 || r[d] <= to).map(r => keep.map(i => r[i]))};
  });
  const p = profile || {};
  const about = {name: 'About', cols: [c('item', 'text', '', 26), c('detail', 'text', '', 110)], rows: [['Exported', `${today()} ${hhmm(new Date())}, times are local (${Intl.DateTimeFormat().resolvedOptions().timeZone})`], ['Units', 'kg, cm, km, kcal, grams, and milligrams for sodium'], ['Blank cells', 'Not recorded. Never zero'],
    ['Photo nutrition', 'Numbers with source "estimate" are the least certain, and photo estimates tend to run low'], ['Person', [p.sex === 'm' ? 'male' : p.sex === 'f' ? 'female' : '', p.age ? `${p.approx ? 'about ' : ''}${p.age} years` : '', p.height ? `${p.height} cm` : '', `aim: ${aimOf(settings.aim).words}`].filter(Boolean).join(', ')],
    ['', ''], ...data.map(s => [`Sheet: ${s.name}`, `${s.about} ${s.rows.length} rows.`])]};
  const dict = {name: 'Columns', cols: [c('sheet', 'text', '', 12), c('column', 'text', '', 24), c('type', 'text', '', 11), c('meaning', 'text', '', 90)], rows: data.flatMap(s => s.cols.map(x => [s.name, x.h, {num: 'number', int: 'whole number'}[x.t] || x.t, x.d]))};
  return [about, ...data, dict];
}

/** Only there once something has been noted. */
const cycled = () => Object.values(body.days).some(d => d.period || d.cycleDay);
/** Cycle notes go to AI only while tracking is on, and only with a question about training or energy. */
const asksCycle = q => !!settings.cycle && /train|energy|tired|fatigue|workout|session|match|perform|strength|cycle|period|recover|sleep/i.test(q || '');
/** Text a spreadsheet would run as a formula gets a leading apostrophe. Numbers are left alone. */
const unformula = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !(v.trim() && isFinite(Number(v))) ? `'${v}` : String(v));
const csvCell = v => (v === null || v === undefined ? '' : /[",\n\r]/.test(unformula(v)) ? `"${unformula(v).replace(/"/g, '""')}"` : unformula(v));
/** Every table as its own CSV, in one zip. */
const csvZip = list => zipFiles(Object.fromEntries(list.map(s => [`${s.name}.csv`, [s.cols.map(c => c.h), ...s.rows.map(r => r.map((v, i) => (s.cols[i].t === 'datetime' && v ? `${dayKey(new Date(v))} ${hhmm(new Date(v))}` : v)))].map(r => r.map(csvCell).join(',')).join('\n')])));
/** The same tables as compact text for Claude: recent weeks, without ids, links or notes on every row. */
function snapshot(daysBack = 42, question = '') {
  const skip = {Days: [], Meals: ['meal_id', 'read_by', 'photos', 'repeat', 'description'], Workouts: ['workout_id', 'from'], Sets: ['workout_id', 'equipment', 'exercise_order', 'superset'], Equipment: ['added', 'brand', 'model'], Strength: [], Body: asksCycle(question) ? [] : ['period_started', 'cycle_day']}, all = tables(shift(today(), -daysBack));
  const p = profile || {}, out = [`Today is ${today()} ${hhmm(new Date())}. The tables cover the last ${daysBack} days. Today is not finished.`, `Person: ${JSON.stringify({sex: p.sex, age: p.age, height_cm: p.height, aim: aimOf(settings.aim).words, goals: settings.goals, ...(p.sport ? {sport: p.sportName || 'yes', sport_sessions_a_week: p.sport, usual_minutes: p.sportMins || 60} : {})})}`];
  for (const s of all) if (skip[s.name] && s.rows.length) {
    const keep = s.cols.map((c, i) => i).filter(i => !skip[s.name].includes(s.cols[i].h) && s.rows.some(r => r[i] !== null && r[i] !== undefined && r[i] !== ''));
    out.push(`\n${s.name}: ${s.about}\n${keep.map(i => s.cols[i].h).join(',')}\n${s.rows.slice(-600).map(r => keep.map(i => csvCell(s.cols[i].t === 'datetime' && r[i] ? hhmm(new Date(r[i])) : r[i])).join(',')).join('\n')}`);
  }
  return [...out, monthlyBests()].filter(Boolean).join('\n');
}

/** Each month's best for every exercise over the whole history, small enough to send with a question. */
function monthlyBests() {
  const by = {};
  for (const w of training.list) {
    const month = dayKey(new Date(w.start)).slice(0, 7), seen = new Set();
    for (const s of flatSets(w)) {
      if (s.warm || !(s.reps > 0 || s.secs > 0)) continue;
      const k = `${month},${csvCell(s.ex)}`, m = by[k] || (by[k] = {sessions: 0, max: 0, volume: 0});
      if (!seen.has(s.ex)) { seen.add(s.ex); m.sessions++; }
      if (!assisted(s.ex)) { m.max = Math.max(m.max, e1rm(s.kg, s.reps)); m.volume += (s.kg || 0) * (s.reps || 0); }
    }
  }
  const rows = Object.keys(by).sort().slice(-600).map(k => `${k},${by[k].sessions},${round(by[k].max) || ''},${round(by[k].volume, 0) || ''}`);
  return rows.length ? `\nMonthly bests over the whole history: for each exercise, workouts that month, best estimated one-rep max (kg) and total weight x reps (kg). Warm-ups left out. The current month is not finished.\nmonth,exercise,sessions,best_est_1rm_kg,volume_kg\n${rows.join('\n')}` : '';
}

/* ---------- jobs that use it ---------- */
let asks = readJson('asks', {list: []});
const saveAsks = list => { asks = {list: list.slice(-20)}; Native.write('asks', JSON.stringify(asks)); redraw(); };
async function askData(q) {
  const id = uid(), put = o => saveAsks(asks.list.map(a => (a.id === id ? {...a, ...o} : a)));
  saveAsks([...asks.list, {id, q, at: Date.now(), status: 'working'}]);
  try { put({...(await answerQuestion(q, snapshot(42, q) + (avoidText() ? `\n\nI don't eat: ${avoidText()}` : ''), review1().model, sendTo(review1()))), status: 'done'}); } catch (e) { put({status: 'failed', error: e.message}); }
}
async function reviewWorkout(id) {
  const w = training.list.find(x => x.id === id), k = dayKey(new Date(w.start)), names = new Set(blocksOf(w).map(b => b.ex)), x = trainingLog().find(l => l.w.id === id);
  const lines = v => blocksOf(v).filter(b => names.has(b.ex)).map(b => `${b.ex}: ${b.sets.map(s => `${s.type === 'warmup' ? 'warm-up ' : ''}${setText(s, findExercise(b.ex).kind, assisted(b.ex), b.side)}${s.rpe ? ` RPE ${s.rpe}` : s.left !== undefined && s.left !== null ? ` (${s.left}${s.left >= 12 ? ' or more' : ''} reps left)` : ''}`).join(', ')}${b.note ? ` (note: ${b.note})` : ''}`);
  editSaved(id, c => { c.review = {status: 'working'}; });
  try {
    const past = training.list.filter(v => v.start < w.start && blocksOf(v).some(b => names.has(b.ex))).slice(-5).map(v => ({date: dayKey(new Date(v.start)), sets: lines(v)}));
    const r = await reviewSession({date: k, title: w.title, minutes: Math.round((w.end - w.start) / 60000), sets: lines(w), note: w.note || ''}, past, {food_before: x.fuel ? {carbs_g_in_4h: Math.round(x.fuel.carbs4), kcal_in_24h: Math.round(x.fuel.kcal24), hours_since_meal: round(x.fuel.since)} : 'not enough logged', morning_check_in: checkInBrief(k), aim: aimOf(settings.aim).words}, review1().model, sendTo(review1()));
    editSaved(id, c => { c.review = {...r, status: 'done'}; });
  } catch (e) { editSaved(id, c => { c.review = {status: 'failed', error: e.message}; }); }
}
let draftPlan = null; // routines Claude suggested, until they're saved or dismissed
async function planRoutines(ask) {
  draftPlan = {status: 'working', ask}; redraw();
  const recent = [...new Set(tracked().slice(-20).flatMap(w => blocksOf(w).map(b => b.ex)))], context = {sex: (profile || {}).sex, age: (profile || {}).age, weight_kg: (profile || {}).weight, aim: aimOf(settings.aim).words, exercises_done_recently: recent, ...((profile || {}).sport ? {sport: profile.sportName || 'yes', sport_sessions_a_week: profile.sport} : {})};
  try { draftPlan = {...(await buildRoutines(ask, context, allExercises().map(e => e.name), review1().model, sendTo(review1()))), status: 'done', ask}; } catch (e) { draftPlan = {status: 'failed', error: e.message, ask}; }
  redraw();
}
training.list.filter(w => (w.review || {}).status === 'working').forEach(w => editSaved(w.id, c => { c.review = {status: 'failed', error: 'Interrupted before it finished.'}; }));
if (asks.list.some(a => a.status === 'working')) saveAsks(asks.list.map(a => (a.status === 'working' ? {...a, status: 'failed', error: 'Interrupted before it finished.'} : a)));
// Last, because a workout in progress needs everything above to be loaded before it can suggest the next set.
tellPlatform();
onLogged();
