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
  useEffect(() => { if (view === 'rank') noteUse('ranks'); }, [view]);
  const level = m => { const x = by[m]; return view === 'sets' ? setLevel(x) : view === 'last' ? (x.days === null || x.days > 13 ? null : 1 - x.days / 14) : ranks[m] ? rankLevel(ranks[m].p) : x.days === null ? NOT_CAST : null; }, flat = m => (level(m) === NOT_CAST && view === 'rank' ? null : level(m));
  const text = m => { const x = by[m]; return view === 'sets' ? `${setsText(x.sets)}${x.usual ? `, usually ${+x.usual.toFixed(1)}` : ''}` : view === 'last' ? agoText(x.days) : ranks[m] ? rankName(ranks[m].p) : x.days === null ? agoText(null) : 'No rank yet'; };
  const rank = m => { const x = by[m]; return view === 'sets' ? x.sets * 1000 + x.usual : view === 'last' ? (x.days === null ? -1e6 : -x.days) : ranks[m] ? ranks[m].p : x.days === null ? -2 : -1; }, x = on && by[on], used = on ? allExercises().map(e => ({e, v: muscleMap(e.gear).now[on] || 0})).filter(r => r.v > 0).sort((a, b) => b.v - a.v) : [];
  const order = [...GROUPS].sort((a, b) => rank(b) - rank(a)), none = m => (view === 'rank' ? !ranks[m] : by[m].days === null), idle = order.filter(none), shown = all ? order : order.filter(m => !none(m)), mean = ranked.length ? ranked.reduce((t, m) => t + ranks[m].p, 0) / ranked.length : 0;
  return html`<${Seg} name="Show" items=${MUSCLE_VIEWS} on=${view} pick=${setView}/>
    <div class="card" style="margin-top:10px">${view === 'rank' && ranked.length > 0 && html`<div class="rkhead"><span><b>${rankName(mean)}</b><small>Your average across ${plural(ranked.length, 'muscle group')}</small></span></div>`}<${Guy} ranked=${view === 'rank'} bg=${CARD} levels=${Object.fromEntries(GROUPS.map(m => [m, level(m) || 0]))} lit=${view === 'rank' ? null : on} label="Muscles, front and back" tap=${m => setOn(m)} fallback=${html`<${BodyMap} level=${flat} on=${on} pick=${setOn} label="Muscles, front and back"/>`} foot=${(doing, plain) => view !== 'rank' && html`<div class="scale"><span>${view === 'sets' ? '0 sets' : '2 weeks ago'}</span><i style=${plain ? '' : `background:${keyFill(lookId())}`}/><span>${view === 'sets' ? '10 or more' : 'Today'}</span></div>`}/>
      <p class="hint">${view === 'sets' ? 'Sets in the last 7 days, not counting warm-ups. Helping muscles count as half. Around 10 or more a week is a good aim for growth.' : view === 'last' ? 'When each muscle last did a working set, as a main or helping muscle.' : html`Set by your best set for each muscle in the last 3 months, for your weight and sex. ${GROUPS.some(m => by[m].days === null && !ranks[m]) ? 'Muscles drawn in thin lines haven\'t been trained yet. ' : ''}<button class="blue rkhow" onClick=${() => openSheet('ranks')}>How ranks work</button>`}</p></div>
    ${on ? html`<div class="h2row"><h2>${on}</h2><button class="blue tb" onClick=${() => setOn(null)}>All muscles</button></div>
      ${MUSCLE_MEANS[on] && html`<p class="grey" style="margin-bottom:10px">${MUSCLE_MEANS[on]}</p>`}
      <${RankCard} r=${ranks[on]} fresh=${x.days === null}/>
      <div class="card tight"><div class="f"><span class="l">Last 7 days</span><span>${setsText(x.sets)}</span></div><div class="f"><span class="l">Usual week<small>Average of the 4 weeks before</small></span><span>${setsText(x.usual)}</span></div><div class="f"><span class="l">Last trained</span><span>${agoText(x.days)}</span></div>${workouts >= 4 && x.up !== null && html`<div class="f"><span class="l">Strength<small>Since you first trained it</small></span><span class=${x.up > 0.005 ? 'good' : 'grey'}>${upText(x.up)}</span></div>`}</div>
      <h2>Exercises that use it</h2>${used.length ? html`<div class="card tight">${used.map(({e, v}) => html`<button class="f lk" key=${e.name} onClick=${() => openSheet('exercise', {name: e.name})}><span class="l">${e.name}</span><span class="grey">${share(v)}</span><${Icon} n="next" s=${18}/></button>`)}</div>` : html`<p class="grey">Nothing in My exercises trains this yet.</p>`}`
      : html`<div class="card tight" style="margin-top:10px">${shown.map(m => html`<button class="f lk" key=${m} onClick=${() => setOn(m)}><span class="l">${m}</span><span class="grey">${text(m)}</span><${Icon} n="next" s=${18}/></button>`)}${idle.length > 0 && html`<button class="f lk" aria-expanded=${all} onClick=${() => setAll(!all)}><span class="l blue">${all ? 'Hide' : 'Show'} ${idle.length} ${view === 'rank' ? 'with no rank' : 'not trained'} yet</span></button>`}</div>`}`;
}
const Muscles = ({s}) => html`<${Sheet} title="Muscles"><${MuscleView} first=${s.on} start=${s.view}/><//>`;

/* ---------- ranks ---------- */
/** A rank and its step as a level. The rank figure reads its material from this (RANK_CAST in looks.js). */
const rankLevel = p => (stepAt(p) + 0.5) / 18;
/** The level of a muscle that has never been trained: above every rank's, and drawn as an outline. No level at all is one that's trained but has no rank. */
const NOT_CAST = 1;
const BEFORE_RANKS = [['Not trained yet', 'Only an outline, until its first set.', NOT_CAST], ['No rank yet', 'Trained, but no set the ranks can read.', 0]];
const liftSaid = l => setText(l.s, l.g.kind, false, false, eachHand(l.g.name));
/** How the machine behind a rank feels, and what that set counts as. */
const feelSaid = l => { const by = Math.round((Math.exp(l.feel) - 1) * 100), as = l.s.kg / Math.exp(l.feel); return Math.abs(by) < 3 ? 'Going by your other lifts, this machine feels about normal.' : `Going by your other lifts, this machine feels ${by > 0 ? 'light' : 'heavy'}, so ${kgText(l.s.kg)} on it counts as about ${kgText(Math.round(as))}.`; };
const bare = l => l.g.name.replace(/ \(.*\)$/, ''), l0 = r => r.lift.ask || r.odd === r.lift;
/** A muscle's rank: what set it, and what gets the next step. */
/** r: the rank, if there is one. fresh: the muscle has never been trained. */
function RankCard({r, fresh}) {
  if (!r) return html`<div class="card rkcard"><p class="grey">${fresh ? 'Not trained yet' : 'No rank yet'}. One working set with a weight, or of a bodyweight move, gives it ${fresh ? 'its first rank' : 'one'}.</p></div>`;
  const o = r.odd, nx = l0(r) ? null : nextRank(r), part = r.p * 3 - stepAt(r.p), l = r.lift, name = bare(l), at = x => whereSet(x.w, x.g.name, x.ask || x.s), spot = o === l ? null : at(l), oddAt = o && at(o);
  return html`<div class="card rkcard"><div class="rkhead"><span><b>${rankName(r.p)}</b><small>${name}, ${liftSaid(l.ask ? {...l, s: l.ask} : l)}${r.helps ? '. It only helps in this lift' : ''}</small></span></div>
    ${l.ask && html`<p class="hint">Counted as ${liftSaid(l)} for now, as it may have been logged as both together.</p><button class="blue tb" onClick=${() => openSheet('logged', {ex: l.g.name})}>Say how it was logged</button>`}
    ${o && html`<p class="hint">${o === l ? 'This set' : `${bare(o)}, ${liftSaid(o)},`} would be ${rankName(o.p)}, but that's far above ${o === l ? 'what one small lift can show' : 'your other lifts for this muscle'}, so it ${o === l ? "doesn't count in full" : "isn't counted"}. If it was typed wrong, you can fix it.</p>${oddAt && html`<button class="blue tb" onClick=${() => openSetAt(oddAt.id, oddAt.at)}>Open that set</button>`}`}
    ${nx && html`<div class="rkbar" role="img" aria-label=${`${Math.round(part * 100)}% of the way to ${nx.to}`}><i style=${`width:${Math.max(3, part * 100)}%`}/></div>
    <p><b class="sb">${nx.to}</b> at ${l.g.kind === 'b' ? `${nx.reps} reps${l.s.kg ? ` with ${kgText(l.s.kg)}` : ''}` : `${kgText(nx.kg)} × ${l.s.reps}`}${l.g.kind !== 'b' && nx.reps ? ` or ${kgText(l.s.kg)} × ${nx.reps}` : ''}</p>`}
    ${l.feel !== undefined && html`<p class="hint">${feelSaid(l)}</p>`}${r.rough && !l.ask && !isFree(l.g) && html`<p class="hint">A rough rank. The same number feels different on every machine, and it takes a few of your other lifts to tell a light machine from a strong muscle.</p>`}${spot && html`<button class="f lk rkset" onClick=${() => openSetAt(spot.id, spot.at)}><span class="l">See this set<small>${when(l.t)}. Fix or delete it if it's wrong</small></span><${Icon} n="next" s=${18}/></button>`}</div>`;
}
const upLine = ups => `${andList(ups.map(u => u.m))} ${ups.length > 1 ? 'are' : 'is'} now ${[...new Set(ups.map(u => rankName(u.to)))].join(' and ')}`;
/** The six materials and the two looks before them, on your own figure. One hidden canvas draws them all. */
function RankPics() {
  const refs = useRef([]);
  useEffect(() => {
    let gone = false, b = null; const c = document.createElement('canvas'); c.width = 330; c.height = 360;
    (async () => {
      const LB = await loadPerson(); b = await LB.create(c, {body: bodyKind(), palette: rankPalette(LB, CARD), both: false, preserve: true}); if (!b) return;
      b.setSize(1).setPose(LB.poses.flex(1, 1)); b.setTime(3.1); b.setCamera({az: 14, el: 4, fov: 20, target: [0, 1.42, 0], dist: 3.5});
      const all = [...RANKS.map((n, i) => rankLevel(i + 0.9)), ...BEFORE_RANKS.map(x => x[2])];
      for (let i = 0; i < all.length && !gone; i++) { b.setLevels(Object.fromEntries(GROUPS.map(g => [g, all[i]]))).draw(); const el = refs.current[i]; if (el) el.getContext('2d').drawImage(c, 0, 0); await new Promise(requestAnimationFrame); }
    })().catch(() => 0).then(() => { if (b) b.destroy(); });
    return () => { gone = true; };
  }, []);
  const pic = i => html`<canvas width="330" height="360" ref=${el => { refs.current[i] = el; }} aria-hidden="true"/>`;
  return html`<div class="rkpics">${RANKS.map((n, i) => html`<div key=${n}>${pic(i)}<b>${n}</b><small>${RANK_MEANS[i]}</small></div>`)}</div>
    <div class="rkpics two">${BEFORE_RANKS.map(([n, t], i) => html`<div key=${n}>${pic(RANKS.length + i)}<b>${n}</b><small>${t}</small></div>`)}</div>`;
}
function RanksHow() {
  return html`<${Sheet} title="How ranks work"><p class="lead" style="margin-top:4px">A rank compares your best recent set with published levels for someone of your weight and sex.</p>
    <${RankPics}/>
    <h2>What counts</h2><div class="card cues"><p><b>Light weight, high reps</b> Every rep counts, up to 30. A lateral raise of 8 kg × 22 counts about the same as 11 kg × 8.</p><p><b>Bodyweight</b> Pull-ups, dips and push-ups have their own levels, in reps. Added weight counts on top.</p><p><b>Each muscle</b> Your best lift for it sets the rank. A small lift, such as a lateral raise, can't make a muscle Platinum or Diamond until a bigger lift is within one rank.</p><p><b>Dumbbells</b> If older sets may hold both dumbbells added together, they count as that until you say how you logged them.</p><p><b>Machines</b> Some feel heavy, some light. The app works out which from your other lifts, so a light machine doesn't hand you a rank and a heavy one doesn't hold you back. Until it's sure, the rank is marked rough.</p><p><b>Going down</b> A bad day never lowers a rank. It only slips if you haven't matched it in 3 months.</p></div>
    <p class="hint">Three steps in each rank. Nobody else's numbers change yours.</p><//>`;
}

/* ---------- the muscles worked in one workout ---------- */
/** The first set already shows. Six sets is as bright as it gets. */
const workLevel = n => (n ? 0.3 + 0.7 * Math.min(1, n / 6) : 0);
const setsIn = w => (w ? muscleSets([w], 0, Infinity, findExercise) : {});
const workLevels = sets => Object.fromEntries(GROUPS.map(m => [m, workLevel(sets[m] || 0)]));
/** On a finished workout: what it worked, and any rank that went up. */
function WorkedMap({w, fresh}) {
  const sets = setsIn(w), before = tracked().filter(x => x.id !== w.id && x.start < w.start), ups = fresh ? rankUps(muscleRanks(before, w.end), muscleRanks([...before, w], w.end)) : [];
  if (!GROUPS.some(m => sets[m])) return null;
  return html`<div class="card" style="margin-top:12px"><${Guy} still split bg=${CARD} levels=${workLevels(sets)} label="Muscles worked in this workout" fallback=${html`<${BodyMap} level=${m => workLevel(sets[m] || 0)} label="Muscles worked in this workout"/>`}/>
    ${ups.map(u => html`<button class="f lk rkup" key=${u.m} onClick=${() => openSheet('muscles', {on: u.m})}><span class="l"><b class="sb">${u.m} is now ${rankName(u.to)}</b><small>Up from ${rankName(u.from)}</small></span><${Icon} n="next" s=${18}/></button>`)}</div>`;
}

/* ---------- after a set ----------
   Tick a set and the workout blurs behind your body, which goes from how it was before the set to how it is now. After the last set of an exercise it's
   everything that exercise did, and the names of its muscles fill towards what today's plan gives them. A tap anywhere hides it. The rest timer stays on
   top, and the question about the set moves in here with the set itself, so you can see and fix what you're rating. */
const BURST_HIT = 0.55, BURST_SECS = 4.2, BURST_TURN = 9; // seconds: when the change lands, when the picture comes to rest, and the slow turn after a whole exercise
/** of: the muscles that changed, most first. before and after: levels. whole: turn all the way round, so nothing's hidden. It stops drawing once at rest. */
async function runBurst(cv, {of, before, after, whole}, lit) {
  const LB = await loadPerson(); if (!cv.isConnected) return null;
  const b = await LB.create(cv, {body: bodyKind(), palette: paletteFor(LB, lookId(), PAGE), both: false, clear: true}); if (!b) return null;
  const home = BEHIND.includes(of[0]) ? 180 : 0, low = LOW.includes(of[0]), calm = calmly.matches, end = calm ? 1.4 : whole ? BURST_SECS + BURST_TURN : BURST_SECS; let id = 0, dead = false, t0 = 0, last = 0, hit = false;
  b.setSize(1); b.setShadow(false);
  const frame = now => {
    if (dead) return; if (!t0) t0 = now; const t = (now - t0) / 1000, a = t - BURST_HIT, k = glide(a / 0.7); if (t < end || !hit) id = requestAnimationFrame(frame);
    if (now - last < 24 && t < end) return; last = now;
    // one set may only move a level a little, so the muscles that changed flare white-hot as it moves. The colours either side are the true ones
    b.setLevels(Object.fromEntries(GROUPS.map(g => [g, (before[g] || 0) + ((after[g] || 0) - (before[g] || 0)) * k])));
    b.setPulse(Object.fromEntries(of.map((g, i) => { const d = a - Math.min(i, 3) * 0.14; return [g, calm || d < 0 ? 0 : glide(d / 0.14) * Math.exp(-Math.max(0, d - 0.14) * 1.9)]; })), 0.95);
    b.setPose(LB.poses.flex(calm ? 0 : t, calm ? 1 : glide((t - 0.1) / 0.6) * (0.55 + 0.45 * glide((end - t) / 0.6))));
    const ratio = cv.clientWidth / (cv.clientHeight || 1), full = 2.14 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 0.62 / ratio), out = calm ? 1 : glide((t - 1) / 1.3), y = low ? 0.7 : 1.3;
    b.setCamera({az: home - (calm ? 0 : 38 * (1 - glide(t / 1.5))) + (whole && !calm ? 360 * glide((t - 2.6) / (end - 2.6)) : 0), el: 3, fov: 20, target: [0, y + (1.02 - y) * out, 0], dist: full * (0.52 + 0.48 * out)});
    b.resize(Math.min(2, devicePixelRatio || 1)); b.setTime(calm ? 0 : t); b.draw(); if (a > 0 && !hit) { hit = true; lit(); }
  };
  id = requestAnimationFrame(frame); return () => { dead = true; cancelAnimationFrame(id); b.destroy(); };
}
/** Sets by muscle once everything still planned today is ticked. */
const plannedSets = () => setsIn({...activeAsDone(), blocks: active.blocks.map(b => ({...b, sets: b.sets.map((s, i) => { if (s.done) return s; const h = hintFor(b, i); return {...s, kg: h.kg || 20, reps: h.reps || 8, secs: h.secs || 30, done: 1}; })}))});
/** What ticking set s of block b did, or null if it trained nothing (a warm-up, say). */
function burstOf(b, s) {
  const now = activeAsDone(), whole = b.sets.every(x => x.done), without = keep => setsIn({...now, blocks: now.blocks.map(x => ({...x, sets: x.sets.filter(keep)})).filter(x => x.sets.length)});
  const had = without(x => x !== s), after = setsIn(now); if (!GROUPS.some(g => (after[g] || 0) > (had[g] || 0))) return null;
  const before = whole ? without(x => !b.sets.includes(x)) : had, of = GROUPS.filter(g => (after[g] || 0) > (before[g] || 0)).sort((x, y) => after[y] - (before[y] || 0) - after[x] + (before[x] || 0));
  return {id: b.id, si: b.sets.indexOf(s), at: Date.now(), whole, of, before, after, plan: whole ? plannedSets() : null, rest: restLeft() > 0};
}
let burstHide = null;
/** The back button hides it first. Says whether there was one. */
const hideBurst = () => { if (!burstHide) return false; burstHide(); return true; };
/** Watches for a set being ticked. */
function AfterSet() {
  const [show, setShow] = useState(null), seen = useRef(null), did = active.blocks.flatMap(b => b.sets.filter(s => s.done).map(s => [b, s])), key = did.map(([b, s]) => b.id + s.done).join();
  useEffect(() => {
    const was = seen.current; seen.current = new Set(did.map(([b, s]) => b.id + s.done)); if (!was) return;
    const fresh = did.filter(([b, s]) => !was.has(b.id + s.done) && Date.now() - s.done < 3000).pop();
    // a weight that looks like a slip has a question of its own on the page, so it isn't covered
    if (fresh && slip(...fresh) === null) setShow(burstOf(...fresh)); else if (show && !did.some(([b, s]) => b.id === show.id && b.sets.indexOf(s) === show.si)) setShow(null);
  }, [key]);
  return show && html`<${Burst} key=${show.at} show=${show} close=${() => setShow(null)}/>`;
}
/** Still fixing the weight or reps in it, so it stays. */
const typing = () => { const el = document.activeElement; return !!el && el.tagName === 'INPUT' && !!el.closest('.burst'); };
function Burst({show, close}) {
  const {id, si, whole, of, before, after, plan} = show, cv = useRef(null), [, tick] = useState(0), [land, setLand] = useState(false), [broken, setBroken] = useState(false), [asked, setAsked] = useState(null), bi = active.blocks.findIndex(b => b.id === id), b = active.blocks[bi], s = b && b.sets[si];
  useEffect(() => { burstHide = close; const key = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } }; window.addEventListener('keydown', key, true); return () => { burstHide = null; window.removeEventListener('keydown', key, true); }; }, []);
  useEffect(() => { let stop = null, gone = false; const flat = () => { if (!gone) { setBroken(true); setLand(true); } }; runBurst(cv.current, {of, before: workLevels(before), after: workLevels(after), whole}, () => setLand(true)).then(x => { if (gone) { if (x) x(); } else if (x) stop = x; else flat(); }, flat); return () => { gone = true; if (stop) stop(); }; }, []);
  // It goes by itself when the rest is over or skipped, or after a few seconds if there's no rest.
  useEffect(() => { const i = setInterval(() => { if (typing()) return; if (show.rest ? restLeft() <= 0 : Date.now() - show.at > (whole ? 9000 : 6000)) close(); else tick(n => n + 1); }, 500); return () => clearInterval(i); }, []);
  // Going on to another exercise puts it away too.
  const at = active.at && active.at.id, from = useRef(at); useEffect(() => { if (at !== from.current) close(); }, [at]);
  if (!s) return null;
  const kind = findExercise(b.ex).kind, answered = () => { setAsked(true); if (!whole) setTimeout(() => { if (!typing()) close(); }, 1100); }, rate = settings.rpe && canRate(kind, s) && (asked || !s.rpe), words = whole ? of.slice(0, 3) : [], [, , , c1, c2] = LOOKS[lookId()].key.split(' ');
  const said = `${whole ? 'Muscles trained' : 'Muscles worked'}: ${andList(of)}`;
  return html`<div class=${'burst' + (whole ? ' whole' : '') + (land ? ' land' : '')} role="dialog" aria-label=${said} onClick=${close}>
    ${broken ? html`<div class="flat"><${BodyMap} level=${g => workLevel(after[g] || 0)} label=${said}/></div>` : html`<canvas ref=${cv} role="img" aria-label=${said}/>`}
    ${words.length > 0 && html`<div class="words">${words.map((g, i) => { const n = plan[g] || after[g], part = v => `${Math.round(100 * Math.min(1, (v || 0) / n))}%`; return html`<p key=${g}><b style=${`--k:${part(land ? after[g] : before[g])};--a:${c1};--b:${c2};transition-delay:${i * 0.14}s`}>${g}</b><small>${plain(+(after[g]).toFixed(1))}/${plural(+n.toFixed(1), 'set')}</small></p>`; })}</div>`}
    ${(rate || (!asked && asksLeft(b, si))) && html`<div class="bq" onClick=${e => e.stopPropagation()}><${SetRow} b=${b} bi=${bi} s=${s} si=${si} kind=${kind}/>${rate ? html`<${Rate} s=${s} name=${setName(b.sets, si).name} reps=${true} pick=${rpe => { setSet(bi, si, {rpe}); answered(); }}/>` : html`<${AskLeft} s=${s} pick=${left => { setSet(bi, si, {left}); answered(); }}/>`}</div>`}
    <button class="hide" onClick=${close}>Tap anywhere to hide</button></div>`;
}

/* ---------- reaching a new rank ----------
   Ranks stay quiet everywhere else. A step inside a rank is one line on the finished workout. A whole new rank gets the screen to itself, once, and so
   does a new overall rank, last. */
const NEW_RANK = ups => ups.filter(u => Math.floor(u.to) > Math.floor(u.from)), BEHIND = ['Triceps', 'Lats', 'Upper back', 'Traps', 'Hamstrings', 'Glutes', 'Calves', 'Lower back'], LOW = ['Quads', 'Hamstrings', 'Glutes', 'Adductors', 'Calves'];
const HIT = 2.5; // seconds from the dark to the moment it lands
/** m is the muscle, or null when it's your overall rank: then the whole body heats, and sets in that one material.
 *  A bare graphite cast, the camera circling in. The muscle heats from red to white, he flexes, and it cools into its new material. Then the heat runs
 *  outwards, and every other muscle sets in its own. */
async function runRise(cv, {m, from, to, levels}, landed) {
  const LB = await loadPerson(), kind = bodyKind(), b = await LB.create(cv, {body: kind, palette: rankPalette(LB, PAGE), both: false}); if (!b) return null;
  let id = 0, dead = false, t0 = 0, hit = false; const home = BEHIND.includes(m) ? 180 : 0, low = LOW.includes(m), whole = !m, calm = calmly.matches;
  const high = {Traps: 1.5, Shoulders: 1.42, Chest: 1.32, 'Upper back': 1.35, Triceps: 1.25, Biceps: 1.25, Lats: 1.2, Forearms: 1.1, Core: 1.1, 'Lower back': 1.08, Glutes: 0.92, Adductors: 0.8, Quads: 0.7, Hamstrings: 0.7, Calves: 0.35}, wait = Object.fromEntries(GROUPS.map(g => [g, 0.55 + Math.abs(high[g] - high[m]) * 1.1]));
  b.setSize(1); b.setShadow(false);
  const frame = now => {
    if (dead) return; id = requestAnimationFrame(frame); if (!t0) t0 = now; const t = calm ? HIT + 6 : (now - t0) / 1000, after = t - HIT;
    const come = glide(t / (HIT + 0.35)), charge = glide((t - 0.5) / (HIT - 0.6)), l = {}, heat = {};
    for (const g of GROUPS) if (whole) { const d = after - Math.abs(high[g] - high.Chest) * 0.3; l[g] = d > 0 ? to : levels[g]; heat[g] = d > 0 ? Math.exp(-Math.max(0, d - 0.12) * 1.25) : charge * (0.72 + 0.28 * Math.abs(Math.sin(t * t * 3.2))); } else if (g !== m) { const d = after - wait[g]; l[g] = d > 0 && levels[g] ? levels[g] : 0; heat[g] = d > 0 ? Math.exp(-d * 2.1) * 0.8 : 0; }
    // while it heats it beats, faster and harder. Then it cools
    if (m) l[m] = after > 0 ? to : from; if (m) heat[m] = after > 0 ? Math.exp(-Math.max(0, after - 0.12) * 1.25) : charge * (0.72 + 0.28 * Math.abs(Math.sin(t * t * 3.2)));
    b.setLevels(l); b.setPulse(heat, 1); b.setPose(LB.poses.flex(calm ? 0 : Math.max(0, after), glide((t - HIT + 0.4) / 0.42)));
    const ratio = cv.clientWidth / (cv.clientHeight || 1), full = 2.14 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 0.92 / ratio), near = full * (whole ? 0.7 : low ? 0.55 : 0.42), kick = after > 0 ? Math.exp(-after * 7) * 0.05 : 0, out = glide((t - HIT + 0.35) / 0.9), y = low ? 0.62 : whole ? 1.12 : 1.32;
    b.setCamera({az: home - 150 * (1 - come) + (after > 1 && !calm ? 14 * Math.sin((after - 1) * 0.6) : 0), el: 3 + 9 * (1 - come), fov: 20, target: [0, y + ((low ? 0.9 : 1.02) - y) * out, 0], dist: (near + (full - near) * out) * (1 - kick)});
    b.resize(Math.min(2, devicePixelRatio || 1)); b.setTime(calm ? 0 : t); b.draw();
    if (after > 0 && !hit) { hit = true; landed(); }
  };
  id = requestAnimationFrame(frame); return () => { dead = true; cancelAnimationFrame(id); b.destroy(); };
}
/** The light behind the rank's name, from its material. The only place a rank has a colour of its own in words. */
const RANK_GLOW = ['150,120,105', '200,95,60', '190,205,230', '255,200,70', '150,205,255', '120,215,255'];
function RankUp({s: {ups}}) {
  const at = useRef(null), [n, setN] = useState(0), [land, setLand] = useState(false), u = ups[n], r = muscleRanks(tracked()), l = !u.all && r[u.m] && r[u.m].lift, rank = Math.floor(u.to);
  useEffect(() => {
    let stop = null, gone = false; setLand(false);
    runRise(at.current, {m: u.all ? null : u.m, from: rankLevel(u.from || 0), to: rankLevel(u.all ? u.to + 0.9 : u.to), levels: Object.fromEntries(GROUPS.map(g => [g, r[g] ? rankLevel(r[g].p) : 0]))}, () => { setLand(true); try { navigator.vibrate && navigator.vibrate([30, 60, 90]); } catch (e) { /* not on this device */ } }).then(x => { if (gone) { if (x) x(); } else if (x) stop = x; else setLand(true); }, () => setLand(true));
    return () => { gone = true; if (stop) stop(); };
  }, [n]);
  return html`<div class=${'sheet rise' + (land ? ' land' : '')} style=${`--glow:${RANK_GLOW[rank]}`}><canvas key=${n} ref=${at} aria-hidden="true"/><i class="wave"/><i class="wave two"/>
    <div class="says" role="status">${land && html`<p>${u.all ? 'Your overall rank' : u.m}</p><h1>${RANKS[rank]}</h1><small>${u.all ? `${RANK_MEANS[rank]} level across your whole body` : html`${RANK_MEANS[rank]} level for your size${l && Math.floor(r[u.m].p) === rank ? html`<br/>${l.g.name.replace(/ \(.*\)$/, '')}, ${liftSaid(l)}` : ''}`}</small>${u.all && EXTRA.icon && html`<button class="blue tb" onClick=${() => openSheet('icon')}>${settings.icon ? "It's on your app icon now" : 'Put it on your app icon'}</button>`}`}</div>
    <button class="btn main" onClick=${() => (n + 1 < ups.length ? setN(n + 1) : closeSheet())}>${n + 1 < ups.length ? 'Next' : 'Done'}</button></div>`;
}
