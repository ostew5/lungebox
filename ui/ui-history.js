'use strict';
/* Your history: every workout to scroll through with its PRs marked, every PR with the workout it came from, and fixing a set that's wrong. */
const Pr = () => html`<b class="prt">PR</b>`;
const monthOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (t, short) => { const d = new Date(t), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString(undefined, short ? {month: 'short', ...(y ? {year: '2-digit'} : {})} : {month: 'long', ...(y ? {year: 'numeric'} : {})}); };
/** Opens a workout at one of its sets. */
const openSetAt = (id, at) => openSheet('workout', {id, at});
const setSaid = (ex, s, side) => setText(s, findExercise(ex).kind, assisted(ex), side, eachHand(ex));

/** One workout: each exercise with its best set, or the set that was a PR. */
function HistoryCard({w}) {
  const blocks = blocksOf(w), most = 8, rows = blocks.map(b => { const at = [...prSets(w, b)][0], s = at === undefined ? topSet(b) : b.sets[at]; return {b, s, pr: at !== undefined}; });
  // A long workout is cut short, but never where a PR would go missing.
  const shown = rows.length > most ? rows.filter((r, i) => i < most || r.pr) : rows;
  return html`<button class="card rec hist" onClick=${() => openSheet('workout', {id: w.id})}><b>${workoutName(w)}</b><small>${when(w.start)}, ${workoutLine(w)}</small>
    ${shown.length > 0 && html`<span class="hl">${shown.map(({b, s, pr}) => html`<span class="hr"><span>${working(b.sets)} × ${b.ex}</span><span class=${pr ? 'good' : 'grey'}>${s ? setSaid(b.ex, s, b.side) : ''}${pr && html`<${Pr}/>`}</span></span>`)}${shown.length < rows.length && html`<span class="grey">and ${rows.length - shown.length} more</span>`}</span>`}</button>`;
}
function HistoryList() {
  const [n, setN] = useState(15), to = useRef(null), list = [...training.list].reverse(), months = [];
  list.forEach((w, i) => { const m = monthOf(w.start); if (!months.length || months[months.length - 1].m !== m) months.push({m, i, t: w.start, n: 1}); else months[months.length - 1].n++; });
  useEffect(() => {
    const el = document.getElementById('hmore'); if (!el) return;
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setN(n + 15); }, {rootMargin: '1200px'});
    o.observe(el); return () => o.disconnect();
  }, [n, list.length]);
  // A month further down has to be built before it can be gone to.
  useEffect(() => { if (!to.current) return; const el = document.getElementById(`m${to.current}`); to.current = null; if (el) el.scrollIntoView({block: 'start'}); });
  const jump = x => { to.current = x.m; setN(Math.max(n, x.i + 15)); redraw(); };
  if (!list.length) return html`<div class="card empty"><p class="grey">Your workouts show here once you've logged one.</p><button class="btn main" style="margin-top:16px" onClick=${() => openSheet('import')}>Bring in past workouts</button></div>`;
  return html`${months.length > 1 && html`<nav class="jump hj" aria-label="Go to a month">${months.map(x => html`<button class="pill" key=${x.m} aria-label=${monthName(x.t)} onClick=${() => jump(x)}>${monthName(x.t, true)}</button>`)}</nav>`}
    ${months.filter(x => x.i < n).map(x => html`<section key=${x.m}><div class="h2row hm" id=${`m${x.m}`}><h2>${monthName(x.t)}</h2><span class="grey">${plural(x.n, 'workout')}</span></div>${list.slice(x.i, Math.min(n, x.i + x.n)).map(w => html`<${HistoryCard} key=${w.id} w=${w}/>`)}</section>`)}
    ${list.length > n && html`<div id="hmore" style="height:1px"/>`}`;
}

/** One exercise's standing PRs. Each opens the workout at that set. */
const PrRows = ({x}) => x.rows.map(r => html`<button class="f lk" key=${r.kinds.join()} onClick=${() => openSetAt(r.w.id, r.at)}><span class="l">${setSaid(x.ex, r.s, r.side)}<small>${r.names.map((t, i) => (r.kinds[i] === 'e1rm' ? `Best max for 1 rep, about ${kgText(Math.round(e1rm(r.s.kg, r.s.reps) * 10) / 10)}` : t)).join('. ')}</small></span><span class="grey rv">${shortDate(r.w.start, new Date(r.w.start).getFullYear() !== new Date().getFullYear())}</span><${Icon} n="next" s=${18}/></button>`);
function PrList() {
  const [q, setQ] = useState(''), all = prs().best, words = q.toLowerCase().split(/\s+/).filter(Boolean), list = all.filter(x => { const e = findExercise(x.ex); return words.every(w => `${x.ex} ${e.muscle} ${(e.more || []).join(' ')}`.toLowerCase().includes(w)); });
  if (!all.length) return html`<div class="card empty"><p class="grey">Your best sets show here once you've logged some.</p></div>`;
  return html`${all.length > 4 && html`<input class="text" type="search" aria-label="Find an exercise or muscle" placeholder="Find an exercise or muscle" value=${q} onInput=${e => setQ(e.target.value)}/>`}
    <p class="hint" style="margin-bottom:4px">Your best sets, newest first. Tap one to see it in its workout.</p>
    ${list.map(x => html`<section key=${x.ex}><h2 class="prh"><button class="exl" onClick=${() => openSheet('exercise', {name: x.ex})}>${x.ex}</button></h2><div class="card tight"><${PrRows} x=${x}/></div></section>`)}${!list.length && html`<p class="grey" style="margin-top:14px">No match.</p>`}`;
}
function Past({s}) {
  const [view, setView] = useState(s.view || 'all');
  return html`<${Sheet} title="History"><div style="height:8px"/><${Seg} name="Show" items=${[['all', 'Workouts'], ['prs', 'PRs']]} on=${view} pick=${setView}/>${view === 'all' ? html`<${HistoryList}/>` : html`<${PrList}/>`}<//>`;
}
/** The way in, near the top of Train. */
function HistoryRows() {
  const last = training.list[training.list.length - 1], pr = prs().best[0]; if (!last) return null;
  return html`<h2>History</h2><div class="card tight"><${Row} icon="cal" name="Past workouts" about=${`${plural(training.list.length, 'workout')}, latest ${dayWord(dayKey(new Date(last.start)))}`} go=${() => openSheet('past')}/>
    ${pr && html`<${Row} icon="trophy" name="PRs" about=${`Latest: ${pr.ex.replace(/ \(.*\)$/, '')}, ${setSaid(pr.ex, pr.rows.find(r => r.w.start === pr.t).s, pr.rows.find(r => r.w.start === pr.t).side)}`} go=${() => openSheet('past', {view: 'prs'})}/>`}</div>`;
}

/* ---------- fixing one set ---------- */
function FixSet({s: {id, at}}) {
  const w = training.list.find(x => x.id === id), b = w && blocksOf(w)[at[0]], set = b && b.sets[at[1]], e = b && findExercise(b.ex), help = b && assisted(b.ex), two = set && e.kind !== 'd' && !!set.l;
  const boxes = !set || e.kind === 'd' ? [] : e.kind === 't' ? [['secs', 'Time in seconds']] : [['kg', `${help ? 'Help' : e.kind === 'b' ? 'Added weight' : eachHand(b.ex) ? 'Weight each hand' : 'Weight'}, ${liftUnit()}`], ['reps', b.side && !two ? 'Reps each side' : 'Reps']];
  const show = (x, k) => (k === 'kg' ? lift(x.kg) : x[k] ?? ''), [v, setV] = useState(() => (set ? Object.fromEntries((two ? ['l', 'r'] : ['']).flatMap(q => boxes.map(([k]) => [q + k, String(show(q ? set[q] : set, k))]))) : {}));
  if (!set) return html`<${Menu} title="Fix this set"><p class="grey">This set is gone.</p><//>`;
  if (beingEdited(id)) return html`<${Menu} title="Fix this set"><p>You have this workout open for editing. Finish that first.</p><//>`;
  // An untouched box keeps the stored number, so a weight shown in lb isn't rounded by opening this.
  const read = (q, k) => { const x = q ? set[q] : set, t = v[q + k].trim(); return t === String(show(x, k)) ? x[k] ?? null : k === 'kg' ? (t === '' ? (e.kind === 'b' ? null : NaN) : Number.isNaN(readNumber(t)) ? NaN : unlift(t)) : t === '' ? NaN : whole(t); };
  const side = q => ({kg: set[q] ? set[q].kg : set.kg ?? null, reps: set[q] ? set[q].reps : set.reps ?? null, secs: set[q] ? set[q].secs : set.secs ?? null, ...Object.fromEntries(boxes.map(([k]) => [k, read(q, k)]))}), sides = two ? [side('l'), side('r')] : [side('')], bad = sides.some(x => Object.values(x).some(Number.isNaN));
  const same = (two ? ['l', 'r'] : ['']).every((q, i) => boxes.every(([k]) => sides[i][k] === ((q ? set[q] : set)[k] ?? null)));
  const only = blocksOf(w).reduce((n, x) => n + x.sets.length, 0) === 1 && !w.sport;
  const end = (change, said) => { const r = fixSet(id, at, change); if (!r) return; go({sheets: ui.sheets.slice(0, -1).filter(x => r !== 'gone' || x.kind !== 'workout' || x.id !== id).map(x => (!change && x.kind === 'workout' && x.id === id ? {...x, at: null} : x))}); notice(said); };
  return html`<${Menu} title="Fix this set"><p class="grey" style="margin-bottom:10px">${b.ex}, ${setName(b.sets, at[1]).name}</p>
    ${boxes.length > 0 && html`<div class="card tight fixs">${(two ? SIDES : [['', '']]).map(([q, name]) => boxes.map(([k, label]) => html`<div class="f" key=${q + k}><label for=${`fix${q}${k}`}>${name ? `${upFirst(name)}, ${label[0].toLowerCase()}${label.slice(1)}` : label}</label><input id=${`fix${q}${k}`} inputmode=${k === 'kg' ? 'decimal' : 'numeric'} value=${v[q + k]} onInput=${x => setV({...v, [q + k]: x.target.value})}/></div>`))}</div>
      ${bad && html`<p class="hint warn">Fill in each box with a number.</p>`}<button class="btn main" style="margin-top:14px" disabled=${bad || same} onClick=${() => end(two ? joinSides(...sides, help) : Object.fromEntries(boxes.map(([k]) => [k, sides[0][k]])), 'Set fixed. PRs and ranks are up to date')}>Save</button>`}
    <${Sure} text=${only ? 'Delete set and its workout' : 'Delete set'} act=${() => end(null, only ? 'Workout deleted' : 'Set deleted. PRs and ranks are up to date')}/><//>`;
}
