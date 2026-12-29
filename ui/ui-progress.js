'use strict';
/* Progress (food, training, body), the feed, and questions about your data. */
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
  return html`<svg class="plot" viewBox=${`0 0 ${W} ${H}`} role="img" aria-label=${`Percent of each goal, on a log scale. ${rows.map(r => `${r.n.name} ${pc(r.pct)}`).join(', ')}${live ? `. An even day would be at ${pc(frac)} by now` : ''}`}>
      ${[...rings, max].map(v => html`<polygon points=${bent(() => v)} style="stroke:#3a3a3c;stroke-width:1"/>`)}
      ${rows.map((r, i) => { const [x, y] = at(i, R); return html`<line x1=${cx} y1=${cy} x2=${x} y2=${y} style="stroke:#3a3a3c;stroke-width:1"/>`; })}
      ${was && html`<polygon points=${bent(i => prev[i].pct)} style="stroke:#98989f;stroke-width:1.5"/>`}
      <polygon points=${bent(i => rows[i].pct)} style="fill:#0a8cff;fill-opacity:.22;stroke:#0a8cff;stroke-width:2"/>
      <polygon points=${bent(() => 1)} style="stroke:#fff;stroke-width:2"/>
      ${live && frac > 0 && frac < 1 && html`<polygon points=${bent(() => frac)} style="stroke:#fff;stroke-width:2;stroke-dasharray:3 5"/>`}
      ${[...rings, 1].map(v => { const [x, y] = tag(v); return html`<text class=${`rg ${v === 1 ? 'one' : ''}`} x=${x} y=${y + 3.2} text-anchor="middle">${v * 100}</text>`; })}
      ${rows.map((r, i) => { const [x, y] = at(i, len(keep(r.pct))); return html`<circle cx=${x} cy=${y} r="4.5" style=${`fill:${over(r) ? '#ff9f0a' : '#0a8cff'};stroke:#1c1c1e;stroke-width:2`}/>`; })}
      ${rows.map((r, i) => { const [x, y] = at(i, R * 1.13), c = (x - cx) / R, anchor = c > 0.25 ? 'start' : c < -0.25 ? 'end' : 'middle', dy = y < cy - 60 ? -10 : y > cy + 60 ? 8 : 0;
        return html`<text x=${x} y=${y + dy} text-anchor=${anchor}>${SHORT[r.n.k] || r.n.name}<tspan x=${x} dy="16" class=${over(r) ? 'o' : 'v'}>${pc(r.pct)}</tspan></text>`; })}
    </svg><div class="legend"><span><i style="background:#0a8cff"/>${names[0]}</span><span><i style="background:#fff"/>${live ? '100% for the day' : '100% of goal'}</span>
      ${live && frac > 0 && frac < 1 && html`<span><i class="dash w"/>100% by now (${pc(frac)})</span>`}${was && html`<span><i style="background:#98989f"/>${names[1]}</span>`}</div>`;
}
function Trend({keys, n, goal}) {
  const data = keys.map(k => { const d = loadDay(k); return {k, on: isLogged(d), v: dayTotals(d)[n.k]}; });
  const full = data.filter(d => d.on && d.k !== today()), avg = full.length ? full.reduce((s, d) => s + d.v, 0) / full.length : null;
  const max = Math.max(goal ? goal * 1.15 : 0, ...data.map(d => d.v), 1), sel = data.find(d => d.k === ui.pick);
  const label = d => `${dayName(d.k)}${d.k === today() ? ' so far' : ''}`;
  return html`<p class="read">${sel ? html`<b>${sel.on ? amount(n, sel.v) : 'Not logged'}</b> <span class="grey">${label(sel)}</span>` : avg === null ? html`<span class="grey">No full days logged yet</span>` : html`<b>${amount(n, avg)}</b> <span class="grey">average on ${full.length} logged ${full.length === 1 ? 'day' : 'days'}</span>`}</p>
    <div class="trend" style=${`gap:${keys.length > 7 ? 2 : 8}px`}>${goal > 0 && html`<div class="goal" style=${`bottom:${goal / max * 100}%`}/>`}
      ${data.map(d => html`<button key=${d.k} aria-label=${`${label(d)}, ${d.on ? amount(n, d.v) : 'not logged'}`} aria-pressed=${d.k === ui.pick} onClick=${() => go({pick: ui.pick === d.k ? null : d.k})}>
        <i class=${(d.k === ui.pick ? 'pickd ' : '') + (d.on ? d.k === today() ? 'part' : '' : 'none')} style=${`height:${d.on ? Math.max(1.5, d.v / max * 100) : 1.5}%`}/></button>`)}</div>
    <div class="xs">${keys.length > 7 ? html`<span>${dayName(keys[0])}</span><span>${dayName(keys[keys.length - 1])}</span>` : keys.map(k => html`<span>${keyDate(k).toLocaleDateString(undefined, {weekday: 'short'})}</span>`)}</div>
    ${goal > 0 && html`<p class="hint">Dashed line: ${amount(n, goal)} goal. Tap a bar for that day.</p>`}`;
}

/** One list of goals doubles as the picker for the detail under it, so each number shows once. */
function FoodPart() {
  const [id, , len] = RANGES.find(r => r[0] === ui.range), now = new Date(), T = today(), y = shift(T, -1), live = id === 'today', get = ks => ks.map(loadDay).filter(isLogged);
  const days = live ? [loadDay(T)] : get(span(y, len)), prev = live ? [] : track(get(span(shift(y, -len), len)), settings), frac = live ? dayFraction(now, settings.start, settings.end) : null;
  const rows = track(days, live ? {...settings, goals: dayGoals(T)} : settings, frac), has = days.some(isLogged), n = NUTRIENTS.find(x => x.k === ui.metric), top = sources(days, n.k), out = findings(days, rows, amount, k => [0, 6].includes(keyDate(k).getDay()));
  const ks = span(T, live ? 7 : len), took = ks.map(k => creatineOf(loadDay(k)) > 0), run = streak(T, k => shift(k, -1), k => creatineOf(loadDay(k)) > 0), t = live ? dayTotals(days[0]) : null;
  const value = x => { const r = rows.find(r => r.n.k === x.k), v = r ? r.avg : live ? t[x.k] : days.reduce((s, d) => s + dayTotals(d)[x.k], 0) / (days.length || 1); return {r, v}; };
  return html`<${Pills} style="margin:0 0 16px" items=${RANGES} on=${id} pick=${range => go({range, pick: null})}/>
    ${!live && html`<p class="grey" style="margin-bottom:14px">${days.length} of the last ${len} full days logged. Today isn't counted until it's over.</p>`}
    ${!live && !has ? html`<div class="card empty"><p class="grey">Nothing logged in the last ${len} full days. Check back after your first full day.</p></div>` : html`
    <section class="card">${rows.length >= 3 ? html`<${Radar} rows=${rows} prev=${prev} frac=${frac} names=${[live ? 'Eaten so far' : `Last ${len} days`, `The ${len} days before`]}/><p class="hint">Outside the solid ring is over the goal. It's a log scale, so rings bunch up further out and lines bend. Orange marks where that matters.</p>`
      : html`<p class="grey">Set at least three goals to see them on a chart.</p><button class="btn" style="background:var(--raise);margin-top:12px" onClick=${() => openSheet('setup')}>Work out my goals</button>`}</section>
    ${out.length > 0 && html`<h2>What stands out</h2><div class="card">${out.map((x, i) => html`<p style=${i ? 'margin-top:10px' : ''}>${x}</p>`)}</div>`}
    <h2>${live ? 'Today so far' : 'Daily average'}</h2><div class="card tight">${NUTRIENTS.map(x => { const {r, v} = value(x), on = x.k === n.k; return html`<button class=${'f lk ' + (on ? 'on' : '')} aria-pressed=${on} key=${x.k} onClick=${() => go({metric: x.k, pick: null})}><span class="l">${x.name}<small>${amount(x, v)}${r ? `, ${{target: 'aim for', flex: 'around', reach: 'at least', limit: 'max'}[x.kind]} ${amount(x, r.goal)}` : ''}</small></span>${r && html`<span style="text-align:right">${Math.round(r.pct * 100)}%${!live && html`<small>on track ${r.hits} of ${r.days}</small>`}</span>`}</button>`; })}</div>
    <h2>${n.name}${live ? ' this week' : ''}</h2><div class="card"><${Trend} keys=${ks} n=${n} goal=${settings.goals[n.k] || 0}/>
      ${top.length > 0 && html`<h3 style="margin:18px 0 12px">${live ? "Today's biggest sources" : 'Biggest sources'}</h3><${HBars} rows=${top.map(x => ({name: x.name, v: x.v, text: `${Math.round(x.share * 100)}%`}))}/>`}</div>
    ${settings.creatine > 0 && html`<h2>Creatine</h2><div class="card"><p class="read"><b>${took.filter(Boolean).length} of ${ks.length} days</b> <span class="grey">${run > 1 ? `${run} in a row` : ''}</span></p>
      <div class="cal">${ks.map((k, i) => html`<span class=${took[i] ? 'on' : ''} role="img" aria-label=${`${dayName(k)}, ${took[i] ? 'taken' : 'not taken'}`}>${keyDate(k).getDate()}</span>`)}</div></div>`}`}`;
}

/* ---------- training ---------- */
const HEVY = 'In Hevy: Profile, Settings, Export & Import Data, Export Data, Export Workouts. Then pick that file here.';
function TrainPart() {
  const list = training.list, st = Native.health(), log = trainingLog(), pairs = log.filter(x => x.perf !== null && x.fuel), links = foodLinks(pairs), lifts = list.some(hasSets);
  const value = (f, v) => (f.k === 'carbs4' ? `${grams(v)} g` : f.k === 'kcal24' ? `${energy(v)} ${energyUnit()}` : mins(v)), foundLinks = links.filter(f => f.level === 'clear' || f.level === 'hint').sort((a, b) => a.chance - b.chance);
  const DAY7 = 7 * 86400000, now = Date.now(), weeks = [...Array(8)].map((_, i) => list.filter(w => w.start > now - (8 - i) * DAY7 && w.start <= now - (7 - i) * DAY7).length), most = Math.max(...weeks, 1);
  const top = allExercises().filter(e => e.used && e.used.n > 1 && e.kind === 'w').sort((a, b) => b.used.n - a.used.n).slice(0, 8).map(e => { const h = exerciseHistory(tracked(), e.name).filter(x => x.e1rm > 0), old = h.filter(x => x.t < now - 30 * 86400000).pop() || h[0], last = h[h.length - 1]; return last && {e, last, up: h.length > 1 && old !== last ? last.e1rm / old.e1rm - 1 : null}; }).filter(Boolean);
  return html`${!list.length ? html`<div class="card empty"><p class="grey">Log a workout, or bring in your history, and your progress shows here.</p><button class="btn main" style="margin-top:16px" onClick=${() => Native.go('train')}>Go to Train</button></div>` : html`
    <section class="card"><p class="read"><b>${weeks[7]}</b> <span class="grey">${weeks[7] === 1 ? 'workout' : 'workouts'} in the last 7 days</span></p><div class="weeks" role="img" aria-label=${`Workouts a week for 8 weeks: ${weeks.join(', ')}`}>${weeks.map((w, i) => html`<div><b>${w || ''}</b><i class=${i === 7 ? 'now' : ''} style=${`height:${Math.max(3, w / most * 72)}px`}/></div>`)}</div><div class="xs"><span>8 weeks ago</span><span>Now</span></div></section>
    <h2>Muscles</h2><${MuscleView}/>${top.length > 0 && html`<h2>Strength by exercise</h2><div class="card tight">${top.map(({e, last, up}) => html`<button class="f lk" key=${e.name} onClick=${() => openSheet('exercise', {name: e.name})}><span class="l">${e.name}<small>Est. 1-rep max ${kgText(Math.round(last.e1rm * 10) / 10)}</small></span>${up !== null && html`<span class=${up > 0.005 ? 'good' : 'grey'}>${up >= 0 ? '+' : '−'}${Math.abs(up * 100).toFixed(1)}%</span>`}<${Icon} n="next" s=${18}/></button>`)}</div><p class="hint">Change over about the last month.</p>`}`}
    <h2>Food and training</h2><section class="card">
    ${!lifts ? html`<p>${list.length ? 'Your phone only shares when you trained, not the weights. Log here or import from Hevy to see how each session went.' : 'See how what you eat lines up with how you train.'}</p>`
      : pairs.length < NEED ? html`<p>${pairs.length} of ${NEED} workouts needed to compare. Each one needs food logged in the day before it, and exercises you've done before.</p>`
      : foundLinks.length ? foundLinks.map(f => html`<p style="margin-bottom:12px"><b class="sb">${f.name}</b><br/>${f.level === 'clear' ? 'Clear pattern' : 'Possible pattern'}: around ${value(f, f.high.at)} you were ${perfText(f.high.perf)}, around ${value(f, f.low.at)} you were ${perfText(f.low.perf)}.</p>`)
      : html`<p>No pattern yet across ${pairs.length} workouts. Your food before training doesn't seem to change how it goes.</p>`}
    ${pairs.length >= NEED && html`<p class="hint">Each session is compared with your last three goes at the same exercises. A pattern isn't proof: sleep, stress and getting stronger all play a part.</p>`}</section>
    <h2>Bring in workouts</h2>${healthNote && html`<p class="hint warn">${healthNote}</p>`}${st === 'ask' && html`<button class="btn" onClick=${() => Native.healthAsk()}>Connect Health Connect</button>`}<button class="btn" onClick=${() => openSheet('import')}>Import from Hevy or another app</button>`;
}
const Stats = () => html`<main><div class="top"><h1>Progress</h1><button class="round" aria-label="Settings" onClick=${() => openSheet('settings')}><${Icon} n="gear"/></button></div>
  <button class="card askbar" onClick=${() => openSheet('ask')}><${Icon} n="spark" s=${20}/><span>Ask about your food, training or body</span></button>
  <${Seg} name="Section" items=${[['food', 'Food'], ['train', 'Training'], ['body', 'Body']]} on=${ui.part} pick=${part => go({part})}/>
  <div style="height:6px"/>${ui.part === 'food' ? html`<${FoodPart}/>` : ui.part === 'train' ? html`<${TrainPart}/>` : html`<${BodyPart}/>`}</main>`;

/* ---------- questions ---------- */
const STARTERS = ['Am I eating enough to gain muscle?', 'Which lifts have stalled?', 'Do I train better after more carbs?', 'What should I change this week?'];
function Ask() {
  const [q, setQ] = useState(''), busy = asks.list.some(a => a.status === 'working'), send1 = x => { setQ(''); askData(x); };
  useEffect(() => { window.onDictate = t => setQ(n => (n.trim() ? `${n.trim()} ${t}` : t)); return () => { window.onDictate = null; }; }, []);
  return html`<${Sheet} title="Ask about your data"><${NeedsAi}/><p class="grey" style="margin:4px 0 14px">Uses your last 6 weeks of food, workouts and check-ins.</p>
    <div class="dictate"><textarea class="text" aria-label="Question" placeholder="What do you want to know?" value=${q} onInput=${e => setQ(e.target.value)}/><button class="round" aria-label="Dictate a question" onClick=${() => Native.dictate()}><${Icon} n="mic"/></button></div>
    <button class="btn main" style="margin-top:10px" disabled=${!q.trim() || busy || !aiReady()} onClick=${() => send1(q.trim())}>${busy ? 'Working on it' : 'Ask'}</button>
    ${!asks.list.length && html`<h2>Try</h2>${STARTERS.map(x => html`<button class="btn lft" disabled=${busy || !aiReady()} onClick=${() => send1(x)}>${x}</button>`)}`}
    ${[...asks.list].reverse().map(a => html`<div class="card item qa" key=${a.id}><b class="sb">${a.q}</b>${a.status === 'working' ? html`<p class="grey" role="status" style="margin-top:8px">Going through your data</p>` : a.status === 'failed' ? html`<p class="fail">${a.error}</p>` : html`<p style="margin-top:8px">${a.answer}</p>${a.points.length > 0 && html`<ul>${a.points.map(p => html`<li>${p}</li>`)}</ul>`}${a.caution && html`<p class="hint">${a.caution}</p>`}`}
      ${a.status !== 'working' && html`<button class="more grey" onClick=${() => saveAsks(asks.list.filter(x => x.id !== a.id))}>Remove</button>`}</div>`)}<//>`;
}

/* ---------- feed: meals and workouts together ---------- */
function Post({k, m}) {
  const [at, setAt] = useState(0), ps = shots(m), from = m.items ? [...new Set(m.items.map(i => (i.edited ? 'your numbers' : {label: 'the label', web: 'the web', estimate: 'an estimate'}[i.source])))] : [];
  return html`<article class="post"><button class="posthead" onClick=${() => openMeal(k, m.id)}><strong>${title(m)}</strong>
      <small>${clock(m.time)}${from.length ? `, from ${from.join(' and ')}` : ''}</small>${m.items ? m.items.length > 0 && html`<${MealStats} m=${m}/>` : html`<p class=${m.status === 'working' ? 'grey' : 'fail'}>${m.status === 'working' ? 'Working it out' : 'Not read yet. Tap to retry.'}</p>`}</button>
    ${ps.length > 0 && html`<div class="swipe" onScroll=${e => setAt(Math.round(e.target.scrollLeft / e.target.clientWidth))}>
      ${ps.map((p, i) => html`<img key=${p} loading="lazy" src=${`photo/${p}`} alt=${i ? `Photo ${i + 1}` : title(m)} onClick=${() => openMeal(k, m.id)}/>`)}</div>`}
    ${ps.length > 1 && html`<div class="dots" aria-hidden="true">${ps.map((p, i) => html`<i class=${i === at ? 'on' : ''}/>`)}</div>`}
    ${m.items && summaryOf(m) && html`<p class="cap">${summaryOf(m)}</p>`}</article>`;
}

function WorkoutPost({w}) {
  const blocks = blocksOf(w), rec = [...new Set((w.records || []).map(r => r.ex))];
  return html`<article class="post"><button class="posthead" onClick=${() => openSheet('workout', {id: w.id})}><strong><${Icon} n="lift" s=${22}/>${workoutName(w)}</strong><small>${clock(hhmm(new Date(w.start)))}, ${workoutLine(w)}</small>
    ${blocks.length > 0 && html`<div class="lifts">${blocks.slice(0, 6).map(b => { const kind = findExercise(b.ex).kind, s = b.sets.filter(x => x.type !== 'warmup').reduce((m, x) => (!m || (x.kg || 0) * (x.reps || 1) + (x.reps || 0) + (x.secs || 0) > (m.kg || 0) * (m.reps || 1) + (m.reps || 0) + (m.secs || 0) ? x : m), null); return html`<p><span>${b.sets.length} × ${b.ex}${rec.includes(b.ex) ? html`<em class="good">Record</em>` : ''}</span><span class="grey">${s ? setText(s, kind) : ''}</span></p>`; })}${blocks.length > 6 && html`<p class="grey">and ${blocks.length - 6} more</p>`}</div>`}</button></article>`;
}
function Feed() {
  const [n, setN] = useState(12), show = ui.feed, posts = [], wk = {};
  let more = false;
  if (show === 'all' || show === 'train') for (const w of training.list) (wk[dayKey(new Date(w.start))] = wk[dayKey(new Date(w.start))] || []).push(w);
  for (const k of [...new Set([...allDays(), ...Object.keys(wk)])].sort().reverse()) {
    if (posts.length >= n) { more = true; break; }
    posts.push(...entriesOn(k).filter(e => (e.m ? show === 'all' || show === 'food' || (show === 'photos' && e.m.photos.length) : show === 'all' || show === 'train')));
  }
  useEffect(() => {
    const el = document.getElementById('more');
    if (!el) return;
    const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setN(n + 12); }, {rootMargin: '800px'});
    o.observe(el);
    return () => o.disconnect();
  }, [n, more, show]);
  return html`<main><div class="top"><h1>Feed</h1></div><${Pills} style="margin:4px 0 8px" items=${[['all', 'All'], ['food', 'Meals'], ['train', 'Workouts'], ['photos', 'Photos']]} on=${show} pick=${feed => { setN(12); go({feed}); }}/>
    ${!posts.length ? html`<div class="card empty" style="margin-top:12px"><p class="grey">${{all: 'Your meals and workouts will show up here', food: 'No meals yet', train: 'No workouts yet', photos: 'No meal photos yet'}[show]}</p></div>`
      : show === 'photos' ? html`<div class="grid">${posts.map(({k, m}) => html`<button key=${m.id} aria-label=${`${title(m)}, ${dayName(k)}`} onClick=${() => openMeal(k, m.id)}><img loading="lazy" src=${`thumb/${shots(m)[0]}`} alt=""/></button>`)}</div>`
      : posts.map((p, i) => { const first = !i || posts[i - 1].k !== p.k, d = first && loadDay(p.k), t = d && dayTotals(d), b = body.days[p.k] || {};
        return html`${first && html`<div class="dayhead" key=${p.k}><div><b>${dayName(p.k)}</b><small>${[isLogged(d) && `${energy(t.energy_kcal)} ${energyUnit()}`, isLogged(d) && `${grams(t.protein_g)} g protein`, b.kg && kilos(b.kg)].filter(Boolean).join(', ')}</small></div>${isLogged(d) && html`<button class="pill" onClick=${() => { if (!d.review || d.review.status === 'failed') review(p.k); openSheet('review', {k: p.k}); }}>${d.review && d.review.verdict ? 'See review' : 'Review day'}</button>`}</div>`}${p.m ? html`<${Post} key=${p.m.id} k=${p.k} m=${p.m}/>` : html`<${WorkoutPost} key=${p.w.id} w=${p.w}/>`}`; })}
    ${more && html`<div id="more" style="height:1px"/>`}</main>`;
}
