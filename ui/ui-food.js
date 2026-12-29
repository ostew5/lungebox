'use strict';
/* Meals, food ideas and the day's numbers. */

function Bar({have, goal, frac, p}) {
  return html`<div class="bar"><i class=${p.state === 'over' ? 'over' : p.state === 'hit' ? 'done' : ''} style=${`width:${Math.min(100, have / goal * 100)}%`}/>
    ${frac > 0 && frac < 1 && html`<u style=${`left:${frac * 100}%`}/>`}</div>`;
}

const carryWhy = ({from}) => { const big = [...from].sort((a, b) => Math.abs(b.share) - Math.abs(a.share))[0], name = dayName(big.k).toLowerCase(); return from.length > 1 ? 'the last few days' : `a ${big.off > 0 ? 'big' : 'small'} day ${name === 'yesterday' ? name : `on ${dayName(big.k)}`}`; };
const FuelCheck = () => html`<${Check} id="fuel" name="Eat more on hard training days" about="Adds calories and carbs for a hard sport session, logged or planned" on=${settings.fuel !== false} set=${fuel => saveSettings({fuel})}/>`;
/** The week behind today's numbers: what moved, what didn't, and how close is close enough. */
function Week() {
  const T = today(), base = goalsOn(T), now = dayGoals(T), move = carryFor(T), days = span(shift(T, -1), 7).map(k => ({k, d: loadDay(k)})).map(x => ({...x, kcal: dayTotals(x.d).energy_kcal, goal: fuelledGoals(x.k).energy_kcal, train: trainedKcal(x.k), fuel: fuelFor(x.k), on: isLogged(x.d), whole: looksWhole(x.d)}));
  const on = days.filter(x => x.on && x.goal), avg = on.length ? on.reduce((s, x) => s + x.kcal, 0) / on.length : null, u = energyUnit(), text = (n, z) => (z.hi === null ? `${amount(n, z.lo)} or more` : z.lo ? `${n.k === 'energy_kcal' ? energy(z.lo) : grams(z.lo)} to ${amount(n, z.hi)}` : `up to ${amount(n, z.hi)}`);
  return html`<${Sheet} title="Your week"><p class="lead" style="margin-bottom:14px">${move.kcal ? `Today's goal is ${energy(now.energy_kcal)} ${u}, ${energy(Math.abs(move.kcal))} ${move.kcal > 0 ? 'more' : 'less'} than usual, after ${carryWhy(move)}.` : settings.carry ? "Nothing to make up today. Your usual goal stands." : "Each day stands on its own."}</p>
    ${fuelFor(T).kcal > 0 && goalsOn(T).energy_kcal > 0 && html`<p class="good" style="margin:-8px 0 14px">+${energy(fuelFor(T).kcal)} ${u} for ${fuelFor(T).what}</p>`}
    <div class="card"><p class="read"><b>${avg === null ? 'No days logged' : `${energy(avg)} ${u}`}</b> ${avg !== null && html`<span class="grey">a day over the last week</span>`}</p>
      ${days.map(x => { const off = x.kcal - x.goal, fed = x.train > 0 && off > 0 && (settings.aim !== 'lose' || off - x.train <= x.goal * 0.1); return html`<p class="wk"><span>${dayName(x.k)}</span><span class=${!x.on || !x.goal ? 'grey' : Math.abs(off) <= x.goal * 0.1 || fed ? 'good' : off > 0 ? 'warn' : 'grey'}>${!x.on ? 'Not logged' : !x.goal ? `${energy(x.kcal)} ${u}` : Math.abs(off) <= x.goal * 0.1 ? 'On target' : fed ? 'On target, training day' : off < 0 && !x.whole ? 'Looks part logged' : `${energy(Math.abs(off))} ${u} ${off > 0 ? 'over' : 'under'}`}</span></p>`; })}</div>
    <h2>On target today</h2><div class="card tight">${NUTRIENTS.filter(n => now[n.k]).map(n => html`<div class="f"><span class="l">${n.name}<small>${{energy_kcal: 'Moves with your week', carbs_g: 'Moves with calories', fat_g: 'Moves with calories', protein_g: 'The same every day', fibre_g: 'The same every day'}[n.k] || "A day over is fine if most aren't"}</small></span><span style="text-align:right">${text(n, goalRange(n.k, now[n.k]))}</span></div>`)}</div>
    <h2>How it works</h2><ul><li>Landing within about 10% of your calories counts as a hit. Your logged numbers aren't more exact than that anyway.</li><li>Anything beyond that is shared over the next 4 days, never more than 10% off a day. One big meal doesn't need fixing the next morning.</li><li>A very small day adds a little back the same way, but only if it looks fully logged.</li><li>Protein doesn't carry over. Extra yesterday doesn't cover today.</li><li>A day with a hard session is never lowered, and eating more on a training day is on target. If you're losing weight, only the extra your training used is.</li><li>If you aren't losing weight, nothing is lowered unless the last 7 days as a whole are over.</li><li>A hard or all out sport session adds food that day, for what it uses beyond your usual training.</li><li>Your weight often jumps for a day or two after a big or salty day. That is mostly water and food, not fat.</li></ul>
    <div class="card tight" style="margin-top:16px"><${Check} id="carry" name="Let days follow on" about="Turn off if you'd rather start fresh each day" on=${settings.carry} set=${carry => saveSettings({carry})}/><${FuelCheck}/></div><//>`;
}
/** The day at a glance. Everything else about the day's numbers is one tap away, so nothing is said twice. */
function Summary({t, frac}) {
  const g = dayGoals(today()), move = carryFor(today()), extra = g.energy_kcal ? fuelFor(today()) : {kcal: 0}, R = n => goalRange(n.k, g[n.k]), [cal, ...rest] = NUTRIENTS, macros = rest.slice(0, 3);
  const pc = g.energy_kcal && pace(cal.kind, t.energy_kcal, g.energy_kcal, frac);
  if (!Object.values(g).some(Boolean)) return html`<section class="card"><div class="big"><b>${energy(t.energy_kcal)}</b><span class="grey">${energyUnit()}</span></div><button class="more blue" onClick=${() => openSheet('you')}>Set goals to see your pace</button>${settings.creatine > 0 && html`<${Creatine} day=${loadDay(today())}/>`}</section>`;
  return html`<section class="card" aria-label="Nutrition today">
    <div class="big"><b>${energy(t.energy_kcal)}</b><span class="grey">${g.energy_kcal ? `/ ${energy(g.energy_kcal)} ` : ''}${energyUnit()}</span>${pc && html`<span class=${'st ' + pc.tone}>${say(cal, pc)}</span>`}</div>
    ${pc && html`<${Bar} have=${t.energy_kcal} goal=${g.energy_kcal} frac=${frac} p=${pc}/>`}
    ${pc && html`<button class="rng" onClick=${() => openSheet('week')}>${move.kcal ? html`<b>${energy(Math.abs(move.kcal))} ${energyUnit()} ${move.kcal > 0 ? 'more' : 'less'} today</b> after ${carryWhy(move)}. ` : ''}${energy(R(cal).lo)} to ${energy(R(cal).hi)} is on target <${Icon} n="next" s=${15}/></button>`}
    ${extra.kcal > 0 && html`<p class="good fuelled">+${energy(extra.kcal)} ${energyUnit()} for ${extra.what}</p>`}
    <div class="macros">${macros.map(n => { const goal = g[n.k], z = R(n), p = goal && pace(n.kind, t[n.k], goal, frac, z.lo); return html`<div><small>${n.name}</small><p><b>${grams(t[n.k])}</b>${goal ? html`<span class="grey"> / ${grams(goal)} g</span>` : html`<span class="grey"> g</span>`}</p>${p && html`<${Bar} have=${t[n.k]} goal=${goal} frac=${n.kind === 'flex' ? null : frac} p=${p}/><small class=${p.tone}>${p.state === 'hit' ? 'Goal hit' : p.state === 'over' ? `${grams(p.by)} g over` : t[n.k] >= z.lo ? 'In range' : `${grams(z.lo - t[n.k])} g to go`}</small>`}</div>`; })}</div>
    <button class="more blue" onClick=${() => openSheet('food')}>All nutrients</button>${settings.creatine > 0 && html`<${Creatine} day=${loadDay(today())}/>`}</section>`;
}

const MealStats = ({m}) => { const t = totals(m.items); return html`<div class="stats">
  <div class="stat"><small>${settings.kj ? 'Energy' : 'Calories'}</small>${energy(t.energy_kcal)}${settings.kj ? ' kJ' : ''}</div>
  ${NUTRIENTS.slice(1, 4).map(n => html`<div class="stat"><small>${n.name}</small>${amount(n, t[n.k])}</div>`)}</div>`; };
const title = m => m.name || (m.photos.length ? 'New meal' : m.note || 'New meal');
const summaryOf = m => m.description || (m.items || []).map(i => i.name).join(', ');
const FatAsk = ({k, m}) => html`<div class="fatask"><p>Any oil, butter or sauce?</p><div class="pills">${FATS.map(f => html`<button class="pill" onClick=${() => answerFat(k, m.id, f)}>${f.label}</button>`)}</div></div>`;
/** One tap for the day's creatine, inside the day's card. */
function Creatine({day}) {
  const g = creatineOf(day), run = streak(today(), k => shift(k, -1), k => creatineOf(loadDay(k)) > 0);
  return html`<button class="creatine" aria-pressed=${g > 0} onClick=${toggleCreatine}><span class="l">Creatine<small>${g > 0 ? `${grams(g)} g taken${run > 1 ? `, ${run} days in a row` : ''}` : `${grams(settings.creatine)} g, tap when you've had it`}</small></span><span class=${'tick ' + (g > 0 ? 'on' : '')}>${g > 0 && html`<${Icon} n="check" s=${20}/>`}</span></button>`;
}
/** Eat, Repeat: meals you've had before, logged with no photo and no request. */
function Again() {
  const list = repeats(), out = () => { closeSheet(); Native.go('camera'); };
  return html`<${Sheet} title="Repeat a meal" back=${out}>${list.length ? html`<p class="grey" style="margin:4px 0 12px">Tap one to log it now.</p><div class="again">${list.map(({meal: m}) => html`<button key=${m.name} onClick=${() => go({sheets: [], undo: {id: logAgain(m), name: m.name}})}>${m.photos[0] && html`<img src=${`thumb/${shots(m)[0]}`} alt=""/>`}<span><b>${m.name}</b><small>${energy(totals(m.items).energy_kcal)} ${energyUnit()}, ${grams(totals(m.items).protein_g)} g protein</small></span></button>`)}</div>`
    : html`<div class="card empty" style="margin-top:12px"><p class="grey">Meals you log show up here, ready to log again.</p><button class="btn main" style="margin-top:16px" onClick=${out}>Log a meal</button></div>`}<//>`;
}
const Undo = () => { const u = ui.undo; return u && loadDay(today()).meals.some(m => m.id === u.id) ? html`<div class="card undo" role="status"><span>Logged ${u.name}</span><button class="blue" onClick=${() => { removeMeal(today(), u.id); go({undo: null}); }}>Undo</button></div>` : null; };

/* ---------- day review ---------- */
function Review({s: {k}}) {
  const day = loadDay(k), v = day.review || {status: 'working'}, busy = v.status === 'working', left = (v.fixes || []).filter(f => !f.done).length;
  const next = stronger(v.model ? v : review1()), n = i => NUTRIENTS[i];
  const change = f => { const m = day.meals.find(x => x.id === f.meal), i = m && m.items[f.food]; if (!i) return null; const was = totals([i]), now = totals([{per_basis: {...i.per_basis, ...f.to}, quantity: f.quantity}]);
    return [0, 1, 2, 3].filter(j => Math.abs(now[n(j).k] - was[n(j).k]) >= (j ? 0.5 : 5)).map(j => html`<p><span>${n(j).name}</span><span>${amount(n(j), was[n(j).k])} → <b>${amount(n(j), now[n(j).k])}</b></span></p>`); };
  return html`<${Sheet} title=${`${dayName(k)}, reviewed`} right=${busy && html`<span class="spin"/>`}>
    ${busy && !v.verdict && html`<div class="card empty" style="margin-top:14px"><p class="grey" role="status">Checking every meal and the day as a whole. This can take a minute.</p></div>`}
    ${v.error && html`<p class="fail">${v.error}</p>`}
    ${v.status === 'failed' && html`<button class="btn main" style="margin-top:14px" onClick=${() => review(k)}>Try again</button>`}
    ${v.verdict && html`<p class="lead">${v.verdict}</p>
      ${reviewStale(day) && html`<p class="hint warn" style="margin-bottom:12px">You've changed this day since the review.</p>`}
      ${v.fixes.length > 0 && html`<h2>${left ? `${left} ${left === 1 ? 'food' : 'foods'} worth checking` : 'Corrections'}</h2>${v.fixes.map((f, i) => html`<div class="card item"><strong>${f.name}</strong><p class="why">${f.reason}</p>
        ${f.done ? html`<p class="hint good">Corrected</p>` : html`<div class="after">${change(f)}</div><button class="btn" style="background:var(--raise);margin-top:12px" onClick=${() => applyFix(k, i)}>Use the new numbers</button>`}</div>`)}`}
      ${!v.fixes.length && html`<p class="hint">Every entry's numbers looked reasonable.</p>`}
      <h2>Macros</h2><div class="card">${v.macros.map((m, i) => html`<div style=${i ? 'margin-top:14px' : ''}><b style="font-weight:600">${m.name}</b><p class="grey">${m.comment}</p></div>`)}</div>
      ${v.went_well.length > 0 && html`<h2>What went well</h2><ul>${v.went_well.map(x => html`<li>${x}</li>`)}</ul>`}
      ${v.could_change.length > 0 && html`<h2>For next time</h2><ul>${v.could_change.map(x => html`<li>${x}</li>`)}</ul>`}
      <${ByAi} more="General information, not dietary or medical advice."/>
      <button class="btn main" style="margin-top:20px" disabled=${busy} onClick=${() => review(k)}>${busy ? 'Reviewing' : 'Review again'}</button>
      ${next && html`<button class="btn" disabled=${busy} onClick=${() => review(k, next)}>Review with ${pickName(next)} instead</button>`}`}<//>`;
}

/* ---------- ideas ---------- */
function Idea({i, n}) {
  const had = plan.eaten.includes(n), t = dayTotals(loadDay(today())), g = dayGoals(today()), frac = dayFraction(new Date(), settings.start, settings.end);
  // Compared with where they should be right now, not with the whole day.
  const after = k => {
    const x = NUTRIENTS.find(x => x.k === k);
    if (!g[k] || had) return null;
    const p = pace(x.kind, t[k] + i[k], g[k], frac), by = amount(x, p.by);
    return {name: x.name, tone: p.tone, text: {hit: 'daily goal hit', on: 'on pace', behind: `${by} behind pace`, ahead: `${by} ahead of pace`, togo: `${by} to go`, over: `${by} over for the day`}[p.state]};
  };
  const lifts = [after('protein_g'), after('energy_kcal')].filter(Boolean);
  return html`<div class="card item"><strong style="font-size:18px">${i.title}</strong><p style="margin-top:4px">${i.why}</p>
    <div class="stats"><div class="stat"><small>${settings.kj ? 'Energy' : 'Calories'}</small>${energy(i.energy_kcal)}${settings.kj ? ' kJ' : ''}</div>
      ${NUTRIENTS.slice(1, 4).map(x => html`<div class="stat"><small>${x.name}</small>${amount(x, i[x.k])}</div>`)}</div>
    <ul>${i.portions.map(p => html`<li>${p}</li>`)}</ul><p class="grey">${i.how}</p>
    ${i.to_buy.length > 0 && html`<p class="hint warn">Not seen in your photos: ${i.to_buy.join(', ')}</p>`}
    ${lifts.length > 0 && html`<div class="after"><small class="grey">After eating this</small>${lifts.map(l => html`<p><span>${l.name}</span><span class=${l.tone}>${l.text}</span></p>`)}</div>`}
    <button class="btn" style="background:var(--raise);margin-top:14px" disabled=${had} onClick=${() => eatIdea(n)}>${had ? 'Logged' : 'I ate this'}</button>${!had && html`<p class="hint">Opens the camera so you can add photos or say what you changed.</p>`}</div>`;
}
function Plan() {
  const r = plan.result, busy = plan.status === 'working';
  return html`<${Sheet} title="What to eat">
    ${plan.photos.length > 0 && html`<div class="photos small">${plan.photos.map((p, i) => html`<div key=${p}><img src=${`thumb/${p}`} alt=${`Photo ${i + 1}`}/></div>`)}</div>`}
    ${plan.note && html`<p class="note">${plan.note}</p>`}
    ${busy ? html`<div class="card empty" style="margin-top:14px"><span class="spin" style="display:block;margin:0 auto 12px"/><p class="grey" role="status">Matching ${plan.photos.length ? 'what you have' : 'some ideas'} to where you should be by now</p></div>`
      : plan.status === 'failed' ? html`<p class="fail">${plan.error}</p><button class="btn main" style="margin-top:14px" onClick=${() => runPlan()}>Try again</button>`
      : html`<p class="lead" style="margin-bottom:6px">${r.summary}</p><p class="grey" style="margin-bottom:14px">Pick one. They are sized for right now, not the whole day.</p>${r.problem && html`<p class="hint warn">${r.problem}</p>`}
        ${r.ideas.map((i, n) => html`<${Idea} key=${n} i=${i} n=${n}/>`)}
        ${r.foods_seen.length > 0 && html`<h2>Spotted in your photos</h2><p class="grey">${r.foods_seen.join(', ')}</p>`}
        <p class="hint">Written by AI, so it can be wrong. Numbers are estimates. ${settings.avoid ? `Avoiding: ${settings.avoid}. It can miss allergens, so always read the packet.` : 'Add allergies or foods you avoid in Settings.'}</p>
        <button class="btn" style="margin-top:14px" onClick=${() => Native.ask()}>Ask again with new photos</button>`}<//>`;
}

/* ---------- one meal: the whole story ---------- */
const SOURCE = {label: 'Read from the label', web: 'Found on the web', estimate: 'Estimated'};
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
/** Where a food's numbers came from, in full. */
function Origin({m, i}) {
  const n = i.label_photo ? shots(m).indexOf(i.label_photo) + 1 : 0;
  return html`<div class="origin"><b class=${i.confidence === 'low' ? 'warn' : ''}>${i.edited ? 'Changed by you' : SOURCE[i.source] || 'Estimated'}${!i.edited && i.confidence === 'low' ? ', worth checking' : ''}</b>
    ${i.source_detail && html`<p>${i.edited ? `Originally: ${i.source_detail}` : i.source_detail}</p>`}
    ${n > 0 && Native.hasPhoto(i.label_photo) && html`<button class="shot" onClick=${() => openSheet('photo', {p: i.label_photo})}><img src=${`thumb/${i.label_photo}`} alt=""/><span>See the label photo</span></button>`}
    ${i.link && html`<a href=${i.link.url} target="_blank" rel="noopener noreferrer">${i.link.title === i.link.url ? hostOf(i.link.url) : i.link.title}<small>${hostOf(i.link.url)}</small></a>`}</div>`;
}
function Item({m, k, i, idx}) {
  const [open, setOpen] = useState(false), wrong = faults(i), t = totals([i]);
  const fix = (n, v) => {
    let x = parse(v);
    if (x !== null && n.k === 'energy_kcal' && settings.kj) x /= 4.184;
    if (x === null && NUTRIENTS.indexOf(n) < 4) return redraw();
    editMeal(k, m.id, d => { d.items[idx].per_basis[n.k] = x; d.items[idx].edited = true; });
  };
  const shown = String(+i.quantity.toFixed(2)), set = v => { if (v !== null) editMeal(k, m.id, x => { x.items[idx].quantity = Math.round(v * 100) / 100; }); };
  return html`<div class="card item"><header><div><strong>${i.name}</strong><p>${amount(NUTRIENTS[0], t.energy_kcal)}, ${grams(t.protein_g)} g protein</p></div>
      ${m.items.length > 1 && html`<button class="round" style="background:none;margin:-10px -10px 0 0" aria-label=${`Remove ${i.name}`} onClick=${() => editMeal(k, m.id, x => { x.items.splice(idx, 1); })}><${Icon} n="close" s=${20}/></button>`}</header>
    <div class="step"><button aria-label="Less" onClick=${() => set(Math.max(0, i.quantity - 0.5))}>−</button><input key=${shown} inputmode="decimal" aria-label="How many" defaultValue=${shown} onChange=${e => { const v = parse(e.target.value); v === null ? (e.target.value = shown) : set(v); }}/>
      <button aria-label="More" onClick=${() => set(i.quantity + 0.5)}>+</button><span>× ${i.basis}</span></div>
    ${i.how_worked_out && html`<p class="why">${i.how_worked_out}</p>`}
    <${Origin} m=${m} i=${i}/>
    ${wrong.map(f => html`<p class="hint warn">Looks misread: ${f}.</p>`)}
    <button class="more blue" aria-expanded=${open} onClick=${() => setOpen(!open)}>${open ? 'Hide numbers' : 'See and fix all numbers'}</button>
    ${open && html`<div class="nums"><p class="hd"><span/><span>${i.basis}</span><span>You ate</span></p>${NUTRIENTS.map(n => { const v = i.per_basis[n.k], id = `${m.id}-${idx}-${n.k}`, none = v === null || v === undefined; return html`<p key=${n.k}><label for=${id}>${n.name}</label>
      <input id=${id} key=${String(v)} inputmode="decimal" placeholder="?" defaultValue=${none ? '' : String(+(n.k === 'energy_kcal' && settings.kj ? v * 4.184 : v).toFixed(1))} onChange=${e => fix(n, e.target.value)}/><span class=${none ? 'grey' : ''}>${none ? 'Unknown' : amount(n, v * i.quantity)}</span></p>`; })}</div>`}</div>`;
}
/** Everything about how an entry was read: what each photo showed, searches, pages, model. */
function Story({m}) {
  const s = m.story, read = (m.reads || []).slice(-1)[0], ps = shots(m);
  if (!m.items) return null;
  if (m.again) return html`<h2>How this was worked out</h2><p class="grey">Copied from an earlier entry. Each food above keeps its original source.</p>`;
  return html`<h2>How this was worked out</h2><div class="card story">
    ${m.idea && html`<div><small>Based on a suggestion</small><p>${m.idea.title}: ${m.idea.portions.join(', ')}</p></div>`}
    ${m.note && html`<div><small>You said</small><p>${m.note}</p></div>`}
    ${s && s.photos_show.length > 0 && html`<div><small>What it saw</small>${s.photos_show.map((t, i) => html`<p>Photo ${i + 1}: ${t}</p>`)}</div>`}
    ${s && s.queries.length > 0 && html`<div><small>What it searched for</small>${s.queries.map(q => html`<p>${q}</p>`)}</div>`}
    ${s && s.links.length > 0 && html`<div><small>Pages it found</small>${s.links.slice(0, 8).map(l => html`<a href=${l.url} target="_blank" rel="noopener noreferrer">${l.title}<small>${hostOf(l.url)}</small></a>`)}${s.links.length > 8 && html`<p class="grey">and ${s.links.length - 8} more</p>`}</div>`}
    ${s && !s.queries.length && !m.searches && html`<div><small>Web search</small><p>Not used for this one</p></div>`}
    <div><small>Read by</small><p>${modelName(m.model) || 'Unknown model'}${read ? `${read.by && read.by !== 'Anthropic' ? ` on ${read.by}` : ''}, ${when(read.at)}` : ''}${(m.reads || []).length > 1 ? ` (read ${m.reads.length} times)` : ''}</p></div>
    ${!s && html`<p class="hint" style="margin:0">This was read before the app kept links and photo notes. Work it out again below to get them.</p>`}</div>`;
}
function Meal({s: {k, id}}) {
  const m = loadDay(k).meals.find(x => x.id === id), [note, setNote] = useState(m ? m.note : '');
  useEffect(() => { window.onDictate = t => setNote(n => (n.trim() ? `${n.trim()} ${t}` : t)); return () => { window.onDictate = null; }; }, []);
  if (!m) return html`<${Sheet} title="Meal"><p class="grey">This entry was deleted.</p><//>`;
  const busy = m.status === 'working', up = stronger(m, m.photos.length > 0), ps = shots(m), cover = ps[0], t = m.items ? totals(m.items) : null, shows = m.story ? m.story.photos_show : [];
  const again = pick => { editMeal(k, m.id, x => { x.note = note.trim(); }); work(k, m.id, pick); };
  return html`<${Sheet} title=${title(m)} right=${busy && html`<span class="spin"/>`}>
    ${ps.length > 0 && html`<div class="photos">${ps.map((p, i) => { const show = shows[m.photos.indexOf(p)]; return html`<figure key=${p}><img src=${`photo/${p}`} alt=${show || `Photo ${i + 1}`} onClick=${() => openSheet('photo', {p})}/>${show && html`<figcaption>${show}</figcaption>`}${ps.length > 1 && (p === cover ? html`<span class="pick">Meal photo</span>`
      : html`<button class="pick" onClick=${() => editMeal(k, m.id, x => { x.cover = p; x.coverPicked = true; })}>Use as meal photo</button>`)}</figure>`; })}</div>`}
    <p class="grey" style="margin-top:12px">${dayName(k)}, ${clock(m.time)}${m.description ? `. ${m.description}` : ''}</p>
    ${m.error && html`<p class="fail">${m.error}</p>`}${m.problem && html`<p class="hint warn">${m.problem}</p>`}
    ${m.idea && !m.items && !busy && html`<button class="btn" style="margin-top:12px" onClick=${() => editMeal(k, m.id, x => Object.assign(x, asSuggested(x.idea)))}>Log it as suggested</button>`}
    ${asksFat(m) && html`<${FatAsk} k=${k} m=${m}/>`}
    ${t && html`<div class="card total">${NUTRIENTS.map(n => { const part = m.items.some(i => i.per_basis[n.k] === null || i.per_basis[n.k] === undefined); return html`<div class="stat"><small>${n.name}</small>${amount(n, t[n.k])}${part ? '+' : ''}</div>`; })}</div>${m.items.some(i => NUTRIENTS.some(n => i.per_basis[n.k] === null || i.per_basis[n.k] === undefined)) && html`<p class="hint">+ means a food's number is unknown, so the real total is higher.</p>`}`}
    ${m.items && m.items.length > 0 && html`<h2>${plural(m.items.length, 'food')}</h2>${m.items.map((i, idx) => html`<${Item} key=${i.name + idx} m=${m} k=${k} i=${i} idx=${idx}/>`)}`}
    <${Story} m=${m}/>
    <h2>Details</h2><div class="card tight"><div class="f"><label for="nm">Title</label><input id="nm" class="wide" value=${m.name || ''} placeholder="Named for you" onChange=${e => { const v = e.target.value.trim(); if (v) editMeal(k, m.id, x => { x.name = v; x.named = true; }); }}/></div><div class="f"><label for="tm">Eaten at</label><input id="tm" type="time" value=${m.time} onChange=${e => e.target.value && editMeal(k, m.id, x => { x.time = e.target.value; })}/></div></div>
    <h2>${m.items ? 'Not right?' : 'Try again'}</h2>
    <div class="dictate"><textarea class="text" aria-label="Note" placeholder="Tell it what to fix, e.g. it was 3 servings" value=${note} onInput=${e => setNote(e.target.value)}/><button class="round" aria-label="Dictate a note" onClick=${() => Native.dictate()}><${Icon} n="mic"/></button></div>
    <div style="margin-top:10px"><button class="btn main" disabled=${busy} onClick=${() => again()}>${busy ? 'Working it out' : 'Work it out again'}</button>
      ${up && html`<button class="btn" disabled=${busy} onClick=${() => again(up)}>Try with ${pickName(up)} instead</button>`}
      ${m.items && m.items.length > 0 && html`<button class="btn" onClick=${() => { const n = logAgain(m); Native.go('me'); go({sheets: [], undo: {id: n, name: m.name}}); }}>Log it again now</button>`}
      <${Sure} text="Delete entry" act=${() => { removeMeal(k, m.id); closeSheet(); }}/></div><//>`;
}
const Photo = ({s: {p, drop}}) => html`<div class="sheet full"><button class="round" aria-label="Back" onClick=${() => closeSheet()}><${Icon} n="back"/></button>${drop && html`<div class="dropit"><${Sure} text="Remove photo" act=${() => { drop(); closeSheet(); }}/></div>`}<div><img src=${`photo/${p}`} alt="Full photo"/></div></div>`;
