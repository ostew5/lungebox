'use strict';
/* Logging food without AI: finding it in the list (core/foods.js) or typing the numbers in. No screens in here.
   Entries made this way are ordinary meals, so goals, carry-over, export and backup treat them like any other. */
if (typeof require !== 'undefined') Object.assign(globalThis, require('./foods.js'));

/** The everyday pick when several foods match, and what's offered before anything is typed. */
const COMMON_FOODS = ['Egg, boiled', 'White bread', 'Wheat biscuits', 'Milk, full cream', 'Banana', 'Apple', 'Chicken breast, cooked', 'White rice, cooked', 'Pasta, cooked', 'Spaghetti bolognese', 'Flat white', 'Yoghurt, Greek full fat',
  'Cheese, cheddar', 'Beef mince lean, cooked', 'Potato, boiled', 'Wholemeal bread'];
/** Plainer choices that step in when a preference rules some of the everyday ones out. */
const SPARE_FOODS = ['Tofu, firm', 'Lentils, cooked', 'Chickpeas, canned', 'Peanut butter', 'Avocado', 'Orange'];
const NOT_FOR = {meat: /chicken|beef|mince|bolognese|pork|lamb|ham\b|bacon|salami|sausage|turkey|fish|tuna|salmon|prawn/i, pork: /pork|ham\b|bacon|salami/i, dairy: /milk|yoghurt|cheese|flat white/i, egg: /egg/i, gluten: /bread|wheat|pasta|spaghetti/i, nuts: /nut|almond|cashew/i};
const DIET_RULES = {vegetarian: ['meat'], vegan: ['meat', 'dairy', 'egg'], halal: ['pork'], nopork: ['pork'], nodairy: ['dairy'], nogluten: ['gluten'], nonuts: ['nuts']};
/** Whether a food is worth suggesting to someone. Searching still finds everything, since it may have been eaten. */
const foodFits = (name, diet = [], avoid = '') => !diet.some(d => (DIET_RULES[d] || []).some(r => NOT_FOR[r].test(name))) && !String(avoid).toLowerCase().split(/[,;]+/).some(w => w.trim().length > 2 && name.toLowerCase().includes(w.trim().replace(/s$/, '')));
const suggestedFoods = (diet, avoid) => [...COMMON_FOODS, ...SPARE_FOODS].filter(n => foodFits(n, diet, avoid)).slice(0, COMMON_FOODS.length);
let foodsRead = null;
/** The list, unpacked the first time it's needed. Numbers are per 100 g, null where unknown. */
function foodList() {
  if (foodsRead) return foodsRead;
  const num = x => (x === '' ? null : +x);
  foodsRead = FOOD_ROWS.trim().split('\n').map(line => {
    const [name, id, kcal, p, c, f, fib, sug, sat, na, portions, words] = line.split('|');
    return {name, id, per100: {energy_kcal: num(kcal), protein_g: num(p), carbs_g: num(c), fat_g: num(f), fibre_g: num(fib), sugar_g: num(sug), saturated_fat_g: num(sat), sodium_mg: num(na)},
      portions: portions.split(';').map(x => { const [label, g] = x.split('='); return {label, g: +g}; }), inName: foodWords(name), head: foodWords(name.split(',')[0]).slice(-1), extra: foodWords(words || '')};
  });
  return foodsRead;
}
const FILLER = new Set(['and', 'with', 'of', 'a', 'an', 'the', 'some', 'on', 'for', 'my', 'i', 'had', 'ate', 'in', 'g', 'ml', 'just', 'have', 'having', 'eaten', 'eating', 'today', 'x',
  'one', 'two', 'three', 'four', 'five', 'six', 'few', 'bit', 'yesterday', 'yesterdays', 'last', 'night', 'breakfast', 'lunch', 'dinner', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday']);
/** Fast food and nicknames the list knows by other words. */
const NICKNAMES = {maccas: 'mcdonalds', mcds: 'mcdonalds', mackas: 'mcdonalds'};
const MCDONALDS = ['Cheeseburger', 'Big burger, two patties', 'Chicken nuggets', 'Hot chips', 'Chicken burger', 'Fish burger', 'Hash brown', 'Double cheeseburger'];
function foodWords(text) { return String(text).toLowerCase().replace(/[’']/g, '').split(/[^a-z0-9%]+/).filter(Boolean); }
/** The words that name a food. None when it's only filler and amounts, such as "I ate 4". */
const askedFor = text => foodWords(text).filter(w => !FILLER.has(w) && !/^\d+(g|ml|x)?$/.test(w)).map(w => NICKNAMES[w] || w);
/** One letter changed, missing, extra or swapped. */
function oneOff(a, b) {
  if (Math.abs(a.length - b.length) > 1) return false;
  let i = 0; while (i < a.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
}
const singular = w => w.replace(/ies$/, 'y').replace(/oes$/, 'o').replace(/([^s])s$/, '$1');
/** 2 = the same word (or its plural), 1 = the start of one, 0 = neither. */
const wordHit = (asked, words) => (words.some(w => w === asked || singular(w) === singular(asked)) ? 2 : words.some(w => w.startsWith(asked)) ? 1 : 0);

/** Foods matching what's typed, best first. used = {name: times logged}. If nothing has every word, the closest ones. */
function searchFoods(text, used = {}, most = 20, typo = false) {
  const asked = askedFor(text);
  if (!asked.length) return [];
  if (asked.includes('mcdonalds')) return MCDONALDS.map(findFood).filter(Boolean).slice(0, most);
  // A slip of the finger, allowed for only once nothing matched as typed. Short words would match nearly anything.
  const hit = (w, words) => wordHit(w, words) || (typo && w.length > 2 && words.some(x => oneOff(w, x) || oneOff(w, singular(x))) ? 1 : 0);
  const whole = foodWords(text).join(' ');
  const scored = foodList().map((f, at) => {
    let score = 0, hits = 0;
    for (const w of asked) {
      const n = hit(w, f.inName), e = hit(w, f.extra);
      if (n || e) { hits++; score += n === 2 ? 10 : n ? 6 : e === 2 ? 7 : 4; }
    }
    const name = f.inName.join(' ');
    if (name === whole) score += 30; else if (name.startsWith(whole)) score += 6;
    if (wordHit(asked[0], f.inName.slice(0, 1)) === 2) score += 3;
    // "rice" means a kind of rice before it means rice milk.
    if (asked.some(w => wordHit(w, f.head) === 2 || (typo && f.head.some(x => oneOff(w, x) || oneOff(w, singular(x)))))) score += 8;
    if (COMMON_FOODS.includes(f.name)) score += 10;
    // Uncooked meat, rice and pasta are rarely what was eaten.
    if (/\b(raw|dry)\b/.test(name) && !asked.includes('raw') && !asked.includes('dry')) score -= 4;
    score += Math.min(used[f.name] || 0, 5) * 3 - name.length * 0.02;
    return {f, at, hits, score};
  }).filter(x => x.hits);
  if (!scored.length && !typo) return searchFoods(text, used, most, true);
  const full = scored.filter(x => x.hits === asked.length);
  return (full.length ? full : scored).sort((a, b) => b.hits - a.hits || b.score - a.score || a.at - b.at).slice(0, most).map(x => x.f);
}
const findFood = name => foodList().find(f => f.name === name);

/** A food as a diary item: grams of it, or `count` of one of its portions. */
function foodItem(f, portion, count = 1) {
  const g = portion.label ? portion.g : 100, scale = v => (v === null ? null : v * g / 100);
  return {name: f.name, count_seen: null, how_worked_out: '', basis: portion.label ? `${portion.label} (${g} g)` : '100 g', quantity: portion.label ? count : portion.g / 100,
    per_basis: Object.fromEntries(Object.entries(f.per100).map(([k, v]) => [k, scale(v)])), source: 'usda',
    source_detail: f.id ? `USDA food data, number ${f.id.padStart(5, '0')}. Typical values, so yours may differ.` : 'Worked out from USDA food data for its ingredients. Yours may differ.', confidence: f.id ? 'high' : 'medium'};
}
/** Numbers typed by the person. Only energy is needed. */
function typedItem({name, energy, kj, protein_g = null, carbs_g = null, fat_g = null}) {
  return {name: String(name || '').trim() || 'Food', count_seen: null, how_worked_out: '', basis: 'as entered', quantity: 1,
    per_basis: {energy_kcal: kj ? energy / 4.184 : energy, protein_g, carbs_g, fat_g, fibre_g: null, sugar_g: null, saturated_fat_g: null, sodium_mg: null}, source: 'manual', source_detail: 'Typed in by you', confidence: 'high'};
}
/** Grams (or mL) in one of an item's basis, when the basis is nothing but a weight. */
const basisWeight = i => { const m = /^\s*(\d+(?:\.\d+)?)\s*(g|ml|mL)\s*$/.exec(i.basis || ''); return m && +m[1] ? {n: +m[1], unit: m[2]} : null; };
const tidy = v => String(+v.toFixed(2));
/** A basis that counts something: "2 chops (130 g)" is chops, two at a time. {n, one (the word), g, unit} or null. */
function unitOf(i) {
  const m = /^\s*(?:(\d+(?:\.\d+)?) )?([a-z][^()]*?) \((\d+(?:\.\d+)?) (g|ml|mL)\)\s*$/i.exec(i.basis || '');
  if (!m) return null;
  const n = +m[1] || 1, one = n > 1 ? m[2].replace(/(^|\s)(\S+)$/, (all, gap, w) => gap + (/^(tsp|tbsp)$/.test(w) ? w : w === 'halves' ? 'half' : w.replace(/ies$/, 'y').replace(/(ch|sh|ss|oe)es$/, '$1').replace(/([^s])s$/, '$1'))) : m[2];
  return {n, one, g: +m[3] / n, unit: m[4]};
}
/** "chop" for 3 is "chops". Sizes and phrases such as "medium" or "bar 50 g" are left alone. */
function manyOf(word, count) {
  if (count <= 1 || /\d| (of|and) |^(tsp|tbsp|medium|small|large|regular|half|whole|quarter|double|white|mini|thin|fun size|party size)$/.test(word)) return word;
  if (/(^| )cup /.test(word)) return word.replace('cup', 'cups');
  return word.replace(/(\S+)$/, w => (w === 'leaf' ? 'leaves' : /(ch|sh|ss)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : /(tsp|tbsp|s)$/.test(w) ? w : `${w}s`));
}
/** How an amount is shown and changed, in the food's own units: {v (the number), unit, per (v in one basis), step (in v)}. */
function amountOf(i) {
  const w = basisWeight(i), u = !w && unitOf(i);
  if (w) return {v: Math.round(w.n * i.quantity), unit: w.unit, per: w.n, step: w.n * i.quantity <= 50 ? 5 : 10};
  if (u) { const v = +(i.quantity * u.n).toFixed(2); return {v, unit: `${manyOf(u.one, v)} (${tidy(u.g)} ${u.unit} each)`, per: u.n, step: u.n > 1 ? 1 : 0.5}; }
  return {v: +i.quantity.toFixed(2), unit: `× ${i.basis}`, per: 1, step: 0.5};
}
/** How much was eaten, in words: "150 g", never "1.5 x 100 g", and "3 chops (195 g)", never "1.5 x 2 chops". */
function portionText(i) {
  const w = basisWeight(i);
  if (w) return `${Math.round(w.n * i.quantity)} ${w.unit}`;
  if (i.basis === 'as entered') return i.quantity === 1 ? '' : `${tidy(i.quantity)} times`;
  const u = unitOf(i), count = u && +(i.quantity * u.n).toFixed(2);
  if (u && (i.quantity !== 1 || u.n !== 1)) return `${tidy(count)} ${manyOf(u.one, count)} (${Math.round(u.g * count)} ${u.unit})`;
  return i.quantity === 1 ? i.basis : `${tidy(i.quantity)} × ${i.basis}`;
}
/** A title from the foods in an entry. */
function entryName(items) {
  const names = [...new Set(items.map(i => (i.source === 'usda' ? i.name.split(',')[0] : i.name)))], low = x => (/^[A-Z][a-z]/.test(x) ? x[0].toLowerCase() + x.slice(1) : x);
  return names.length < 2 ? names[0] || 'Food' : names.length === 2 ? `${names[0]} and ${low(names[1])}` : `${names[0]}, ${low(names[1])} and ${names.length - 2} more`;
}
const entryWords = items => items.map(i => [i.name, portionText(i)].filter(Boolean).join(', ')).join('; ');

/* ---------- with the diary ---------- */
/** What has been logged from the list lately: how often, and the portion used last. */
function usedFoods() {
  const out = {};
  for (const k of allDays().slice(-45)) for (const m of loadDay(k).meals) for (const i of m.items || []) if (i.source === 'usda') out[i.name] = {n: ((out[i.name] || {}).n || 0) + 1, basis: i.basis, quantity: i.quantity};
  return out;
}
/** The portion offered with one tap: what you had last time, or the food's usual one. */
function usualItem(f, used = usedFoods()) {
  const last = used[f.name], m = last && /^(.*) \((\d+(?:\.\d+)?) g\)$/.exec(last.basis);
  if (m) return foodItem(f, {label: m[1], g: +m[2]}, last.quantity);
  if (last && last.basis === '100 g') return foodItem(f, {g: Math.round(last.quantity * 100)});
  return foodItem(f, f.portions[0]);
}
/** Saved meals whose name or foods match, the likeliest first. */
function searchMeals(text, most = 3) {
  const asked = askedFor(text), all = repeats(new Date(), Infinity);
  return (foodWords(text).length ? all.filter(x => { const words = foodWords(`${x.meal.name} ${x.meal.items.map(i => i.name).join(' ')}`); return asked.length > 0 && asked.every(w => wordHit(w, words)); }) : all).slice(0, most).map(x => x.meal);
}
/** Saves picked foods as a new entry now, or adds them to entry {k, id}. Returns that entry's id. */
function saveFoods(items, {k = today(), id = null, photos = [], from = null} = {}) {
  const copy = JSON.parse(JSON.stringify(items)), now = new Date();
  if (id) {
    editMeal(k, id, m => {
      const had = m.items || [];
      m.items = [...had, ...copy];
      Object.assign(m, {status: 'done', error: '', description: entryWords(m.items)});
      delete m.wait;
      if (!m.named && !had.length) m.name = entryName(m.items);
    });
    return id;
  }
  const fresh = uid();
  editDay(k, d => d.meals.push({id: fresh, time: hhmm(now), note: '', photos: photos.length ? photos : from && from.photos.length ? [shots(from)[0]] : [], status: 'done',
    name: from ? from.name : entryName(copy), ...(from ? {named: true, again: true} : {}), description: from ? from.description || '' : entryWords(copy), items: copy}));
  return fresh;
}

/* ---------- what a typed goal or amount may be ---------- */
/** The least and most a daily goal can be: wide enough for anyone, narrow enough to catch a slip. */
const GOAL_BOUNDS = {energy_kcal: [500, 10000], protein_g: [10, 500], carbs_g: [10, 1500], fat_g: [10, 500], fibre_g: [5, 150], sugar_g: [5, 500], saturated_fat_g: [3, 200], sodium_mg: [100, 20000]};
/** The least, the most that needs no checking, and the most of an amount of food. */
const AMOUNTS = {servings: [0.01, 50, 10000], grams: [0.1, 5000, 100000], kcal: [0, 5000, 100000], macro: [0, 1000, 100000]};
/** "2,200", "1,5" or "12.5" as a number. NaN for anything else, a minus sign included. */
const typedNumber = text => { const t = String(text).trim().replace(/^(\d{1,3}),(\d{3})$/, '$1$2').replace(',', '.'); return /^(\d+(\.\d*)?|\.\d+)$/.test(t) ? +t : NaN; };
/** A typed goal: {value} to save (0 when the box is emptied, which clears it) or {error}. kj: the energy goal is typed in kilojoules. */
function readGoal(k, text, kj = false) {
  if (!String(text).trim()) return {value: 0};
  const x = typedNumber(text), f = k === 'energy_kcal' && kj ? 4.184 : 1, [lo, hi] = GOAL_BOUNDS[k], unit = k === 'energy_kcal' ? (kj ? 'kJ' : 'kcal') : k === 'sodium_mg' ? 'mg' : 'g';
  return x / f >= lo - 0.5 && x / f <= hi + 0.5 ? {value: x / f} : {error: `Type ${Math.round(lo * f).toLocaleString('en-AU')} to ${Math.round(hi * f).toLocaleString('en-AU')} ${unit}, or leave it empty for no goal.`};
}
/** A typed amount of food: {value}, {value, ask} when it's possible but unlikely, or {error}. */
function readAmount(kind, text) {
  const x = typedNumber(text), [lo, usual, hi] = AMOUNTS[kind], words = {servings: ' servings', grams: ' g', kcal: ' kcal', macro: ' g'}[kind];
  if (!(x >= lo)) return {error: lo > 0 ? 'Type a number above 0.' : 'Type a number, 0 or more.'};
  if (x > hi) return {error: `The most is ${hi.toLocaleString('en-AU')}${words}.`};
  return x > usual ? {value: x, ask: `${x.toLocaleString('en-AU')}${words} is a lot. Is that right?`} : {value: x};
}
/** Food added again is more of it, not another line. */
function addItems(list, more) {
  const out = list.map(i => ({...i}));
  for (const i of more) {
    const had = out.find(x => x.name === i.name && x.basis === i.basis && JSON.stringify(x.per_basis) === JSON.stringify(i.per_basis));
    if (had) had.quantity = Math.round((had.quantity + i.quantity) * 100) / 100; else out.push({...i});
  }
  return out;
}

/* ---------- foods picked and not saved yet, by where they're going: 'new', or an entry's day and id ---------- */
const drafts = () => (typeof readJson === 'function' ? readJson('draft', {}) : {});
const draftKey = (k, id) => (id ? `${k}/${id}` : 'new');
/** d = {items, photos, from}, or null to clear it. */
function saveDraft(key, d) {
  const all = drafts(), had = JSON.stringify(all);
  if (d && d.items.length) all[key] = d; else delete all[key];
  if (JSON.stringify(all) !== had) { Native.write('draft', JSON.stringify(all)); redraw(); }
}

if (typeof module !== 'undefined') module.exports = {unitOf, manyOf, amountOf, GOAL_BOUNDS, readGoal, readAmount, addItems, foodList, searchFoods, findFood, foodItem, typedItem, portionText, basisWeight, entryName, entryWords, askedFor, COMMON_FOODS, SPARE_FOODS, foodFits, suggestedFoods};
