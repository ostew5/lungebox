'use strict';
/* Laptop layouts. The same parts as on a phone, laid out in columns, with sheets opening as a panel on the right. Export also opens as a sheet on a phone. */
function WideMe() {
  const now = new Date(), T = today(), day = loadDay(T), {by} = muscleFacts(Date.now()), hit = GROUPS.filter(m => by[m].sets > 0).length, did = (body.days[T] || {}).at, energyN = NUTRIENTS[0];
  const list = weighIns(weights()), w = list.filter(x => x.d > dayNo(T) - 56), avg = weekAverage(list, dayNo(T)), trend = list.length ? weightStatus().trend : {};
  const best = allExercises().filter(e => e.used && e.kind === 'w').sort((a, b) => b.used.n - a.used.n).map(e => ({e, h: exerciseHistory(tracked(), e.name).filter(x => x.e1rm > 0)})).find(x => x.h.length > 1);
  return html`<main class="wide"><div class="top"><h1>${now.toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long'})}</h1>
      <button class="pill" onClick=${() => openSheet('ask')}>Ask about your data</button><button class="pill on" onClick=${logFood}>Log food</button><button class="round" aria-label="Settings" onClick=${() => openSheet('settings')}><${Icon} n="gear"/></button></div>
    <${NeedsAi}/><${Undo}/>
    <${Pending}/><div class="dash"><div class="cols">
      <div class="a"><${Summary} t=${dayTotals(day)}/>${settings.weight && !did && html`<${Morning}/>`}${WEB && html`<button class="drop" onClick=${() => Native.go('camera')}>Drop a food photo anywhere, or paste one</button>`}</div>
      <section class="card mus"><${Guy} bg=${CARD} lively levels=${Object.fromEntries(GROUPS.map(m => [m, setLevel(by[m]) || 0]))} label="Muscles trained this week" tap=${m => openSheet('muscles', {on: m})} fallback=${html`<${BodyMap} small level=${m => setLevel(by[m])} label="Muscles trained this week"/>`} foot=${doing => html`<button class="more blue" onClick=${() => openSheet('muscles')}>${doing || `${hit} of ${GROUPS.length} muscles trained this week`}</button>`}/></section>
      <section class="card all"><h3 style="margin-bottom:8px">${settings.kj ? 'Energy' : 'Calories'}, last 14 days</h3><${Trend} keys=${span(T, 14)} n=${energyN} goal=${settings.goals.energy_kcal || 0}/></section>
      <section class="card"><div class="h2row"><h3>${avg ? kilos(avg) : list.length ? kilos(list[list.length - 1].kg) : 'Weight'}</h3><button class="blue" onClick=${() => openSheet('body')}>Body</button></div><p class="grey">${trend.ready ? `${signed(trend.perWeek)} a week` : 'Check in a few mornings a week to see your trend'}</p>
        ${w.length > 1 && html`<${Line} rows=${w.map(x => ({t: x.d, v: weekAverage(list, x.d), label: dayName(x.k)}))} fmt=${kilos} label="Weight, 7-day average"/>`}</section>
      <section class="card"><div class="h2row"><h3>${best ? best.e.name : 'Strength'}</h3><button class="blue" onClick=${() => openSheet('training')}>Training</button></div><p class="grey">${best ? 'Estimated max for 1 rep on your most used lift' : 'Log a lift twice to see it here'}</p>
        ${best && html`<${Line} rows=${best.h.map(x => ({t: x.t, v: settings.lb ? x.e1rm * 2.20462 : x.e1rm, label: dayName(dayKey(new Date(x.t)))}))} fmt=${v => `${Math.round(v * 10) / 10} ${liftUnit()}`} label=${best.e.name}/>`}</section></div>
      <aside class="card feed"><${Timeline}/></aside></div></main>`;
}

const lastSet = e => { const l = e.used && lastTime(tracked(), e.name), s = l && topSet(l.block); return s ? `${dayName(dayKey(new Date(l.w.start)))}, ${setText(s, e.kind, assisted(e.name))}` : e.muscle; };
function WideTrain() {
  const [q, setQ] = useState(''), all = allExercises().sort((a, b) => ((b.used || {}).t || 0) - ((a.used || {}).t || 0)), words = q.toLowerCase().split(/\s+/).filter(Boolean), list = all.filter(e => words.every(w => `${e.name} ${e.muscle} ${e.equip}`.toLowerCase().includes(w)));
  const [name, setName] = useState(''), e = all.find(x => x.name === name) || all[0], start = r => { startWorkout(r); openLive(); };
  return html`<main class="wide"><div class="top"><h1>Train</h1><button class="pill" onClick=${() => openSheet('coach')}>Make me a plan</button><button class="pill" onClick=${() => openSheet('exercises')}>My equipment</button><button class="pill on" onClick=${() => (active ? openLive() : start(null))}>${!active ? 'Start an empty workout' : active.editing ? 'Go back to your edit' : 'Resume workout'}</button></div>
    <${WaitingGear}/><div class="train"><div>
      <section class="card"><div class="h2row"><h3>Routines</h3><button class="blue" onClick=${() => openSheet('routine')}>New</button></div>${routines.list.map(r => html`<div class="rt" key=${r.id}><button class="l" onClick=${() => openSheet('routine', {id: r.id})}>${r.name}</button><button class="blue" aria-label=${`Start ${r.name}`} disabled=${!!active} onClick=${() => start(r)}>Start</button></div>`)}${!routines.list.length && html`<p class="grey">A routine is a workout you repeat.</p>`}</section>
      <section class="card picks">${all.length > 5 && html`<input class="text" type="search" aria-label="Find an exercise" placeholder="Find an exercise" value=${q} onInput=${x => setQ(x.target.value)}/>`}
        ${list.map(x => html`<button key=${x.name} aria-pressed=${x === e} class=${x === e ? 'on' : ''} onClick=${() => setName(x.name)}><b>${x.name}</b><small>${lastSet(x)}</small></button>`)}${!all.length ? html`<p class="grey">Exercises you add show here.</p>` : !list.length && html`<p class="grey">No match.</p>`}</section></div>
      ${e ? html`<${WideExercise} key=${e.name} e=${e}/>` : html`<div class="card empty"><p class="grey">Log a workout, or bring in your history, and your progress shows here.</p><button class="btn main" style="margin-top:16px" onClick=${() => openSheet('import')}>Bring in past workouts</button></div>`}</div></main>`;
}
function WideExercise({e}) {
  const h = exerciseHistory(tracked(), e.name), {spec} = pictureOf(e.name), next = nextTime(e.name), field = assisted(e.name) ? 'reps' : {w: 'e1rm', b: 'reps', t: 'secs', d: 'secs'}[e.kind], unit = v => (field === 'e1rm' ? kgText(Math.round(v * 10) / 10) : field === 'reps' ? plural(Math.round(v), 'rep') : mmss(v)), scale = settings.lb && field === 'e1rm' ? 2.20462 : 1;
  const rows = h.filter(x => x[field] > 0).map(x => ({t: x.t, v: x[field] * scale, label: dayName(dayKey(new Date(x.t)))})), what = {e1rm: 'Max for 1 rep (est.)', reps: 'Most reps', secs: 'Longest'}[field];
  return html`<div class="exd"><section class="card hero"><div><h2>${e.name}</h2><p class="grey">${[e.equip !== 'None' && e.equip, gymName(e.gear.gym)].filter(Boolean).join(' at ')}. ${[e.muscle, ...e.more].join(', ')}</p>
      ${next && html`<small>Next time</small><strong>${e.kind === 'b' ? `${next.reps} reps${next.kg ? ` with ${kgText(next.kg)}` : ''}` : `${kgText(next.kg)} × ${next.reps}`}</strong>`}<button class="more blue" onClick=${() => openSheet('exercise', {name: e.name})}>Muscles, rep range and settings</button></div>
      ${spec && html`<${Figure} spec=${spec} name=${e.name}/>`}</section>
    ${rows.length > 1 && html`<section class="card"><h3>${what}, ${unit(rows[rows.length - 1].v / scale)}</h3><${Line} W=${820} rows=${rows} fmt=${v => unit(v / scale)} label=${e.name}/></section>`}
    <section class="card">${h.length ? html`<table><thead><tr><th>Date</th><th>Sets</th><th>Top set</th>${e.kind === 'w' && html`<th>Total lifted</th>`}<th>${what}</th></tr></thead><tbody>${[...h].reverse().slice(0, 40).map(x => { const s = topSet({ex: e.name, sets: x.sets.map(y => ({...y, type: y.warm ? 'warmup' : 'normal'}))});
      return html`<tr key=${x.w.id}><td><button class="blue" onClick=${() => openSheet('workout', {id: x.w.id})}>${dayName(dayKey(new Date(x.t)))}</button></td><td>${x.sets.filter(y => !y.warm).length}</td><td>${s ? setText(s, e.kind, assisted(e.name)) : ''}</td>${e.kind === 'w' && html`<td>${kgText(Math.round(x.volume))}</td>`}<td>${x[field] ? unit(x[field]) : '–'}</td></tr>`; })}</tbody></table>` : html`<p class="grey">Log this once to start its history.</p>`}</section></div>`;
}

/* ---------- export ---------- */
const EXPORT_PARTS = [['food', 'Food', 'Meals, foods, sources and goals'], ['training', 'Workouts', 'Every set, with weight, reps and effort'], ['body', 'Body', 'Weight, body fat, sleep and energy'], ['strength', 'Strength', 'Each muscle over time']];
const cellText = (c, v) => (v === null || v === undefined || v === '' ? '' : c.t === 'date' ? dayName(v) : c.t === 'datetime' ? new Date(v).toLocaleString(undefined, {day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit'}) : typeof v === 'number' ? v.toLocaleString() : v);
function ExportForm() {
  const [parts, setParts] = useState(EXPORT_PARTS.map(p => p[0])), [from, setFrom] = useState(''), [to, setTo] = useState(''), [type, setType] = useState('xlsx'), [on, setOn] = useState('Days'), wrong = from && to && from > to, backup = type === 'json';
  const all = wrong ? [] : tables(from, to, parts), data = all.filter(s => !['About', 'Columns'].includes(s.name)), show = data.find(s => s.name === on) || data[0];
  const save = () => (backup ? exportAll() : type === 'csv' ? Native.exportFile(`lungebox-${today()}-csv.zip`, 'application/zip', toBase64(csvZip(all))) : Native.exportFile(`lungebox-${today()}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', toBase64(makeXlsx(all))));
  const cols = show ? show.cols.map((c, i) => i).filter(i => !/_id$/.test(show.cols[i].h) && show.rows.some(r => r[i] !== null && r[i] !== undefined && r[i] !== '')).slice(0, 8) : [], rows = show ? show.rows.slice(-30).reverse() : [];
  return html`<div class="exp"><section class="card"><h3>File</h3><${Seg} name="File type" items=${[['xlsx', 'Excel'], ['csv', 'CSV'], ['json', 'Backup']]} on=${type} pick=${setType}/>
      ${backup ? html`<p class="hint">Everything, in a file Lungebox can restore on this or another device. No photos or API keys.</p>` : html`<p class="hint">${type === 'csv' ? 'One CSV for each table, in a zip.' : 'One workbook with a sheet for each table.'} No photos.</p>
      <h3>What to include</h3>${EXPORT_PARTS.map(([id, name, about]) => html`<${Check} key=${id} id=${`x${id}`} name=${name} about=${about} on=${parts.includes(id)} set=${v => setParts(v ? [...parts, id] : parts.filter(x => x !== id))}/>`)}
      <h3>Dates</h3><div class="two"><label>From<input class="text" type="date" value=${from} max=${today()} onChange=${e => setFrom(e.target.value)}/></label><label>To<input class="text" type="date" value=${to} max=${today()} onChange=${e => setTo(e.target.value)}/></label></div><p class=${`hint ${wrong ? 'warn' : ''}`}>${wrong ? 'The first day is after the last one.' : 'Leave empty for everything.'}</p>`}
      <button class="btn main" style="margin-top:16px" disabled=${!backup && (wrong || !parts.length)} onClick=${save}>${{xlsx: 'Export to Excel', csv: 'Export CSV files', json: 'Make a backup'}[type]}</button></section>
    ${!backup && show && html`<section class="card prev"><h3>Preview</h3><div class="scrollx"><${Pills} items=${data.map(s => [s.name, s.name])} on=${show.name} pick=${setOn}/></div>
      ${rows.length ? html`<div class="tw"><table><thead><tr>${cols.map(i => html`<th class=${show.cols[i].t === 'text' ? 'tx' : ''}>${show.cols[i].h.replace(/_/g, ' ')}</th>`)}</tr></thead><tbody>${rows.map(r => html`<tr>${cols.map(i => html`<td class=${show.cols[i].t === 'text' ? 'tx' : ''}>${cellText(show.cols[i], r[i])}</td>`)}</tr>`)}</tbody></table></div><p class="hint">${rows.length < show.rows.length ? `Newest ${rows.length} of ${show.rows.length.toLocaleString()} rows` : plural(rows.length, 'row')}${cols.length < show.cols.length ? `, first ${cols.length} of ${show.cols.length} columns` : ''}.</p>` : html`<p class="grey" style="margin-top:14px">Nothing here for these dates.</p>`}</section>`}</div>`;
}
const ExportPage = () => html`<main class="wide"><div class="top"><h1>Export</h1></div><${ExportForm}/></main>`;
const Export = () => html`<${Sheet} title="Export"><${ExportForm}/><//>`;
