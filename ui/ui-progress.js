'use strict';
/* The detail behind each tile on Me (food, training, body), and questions about your data. */
const RANGES = [['today', 'Today', 1], ['7', '7 days', 7], ['30', '30 days', 30]];
const RINGS = [0.1, 0.25, 0.5, 1, 2, 4, 8];
/** Percent of each goal on a log scale, so one big number doesn't flatten the rest. The whole picture is squeezed towards the middle by the
 *  same rule, so a line that would be straight on an even scale bends here, and its curve shows how strong the squeeze is. */
function Radar({rows, prev, names, frac}) {
  const N = rows.length, W = 340, H = 316, cx = W / 2, cy = H / 2, R = 106, KNEE = 0.1, live = frac !== null, was = prev.length === N, cap = 10, keep = v => Math.max(0, Math.min(cap, v));
  const max = Math.max(1.5, ...rows.map(r => keep(r.pct)), ...(was ? prev.map(r => keep(r.pct)) : [])), len = v => Math.log1p(v / KNEE) / Math.log1p(max / KNEE) * R;
  const dir = i => { const a = -Math.PI / 2 + i * 2 * Math.PI / N; return [Math.cos(a), Math.sin(a)]; }, at = (i, d) => dir(i).map((c, k) => (k ? cy : cx) + c * d);
  const bent = f => { const pts = []; for (let i = 0; i < N; i++) { const [a, b] = [i, (i + 1) % N].map(q => dir(q).map(c => c * keep(f(q)))); for (let t = 0; t < 24; t++) { const x = a[0] + (b[0] - a[0]) * t / 24, y = a[1] + (b[1] - a[1]) * t / 24, d = Math.hypot(x, y), k = d ? len(d) / d : 0; pts.push(`${(cx + x * k).toFixed(1)},${(cy + y * k).toFixed(1)}`); } } return pts.join(' '); };
  const over = r => r.pct > 1.05 && r.n.kind !== 'reach', pc = v => `${Math.round(v * 100)}%`, rings = RINGS.filter(v => v !== 1 && v < max * 0.93), mid = Math.PI / N, tag = v => { const d = len(v * Math.cos(mid)), a = -Math.PI / 2 + mid; return [cx + Math.cos(a) * d, cy + Math.sin(a) * d]; };
  return html`<svg class="plot" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Percent of each goal. ${rows.map(r => `${r.n.name} ${pc(r.pct)}`).join(', ')}`}>
      ${[...rings, max].map(v => html`<polygon points=${bent(() => v)} style="stroke:#3a3a3c;stroke-width:1"/>`)}
      ${rows.map((r, i) => { const [x, y] = at(i, R); return html`<line x1=${cx} y1=${cy} x2=${x} y2=${y} style="stroke:#3a3a3c;stroke-width:1"/>`; })}
      ${was && html`<polygon points=${bent(i => prev[i].pct)} style="stroke:#98989f;stroke-width:1.5"/>`}
      <polygon points=${bent(i => rows[i].pct)} style="fill:#0a8cff;fill-opacity:.22;stroke:#0a8cff;stroke-width:2"/>
      <polygon points=${bent(() => 1)} style="stroke:#fff;stroke-width:2"/>
      ${[...rings, 1].map(v => { const [x, y] = tag(v); return html`<text class=${`rg ${v === 1 ? 'one' : ''}`} x=${x} y=${y + 3.2} text-anchor="middle">${v * 100}</text>`; })}
      ${rows.map((r, i) => { const [x, y] = at(i, len(keep(r.pct))); return html`<circle cx=${x} cy=${y} r="4.5" style=${`fill:${over(r) ? '#ff9f0a' : '#0a8cff'};stroke:#1c1c1e;stroke-width:2`}/>`; })}
      ${rows.map((r, i) => { const [x, y] = at(i, R * 1.13), c = (x - cx) / R, anchor = c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle', dy = y < cy - 60 ? -10 : y > cy + 60 ? 8 : 0;
        return html`<text x=${x} y=${y + dy} text-anchor=${anchor}>${SHORT[r.n.k] || r.n.name}<tspan x=${x} dy="16" class=${over(r) ? 'o' : 'v'}>${pc(r.pct)}</tspan></text>`; })}
    </svg><div class="legend"><span><i style="background:#0a8cff"/>${names[0]}</span><span><i style="background:#fff"/>${live ? '100% for the day' : '100% of goal'}</span>
      ${was && html`<span><i style="background:#98989f"/>${names[1]}</span>`}</div>`;
}
function Trend({keys, n, goal}) {
  const data = keys.map(k => { const d = loadDay(k); return {k, on: isLogged(d), v: dayTotals(d)[n.k], goal: goal ? (k === today() ? dayGoals(k) : shownGoals(k))[n.k] || 0 : 0}; });
  const full = data.filter(d => d.k !== today() && fullDay(loadDay(d.k), goalsOn(d.k).energy_kcal)), avg = full.length ? full.reduce((s, d) => s + d.v, 0) / full.length : null;
  // Each day is drawn against the goal it was shown, not today's.
  const max = Math.max(...data.map(d => d.goal * 1.15), ...data.map(d => d.v), 1), over = full.length ? full : data.filter(d => d.goal), mean = goal ? over.reduce((s, d) => s + (d.goal || goalsOn(d.k)[n.k] || 0), 0) / (over.length || 1) || goal : 0, sel = data.find(d => d.k === ui.pick);
  const label = d => `${dayName(d.k)}${d.k === today() ? ' so far' : ''}`;
  return html`<p class="read">${sel ? html`<b>${sel.on ? amount(n, sel.v) : 'Not logged'}</b> <span class="grey">${label(sel)}</span>` : avg === null ? html`<span class="grey">No full days logged yet</span>` : html`<b>${amount(n, avg)}</b> <span class="grey">average over ${plural(full.length, 'full day')}</span>`}</p>
    <div class="trend" style=${`gap:${keys.length > 7 ? 2 : 8}px`}>
      ${data.map(d => html`<button key=${d.k} aria-label=${`${label(d)}, ${d.on ? amount(n, d.v) : 'not logged'}`} aria-pressed=${d.k === ui.pick} onClick=${() => go({pick: ui.pick === d.k ? null : d.k})}>
        <i class=${(d.k === ui.pick ? 'pickd ' : '') + (d.on ? d.k === today() ? 'part' : '' : 'none')} style=${`height:${d.on ? Math.max(1.5, d.v / max * 100) : 1.5}%`}/>${d.goal > 0 && html`<b style=${`bottom:${d.goal / max * 100}%`}/>`}</button>`)}</div>
    <div class="xs">${keys.length > 7 ? html`<span>${dayName(keys[0])}</span><span>${dayName(keys[keys.length - 1])}</span>` : keys.map(k => html`<span>${keyDate(k).toLocaleDateString(undefined, {weekday: 'short'})}</span>`)}</div>
    ${goal > 0 && html`<p class="hint">Dashed line: ${n.kind === 'limit' ? 'the limit' : 'your goal'} on each day, ${amount(n, mean)} on average. Tap a bar for that day.</p>`}`;
}

/** Against one day's goal, or over several days the average of theirs, where a steady shortfall isn't hidden. */
const rangeFrom = (k, goal, live) => (live ? goalRange(k, goal) : averageRange(goalRange(k, goal), goal, settings.aim));
/** The page in one sentence: calories and protein, against what counts as on target. */
function foodSentence(rows, live, days) {
  const at = k => { const r = rows.find(r => r.n.k === k); return r && {n: r.n, have: r.avg, p: standing(r.avg, rangeFrom(k, r.goal, live), r.goal)}; }, cal = at('energy_kcal'), pro = at('protein_g');
  // kcal and kJ already say energy, so only the other goals are named after the amount.
  const gap = (x, what, of = what === 'energy' ? '' : ` of ${what}`) => (x.p.state === 'low' ? `the ${what} goal is very low` : x.p.state === 'in' ? `${what} on target` : `${amount(x.n, x.p.by)}${of} ${x.p.state === 'over' ? 'over' : live ? 'to go' : 'under'}`);
  const parts = [cal && gap(cal, 'energy'), pro && gap(pro, 'protein')].filter(Boolean);
  if (!parts.length) return '';
  return live ? `So far today: ${parts.join(' and ')}.` : `${days > 1 ? `On average over ${plural(days, 'full day')}` : 'On the 1 full day logged'}: ${parts.join(' and ')}.`;
}
/** Simple bars first. One list of goals doubles as the picker for the detail under it, so each number shows once. */
function FoodPart() {
  const [id, , len] = RANGES.find(r => r[0] === ui.range), now = new Date(), T = today(), y = shift(T, -1), live = id === 'today', get = ks => ks.map(loadDay).filter(d => fullDay(d, goalsOn(d.date).energy_kcal));
  const days = live ? [loadDay(T)] : get(span(y, len)), before = live ? [] : get(span(shift(y, -len), len)), prev = live ? [] : track(before, {...settings, goals: meanGoals(before.map(d => d.date))}), frac = live ? dayFraction(now, settings.start, settings.end) : null, goals = live ? dayGoals(T) : meanGoals(days.map(d => d.date));
  const takes = allDays().some(k => creatineOf(loadDay(k)) > 0);
  const rows = track(days, {...settings, goals, creatine: takes ? settings.creatine : 0}, frac).map(r => (r.once ? r : {...r, hits: days.filter(d => { const g = (live ? goals : shownGoals(d.date))[r.n.k]; return g && standing(dayTotals(d)[r.n.k], goalRange(r.n.k, g)).state === 'in'; }).length})), has = days.some(isLogged), n = NUTRIENTS.find(x => x.k === ui.metric), top = sources(days, n.k);
  const out = findings(days, rows, amount, k => [0, 6].includes(keyDate(k).getDay()), r => amount(r.n, r.goal));
  const ks = span(T, live ? 7 : len), took = ks.map(k => creatineOf(loadDay(k)) > 0), run = streak(T, k => shift(k, -1), k => creatineOf(loadDay(k)) > 0), t = live ? dayTotals(days[0]) : null;
  const value = x => { const r = rows.find(r => r.n.k === x.k), v = r ? r.avg : live ? t[x.k] : days.reduce((s, d) => s + dayTotals(d)[x.k], 0) / (days.length || 1); return {r, v}; };
  const line = foodSentence(rows, live, days.length);
  const row = x => { const {r, v} = value(x), on = x.k === n.k, z = r && rangeFrom(x.k, r.goal, live), p = z && standing(v, z, r.goal), tone = p && (p.state === 'in' ? 'good' : p.state === 'over' && x.kind !== 'flex' ? 'warn' : 'grey'), said = p && (p.state === 'togo' && !live ? `${amount(x, p.by)} under` : standingText(x, p));
    return html`<button class=${'f lk ' + (on ? 'on' : '')} aria-pressed=${on} key=${x.k} onClick=${() => go({metric: x.k, pick: null})}><span class="l">${x.name}<small>${z ? ofText(x, v, r.goal) : amount(x, v)}</small>${z && html`<${Bar} have=${v} goal=${r.goal} p=${{state: p.state === 'in' ? 'hit' : p.state}}/>`}</span>${p && html`<span style="text-align:right" class=${tone}>${said}${!live && r.days >= 3 && r.hits > 0 && html`<small>on target ${r.hits} of ${r.days}</small>`}</span>`}</button>`; };
  return html`<${Pills} style="margin:0 0 16px" items=${RANGES} on=${id} pick=${range => go({range, pick: null})}/>
    ${!live && html`<p class="grey" style="margin-bottom:14px">${days.length} of the last ${len} days logged in full. The rest are left out, and so is today. ${FULL_DAY}</p>`}
    ${!live && !has ? html`<div class="card empty"><p class="grey">No full days in the last ${len}. Check back after your first one.</p></div>` : html`
    ${line && html`<p class="lead" style="margin-bottom:14px">${line}</p>`}
    ${!rows.some(r => !r.once) && html`<div class="card" style="margin-bottom:14px"><p class="grey">Set goals to see bars against them.</p><button class="btn" style="background:var(--raise);margin-top:12px" onClick=${() => openSheet('you')}>Set my goals</button></div>`}
    <h2>${live ? 'Today so far' : 'Daily average'}</h2><div class="card tight bars">${NUTRIENTS.map(row)}</div>
    ${rows.some(r => !r.once) && html`<p class="hint">Close to a goal counts as on target. <button class="blue inline" onClick=${() => openSheet('week')}>See the ranges</button></p>`}
    ${out.length > 0 && html`<h2>What stands out</h2><div class="card">${out.map((x, i) => html`<p style=${i ? 'margin-top:10px' : ''}>${x}</p>`)}</div>`}
    <h2>${n.name}${live ? ' this week' : ''}</h2><div class="card"><${Trend} keys=${ks} n=${n} goal=${settings.goals[n.k] || 0}/>
      ${top.length > 0 && html`<h3 style="margin:18px 0 12px">${live ? "Today's biggest sources" : 'Biggest sources'}</h3><${HBars} rows=${top.map(x => ({name: x.name, v: x.v, text: `${Math.round(x.share * 100)}%`}))}/>`}</div>
    ${rows.length >= 3 && html`<h2>All goals at once</h2><section class="card"><p class="hint" style="margin-top:0">Each spoke is one goal, and outside the solid ring is over it. The rings aren't evenly spaced, so one big number doesn't squash the rest. Orange marks where that matters.</p><${Radar} rows=${rows} prev=${prev} frac=${frac} names=${[live ? 'Eaten so far' : `Last ${len} days`, `The ${len} days before`]}/></section>`}
    ${settings.creatine > 0 && html`<h2>Creatine</h2><div class="card"><p class="read"><b>${took.filter(Boolean).length} of ${ks.length} days</b> <span class="grey">${run > 1 ? `${run} in a row` : ''}</span></p>
      <div class="cal">${ks.map((k, i) => html`<span class=${took[i] ? 'on' : ''} role="img" aria-label=${`${dayName(k)}, ${took[i] ? 'taken' : 'not taken'}`}>${keyDate(k).getDate()}</span>`)}</div></div>`}`}`;
}

/* ---------- training ---------- */
const HEVY = 'In Hevy: Profile, Settings, Export & Import Data, Export Data, Export Workouts. Then pick that file here.';
function TrainPart() {
  const list = training.list, st = EXTRA.health ? EXTRA.health.status() : 'none', log = trainingLog(), pairs = log.filter(x => x.perf !== null && x.fuel), links = foodLinks(pairs), lifts = list.some(hasSets);
  const value = (f, v) => (f.k === 'carbs4' ? `${grams(v)} g` : f.k === 'kcal24' ? `${energy(v)} ${energyUnit()}` : mins(v)), foundLinks = links.filter(f => f.level === 'clear' || f.level === 'hint').sort((a, b) => a.chance - b.chance);
  const DAY7 = 7 * 86400000, now = Date.now(), weeks = [...Array(8)].map((_, i) => list.filter(w => w.start > now - (8 - i) * DAY7 && w.start <= now - (7 - i) * DAY7).length), most = Math.max(...weeks, 1);
  const top = allExercises().filter(e => e.used && e.used.n > 1 && e.kind === 'w').sort((a, b) => b.used.n - a.used.n).slice(0, 8).map(e => { const all = exerciseHistory(tracked(), e.name), hand = eachHand(e.name) ? ' each hand' : '', reps = highReps(all) ? repsAtWeight(all, now - 30 * 86400000) : null;
    // Lifts done for more than 15 reps compare reps at a weight.
    if (reps) return {e, text: `${reps.now} reps at ${kgText(reps.kg)}${hand}, best ${reps.best}`, up: reps.was === null ? null : reps.now - reps.was, change: reps.was === null ? '' : `${reps.now >= reps.was ? '+' : '−'}${plural(Math.abs(reps.now - reps.was), 'rep')}`};
    const h = all.filter(x => x.e1rm > 0), old = h.filter(x => x.t < now - 30 * 86400000).pop() || h[0], last = h[h.length - 1], m = last && maxes(h), up = h.length > 1 && old !== last ? last.e1rm / old.e1rm - 1 : null;
    return last && {e, up, text: `Max for 1 rep${hand}. Latest ${kgText(Math.round(m.latest * 10) / 10)}, best ${kgText(Math.round(m.best * 10) / 10)}`, change: up === null ? '' : `${up >= 0 ? '+' : '−'}${Math.abs(up * 100).toFixed(1)}%`}; }).filter(Boolean);
  return html`${!list.length ? html`<div class="card empty"><p class="grey">Log a workout, or bring in your history, and your progress shows here.</p><button class="btn main" style="margin-top:16px" onClick=${() => Native.go('train')}>Go to Train</button></div>` : html`
    <section class="card"><p class="read"><b>${weeks[7]}</b> <span class="grey">${weeks[7] === 1 ? 'workout' : 'workouts'} in the last 7 days</span></p><div class="weeks" role="img" aria-label=${`Workouts a week for 8 weeks: ${weeks.join(', ')}`}>${weeks.map((w, i) => html`<div><b>${w || ''}</b><i class=${i === 7 ? 'now' : ''} style=${`height:${Math.max(3, w / most * 72)}px`}/></div>`)}</div><div class="xs"><span>8 weeks ago</span><span>Now</span></div></section>
    ${top.length > 0 && html`<h2>Strength by exercise</h2><div class="card tight">${top.map(({e, text, up, change}) => html`<button class="f lk" key=${e.name} onClick=${() => openSheet('exercise', {name: e.name})}><span class="l">${e.name}<small>${text}</small></span>${up !== null && html`<span class=${up > 0.005 ? 'good' : 'grey'}>${change}</span>`}<${Icon} n="next" s=${18}/></button>`)}</div><p class="hint">Change over about the last month.</p>`}`}
    <h2>Food and training</h2><section class="card">
    ${!lifts ? html`<p>${list.length ? 'Your phone only shares when you trained, not the weights. Log here or import from Hevy to see how each session went.' : 'See how what you eat lines up with how you train.'}</p>`
      : pairs.length < NEED ? html`<p>${pairs.length} of ${NEED} workouts needed to compare. Each one needs food logged in the day before it, and exercises you've done before.</p>`
      : foundLinks.length ? foundLinks.map(f => html`<p style="margin-bottom:12px"><b class="sb">${f.name}</b><br/>${f.level === 'clear' ? 'Clear pattern' : 'Possible pattern'}: around ${value(f, f.high.at)} you were ${perfText(f.high.perf)}, around ${value(f, f.low.at)} you were ${perfText(f.low.perf)}.</p>`)
      : html`<p>No pattern yet across ${pairs.length} workouts. Your food before training doesn't seem to change how it goes.</p>`}
    ${pairs.length >= NEED && html`<p class="hint">Each session is compared with your last three goes at the same exercises. A pattern isn't proof: sleep, stress and getting stronger all play a part.</p>`}</section>
    <h2>Bring in workouts</h2>${healthNote && html`<p class="hint warn">${healthNote}</p>`}${st === 'ask' && html`<button class="btn" onClick=${() => EXTRA.health.ask()}>Connect ${EXTRA.health.name()}</button>`}<button class="btn" onClick=${() => openSheet('import')}>Import from Hevy or another app</button>`;
}
/** Each opens from its tile on Me. */
const Food = () => html`<${Sheet} title="Food"><div style="height:8px"/><${FoodPart}/><//>`;
const Training = () => html`<${Sheet} title="Training"><div style="height:8px"/><${TrainPart}/><//>`;
const Body = () => html`<${Sheet} title="Body"><div style="height:8px"/><${BodyPart}/><//>`;

/* ---------- questions ---------- */
const STARTERS = () => [{gain: 'Am I eating enough to gain muscle?', lose: 'Am I getting enough protein while I lose weight?', recomp: 'Am I eating enough protein to build muscle?'}[settings.aim] || 'Am I eating enough protein?', 'Which lifts have stalled?', 'Do I train better after more carbs?', 'What should I change this week?'];
function Ask() {
  const [q, setQ] = useState(''), busy = asks.list.some(a => a.status === 'working'), send1 = x => { setQ(''); askData(x); };
  useEffect(() => { window.onDictate = t => setQ(n => (n.trim() ? `${n.trim()} ${t}` : t)); return () => { window.onDictate = null; }; }, []);
  return html`<${Sheet} title="Ask about your data"><${NeedsAi}/><p class="grey" style="margin:4px 0 14px">Uses your food, workouts and check-ins from the last 6 weeks, and monthly bests for each exercise. Say further back, such as since July, to look longer.</p>
    <div class="dictate"><textarea class="text" aria-label="Question" placeholder="What do you want to know?" value=${q} onInput=${e => setQ(e.target.value)}/><button class="round" aria-label="Dictate a question" onClick=${() => Native.dictate()}><${Icon} n="mic"/></button></div>
    <button class="btn main" style="margin-top:10px" disabled=${!q.trim() || busy || !aiReady()} onClick=${() => send1(q.trim())}>${busy ? 'Working on it' : 'Ask'}</button>
    ${!asks.list.length && html`<h2>Try</h2>${STARTERS().map(x => html`<button class="btn lft" disabled=${busy || !aiReady()} onClick=${() => send1(x)}>${x}</button>`)}`}
    ${[...asks.list].reverse().map(a => html`<div class="card item qa" key=${a.id}><b class="sb">${a.q}</b>${a.status === 'working' ? html`<p class="grey" role="status" style="margin-top:8px">Going through your data</p>` : a.status === 'failed' ? html`<p class="fail">${a.error}</p>` : html`<p style="margin-top:8px">${a.answer}</p>${a.points.length > 0 && html`<ul>${a.points.map(p => html`<li>${p}</li>`)}</ul>`}${a.caution && html`<p class="hint">${a.caution}</p>`}<${ByAi} more="Not medical advice."/>`}
      ${a.status !== 'working' && html`<button class="more grey" onClick=${() => saveAsks(asks.list.filter(x => x.id !== a.id))}>Remove</button>`}</div>`)}<//>`;
}
