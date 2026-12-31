'use strict';
/* The phone's home screen: Train, Eat and Sleep side by side. Swipe across or tap the pill to move between them, and scroll down for the detail behind each.
   The body, the radar and the night's line sit on a turning carousel, moved straight from the finger (place), so a swipe never waits for a redraw. */
const PAGES = [['train', 'Train', 'lift'], ['eat', 'Eat', 'fork'], ['sleep', 'Sleep', 'moon']];
/** The page to show for a tab the platform or an older version names. A laptop keeps its own pages (ui-wide.js). */
const pageOf = t => (WIDE.matches ? (['train', 'export'].includes(t) ? t : 'me') : t === 'me' ? 'eat' : PAGES.some(p => p[0] === t) ? t : 'train');
const homeTo = tab => go({tab, sheets: []});
const homeFace = {url: ''};
const Row = ({icon, name, about, value, go: act, tone}) => html`<button class="f lk" onClick=${act}>${icon && html`<span class="ri"><${Icon} n=${icon} s=${22}/></span>`}<span class="l">${name}${about && html`<small class=${tone || ''}>${about}</small>`}</span>${value && html`<span class="grey rv">${value}</span>`}<${Icon} n="next" s=${18}/></button>`;

/* ---------- one line at a time ----------
   Everything that used to be a card at the top of Me. Each belongs to a page and shows in one place, just above its main button, most urgent first. */
/** what to say, where a tap goes, and shut to put it away. dot marks the page's name in the pill when you're on another page. */
function noticesFor(page) {
  const T = today(), out = [], add = x => out.push(x), more = (id, title) => () => openSheet('note', {id, title});
  if (page === 'train') {
    const p = gear.pending[0]; if (p) add({b: p.status === 'working' ? 'Reading a sticker' : p.read ? `Check ${p.read.name}` : 'Finish adding a machine', s: p.status === 'working' ? 'This takes a few seconds' : 'Then it joins My exercises', go: () => openSheet('newgear', {id: p.id}), dot: p.status !== 'working', spin: p.status === 'working'});
    const w = toConfirm()[0]; if (w) add({b: `Did you ${w.sport.kind === 'match' ? 'play' : 'do it'}?`, s: `${w.title}, ${dayWord(dayKey(new Date(w.start)))}`, go: more('didyou', 'Did it happen?'), dot: true});
    if (settings.weight && !active && !(body.days[T] || {}).at && new Date().getHours() < 12) add({b: 'Morning check-in', s: 'Weight, energy and soreness', go: () => openSheet('checkin', {k: T})});
  }
  if (page === 'eat') {
    const wait = waitingMeals(), u = ui.undo, meals = loadDay(T).meals.filter(x => x.status === 'working' || x.status === 'failed'), bad = meals.find(x => x.status === 'failed' && !x.wait), busy = meals.filter(x => x.status === 'working'), picked = (drafts().new || {}).items, ideas = plan && dayKey(new Date(plan.at)) === T && plan.status !== 'done' ? plan : null, g = settings.goals.energy_kcal;
    if (u && loadDay(T).meals.some(m => m.id === u.id)) add({b: `Logged ${u.name}`, act: 'Undo', go: () => { removeMeal(T, u.id); go({undo: null}); }});
    if (bad) add({b: bad.offline ? bad.error : "Couldn't work that one out", s: `${title(bad)}. ${!aiReady() ? 'Tap to pick it from the food list' : bad.offline ? 'Tap to try now' : 'Tap to try again'}`, go: () => openMeal(T, bad.id), dot: true});
    if (wait.length && !aiReady()) add({b: wait.length > 1 ? `${wait.length} meals saved, not read yet` : 'Saved, not read yet', s: 'Add an AI service, or pick the foods yourself', go: () => openMeal(wait[0].k, wait[0].id), dot: true});
    if (busy.length) add({b: busy.length > 1 ? `Working out ${busy.length} meals` : 'Working it out', s: title(busy[0]), go: () => openMeal(T, busy[0].id), spin: true});
    if (ideas) add({b: ideas.status === 'working' ? 'Finding ideas' : "Ideas didn't load", s: ideas.status === 'working' ? 'They will show here' : 'Open to try again', go: () => openSheet('plan'), spin: ideas.status === 'working', dot: ideas.status !== 'working'});
    if (picked) add({b: `${plural(picked.length, 'food')} picked, not saved`, s: entryName(picked), go: () => openSheet('find', {photos: []}), dot: true});
    if (lowKind()) add({b: 'Eating much less than you need', s: 'Tap to read', go: more('lowfuel', 'Your food'), dot: true});
    if (g && g < myFloor() && settings.lowOk !== g) add({b: 'Your calorie goal is very low', s: 'Tap to check it', go: () => openSheet('settings', {at: 'goals'}), dot: true});
    if (!aiReady() && !settings.aiCardOff && !wait.length) add({b: 'Add an AI service', s: 'It reads food photos and sentences for you', go: () => openSheet('ai'), shut: () => saveSettings({aiCardOff: true})});
    if (goingDue()) add({b: "How you're going", s: 'Your week in a few sentences', go: more('going', 'Your week')});
    const c = bigSession(shift(T, 1)); if (c && c.planned) add({b: c.sport.kind === 'match' ? 'Match tomorrow' : 'Long session tomorrow', s: 'What to eat today', go: more('carbs', 'Before a big day')});
  }
  if (page === 'sleep') {
    const x = sleepSays(), at = alarmSet(); if (at && !recorderState().running) add({b: `Alarm set for ${alarmTime(at)}`, act: 'Turn off', go: () => { stopAlarm(); redraw(); notice('Alarm off'); }});
    if (x && ['lost', 'unfinished', 'missing', 'removed'].includes(x.st)) add({b: x.b, s: x.s, go: x.go, dot: x.st === 'lost'});
  }
  return out;
}
/** The longer cards, opened from their line. */
const NOTES = {lowfuel: LowFuel, didyou: DidYou, going: GoingCard, carbs: CarbNote};
function Note({s: {id, title: t}}) {
  const card = NOTES[id], shown = id === 'lowfuel' ? lowKind() : id === 'going' ? goingDue() : id === 'didyou' ? toConfirm()[0] : true;
  useEffect(() => { if (!shown) closeSheet(); }, [!shown]); // answered, so there's nothing left to read
  return html`<${Menu} title=${t}><${card}/><//>`;
}
/** The first notice, or what the page has to say when there is none. */
function Slot({page, children}) {
  const x = noticesFor(page)[0]; if (!x) return html`<div class="slot">${children}</div>`;
  return html`<div class="slot"><div class="slotrow" role="status"><button onClick=${x.go}>${x.spin && html`<span class="spin"/>`}<span><b>${x.b}</b>${x.s && html`<small>${x.s}</small>`}</span>${x.act ? html`<em>${x.act}</em>` : !x.shut && html`<${Icon} n="next" s=${18}/>`}</button>${x.shut && html`<button class="x" aria-label="Don't show this again" onClick=${x.shut}><${Icon} n="close" s=${18}/></button>`}</div></div>`;
}

/* ---------- train ---------- */
const lastNight = () => sleepLog.nights[today()];
/** Under your usual by an hour, or under six where there's no usual yet. */
function shortNight() { const n = lastNight(), l = nightKeys().slice(-15, -1).map(k => sleepLog.nights[k].h); if (!n) return false; return n.h < 6 || (l.length > 4 && n.h < l.reduce((a, b) => a + b, 0) / l.length - 1); }
const shortEx = n => n.replace(/ \(.*\)$/, '').toLowerCase();
const upFirst = s => s && s[0].toUpperCase() + s.slice(1);
const andList = l => (l.length < 2 ? l.join('') : `${l.slice(0, -1).join(', ')} and ${l[l.length - 1]}`);
/** One sentence about today, ending in the button under it. */
function trainSays() {
  if (active) return active.editing ? 'You have an edit open.' : active.past ? "You're adding a past workout." : `${active.title} is under way.`;
  const list = training.list, next = likelyNext(), did = list.filter(w => isDone(w) && dayKey(new Date(w.start)) === today()).pop();
  if (!list.length && !routines.list.length) return 'Get a first workout made for your gym, or log your own.';
  if (did) return `${workoutName(did)} is done, ${minutesOf(did)} minutes. Rest up, or add something else.`;
  if (shortNight()) return brain().trust ? 'Short night. Suggested weights allow for it.' : 'Short night. Go lighter if the first sets feel heavy.';
  return next && next.routine.id ? `Next in your routine is ${next.name}: ${andList(next.routine.blocks.slice(0, 3).map(b => shortEx(b.ex)))}.` : 'Start when you like. Your last weights are ready.';
}
const startTap = () => (active ? openLive() : openSheet('start'));
function TrainTop({swipes, on}) {
  const by = muscleFacts(Date.now()).by, hit = GROUPS.filter(m => by[m].sets > 0).length, [side, turn] = useState('front'), t = dayTotals(loadDay(today())), goal = dayGoals(today()).energy_kcal, n = lastNight(), label = `${hit} of ${GROUPS.length} muscle groups trained this week`;
  return {
    hero: html`<${Guy} side=${side} still=${!on} room=${[76, 80]} swipes=${swipes} lively levels=${Object.fromEntries(GROUPS.map(m => [m, setLevel(by[m]) || 0]))} label=${`${label}. Your ${side}`} tap=${m => openSheet('muscles', {on: m})} onFace=${url => { if (url) { homeFace.url = url; redraw(); } }}
        fallback=${html`<${BodyMap} level=${m => setLevel(by[m])} label=${label}/>`} foot=${doing => doing && html`<p class="doing">${doing}</p>`}/>`,
    over: html`<button class="hn tl" onClick=${() => openSheet('muscles')}><small>Trained</small><b>${hit} of ${GROUPS.length}</b><span>muscle groups this week</span></button>
      <button class="hn tr" onClick=${() => homeTo('eat')}><small>Ate</small><b>${energy(t.energy_kcal)}</b><span>${goal ? `of ${energy(goal)}, ${Math.round(t.energy_kcal / goal * 100)}%` : energyUnit()}</span></button>
      <button class="hn bl" onClick=${() => homeTo('sleep')}><small>Slept</small><b>${n ? shortHours(n) : '–'}</b><span>${n ? nightTimes(n).replace(/ ([ap]m) to (.*\1)$/, ' to $2') || nightFromText(n) : 'Nothing yet'}</span></button>
      <button class="hn br blue" onClick=${() => turn(side === 'front' ? 'back' : 'front')}><${Icon} n="flip" s=${18}/>${side === 'front' ? 'See back' : 'See front'}</button>`,
    act: html`<${Slot} page="train"><p>${trainSays()}</p><//><button class="btn main go" onClick=${startTap}><${Icon} n="lift" s=${22}/>${!active ? 'Start exercise' : active.editing ? 'Go back to your edit' : 'Resume workout'}</button>`,
  };
}
const shortHours = n => sleepText(guessed(n) ? near5(n.h * 60) / 60 : n.h).replace(/ min$/, '');
function TrainMore() {
  const past = training.list.slice(-3).reverse(), start = r => { startWorkout(r); openLive(); };
  return html`<h2>This week</h2>${training.list.length ? html`<${WeeksCard}/><${StrengthList}/>` : html`<div class="card"><p class="grey">Your workouts, records and strength show here once you've logged one.</p></div>`}
    <h2>Muscles</h2><${Later} high=${640}><${MuscleView}/><//>
    <${WeightCard}/><div class="two" style="margin-top:10px"><button class="btn" onClick=${() => openSheet('checkin', {k: today()})}>${(body.days[today()] || {}).at ? 'Edit check-in' : 'Check in'}</button><button class="btn" onClick=${() => openSheet('body')}>All body stats</button></div>
    <${FoodTraining}/>
    <h2>Past workouts</h2>${past.map(w => html`<button class="card rec" key=${w.id} onClick=${() => openSheet('workout', {id: w.id})}><b>${workoutName(w)}</b><small>${when(w.start)}, ${workoutLine(w)}</small></button>`)}${past.length ? html`<button class="more blue" onClick=${() => openSheet('past')}>All ${plural(training.list.length, 'workout')}</button>` : html`<p class="grey">None yet.</p>`}
    <div class="h2row"><h2>Routines</h2><button class="blue tb" onClick=${() => openSheet('routine')}>New</button></div><${RoutineList} start=${start}/>
    <h2>Set up</h2><div class="card tight"><${Row} icon="list" name="My exercises" about=${gear.list.length ? `${plural(gear.list.length, 'exercise')}${gear.gyms.length ? ` across ${plural(gear.gyms.length, 'gym')}` : ''}` : 'Add machines and exercises as you use them'} go=${() => openSheet('exercises')}/>
      <${Row} icon="list" name="Create a plan" about="Build it yourself or with AI" go=${() => openSheet('newplan')}/><${Row} icon="down" name="Import from Hevy or another app" go=${() => openSheet('import')}/><${Row} icon="gear" name="Training settings" go=${() => openSheet('setgroup', {id: 'training'})}/></div>`;
}
const RoutineList = ({start, skip}) => html`${routines.list.filter(r => r.id !== skip).map(r => html`<div class="card routine" key=${r.id}><button class="l" onClick=${() => openSheet('routine', {id: r.id})}><b>${r.name}</b><small>${r.blocks.map(b => b.ex.replace(/ \(.*\)$/, '')).join(', ')}</small></button><button class="pill on" aria-label=${`Start ${r.name}`} disabled=${!!active} onClick=${() => start(r)}>Start</button></div>`)}
    ${!routines.list.length && html`<p class="grey">A routine is a workout you repeat. Build your own, save one after a workout, or have one made for you.</p>`}`;
/** Everything that can be started, nearest first. */
function Start() {
  const next = !active && likelyNext(), rs = routines.list, start = r => { startWorkout(r); swapSheet('live'); };
  if (active) return html`<${Sheet} title="Start exercise"><p class="lead">${trainSays()} Finish it before starting another.</p><button class="btn main" onClick=${() => swapSheet('live')}>Go back to it</button><button class="btn" onClick=${() => swapSheet('sport')}>Log a sport, run or class</button><//>`;
  return html`<${Sheet} title="Start exercise">
    ${next && html`<button class="nextup" aria-label=${`Start ${next.name}`} onClick=${() => start(next.routine)}><span><small>${next.routine.id ? 'Next in your routine' : 'Do it again'}</small><b>${upFirst(next.name)}</b><small>${upFirst(andList(next.routine.blocks.slice(0, 3).map(b => shortEx(b.ex))))}</small></span><${Icon} n="next" s=${22}/></button>`}
    ${!next && !rs.length && !training.list.length && html`<button class="nextup" onClick=${() => swapSheet('starter')}><span><small>New to this?</small><b>A first workout</b><small>Pick what your gym has and get a short full-body session</small></span><${Icon} n="next" s=${22}/></button>`}
    ${rs.some(r => !next || r.id !== next.routine.id) && html`<h2>Your routines</h2><${RoutineList} start=${start} skip=${next && next.routine.id}/>`}
    <h2>${next || rs.length ? 'Something else' : 'Start with'}</h2><div class="card tight"><${Row} icon="plus" name="Start an empty workout" about="Add exercises as you go" go=${() => start(null)}/>
      <${Row} icon="timer" name="Log a sport, run or class" about="A match, training or cardio" go=${() => swapSheet('sport')}/><${Row} icon="cal" name="Add a past workout" about="One you already did" go=${() => swapSheet('logpast')}/>
      <${Row} icon="list" name="Create a plan" about="Build it yourself or with AI" go=${() => openSheet('newplan')}/></div><//>`;
}

/** A plan is the routines in the order you do them, so it can be built by hand one workout at a time, each saved as it's made. */
function NewPlan() {
  const l = routines.list, up = i => { const n = [...l]; [n[i - 1], n[i]] = [n[i], n[i - 1]]; saveRoutines(n); };
  return html`<${Sheet} title="Create a plan"><p class="grey" style="margin:4px 0 14px">A plan is the workouts you take turns doing, in order. After one, Lungebox offers you the next.</p>
    ${l.map((r, i) => html`<div class="card routine" key=${r.id}><button class="l" onClick=${() => openSheet('routine', {id: r.id})}><b>${i + 1}. ${r.name}</b><small>${r.blocks.map(b => shortEx(b.ex)).join(', ')}</small></button>${i > 0 && html`<button class="round" aria-label=${`Move ${r.name} up`} onClick=${() => up(i)}><${Icon} n="up" s=${20}/></button>`}</div>`)}
    <button class="btn main" onClick=${() => openSheet('routine')}>${l.length ? 'Add another workout' : 'Add the first workout'}</button>
    <h2>Or have it written</h2><div class="card tight"><${Row} icon="spark" name="Make it with AI" about="Say your goal and days, and it picks from My exercises" go=${() => openSheet('coach')}/></div><//>`;
}

/* ---------- eat ---------- */
/** The big number: what's left today, or the average over the range that's picked. */
function eatSays(x) {
  const u = energyUnit(), t = dayTotals(loadDay(today())), c = calNow(t);
  if (!x.live) { const cal = x.rows.find(r => r.n.k === 'energy_kcal'); return x.has && cal ? [energy(cal.avg), `${u} a day, over ${plural(x.days.length, 'full day')}`] : ['–', `No full days in the last ${x.len}`]; }
  if (!c || c.p.state === 'low') return [energy(t.energy_kcal), `${u} so far today`];
  if (c.p.state === 'in') return [energy(t.energy_kcal), `${u}, on target today`];
  if (c.p.state === 'over') return [energy(c.p.by), `${u} over today`];
  const gap = c.at === null ? null : c.at - t.energy_kcal, by = new Date().toLocaleTimeString(undefined, {hour: 'numeric', minute: '2-digit'}), near = c.goal * 0.1;
  return [energy(c.p.by), `${u} to go${gap === null ? '' : Math.abs(gap) <= near ? `, on pace for ${by}` : gap < 0 ? `, ahead for ${by}` : c.losing ? '' : `, ${gap < c.goal * 0.25 ? 'a little ' : ''}behind for ${by}`}`];
}
function EatTop() {
  const x = foodNumbers(), [big, small] = eatSays(x), again = repeats(new Date(), 3), goals = spokes(x.rows).length >= 3;
  return {
    head: html`<div class="hh"><b>${big}</b><span>${small}</span></div>`,
    hero: goals && (x.live || x.has) ? html`<${FoodRadar} x=${x}/>` : html`<div class="hempty"><${Icon} n="fork" s=${40}/><p>${goals ? 'Pick Today to see how the day is going.' : 'Set goals to see each day against them.'}</p>${!goals && html`<button class="pill on" onClick=${() => openSheet('you')}>Set my goals</button>`}</div>`,
    act: html`<${Slot} page="eat"/>${again.length ? html`<p class="sb repsh">Had it before? Tap to log</p><div class="reps">${again.map(({meal: m}) => html`<button key=${m.name} onClick=${() => go({undo: {id: logAgain(m), name: m.name}})}><i>${m.photos[0] ? html`<img src=${`thumb/${shots(m)[0]}`} alt=""/>` : html`<${Icon} n="fork" s=${24}/>`}</i><span>${m.name}</span></button>`)}</div>` : html`<p class="grey reps0">Meals you log show up here, ready to log again.</p>`}`,
  };
}
/** Today's meals, one line each, with anything that needs an answer under it. */
function MealsToday() {
  const k = today(), meals = [...loadDay(k).meals].sort((a, b) => minutes(b.time) - minutes(a.time));
  const v = loadDay(k).review, busy = v && v.status === 'working';
  return html`<div class="h2row"><h2>Meals today</h2>${meals.length > 0 && html`<button class="blue tb" disabled=${busy} onClick=${() => { if (!v || v.status === 'failed') review(k); openSheet('review', {k}); }}>${busy ? 'Reviewing' : v && v.verdict ? 'See review' : 'Review so far'}</button>`}</div>${meals.length ? html`<div class="card tight">${meals.map(m => html`<div class="mrow" key=${m.id}><button class="f lk" onClick=${() => openMeal(k, m.id)}>${shots(m)[0] ? html`<img class="mt" loading="lazy" src=${`thumb/${shots(m)[0]}`} alt=""/>` : html`<span class="mt"><${Icon} n="fork" s=${20}/></span>`}<span class="l">${title(m)}<small>${clock(m.time)}${m.status === 'working' ? ', working it out' : m.items ? `, ${grams(totals(m.items).protein_g)} g protein` : ''}</small>
      ${(m.items || []).some(i => faults(i).length) && html`<small class="warn">A number here looks misread. Tap to check it</small>`}${m.error && html`<small class="bad">${m.error}</small>`}</span>${m.status === 'working' ? html`<span class="spin"/>` : m.items && html`<span class="grey rv">${energy(totals(m.items).energy_kcal)} ${energyUnit()}</span>`}<${Icon} n="next" s=${18}/></button>${asksFat(m) && html`<${FatAsk} k=${k} m=${m}/>`}</div>`)}</div>` : html`<p class="grey">Nothing logged yet.</p>`}`;
}
function EatMore() {
  const day = loadDay(today()), done = plan && dayKey(new Date(plan.at)) === today() && plan.status === 'done', live = ui.range === 'today';
  return html`<${FoodPart} home mid=${html`${live && html`<section class="card notes"><${DayNotes} t=${dayTotals(day)}/><${DayDone}/>${settings.creatine > 0 && html`<${Creatine} day=${day}/>`}</section>`}<${MealsToday}/>`}/>
    <h2>More</h2><div class="card tight">${done && html`<${Row} icon="list" name=${`See your last ${plan.result.ideas.length} ideas`} go=${() => openSheet('plan')}/>`}<${Row} icon="spark" name="What should I eat?" about="Ideas from a photo of your fridge" go=${() => Native.ask()}/><${Row} icon="list" name="Earlier days" about="Every meal and workout, with photos" go=${() => openSheet('diary')}/><${Row} icon="timer" name="Your week" about="How big and small days even out" go=${() => openSheet('week')}/><${Row} icon="gear" name="Goals and food settings" go=${() => openSheet('setgroup', {id: 'food'})}/></div>`;
}
const Diary = () => html`<${Sheet} title="Earlier days"><${Timeline}/><//>`;

/* ---------- sleep ---------- */
function SleepTop() {
  const n = lastNight(), x = sleepSays(), rec = canRecord(), line = n && n.sound && n.sound.line, dull = n && n.sound && !line, st = recorderState();
  return {
    head: html`<button class="hh" onClick=${() => openNight()}><b>${n ? shortHours(n) : '–'}</b><span>${n ? `${nightTimes(n) ? `${guessed(n) ? 'About ' : ''}${nightTimes(n)}` : nightFromText(n)}${shortNight() ? ', short for you' : ''}` : 'No sleep recorded last night'}</span></button>`,
    hero: line ? html`<${StageLine} sound=${n.sound} still/>` : nightKeys().some(k => k > shift(today(), -7)) ? html`${dull && html`<button class="nostage" onClick=${() => openNight()}>No stages for last night. <em>See why</em></button>`}<${NightBars}/>` : html`<div class="hempty"><${Icon} n="moon" s=${40}/><p>${rec ? 'Light, deep and REM show here as one line, estimated from sound.' : 'Your nights show here once there is one.'}</p></div>`,
    act: html`<${Slot} page="sleep">${rec && settings.sleepMic && EXTRA.alarm && !st.running ? html`<div class="slotrow plain"><button onClick=${() => openSheet('bedtime')}><span>${alarmPlan()}</span><em>Change</em></button></div>` : html`<p>${st.running ? `Recording since ${clock(hhmm(new Date(st.start || Date.now())))}.` : rec ? 'Put your phone by your pillow and Lungebox listens. Sound is never saved.' : x && x.s ? `${x.s}.` : 'Add when you slept and woke.'}</p>`}<//>
      ${rec ? html`<button class="btn main go" onClick=${st.running ? openRecorder : startSleep}><${Icon} n="moon" s=${22}/>${st.running ? 'Open the night screen' : 'Start sleep'}</button>` : html`<button class="btn main go" onClick=${x && x.st === 'off' ? x.go : () => openNight()}><${Icon} n="moon" s=${22}/>${x && x.st === 'off' ? 'Set up sleep' : n ? 'Fix the times' : "Add last night's sleep"}</button>`}`,
  };
}
function SleepMore() {
  const n = lastNight(), line = n && n.sound && n.sound.line, sums = line && lineTotals(n.sound.line);
  return html`${line ? html`<div class="h2row"><h2>Stages</h2><button class="blue tb" onClick=${() => openNight()}>Open the night</button></div><div class="card tight">${BANDS.map(([c, name, hue]) => html`<div class="f"><span class="l"><b class="sb" style=${`color:${hue}`}>${name}</b></span><span>${stageText(sums[c] || 0)}</span></div>`)}</div><p class="hint">Estimated from sound, and often wrong for part of the night. Look at the pattern over weeks.</p><h2>Last 7 nights</h2><${NightBars}/>` : html`<h2>Last night</h2>${n && n.sound && html`<div class="card" style="margin-bottom:10px"><b>No stages</b><p class="grey" style="margin-top:4px">${WHY_NOT[n.sound.say] || WHY_NOT.noise}</p></div>`}<div class="card tight"><${Row} name=${n ? 'Fix the times' : 'Add when you slept'} about=${n ? nightLine(n) : 'It sharpens your suggested weights'} go=${() => openNight()}/></div>`}
    ${n && html`<h2>What it changed</h2><div class="card"><p>${!shortNight() ? "A normal night for you, so nothing changes today." : brain().trust ? "A shorter night than usual. Today's suggested weights allow for it, and your food goals stay the same." : 'A shorter night than usual. Your suggested weights and food goals stay the same, so go lighter if the first sets feel heavy.'}</p></div>`}
    <${SleepMonth}/><${UsualStages}/><${NightList}/><${SleepFrom}/><div class="card tight" style="margin-top:12px"><${Row} icon="gear" name="Sleep and alarm settings" go=${() => openSheet('setgroup', {id: 'sleep'})}/></div><${SleepHint}/>`;
}

/* ---------- the frame ---------- */
/** Keeps something heavy out of the page until it's nearly on screen. */
function Later({high, children}) {
  const [on, setOn] = useState(false), at = useRef(null);
  useEffect(() => { if (on) return; const o = new IntersectionObserver(e => { if (e.some(x => x.isIntersecting)) setOn(true); }, {rootMargin: '500px'}); o.observe(at.current); return () => o.disconnect(); }, [on]);
  return html`<div ref=${at} style=${on ? '' : `min-height:${high}px`}>${on && children}</div>`;
}
const MORE = [TrainMore, EatMore, SleepMore];
function Home() {
  const n = PAGES.findIndex(p => p[0] === pageOf(ui.tab)), root = useRef(null), sw = useRef({}), move = useRef({pos: n, x: null}), tops = [TrainTop({swipes: sw.current, on: n === 0}), EatTop(), SleepTop()], More = MORE[n], day = new Date().toLocaleDateString(undefined, {weekday: 'long'});
  const slide = (s, r) => { const far = Math.min(1, Math.abs(r)); s.style.transform = r ? `translateX(${(r * root.current.clientWidth * 0.4).toFixed(1)}px)` : ''; s.style.opacity = Math.max(0, 1 - far * 1.8).toFixed(3); s.style.visibility = far > 0.55 ? 'hidden' : 'visible'; };
  /** Puts everything where it belongs for a spot between the pages. 0 is Train, 1 Eat, 2 Sleep. */
  const place = (pos, glide) => {
    const el = root.current, m = move.current; if (!el) return; m.pos = pos;
    const W = el.clientWidth, at = m.page, fade = Math.min(1, window.scrollY / 90); el.classList.toggle('glide', !!glide); el.classList.toggle('far', window.scrollY > 40);
    el.querySelectorAll('.hero').forEach((h, k) => {
      const r = k - pos, a = Math.max(-1.7, Math.min(1.7, r)) * 1.05, x = Math.sin(a), near = Math.max(0, (Math.cos(a) - 0.2) / 0.8), o = Math.abs(r) > 1.6 ? 0 : (0.14 + 0.86 * Math.pow(near, 1.6)) * (k === at ? 1 : 1 - fade);
      h.style.transform = Math.abs(r) < 0.002 ? '' : `perspective(900px) translateX(${(x * W * 0.76).toFixed(1)}px) rotateY(${(x * -52).toFixed(1)}deg) scale(${(0.5 + 0.5 * near).toFixed(3)})`; h.style.opacity = o.toFixed(3); h.style.zIndex = Math.round(near * 10);
    });
    el.querySelectorAll('.pg').forEach((p, k) => p.querySelectorAll('.layer').forEach(l => slide(l, k - pos))); slide(el.querySelector('.below'), at - pos);
    el.querySelector('.thumb').style.transform = `translateX(${(Math.max(-0.15, Math.min(2.15, pos)) * 100).toFixed(1)}%)`;
  };
  useLayoutEffect(() => { const m = move.current, was = m.page, from = m.left === undefined ? m.pos : m.left; m.page = n; m.left = undefined; if (m.x !== null) return;
    const turned = was !== undefined && was !== n, low = root.current.querySelector('.below');
    // What's under the first screen is new, so it starts where that page was, on the side it comes from, and slides in with the rest.
    if (turned) { low.style.transition = 'none'; slide(low, n - from); low.offsetWidth; low.style.transition = ''; }
    place(n, turned); }, [n]);
  // The numbers at the body's feet sit just above whatever the bottom of the page is saying.
  useLayoutEffect(() => { root.current.style.setProperty('--act', `${root.current.querySelector('.p0 .act').offsetHeight + 10}px`); });
  useEffect(() => { const f = () => { if (move.current.x === null) place(move.current.pos, false); }; f(); window.addEventListener('scroll', f, {passive: true}); window.addEventListener('resize', f); return () => { window.removeEventListener('scroll', f); window.removeEventListener('resize', f); }; }, []);
  const leave = (to, m) => { m.x = null; if (to === n) place(n, true); else { m.left = m.pos; m.pos = to; go({tab: PAGES[to][0]}); } };
  // Anything that scrolls or drags sideways itself keeps its own drags.
  const down = e => { const m = move.current; m.moved = false; m.x = null; if (e.button || sheetOpen() || e.target.closest('.swipe,.scrollx,.dock,input,textarea,select,.guy canvas:not(.hero canvas)')) return; m.x = m.x0 = e.clientX; m.y0 = e.clientY; m.from = n; m.t = Date.now(); };
  const drag = e => { const m = move.current; if (m.x === null || m.x === undefined || sw.current.held) return; const d = e.clientX - m.x0; if (!m.moved) { if (Math.abs(d) < 10 || Math.abs(d) < Math.abs(e.clientY - m.y0)) return; m.moved = true; try { root.current.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } } m.x = e.clientX; let q = m.from - d / (root.current.clientWidth * 0.67); if (q < 0) q *= 0.25; if (q > 2) q = 2 + (q - 2) * 0.25; place(Math.max(m.from - 1, Math.min(m.from + 1, q)), false); };
  const up = e => { const m = move.current; if (m.x === null || m.x === undefined) return; const d = e.clientX - m.x0; if (!m.moved || e.type === 'pointercancel') { m.x = null; if (m.moved) place(n, true); return; } const quick = Math.abs(d) > 40 && Date.now() - m.t < 350; leave(Math.max(0, Math.min(2, quick || Math.abs(d) > root.current.clientWidth * 0.23 ? n - Math.sign(d) : n)), m); setTimeout(() => { m.moved = false; }, 60); };
  const guard = e => { if (move.current.moved) { e.preventDefault(); e.stopPropagation(); move.current.moved = false; } };
  return html`<main class="home" ref=${root} data-page=${PAGES[n][0]} onPointerDown=${down} onPointerMove=${drag} onPointerUp=${up} onPointerCancel=${up} onClickCapture=${guard}>
    <header><h1><span class="day">${day}</span><span class="pname" aria-hidden="true">${PAGES[n][1]}</span></h1><button class="round spark" aria-label="Ask about your data" onClick=${() => openSheet('ask')}><${Icon} n="spark"/></button><button class="round me" aria-label="You and settings" onClick=${() => openSheet('settings')}>${homeFace.url ? html`<img src=${homeFace.url} alt="" onError=${() => { homeFace.url = ''; redraw(); }}/>` : html`<${Icon} n="person"/>`}</button></header>
    <section class="first">${tops.map((t, k) => html`<div class=${`pg p${k}`} key=${k} aria-hidden=${k === n ? undefined : 'true'} inert=${k !== n}><div class="layer">${t.head}${t.over}</div><div class="hero">${t.hero}</div><div class="layer act">${t.act}</div></div>`)}</section>
    <section class="below"><${More} key=${n}/></section>
    <div class="dock"><nav class="pill3" aria-label="Pages"><i class="thumb"/>${PAGES.map(([id, name, icon], k) => html`<button key=${id} aria-current=${k === n ? 'page' : undefined} onClick=${() => (k === n ? window.scrollTo({top: 0, behavior: 'smooth'}) : homeTo(id))}><${Icon} n=${icon} s=${22}/>${name}${k !== n && noticesFor(id).some(x => x.dot) && html`<u role="img" aria-label="Something to check"/>`}</button>`)}</nav><button class="logf" onClick=${logFood}><${Icon} n="camera" s=${22}/>Log food</button></div></main>`;
}
