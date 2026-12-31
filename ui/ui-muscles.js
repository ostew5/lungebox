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
const MUSCLE_VIEWS = [['sets', 'Sets'], ['last', 'Last trained'], ['rank', 'Rank']];
/** Everything the viewer shows, by muscle. */
function muscleFacts(now) {
  const list = tracked(), D = 86400000, week = muscleSets(list, now - 7 * D, now + 1, findExercise), before = muscleSets(list, now - 35 * D, now - 7 * D, findExercise), last = {}, h = brain().hist || (brain().hist = strengthHistory()), first = {}, latest = {};
  for (const w of list) for (const s of flatSets(w)) { const e = findExercise(s.ex); if (!s.warm && e && e.kind !== 'd') for (const m of [e.muscle, ...(e.more || [])]) last[m] = Math.max(last[m] || 0, w.start); }
  for (const x of h) for (const m of x.by) { if (!(m.muscle in first)) first[m.muscle] = m.index; latest[m.muscle] = m.index; }
  return {workouts: h.length, by: Object.fromEntries(GROUPS.map(m => [m, {sets: week[m] || 0, usual: (before[m] || 0) / 4, days: last[m] ? Math.round((keyDate(dayKey(new Date(now))) - keyDate(dayKey(new Date(last[m])))) / D) : null, up: m in first ? latest[m] / first[m] - 1 : null}]))};
}
const setLevel = x => (x.sets ? 0.12 + 0.88 * x.sets / 10 : null);
const agoText = d => (d === null ? 'Not trained yet' : d === 0 ? 'Today' : d === 1 ? 'Yesterday' : `${d} days ago`), upText = v => `${v >= 0 ? '+' : '−'}${Math.abs(v * 100).toFixed(1)}%`, setsText = v => plural(+v.toFixed(1), 'set');
function MuscleView({first, start}) {
  const [view, setView] = useState(start || 'sets'), [on, setOn] = useState(first || null), [all, setAll] = useState(false), {workouts, by} = muscleFacts(Date.now()), ranks = ranksNow().saved, ranked = GROUPS.filter(m => ranks[m]);
  const level = m => { const x = by[m]; return view === 'sets' ? setLevel(x) : view === 'last' ? (x.days === null || x.days > 13 ? null : 1 - x.days / 14) : ranks[m] ? rankLevel(ranks[m].p) : null; };
  const text = m => { const x = by[m]; return view === 'sets' ? `${setsText(x.sets)}${x.usual ? `, usually ${+x.usual.toFixed(1)}` : ''}` : view === 'last' ? agoText(x.days) : ranks[m] ? rankName(ranks[m].p) : 'No rank yet'; };
  const rank = m => { const x = by[m]; return view === 'sets' ? x.sets * 1000 + x.usual : view === 'last' ? (x.days === null ? -1e6 : -x.days) : ranks[m] ? ranks[m].p : -1; }, x = on && by[on], used = on ? allExercises().map(e => ({e, v: muscleMap(e.gear).now[on] || 0})).filter(r => r.v > 0).sort((a, b) => b.v - a.v) : [];
  const order = [...GROUPS].sort((a, b) => rank(b) - rank(a)), none = m => (view === 'rank' ? !ranks[m] : by[m].days === null), idle = order.filter(none), shown = all ? order : order.filter(m => !none(m)), mean = ranked.length ? ranked.reduce((t, m) => t + ranks[m].p, 0) / ranked.length : 0;
  return html`<${Seg} name="Show" items=${MUSCLE_VIEWS} on=${view} pick=${setView}/>
    <div class="card" style="margin-top:10px">${view === 'rank' && ranked.length > 0 && html`<div class="rkhead"><span><b>${rankName(mean)}</b><small>Your average across ${plural(ranked.length, 'muscle group')}</small></span></div>`}<${Guy} ranked=${view === 'rank'} bg=${CARD} levels=${Object.fromEntries(GROUPS.map(m => [m, level(m) || 0]))} lit=${view === 'rank' ? null : on} label="Muscles, front and back" tap=${m => setOn(m)} fallback=${html`<${BodyMap} level=${level} on=${on} pick=${setOn} label="Muscles, front and back"/>`} foot=${(doing, flat) => view !== 'rank' && html`<div class="scale"><span>${view === 'sets' ? '0 sets' : '2 weeks ago'}</span><i style=${flat ? '' : `background:${keyFill(lookId())}`}/><span>${view === 'sets' ? '10 or more' : 'Today'}</span></div>`}/>
      <p class="hint">${view === 'sets' ? 'Sets in the last 7 days, not counting warm-ups. Helping muscles count as half. Around 10 or more a week is a good aim for growth.' : view === 'last' ? 'When each muscle last did a working set, as a main or helping muscle.' : html`Set by your best set for each muscle in the last 3 months, for your weight and sex. <button class="blue rkhow" onClick=${() => openSheet('ranks')}>How ranks work</button>`}</p></div>
    ${on ? html`<div class="h2row"><h2>${on}</h2><button class="blue tb" onClick=${() => setOn(null)}>All muscles</button></div>
      ${MUSCLE_MEANS[on] && html`<p class="grey" style="margin-bottom:10px">${MUSCLE_MEANS[on]}</p>`}
      <${RankCard} r=${ranks[on]}/>
      <div class="card tight"><div class="f"><span class="l">Last 7 days</span><span>${setsText(x.sets)}</span></div><div class="f"><span class="l">Usual week<small>Average of the 4 weeks before</small></span><span>${setsText(x.usual)}</span></div><div class="f"><span class="l">Last trained</span><span>${agoText(x.days)}</span></div>${workouts >= 4 && x.up !== null && html`<div class="f"><span class="l">Strength<small>Since you first trained it</small></span><span class=${x.up > 0.005 ? 'good' : 'grey'}>${upText(x.up)}</span></div>`}</div>
      <h2>Exercises that use it</h2>${used.length ? html`<div class="card tight">${used.map(({e, v}) => html`<button class="f lk" key=${e.name} onClick=${() => openSheet('exercise', {name: e.name})}><span class="l">${e.name}</span><span class="grey">${share(v)}</span><${Icon} n="next" s=${18}/></button>`)}</div>` : html`<p class="grey">Nothing in My exercises trains this yet.</p>`}`
      : html`<div class="card tight" style="margin-top:10px">${shown.map(m => html`<button class="f lk" key=${m} onClick=${() => setOn(m)}><span class="l">${m}</span><span class="grey">${text(m)}</span><${Icon} n="next" s=${18}/></button>`)}${idle.length > 0 && html`<button class="f lk" aria-expanded=${all} onClick=${() => setAll(!all)}><span class="l blue">${all ? 'Hide' : 'Show'} ${idle.length} ${view === 'rank' ? 'with no rank' : 'not trained'} yet</span></button>`}</div>`}`;
}
const Muscles = ({s}) => html`<${Sheet} title="Muscles"><${MuscleView} first=${s.on} start=${s.view}/><//>`;

/* ---------- ranks ---------- */
/** A rank and its step as a level. The rank figure reads its material from this (RANK_CAST in looks.js). */
const rankLevel = p => (stepAt(p) + 0.5) / 18;
const liftSaid = l => setText(l.s, l.g.kind, false, false, eachHand(l.g.name));
/** How the machine behind a rank feels, and what that set counts as. */
const feelSaid = l => { const by = Math.round((Math.exp(l.feel) - 1) * 100), as = l.s.kg / Math.exp(l.feel); return Math.abs(by) < 3 ? 'Going by your other lifts, this machine feels about normal.' : `Going by your other lifts, this machine feels ${by > 0 ? 'light' : 'heavy'}, so ${kgText(l.s.kg)} on it counts as about ${kgText(Math.round(as))}.`; };
/** A muscle's rank: what set it, and what gets the next step. */
function RankCard({r}) {
  if (!r) return html`<div class="card rkcard"><p class="grey">No rank yet. One working set with a weight, or of a bodyweight move, gives it one.</p></div>`;
  const nx = nextRank(r), part = r.p * 3 - stepAt(r.p), l = r.lift, name = l.g.name.replace(/ \(.*\)$/, '');
  return html`<div class="card rkcard"><div class="rkhead"><span><b>${rankName(r.p)}</b><small>${name}, ${liftSaid(l)}${r.helps ? '. It only helps in this lift' : ''}</small></span></div>
    ${nx && html`<div class="rkbar" role="img" aria-label=${`${Math.round(part * 100)}% of the way to ${nx.to}`}><i style=${`width:${Math.max(3, part * 100)}%`}/></div>
    <p><b class="sb">${nx.to}</b> at ${l.g.kind === 'b' ? `${nx.reps} reps${l.s.kg ? ` with ${kgText(l.s.kg)}` : ''}` : `${kgText(nx.kg)} × ${l.s.reps}`}${l.g.kind !== 'b' && nx.reps ? ` or ${kgText(l.s.kg)} × ${nx.reps}` : ''}</p>`}
    ${l.feel !== undefined && html`<p class="hint">${feelSaid(l)}</p>`}${r.rough && html`<p class="hint">A rough rank. The same number feels different on every machine, and it takes a few of your other lifts to tell a light machine from a strong muscle.</p>`}</div>`;
}
const upLine = ups => `${andList(ups.map(u => u.m))} ${ups.length > 1 ? 'are' : 'is'} now ${[...new Set(ups.map(u => rankName(u.to)))].join(' and ')}`;
/** The six materials, on your own figure. One hidden canvas draws them all. */
function RankPics() {
  const refs = useRef([]);
  useEffect(() => {
    let gone = false, b = null; const c = document.createElement('canvas'); c.width = 330; c.height = 360;
    (async () => {
      const LB = await loadPerson(); b = await LB.create(c, {body: bodyKind(), palette: rankPalette(LB, CARD), both: false, preserve: true}); if (!b) return;
      b.setSize(1).setPose(LB.poses.flex(1, 1)); b.setTime(3.1); b.setCamera({az: 14, el: 4, fov: 20, target: [0, 1.42, 0], dist: 3.5});
      for (let i = 0; i < 6 && !gone; i++) { b.setLevels(Object.fromEntries(GROUPS.map(g => [g, rankLevel(i + 0.9)]))).draw(); const el = refs.current[i]; if (el) el.getContext('2d').drawImage(c, 0, 0); await new Promise(requestAnimationFrame); }
    })().catch(() => 0).then(() => { if (b) b.destroy(); });
    return () => { gone = true; };
  }, []);
  return html`<div class="rkpics">${RANKS.map((n, i) => html`<div key=${n}><canvas width="330" height="360" ref=${el => { refs.current[i] = el; }} aria-hidden="true"/><b>${n}</b><small>${RANK_MEANS[i]}</small></div>`)}</div>`;
}
function RanksHow() {
  return html`<${Sheet} title="How ranks work"><p class="lead" style="margin-top:4px">A rank compares your best recent set with published levels for someone of your weight and sex.</p>
    <${RankPics}/>
    <h2>What counts</h2><div class="card cues"><p><b>Light weight, high reps</b> Every rep counts, up to 30. A lateral raise of 8 kg × 22 counts about the same as 11 kg × 8.</p><p><b>Bodyweight</b> Pull-ups, dips and push-ups have their own levels, in reps. Added weight counts on top.</p><p><b>Each muscle</b> Your best lift for it sets the rank. </p><p><b>Machines</b> Some feel heavy, some light. The app works out which from your other lifts, so a light machine doesn't hand you a rank and a heavy one doesn't hold you back. Until it's sure, the rank is marked rough.</p><p><b>Going down</b> A bad day never lowers a rank. It only slips if you haven't matched it in 3 months.</p></div>
    <p class="hint">Three steps in each rank. Nobody else's numbers change yours.</p><//>`;
}

/* ---------- the muscles worked in one workout ---------- */
/** The first set already shows. Six sets is as bright as it gets. */
const workLevel = n => (n ? 0.3 + 0.7 * Math.min(1, n / 6) : 0);
const setsIn = w => (w ? muscleSets([w], 0, Infinity, findExercise) : {});
const workLevels = sets => Object.fromEntries(GROUPS.map(m => [m, workLevel(sets[m] || 0)]));
const flashMemo = {id: '', sets: null, flash: null};
/** Sets by muscle so far in this workout, and the flash for those a tick has just added to. */
function liveWork() {
  const sets = setsIn(activeAsDone()), m = flashMemo;
  if (m.id !== active.id) Object.assign(m, {id: active.id, sets, flash: null});
  else { const up = GROUPS.filter(g => (sets[g] || 0) > (m.sets[g] || 0)); if (up.length) m.flash = {of: up, at: Date.now()}; m.sets = sets; }
  const did = GROUPS.filter(g => sets[g]);
  return {sets, flash: m.flash, label: did.length ? `Muscles worked so far: ${andList(did)}` : 'No muscles worked yet'};
}
const bodyMap = (sets, label) => html`<${BodyMap} small level=${g => workLevel(sets[g] || 0)} label=${label}/>`;
/** The figure at the top of the exercise you're on.
 *  place 'lift': it wears the workout itself. This lift's muscles are as bright as ever, and those worked earlier are a faint trace.
 *  place 'rest': while you rest it stands up, front and back, to show what you've worked, then goes back to the lift. */
function Stage({spec, name, place, effect}) {
  const [, tick] = useState(0), {sets, flash, label} = liveWork(), levels = workLevels(sets), resting = place === 'rest' && restLeft() > 0;
  useEffect(() => { if (place !== 'rest') return; const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i); }, [place]);
  if (place === 'lift' && spec) return html`<${Figure} spec=${spec} name=${name} bg=${PAGE} worked levels=${effect === 'today' ? levelsOf(spec) : liftLevels(spec, sets)} effect=${effect} flash=${effect === 'today' ? null : flash}/><button class="wsee blue" onClick=${() => openSheet('worked')}>Worked so far</button>`;
  return html`<div class="swap">${spec && html`<div class=${resting ? 'off' : ''}><${Figure} spec=${spec} name=${name} bg=${PAGE}/></div>`}${place === 'rest' && html`<button class=${'restmap' + (resting ? '' : ' off')} aria-label=${`${label}. Open`} onClick=${() => openSheet('worked')}><${Guy} still split bg=${PAGE} levels=${levels} flash=${flash} label=${label} fallback=${bodyMap(sets, label)}/></button>`}</div>`;
}
/** place 'bar': a small body in the bar at the top. */
function BarMap() {
  const {sets, flash, label} = liveWork();
  return html`<button class="barmap" aria-label=${`${label}. Open`} onClick=${() => openSheet('worked')}><${Guy} still split bg=${PAGE} levels=${workLevels(sets)} flash=${flash} label=${label} fallback=${bodyMap(sets, label)}/></button>`;
}
const SetsList = ({sets, top}) => html`<div class="card tight" style="margin-top:10px">${GROUPS.filter(m => sets[m]).sort((a, b) => sets[b] - sets[a]).slice(0, top).map(m => html`<div class="f" key=${m}><span class="l">${m}</span><span class="grey">${setsText(sets[m])}</span></div>`)}</div>`;
function Worked() {
  const sets = setsIn(activeAsDone()), any = GROUPS.some(m => sets[m]);
  return html`<${Sheet} title="Worked so far"><div class="card" style="margin-top:4px"><${Guy} still split bg=${CARD} levels=${workLevels(sets)} label="Muscles worked in this workout" fallback=${html`<${BodyMap} level=${m => workLevel(sets[m] || 0)} label="Muscles worked in this workout"/>`}/></div>${any ? html`<${SetsList} sets=${sets}/><p class="hint">Working sets you've ticked. Helping muscles count as half.</p>` : html`<p class="hint">Tick a set and its muscles light up.</p>`}<//>`;
}
/** On a finished workout: what it worked, and any rank that went up. */
function WorkedMap({w, fresh}) {
  const sets = setsIn(w), before = tracked().filter(x => x.id !== w.id && x.start < w.start), ups = fresh ? rankUps(muscleRanks(before, w.end), muscleRanks([...before, w], w.end)) : [];
  if (!GROUPS.some(m => sets[m])) return null;
  return html`<div class="card" style="margin-top:12px"><${Guy} still split bg=${CARD} levels=${workLevels(sets)} label="Muscles worked in this workout" fallback=${html`<${BodyMap} level=${m => workLevel(sets[m] || 0)} label="Muscles worked in this workout"/>`}/>
    ${ups.map(u => html`<button class="f lk rkup" key=${u.m} onClick=${() => openSheet('muscles', {on: u.m})}><span class="l"><b class="sb">${u.m} is now ${rankName(u.to)}</b><small>Up from ${rankName(u.from)}</small></span><${Icon} n="next" s=${18}/></button>`)}</div>`;
}

/* ---------- reaching a new rank ----------
   Ranks stay quiet everywhere else. A step inside a rank is one line on the finished workout. A whole new rank gets the screen to itself, once. */
const NEW_RANK = ups => ups.filter(u => Math.floor(u.to) > Math.floor(u.from)), BEHIND = ['Triceps', 'Lats', 'Upper back', 'Traps', 'Hamstrings', 'Glutes', 'Calves', 'Lower back'], LOW = ['Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves'];
const HIT = 2.5; // seconds from the dark to the moment it lands
/** A bare graphite cast, the camera circling in. The muscle heats from red to white, he flexes, and it cools into its new material. Then the heat runs
 *  outwards, and every other muscle sets in its own. */
async function runRise(cv, {m, from, to, levels}, landed) {
  const LB = await loadPerson(), kind = bodyKind(), b = await LB.create(cv, {body: kind, palette: rankPalette(LB, PAGE), both: false}); if (!b) return null;
  let id = 0, dead = false, t0 = 0, hit = false; const home = BEHIND.includes(m) ? 180 : 0, low = LOW.includes(m), calm = calmly.matches;
  const high = {Traps: 1.5, Shoulders: 1.42, Chest: 1.32, 'Upper back': 1.35, Triceps: 1.25, Biceps: 1.25, Lats: 1.2, Forearms: 1.1, Core: 1.1, 'Lower back': 1.08, Glutes: 0.92, Adductors: 0.8, Quads: 0.7, Hamstrings: 0.7, Calves: 0.35}, wait = Object.fromEntries(GROUPS.map(g => [g, 0.55 + Math.abs(high[g] - high[m]) * 1.1]));
  b.setSize(1); b.setShadow(false);
  const frame = now => {
    if (dead) return; id = requestAnimationFrame(frame); if (!t0) t0 = now; const t = calm ? HIT + 6 : (now - t0) / 1000, after = t - HIT;
    const come = glide(t / (HIT + 0.35)), charge = glide((t - 0.5) / (HIT - 0.6)), l = {}, heat = {};
    for (const g of GROUPS) if (g !== m) { const d = after - wait[g]; l[g] = d > 0 && levels[g] ? levels[g] : 0; heat[g] = d > 0 ? Math.exp(-d * 2.1) * 0.8 : 0; }
    // while it heats it beats, faster and harder. Then it cools
    l[m] = after > 0 ? to : from; heat[m] = after > 0 ? Math.exp(-Math.max(0, after - 0.12) * 1.25) : charge * (0.72 + 0.28 * Math.abs(Math.sin(t * t * 3.2)));
    b.setLevels(l); b.setPulse(heat, 1); b.setPose(LB.poses.flex(calm ? 0 : Math.max(0, after), glide((t - HIT + 0.4) / 0.42)));
    const ratio = cv.clientWidth / (cv.clientHeight || 1), full = 2.14 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 0.92 / ratio), near = full * (low ? 0.55 : 0.42), kick = after > 0 ? Math.exp(-after * 7) * 0.05 : 0, out = glide((t - HIT + 0.35) / 0.9), y = low ? 0.62 : 1.32;
    b.setCamera({az: home - 150 * (1 - come) + (after > 1 && !calm ? 14 * Math.sin((after - 1) * 0.6) : 0), el: 3 + 9 * (1 - come), fov: 20, target: [0, y + ((low ? 0.9 : 1.02) - y) * out, 0], dist: (near + (full - near) * out) * (1 - kick)});
    b.resize(Math.min(2, devicePixelRatio || 1)); b.setTime(calm ? 0 : t); b.draw();
    if (after > 0 && !hit) { hit = true; landed(); }
  };
  id = requestAnimationFrame(frame); return () => { dead = true; cancelAnimationFrame(id); b.destroy(); };
}
/** The light behind the rank's name, from its material. The only place a rank has a colour of its own in words. */
const RANK_GLOW = ['150,120,105', '225,125,60', '190,205,230', '255,190,70', '150,205,255', '120,215,255'];
function RankUp({s: {ups}}) {
  const at = useRef(null), [n, setN] = useState(0), [land, setLand] = useState(false), u = ups[n], r = muscleRanks(tracked()), l = r[u.m] && r[u.m].lift, rank = Math.floor(u.to);
  useEffect(() => {
    let stop = null, gone = false; setLand(false);
    runRise(at.current, {m: u.m, from: rankLevel(u.from), to: rankLevel(u.to), levels: Object.fromEntries(GROUPS.map(g => [g, r[g] ? rankLevel(r[g].p) : 0]))}, () => { setLand(true); try { navigator.vibrate && navigator.vibrate([30, 60, 90]); } catch (e) { /* not on this device */ } }).then(x => { if (gone) { if (x) x(); } else if (x) stop = x; else setLand(true); }, () => setLand(true));
    return () => { gone = true; if (stop) stop(); };
  }, [n]);
  return html`<div class=${'sheet rise' + (land ? ' land' : '')} style=${`--glow:${RANK_GLOW[rank]}`}><canvas key=${n} ref=${at} aria-hidden="true"/><i class="wave"/><i class="wave two"/>
    <div class="says" role="status">${land && html`<p>${u.m}</p><h1>${RANKS[rank]}</h1><small>${RANK_MEANS[rank]} level for your size${l && Math.floor(r[u.m].p) === rank ? html`<br/>${l.g.name.replace(/ \(.*\)$/, '')}, ${liftSaid(l)}` : ''}</small>`}</div>
    <button class="btn main" onClick=${() => (n + 1 < ups.length ? setN(n + 1) : closeSheet())}>${n + 1 < ups.length ? 'Next' : 'Done'}</button></div>`;
}
