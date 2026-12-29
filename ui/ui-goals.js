'use strict';
/* Training goal, rep ranges, and what to do next. */
const repsText = (lo, hi) => (lo === hi ? `${lo} reps` : `${lo} to ${hi} reps`);
const Sources = ({from}) => html`<p class="hint">Research: ${from.map(([t, u], i) => html`${i ? ', ' : ''}<a href=${u} target="_blank" rel="noopener noreferrer">${t}</a>`)}</p>`;
function TrainGoal() {
  const on = trainGoal();
  return html`<${Sheet} title="Training goal"><p class="grey" style="margin:4px 0 12px">Sets where rep ranges start and when you get a warning. They then adjust to how you train.</p>
    ${TRAIN_GOALS.map(g => html`<div class=${`card item goalc ${on.id === g.id ? 'on' : ''}`} key=${g.id}><button aria-pressed=${on.id === g.id} onClick=${() => setTrainGoal(g.id)}><span><b class="sb">${g.name}</b><small>${repsText(...g.pick)}${g.fast ? ', light and fast' : ''}</small></span>${on.id === g.id && html`<${Icon} n="check" s=${20}/>`}</button>${on.id === g.id && html`<p style="margin-top:10px">${g.about}</p><${Sources} from=${g.from}/>`}</div>`)}
    <p class="hint">Changing this starts your ranges again, except any you've fixed. General information for healthy adults, not medical advice.</p><//>`;
}
const HOW = {lock: 'Fixed by you.', routine: 'Set by this routine.', you: 'Set by you. It will still adjust if you train differently.', learned: 'Learned from how you train this exercise.', style: 'Started from similar exercises you do.', goal: 'The usual start for your goal. It adjusts as you log sets.', starter: 'Set for your first session.'};
const STYLE_NAMES = {2: ['heavier', 'lighter'], 3: ['heavier', 'middle', 'lighter']};
/** Change one exercise's rep range. s = {name, bi (its place in the workout, if any), to (reps it's drifting to, if any)}. */
function Reps({s}) {
  const g = gearOf(s.name), b = active && s.bi !== undefined ? active.blocks[s.bi] : null, now = rangeFor(s.name, b), [r, setR] = useState(s.to ? around(Math.log(s.to)) : [now.lo, now.hi]), [lock, setLock] = useState(now.how === 'lock');
  if (!g) return html`<${Sheet} title="Rep range"><p class="grey">This exercise isn't in your equipment.</p><//>`;
  const goal = trainGoal(), big = isBig(g), warn = offRangeFine(s.name, g.kind) ? '' : rangeNote(g, r[0], r[1], r[0] === now.lo && r[1] === now.hi ? now.how : 'you'), m = repStyle(), k = m.style(s.name), group = m.styles.length > 1 && k >= 0 ? m.styles[k].names.filter(n => n !== s.name) : [], step = (i, d) => { const x = [...r]; x[i] = Math.max(1, Math.min(60, x[i] + d)); if (i) x[0] = Math.min(x[0], x[1]); else x[1] = Math.max(x[0], x[1]); setR(x); };
  const stepper = (i, label) => html`<div class="f"><span class="l">${label}</span><span class="near"><button aria-label=${`Lower ${label.toLowerCase()}`} onClick=${() => step(i, -1)}>−</button><b>${r[i]}</b><button aria-label=${`Raise ${label.toLowerCase()}`} onClick=${() => step(i, 1)}>+</button></span></div>`, same = r[0] === now.lo && r[1] === now.hi && lock === (now.how === 'lock');
  return html`<${Sheet} title="Rep range"><p class="grey" style="margin-top:4px">${s.name}</p>
    <div class="card tight" style="margin-top:12px">${stepper(0, 'From')}${stepper(1, 'To')}<${Check} id="rlock" name="Keep it fixed" about="Otherwise it adjusts to how you train" on=${lock} set=${setLock}/></div>
    <${Pills} style="margin-top:10px" items=${[[4, 6], [6, 10], [8, 12], [12, 15], [15, 20]].map(x => [x.join(), x.join(' to ')])} on=${r.join()} pick=${v => setR(v.split(',').map(Number))}/>
    ${warn ? html`<div class="card warnc" role="status"><b>Outside the usual range for your goal</b><p>${warn}</p></div>` : offRangeFine(s.name, g.kind) ? html`<p class="hint">Any range that suits your plan works for this kind of exercise.</p>` : html`<p class="hint">Within what the research supports for your goal.</p>`}
    <button class="btn main" style="margin-top:14px" disabled=${same} onClick=${() => { setRange(s.name, r, lock); closeSheet(); }}>${warn ? 'Use it anyway' : 'Use this range'}</button>
    ${g.range && html`<button class="btn" onClick=${() => { setRange(s.name, null); closeSheet(); }}>Go back to automatic</button>`}
    <h2>Why this range</h2><div class="card"><p>${HOW[now.how]}${now.how !== 'lock' && now.how !== 'routine' ? (m.settled(s.name) ? ' It has settled, so it now moves slowly unless you change how you train.' : now.how === 'learned' || now.how === 'you' ? ' Still learning, so it can move quickly.' : '') : ''}</p>
      ${group.length > 0 && html`<p class="grey" style="margin-top:8px">One of your ${STYLE_NAMES[m.styles.length][k]} exercises, with ${group.slice(0, 3).join(', ')}${group.length > 3 ? ` and ${group.length - 3} more` : ''}.</p>`}</div>
    <h2>${goal.name}</h2><div class="card"><p>${goal.about}</p><${Sources} from=${goal.from}/></div><button class="btn" style="margin-top:10px" onClick=${() => openSheet('traingoal')}>Change my goal</button><//>`;
}
/** The rep range under an exercise in a workout. It speaks up when the weight changes or doesn't fit. */
function RangeRow({b, bi, adv}) {
  if (!modelled(gearOf(b.ex)) || active.editing) return null;
  const r = rangeFor(b.ex, b), off = offRange(b), moved = adv && adv.was && !adv.same && !adv.fast, side = b.side ? ' each side' : '', warn = r.how !== 'routine' && !offRangeFine(b.ex, gearOf(b.ex).kind) && rangeNote(gearOf(b.ex), r.lo, r.hi, r.how), open = to => openSheet('reps', {name: b.ex, bi, to});
  return off ? html`<div class="rr off"><p>${plural(off, 'rep')} at that weight is outside your ${r.lo} to ${r.hi}.</p><button onClick=${() => open(off)}>Change rep range?</button></div>`
    : html`<div class="rr"><button onClick=${() => open()}>${moved ? `${repsText(r.lo, r.hi)}${side}. Change rep range?` : repsText(r.lo, r.hi) + side}</button>${warn && html`<span class="grey">Outside the usual range for your goal</span>`}</div>`;
}

/* ---------- a first session ---------- */
/** Tick what the gym has and get a short full-body session. No AI and nothing set up first. */
function Starter() {
  const [on, setOn] = useState([]), turn = id => setOn(on.includes(id) ? on.filter(x => x !== id) : [...on, id]), names = starterPlan(on);
  const start = () => { startStarter(on); go({sheets: [{kind: 'live', key: uid()}]}); };
  return html`<${Sheet} title="First session" foot=${html`<button class="btn main" onClick=${start}>${active ? 'Add to workout' : 'Start session'}</button>`}>
    <p class="grey" style="margin:4px 0 12px">Tick what your gym has. Not sure? Look for the names on the machines.</p>
    <div class="card tight">${[...STARTER.map(x => [x[0], x[1]]), ['dumbbells', 'Dumbbells']].map(([id, name]) => html`<${Check} id=${`st-${id}`} key=${id} name=${name} on=${on.includes(id)} set=${() => turn(id)}/>`)}</div>
    <h2>Your session</h2><div class="card">${names.map(n => html`<p class="ds2">${n}</p>`)}<p class="hint">2 sets of each, 8 to 12 reps. Start light. After a set it asks how many more you could have done, and adjusts.</p></div><//>`;
}

/* ---------- what next ---------- */
function Next() {
  const [min, setMin] = useState(null), [skip, setSkip] = useState([]);
  if (!active || active.editing) return html`<${Sheet} title="What next?"><p class="grey">Start a workout first.</p><//>`;
  const p = planNext(min), use = p.items.filter(i => !skip.includes(i.name)), add = () => { addNext(use); closeSheet(); notice(`Added ${plural(use.length, 'exercise')}`); };
  return html`<${Sheet} title="What next?" foot=${use.length > 0 && html`<button class="btn main" onClick=${add}>Add ${use.length === p.items.length ? (use.length === 1 ? 'it' : `all ${use.length}`) : plural(use.length, 'exercise')}</button>`}>
    <p class="grey" style="margin:4px 0 10px">${p.focus.length ? `Today looks like ${p.focus.map(f => FAMILY_NAME[f]).join(' and ')}. ` : ''}${min === null ? `About ${plural(p.minutes, 'minute')} left, going by your usual session.` : ''}</p>
    <${Pills} items=${[[null, 'Usual'], ...[15, 30, 45, 60, 90].map(x => [x, `${x} min`])]} on=${min} pick=${setMin}/>
    ${p.finish.length > 0 && html`<h2>Finish first</h2><div class="card tight">${p.finish.map(f => html`<div class="f"><span class="l">${f.name}</span><span class="grey">${plural(f.sets, 'set')} left</span></div>`)}</div>`}
    ${p.items.length > 0 && html`<h2>Then</h2><div class="card tight">${p.items.map((i, k) => { const on = !skip.includes(i.name), r = rangeFor(i.name); return html`<div class="f nx" key=${i.name}><label for=${`nx${k}`}>${i.name}<small>${i.sets} sets of ${repsText(r.lo, r.hi)}, about ${i.mins} min</small><small>${i.why}</small></label><input id=${`nx${k}`} type="checkbox" checked=${on} onChange=${() => setSkip(on ? [...skip, i.name] : skip.filter(n => n !== i.name))}/></div>`; })}</div>`}
    ${!p.items.length && html`<div class="card" style="margin-top:14px"><p>${!gear.list.length ? 'This picks from your equipment, and there is none yet. Pick what your gym has, or add your own.' : p.minutes < 6 && min === null ? "You're about at your usual length. Finish up, or pick how much time you have." : "Nothing worth adding. The muscles you can train here have had enough, or were trained yesterday."}</p></div>`}
    ${!gear.list.length && html`<button class="btn main" style="margin-top:12px" onClick=${() => swapSheet('starter')}>First time? Start here</button><button class="btn" onClick=${() => swapSheet('exercises', {live: true, pick: names => saveActive({...active, blocks: [...active.blocks, ...names.map(n => newBlock(n))]})})}>Add equipment</button>`}
    ${p.gaps.length > 0 && html`<p class="hint">Nothing in your equipment here trains ${p.gaps.map(x => x.toLowerCase()).join(' or ')}. Add something that does, and it can be included.</p>`}
    <p class="hint">Picked from your equipment by which muscles are short of 10 sets this week, what you've done today, and what you usually do together.</p><//>`;
}
