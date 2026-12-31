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
  const [sure, setSure] = useState(null);
  // Counted in the food's own units, so "2 chops" starts at 2 and goes up by one chop. The box's text is the one source of the amount.
  const portion = f.portions.find(p => p.label === label), of = p => (p && unitOf({basis: `${p.label} (${p.g} g)`})) || {n: 1}, per = of(portion).n, by = per > 1 ? 1 : 0.5;
  const [text, setText] = useState(String(+(count * per).toFixed(2))), units = readAmount('servings', text);
  const read = portion ? (units.error ? units : {value: units.value / per, ask: units.ask}) : readAmount('grams', g), item = read.error ? null : portion ? foodItem(f, portion, read.value) : foodItem(f, {g: read.value});
  const step = d => setText(String(Math.max(by, Math.min(10000, +((units.value || 0) + d).toFixed(2))))), pick = id => { setLabel(id); setText(String(of(f.portions.find(p => p.label === id)).n)); };
  const ask = read.ask && sure !== read.ask ? read.ask : '';
  return html`<div class="portion"><${Pills} items=${[...f.portions.map(p => [p.label, p.label]), ['', 'Grams']]} on=${label} pick=${pick}/>
    ${portion ? html`<div class="step"><button aria-label="Less" onClick=${() => step(-by)}>−</button><input inputmode="decimal" aria-label="How many" value=${text} onInput=${e => setText(e.target.value)}/><button aria-label="More" onClick=${() => step(by)}>+</button><span>${unitOf(foodItem(f, portion)) ? amountOf(foodItem(f, portion, units.error ? 1 : read.value)).unit : `× ${portion.label} (${portion.g} g)`}</span></div>`
      : html`<div class="f"><label for="pg">Weight</label><input id="pg" inputmode="decimal" value=${g} onInput=${e => setG(e.target.value)}/><em>g or mL</em></div>`}
    <button class="btn main" disabled=${!item} onClick=${() => (ask ? setSure(read.ask) : add(item))}>${item ? `Add, ${energy(itemKcal(item))} ${energyUnit()}` : 'Add'}</button>
    ${read.error && (portion ? text.trim() : g.trim()) ? html`<p class="fail" role="alert">${read.error}</p>` : ''}${read.ask && html`<p class="hint warn" role="alert">${ask ? `${ask} Tap Add again if it is.` : 'Tap Add again to add it.'}</p>`}</div>`;
}

function TypedFood({name, add}) {
  const [d, setD] = useState({name, energy: '', protein_g: '', carbs_g: '', fat_g: ''}), [kj, setKj] = useState(settings.kj), set = o => setD(x => ({...x, ...o}));
  const [sure, setSure] = useState(''), read = (key, kind) => (d[key].trim() ? readAmount(kind, d[key]) : {value: null});
  const all = {energy: read('energy', 'kcal'), protein_g: read('protein_g', 'macro'), carbs_g: read('carbs_g', 'macro'), fat_g: read('fat_g', 'macro')};
  // Kilojoules are a bigger number for the same food.
  if (kj && all.energy.value !== null) all.energy = readAmount('kcal', String(all.energy.value === undefined ? d.energy : all.energy.value / 4.184));
  const energyIn = d.energy.trim() && !all.energy.error ? typedNumber(d.energy) : null, ok = energyIn !== null && !Object.values(all).some(r => r.error), ask = Object.values(all).map(r => r.ask).filter(Boolean).join(' ');
  const why = key => d[key].trim() && all[key].error && html`<p class="fail" role="alert">${all[key].error}</p>`;
  const box = (id, label, key, unit) => html`<div class="f"><label for=${id}>${label}</label><input id=${id} inputmode="decimal" placeholder="Optional" value=${d[key]} onInput=${e => set({[key]: e.target.value})}/><em>${unit}</em></div>${why(key)}`;
  return html`<div class="card typed"><div class="f"><label for="tn">Name</label><input id="tn" class="wide" placeholder="Optional" value=${d.name} onInput=${e => set({name: e.target.value})}/></div>
    <${Seg} name="Energy unit" items=${[[false, 'kcal'], [true, 'kJ']]} on=${kj} pick=${setKj}/>
    <div class="f"><label for="te">Energy</label><input id="te" inputmode="decimal" placeholder="Needed" value=${d.energy} onInput=${e => set({energy: e.target.value})}/><em>${kj ? 'kJ' : 'kcal'}</em></div>${why('energy')}
    ${box('tp', 'Protein', 'protein_g', 'g')}${box('tc', 'Carbs', 'carbs_g', 'g')}${box('tf', 'Fat', 'fat_g', 'g')}
    <button class="btn main" disabled=${!ok} onClick=${() => (ask && sure !== ask ? setSure(ask) : add(typedItem({name: d.name, energy: energyIn, kj, protein_g: all.protein_g.value, carbs_g: all.carbs_g.value, fat_g: all.fat_g.value})))}>Add to this entry</button>${ok && ask && html`<p class="hint warn" role="alert">${ask} Tap Add again ${sure === ask ? 'to add it' : 'if it is'}.</p>`}</div>`;
}

/** s = {q (already typed), pick (a match tapped on the capture screen), photos, k and id (an entry to add to), ask (they wanted food ideas)} */
function Find({s}) {
  const meal0 = s.pick && s.pick.startsWith('m:') && repeats(new Date(), Infinity).map(x => x.meal).find(m => m.name === s.pick.slice(2)), food0 = s.pick && s.pick.startsWith('f:') && findFood(s.pick.slice(2));
  const key = draftKey(s.k, s.id), [draft] = useState(() => drafts()[key]);
  const [q, setQ] = useState(s.q && !s.pick ? s.q : ''), [basket, setBasket] = useState(() => (meal0 ? addItems(draft ? draft.items : [], meal0.items) : draft ? draft.items : [])), [open, setOpen] = useState(food0 ? food0.name : null), [typing, setTyping] = useState(false), box = useRef(null);
  // The day it was eaten: the one asked for, or named in what was typed.
  const [day, setDay] = useState(() => s.day || dayOfNote(s.q, today()) || today());
  const [from, setFrom] = useState(draft ? (meal0 ? null : draft.from || null) : meal0 || null);
  useEffect(() => { if (!s.q && !s.pick && box.current) box.current.focus(); }, []);
  const used = usedFoods(), counts = Object.fromEntries(Object.entries(used).map(([k, v]) => [k, v.n])), asked = q.trim();
  // The one they tapped stays at the top, so adding it doesn't swap the list from under their finger.
  const tapped = !!food0 && !asked, common = [...new Set([...Object.keys(used).sort((a, b) => used[b].n - used[a].n).slice(0, 8), ...suggestedFoods(settings.diet, settings.avoid)])].map(findFood).filter(Boolean);
  const found = asked ? searchFoods(q, counts) : (tapped ? [food0, ...common.filter(f => f.name !== food0.name)] : common).slice(0, 14);
  const meals = searchMeals(q, asked ? 3 : 4), photos = [...new Set([...((draft || {}).photos || []), ...(s.photos || [])])], total = totals(basket);
  useEffect(() => { saveDraft(key, {items: basket, photos, from}); }, [basket, from]);
  // Nothing closes or clears on adding, so the next tap lands where the last one did.
  const add = item => { setBasket(b => addItems(b, [item])); setFrom(null); setTyping(false); };
  const addMeal = m => { setFrom(basket.length ? null : m); setBasket(b => addItems(b, m.items)); };
  const save = () => {
    const name = from ? from.name : entryName(basket), id = saveFoods(basket, {k: s.id ? s.k : day, id: s.id, photos, from});
    saveDraft(key, null);
    Native.used();
    if (s.id) return closeSheet();
    go({tab: 'me', sheets: [], undo: {id, name}});
    if (day !== today()) notice(`Added to ${dayWord(day)}`);
  };
  return html`<${Sheet} title=${s.id ? 'Add to this entry' : 'Log food'} back=${s.eat ? backOut : undefined} foot=${basket.length > 0 && html`<button class="btn main save" onClick=${save}>Save, ${energy(total.energy_kcal)} ${energyUnit()}</button>`}>
    ${s.ask && html`<p class="hint">Food ideas need an AI service. You can still add what you eat here.</p>`}
    ${!aiReady() && html`<p class="hint" style="margin:0 0 12px">With an AI service added, a photo or a sentence is read for you. <button class="blue inline" onClick=${() => openSheet('ai')}>Add one</button></p>`}
    ${photos.length > 0 && html`<div class="photos small">${photos.map((p, i) => html`<div key=${p}><img src=${`thumb/${p}`} alt=${`Photo ${i + 1}`}/></div>`)}</div>`}
    ${!s.id && html`<div class="card tight" style="margin-bottom:10px"><div class="f"><label for="fd">Day eaten</label><input id="fd" class="when" type="date" max=${today()} value=${day} onChange=${e => e.target.value && e.target.value <= today() && setDay(e.target.value)}/></div></div>`}
    <input ref=${box} class="text find" type="search" aria-label="Search foods" placeholder=${basket.length ? 'Add another food' : 'Search foods, e.g. spaghetti'} value=${q} onInput=${e => { setQ(e.target.value); setOpen(null); }}/>
    ${meals.length > 0 && !tapped && html`<h2>Your meals</h2><div class="card tight found">${meals.map(m => html`<div class="f" key=${m.name}><button class="l" onClick=${() => addMeal(m)}>${m.name}<small>${mealLine(m)}</small></button><button class="round plus" aria-label=${`Add ${m.name}`} onClick=${() => addMeal(m)}><${Icon} n="plus" s=${22}/></button></div>`)}</div>`}
    ${found.length > 0 && html`<h2>${asked ? 'Foods' : 'Common foods'}</h2><div class="card tight found">${found.map(f => { const u = usualItem(f, used), on = open === f.name, had = basket.filter(i => i.name === f.name); return html`<div key=${f.name}><div class="f"><button class="l" aria-expanded=${on} onClick=${() => setOpen(on ? null : f.name)}>${f.name}<small class=${had.length ? 'added' : ''}>${had.length ? `Added: ${had.map(itemLine).join('; ')}` : itemLine(u)}</small></button>${!on && html`<button class="round plus" aria-label=${`Add ${f.name}`} onClick=${() => add(u)}><${Icon} n="plus" s=${22}/></button>`}</div>${on && html`<${Portion} f=${f} add=${add}/>`}</div>`; })}</div>`}
    ${asked && !found.length && html`<p class="grey" style="margin-top:14px">No food by that name. Try fewer words, or enter the calories yourself.</p>`}
    ${typing ? html`<h2>Enter it yourself</h2><${TypedFood} name=${asked} add=${add}/>` : html`<button class="btn" style="margin-top:12px" onClick=${() => setTyping(true)}>Enter calories myself</button>`}
    ${basket.length > 0 && html`<h2>Added</h2><div class="card basket" role="status">${basket.map((i, n) => html`<div key=${`${i.name}${n}`}><div class="f"><span class="l">${i.name}<small>${itemLine(i)}</small></span><button class="round" aria-label=${`Remove ${i.name}`} onClick=${() => { setBasket(basket.filter((x, j) => j !== n)); setFrom(null); }}><${Icon} n="close" s=${18}/></button></div>
      <${Amount} i=${i} set=${quantity => { setBasket(basket.map((x, j) => (j === n ? {...x, quantity} : x))); setFrom(null); }}/></div>`)}
      <p class="sum"><b>${energy(total.energy_kcal)} ${energyUnit()}</b> <span class="grey">${grams(total.protein_g)} g protein, ${grams(total.carbs_g)} g carbs, ${grams(total.fat_g)} g fat</span></p><button class="blue inline" onClick=${() => { setBasket([]); setFrom(null); }}>Clear these</button></div>`}
    <p class="hint">Food list numbers are from USDA food data. They're typical values, so a brand or a recipe may differ.</p><//>`;
}
