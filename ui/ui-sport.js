'use strict';
/* Sport and other sessions, and putting any session at the right time. */
const dateText = t => dayKey(new Date(t)), timeOfDay = t => hhmm(new Date(t));
const atTime = (date, time) => { const d = keyDate(date), [h, m] = time.split(':').map(Number); d.setHours(h, m, 0, 0); return d.getTime(); };
const MINS = [30, 45, 60, 75, 90, 120];
const effortName = id => (EFFORTS.find(e => e.id === id) || {}).name || '';

const Minutes = ({mins, set}) => html`<input id="wm" inputmode="numeric" placeholder="How long" value=${mins || ''} onInput=${e => set(null, Math.min(1440, Math.round(parse(e.target.value) || 0)))}/>`;
/** Date, start time and length. */
function WhenFields({start, mins, set, noMins}) {
  return html`<div class="card tight"><div class="f"><label for="wd">Date</label><input id="wd" class="when" type="date" value=${dateText(start)} onChange=${e => e.target.value && set(atTime(e.target.value, timeOfDay(start)), mins)}/></div>
    <div class="f"><label for="wt">Start time</label><input id="wt" class="when" type="time" value=${timeOfDay(start)} onChange=${e => e.target.value && set(atTime(dateText(start), e.target.value), mins)}/></div>
    ${!noMins && html`<div class="f"><label for="wm">Minutes</label><${Minutes} mins=${mins} set=${set}/></div>`}</div>`;
}

/** s.id to edit one. s.guess = {kind, name} starts a new one from something typed. */
function Sport({s}) {
  const old = training.list.find(w => w.id === s.id), p = profile || {};
  const [d, setD] = useState(() => (old ? {kind: old.sport.kind, effort: old.sport.effort, mins: minutesOf(old), start: old.start, name: old.sport.name || '', note: old.note || ''} : {kind: '', effort: '', mins: p.sportMins || 0, start: null, name: null, note: '', ...s.guess})), set = o => setD(x => ({...x, ...o}));
  const team = d.kind === 'match' || d.kind === 'field', named = team || d.kind === 'class' || d.kind === 'other', name = d.name ?? (team ? p.sportName || '' : '');
  // Until you say when, it has just finished.
  const likely = likelyStart(d.mins || 0), start = d.start ?? likely.start, ahead = start > Date.now(), ready = d.kind && d.effort && d.mins > 0;
  const phone = training.list.filter(w => w.from === 'phone' && dateText(w.start) === dateText(start));
  const save = () => { const id = saveSession({...d, id: s.id, start, name}), k = dateText(start), f = fuelFor(k); closeSheet(); notice(f.kcal && goalsOn(k).energy_kcal ? `Saved. +${energy(f.kcal)} ${energyUnit()} for ${f.what}` : ahead ? 'Saved as planned' : `Saved ${sportTitle(d.kind, name).toLowerCase()}`); };
  return html`<${Sheet} title=${old ? 'Edit session' : 'Log sport'} foot=${html`<button class="btn main" disabled=${!ready} onClick=${save}>${ahead ? 'Save as planned' : 'Save'}</button>`}>
    <h2 style="margin-top:8px">What</h2><${Pills} items=${SPORT_KINDS.map(k => [k.id, k.name])} on=${d.kind} pick=${kind => set({kind})}/>
    ${named && html`<input class="text" style="margin-top:12px" aria-label=${team ? 'Which sport' : 'Name'} placeholder=${team ? 'Which sport? e.g. Football' : 'Name (optional)'} value=${name} onInput=${e => set({name: e.target.value})}/>`}
    <h2>How long</h2><${Pills} items=${MINS.map(m => [m, `${m} min`])} on=${d.mins} pick=${mins => set({mins})}/><div class="card tight" style="margin-top:10px"><div class="f"><label for="wm">Or any number of minutes</label><${Minutes} mins=${d.mins} set=${(t, mins) => set({mins})}/></div></div>
    <h2>How hard</h2><${Pills} items=${EFFORTS.map(e => [e.id, e.name])} on=${d.effort} pick=${effort => set({effort})}/><p class="hint">Go by how you felt over the whole session.${d.effort ? ` ${effortName(d.effort)}: ${EFFORTS.find(e => e.id === d.effort).about.toLowerCase()}.` : ''}</p>
    <h2>When</h2>${d.start === null && html`<p class="hint" style="margin:-6px 0 10px">${likely.before ? `Set just before your ${workoutName(likely.before).toLowerCase()}, so the two don't overlap. Change it if it was after.` : 'Just now. Change it if it was earlier, or is still to come.'}</p>`}<${WhenFields} noMins start=${start} mins=${d.mins} set=${(t, mins) => set(t === null ? {mins} : {start: t})}/>
    ${!old && phone.length > 0 && html`<p class="hint">${EXTRA.health ? EXTRA.health.name() : 'Your phone'} saw a session that day. Tap it to use its time, and the two are kept as one.</p><${Pills} style="margin-top:8px" items=${phone.map(w => [w.id, `${clock(timeOfDay(w.start))}, ${minutesOf(w)} min`])} on=${d.phone} pick=${id => { const w = phone.find(x => x.id === id); set({phone: id, start: w.start, mins: minutesOf(w)}); }}/>`}
    <h2>Note</h2><textarea class="text" aria-label="Note" placeholder="Position, distance, anything sore" value=${d.note} onInput=${e => set({note: e.target.value})}/>
    ${old && html`<div style="margin-top:12px"><${Sure} text="Delete session" act=${() => { removeWorkout(s.id); closeSheet(2); }}/></div>`}<//>`;
}

/** A gym session from earlier: when and how long first, then the usual tracker. */
function LogPast() {
  const [d, setD] = useState({start: Date.now() - 86400000, mins: 60}), ok = d.mins > 0 && d.start + d.mins * 60000 <= Date.now();
  return html`<${Sheet} title="Add a past workout" foot=${html`<button class="btn main" disabled=${!ok || !!active} onClick=${() => { startPast(d.start, d.mins); swapSheet('live'); }}>Add the exercises</button>`}>
    <p class="grey" style="margin:4px 0 12px">Say when it was and how long it took, then add what you did.</p><${WhenFields} start=${d.start} mins=${d.mins} set=${(t, mins) => setD({start: t ?? d.start, mins})}/>
    ${active ? html`<p class="hint warn">Finish the workout you have open first.</p>` : !ok && d.mins > 0 && html`<p class="hint warn">That hasn't finished yet. Check the date and time.</p>`}
    <button class="btn" style="margin-top:16px" onClick=${() => swapSheet('sport')}>Log sport</button><//>`;
}
/** Change when a finished workout was, and how long it took. */
function Times({s: {id}}) {
  const w = training.list.find(x => x.id === id), [d, setD] = useState(() => w && {start: w.start, mins: minutesOf(w)});
  if (!w) return html`<${Sheet} title="Date and time"><p class="grey">This workout was deleted.</p><//>`;
  const save = () => { setTimes(id, d.start, d.mins); if (active && active.editing === id) saveActive({...active, start: d.start, last: d.start + d.mins * 60000}); closeSheet(); };
  return html`<${Sheet} title="Date and time" foot=${html`<button class="btn main" disabled=${!(d.mins > 0)} onClick=${save}>Save</button>`}>
    <p class="grey" style="margin:4px 0 12px">${workoutName(w)}</p><${WhenFields} start=${d.start} mins=${d.mins} set=${(t, mins) => setD({start: t ?? d.start, mins})}/><//>`;
}

/** Setup and You ask the same three things. */
function SportFields({p, set}) {
  return html`<h2>Do you play a sport or do other training?</h2><p class="hint" style="margin:-6px 0 10px">Sessions a week, matches included, not counting the gym.</p>
    <div class="pills" role="group" aria-label="Sport sessions a week">${[0, 1, 2, 3, 4, 5, 6, 7].map(x => html`<button class=${'pill num ' + ((p.sport || 0) === x ? 'on' : '')} aria-pressed=${(p.sport || 0) === x} onClick=${() => set({sport: x})}>${x}</button>`)}</div>
    ${p.sport > 0 && html`<h2>Usual minutes a session</h2><div class="pills" role="group" aria-label="Usual minutes">${MINS.map(m => html`<button class=${'pill ' + ((p.sportMins || 60) === m ? 'on' : '')} aria-pressed=${(p.sportMins || 60) === m} onClick=${() => set({sportMins: m})}>${m} min</button>`)}</div>
      <input class="text" style="margin-top:12px" aria-label="Your sport" placeholder="Which sport? e.g. Football (optional)" defaultValue=${p.sportName || ''} onChange=${e => set({sportName: e.target.value.trim()})}/>`}`;
}

/** Said once, then not again for four weeks. */
/** One calm message: what was seen, what to do, and after a longer run, who to see. */
function LowFuel() {
  const low = lowKind();
  if (!low) return null;
  const what = low.kind === 'hard' ? `${dayName(low.k)} was very low for a day with hard training.` : 'Several recent days were well under what your body needs.';
  return html`<div class="card warnc" role="status" style="margin-bottom:14px"><b>Eating much less than you need</b><p>${what} If you didn't log everything, ignore this. If that was all, ${low.kind === 'hard' ? 'add a meal and a snack around your next session' : 'add a meal or a snack each day'}.</p>
    <p>${low.kind === 'long' ? "This has gone on a while, so it's worth seeing a GP or sports dietitian." : 'If you feel run down, see a doctor or sports dietitian.'}</p><button class="blue tb" onClick=${() => saveSettings({lowFuelSeen: today()})}>OK</button></div>`;
}
/** Asked once, after a planned session's time has passed. */
function DidYou() {
  const w = toConfirm()[0];
  if (!w) return null;
  return html`<div class="card didyou" role="status"><b>Did you ${w.sport.kind === 'match' ? 'play' : 'do it'}?</b><p class="grey">${w.title}, ${dayWord(dayKey(new Date(w.start)))}. If so, how hard was it?</p>
    <div class="pills">${EFFORTS.map(e => html`<button class="pill" onClick=${() => confirmPlanned(w.id, e.id)}>${e.name}</button>`)}<button class="pill" onClick=${() => removeWorkout(w.id)}>No, remove it</button></div></div>`;
}
/** The day before a big one. */
function CarbNote() {
  const w = bigSession(shift(today(), 1)), kg = kgNow();
  if (!w || !w.planned) return null;
  const share = (profile || {}).sport > 0 && kg ? ` Team sport guidance for the day before and match day is about ${CARBS_PER_KG[0]} to ${CARBS_PER_KG[1]} g of carbs per kg, ${grams(Math.round(CARBS_PER_KG[0] * kg / 10) * 10)} to ${grams(Math.round(CARBS_PER_KG[1] * kg / 10) * 10)} g for you.` : '';
  return html`<div class="card carbs" style="margin-bottom:14px"><b>${w.sport.kind === 'match' ? 'Match tomorrow' : 'Long session tomorrow'}</b><p>Build today's meals around rice, pasta, bread, potato and fruit.${share}</p></div>`;
}
