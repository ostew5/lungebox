'use strict';
/* Adding food without AI: search your meals and the food list, or type the numbers in. See core/pick.js. */
const itemKcal = i => i.per_basis.energy_kcal * i.quantity;
const itemLine = i => [portionText(i), `${energy(itemKcal(i))} ${energyUnit()}`].filter(Boolean).join(', ');
const mealLine = m => `${energy(totals(m.items).energy_kcal)} ${energyUnit()}, ${grams(totals(m.items).protein_g)} g protein`;
/** What's offered under the capture note while it's being typed. */
function quickMatches(text) {
  if (askedFor(text).join('').length < 2) return [];
  const used = usedFoods(), meals = searchMeals(text, 1);
  return [...meals.map(m => ({id: `m:${m.name}`, name: m.name, sub: `Had before, ${mealLine(m)}`})),
    ...searchFoods(text, Object.fromEntries(Object.entries(used).map(([k, v]) => [k, v.n])), 3 - meals.length).map(f => ({id: `f:${f.name}`, name: f.name, sub: itemLine(usualItem(f, used))}))];
}

/** Choosing how much of one food: one of its portions, or a weight. */
function Portion({f, add}) {
  const start = usualItem(f), was = /^(.*) \(/.exec(start.basis), [label, setLabel] = useState(was ? was[1] : ''), [count, setCount] = useState(was ? start.quantity : 1), [g, setG] = useState(String(was ? f.portions[0].g : Math.round(start.quantity * 100)));
  const portion = f.portions.find(p => p.label === label), weight = parse(g), item = portion ? foodItem(f, portion, count) : weight ? foodItem(f, {g: weight}) : null, step = v => setCount(Math.max(0.5, Math.min(50, v)));
  return html`<div class="portion"><${Pills} items=${[...f.portions.map(p => [p.label, p.label]), ['', 'Grams']]} on=${label} pick=${setLabel}/>
    ${portion ? html`<div class="step"><button aria-label="Less" onClick=${() => step(count - 0.5)}>−</button><input inputmode="decimal" aria-label="How many" key=${count} defaultValue=${String(count)} onChange=${e => step(parse(e.target.value) || 1)}/><button aria-label="More" onClick=${() => step(count + 0.5)}>+</button><span>× ${portion.label} (${portion.g} g)</span></div>`
      : html`<div class="f"><label for="pg">Weight</label><input id="pg" inputmode="decimal" value=${g} onInput=${e => setG(e.target.value)}/><em>g or mL</em></div>`}
    <button class="btn main" disabled=${!item} onClick=${() => add(item)}>${item ? `Add, ${energy(itemKcal(item))} ${energyUnit()}` : 'Add'}</button></div>`;
}

function TypedFood({name, add}) {
  const [d, setD] = useState({name, energy: '', protein_g: '', carbs_g: '', fat_g: ''}), [kj, setKj] = useState(settings.kj), set = o => setD(x => ({...x, ...o}));
  const energyIn = parse(d.energy), box = (id, label, key, unit) => html`<div class="f"><label for=${id}>${label}</label><input id=${id} inputmode="decimal" placeholder="Optional" value=${d[key]} onInput=${e => set({[key]: e.target.value})}/><em>${unit}</em></div>`;
  return html`<div class="card typed"><div class="f"><label for="tn">Name</label><input id="tn" class="wide" placeholder="Optional" value=${d.name} onInput=${e => set({name: e.target.value})}/></div>
    <${Seg} name="Energy unit" items=${[[false, 'kcal'], [true, 'kJ']]} on=${kj} pick=${setKj}/>
    <div class="f"><label for="te">Energy</label><input id="te" inputmode="decimal" placeholder="Needed" value=${d.energy} onInput=${e => set({energy: e.target.value})}/><em>${kj ? 'kJ' : 'kcal'}</em></div>
    ${box('tp', 'Protein', 'protein_g', 'g')}${box('tc', 'Carbs', 'carbs_g', 'g')}${box('tf', 'Fat', 'fat_g', 'g')}
    <button class="btn main" disabled=${energyIn === null} onClick=${() => add(typedItem({name: d.name, energy: energyIn, kj, protein_g: parse(d.protein_g), carbs_g: parse(d.carbs_g), fat_g: parse(d.fat_g)}))}>Add to this entry</button></div>`;
}

/** s = {q (already typed), pick (a match tapped on the capture screen), photos, k and id (an entry to add to), ask (they wanted food ideas)} */
function Find({s}) {
  const meal0 = s.pick && s.pick.startsWith('m:') && repeats(new Date(), Infinity).map(x => x.meal).find(m => m.name === s.pick.slice(2)), food0 = s.pick && s.pick.startsWith('f:') && findFood(s.pick.slice(2));
  const [q, setQ] = useState(s.q && !s.pick ? s.q : ''), [basket, setBasket] = useState(() => (meal0 ? meal0.items.map(i => ({...i})) : [])), [open, setOpen] = useState(food0 ? food0.name : null), [typing, setTyping] = useState(false), box = useRef(null);
  const [from, setFrom] = useState(meal0 || null);
  useEffect(() => { if (!s.q && !s.pick && box.current) box.current.focus(); }, []);
  const used = usedFoods(), counts = Object.fromEntries(Object.entries(used).map(([k, v]) => [k, v.n])), asked = q.trim();
  const first = !!food0 && !basket.length && !asked; // the one they tapped, until it's added
  const found = asked ? searchFoods(q, counts) : first ? [food0] : [...new Set([...Object.keys(used).sort((a, b) => used[b].n - used[a].n).slice(0, 8), ...suggestedFoods(settings.diet, settings.avoid)])].map(findFood).filter(Boolean).slice(0, 14);
  const meals = searchMeals(q, asked ? 3 : 4), photos = s.photos || [], total = totals(basket);
  const add = item => { setBasket(b => [...b, item]); setFrom(null); setOpen(null); setTyping(false); setQ(''); };
  const addMeal = m => { setFrom(basket.length ? null : m); setBasket(b => [...b, ...m.items.map(i => ({...i}))]); setQ(''); };
  const save = () => {
    const name = from ? from.name : entryName(basket), id = saveFoods(basket, {k: s.k, id: s.id, photos, from});
    Native.used();
    if (s.id) return closeSheet();
    go({tab: 'me', sheets: [], undo: {id, name}});
  };
  return html`<${Sheet} title=${s.id ? 'Add to this entry' : 'Log food'} back=${s.eat ? backOut : undefined} foot=${basket.length > 0 && html`<button class="btn main save" onClick=${save}>Save, ${energy(total.energy_kcal)} ${energyUnit()}</button>`}>
    ${s.ask && html`<p class="hint">Food ideas need an AI service. You can still add what you eat here.</p>`}
    ${!aiReady() && html`<p class="hint">With an AI service added, a photo or a sentence is read for you. <button class="blue inline" onClick=${() => openSheet('settings')}>Add one</button></p>`}
    ${photos.length > 0 && html`<div class="photos small">${photos.map((p, i) => html`<div key=${p}><img src=${`thumb/${p}`} alt=${`Photo ${i + 1}`}/></div>`)}</div>`}
    ${basket.length > 0 && html`<div class="card basket" role="status">${basket.map((i, n) => html`<div class="f" key=${`${i.name}${n}`}><span class="l">${i.name}<small>${itemLine(i)}</small></span><button class="round" aria-label=${`Remove ${i.name}`} onClick=${() => { setBasket(basket.filter((x, j) => j !== n)); setFrom(null); }}><${Icon} n="close" s=${18}/></button></div>`)}
      <p class="sum"><b>${energy(total.energy_kcal)} ${energyUnit()}</b> <span class="grey">${grams(total.protein_g)} g protein, ${grams(total.carbs_g)} g carbs, ${grams(total.fat_g)} g fat</span></p></div>`}
    <input ref=${box} class="text find" type="search" aria-label="Search foods" placeholder=${basket.length ? 'Add another food' : 'Search foods, e.g. spaghetti'} value=${q} onInput=${e => { setQ(e.target.value); setOpen(null); }}/>
    ${meals.length > 0 && !first && html`<h2>Your meals</h2><div class="card tight found">${meals.map(m => html`<div class="f" key=${m.name}><button class="l" onClick=${() => addMeal(m)}>${m.name}<small>${mealLine(m)}</small></button><button class="round plus" aria-label=${`Add ${m.name}`} onClick=${() => addMeal(m)}><${Icon} n="plus" s=${22}/></button></div>`)}</div>`}
    ${found.length > 0 && html`<h2>${asked || first ? 'Foods' : 'Common foods'}</h2><div class="card tight found">${found.map(f => { const u = usualItem(f, used), on = open === f.name; return html`<div key=${f.name}><div class="f"><button class="l" aria-expanded=${on} onClick=${() => setOpen(on ? null : f.name)}>${f.name}<small>${itemLine(u)}</small></button>${!on && html`<button class="round plus" aria-label=${`Add ${f.name}`} onClick=${() => add(u)}><${Icon} n="plus" s=${22}/></button>`}</div>${on && html`<${Portion} f=${f} add=${add}/>`}</div>`; })}</div>`}
    ${asked && !found.length && html`<p class="grey" style="margin-top:14px">No food by that name. Try fewer words, or enter the calories yourself.</p>`}
    ${typing ? html`<h2>Enter it yourself</h2><${TypedFood} name=${asked} add=${add}/>` : html`<button class="btn" style="margin-top:12px" onClick=${() => setTyping(true)}>Enter calories myself</button>`}
    <p class="hint">Food list numbers are from USDA food data. They're typical values, so a brand or a recipe may differ.</p><//>`;
}
