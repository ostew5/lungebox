"""Makes core/foods.js, the food list that works with no internet and no AI.

    git clone https://github.com/alyssaq/usda-sqlite /somewhere
    python3 art/foods/build.py /somewhere/usda.sql3

The numbers are the USDA National Nutrient Database for Standard Reference, release 28 (public domain). usda.txt says which of its foods
we offer and what we call them in Australia. dishes.txt has the ones with no good entry there, worked out from its ingredients."""
import pathlib, sqlite3, sys

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent.parent / 'core' / 'foods.js'
# kcal, protein, carbs, fat, fibre, sugar, saturated fat, sodium: the app's order, as USDA nutrient numbers. ALCOHOL is only for the check.
IDS, ALCOHOL = (208, 203, 205, 204, 291, 269, 606, 307), 221

# Foods whose energy is honestly more than 10% from 4 protein + 4 carbs + 9 fat (fibre at 2). USDA uses its own factors for each kind of food.
# Each is USDA's own figure, from factors it uses for that kind of food in place of 4, 4 and 9.
ACID = 'the energy is mostly acetic acid, which is none of protein, carbs or fat'
BRAN = 'much of the carbohydrate is bran or cocoa fibre the body gets little from'
PULSE = 'USDA uses higher factors for legumes, whose fibre is partly digested'
PLANT = 'USDA uses its own lower or higher factors for this fruit or vegetable'
EXCEPTIONS = {'Balsamic vinegar': ACID, 'Vinegar': ACID, 'Bran cereal, high fibre': BRAN, 'Wheat bran': BRAN, 'Cocoa powder': BRAN,
    'Black beans, cooked': PULSE, 'Lentils, cooked': PULSE, 'Split peas, cooked': PULSE, 'Lime': PLANT, 'Corn on the cob': PLANT,
    'Seaweed, nori': PLANT, 'Tomato sauce': PLANT, 'Potato salad': 'USDA figure for a mixed dish, 11% over'}

def rows(name):
    for line in (HERE / name).read_text().splitlines():
        if line.strip() and not line.startswith('#'):
            yield line.split('|')

def main(path):
    db = sqlite3.connect(f'file:{path}?mode=ro', uri=True)
    def per100(food):
        if not db.execute('select 1 from food where id=?', (food,)).fetchone(): sys.exit(f'No food {food} in that database')
        have = dict(db.execute('select nutrient_id, amount from nutrition where food_id=?', (food,)))
        v = [have.get(i) for i in IDS]
        if any(x is None for x in v[:4]): sys.exit(f'Food {food} is missing its energy, protein, carbs or fat')
        if v[2] < 1:  # no carbohydrate means no fibre or sugar
            v[4], v[5] = v[4] or 0, v[5] or 0
        return v, have.get(ALCOHOL, 0)
    foods, seen = [], set()
    def add(name, number, v, alcohol, portions, words):
        if name in seen: sys.exit(f'{name} is listed twice')
        seen.add(name)
        foods.append((name, number, v, alcohol, portions, words))
    for name, number, portions, words in rows('usda.txt'):
        add(name, int(number), *per100(int(number)), portions, words)
    for name, recipe, portions, words in rows('dishes.txt'):
        parts, _, cooked = recipe.partition('@')
        parts = [(int(a), float(b)) for a, b in (p.split(':') for p in parts.split(','))]
        weight = float(cooked) if cooked else sum(g for _, g in parts)
        got = [(per100(a), g) for a, g in parts]
        v = []
        for i in range(len(IDS)):
            known = [(n[0][i], g) for n, g in got if n[0][i] is not None]
            # An ingredient with no figure counts as none, unless so much is missing that the total would mislead.
            short = sum(g for _, g in parts) - sum(g for _, g in known)
            v.append(None if short > 0.25 * sum(g for _, g in parts) else sum(x * g for x, g in known) / weight)
        add(name, 0, v, sum(n[1] * g for n, g in got) / weight, portions, words)
    # Each figure is rounded on its own, so sugar can edge past the carbs it's part of, and saturated fat past the fat. Held to the whole.
    for food in foods:
        v = food[2]
        for part, whole in ((5, 2), (6, 3)):
            if v[part] is not None:
                v[part] = min(v[part], v[whole])
    wrong = []
    for name, number, v, alcohol, *_ in foods:
        kcal, p, c, f, fibre = v[0], v[1], v[2], v[3], v[4] or 0
        est = 4 * p + 4 * max(0, c - fibre) + 2 * min(fibre, c) + 9 * f + 7 * alcohol
        if abs(kcal - est) > max(10, 0.1 * kcal) and name not in EXCEPTIONS:
            wrong.append(f'{name}: {kcal:.0f} kcal, the macros say {est:.0f} (P {p:.1f} C {c:.1f} F {f:.1f} fibre {fibre:.1f})')
    if wrong: sys.exit('Check these, or add them to EXCEPTIONS with the reason:\n' + '\n'.join(wrong))
    text = lambda x, places: '' if x is None else f'{round(x, places):g}'
    lines = ['|'.join([name, str(number or ''), *(text(x, 0 if i in (0, 7) else 1) for i, x in enumerate(v)), portions, words]) for name, number, v, _, portions, words in foods]
    assert not any('`' in x or '$' in x or '\\' in x for x in lines)
    OUT.write_text("""'use strict';
/* Made by art/foods/build.py. Don't edit it here. Everyday foods per 100 g, from the USDA National Nutrient Database, SR28 (public domain).
   name|USDA food number, blank for a dish worked out from ingredients|kcal|protein|carbs|fat|fibre|sugar|saturated fat|sodium mg|portions|other words */
const FOOD_ROWS = `
""" + '\n'.join(lines) + """
`;
if (typeof module !== 'undefined') module.exports = {FOOD_ROWS};
""")
    print(len(foods), 'foods,', OUT.stat().st_size // 1024, 'KB')

main(sys.argv[1])
