'use strict';
/* Meals, food ideas and the day's numbers. */

/** Full once the amount is on target. at = where you'd be by now, in the same units, or null. */
function Bar({have, goal, p, at = null, label}) {
  return html`<div class="bar"><i class=${p.state === 'over' ? 'over' : p.state === 'hit' ? 'done' : ''} style=${`width:${goal ? Math.min(100, have / goal * 100) : 100}%`}/>
    ${at !== null && html`<u role="img" aria-label=${label} style=${`left:${at / goal * 100}%`}/>`}</div>`;
}

const carryWhy = ({from}) => { const big = [...from].sort((a, b) => Math.abs(b.share) - Math.abs(a.share))[0], name = dayName(big.k).toLowerCase(); return from.length > 1 ? 'the last few days' : `a ${big.off > 0 ? 'big' : 'small'} day ${name === 'yesterday' ? name : `on ${dayName(big.k)}`}`; };
const FuelCheck = () => html`<${Check} id="fuel" name="Eat more on hard training days" about="Adds calories and carbs for a hard sport session, logged or planned" on=${settings.fuel !== false} set=${fuel => saveSettings({fuel})}/>`;
/** The last seven finished days that are complete enough to average. */
const fullDays = () => span(shift(today(), -1), 7).filter(k => fullDay(loadDay(k), goalsOn(k).energy_kcal));
const FULL_DAY = 'A day counts once it has three entries with one after 4 pm, reaches most of your calorie goal, or you say it was everything.';
const setComplete = (k, on) => editDay(k, d => { if (on) d.complete = true; else delete d.complete; });
/** The week behind today's numbers: what moved, what didn't, and how close is close enough. */
function Week() {
  const T = today(), now = dayGoals(T), move = carryFor(T), days = span(shift(T, -1), 7).map(k => ({k, d: loadDay(k)})).map(x => ({...x, kcal: dayTotals(x.d).energy_kcal, goal: shownGoals(x.k).energy_kcal, train: trainedKcal(x.k), on: isLogged(x.d)})).map(x => ({...x, full: fullDay(x.d, goalsOn(x.k).energy_kcal)}));
  // A day far under isn't paid back at once, which is worth saying when the little that's added looks odd beside it.
  const short = days.slice(-4).find(x => x.full && x.goal && x.kcal < x.goal * 0.7);
  const full = days.filter(x => x.full), avg = full.length ? full.reduce((s, x) => s + x.kcal, 0) / full.length : null, u = energyUnit(), cal = NUTRIENTS[0];
  const dayLine = x => { if (x.d.cheat) return ['grey', 'Cheat day']; if (!x.on) return ['grey', 'Not logged']; if (!x.goal) return ['grey', `${energy(x.kcal)} ${u}`]; const p = standing(x.kcal, goalRange(cal.k, x.goal), x.goal);
    if (p.state === 'low') return ['grey', `${energy(x.kcal)} ${u}`];
    // Eating more on a training day is the plan, not a miss. Losing weight, only what the training used is.
    if (p.state === 'over' && x.train > 0 && (settings.aim !== 'lose' || x.kcal - x.goal - x.train <= x.goal * 0.1)) return ['good', 'On target, training day']; return p.state === 'in' ? ['good', 'On target'] : p.state === 'togo' ? ['grey', x.full ? `${energy(p.by)} ${u} under` : 'Part logged'] : ['warn', `${energy(p.by)} ${u} over`]; };
  return html`<${Sheet} title="Your week"><p class="lead" style="margin-bottom:14px">${move.kcal ? `Today's goal is ${energy(now.energy_kcal)} ${u}, ${energy(Math.abs(move.kcal))} ${move.kcal > 0 ? 'more' : 'less'} than usual, after ${carryWhy(move)}.` : settings.carry ? "Nothing to make up today. Your usual goal stands." : "Each day stands on its own."}</p>
    ${fuelFor(T).kcal > 0 && goalsOn(T).energy_kcal > 0 && html`<p class="good" style="margin:-8px 0 14px">+${energy(fuelFor(T).kcal)} ${u} for ${fuelFor(T).what}</p>`}
    ${short && settings.carry && html`<p class="hint" style="margin:-6px 0 14px">${dayName(short.k)} was ${energy(short.goal - short.kcal)} ${u} under. Only a little is added back each day, at most 10% over 4 days, because eating it all back at once isn't needed or easy. What helps most is eating enough from here, especially around training.</p>`}
    <${GoingSection}/>
    <div class="card"><p class="read"><b>${avg === null ? 'No full days yet' : `${energy(avg)} ${u}`}</b> ${avg !== null && html`<span class="grey">a day, over ${plural(full.length, 'full day')} this week</span>`}</p>
      ${days.map(x => { const [tone, words] = dayLine(x); return html`<p class="wk"><span>${dayName(x.k)}</span><span class=${tone}>${words}${x.on && !x.full && !x.d.cheat && html` <button class="blue inline" aria-label=${`${dayName(x.k)}: that was everything`} onClick=${() => setComplete(x.k, true)}>That was all</button>`}</span></p>`; })}
      <p class="hint">Days logged only in part are left out of the average. ${FULL_DAY}</p></div>
    <h2>Today's goals</h2><div class="card tight">${NUTRIENTS.filter(n => now[n.k]).map(n => html`<div class="f"><span class="l">${n.name}<small>${{energy_kcal: 'Moves with your week', carbs_g: 'Moves with calories', fat_g: 'Moves with calories', protein_g: 'The same every day', fibre_g: 'The same every day'}[n.k] || "A day over is fine if most aren't"}. ${goalRange(n.k, now[n.k]).low ? 'Very low, see Settings' : `On target: ${rangeText(n, goalRange(n.k, now[n.k]))}`}</small></span><span style="text-align:right">${amount(n, now[n.k])}</span></div>`)}</div>
    <h2>How it works</h2><ul><li>Landing within about 10% of your calories counts as a hit. Your logged numbers aren't more exact than that anyway.</li><li>Anything beyond that is shared over the next 4 days, never more than 10% off a day. One big meal doesn't need fixing the next morning.</li><li>A very small day adds a little back the same way, but only if it looks fully logged. If you're losing weight, only a day more than 30% under counts, or a short day with hard training.</li><li>Match day is never changed by the days before.</li><li>A cheat day is left out: it isn't in the average, and nothing is taken off the days after it.</li><li>Protein doesn't carry over. Extra yesterday doesn't cover today.</li><li>A day with a hard session is never lowered, and eating more on a training day is on target. If you're losing weight, only the extra your training used is.</li><li>If you aren't losing weight, nothing is lowered unless the last 7 days as a whole are over.</li><li>A hard or all out sport session adds food that day, for what it uses beyond your usual training.</li><li>Your weight often jumps for a day or two after a big or salty day. That is mostly water and food, not fat.</li></ul>
    <div class="card tight" style="margin-top:16px"><${Check} id="carry" name="Let days follow on" about="Turn off if you'd rather start fresh each day" on=${settings.carry} set=${carry => saveSettings({carry})}/><${FuelCheck}/></div><//>`;
}
/** A light day only counts in averages and carry-over once you say it was all of it. */
function DayDone() {
  const d = loadDay(today());
  if (d.complete) return html`<p class="hint">Marked as everything you ate today. <button class="blue inline" onClick=${() => setComplete(today(), false)}>Undo</button></p>`;
  return isLogged(d) && !fullDay(d, goalsOn(today()).energy_kcal) && html`<button class="more blue" style="display:block" onClick=${() => setComplete(today(), true)}>That was everything today</button>`;
}
/** Where today's calories stand against the range that counts and the time of day. at is where an even day would have you by now, or null. */
function calNow(t) {
  const g = dayGoals(today()), cal = NUTRIENTS[0], goal = g.energy_kcal; if (!goal) return null;
  const z = goalRange(cal.k, goal), p = standing(t.energy_kcal, z, goal), frac = loadDay(today()).complete || z.low ? 0 : dayFraction(new Date(), settings.start, settings.end);
  return {goal, cal, z, p, frac, at: byNow(cal.kind, goal, frac), tone: p.state === 'in' ? 'good' : p.state === 'over' && cal.kind !== 'flex' ? 'warn' : 'grey', losing: settings.aim === 'lose' || settings.aim === 'recomp'};
}
/** What moved today's calorie goal, and what counts as on target. */
function DayNotes({t}) {
  const c = calNow(t), move = carryFor(today()), extra = c ? fuelFor(today()) : {kcal: 0}, cal = NUTRIENTS[0]; if (!c) return null;
  const line = c.at !== null && byNowLine(t.energy_kcal, c.at, c.goal, {unit: energyUnit(), per: settings.kj ? 4.184 : 1, losing: c.losing, under: c.frac >= LATE && t.energy_kcal < myFloor() * 0.85, quiet: lowFuel()});
  return html`
    ${line && html`<button class="bynow" onClick=${() => openSheet('settings', {at: 'eating'})}>${line}</button>`}
    ${c && html`<button class="rng" onClick=${() => openSheet('week')}><b class=${c.tone}>${standingText(cal, c.p)}</b>. ${move.kcal ? html`<b>${energy(Math.abs(move.kcal))} ${energyUnit()} ${move.kcal > 0 ? 'more' : 'less'} today</b> after ${carryWhy(move)}. ` : ''}${c.z.low ? 'This is under what your body uses at rest.' : `On target is ${rangeText(cal, c.z)}`} <${Icon} n="next" s=${15}/></button>`}
    ${extra.kcal > 0 && html`<p class="good fuelled">+${energy(extra.kcal)} ${energyUnit()} for ${extra.what}</p>`}`;
}
/** The day at a glance. Everything else about the day's numbers is one tap away, so nothing is said twice. */
function Summary({t}) {
  if (isCheat(today())) return html`<${CheatCard}/>`;
  const g = dayGoals(today()), R = n => goalRange(n.k, g[n.k]), [cal, ...rest] = NUTRIENTS, macros = rest.slice(0, 3);
  if (!Object.values(g).some(Boolean)) return html`<section class="card"><div class="big"><b>${energy(t.energy_kcal)}</b><span class="grey">${energyUnit()}</span></div><button class="more blue" onClick=${() => openSheet('you')}>Set goals to see how you're going</button>${settings.creatine > 0 && html`<${Creatine} day=${loadDay(today())}/>`}</section>`;
  // Measured against the range that counts, so what's eaten plus "to go" is where the range starts. Being under part way through a day is not a warning.
  const where = (n, have) => { const z = R(n), p = standing(have, z, g[n.k]); return {z, p, tone: p.state === 'in' ? 'good' : p.state === 'over' && n.kind !== 'flex' ? 'warn' : 'grey'}; };
  const c = g.energy_kcal && where(cal, t.energy_kcal);
  // By this time of day. Not once they've said that was everything, and never against a goal that's too low.
  const frac = loadDay(today()).complete || (c && c.z.low) ? 0 : dayFraction(new Date(), settings.start, settings.end), by = n => byNow(n.kind, g[n.k], frac);
  const bar = (n, have, {p}) => html`<${Bar} have=${have} goal=${g[n.k]} p=${{state: p.state === 'in' ? 'hit' : p.state}} at=${by(n)} label=${`Marker for where you'd be by now, ${n.name.toLowerCase()}`}/>`;
  return html`<section class="card today" aria-label="Nutrition today">
    <div class="big"><b>${energy(t.energy_kcal)}</b><span class="grey">${g.energy_kcal ? `of ${energy(g.energy_kcal)} ` : ''}${energyUnit()}</span></div>
    ${c && bar(cal, t.energy_kcal, c)}
    <${DayNotes} t=${t}/>
    <div class="macros">${macros.map(n => { const w = g[n.k] && where(n, t[n.k]); return html`<div><small>${n.name}</small><p><b>${grams(t[n.k])}</b><span class="grey"> ${w ? `of ${grams(g[n.k])} ` : ''}g</span></p>${w && html`${bar(n, t[n.k], w)}<small class=${w.tone}>${standingText(n, w.p)}</small>`}</div>`; })}</div>
    <${DayDone}/><button class="more blue" onClick=${() => openSheet('food')}>All nutrients</button> <button class="more blue" onClick=${() => openSheet('cheat')}>Cheat days</button>${settings.creatine > 0 && html`<${Creatine} day=${loadDay(today())}/>`}</section>`;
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
    : html`<div class="card empty" style="margin-top:12px"><p class="grey">Meals you log show up here, ready to log again.</p><button class="btn main" style="margin-top:16px" onClick=${out}>Log food</button></div>`}<//>`;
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
  const had = plan.eaten.includes(n), k = plan.day > today() ? plan.day : today(), later = k !== today(), t = dayTotals(loadDay(k)), g = dayGoals(k);
  const after = k => {
    const x = NUTRIENTS.find(x => x.k === k);
    if (!g[k] || had) return null;
    const p = standing(t[k] + i[k], goalRange(k, g[k]), g[k]);
    return {name: x.name, tone: p.state === 'in' ? 'good' : p.state === 'over' ? 'warn' : 'grey', text: standingText(x, p)};
  };
  // A whole day of meals isn't something to log as one.
  const wholeDay = i.portions.some(p => /^(breakfast|lunch|dinner|snacks?):/i.test(p));
  const lifts = [after('protein_g'), after('energy_kcal')].filter(Boolean);
  return html`<div class="card item"><strong style="font-size:18px">${i.title}</strong><p style="margin-top:4px">${i.why}</p>
    <div class="stats"><div class="stat"><small>${settings.kj ? 'Energy' : 'Calories'}</small>${energy(i.energy_kcal)}${settings.kj ? ' kJ' : ''}</div>
      ${NUTRIENTS.slice(1, 4).map(x => html`<div class="stat"><small>${x.name}</small>${amount(x, i[x.k])}</div>`)}</div>
    <ul>${i.portions.map(p => html`<li>${p}</li>`)}</ul><p class="grey">${i.how}</p>
    ${i.to_buy.length > 0 && html`<p class="hint warn">Not seen in your photos: ${i.to_buy.join(', ')}</p>`}
    ${lifts.length > 0 && html`<div class="after"><small class="grey">${later ? `With this on ${dayName(k)}` : 'After eating this'}</small>${lifts.map(l => html`<p><span>${l.name}</span><span class=${l.tone}>${l.text}</span></p>`)}</div>`}
    ${wholeDay ? html`<p class="hint">A plan for the whole day. Log each meal as you eat it.</p>` : html`<button class="btn" style="background:var(--raise);margin-top:14px" disabled=${had} onClick=${() => eatIdea(n)}>${had ? 'Logged' : later ? "I'm eating this today" : 'I ate this'}</button>${!had && html`<p class="hint">Opens the camera so you can add photos or say what you changed.</p>`}`}</div>`;
}
function Plan() {
  const r = plan.result, busy = plan.status === 'working';
  return html`<${Sheet} title="What to eat">
    ${plan.photos.length > 0 && html`<div class="photos small">${plan.photos.map((p, i) => html`<div key=${p}><img src=${`thumb/${p}`} alt=${`Photo ${i + 1}`}/></div>`)}</div>`}
    ${plan.note && html`<p class="note">${plan.note}</p>`}
    <${Seg} name="Which day is it for" items=${[...new Set([today(), shift(today(), 1), ...(plan.day > today() ? [plan.day] : [])])].map(k => [k, k === today() ? 'Today' : k === shift(today(), 1) ? 'Tomorrow' : dayName(k)])} on=${plan.day > today() ? plan.day : today()} pick=${day => savePlan({...plan, day})}/>
    ${busy ? html`<div class="card empty" style="margin-top:14px"><span class="spin" style="display:block;margin:0 auto 12px"/><p class="grey" role="status">Matching ${plan.photos.length ? 'what you have' : 'some ideas'} to ${plan.day > today() ? `your goals for ${dayName(plan.day).replace(/^Tomorrow$/, 'tomorrow')}` : 'where you should be by now'}</p></div>`
      : plan.status === 'failed' ? html`<p class="fail">${plan.error}</p><button class="btn main" style="margin-top:14px" onClick=${() => runPlan()}>Try again</button>`
      : html`<p class="lead" style="margin-bottom:6px">${r.summary}</p><p class="grey" style="margin-bottom:14px">${plan.day > today() ? `Compared with your goals for ${dayName(plan.day)}.` : 'Pick one. They are sized for right now, not the whole day.'}</p>${r.problem && html`<p class="hint warn">${r.problem}</p>`}
        ${r.ideas.map((i, n) => html`<${Idea} key=${n} i=${i} n=${n}/>`)}
        ${r.foods_seen.length > 0 && html`<h2>Spotted in your photos</h2><p class="grey">${r.foods_seen.join(', ')}</p>`}
        <p class="hint">Written by AI, so it can be wrong. Numbers are estimates. ${avoidText() ? `Avoiding: ${avoidText()}. It's a preference, not an allergy check, so always read the packet.` : "Add foods you don't eat in Settings."}</p>
        <button class="btn" style="margin-top:14px" onClick=${() => Native.ask()}>Ask again with new photos</button>`}<//>`;
}

/* ---------- one meal: the whole story ---------- */
const SOURCE = {label: 'Read from the label', web: 'Found on the web', estimate: 'Estimated', usda: 'USDA food data', manual: 'Entered by you'};
const hostOf = u => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch (e) { return u; } };
/** Where a food's numbers came from, in full. */
function Origin({m, i}) {
  const n = i.label_photo ? shots(m).indexOf(i.label_photo) + 1 : 0;
  return html`<div class="origin"><b class=${i.confidence === 'low' ? 'warn' : ''}>${i.edited ? 'Changed by you' : SOURCE[i.source] || 'Estimated'}${!i.edited && i.confidence === 'low' ? ', worth checking' : ''}</b>
    ${i.source_detail && html`<p>${i.edited ? `Originally: ${i.source_detail}` : i.source_detail}</p>`}
    ${n > 0 && Native.hasPhoto(i.label_photo) && html`<button class="shot" onClick=${() => openSheet('photo', {p: i.label_photo})}><img src=${`thumb/${i.label_photo}`} alt=""/><span>See the label photo</span></button>`}
    ${i.link && html`<a href=${i.link.url} target="_blank" rel="noopener noreferrer">${i.link.title === i.link.url ? hostOf(i.link.url) : i.link.title}<small>${hostOf(i.link.url)}</small></a>`}</div>`;
}
/** A change to the foods in an entry, with the line that says what was eaten kept in step. */
const editItems = (k, id, fn) => editMeal(k, id, x => { fn(x.items); x.description = entryWords(x.items); });
/** How much of one food, in its own units, with less and more. set(quantity) saves it. */
function Amount({i, set}) {
  const a = amountOf(i), [odd, setOdd] = useState(null), grams = !!basisWeight(i), shown = String(a.v); // {error} or {ask, use}
  const save = v => { setOdd(null); set(grams ? v / a.per : Math.round(v / a.per * 1000) / 1000); };
  return html`<div class="step"><button aria-label="Less" onClick=${() => save(Math.max(0, +(a.v - a.step).toFixed(2)))}>−</button><input key=${shown} inputmode="decimal" aria-label=${grams ? 'Amount eaten' : 'How many'} defaultValue=${shown} onChange=${e => { const r = readAmount(grams ? 'grams' : 'servings', e.target.value); if (r.error) { setOdd({error: r.error}); e.target.value = shown; } else if (r.ask) setOdd({ask: r.ask, use: r.value}); else save(r.value); }}/>
      <button aria-label="More" onClick=${() => save(+(a.v + a.step).toFixed(2))}>+</button><span>${a.unit}</span></div>
    ${odd && (odd.error ? html`<p class="fail" role="alert">${odd.error}</p>` : html`<p class="hint warn" role="alert">${odd.ask} <button class="blue inline" onClick=${() => save(odd.use)}>Yes, use it</button></p>`)}`;
}
function Item({m, k, i, idx}) {
  const [open, setOpen] = useState(false), wrong = faults(i), t = totals([i]), [odd, setOdd] = useState(null); // {error}
  const fix = (n, v) => {
    const checked = v.trim() && readAmount(n.k === 'energy_kcal' ? 'kcal' : 'macro', n.k === 'energy_kcal' && settings.kj ? String(typedNumber(v) / 4.184) : n.k === 'sodium_mg' ? String(typedNumber(v) / 1000) : v);
    if (checked && checked.error) { setOdd({error: checked.error}); return redraw(); }
    setOdd(null);
    let x = v.trim() ? typedNumber(v) : null;
    if (x !== null && n.k === 'energy_kcal' && settings.kj) x /= 4.184;
    if (x === null && NUTRIENTS.indexOf(n) < 4) return redraw();
    editMeal(k, m.id, d => { d.items[idx].per_basis[n.k] = x; d.items[idx].edited = true; });
  };
  return html`<div class="card item"><header><div><strong>${i.name}</strong><p>${amount(NUTRIENTS[0], t.energy_kcal)}, ${grams(t.protein_g)} g protein</p></div>
      ${m.items.length > 1 && html`<button class="round" style="background:none;margin:-10px -10px 0 0" aria-label=${`Remove ${i.name}`} onClick=${() => editItems(k, m.id, items => { items.splice(idx, 1); })}><${Icon} n="close" s=${20}/></button>`}</header>
    ${odd && html`<p class="fail" role="alert">${odd.error}</p>`}
    <${Amount} i=${i} set=${q => editItems(k, m.id, items => { items[idx].quantity = q; })}/>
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
  if (!m.items || (!m.model && !m.again && m.items.every(i => i.source === 'usda' || i.source === 'manual'))) return null; // nothing was read: each food says where it's from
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
  // What was said stays in its place, unseen, while it's worked out again, so nothing below moves under a finger.
  const said = useRef(''); if (m && (m.error || m.status !== 'working')) said.current = m.error || '';
  if (!m) return html`<${Sheet} title="Meal"><p class="grey">This entry was deleted.</p><//>`;
  const busy = m.status === 'working', up = stronger(m, m.photos.length > 0), ps = shots(m), cover = ps[0], t = m.items ? totals(m.items) : null, shows = m.story ? m.story.photos_show : [];
  const again = pick => { editMeal(k, m.id, x => { x.note = note.trim(); }); work(k, m.id, pick); };
  // Reading it again needs a service, and something to read.
  const reread = aiReady() && (m.photos.length > 0 || !!m.note || !!m.model);
  const pick = () => openSheet('find', {k, id, photos: []});
  return html`<${Sheet} title=${title(m)} right=${busy && html`<span class="spin"/>`}>
    ${ps.length > 0 && html`<div class="photos">${ps.map((p, i) => { const show = shows[m.photos.indexOf(p)]; return html`<figure key=${p}><img src=${`photo/${p}`} alt=${show || `Photo ${i + 1}`} onClick=${() => openSheet('photo', {p})}/>${show && html`<figcaption>${show}</figcaption>`}${ps.length > 1 && (p === cover ? html`<span class="pick">Meal photo</span>`
      : html`<button class="pick" onClick=${() => editMeal(k, m.id, x => { x.cover = p; x.coverPicked = true; })}>Use as meal photo</button>`)}</figure>`; })}</div>`}
    <p class="grey" style="margin-top:12px">${dayName(k)}, ${clock(m.time)}${m.description ? `. ${m.description}` : ''}</p>
    ${m.wait && !aiReady() && html`<div class="card" style="margin-top:12px"><b>Saved, not read yet</b><p class="grey" style="margin-top:4px">Add an AI service and Lungebox reads this entry straight away. Or pick the foods yourself.</p><button class="btn main" style="margin-top:12px" onClick=${() => openSheet('ai')}>Add an AI service</button></div>
      <textarea class="text" style="margin-top:12px" aria-label="Note" placeholder="Brands, how much, how it was cooked" value=${note} onInput=${e => setNote(e.target.value)} onChange=${e => editMeal(k, m.id, x => { x.note = e.target.value.trim(); })}/>`}
    ${said.current && !m.wait && html`<p class="fail" style=${busy ? 'visibility:hidden' : ''}>${said.current}</p>`}${m.problem && html`<p class="hint warn">${m.problem}</p>`}
    ${m.idea && !m.items && !busy && html`<button class="btn" style="margin-top:12px" onClick=${() => editMeal(k, m.id, x => Object.assign(x, asSuggested(x.idea)))}>Log it as suggested</button>`}
    ${asksFat(m) && html`<${FatAsk} k=${k} m=${m}/>`}
    ${t && html`<div class="card total">${NUTRIENTS.map(n => { const part = m.items.some(i => i.per_basis[n.k] === null || i.per_basis[n.k] === undefined); return html`<div class="stat"><small>${n.name}</small>${amount(n, t[n.k])}${part ? '+' : ''}</div>`; })}</div>${m.items.some(i => NUTRIENTS.some(n => i.per_basis[n.k] === null || i.per_basis[n.k] === undefined)) && html`<p class="hint">+ means a food's number is unknown, so the real total is higher.</p>`}`}
    ${m.items && m.items.length > 0 && html`<h2>${plural(m.items.length, 'food')}</h2>${m.items.map((i, idx) => html`<${Item} key=${i.name + idx} m=${m} k=${k} i=${i} idx=${idx}/>`)}`}
    <button class="btn" style="margin-top:12px" disabled=${busy} onClick=${pick}>${m.items ? 'Add a food from the list' : 'Pick from the food list'}</button>
    <${Story} m=${m}/>
    <h2>Details</h2><div class="card tight"><div class="f"><label for="nm">Title</label><input id="nm" class="wide" value=${m.name || ''} placeholder="Named for you" onChange=${e => { const v = e.target.value.trim(); if (v) editMeal(k, m.id, x => { x.name = v; x.named = true; }); }}/></div><div class="f"><label for="tm">Eaten at</label><input id="tm" type="time" value=${m.time} onChange=${e => e.target.value && editMeal(k, m.id, x => { x.time = e.target.value; })}/></div><div class="f"><label for="md">Day</label><input id="md" class="when" type="date" max=${today()} disabled=${busy} value=${k} onChange=${e => { const to = e.target.value; if (!to || to > today() || to === k) return; moveMeal(k, m.id, to); swapSheet('meal', {k: to, id: m.id}); notice(`Moved to ${dayWord(to)}`); }}/></div></div>
    ${reread && html`<h2>${m.items ? 'Not right?' : 'Try again'}</h2>
    <div class="dictate"><textarea class="text" aria-label="Note" placeholder="Tell it what to fix, e.g. it was 3 servings" value=${note} onInput=${e => setNote(e.target.value)}/><button class="round" aria-label="Dictate a note" onClick=${() => Native.dictate()}><${Icon} n="mic"/></button></div>`}
    <div style="margin-top:10px">${reread && html`<button class="btn main" disabled=${busy} onClick=${() => again()}>${busy ? 'Working it out' : 'Work it out again'}</button>`}
      ${reread && up && html`<button class="btn" disabled=${busy} onClick=${() => again(up)}>Try with ${pickName(up)} instead</button>`}
      ${m.items && m.items.length > 0 && html`<button class="btn" onClick=${() => { const n = logAgain(m); Native.go('me'); go({sheets: [], undo: {id: n, name: m.name}}); }}>Log it again now</button>`}
      <${Sure} text="Delete entry" act=${() => { removeMeal(k, m.id); closeSheet(); }}/></div><//>`;
}
const Photo = ({s: {p, drop}}) => html`<div class="sheet full"><button class="round" aria-label="Back" onClick=${() => closeSheet()}><${Icon} n="back"/></button>${drop && html`<div class="dropit"><${Sure} text="Remove photo" act=${() => { drop(); closeSheet(); }}/></div>`}<div><img src=${`photo/${p}`} alt="Full photo"/></div></div>`;
