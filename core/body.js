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

/** Starting goals, or null if there isn't enough to go on. held = why a deficit was reduced or left out, or ''. */
function startingGoals(p) {
  if (!profileOk(p)) return null;
  const lean = p.fat && p.fat.pct && p.fat.method !== 'look', rest = restEnergy(p);
  const day = DAYS.find(d => d.id === p.day) || DAYS[1];
  const maintain = rest * day.x + p.sessions * p.weight * 0.45; // about an hour of lifting each
  const aim = aimOf(p.aim), light = tooLight(aim.id, p.weight, p.height);
  const extra = aim.id === 'gain' ? Math.min(350, Math.max(150, maintain * 0.09)) : light ? 0 : aim.id === 'recomp' ? -Math.min(300, Math.max(150, maintain * 0.1)) : aim.id === 'lose' ? -Math.min(500, maintain * 0.2) : 0;
  const floor = Math.max(LEAST, rest), low = extra < 0 && maintain + extra < floor, kcal = low ? to(Math.min(maintain, floor), 50) : to(maintain + extra, 50);
  const held = (aim.id === 'lose' || aim.id === 'recomp') && light ? 'light' : low ? 'floor' : '';
  // Above a BMI of 27 protein is set from a reference weight, because fat mass doesn't raise the need for it.
  const base = Math.min(p.weight, 27 * (p.height / 100) ** 2), protein = to(base * aim.protein[0], 5), fat = to(kcal * 0.28 / 9, 5);
  const give = p.approx ? 0.15 : 0.1;
  return {maintain: to(maintain, 50), low: to(kcal * (1 - give), 50), high: to(kcal * (1 + give), 50), usesLean: !!lean, held,
    protein: [to(base * aim.protein[1], 5), to(base * aim.protein[2], 5)],
    goals: {energy_kcal: kcal, protein_g: protein, carbs_g: to((kcal - protein * 4 - fat * 9) / 4, 5), fat_g: fat, fibre_g: {m: 38, f: 28}[p.sex] || 30, saturated_fat_g: Math.floor(kcal * 0.1 / 9), sodium_mg: 2000}};
}

if (typeof module !== 'undefined') module.exports = {AIMS, aimOf, tapeFat, FAT_METHODS, lookFat, DAYS, startingGoals, profileOk, restEnergy, tooLight, LEAST};
