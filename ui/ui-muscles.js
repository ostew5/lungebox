'use strict';
/* The body, front and back, coloured by muscle. The drawing itself is in body-art.js. */
/** level(muscle) is 0 to 1, or null for no colour. One blue, darker to brighter. */
const muscleFill = v => (v === null || v === undefined || v <= 0 ? '#58585c' : `rgb(${[[24, 120], [66, 200], [112, 255]].map(([a, b]) => Math.round(a + (b - a) * Math.min(1, v))).join()})`);
/** small leaves out the captions and taps, for a preview. */
function BodyMap({level, on, pick, label, small}) {
  return html`<div class=${'bodies ' + (small ? 'small' : '')} role=${small ? 'img' : 'group'} aria-label=${label}>${BODY_ART.map(([side, box, base, rest, by]) => html`<figure key=${side}><svg viewBox=${box}><g style="stroke:none"><path d=${base} style="fill:#2c2c2e"/><path d=${rest.join('')} style="fill:#3a3a3c"/></g>
    ${Object.entries(by).map(([m, ds]) => html`<g key=${m} class=${pick ? 'tap' : ''} role=${pick ? 'button' : undefined} aria-label=${pick ? `${m}, ${side.toLowerCase()}` : undefined} aria-pressed=${pick ? on === m : undefined} onClick=${pick ? () => pick(on === m ? null : m) : undefined} style=${`fill:${muscleFill(level(m))};stroke:${on === m ? '#fff' : 'none'};stroke-width:7`}>${ds.map(d => html`<path d=${d}/>`)}</g>`)}</svg>${!small && html`<figcaption>${side}</figcaption>`}</figure>`)}</div>`;
}

/** Where the muscles with less obvious names are. */
const MUSCLE_MEANS = {Triceps: 'The back of your upper arm.', Biceps: 'The front of your upper arm.', Lats: 'The wide muscles down the sides of your back.', 'Upper back': 'Between and around your shoulder blades.', Traps: 'From your neck out to your shoulders.', Quads: 'The front of your thigh.', Hamstrings: 'The back of your thigh.', Glutes: 'Your backside.', Adductors: 'Your inner thigh.', Calves: 'The back of your lower leg.', Core: 'Your stomach and sides.'};
const MUSCLE_VIEWS = [['sets', 'Sets'], ['last', 'Last trained'], ['strength', 'Strength']];
/** Everything the viewer shows, by muscle. */
function muscleFacts(now) {
  const list = tracked(), D = 86400000, week = muscleSets(list, now - 7 * D, now + 1, findExercise), before = muscleSets(list, now - 35 * D, now - 7 * D, findExercise), last = {}, h = brain().hist || (brain().hist = strengthHistory()), first = {}, latest = {};
  for (const w of list) for (const s of flatSets(w)) { const e = findExercise(s.ex); if (!s.warm && e && e.kind !== 'd') for (const m of [e.muscle, ...(e.more || [])]) last[m] = Math.max(last[m] || 0, w.start); }
  for (const x of h) for (const m of x.by) { if (!(m.muscle in first)) first[m.muscle] = m.index; latest[m.muscle] = m.index; }
  return {workouts: h.length, by: Object.fromEntries(GROUPS.map(m => [m, {sets: week[m] || 0, usual: (before[m] || 0) / 4, days: last[m] ? Math.round((keyDate(dayKey(new Date(now))) - keyDate(dayKey(new Date(last[m])))) / D) : null, up: m in first ? latest[m] / first[m] - 1 : null}]))};
}
const setLevel = x => (x.sets ? 0.12 + 0.88 * x.sets / 10 : null);
const agoText = d => (d === null ? 'Not trained yet' : d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`), upText = v => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`, setsText = v => plural(+v.toFixed(1), 'set');
function MuscleView({first}) {
  const [view, setView] = useState('sets'), [on, setOn] = useState(first || null), [all, setAll] = useState(false), {workouts, by} = muscleFacts(Date.now()), few = view === 'strength' && workouts < 4, most = Math.max(0.02, ...Object.values(by).map(x => x.up || 0)), sc = brain().score;
  const level = m => { const x = by[m]; return few ? null : view === 'sets' ? setLevel(x) : view === 'last' ? (x.days === null || x.days > 13 ? null : 1 - x.days / 14) : x.up === null ? null : Math.max(0.1, x.up / most); };
  const text = m => { const x = by[m]; return view === 'sets' ? `${setsText(x.sets)}${x.usual ? `, usually ${+x.usual.toFixed(1)}` : ''}` : view === 'last' ? agoText(x.days) : x.up === null ? (x.days === null ? 'No sets yet' : 'No weighted sets') : upText(x.up); };
  const rank = m => { const x = by[m]; return view === 'sets' ? x.sets * 1000 + x.usual : view === 'last' ? (x.days === null ? -1e6 : -x.days) : x.up === null ? -9 : x.up; }, x = on && by[on], used = on ? allExercises().map(e => ({e, v: muscleMap(e.gear).now[on] || 0})).filter(r => r.v > 0).sort((a, b) => b.v - a.v) : [];
  const order = [...GROUPS].sort((a, b) => rank(b) - rank(a)), idle = order.filter(m => by[m].days === null), shown = all ? order : order.filter(m => by[m].days !== null);
  return html`<${Seg} name="Show" items=${MUSCLE_VIEWS} on=${view} pick=${setView}/>
    <div class="card" style="margin-top:10px"><${Guy} bg=${CARD} levels=${Object.fromEntries(GROUPS.map(m => [m, level(m) || 0]))} lit=${on} label="Muscles, front and back" tap=${m => setOn(m)} fallback=${html`<${BodyMap} level=${level} on=${on} pick=${setOn} label="Muscles, front and back"/>`} foot=${(doing, flat) => html`<div class="scale"><span>${view === 'sets' ? '0 sets' : view === 'last' ? '2 weeks ago' : 'No gain'}</span><i style=${flat ? '' : `background:${keyFill(lookId())}`}/><span>${view === 'sets' ? '10 or more' : view === 'last' ? 'Today' : upText(most)}</span></div>`}/>
      <p class="hint">${few ? `Strength needs 4 workouts with your exercises. ${plural(4 - workouts, 'workout')} to go.` : view === 'sets' ? 'Sets in the last 7 days, not counting warm-ups. Helping muscles count as half. Around 10 or more a week is a good aim for growth.' : view === 'last' ? 'When each muscle last did a working set, as a main or helping muscle.' : `Estimated change since you first trained each one.${sc.n >= 12 ? ` Its guesses have been off by ${(sc.model * 100).toFixed(1)}% on average. Assuming you'd repeat last time would be off by ${(sc.repeat * 100).toFixed(1)}%.${brain().trust ? '' : ' So for now it suggests repeating your last weights instead.'}` : ''}`}</p></div>
    ${on ? html`<div class="h2row"><h2>${on}</h2><button class="blue tb" onClick=${() => setOn(null)}>All muscles</button></div>
      ${MUSCLE_MEANS[on] && html`<p class="grey" style="margin-bottom:10px">${MUSCLE_MEANS[on]}</p>`}
      <div class="card tight"><div class="f"><span class="l">Last 7 days</span><span>${setsText(x.sets)}</span></div><div class="f"><span class="l">Usual week<small>Average of the 4 weeks before</small></span><span>${setsText(x.usual)}</span></div><div class="f"><span class="l">Last trained</span><span>${agoText(x.days)}</span></div>${workouts >= 4 && x.up !== null && html`<div class="f"><span class="l">Strength<small>Since you first trained it</small></span><span class=${x.up > 0.005 ? 'good' : 'grey'}>${upText(x.up)}</span></div>`}</div>
      <h2>Exercises that use it</h2>${used.length ? html`<div class="card tight">${used.map(({e, v}) => html`<button class="f lk" key=${e.name} onClick=${() => openSheet('exercise', {name: e.name})}><span class="l">${e.name}</span><span class="grey">${share(v)}</span><${Icon} n="next" s=${18}/></button>`)}</div>` : html`<p class="grey">Nothing in My exercises trains this yet.</p>`}`
      : html`<div class="card tight" style="margin-top:10px">${shown.map(m => html`<button class="f lk" key=${m} onClick=${() => setOn(m)}><span class="l">${m}</span><span class="grey">${text(m)}</span><${Icon} n="next" s=${18}/></button>`)}${idle.length > 0 && html`<button class="f lk" aria-expanded=${all} onClick=${() => setAll(!all)}><span class="l blue">${all ? 'Hide' : 'Show'} ${idle.length} not trained yet</span></button>`}</div>`}`;
}
const Muscles = ({s}) => html`<${Sheet} title="Muscles"><${MuscleView} first=${s.on}/><//>`;
