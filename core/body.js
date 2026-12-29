'use strict';
/* Pure body maths: body fat, energy needs and starting goals. Formulas are for adults.
   profile = {sex: 'm'|'f'|'', age, height (cm), weight (kg), approx, day, sessions, aim, fat: {pct, method}} */
const log10 = Math.log10;

/** US Navy tape method (Hodgdon and Beckett 1984). All in cm. Null if the numbers can't be a real person. */
function tapeFat({sex, height, neck, waist, hip}) {
  const i = v => v / 2.54, girth = sex === 'f' ? waist + hip - neck : waist - neck;
  if (!(height > 0 && neck > 0 && waist > 0 && girth > 0) || (sex === 'f' && !(hip > 0)) || !sex) return null;
  const pct = sex === 'f' ? 163.205 * log10(i(girth)) - 97.684 * log10(i(height)) - 78.387 : 86.010 * log10(i(girth)) - 70.041 * log10(i(height)) + 36.76;
  return pct >= 3 && pct <= 60 ? Math.round(pct * 10) / 10 : null;
}

/** Ways to get a body fat figure, best first. give: roughly how far out it can be, in points. */
const FAT_METHODS = [
  {id: 'dexa', name: 'DEXA scan', about: 'The most accurate. Costs money at a clinic.', give: 2, input: true},
  {id: 'tape', name: 'Tape measure', about: 'Neck and waist. Free, takes a minute.', give: 4},
  {id: 'calipers', name: 'Skinfold calipers', about: 'Good if someone trained does it.', give: 4, input: true},
  {id: 'scale', name: 'Smart scale or gym machine', about: 'Easy, but swings with how hydrated you are.', give: 5, input: true},
  {id: 'look', name: 'Rough guess', about: 'Pick the closest description.', give: 6},
];
const FAT_LOOKS = [['Very lean, clear muscle lines', 12], ['Lean, some muscle lines', 17], ['Average, few muscle lines', 22], ['Softer, no muscle lines', 28], ['Larger build', 35]];
const lookFat = (n, sex) => FAT_LOOKS[n][1] + (sex === 'f' ? 8 : sex === 'm' ? 0 : 4);

const DAYS = [{id: 'sit', name: 'Mostly sitting', about: 'Desk, study, driving', x: 1.35}, {id: 'mix', name: 'Some walking', about: 'On and off your feet', x: 1.5},
  {id: 'feet', name: 'On my feet', about: 'Retail, hospitality, nursing', x: 1.65}, {id: 'hard', name: 'Physical work', about: 'Trades, labouring', x: 1.85}];

const to = (v, step) => Math.round(v / step) * step;
const profileOk = p => !!p && p.age >= 18 && p.age <= 100 && p.height >= 120 && p.height <= 230 && p.weight >= 35 && p.weight <= 300;

/* What you're after. rate = weekly weight change to look for, as a share of body weight. protein = grams per kg: the goal, and the range that works.
   Recomposition (muscle up, fat down) rests on a 10-week trial from 2026 (30 trained lifters, about 250 kcal under maintenance or right at it, 2.5 g/kg protein)
   and a 2026 review (modest deficit, 1.6 to 2.4 g/kg, works best for people new to lifting or with more fat to lose).
   A bigger deficit gets in the way: around 500 kcal a day cancelled muscle gain in a 2021 meta-analysis, so losing weight stops there. */
const AIMS = [
  {id: 'gain', name: 'Gain muscle', about: 'A small calorie surplus, enough to grow without much extra fat', words: 'gain muscle slowly in a small surplus', rate: [0.0025, 0.005], protein: [1.8, 1.6, 2.2],
    hint: 'Aims for 0.25 to 0.5% of your weight a week. Faster than that tends to add fat, not extra muscle.'},
  {id: 'recomp', name: 'Gain muscle and lose weight', about: 'About 10% under what you burn, with high protein and regular lifting. Works best if you\'re new to lifting or have fat to lose', words: 'gain muscle and lose fat at the same time (body recomposition): a small deficit, high protein, lifting', rate: [-0.005, 0.001], protein: [2.2, 1.6, 2.4],
    hint: 'Your weight should hold steady or drift down slowly. The scale can miss progress here, so watch your waist and your lifts too.'},
  {id: 'lose', name: 'Lose weight', about: 'About 20% under what you burn, with high protein to protect muscle', words: 'lose weight steadily while keeping muscle: moderate deficit, high protein', rate: [-0.01, -0.003], protein: [2.2, 1.8, 2.7],
    hint: 'Aims to lose 0.3 to 1% of your weight a week. Faster than that costs more muscle.'},
  {id: 'same', name: 'Stay the same weight', about: 'Eat about what you burn', words: 'stay the same weight', rate: [-0.002, 0.002], protein: [1.8, 1.6, 2.2], hint: 'Aims to keep your weekly average steady.'},
];
const aimOf = id => AIMS.find(a => a.id === id) || AIMS[0];
const LEAST = 1500; // CHOICE: never suggests fewer calories than this, or than your body uses at rest

/** Energy used at rest. A measured body fat gives lean mass, which predicts it better. A guess by eye would add error instead. */
const restEnergy = p => (p.fat && p.fat.pct && p.fat.method !== 'look' ? 370 + 21.6 * p.weight * (1 - p.fat.pct / 100) : 10 * p.weight + 6.25 * p.height - 5 * p.age + ({m: 5, f: -161}[p.sex] ?? -78));
/** Too light for height to be eating less. */
const tooLight = (aim, kg, height) => kg / (height / 100) ** 2 < (aim === 'lose' ? 20 : 18.5);

/* ---------- training and sport: what it costs ---------- */
/* Net energy = (MET - 1) x kg x hours: the resting 1 MET is already in the day. METs are rounded down from the 2024 Compendium of Physical Activities
   (Herrmann et al., J Sport Health Sci 13:6; e.g. soccer 7 casual to 9.5 competitive, running 7 to 12), in the order easy, moderate, hard, all out. */
const SPORT_KINDS = [
  {id: 'match', name: 'Match', met: [5, 6.5, 8, 9.5]}, {id: 'field', name: 'Field session', met: [5, 6.5, 8, 9.5]}, {id: 'run', name: 'Run', met: [6, 8.5, 10, 11]},
  {id: 'ride', name: 'Ride', met: [4, 6, 8, 10]}, {id: 'swim', name: 'Swim', met: [4.5, 6, 8, 9.5]}, {id: 'class', name: 'Class', met: [4, 5.5, 7, 8]}, {id: 'other', name: 'Other', met: [4, 5.5, 7, 8]},
];
/* Effort is how the whole session felt, on the 0 to 10 scale of the session-RPE method: load = minutes x effort (Foster et al. 2001, J Strength Cond Res 15:109). */
const EFFORTS = [{id: 'easy', name: 'Easy', rpe: 3, about: 'Could chat the whole way'}, {id: 'moderate', name: 'Moderate', rpe: 5, about: 'Working, but comfortable'}, {id: 'hard', name: 'Hard', rpe: 7, about: 'Puffing, a few words at a time'}, {id: 'allout', name: 'All out', rpe: 10, about: 'Nothing left at the end'}];
const sessionLoad = (mins, effort) => Math.round(mins * ((EFFORTS.find(e => e.id === effort) || {}).rpe || 0));
const netKcal = (met, kg, mins) => (met - 1) * kg * mins / 60;
const sportKcal = (kind, effort, kg, mins) => netKcal((SPORT_KINDS.find(k => k.id === kind) || SPORT_KINDS[6]).met[Math.max(0, EFFORTS.findIndex(e => e.id === effort))], kg, mins);
/** Lean mass: from a measured body fat, else a typical share. */
const leanKg = p => p.weight * (p.fat && p.fat.pct && p.fat.method !== 'look' ? 1 - p.fat.pct / 100 : {m: 0.82, f: 0.74}[p.sex] || 0.78);
/** Training already inside the daily goal, as kcal a day: lifting (about an hour each), plus sport at a middling 7 MET. */
const trainingPerDay = p => (p.sessions || 0) * p.weight * 0.45 + (p.sport || 0) * netKcal(7, p.weight, p.sportMins || 60) / 7;
/** Extra for a day with a hard session: what that day's sessions cost beyond the daily average the goal already counts. Easy days take nothing away.
 *  CHOICE: someone losing weight gets half and recomposition most of it, and never more than 1,200 kcal. sessions = [{kind, effort, mins, title}] */
function fuelBoost(sessions, p, aim) {
  const hard = sessions.filter(s => s.effort === 'hard' || s.effort === 'allout');
  if (!hard.length || !p || !p.weight) return {kcal: 0, what: ''};
  const spent = sessions.reduce((t, s) => t + sportKcal(s.kind, s.effort, p.weight, s.mins), 0), kcal = Math.round(Math.min(1200, (spent - trainingPerDay(p)) * ({lose: 0.5, recomp: 0.7}[aim] || 1)) / 10) * 10;
  return kcal < 50 ? {kcal: 0, what: ''} : {kcal, what: hard.map(s => `${s.title.charAt(0).toLowerCase()}${s.title.slice(1)}, ${s.mins} min`).join(' and ')};
}

/** Starting goals, or null if there isn't enough to go on. held = why a deficit was reduced or left out, or ''. */
function startingGoals(p) {
  if (!profileOk(p)) return null;
  const lean = p.fat && p.fat.pct && p.fat.method !== 'look', rest = restEnergy(p);
  const day = DAYS.find(d => d.id === p.day) || DAYS[1];
  /* For people who play a sport or do other training, two published checks sit on top of the formula:
     - Energy availability (energy eaten minus exercise, per kg of lean mass): about 45 kcal is what healthy function is usually matched with and under 30 is low
       (IOC consensus on REDs, Mountjoy et al. 2023, Br J Sports Med 57:1073; Loucks et al. 2011). Staying level never goes under 45 for women, 40 otherwise (CHOICE,
       as the evidence in men is thinner), and losing weight never under 30.
     - Carbs: ACSM, Academy of Nutrition and Dietetics and Dietitians of Canada joint position (Thomas et al. 2016, Med Sci Sports Exerc 48:543): 3 to 5 g/kg for light
       training, 5 to 7 for about an hour a day. Here: at least 4 from 3 hours a week and 5 from 5 hours, the bottom of each range, and 3 when losing weight.
     Lifting alone leaves the numbers as they were. */
  const sport = p.sport > 0, extraTraining = trainingPerDay(p), hours = (p.sessions || 0) + (p.sport || 0) * (p.sportMins || 60) / 60;
  const maintain = Math.max(rest * day.x + extraTraining, sport ? (p.sex === 'f' ? 45 : 40) * leanKg(p) + extraTraining : 0);
  const aim = aimOf(p.aim), light = tooLight(aim.id, p.weight, p.height);
  const extra = aim.id === 'gain' ? Math.min(350, Math.max(150, maintain * 0.09)) : light ? 0 : aim.id === 'recomp' ? -Math.min(300, Math.max(150, maintain * 0.1)) : aim.id === 'lose' ? -Math.min(500, maintain * 0.2) : 0;
  const floor = Math.max(LEAST, rest, sport ? 30 * leanKg(p) + extraTraining : 0), low = extra < 0 && maintain + extra < floor, kcal = low ? to(Math.min(maintain, floor), 50) : to(maintain + extra, 50);
  const held = (aim.id === 'lose' || aim.id === 'recomp') && light ? 'light' : low ? 'floor' : '';
  // Above a BMI of 27 protein is set from a reference weight, because fat mass doesn't raise the need for it.
  const base = Math.min(p.weight, 27 * (p.height / 100) ** 2), protein = to(base * aim.protein[0], 5);
  const carbsLeast = !sport || hours < 3 ? 0 : p.weight * (aim.id === 'lose' || aim.id === 'recomp' ? 3 : hours >= 5 ? 5 : 4);
  // Carbs come out of fat first, down to 20% of calories, never out of extra calories.
  const fat = to(Math.max(kcal * 0.2, Math.min(kcal * 0.28, kcal - protein * 4 - carbsLeast * 4)) / 9, 5);
  const give = p.approx ? 0.15 : 0.1;
  return {maintain: to(maintain, 50), low: to(kcal * (1 - give), 50), high: to(kcal * (1 + give), 50), usesLean: !!lean, held,
    protein: [to(base * aim.protein[1], 5), to(base * aim.protein[2], 5)],
    goals: {energy_kcal: kcal, protein_g: protein, carbs_g: to((kcal - protein * 4 - fat * 9) / 4, 5), fat_g: fat, fibre_g: {m: 38, f: 28}[p.sex] || 30, saturated_fat_g: Math.floor(kcal * 0.1 / 9), sodium_mg: 2000}};
}

if (typeof module !== 'undefined') module.exports = {SPORT_KINDS, EFFORTS, sessionLoad, netKcal, sportKcal, leanKg, trainingPerDay, fuelBoost, AIMS, aimOf, tapeFat, FAT_METHODS, lookFat, DAYS, startingGoals, profileOk, restEnergy, tooLight, LEAST};
