'use strict';
/* Your history, in one place: every meal and workout day by day, every workout by month with its PRs marked, every PR with the workout it came from, and
   photos. Also fixing a set that's wrong. */
const Pr = () => html`<b class="prt">PR</b>`;
const monthOf = t => { const d = new Date(t); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };
const monthName = (t, short) => { const d = new Date(t), y = d.getFullYear() !== new Date().getFullYear(); return d.toLocaleDateString(undefined, short ? {month: 'short', ...(y ? {year: '2-digit'} : {})} : {month: 'long', ...(y ? {year: 'numeric'} : {})}); };
/** Opens a workout at one of its sets. */
const openSetAt = (id, at) => openSheet('workout', {id, at});
const setSaid = (ex, s, side) => setText(s, findExercise(ex).kind, assisted(ex), side, eachHand(ex));

/** One workout: each exercise with its best set or the set that was a PR, its photos and its note. card: on its own, with the date. Otherwise it's under its day. */
function WorkoutPost({w, card}) {
  const blocks = blocksOf(w), most = 8, open = () => openSheet('workout', {id: w.id}), name = workoutName(w), rows = blocks.map(b => { const made = recordSet(b, prsIn(w)); return {b, s: made || topSet(b), pr: !!made}; });
  // A long workout is cut short, but never where a PR would go missing.
  const shown = rows.length > most ? rows.filter((r, i) => i < most || r.pr) : rows;
  return html`<article class=${card ? 'card rec hist' : 'post'}><button class="posthead" onClick=${open}>${card ? html`<b>${name}</b>` : html`<strong><${Icon} n=${w.sport ? 'timer' : 'lift'} s=${22}/>${name}</strong>`}<small>${card ? when(w.start) : clock(hhmm(new Date(w.start)))}, ${workoutLine(w)}</small>
    ${shown.length > 0 && html`<span class="hl">${shown.map(({b, s, pr}) => html`<span class="hr"><span>${working(b.sets)} × ${b.ex}</span><span class=${pr ? 'good' : 'grey'}>${s ? setSaid(b.ex, s, b.side) : ''}${pr && html`<${Pr}/>`}</span></span>`)}${shown.length < rows.length && html`<span class="grey">and ${rows.length - shown.length} more</span>`}</span>`}</button>
    <${Swipe} ps=${w.photos || []} name=${name} open=${open}/>${w.note && html`<p class="cap">${w.note}</p>`}</article>`;
}
/** Every workout by month, with a way to jump to one. */
function WorkoutList() {
  const [n, setN] = useState(15), to = useRef(null), list = [...training.list].reverse(), months = [];
  list.forEach((w, i) => { const m = monthOf(w.start); if (!months.length || months[months.length - 1].m !== m) months.push({m, i, t: w.start, n: 1}); else months[months.length - 1].n++; });
  // A month further down has to be built before it can be gone to.
  useEffect(() => { if (!to.current) return; const el = document.getElementById(`m${to.current}`); to.current = null; if (el) el.scrollIntoView({block: 'start'}); });
  const jump = x => { to.current = x.m; setN(Math.max(n, x.i + 15)); redraw(); };
  if (!list.length) return html`<${Empty} text="Your workouts show here once you've logged one." button="Bring in past workouts" go=${() => openSheet('import')}/>`;
  return html`${months.length > 1 && html`<nav class="jump hj" aria-label="Go to a month">${months.map(x => html`<button class="pill" key=${x.m} aria-label=${monthName(x.t)} onClick=${() => jump(x)}>${monthName(x.t, true)}</button>`)}</nav>`}
    ${months.filter(x => x.i < n).map(x => html`<section key=${x.m}><div class="h2row hm" id=${`m${x.m}`}><h2>${monthName(x.t)}</h2><span class="grey">${plural(x.n, 'workout')}</span></div>${list.slice(x.i, Math.min(n, x.i + x.n)).map(w => html`<${WorkoutPost} card key=${w.id} w=${w}/>`)}</section>`)}
    ${list.length > n && html`<${Further} n=${n} px=${1200} go=${() => setN(n + 15)}/>`}`;
}

/** One exercise's standing PRs. Each opens the workout at that set. */
const PrRows = ({x}) => x.rows.map(r => html`<${Row} key=${r.kinds.join()} name=${setSaid(x.ex, r.s, r.side)} about=${r.names.map((t, i) => (r.kinds[i] === 'e1rm' ? `Best max for 1 rep, about ${kgText(Math.round(e1rm(r.s.kg, r.s.reps) * 10) / 10)}` : t)).join('. ')} value=${shortDate(r.w.start, new Date(r.w.start).getFullYear() !== new Date().getFullYear())} go=${() => openSetAt(r.w.id, r.at)}/>`);
function PrList() {
  const [q, setQ] = useState(''), all = prs().best, words = q.toLowerCase().split(/\s+/).filter(Boolean), list = all.filter(x => { const e = findExercise(x.ex); return words.every(w => `${x.ex} ${e.muscle} ${(e.more || []).join(' ')}`.toLowerCase().includes(w)); });
  if (!all.length) return html`<${Empty} text="Your best sets show here once you've logged some."/>`;
  return html`${all.length > 4 && html`<input class="text" type="search" aria-label="Find an exercise or muscle" placeholder="Find an exercise or muscle" value=${q} onInput=${e => setQ(e.target.value)}/>`}
    <p class="hint" style="margin-bottom:4px">Your best sets, newest first. Tap one to see it in its workout.</p>
    ${list.map(x => html`<section key=${x.ex}><h2 class="prh"><button class="exl" onClick=${() => openSheet('exercise', {name: x.ex})}>${x.ex}</button></h2><div class="card tight"><${PrRows} x=${x}/></div></section>`)}${!list.length && html`<p class="grey" style="margin-top:14px">No match.</p>`}`;
}
/** Meals and workouts under their day, newest first. show: 'all', 'food', or 'photos' for a wall of them. */
const SHOWS = {all: () => true, food: e => e.m, photos: e => (e.m ? e.m.photos : e.w.photos || []).length > 0};
function DayList({show}) {
  const [n, setN] = useState(12), posts = [], wk = new Set(training.list.map(w => dayKey(new Date(w.start))));
  let more = false;
  for (const k of [...new Set([...allDays(), ...wk])].sort().reverse()) {
    if (posts.length >= n) { more = true; break; }
    posts.push(...entriesOn(k).filter(SHOWS[show]));
  }
  return html`${show === 'all' && !posts.some(p => p.k === today()) && html`<div class="dayhead"><div><b>Today</b><small>Nothing logged yet</small></div></div><div class="two" style="margin:4px 0 14px"><button class="btn main" onClick=${logFood}>Log food</button><button class="btn" onClick=${() => Native.go('train')}>Train</button></div>`}
    ${!posts.length ? show !== 'all' && html`<p class="grey" style="margin-top:14px">${{food: 'No meals yet', photos: 'No photos yet'}[show]}</p>`
      : show === 'photos' ? html`<div class="grid">${posts.map(({k, m, w}) => html`<button key=${(m || w).id} aria-label=${`${m ? title(m) : workoutName(w)}, ${dayName(k)}`} onClick=${() => (m ? openMeal(k, m.id) : openSheet('workout', {id: w.id}))}><img loading="lazy" src=${`thumb/${m ? shots(m)[0] : w.photos[0]}`} alt=""/></button>`)}</div>`
      : posts.map((p, i) => html`${(!i || posts[i - 1].k !== p.k) && html`<${DayHead} key=${p.k} k=${p.k}/>`}${p.m ? html`<${Post} key=${p.m.id} k=${p.k} m=${p.m}/>` : html`<${WorkoutPost} key=${p.w.id} w=${p.w}/>`}`)}
    ${more && html`<${Further} n=${n} px=${800} go=${() => setN(n + 12)}/>`}`;
}
/** Everything you've logged. Train opens it at workouts or PRs, Eat at everything, and a laptop keeps it beside the day. */
function HistoryView({start = 'all'}) {
  const [view, setView] = useState(start);
  return html`<div class="scrollx hviews"><${Pills} name="Show" items=${[['all', 'All'], ['food', 'Meals'], ['train', 'Workouts'], ['prs', 'PRs'], ['photos', 'Photos']]} on=${view} pick=${setView}/></div>
    ${view === 'train' ? html`<${WorkoutList}/>` : view === 'prs' ? html`<${PrList}/>` : html`<${DayList} key=${view} show=${view}/>`}`;
}
const Past = ({s}) => html`<${Sheet} title="History"><${HistoryView} start=${s.view}/><//>`;
/** The way in, near the top of Train. */
function HistoryRows() {
  const last = training.list[training.list.length - 1], pr = prs().best[0]; if (!last) return null;
  return html`<h2>History</h2><div class="card tight"><${Row} icon="cal" name="Past workouts" about=${`${plural(training.list.length, 'workout')}, latest ${dayWord(dayKey(new Date(last.start)))}`} go=${() => openSheet('past', {view: 'train'})}/>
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
