'use strict';
/* Me: today's numbers, a tile for each part of you, and one timeline of meals and workouts. Each number shows once here;
   the detail behind it is one tap away. */
const entriesOn = k => [...loadDay(k).meals.map(m => ({k, m, t: minutes(m.time)})), ...training.list.filter(w => dayKey(new Date(w.start)) === k).map(w => { const d = new Date(w.start); return {k, w, t: d.getHours() * 60 + d.getMinutes()}; })].sort((a, b) => b.t - a.t);

const Tile = ({to, name, big, small, tone, children}) => html`<button class="card tile" onClick=${() => openSheet(to)}><small>${name}</small>${children || html`<b>${big}</b><span class=${tone || 'grey'}>${small}</span>`}</button>`;
function Tiles() {
  const T = today(), week = fullDays(), goal = settings.goals.energy_kcal, avg = week.length ? week.reduce((s, k) => s + dayTotals(loadDay(k)).energy_kcal, 0) / week.length : null;
  // Measured against what those days asked for, training included. Under isn't a problem for someone losing weight.
  const mean = week.length ? meanGoals(week).energy_kcal : 0, z = goal && avg !== null && averageRange(goalRange('energy_kcal', mean), mean, settings.aim), off = avg === null || !z ? '' : z.low ? '' : avg > z.hi ? ', over' : avg < z.lo && !['lose', 'recomp'].includes(settings.aim) ? ', under' : '';
  const n = training.list.filter(w => isDone(w) && w.start > Date.now() - 7 * 86400000).length;
  const list = weighIns(weights()), kg = weekAverage(list, dayNo(T)) || (lastBody('kg') || {}).v, trend = kg ? weightStatus().trend : {}, d = body.days[T] || {};
  return html`<div class="tiles">
    <${Tile} to="food" name="Food" big=${avg === null ? 'No full days' : `${energy(avg)} ${energyUnit()}`} small=${avg === null ? 'Log a whole day to see an average' : `a day, ${plural(week.length, 'full day')} this week${off}`}/>
    <${Tile} to="training" name="Training" big=${plural(n, 'workout')} small="in the last 7 days"/>
    <${Tile} to="body" name="Body" big=${kg ? kilos(kg) : 'No weight yet'} small=${trend.ready ? `${signed(trend.perWeek)} a week` : d.at ? 'Checked in today' : 'Check in most mornings'}/>
    <${SleepTile}/></div>`;
}

/** The figure at the top of Me, coloured by the week's training. */
function Hero() {
  const by = muscleFacts(Date.now()).by, hit = GROUPS.filter(m => by[m].sets > 0).length, levels = Object.fromEntries(GROUPS.map(m => [m, setLevel(by[m]) || 0])), label = `${hit} of ${GROUPS.length} muscles trained this week`;
  return html`<section class="hero-me"><${Guy} levels=${levels} lively label=${label} tap=${m => openSheet('muscles', {on: m})} fallback=${html`<${BodyMap} level=${m => setLevel(by[m])} label=${label}/>`} foot=${doing => html`<button class="more blue" onClick=${() => openSheet('muscles')}>${doing || label}</button>`}/></section>`;
}

/** A goal under the floor that nobody has said a doctor or dietitian set. */
const LowGoalNote = () => { const g = settings.goals.energy_kcal; return g && g < myFloor() && settings.lowOk !== g ? html`<button class="card need pending" onClick=${() => openSheet('settings', {at: 'goals'})}><b>Your calorie goal is very low</b><small>Tap to check it</small></button>` : null; };
/** Once a week: how it's going, in a few sentences made by rules. */
const Going = () => html`${goingWords(goingFacts()).map(x => html`<p style="margin-top:6px">${x}</p>`)}`;
const GoingCard = () => (goingDue() ? html`<section class="card going" style="margin-bottom:14px"><b>How you're going</b><${Going}/><button class="blue tb" onClick=${() => saveSettings({goingSeen: today()})}>OK</button></section>` : null);
const GoingSection = () => html`<h2 style="margin-top:0">How you're going</h2><div class="card going" style="margin-bottom:14px"><${Going}/></div>`;
/** With nothing to read a photo, logging starts at the food list. */
const logFood = () => (aiReady() ? Native.go('camera') : openSheet('find'));
/** Anything still being worked out, or that didn't work, at the top where you land after sending it. */
function Pending() {
  const k = today(), meals = loadDay(k).meals.filter(x => x.status === 'working' || x.status === 'failed'), ideas = plan && dayKey(new Date(plan.at)) === k && plan.status !== 'done' ? plan : null;
  const picked = (drafts().new || {}).items;
  return html`${picked && html`<button class="card need pending" onClick=${() => openSheet('find', {photos: []})}><b>${plural(picked.length, 'food')} picked, not saved</b><small>${entryName(picked)}. Tap to save or clear</small></button>`}${meals.map(x => html`<button class="card need pending" key=${x.id} onClick=${() => openMeal(k, x.id)}><b>${x.status === 'working' ? html`<span class="spin"/>Working it out` : x.offline ? x.error : "Couldn't work that one out"}</b><small>${title(x)}${x.status !== 'failed' ? '' : !aiReady() ? '. Tap to pick it from the food list' : x.offline ? '. Tap to try now' : '. Tap to try again'}</small></button>`)}
    ${ideas && html`<button class="card need pending" onClick=${() => openSheet('plan')}><b>${ideas.status === 'working' ? html`<span class="spin"/>Finding ideas` : "Ideas didn't load"}</b><small>${ideas.status === 'working' ? 'They will show here' : `${ideas.error ? `${ideas.error.replace(/[.]$/, '')}. ` : ''}Open to try again`}</small></button>`}`;
}

/* ---------- the timeline ---------- */
function Swipe({ps, name, open}) {
  const [at, setAt] = useState(0);
  return ps.length > 0 && html`<div class="swipe" onScroll=${e => setAt(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
      ${ps.map((p, i) => html`<img key=${p} loading="lazy" src=${`photo/${p}`} alt=${i ? `${name}, photo ${i + 1}` : name} onClick=${open}/>`)}</div>
    ${ps.length > 1 && html`<div class="dots" aria-hidden="true">${ps.map((p, i) => html`<i class=${i === at ? 'on' : ''}/>`)}</div>`}`;
}
function Post({k, m}) {
  const ps = shots(m), open = () => openMeal(k, m.id), from = m.items ? [...new Set(m.items.map(i => (i.edited ? 'your numbers' : {label: 'the label', web: 'the web', estimate: 'an estimate', usda: 'USDA food data', manual: 'your numbers'}[i.source])))] : [];
  return html`<article class="post"><button class="posthead" onClick=${open}><strong>${title(m)}${m.status === 'working' && html`<span class="spin" role="status" aria-label="Working it out"/>`}</strong>
      <small>${clock(m.time)}${m.status === 'working' ? ', working it out' : from.length ? `, from ${from.join(' and ')}` : ''}</small>${m.items && m.items.length > 0 && html`<${MealStats} m=${m}/>`}
      ${(m.items || []).some(i => faults(i).length) && html`<p class="hint warn">A number here looks misread. Tap to check it.</p>`}
      ${m.error && html`<p class="fail">${!m.items && !aiReady() ? 'Not read. Tap to pick it from the food list.' : `${m.error.replace(/[.]$/, '')}.${m.items ? '' : ' Tap to retry.'}`}</p>`}</button>
    ${asksFat(m) && html`<${FatAsk} k=${k} m=${m}/>`}<${Swipe} ps=${ps} name=${title(m)} open=${open}/>
    ${m.items && summaryOf(m) && summaryOf(m) !== title(m) && html`<p class="cap">${summaryOf(m)}</p>`}</article>`;
}
/** The best set of an exercise. With help, that's the least of it. */
const topSet = b => { const score = x => (assisted(b.ex) ? (x.reps || 0) - (x.kg || 0) * 1000 : (x.kg || 0) * (x.reps || 1) + (x.reps || 0) + (x.secs || 0)); return b.sets.filter(x => x.type !== 'warmup' && x.reps !== 0).reduce((m, x) => (!m || score(x) > score(m) ? x : m), null); };
function WorkoutPost({w}) {
  const blocks = blocksOf(w), open = () => openSheet('workout', {id: w.id});
  return html`<article class="post"><button class="posthead" onClick=${open}><strong><${Icon} n=${w.sport ? 'timer' : 'lift'} s=${22}/>${workoutName(w)}</strong><small>${clock(hhmm(new Date(w.start)))}, ${workoutLine(w)}</small>
    ${blocks.length > 0 && html`<div class="lifts">${blocks.slice(0, 6).map(b => { const made = recordSet(b, w.records), s = made || topSet(b); return html`<p><span>${working(b.sets)} × ${b.ex}${made ? html`<em class="good">Record</em>` : ''}</span><span class="grey">${s ? setText(s, findExercise(b.ex).kind, assisted(b.ex), b.side) : ''}</span></p>`; })}${blocks.length > 6 && html`<p class="grey">and ${blocks.length - 6} more</p>`}</div>`}</button>
    <${Swipe} ps=${w.photos || []} name=${workoutName(w)} open=${open}/>${w.note && html`<p class="cap">${w.note}</p>`}</article>`;
}
function DayHead({k}) {
  const d = loadDay(k), on = isLogged(d), t = on && dayTotals(d), v = d.review, busy = v && v.status === 'working';
  // Today's totals are already at the top of the page.
  const line = k === today() ? '' : [on && `${energy(t.energy_kcal)} ${energyUnit()}`, on && `${grams(t.protein_g)} g protein`, (body.days[k] || {}).kg && kilos(body.days[k].kg)].filter(Boolean).join(', ');
  return html`<div class="dayhead"><div><b>${dayName(k)}</b>${line && html`<small>${line}</small>`}</div>${on && html`<button class="pill" disabled=${busy} onClick=${() => { if (!v || v.status === 'failed') review(k); openSheet('review', {k}); }}>${busy ? 'Reviewing' : v && v.verdict ? 'See review' : k === today() ? 'Review so far' : 'Review day'}</button>`}</div>`;
}
/** Every finished workout, newest first. */
function Past() {
  const [n, setN] = useState(30), list = [...training.list].reverse();
  return html`<${Sheet} title="Past workouts"><div style="height:8px"/>${list.slice(0, n).map(w => html`<button class="card rec" key=${w.id} onClick=${() => openSheet('workout', {id: w.id})}><b>${workoutName(w)}</b><small>${when(w.start)}, ${workoutLine(w)}</small></button>`)}
    ${!list.length && html`<p class="grey">No workouts yet.</p>`}${list.length > n && html`<button class="btn" onClick=${() => setN(n + 30)}>Show more</button>`}<//>`;
}
const FEED = {all: () => true, food: e => e.m, train: e => e.w, photos: e => (e.m ? e.m.photos : e.w.photos || []).length > 0};
function Timeline() {
  const [n, setN] = useState(12), show = ui.feed, posts = [], wk = new Set(training.list.map(w => dayKey(new Date(w.start))));
  let more = false;
  for (const k of [...new Set([...allDays(), ...wk])].sort().reverse()) {
    if (posts.length >= n) { more = true; break; }
    posts.push(...entriesOn(k).filter(FEED[show]));
  }
  useEffect(() => {
    const el = document.getElementById('more');
    if (!el) return;
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setN(n + 12); }, {rootMargin: '800px'});
    o.observe(el);
    return () => o.disconnect();
  }, [n, more, show]);
  const any = allDays().some(k => loadDay(k).meals.length) || training.list.length > 0, quiet = show === 'all' && !posts.some(p => p.k === today());
  return html`${any && html`<div class="scrollx" style="margin-top:20px;margin-bottom:4px"><${Pills} items=${[['all', 'All'], ['food', 'Meals'], ['train', 'Workouts'], ['photos', 'Photos']]} on=${show} pick=${feed => { setN(12); go({feed}); }}/></div>`}
    ${quiet && html`<div class="dayhead"><div><b>Today</b><small>Nothing logged yet</small></div></div><div class="two" style="margin:4px 0 14px"><button class="btn main" onClick=${logFood}>Log food</button><button class="btn" onClick=${() => Native.go('train')}>Train</button></div>`}
    ${!posts.length ? show !== 'all' && html`<p class="grey" style="margin-top:14px">${{food: 'No meals yet', train: 'No workouts yet', photos: 'No photos yet'}[show]}</p>`
      : show === 'photos' ? html`<div class="grid">${posts.map(({k, m, w}) => html`<button key=${(m || w).id} aria-label=${`${m ? title(m) : workoutName(w)}, ${dayName(k)}`} onClick=${() => (m ? openMeal(k, m.id) : openSheet('workout', {id: w.id}))}><img loading="lazy" src=${`thumb/${m ? shots(m)[0] : w.photos[0]}`} alt=""/></button>`)}</div>`
      : posts.map((p, i) => html`${(!i || posts[i - 1].k !== p.k) && html`<${DayHead} key=${p.k} k=${p.k}/>`}${p.m ? html`<${Post} key=${p.m.id} k=${p.k} m=${p.m}/>` : html`<${WorkoutPost} key=${p.w.id} w=${p.w}/>`}`)}
    ${more && html`<div id="more" style="height:1px"/>`}`;
}

function Me() {
  const now = new Date(), day = loadDay(today()), fresh = plan && dayKey(new Date(plan.at)) === today(), did = (body.days[today()] || {}).at;
  return html`<main><div class="top"><h1>Me<small>${now.toLocaleDateString(undefined, {weekday: 'long', day: 'numeric', month: 'long'})}</small></h1>
      <button class="round" aria-label="Ask about your data" onClick=${() => openSheet('ask')}><${Icon} n="spark"/></button><button class="round" aria-label="Settings" onClick=${() => openSheet('settings')}><${Icon} n="gear"/></button></div>
    <${Pending}/><${Undo}/><${LowFuel}/><${DidYou}/><${LowGoalNote}/><${GoingCard}/><${CarbNote}/>${settings.weight && !did && html`<${Morning}/>`}
    <${Hero}/><${Summary} t=${dayTotals(day)}/><${NeedsAi} dismiss/>
    ${fresh && plan.status === 'done' && html`<button class="more blue" onClick=${() => openSheet('plan')}>See your last ${plan.result.ideas.length} ideas</button>`}
    <${Tiles}/><${Timeline}/></main>`;
}
