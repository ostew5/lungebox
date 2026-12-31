'use strict';
/* Pure training maths: reading a Hevy export, scoring workouts, and comparing them with food. Times are epoch ms.
   workout = {id, start, end, title, type, from: 'forkcast' (logged in this app, under its old name)|'hevy'|'phone', blocks (from the tracker) or sets (imported)}. See workout.js. */
if (typeof require !== 'undefined' && typeof flatSets === 'undefined') Object.assign(globalThis, require('./workout.js'));
const HOUR = 3600000;

function parseCsv(text, sep = ',') {
  const rows = [], s = text.replace(/^\uFEFF/, ''), ends = c => c === undefined || c === sep || c === '\n' || c === '\r';
  let row = [], cell = '', q = false, open = 0;
  for (let i = 0; i < s.length || q; i++) {
    const c = s[i];
    if (q) {
      if (c === '"' && s[i + 1] === '"') { cell += '"'; i++; }
      else if (c !== undefined && c !== '"') cell += c;
      // A quote that never closes properly must not swallow the lines after it: that line is the broken one.
      else if (!ends(s[i + 1]) || c === undefined) {
        q = false;
        if (/[\r\n]/.test(cell)) { const nl = open + s.slice(open).search(/[\r\n]/); cell = s.slice(open + 1, nl); i = nl - 1; }
      } else q = false;
    } else if (c === '"') { q = true; open = i; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && s[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.length > 1 || row[0]) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell);
  if (row.length > 1 || row[0]) rows.push(row);
  return rows;
}
const MONTHS = 'jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
/** Which way round 03/04/2027 is, from the whole column: a part over 12 settles it, otherwise the phone's locale.
 *  {dayFirst, ambiguous}, or null when no date is written that way. */
function dateOrder(values, locale) {
  const parts = values.map(v => /^\s*(\d{1,2})[-/.](\d{1,2})[-/.](?:\d{4}|\d\d)\b/.exec(v || '')).filter(Boolean);
  if (!parts.length) return null;
  if (parts.some(m => +m[1] > 12)) return {dayFirst: true, ambiguous: false};
  if (parts.some(m => +m[2] > 12)) return {dayFirst: false, ambiguous: false};
  // Nobody writes month.day.year, so dots settle it too.
  if (parts.some(m => m[0].includes('.'))) return {dayFirst: true, ambiguous: false};
  let dayFirst = true;
  try { dayFirst = new Intl.DateTimeFormat(locale, {year: 'numeric', month: '2-digit', day: '2-digit'}).formatToParts(new Date(2000, 10, 25)).find(p => p.type === 'day' || p.type === 'month').type === 'day'; } catch (e) { /* no locale data: day first */ }
  return {dayFirst, ambiguous: true};
}
/** "28 Dec 2026, 18:05", "Dec 28, 2026, 6:05 PM", "28/12/2026 18:05" or ISO, read as local time. */
function hevyTime(s, dayFirst) {
  const at = (y, mo, d, h, mi) => { const x = new Date(+y < 100 ? 2000 + +y : +y, mo, +d, +h, +mi); return mo >= 0 && mo < 12 && x.getDate() === +d ? x.getTime() : NaN; };
  const clock = (h, ap) => (ap ? h % 12 + (/pm/i.test(ap) ? 12 : 0) : +h);
  let m;
  if ((m = /^(\d{1,2}) ([a-z]{3})[a-z]*\.? (\d{4}),? +(\d{1,2}):(\d\d)/i.exec(s))) return at(m[3], MONTHS.indexOf(m[2].toLowerCase()), m[1], m[4], m[5]);
  if ((m = /^([a-z]{3})[a-z]*\.? (\d{1,2}),? (\d{4}),? +(\d{1,2}):(\d\d) ?(am|pm)?/i.exec(s))) return at(m[3], MONTHS.indexOf(m[1].toLowerCase()), m[2], clock(m[4], m[6]), m[5]);
  if ((m = /^(\d{4})-(\d\d)-(\d\d)[T ](\d\d):(\d\d)/.exec(s))) return at(m[1], m[2] - 1, m[3], m[4], m[5]);
  if (!(m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4}|\d\d)(?:,? +(\d{1,2}):(\d\d)(?::\d\d)? ?(am|pm)?)?$/i.exec(s))) return NaN;
  const dmy = +m[1] > 12 || (dayFirst && +m[2] <= 12);
  return at(m[3], (dmy ? +m[2] : +m[1]) - 1, dmy ? m[1] : m[2], m[4] ? clock(m[4], m[6]) : 12, m[5] || 0);
}
/** Workouts from Hevy's "Export workouts" file, or null if it isn't one. dayFirst overrides how 03/04 dates are read. */
function parseHevy(text, dayFirst) {
  const rows = parseCsv(text), head = (rows.shift() || []).map(h => h.trim().toLowerCase()), at = n => head.indexOf(n);
  const [T, S, E, X, R, K] = ['title', 'start_time', 'end_time', 'exercise_title', 'reps', 'set_type'].map(at), kg = at('weight_kg'), lb = at('weight_lbs');
  if (S < 0 || X < 0 || R < 0 || (kg < 0 && lb < 0)) return null;
  const by = {}, num = v => (v === undefined || v.trim() === '' || !(Number.isFinite(+v) && +v >= 0) ? null : +v), order = dateOrder(rows.map(r => r[S]));
  if (dayFirst === undefined) dayFirst = !!order && order.dayFirst;
  let unread = 0;
  for (const r of rows) {
    const start = hevyTime((r[S] || '').trim(), dayFirst), end = hevyTime((r[E] || '').trim(), dayFirst), ex = named(r[X]);
    let reps = num(r[R]), secs = num(r[at('duration_seconds')]), km = num(r[at('distance_km')]) ?? (num(r[at('distance_miles')]) === null ? null : num(r[at('distance_miles')]) * 1.609344);
    if (reps > 1000) reps = null;
    // A 0 next to a real number is just an empty column. A 0 on its own is a set that was missed.
    if (secs > 0 || km > 0) { reps = reps || null; secs = secs || null; km = km || null; } else if (reps !== null) secs = km = null;
    if (!isFinite(start) || !ex || (reps === null && secs === null && km === null)) { unread++; continue; }
    const w = by[start] || (by[start] = {id: 'hevy-' + start, start, end: end > start ? end : start + HOUR, title: named(r[T]) || 'Workout', type: 'strength', from: 'hevy', sets: []});
    let load = kg >= 0 ? num(r[kg]) : num(r[lb]) === null ? null : num(r[lb]) * 0.45359237;
    if (load > 2000) load = null;
    const rpe = num(r[at('rpe')]);
    w.sets.push({ex, kg: load === null ? null : Math.round(load * 100) / 100, reps: reps === null ? null : Math.round(reps), warm: /warm/i.test(r[K] || ''), type: /warm/i.test(r[K] || '') ? 'warmup' : /drop/i.test(r[K] || '') ? 'drop' : /fail/i.test(r[K] || '') ? 'failure' : 'normal',
      rpe: rpe >= 1 && rpe <= 10 ? rpe : null, secs, km});
  }
  return {list: Object.values(by).sort((a, b) => a.start - b.start), unread, order};
}

const overlap = (a, b) => Math.abs(a.start - b.start) < HOUR / 2 || (a.start < b.end && b.start < a.end);
/** The same session seen twice: by two sources, or two of the phone's bare times. Workouts logged here or imported are otherwise only ever replaced by id,
 *  and a row with only a date has no time to compare. */
const sameSession = (a, b) => !a.untimed && !b.untimed && (a.from !== b.from || a.from === 'phone') && overlap(a, b) && !(a.sport && hasSets(b)) && !(b.sport && hasSets(a));
/** Imports of bare dates used to be known by the date alone. */
const sameImport = (old, w) => old.id === w.id || unscramble(old.id) === w.id || (!!w.untimed && old.id === `import-${w.start}` && old.title === w.title);
/** Adds workouts without doubling up. A Hevy export has the weights, so it replaces the phone's copy of the same session. */
function mergeWorkouts(old, more) {
  const out = [...old];
  for (const w of more) {
    let i = out.findIndex(x => sameImport(x, w));
    if (i < 0) i = out.findIndex(x => sameSession(x, w));
    // Best copy wins: logged here, then Hevy, then the phone's bare times.
    const rank = x => (x.from === 'forkcast' ? 2 : hasSets(x) ? 1 : 0);
    // A time you set yourself stays, and a sport session remembers the phone's copy of it.
    if (i < 0) out.push(w);
    else if (rank(w) >= rank(out[i])) out[i] = {...w, ...(out[i].timed ? {start: out[i].start, end: out[i].end, timed: true} : {}), ...(out[i].from === 'phone' && w.sport && !w.phone ? {phone: out[i].id} : {}), ...((out[i].photos || []).length ? {photos: [...new Set([...out[i].photos, ...(w.photos || [])])]} : {})};
    else if (out[i].sport && w.from === 'phone' && !out[i].phone) out[i] = {...out[i], phone: w.id};
  }
  return out.sort((a, b) => a.start - b.start);
}
const volume = w => flatSets(w).filter(s => !s.warm && s.kg && s.reps && !assisted(s.ex)).reduce((t, s) => t + s.kg * s.reps * (s.side || eachHand(s.ex) ? 2 : 1), 0);

/** Best effort per exercise: estimated one-rep max (Epley), or plain reps for bodyweight work. */
function bests(w) {
  const b = {};
  for (const s of flatSets(w)) if (!s.warm && s.type !== 'drop' && s.reps > 0 && !assisted(s.ex)) { const v = s.kg > 0 ? e1rm(s.kg, s.reps) : s.reps, k = s.ex + (s.kg > 0 ? '' : ' (reps)'); if (v > (b[k] || 0)) b[k] = v; }
  return b;
}
/** Each workout against the same person's last three goes at the same exercises. {id: +0.03} means 3% better. */
function performance(list) {
  const past = {}, out = {};
  for (const w of list) {
    const gains = [];
    for (const [k, v] of Object.entries(bests(w))) {
      const p = past[k] || (past[k] = []);
      if (p.length) gains.push(v / (p.reduce((s, x) => s + x, 0) / p.length) - 1);
      p.push(v);
      if (p.length > 3) p.shift();
    }
    if (gains.length) out[w.id] = gains.reduce((s, x) => s + x, 0) / gains.length;
  }
  return out;
}

/** What was eaten before a workout. meals = [{t, energy_kcal, carbs_g, protein_g}]. Null if too little was logged to say. */
function fuel(w, meals) {
  const day = meals.filter(m => m.t < w.start && m.t >= w.start - 24 * HOUR), near = day.filter(m => m.t >= w.start - 4 * HOUR), sum = (a, k) => a.reduce((s, m) => s + m[k], 0);
  if (day.length < 2) return null;
  const real = day.filter(m => m.energy_kcal >= 100);
  return {carbs4: sum(near, 'carbs_g'), kcal4: sum(near, 'energy_kcal'), kcal24: sum(day, 'energy_kcal'), since: real.length ? (w.start - Math.max(...real.map(m => m.t))) / HOUR : null};
}

const FACTORS = [{k: 'carbs4', name: 'Carbs in the 4 hours before'}, {k: 'kcal24', name: 'Calories in the 24 hours before'}, {k: 'since', name: 'Hours since your last meal'}];
const NEED = 8;
function ranks(a) { const s = [...a].sort((x, y) => x - y); return a.map(v => (s.indexOf(v) + s.lastIndexOf(v)) / 2); }
function corr(a, b) {
  const m = x => x.reduce((s, v) => s + v, 0) / x.length, ma = m(a), mb = m(b);
  let ab = 0, aa = 0, bb = 0;
  a.forEach((v, i) => { ab += (v - ma) * (b[i] - mb); aa += (v - ma) ** 2; bb += (b[i] - mb) ** 2; });
  return aa && bb ? ab / Math.sqrt(aa * bb) : 0;
}
/** Does food go with better workouts? pairs = [{perf, fuel}]. Shuffles the data to see how often chance alone looks this strong. */
function foodLinks(pairs) {
  return FACTORS.map(f => {
    const p = pairs.filter(x => x.fuel && x.fuel[f.k] !== null);
    if (p.length < NEED) return {...f, n: p.length, level: 'wait'};
    const a = ranks(p.map(x => x.fuel[f.k])), b = ranks(p.map(x => x.perf)), r = corr(a, b), mix = [...b];
    let seed = 7, hits = 0;
    for (let i = 0; i < 2000; i++) {
      for (let j = mix.length - 1; j > 0; j--) { seed = (seed * 1103515245 + 12345) % 2147483648; const k = Math.floor(seed / 2147483648 * (j + 1)); [mix[j], mix[k]] = [mix[k], mix[j]]; }
      if (Math.abs(corr(a, mix)) >= Math.abs(r) - 1e-9) hits++;
    }
    const chance = hits / 2000, s = [...p].sort((x, y) => x.fuel[f.k] - y.fuel[f.k]), half = Math.floor(s.length / 2), avg = (x, g) => x.reduce((t, v) => t + g(v), 0) / x.length;
    const lo = s.slice(0, half), hi = s.slice(-half);
    // Three things are tested at once, so each needs stronger evidence.
    return {...f, n: p.length, r, chance, level: chance < 0.017 ? 'clear' : chance < 0.1 ? 'hint' : 'none',
      low: {at: avg(lo, x => x.fuel[f.k]), perf: avg(lo, x => x.perf)}, high: {at: avg(hi, x => x.fuel[f.k]), perf: avg(hi, x => x.perf)}};
  });
}

if (typeof module !== 'undefined') module.exports = {parseCsv, dateOrder, hevyTime, parseHevy, mergeWorkouts, volume, performance, fuel, foodLinks, NEED};
