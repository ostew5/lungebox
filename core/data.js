'use strict';
/* The one place that joins food, training and body data into tidy tables. The Excel export, "Ask about your data" and any future
   connection (such as an MCP server) all read from here, so they can never disagree. One row per thing, one column per fact,
   blank for not recorded. Weights in kg, energy in kcal, times local. */
const round = (v, p = 1) => (v === null || v === undefined || !isFinite(v) ? null : Math.round(v * 10 ** p) / 10 ** p);

/** A total is unknown, not zero, when no food in it has a number. */
const sumOf = (items, k) => { const v = items.filter(i => i.per_basis && i.per_basis[k] !== null && i.per_basis[k] !== undefined); return v.length ? round(v.reduce((t, i) => t + i.per_basis[k] * i.quantity, 0)) : null; };
const EXPORTS = {food: ['Meals', 'Foods', 'Goals'], training: ['Workouts', 'Sets', 'Equipment', 'Muscle maps'], body: ['Body', 'Sleep'], strength: ['Strength']};
/** Which part of the export a column of Days or Workouts belongs to. */
const partOf = (sheet, h) => (sheet === 'Days' ? (/^(date|weekday)$/.test(h) ? '' : /^(workouts|training_|hard_sets|goal_training)/.test(h) ? 'training' : /^(weight_kg|body_fat|sleep|energy_1|soreness)/.test(h) ? 'body' : 'food') : sheet === 'Workouts' && /carbs_|kcal_|since_meal/.test(h) ? 'food' : '');
/** A last guard on every cell: blank rather than a number that can't be, or anything that isn't a value. Only changes against usual can be below 0. */
const cleanCell = (v, h) => (v === undefined || (v !== null && typeof v !== 'number' && typeof v !== 'string') || (typeof v === 'number' && (!Number.isFinite(v) || (v < 0 && h !== 'goal_change_kcal' && h !== 'vs_usual_pct'))) ? null : v);
/** from, to: first and last day to include, or '' for no limit. parts: which of EXPORTS to include, or null for all. */
function tables(from = '', to = '', parts = null) {
  const keys = allDays().filter(k => k >= from), N = NUTRIENTS, log = Object.fromEntries(trainingLog().map(x => [x.w.id, x])), lifts = training.list.filter(w => isDone(w) && dayKey(new Date(w.start)) >= from); // planned sessions haven't happened
  const every = [...new Set([...keys, ...Object.keys({...body.days, ...sleepLog.nights}).filter(k => k >= from), ...lifts.map(w => dayKey(new Date(w.start)))])].sort();
  const did = Object.fromEntries(cheatFacts().days.map(e => [e.k, e]));
  const c = (h, t, d, w) => ({h, t, d, w});
  const sheet = (name, about, cols, rows) => ({name, about, cols, rows});
  const src = {label: 'label', web: 'web', estimate: 'estimate', usda: 'usda', manual: 'manual'};
  const days = sheet('Days', 'One row per day, joining food, training and the check-in. Start here.', [c('date', 'date', 'Calendar day', 12), c('weekday', 'text', 'Mon to Sun'), c('meals_logged', 'int', 'Entries with food. A low number means the day is probably incomplete'),
    ...N.map(n => c(n.k, 'num', `${n.name} eaten`)), ...N.slice(0, 5).map(n => c(`goal_${n.k}`, 'num', `${n.name} goal on that day`)), c('goal_change_kcal', 'int', 'How much the calorie goal moved that day because of the days before. Already included in goal_energy_kcal'), c('goal_training_kcal', 'int', 'Extra calories that day for a hard session. Already included in goal_energy_kcal'), c('first_meal', 'time', 'Time of the first entry'), c('last_meal', 'time', 'Time of the last entry'), c('creatine_g', 'num', 'Creatine taken'), c('cheat_day', 'text', 'yes if marked as a cheat day. What was eaten is then unknown, and any food logged is only part of it'), c('cheat_extra_kcal', 'int', 'Best guess at how far over a usual day a cheat day was, from the weigh-ins after it. Rough: often out by 1,000'),
    c('workouts', 'int', 'Number of workouts'), c('training_minutes', 'int', 'Total workout time'), c('training_volume_kg', 'num', 'Weight times reps over working sets. Dumbbell pairs count both hands'), c('hard_sets', 'int', 'Working sets, warm-ups excluded'), c('training_load', 'int', 'Sport sessions: minutes times effort (session-RPE)'),
    c('weight_kg', 'num', 'Exact morning weight'), c('body_fat_pct', 'num', 'Body fat'), c('sleep_hours', 'num', 'Sleep the night before'), c('energy_1_5', 'int', 'Self-rated, 5 is best'), c('soreness_1_5', 'int', 'Self-rated, 5 is most sore')],
  every.map(k => { const d = loadDay(k), m = d.meals.filter(x => x.items && x.items.length), b = body.days[k] || {}, ws = lifts.filter(w => dayKey(new Date(w.start)) === k), g = shownGoals(k);
    return [k, keyDate(k).toLocaleDateString('en-AU', {weekday: 'short'}), m.length, ...N.map(n => sumOf(m.flatMap(x => x.items), n.k)), ...N.slice(0, 5).map(n => g[n.k] || null), g.change || null, fuelFor(k).kcal || null, m.length ? m[0].time : null, m.length ? m[m.length - 1].time : null, creatineOf(d) || null, d.cheat ? 'yes' : null, d.cheat && did[k] && did[k].ready ? cheatRange(did[k]).mid : null,
      ws.length, ws.length ? ws.reduce((s, w) => s + sessionMinutes(w), 0) : null, ws.some(hasSets) ? round(ws.reduce((s, w) => s + volume(w), 0)) : null, ws.some(hasSets) ? ws.reduce((s, w) => s + flatSets(w).filter(x => !x.warm).length, 0) : null, ws.some(w => w.sport) ? ws.reduce((s, w) => s + (w.sport ? sessionLoad(minutesOf(w), w.sport.effort) : 0), 0) : null,
      b.approx ? null : b.kg, b.fat && b.fat.pct, round(sleptOn(k)), b.energy, b.soreness]; }));
  const each = keys.flatMap(k => loadDay(k).meals.filter(m => m.items && m.items.length).map(m => ({k, m})));
  const meals = sheet('Meals', 'One row per logged meal.', [c('meal_id', 'text', 'Joins to Foods', 16), c('date', 'date', 'Day eaten', 12), c('time', 'time', 'Time eaten'), c('name', 'text', 'Title', 34), c('description', 'text', 'What was eaten', 46), ...N.map(n => c(n.k, 'num', `${n.name} in the meal`)),
    c('foods', 'int', 'Number of foods'), c('photos', 'int', 'Number of photos'), c('sources', 'text', 'label, web, estimate, usda (food list), manual (typed in), or a mix', 18), c('repeat', 'text', 'yes if copied from an earlier meal'), c('read_by', 'text', 'Claude model', 18), c('note', 'text', 'What you typed or said', 40)],
  each.map(({k, m}) => [m.id, k, m.time, m.name, m.description || '', ...N.map(n => sumOf(m.items, n.k)), m.items.length, m.photos.length, [...new Set(m.items.map(i => src[i.source] || i.source))].join(', '), m.again ? 'yes' : 'no', m.model || '', m.note || '']));
  const foods = sheet('Foods', 'One row per food in a meal, with where its numbers came from.', [c('meal_id', 'text', 'Joins to Meals', 16), c('date', 'date', 'Day eaten', 12), c('time', 'time', 'Time eaten'), c('food', 'text', 'Food or product', 34), c('basis', 'text', 'What one unit is', 22), c('quantity', 'num', 'How many units'), ...N.map(n => c(n.k, 'num', `${n.name} eaten (already multiplied by quantity). Blank if unknown`)),
    c('source', 'text', 'label = read from a photo, web = found online, estimate = best guess, usda = from the food list (USDA food data), manual = typed in'), c('source_detail', 'text', 'What the source was', 44), c('source_url', 'text', 'Web page used', 40), c('confidence', 'text', 'high, medium or low'), c('edited', 'text', 'yes if you changed the numbers')],
  each.flatMap(({k, m}) => m.items.map(i => [m.id, k, m.time, i.name, i.basis, i.quantity, ...N.map(n => (i.per_basis[n.k] === null || i.per_basis[n.k] === undefined ? null : round(i.per_basis[n.k] * i.quantity))), src[i.source] || i.source, i.source_detail || '', i.link ? i.link.url : '', i.confidence || '', i.edited ? 'yes' : 'no'])));
  const workouts = sheet('Workouts', 'One row per workout, with what was eaten before it.', [c('workout_id', 'text', 'Joins to Sets', 16), c('date', 'date', 'Day', 12), c('start', 'datetime', 'Start', 17), c('minutes', 'int', 'Length'), c('title', 'text', 'Name', 26), c('gym', 'text', 'Where, if set', 18), c('from', 'text', 'lungebox, hevy, import or phone'), c('hard_sets', 'int', 'Working sets'), c('volume_kg', 'num', 'Weight times reps'), c('records', 'int', 'Personal records set'),
    c('vs_usual_pct', 'num', 'Best efforts compared with the last three goes at the same exercises'), c('carbs_4h_before_g', 'num', 'Carbs in the 4 hours before'), c('kcal_4h_before', 'num', 'Energy in the 4 hours before'), c('kcal_24h_before', 'num', 'Energy in the 24 hours before'), c('hours_since_meal', 'num', 'Since the last meal of 100 kcal or more'), c('note', 'text', 'Your note', 36), c('kind', 'text', 'gym, or the kind of sport session'), c('effort', 'text', 'Sport only: easy, moderate, hard or all out, by how you felt'), c('session_load', 'int', 'Sport only: minutes times effort out of 10 (session-RPE)')],
  lifts.map(w => { const x = log[w.id] || {}, f = x.fuel || {}, on = hasSets(w); return [w.id, dayKey(new Date(w.start)), w.start, sessionMinutes(w), w.title || w.type, gymName(w.gym), w.from === 'forkcast' ? 'lungebox' : w.from, on ? flatSets(w).filter(s => !s.warm).length : null, on ? round(volume(w)) : null, w.records ? w.records.length : null, x.perf === null || x.perf === undefined ? null : round(x.perf * 100), round(f.carbs4), round(f.kcal4, 0), round(f.kcal24, 0), round(f.since), w.note || '', w.sport ? w.sport.kind : 'gym', w.sport ? w.sport.effort : '', w.sport ? sessionLoad(minutesOf(w), w.sport.effort) : null]; }));
  const sets = sheet('Sets', 'One row per set.', [c('workout_id', 'text', 'Joins to Workouts', 16), c('date', 'date', 'Day', 12), c('exercise', 'text', 'Exercise', 34), c('muscle', 'text', 'Main muscle', 13), c('equipment', 'text', 'Equipment', 13), c('exercise_order', 'int', 'Position in the workout'), c('set_number', 'int', 'Position in the exercise'), c('set_type', 'text', 'normal, warmup, drop or failure'), c('weight_kg', 'num', 'Load. Blank for bodyweight. Dumbbells: each hand. On assisted exercises, the help given'), c('reps', 'int', 'Repetitions'), c('rpe', 'num', 'Effort out of 10'), c('seconds', 'int', 'Time'), c('distance_km', 'num', 'Distance'), c('est_1rm_kg', 'num', 'Estimated one-rep max (Epley), sets of 1 to 15 reps'), c('superset', 'text', 'Same letter = done together'), c('reps_left', 'int', 'How many more you said you could have done. 12 means 12 or more'), c('suggested_kg', 'num', 'Weight the strength model suggested for this set'), c('suggested_reps', 'int', 'Reps it expected at that weight'), c('per_side', 'text', 'yes if reps are for each side'), c('note', 'text', 'Your note on this exercise, on its first set', 36), ...SIDES.flatMap(([, n]) => [c(`${n}_kg`, 'num', 'Only where the sides differed. weight_kg and reps are then the weaker side'), c(`${n}_reps`, 'int', `Repetitions, ${n} side`), c(`${n}_seconds`, 'int', `Time, ${n} side`)])],
  lifts.flatMap(w => blocksOf(w).flatMap((b, i) => { const e = findExercise(b.ex); return b.sets.map((s, j) => [w.id, dayKey(new Date(w.start)), b.ex, e.muscle, e.equip, i + 1, j + 1, s.type, s.kg, s.reps, s.rpe, s.secs, s.km, s.type === 'warmup' || assisted(b.ex) ? null : round(e1rm(s.kg, s.reps)) || null, b.ss || '', s.left, s.sug ? s.sug.kg : null, s.sug ? s.sug.reps : null, b.side ? 'yes' : '', j ? '' : b.note || '', ...SIDES.flatMap(([k]) => (s[k] ? [s[k].kg, s[k].reps, s[k].secs] : [null, null, null]))]); })));
  const kit = gear.list, feel = Object.fromEntries(kit.map(g => [g.name, modelled(g) ? machineFeel(g) : null])), pc = v => round(v * 100);
  const equip = sheet('Equipment', 'One row per machine or exercise you added.', [c('exercise', 'text', 'Joins to exercise in Sets', 34), c('gym', 'text', 'Where the machine is. Blank for free weights', 18), c('kind_of', 'text', 'The library exercise it matches. Machines that share one are compared', 30), c('equipment', 'text', 'Equipment', 13), c('brand', 'text', 'From the sticker', 16), c('model', 'text', 'From the sticker', 16), c('step_kg', 'num', 'Gap between weights'), c('reps_from', 'int', 'Rep range now'), c('reps_to', 'int', 'Rep range now'), c('range_from', 'text', 'Where the range came from: goal, style (similar exercises), learned, you or lock (fixed by you)'), c('added', 'datetime', 'When you added it', 17), c('sessions', 'int', 'Workouts it was used in'),
    c('machine_factor_pct', 'num', 'How much more weight you move on it than on a typical one of its kind. Blank until three sessions'), c('factor_uncertainty_pct', 'num', 'One standard deviation')],
  allExercises().map(e => { const g = e.gear, f = feel[g.name]; return [g.name, gymName(g.gym), g.type || '', g.equip, g.brand, g.model, g.kind === 'w' ? round(g.stepSet ? g.step : stepOf(g), 2) : null, ...(modelled(g) ? (r => [r.lo, r.hi, r.how])(rangeFor(g.name)) : [null, null, '']), g.added, e.used ? e.used.n : 0, f ? pc(f.by) : null, f ? pc(f.sd) : null]; }));
  const maps = sheet('Muscle maps', 'How each exercise is split across muscles: where it started, and what your training suggests now.', [c('exercise', 'text', 'Joins to Equipment', 34), c('muscle', 'text', 'Muscle', 13), c('start_pct', 'num', 'Share it began with'), c('now_pct', 'num', 'Share now. The same until there is good evidence it differs'), c('learned', 'text', 'yes if your training changed it')],
  kit.flatMap(g => { const m = muscleMap(g); return [...new Set([...Object.keys(m.start), ...Object.keys(m.now)])].map(x => [g.name, x, pc(m.start[x] || 0), pc(m.now[x] || 0), m.moved ? 'yes' : 'no']); }));
  const power = sheet('Strength', 'Estimated strength of each muscle after each workout, from the strength model.', [c('date', 'date', 'Day', 12), c('muscle', 'text', 'Muscle', 13), c('strength_index', 'num', '100 = a typical beginner of your size. Changes over time mean more than the level'), c('uncertainty_pct', 'num', 'One standard deviation')],
  strengthHistory().filter(x => dayKey(new Date(x.t)) >= from).flatMap(x => x.by.map(m => [dayKey(new Date(x.t)), m.muscle, round(m.index), pc(m.sd)])));
  const T = ['neck', 'waist', 'hip', 'chest', 'arm', 'thigh'];
  const bodySheet = sheet('Body', 'One row per check-in.', [c('date', 'date', 'Day', 12), c('weight_kg', 'num', 'Weight'), c('approximate', 'text', 'yes if the weight was a rough number'), c('height_cm', 'num', 'Height'), c('body_fat_pct', 'num', 'Body fat'), c('body_fat_method', 'text', 'dexa, tape, calipers, scale or look. Only compare the same method', 16), ...T.map(x => c(`${x}_cm`, 'num', `${x[0].toUpperCase()}${x.slice(1)} measurement`)), c('energy_1_5', 'int', '5 is best'), c('soreness_1_5', 'int', '5 is most sore'), c('note', 'text', 'Your note', 36), ...(cycled() ? [c('period_started', 'text', 'yes on the day a period started, as they noted it'), c('cycle_day', 'int', 'Day of their cycle, as they noted it')] : [])],
  Object.keys(body.days).filter(k => k >= from).sort().map(k => { const b = body.days[k], tp = b.tape || {}; return [k, b.kg, b.kg ? (b.approx ? 'yes' : 'no') : '', b.height, b.fat && b.fat.pct, b.fat ? b.fat.method : '', ...T.map(x => tp[x]), b.energy, b.soreness, b.note || '', ...(cycled() ? [b.period ? 'yes' : null, b.cycleDay] : [])]; }));
  const SOURCE = {phone: 'phone', health: 'health app', you: 'typed'};
  const nights = sheet('Sleep', 'One row per night, dated by the day of waking.', [c('date', 'date', 'Day of waking', 12), c('sleep_hours', 'num', 'Hours asleep'), c('asleep_at', 'datetime', 'Start of the night', 17), c('woke_at', 'datetime', 'End of the night', 17), c('times_up', 'int', 'Times the phone was used in the night'), c('source', 'text', 'phone = estimated from when the phone was put down and picked up, health app = a watch or another app, typed = entered by hand', 12)],
  Object.keys(sleepLog.nights).filter(k => k >= from).sort().map(k => { const n = sleepLog.nights[k]; return [k, round(n.h, 2), n.from, n.to, n.by === 'phone' ? n.woke || 0 : null, SOURCE[n.by]]; }));
  const goalSheet = sheet('Goals', 'Every goal, with the date it was set.', [c('set_on', 'date', 'Day the goal was set', 12), c('nutrient', 'text', 'Column name in Days', 18), c('goal', 'num', 'Daily amount'), c('kind', 'text', 'target = land near it, reach = at least, limit = at most, flex = a guide')],
  ((settings.goalLog || []).length ? settings.goalLog : [{date: today(), goals: settings.goals}]).flatMap(x => N.filter(n => x.goals[n.k]).map(n => [x.date, n.k, round(x.goals[n.k]), n.kind])));
  const wanted = s => !parts || s.name === 'Days' || parts.some(p => EXPORTS[p].includes(s.name));
  const data = [days, meals, foods, workouts, sets, equip, maps, power, bodySheet, nights, goalSheet].filter(wanted).map(s => {
    const d = s.cols.findIndex(x => x.h === 'date'), keep = s.cols.map((x, i) => i).filter(i => { const p = partOf(s.name, s.cols[i].h); return !parts || !p || parts.includes(p); });
    return {...s, cols: keep.map(i => s.cols[i]), rows: s.rows.filter(r => !to || d < 0 || r[d] <= to).map(r => keep.map(i => cleanCell(r[i], s.cols[i].h)))};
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
const unformula = v => (typeof v === 'string' && /^[=+\-@\t\r]/.test(v) && !(v.trim() && isFinite(Number(v))) ? `'${v}` : typeof v === 'object' ? JSON.stringify(v) : String(v));
const csvCell = v => (v === null || v === undefined ? '' : /[",\n\r]/.test(unformula(v)) ? `"${unformula(v).replace(/"/g, '""')}"` : unformula(v));
/** Every table as its own CSV, in one zip. */
const csvZip = list => zipFiles(Object.fromEntries(list.map(s => [`${s.name}.csv`, [s.cols.map(c => c.h), ...s.rows.map(r => r.map((v, i) => (s.cols[i].t === 'datetime' && v ? `${dayKey(new Date(v))} ${hhmm(new Date(v))}` : v)))].map(r => r.map(csvCell).join(',')).join('\n')])));
/* ---------- the same tables, cut down to what a question needs ---------- */
const MONTH_NAMES = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** Words in a question that point at muscles. */
const BODY_WORDS = {chest: ['Chest'], back: ['Lats', 'Upper back', 'Lower back'], legs: ['Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves'], shoulder: ['Shoulders'], arm: ['Biceps', 'Triceps'], bicep: ['Biceps'], tricep: ['Triceps'], core: ['Core'], ab: ['Core'], glute: ['Glutes'], quad: ['Quads'], hamstring: ['Hamstrings'], calf: ['Calves'], calve: ['Calves']};
/** Words too common in exercise names to say which one is meant. */
const COMMON_WORDS = new Set(['press', 'curl', 'row', 'raise', 'extension', 'fly', 'pull', 'push', 'up', 'down', 'machine', 'barbell', 'dumbbell', 'cable', 'bodyweight', 'single', 'leg', 'seated', 'standing', 'incline', 'decline', 'lying', 'back', 'chest', 'triceps', 'bicep', 'calf', 'hip', 'plate', 'training', 'match', 'over', 'bent', 'straight', 'arm', 'rear', 'front', 'side', 'lateral', 'walk', 'jump']);
/** How far back a question reaches and which days, exercises and muscles it names. exercises = every name it could mean. */
function askedAbout(question, exercises = []) {
  const q = String(question || '').toLowerCase(), t = today(), now = keyDate(t), ago = k => Math.round((now - keyDate(k)) / 86400000), words = new Set(wordsOf(q));
  let back = 0, m;
  if (/all[ -]time|\bever\b|since (i )?(started|began)|whole history/.test(q)) back = 3650;
  else if (/(this|last|past) year|12 months|since last year/.test(q)) back = 366;
  else if ((m = new RegExp(`\\b(?:since|in|from|during|back to) (${MONTH_NAMES.join('|')})`).exec(q))) { const n = MONTH_NAMES.indexOf(m[1]); back = ago(dayKey(new Date(now.getFullYear() - (n > now.getMonth() ? 1 : 0), n, 1))); }
  else if ((m = /(?:last|past) (\d+|couple of|few|two|three|four|six|) ?(day|week|month|fortnight)/.exec(q))) back = (+m[1] || {'couple of': 2, two: 2, few: 3, three: 3, four: 4, six: 6}[m[1]] || 1) * {day: 1, week: 7, fortnight: 14, month: 31}[m[2]];
  else if (/this month/.test(q)) back = 31;
  else if (/\b(this|my|the) week\b|fortnight|today|yesterday/.test(q)) back = 14;
  const named = new Set();
  ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'].forEach((d, i) => { if (new RegExp(`\\b${d}`).test(q)) named.add(shift(t, -((now.getDay() - i + 7) % 7))); });
  if (/\btoday\b|\btonight\b/.test(q)) named.add(t);
  if (/yesterday/.test(q)) named.add(shift(t, -1));
  for (const x of q.match(/\d{4}-\d\d-\d\d/g) || []) named.add(x);
  if (/\b(this|my|the|last|past) week\b/.test(q)) for (let n = 0; n < 8; n++) named.add(shift(t, -n));
  const hits = exercises.filter(e => { if (typeof e !== 'string') return false; const base = wordsOf(e.replace(/\(.*?\)|,.*$/g, ' ')); return base.length && (base.every(w => words.has(w)) || base.some(w => !COMMON_WORDS.has(w) && words.has(w))); });
  const muscles = new Set([...words].flatMap(w => BODY_WORDS[w] || []).concat(q.includes('arms') ? BODY_WORDS.arm : []));
  const food = /\b(eat|eating|ate|food|meals?|diet|protein|calories?|kcal|energy|carbs?|fats?|fibre|sugar|sodium|salt|fuel\w*|breakfast|lunch|dinner|snacks?|cut|bulk|deficit|surplus)\b/.test(q);
  const training = hits.length > 0 || muscles.size > 0 || /\b(train\w*|lift\w*|gym|workouts?|sessions?|exercises?|stall\w*|progress\w*|strength|stronger|reps?|sets|load|recover\w*|muscles?|pbs?|prs?|record|push|pull|volume)\b/.test(q);
  const weighed = /\b(body ?fat|weigh\w*|lean|waist|measure\w*|sleep\w*|slept|sore\w*|tired)\b|my weight/.test(q);
  // Nothing in particular named, so a bit of everything.
  const general = !food && !training && !weighed;
  // A short period still gets a fortnight, so there's something to compare it with.
  return {days: back ? Math.min(3650, Math.max(14, back)) : 42, named: new Set([...named].filter(k => k <= t)), exercises: hits, muscles, food: food || general, training: training || general, weighed: weighed || general, fine: /fibre|sugar|sodium|salt|saturated/.test(q)};
}
const didShort = s => `${s.kg ? `${s.kg}×` : ''}${s.reps ?? [s.km ? `${s.km} km` : '', s.secs ? `${s.secs} s` : ''].filter(Boolean).join(' in ')}`;
const setShort = s => `${s.type === 'warmup' ? 'warm-up ' : ''}${s.l ? `L ${didShort(s.l)} R ${didShort(s.r)}` : didShort(s)}${s.rpe ? ` RPE ${s.rpe}` : s.left !== undefined && s.left !== null ? ` (${s.left} left)` : ''}`;
/** The smallest weight jump: the equipment's, or a finer one you've really made. */
function weightStep(name) {
  const g = findExercise(name).gear;
  if (!g || !['w', 'b'].includes(g.kind)) return 0;
  const kgs = [...new Set(tracked().flatMap(w => blocksOf(w).filter(b => b.ex === name).flatMap(b => b.sets.filter(s => s.type !== 'warmup' && s.kg > 0).map(s => s.kg))))].sort((a, b) => a - b);
  // Nothing has ever been added to this bodyweight movement, so there's no step to speak of.
  return g.kind === 'b' && !kgs.length ? 0 : Math.min(g.step || usualStep(g.equip), ...kgs.slice(1).map((v, i) => Math.round((v - kgs[i]) * 100) / 100).filter(v => v >= 1));
}
/** "target 5-8 reps, weight step 2.5 kg", or '' for anything not lifted. A routine's own range (on the block) comes first. */
function targetWords(name, block = null) {
  const e = findExercise(name);
  if (e.kind !== 'w' && e.kind !== 'b') return '';
  const r = rangeFor(name, block), step = weightStep(name);
  return `target ${r.lo}-${r.hi} reps${step ? `, weight step ${step} kg` : ''}`;
}
/** Runs of dates as "a to b", so long gaps stay short. */
const dayRuns = keys => keys.reduce((r, k) => { const last = r[r.length - 1]; if (last && shift(last[1], 1) === k) last[1] = k; else r.push([k, k]); return r; }, []).map(([a, b]) => (a === b ? a : `${a} to ${b}`)).join(', ');
const csvTable = (title, head, rows) => {
  const keep = head.map((h, i) => i).filter(i => rows.some(r => r[i] !== null && r[i] !== undefined && r[i] !== ''));
  return rows.length ? `\n${title}\n${keep.map(i => head[i]).join(',')}\n${rows.map(r => keep.map(i => csvCell(r[i])).join(',')).join('\n')}` : '';
};
/** What Claude is sent with a question: full rows for what it names, short summaries for the rest, as far back as it asks. */
function snapshot(question = '') {
  const lifts = training.list.filter(isDone), planned = training.list.filter(w => !isDone(w)), names = [...new Set([...lifts.flatMap(w => blocksOf(w).map(b => b.ex)), ...gear.list.map(g => g.name)])];
  const a = askedAbout(question, names), t = today(), from = shift(t, -a.days), all = tables(from, '', null), of = n => all.find(s => s.name === n);
  const col = (sheet, h) => sheet.cols.findIndex(c => c.h === h), pick = (sheet, hs, rows) => rows.map(r => hs.map(h => r[col(sheet, h)]));
  const days = of('Days'), meals = of('Meals'), at = k => dayKey(new Date(k.start)), mine = lifts.filter(w => at(w) >= from);
  const logged = new Set(days.rows.filter(r => r[col(days, 'meals_logged')] || r[col(days, 'workouts')] || body.days[r[0]] || loadDay(r[0]).meals.length || isCheat(r[0])).map(r => r[0]));
  const everything = [...allDays().filter(k => isLogged(loadDay(k))), ...Object.keys(body.days), ...lifts.map(at)].sort(), first = everything[0] || t;
  const start = first > from ? first : from, span = []; for (let k = start; k <= t; k = shift(k, 1)) span.push(k);
  // Today isn't over, so it is never one of the days with nothing logged.
  const gaps = span.filter(k => k < t && !logged.has(k)), cheat = span.filter(isCheat), whole = span.filter(k => loadDay(k).complete && !isCheat(k)), p = profile || {};
  const out = [`${todayLine()} The time is ${hhmm(new Date())}, so today is not finished. ${clockAsk()}.${loadDay(t).complete ? ' They marked today\'s food as everything they ate.' : ''}${looksAhead(question) ? `\n${comingDays()}` : ''}`,
    `Person: ${JSON.stringify({sex: p.sex, age: p.age, height_cm: p.height, aim: aimOf(settings.aim).words, goals: settings.goals, ...(p.sport ? {sport: p.sportName || 'yes', sport_sessions_a_week: p.sport, usual_minutes: p.sportMins || 60} : {})})}`,
    planned.length ? `Planned, not done yet: ${planned.slice(0, 7).map(w => `${at(w)} ${w.title || w.type}, ${sessionMinutes(w)} min`).join('; ')}.` : '',
    whole.length ? `Marked as everything eaten that day: ${dayRuns(whole)}.` : '',
    cheat.length ? `Cheat days, when food wasn't logged on purpose, so what was eaten is unknown (never treat it as a low day or tell them off for it): ${cheat.map(k => { const e = cheatFacts().days.find(x => x.k === k && x.ready), r = e && cheatRange(e); return r ? `${k} (their weigh-ins since suggest ${r.lo} to ${r.hi} kcal over a usual day)` : k; }).join(', ')}.` : '',
    `The tables cover ${start} to ${t}. ${first < from ? `There are older records${a.training ? ', only in the monthly bests' : ', not sent'}.` : `Nothing was recorded before ${first}.`}${gaps.length ? `\nNothing logged at all (unknown, not rest days)${gaps.some(k => sleptOn(k) !== undefined) ? ', apart from sleep' : ''}: ${dayRuns(gaps)}.` : ''}`];
  // Days, or weeks once that would run to pages.
  const nutrients = !a.food ? ['energy_kcal', 'protein_g'] : NUTRIENTS.slice(0, a.fine ? NUTRIENTS.length : 5).map(n => n.k);
  const varies = h => new Set(days.rows.map(r => r[col(days, h)]).filter(v => v !== null)).size > 1;
  const dayCols = ['date', 'weekday', 'meals_logged', ...nutrients, ...['goal_energy_kcal', 'goal_protein_g'].filter(varies), 'workouts', 'training_minutes', 'training_load', ...(a.training ? ['hard_sets', 'training_volume_kg'] : []), 'weight_kg', 'body_fat_pct', 'sleep_hours', 'energy_1_5', 'soreness_1_5'];
  const long = a.days > 62, wanted = days.rows.filter(r => (logged.has(r[0]) || sleptOn(r[0]) !== undefined) && (!long || a.named.has(r[0])));
  if (long) {
    const weeks = {};
    for (const r of days.rows.filter(r => logged.has(r[0]) || sleptOn(r[0]) !== undefined)) { const d = keyDate(r[0]); (weeks[shift(r[0], -((d.getDay() + 6) % 7))] = weeks[shift(r[0], -((d.getDay() + 6) % 7))] || []).push(r); }
    const mean = (rows, h) => { const v = rows.map(r => r[col(days, h)]).filter(x => x !== null && x !== undefined); return v.length ? round(v.reduce((x, y) => x + y, 0) / v.length) : null; }, total = (rows, h) => rows.reduce((s, r) => s + (r[col(days, h)] || 0), 0);
    out.push(csvTable('Weeks (by Monday). Food averages are over days with meals.', ['week', 'days_with_food', 'avg_kcal', 'avg_protein_g', 'workouts', 'hard_sets', 'avg_weight_kg', 'avg_sleep_hours'],
      Object.entries(weeks).map(([k, rows]) => { const fed = rows.filter(r => r[col(days, 'meals_logged')] && !isCheat(r[0])); return [k, fed.length, mean(fed, 'energy_kcal'), mean(fed, 'protein_g'), total(rows, 'workouts'), total(rows, 'hard_sets'), mean(rows, 'weight_kg'), mean(rows, 'sleep_hours')]; })));
  }
  if (wanted.length) out.push(csvTable('Days', dayCols, pick(days, dayCols, wanted)));
  // Meals: the named days, or the last week when food is the question.
  const mealDays = a.named.size ? a.named : new Set(a.food ? span.slice(-7) : []), mealCols = ['date', 'time', 'name', ...NUTRIENTS.slice(0, a.fine ? NUTRIENTS.length : 4).map(n => n.k), 'note'];
  if (a.food) out.push(csvTable('Meals', mealCols, pick(meals, mealCols, meals.rows.filter(r => mealDays.has(r[col(meals, 'date')])))));
  // Workouts and exercises.
  if (a.training) {
    const shown = mine.filter((w, i) => a.named.has(at(w)) || (!a.exercises.length && i >= mine.length - 12));
    out.push(csvTable('Workouts', ['date', 'start', 'minutes', 'title', 'sport', 'effort_how_it_felt', 'records', 'note'], shown.map(w => [at(w), hhmm(new Date(w.start)), sessionMinutes(w), w.title || w.type, w.sport ? w.sport.kind : '', w.sport ? w.sport.effort : '', w.records ? w.records.length : null, w.note || ''])));
  }
  const by = {};
  for (const w of mine) for (const b of blocksOf(w)) if (b.sets.length) (by[b.ex] = by[b.ex] || []).push({date: at(w), sets: b.sets, note: b.note, side: b.side});
  const best = x => { const work = x.sets.filter(s => s.type !== 'warmup'), good = work.filter(s => s.reps !== 0), help = good.length ? good : x.sets; return setShort(help.reduce((m, s) => (!m || (s.kg || 0) > (m.kg || 0) || ((s.kg || 0) === (m.kg || 0) && (s.reps || s.secs || 0) > (m.reps || m.secs || 0)) ? s : m), null)); };
  const lines = Object.entries(by).map(([ex, list]) => {
    const e = findExercise(ex), full = a.exercises.includes(ex), some = full ? list.slice(-150) : list.filter(x => a.named.has(x.date));
    if (!a.training && !some.length) return '';
    const head = `${ex} (${[e.muscle, e.kind === 'b' && list.some(x => x.sets.some(s => s.kg)) ? 'bodyweight, kg is added' : '', list.some(x => x.side) ? 'reps are each side' : '', targetWords(ex)].filter(Boolean).join('; ')}): ${list.length} ${list.length === 1 ? 'session' : 'sessions'} ${list[0].date}${list.length > 1 ? ` to ${list[list.length - 1].date}, top set ${best(list[0])} then ${best(list[list.length - 1])}` : `, top set ${best(list[0])}`}`;
    return [head, ...some.map(x => `  ${x.date}: ${x.sets.map(setShort).join(', ')}${x.note ? ` (note: ${x.note})` : ''}`)].join('\n');
  }).filter(Boolean);
  if (lines.length) out.push(`\nExercises (sets are kg×reps, L and R where the left and right sides differed)\n${lines.join('\n')}`);
  const unused = gear.list.filter(g => !by[g.name]).map(g => g.name);
  if (a.training && !a.exercises.length && unused.length) out.push(`Added but not used in this time: ${unused.join('; ')}.`);
  const muscles = a.muscles.size ? a.muscles : new Set(a.exercises.map(x => findExercise(x).muscle)), history = a.training ? strengthHistory().filter(x => dayKey(new Date(x.t)) >= from) : [];
  const levels = {};
  for (const x of history) for (const m of x.by) if (!muscles.size || muscles.has(m.muscle)) (levels[m.muscle] = levels[m.muscle] || []).push(Math.round(m.index));
  if (Object.keys(levels).length) out.push(`\nStrength index, first to latest (100 = a typical beginner your size): ${Object.entries(levels).map(([m, v]) => `${m} ${v[0]} to ${v[v.length - 1]}`).join(', ')}`);
  const check = of('Body'), tape = check.cols.map(c => c.h).filter(h => /_cm$|body_fat/.test(h) && h !== 'height_cm');
  // Cycle notes only while tracking is on, and only with a question about training or energy.
  const cycle = asksCycle(question) ? ['period_started', 'cycle_day'].filter(h => col(check, h) >= 0) : [], checkCols = ['date', ...(a.weighed ? tape : []), ...cycle, 'note'];
  if (a.weighed || cycle.length) out.push(csvTable('Body measurements', checkCols, pick(check, checkCols, check.rows).filter(r => r.slice(1).some(v => v !== null && v !== undefined && v !== ''))));
  // A year of monthly bests for what was named, or for everything; further back only when asked.
  if (a.training) out.push(monthlyBests(a.exercises, a.days > 366 ? '' : shift(t, -365).slice(0, 7)));
  return out.filter(Boolean).join('\n');
}

/** Each month's best for every exercise (or just those named) from a month on, small enough to send with a question. */
function monthlyBests(only = [], since = '') {
  const by = {};
  for (const w of training.list) {
    const month = dayKey(new Date(w.start)).slice(0, 7), seen = new Set();
    if (month < since) continue;
    for (const s of flatSets(w)) {
      if (s.warm || !(s.reps > 0 || s.secs > 0) || (only.length && !only.includes(s.ex))) continue;
      const k = `${month},${csvCell(s.ex)}`, m = by[k] || (by[k] = {sessions: 0, max: 0, volume: 0});
      if (!seen.has(s.ex)) { seen.add(s.ex); m.sessions++; }
      if (!assisted(s.ex)) { if (s.type !== 'drop') m.max = Math.max(m.max, e1rm(s.kg, s.reps)); m.volume += setVolume(s, s.side || eachHand(s.ex)); }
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
  try { put({...(await answerQuestion(q, snapshot(q) + (dietText() ? `\n\n${dietText()}` : ''), review1().model, sendTo(review1()))), status: 'done'}); } catch (e) { put({status: 'failed', error: e.message}); }
}
async function reviewWorkout(id) {
  const w = training.list.find(x => x.id === id), k = dayKey(new Date(w.start)), names = new Set(blocksOf(w).map(b => b.ex)), x = trainingLog().find(l => l.w.id === id);
  const loaded = (s, kind, help, side) => (kind === 'b' && s.kg && !help ? `+${kgText(s.kg)} added to bodyweight × ${s.reps} reps${side ? ' each side' : ''}` : setText(s, kind, help, side));
  const lines = v => blocksOf(v).filter(b => names.has(b.ex)).map(b => `${b.ex}${loadOf(b) < 1 ? ' (planned lighter than usual)' : ''}: ${b.sets.map(s => `${s.type === 'warmup' ? 'warm-up ' : ''}${loaded(s, findExercise(b.ex).kind, assisted(b.ex), b.side)}${s.rpe ? ` RPE ${s.rpe}` : s.left !== undefined && s.left !== null ? ` (${s.left}${s.left >= 12 ? ' or more' : ''} reps left)` : ''}`).join(', ')}${b.note ? ` (note: ${b.note})` : ''}`);
  editSaved(id, c => { c.review = {status: 'working'}; });
  try {
    const past = training.list.filter(v => v.start < w.start && blocksOf(v).some(b => names.has(b.ex))).slice(-5).map(v => ({date: dayKey(new Date(v.start)), sets: lines(v)}));
    const r = await reviewSession({date: namedDay(keyDate(k)), title: w.title, minutes: sessionMinutes(w), sets: lines(w), note: w.note || ''}, past, {targets: Object.fromEntries(blocksOf(w).map(b => [b.ex, targetWords(b.ex, b)]).filter(x => x[1])), food_before: x.fuel ? {carbs_g_in_4h: Math.round(x.fuel.carbs4), kcal_in_24h: Math.round(x.fuel.kcal24), hours_since_meal: round(x.fuel.since)} : 'not enough logged', morning_check_in: checkInBrief(k), aim: aimOf(settings.aim).words}, review1().model, sendTo(review1()));
    editSaved(id, c => { c.review = {...r, status: 'done'}; });
  } catch (e) { editSaved(id, c => { c.review = {status: 'failed', error: e.message}; }); }
}
let draftPlan = null; // routines Claude suggested, until they're saved or dismissed
/** What a plan can be built from: each machine once, the most used of its twins, and the muscles none of them train. */
function routineKit(list) {
  const kinds = {}, same = [];
  // Only machines: two barbell variants matched to one library name are still different lifts.
  for (const e of list) { const key = e.gear && e.gear.type && !isFree(e.gear) ? e.gear.type : e.name; (kinds[key] = kinds[key] || []).push(e); }
  const names = Object.values(kinds).map(x => { const top = [...x].sort((a, b) => ((b.used || {}).n || 0) - ((a.used || {}).n || 0))[0]; if (x.length > 1) same.push(top.name); return top.name; });
  const trained = new Set(list.flatMap(e => [e.muscle, ...(e.more || [])]));
  return {names, same, missing: trained.has('Full body') ? [] : PLAN_MUSCLES.filter(m => !trained.has(m))};
}
async function planRoutines(ask) {
  draftPlan = {status: 'working', ask}; redraw();
  const recent = [...new Set(tracked().slice(-20).flatMap(w => blocksOf(w).map(b => b.ex)))], context = {sex: (profile || {}).sex, age: (profile || {}).age, weight_kg: (profile || {}).weight, aim: aimOf(settings.aim).words, exercises_done_recently: recent, ...((profile || {}).sport ? {sport: profile.sportName || 'yes', sport_sessions_a_week: profile.sport} : {})};
  const done = workoutsOn(today()).filter(w => !w.planned);
  if (done.length) context.already_done_today = done.map(w => `${w.name}, ${w.started}`);
  const kit = routineKit(allExercises());
  try { draftPlan = {...(await buildRoutines(ask, context, kit.names, review1().model, sendTo(review1()), kit)), status: 'done', ask}; } catch (e) { draftPlan = {status: 'failed', error: e.message, ask}; }
  redraw();
}
training.list.filter(w => (w.review || {}).status === 'working').forEach(w => editSaved(w.id, c => { c.review = {status: 'failed', error: 'Interrupted before it finished.'}; }));
if (asks.list.some(a => a.status === 'working')) saveAsks(asks.list.map(a => (a.status === 'working' ? {...a, status: 'failed', error: 'Interrupted before it finished.'} : a)));
// Last, because a workout in progress needs everything above to be loaded before it can suggest the next set.
tellPlatform();
onLogged();
