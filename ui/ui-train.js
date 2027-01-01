'use strict';
/* The workout tracker: routines, the live workout, exercises and finished workouts. */
const TYPE_MARK = {normal: '', warmup: 'W', drop: 'D', failure: 'F'};
/** Ticks on its own, so the rest of the screen isn't redrawn while you type. */
function Clock({get}) { const [, t] = useState(0); useEffect(() => { const i = setInterval(() => t(n => n + 1), 500); return () => clearInterval(i); }, []); return html`${get()}`; }
const elapsed = a => { const s = Math.max(0, Math.floor((Date.now() - a.start) / 1000)); return s >= 3600 ? `${Math.floor(s / 3600)}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : mmss(s); };
const restLeft = () => (active && active.restUntil ? Math.ceil((active.restUntil - Date.now()) / 1000) : 0);

/** Stays in view on every tab while a workout is running. */
// The laptop's Train page has its own Resume button.
const LiveBar = () => (!active || sheetOpen() || (WIDE.matches && ui.tab === 'train') ? null : html`<button class="livebar" onClick=${openLive}><${Icon} n="lift" s=${22}/><span><b>${active.editing ? 'Editing a workout' : active.past ? 'Adding a past workout' : active.title}</b>${!active.editing && !active.past && html`<small><${Clock} get=${() => (restLeft() > 0 ? `Rest ${mmss(restLeft())}` : elapsed(active))}/></small>`}</span><em>${active.editing ? 'Open' : 'Resume'}</em></button>`);

const doneSets = w => blocksOf(w).reduce((n, b) => n + working(b.sets), 0);
const lifted = w => `${Math.round(settings.lb ? volume(w) * 2.20462 : volume(w)).toLocaleString()} ${liftUnit()}`;
const workoutLine = w => [w.start > Date.now() && 'Planned', `${Math.round((w.end - w.start) / 60000)} min`, w.sport && effortName(w.sport.effort).toLowerCase(), hasSets(w) && plural(doneSets(w), 'set'), volume(w) > 0 && lifted(w)].filter(Boolean).join(', ');
const workoutName = w => w.title || w.type.replace(/_/g, ' ');

/* ---------- live workout ---------- */
const plain = v => (v === null || v === undefined ? '' : String(v)), timeText = v => (v || v === 0 ? mmss(v) : '');
/* What can be typed into a set. Each gives a number, or NaN for anything it can't be sure of. A typed 0 is a number: the set was missed. */
const readNumber = v => (/^(\d+([.,]\d*)?|[.,]\d+)$/.test(v.trim()) ? parse(v.trim()) : NaN);
const whole = v => (/^\d+$/.test(v.trim()) ? +v : NaN);
/** Seconds from 1h, 1h30, 90m, 45s, 1:30 or 1:02:03. A bare number is minutes for cardio and seconds for holds. */
function readTime(v, min) {
  const t = v.toLowerCase().replace(/\s+/g, '');
  let m;
  // A phone's number pad has no colon, so 1.30 is a minute and a half.
  if ((m = /^(\d+)[:.]([0-5]\d)$/.exec(t))) return +m[1] * 60 + +m[2];
  if ((m = /^(\d+):([0-5]\d):([0-5]\d)$/.exec(t))) return +m[1] * 3600 + +m[2] * 60 + +m[3];
  if (/^(\d+([.,]\d+)?|[.,]\d+)$/.test(t)) return Math.round(parse(t) * (min ? 60 : 1));
  if ((m = /^(\d+)h(?:(\d{1,2})(?:m(?:in)?)?(?:(\d{1,2})s)?)?$/.exec(t))) return +m[1] * 3600 + (+m[2] || 0) * 60 + (+m[3] || 0);
  if ((m = /^(\d+)m(?:in)?(?:(\d{1,2})s?)?$/.exec(t))) return +m[1] * 60 + (+m[2] || 0);
  return (m = /^(\d+)s(?:ec)?$/.exec(t)) ? +m[1] : NaN;
}
const TYPO = {kg: 'Type a number, like 62.5.', km: 'Type a number, like 2.5.', reps: 'Type a whole number, like 8.', secs: 'Type a time like 45s, 1:30 or 1h30.'};
const inMinutes = ex => ex.kind === 'd' || ex.muscle === 'Cardio' || /^(stretching|warm up)$/i.test(ex.name);
let lastTick = {at: 0, key: ''};
/** A box in the set table. What's typed counts at once, so the Log button always says what it will log. The text is only
 *  rewritten when the set holds something other than what the box says. */
function SetBox({value, show, read, wrong, hold, label, w, typed}) {
  const box = useRef(null);
  useLayoutEffect(() => {
    const el = box.current, t = el.value.trim();
    if (wrong !== undefined) { if (el.value !== wrong) el.value = wrong; } else if (!Object.is(t ? read(t) : null, value ?? null)) el.value = show(value);
  });
  return html`<input ref=${box} class=${w + (wrong !== undefined ? ' wrong' : '')} aria-invalid=${wrong !== undefined} aria-label=${label} inputmode="decimal" placeholder=${hold} onFocus=${e => e.target.select()} onInput=${e => typed(e.target.value, false)} onChange=${e => typed(e.target.value, true)}/>`;
}
/** RPE for one set, all in view, so rating it is one tap. What each number means shows as you tap through them. */
function Rate({s, name, reps, pick}) {
  const fits = !s.rpe && s.seen && s.seen.rpe; // only an outline: how hard it was is yours to say
  return html`<div class="left rate"><p role="status">${s.rpe ? html`<b>RPE ${s.rpe}.</b> ${reps ? rpeTip(s.rpe) : ''}` : fits ? html`How hard was ${name}? You slowed a lot, so <b>likely 9 or more</b>.` : `How hard was ${name}?`}</p><div>${[6, 6.5, 7, 7.5, 8, 8.5, 9, 9.5, 10].map(v => html`<button aria-label=${`RPE ${v}`} class=${fits && fits.includes(v) ? 'likely' : ''} aria-pressed=${s.rpe === v} onClick=${() => pick(s.rpe === v ? null : v)}>${v}</button>`)}</div></div>`;
}
const AskLeft = ({pick, s}) => html`<div class="left"><p>How many more could you have done?${s && s.seen && s.seen.rpe ? html` You slowed a lot, so <b>likely 0 or 1</b>.` : ''}</p><div>${[0, 1, 2, 3, 5, 8, 12].map(n => html`<button class=${n < 2 && s && s.seen && s.seen.rpe ? 'likely' : ''} onClick=${() => pick(n)}>${n === 12 ? '12+' : n}</button>`)}</div></div>`;
/** Whether a set can be rated: a working set that was lifted for reps, with no reps left already said. */
const canRate = (kind, s) => (kind === 'w' || kind === 'b') && s.type === 'normal' && s.reps > 0 && (s.left ?? null) === null;
function SetRow({b, bi, s, si, kind, best, up, rating, rate, ups}) {
  const h = hintFor(b, si), set = c => setSet(bi, si, c), n = b.sets.slice(0, si + 1).filter(x => x.type === 'normal' || x.type === 'failure').length;
  const help = assisted(b.ex), two = kind !== 'd' && twoSides(b, s), heavy = s.l && (s.l.kg || 0) > (s.r.kg || 0) ? s.l : s.r || s, tag = setName(b.sets, si).name, Tag = tag[0].toUpperCase() + tag.slice(1), min = inMinutes(findExercise(b.ex)), readSecs = v => readTime(v, min);
  const usual = slip(b, {...s, kg: heavy.kg, reps: heavy.reps});
  // Something that can't be read stays in its box with a message, and the set isn't logged until it's fixed.
  // A logged set is only unticked once you've left a box that can't be read, not halfway through typing.
  // Logged as two sides, a box belongs to one of them (at: l or r) and what it can't read is kept as l.kg.
  const typed = (k, read, v, left, at) => { const x = v.trim() ? read(v) : null, wrong = Number.isNaN(x), box = at ? `${at}.${k}` : k, bad = {...s.bad, [box]: v}, was = at ? sideOf(s, at) : s; if (!wrong) delete bad[box];
    const now = {[k]: wrong ? (s.done && !left ? was[k] : null) : x}, sides = at && SIDES.map(([q]) => (q === at ? {...was, ...now} : sideOf(s, q)));
    set({...(at ? joinSides(...sides, help) : now), bad: Object.keys(bad).length ? bad : undefined, ...(wrong && left ? {done: null, left: undefined, sug: undefined} : {}), ...(k === 'kg' && x !== was.kg ? {sure: undefined} : {})}); };
  const field = (at, k, show, read, hold, label, w = '') => { const box = at ? `${at}.${k}` : k; return html`<${SetBox} key=${box} value=${at ? sideOf(s, at)[k] : s[k]} show=${show} read=${read} wrong=${s.bad && box in s.bad ? s.bad[box] : undefined} hold=${hold} label=${`${label}, ${at ? `${at === 'l' ? 'left' : 'right'}, ` : ''}${tag}`} w=${w} typed=${(v, left) => typed(k, read, v, left, at)}/>`; };
  const kgTyped = v => (Number.isNaN(readNumber(v)) ? NaN : unlift(v.trim()));
  const tick = e => {
    // A double tap is one tick, not a tick and then an untick, even if the row has moved under the finger.
    const key = b.id + si, at = Date.now(), near = (e.clientX || e.clientY) && Math.abs(e.clientX - lastTick.x) < 30 && Math.abs(e.clientY - lastTick.y) < 30;
    if (at - lastTick.at < 500 && (key === lastTick.key || near)) return;
    // A tick that didn't take can be tried again straight away.
    const took = () => { lastTick = {at, key, x: e.clientX, y: e.clientY}; };
    if (s.done || ready(h, kind)) took();
    if (s.done) return set({done: null, left: undefined, sug: undefined});
    if (!logSet(bi, si, active.editing ? active.last : active.past ? active.start : Date.now())) {
      const box = e.currentTarget.closest('.set').querySelectorAll('input'), empty = [...box].find(x => x.classList.contains('wrong')) || [...box].find(x => !x.value);
      notice(s.bad ? TYPO[Object.keys(s.bad)[0].split('.').pop()] : h.advice && h.advice.open ? 'Type how many you did, then tick' : 'Fill in this set first'); if (empty) empty.focus();
    } else if (b.ss && s.type !== 'warmup') showPartner(bi);
    else setTimeout(() => { const row = document.querySelector(`.live [data-block="${bi}"] .set.up`); if (row) row.scrollIntoView({behavior: 'smooth', block: 'nearest'}); }, 60); };
  // Clears the weight and puts the cursor back in its box.
  const fix = e => { const block = e.target.closest('.block'); set({...(two ? joinSides(...SIDES.map(([q]) => { const x = sideOf(s, q); return x.kg === heavy.kg ? {...x, kg: null} : x; }), help) : {kg: null}), done: null, left: undefined, sug: undefined}); setTimeout(() => block.querySelector(`[aria-label="Weight, ${two ? (sideOf(s, 'l').kg === heavy.kg ? 'left, ' : 'right, ') : ''}${tag}"]`).focus(), 30); };
  // What was done last time and the boxes: once, or a line for each side.
  const line = at => { const v = at ? sideOf(h, at) : h, old = h.prev && (at ? sideOf(h.prev, at) : h.prev), copy = () => set({...(at ? joinSides(...SIDES.map(([q]) => (q === at ? old : sideOf(s, q))), help) : {kg: old.kg, reps: old.reps, secs: old.secs, km: old.km}), bad: undefined});
    return html`<button class="pv" aria-label=${`Copy last time${at ? `, ${at === 'l' ? 'left' : 'right'}` : ''}`} disabled=${!old || !!s.done} onClick=${copy}>${at && html`<b>${at.toUpperCase()}</b>`}${old ? setText({...old, l: undefined}, kind, help).replace(/ (kg|lb)( help)? × /, '$2 × ') : '–'}</button>
    ${kind === 'w' && html`${field(at, 'kg', lift, kgTyped, lift(v.kg), 'Weight')}${field(at, 'reps', plain, whole, plain(v.reps), 'Reps')}`}
    ${kind === 'b' && html`${field(at, 'kg', lift, kgTyped, lift(v.kg) || '0', help ? 'Help' : 'Added weight')}${field(at, 'reps', plain, whole, plain(v.reps), 'Reps')}`}
    ${kind === 't' && field(at, 'secs', timeText, readSecs, timeText(v.secs) || (min ? 'min' : 'sec'), min ? 'Time in minutes' : 'Time in seconds', 'wide2')}`; };
  return html`<div data-set=${si} class=${`set k${kind} ${two ? 'two' : ''} ${settings.rpe ? 'rpe' : ''} ${s.done ? 'done' : up ? 'up' : ''}`}>
    <button class=${'ty ' + s.type} aria-label=${`${Tag}${s.type === 'warmup' || s.type === 'drop' ? '' : `, ${SET_TYPES.find(t => t[0] === s.type)[1]}`}. Change type`} onClick=${() => openSheet('settype', {bi, si})}>${TYPE_MARK[s.type] || n}</button>
    ${two ? SIDES.map(([q]) => line(q)) : line('')}
    ${kind === 'd' && html`${field('', 'km', plain, readNumber, plain(h.km), 'Distance')}${field('', 'secs', timeText, readSecs, timeText(h.secs) || 'min', 'Time in minutes')}`}
    ${settings.rpe && html`<button class="rp" aria-label=${`RPE, ${tag}`} aria-expanded=${!!rating} onClick=${rate}>${s.rpe || '–'}</button>`}
    <button class="tk" aria-pressed=${!!s.done} aria-label=${`Log ${tag}`} onClick=${tick}><${Icon} n="check" s=${20}/></button></div>${s.bad && html`<p class="fail typo" role="status">${[...new Set(Object.keys(s.bad).map(k => TYPO[k.split('.').pop()]))].join(' ')}</p>`}${best && html`<p class="pr" role="status"><${Icon} n="trophy" s=${16}/>New best: ${setText(s, kind, help, b.side, eachHand(b.ex))}</p>`}${ups && html`<p class="pr rk" role="status"><${Icon} n="up" s=${16}/>${upLine(ups)}</p>`}${usual !== null && html`<div class="slip" role="status"><p>${kgText(heavy.kg)}${eachHand(b.ex) ? ' each hand' : ''} is far above ${maturity(b.ex).sessions < 2 ? `the ${lift(usual)} or so expected here` : `your usual ${lift(usual)}`}. Is that right?</p><button class="blue" onClick=${fix}>Fix it</button><button class="blue" onClick=${() => set({sure: true})}>It's right</button></div>`}`;
}
/** In a superset the exercises take turns, so bring the next one with sets left into view. */
function showPartner(bi) {
  const all = active.blocks, group = all.map((b, i) => i).filter(i => all[i].ss === all[bi].ss), turn = [...group.slice(group.indexOf(bi) + 1), ...group.slice(0, group.indexOf(bi))].find(i => all[i].sets.some(s => !s.done));
  if (turn !== undefined) setTimeout(() => { const el = document.querySelector(`.live [data-block="${turn}"]`); if (el) el.scrollIntoView({behavior: 'smooth', block: 'start'}); }, 30);
}
/** Goes to an exercise and stays there until you pick another. */
const goTo = id => saveActive({...active, at: {id, t: Date.now()}});
/** This exercise, with those it's supersetted with. */
const groupOf = (blocks, i) => (blocks[i] && blocks[i].ss ? blocks.filter(b => b.ss === blocks[i].ss) : blocks[i] ? [blocks[i]] : []);
/** The bar at the bottom: the rest timer while you rest, and the way on once every set here is ticked. Nothing moves on by itself, as you may
 *  want another set. */
function LiveFoot() {
  const [, tick] = useState(0);
  useEffect(() => { const i = setInterval(() => tick(n => n + 1), 500); return () => clearInterval(i); }, []);
  if (!active || !active.blocks.length || active.editing) return null;
  const left = restLeft(), resting = active.restUntil && left >= -30, move = s => saveActive({...active, restUntil: Math.max(Date.now(), active.restUntil + s * 1000)});
  const next = nextSet(active.blocks, active.at), over = active.past ? !next : groupOf(active.blocks, currentBlock(active.blocks, active.at)).every(b => b.sets.every(s => s.done)), to = next && active.blocks[next[0]];
  if (!resting && !over) return null;
  return html`<div class="logbar">
    ${resting ? html`<div class=${'restbar ' + (left <= 0 ? 'over' : '')} role="timer">${left > 0 ? html`<span class="rl">Rest</span><b>${mmss(left)}</b><button aria-label="15 seconds less" onClick=${() => move(-15)}>−15</button><button aria-label="15 seconds more" onClick=${() => move(15)}>+15</button>` : html`<b>Rest over</b>`}<button onClick=${() => saveActive({...active, restUntil: 0})}>${left > 0 ? 'Skip' : 'OK'}</button></div>` : null}
    ${over && html`<button class="btn main" onClick=${() => (to ? goTo(to.id) : openSheet('finish'))}>${to ? `Next: ${to.ex}` : 'Finish workout'}</button>`}</div>`;
}
/** An exercise you aren't on: a small picture, and every set you did. Tap it to go to it. */
function Small({b, bi}) {
  const e = findExercise(b.ex), did = b.sets.filter(s => s.done), before = tracked().filter(w => w.id !== active.editing && w.start < active.start), best = did.length ? bestSets(active.blocks.filter(x => x.ex === b.ex), before) : new Set(), n = working(b.sets), d = working(did), [kept, keep] = useState(null);
  // The last set you ticked, if you moved on without rating it: it stays open here, with its RPE, until the next tick.
  const newest = active.blocks.flatMap(x => x.sets).reduce((m, x) => (x.done && (!m || x.done >= m.done) ? x : m), null), ask = s => settings.rpe && s === newest && canRate(e.kind, s) && (!s.rpe || kept === s.done);
  return html`<section class="block small" data-block=${bi}><button class="l" onClick=${() => goTo(b.id)}><${Mini} e=${e}/><span><b>${b.ex}</b><small>${did.length ? `${d} of ${plural(n, 'set')} done` : plural(n, 'set')}${b.ss ? `, superset ${b.ss}` : ''}</small></span></button>
    ${did.map(s => { const i = b.sets.indexOf(s); if (ask(s)) return html`<${SetRow} key=${b.id + i} b=${b} bi=${bi} s=${s} si=${i} kind=${e.kind}/><${Rate} s=${s} name=${setName(b.sets, i).name} reps=${true} pick=${rpe => { keep(s.done); setSet(bi, i, {rpe}); }}/>`; return html`<p class="did"><span>${TYPE_MARK[s.type] || b.sets.slice(0, i + 1).filter(x => x.type === 'normal' || x.type === 'failure').length}</span><b>${setText(s, e.kind, assisted(b.ex), b.side, eachHand(b.ex))}</b>${settings.rpe && s.rpe ? html`<em>RPE ${s.rpe}</em>` : ''}${best.has(s) && html`<em class="good">New best</em>`}<${Icon} n="check" s=${18}/></p>`; })}</section>`;
}
const withSet = b => ({...b, sets: [...b.sets, newSet(b.sets.length && b.sets[b.sets.length - 1].type === 'drop' ? 'drop' : 'normal')]});
const HEADS = {w: (b) => [eachHand(b.ex) ? `${liftUnit()} each hand` : liftUnit(), b.side && !b.split ? 'Each side' : 'Reps'], b: b => [`+${liftUnit()}`, b.side && !b.split ? 'Each side' : 'Reps'], t: (b, ex) => [inMinutes(ex) ? 'Time (min)' : b.side && !b.split ? 'Secs each side' : 'Time (s)'], d: () => ['km', 'Time (min)']};
/** A routine's range in words. Timed moves are stored in seconds, and long ones read as minutes. */
const repText = (b, kind) => { const timed = kind === 't' || kind === 'd', long = timed && b.hi >= 120, n = v => (long ? (v % 60 ? mmss(v) : v / 60) : v); return `${b.lo === b.hi ? n(b.hi) : `${n(b.lo)} to ${n(b.hi)}`} ${long ? 'min' : timed ? 's' : 'reps'}${b.side ? ' each side' : ''}`; };
const restText = r => (r ? `${mmss(r)} rest` : 'no rest');
const lightText = b => (b.load > 0 && b.load < 1 ? `about ${Math.round(b.load * 100)}% of your usual weight` : b.load === 0 ? 'bodyweight only' : '');
/** "It's about 8% weaker than your right." */
const gapText = (x, kind) => (kind === 'w' ? `It's about ${x.pct}% weaker than your ${x.weak === 'left' ? 'right' : 'left'}.` : `It does about ${x.pct}% ${kind === 't' ? 'less time' : 'fewer reps'} than your ${x.weak === 'left' ? 'right' : 'left'}.`);
function Block({b, bi, big}) {
  const ex = findExercise(b.ex), last = lastTime(tracked().filter(w => w.id !== active.editing), b.ex), adv = adviceFor(b), left = b.sets.some(x => !x.done && (x.type === 'normal' || x.type === 'failure')), help = assisted(b.ex), tip = adv ? null : suggest1(last, b, {...ex, fail: !!ex.gear && restFor(ex.gear, b.hi || 12) === 0, ...(ex.gear && (settings.lb || stepOf(ex.gear) !== ex.gear.step) ? {step: stepOf(ex.gear)} : {})}), change = c => saveActive({...active, blocks: active.blocks.map((x, i) => (i === bi ? {...x, ...c} : x))}), here = b.sets.some(s => s.done) ? undefined : sameHere(b.ex);
  // Bests are against earlier workouts, the same ones the summary compares with.
  const before = tracked().filter(w => w.id !== active.editing && w.start < active.start), bests = bestSets(active.blocks.filter(x => x.ex === b.ex), before);
  const apart = b.side && b.split ? balance(before, b.ex, ex.kind) : null;
  // A ramp up to heavy barbell work, offered until the first real set.
  const first = b.sets.findIndex(s => s.type !== 'warmup'), f = settings.lb ? 2.20462 : 1, heavy = !active.editing && ex.equip === 'Barbell' && first >= 0 && !b.sets.some(s => s.done && s.type !== 'warmup') && b.sets.filter(s => s.type === 'warmup').length < 2 ? (hintFor(b, first).kg || 0) * f : 0;
  const ramp = warmupRamp(Math.round(heavy * 10) / 10, settings.lb), warm = () => change({sets: [...ramp.map(w => ({...newSet('warmup'), kg: unlift(String(w.kg)), reps: w.reps, ramp: true})), ...b.sets.filter(s => s.done || s.type !== 'warmup')]});
  const rose = active.editing || active.past ? [] : rankUps(ranksNow().saved, ranksNow().live).filter(u => ranksNow().live[u.m].lift.g.name === b.ex), latest = b.sets.filter(x => x.done).pop();
  const newest = b.sets.reduce((m, x, i) => (x.done && (m < 0 || x.done >= b.sets[m].done) ? i : m), -1), [rated, setRated] = useState(null);
  // The set you just ticked asks for its RPE. Any other opens from its box, until the next tick.
  const rateAt = !settings.rpe ? -1 : rated && rated.newest === newest ? rated.si : newest >= 0 && !active.editing && !active.past && canRate(ex.kind, b.sets[newest]) && !b.sets[newest].rpe ? newest : -1, rateSet = si => setRated({si, newest});
  const spec = big && pictureOf(b.ex).spec, on = nextSet(active.blocks, active.at), waiting = b.sets.some(s => s.type === 'warmup' && !s.done);
  return html`<section class=${'block open' + (big ? ' cur' : '')} data-block=${bi}>${big && canCount(b) ? html`<div class=${spec ? 'countfig' : 'countbar'}>${spec && html`<${Figure} key=${JSON.stringify(spec)} spec=${spec} name=${b.ex} bg=${PAGE}/>`}<${CountPill} b=${b}/></div>` : spec && html`<${Figure} key=${JSON.stringify(spec)} spec=${spec} name=${b.ex} bg=${PAGE}/>`}<header><button class="l" onClick=${() => openSheet('exercise', {name: b.ex})}>${!spec && html`<${Mini} e=${ex}/>`}<span>${b.ex}</span></button><button class="round" style="background:none" aria-label=${`Options for ${b.ex}`} onClick=${() => openSheet('block', {bi})}><${Icon} n="more"/></button></header>
    ${(b.ss || b.pin || b.note || (b.side && !b.split) || (b.hi && !modelled(ex.gear))) && html`<p class="bn">${[b.ss && `Superset ${b.ss}`, b.hi && !modelled(ex.gear) ? repText(b, ex.kind) : b.side && !b.split && 'One side at a time', b.pin, b.note].filter(Boolean).join('. ')}</p>`}
    ${here !== undefined && html`<p class="bn warn">This one is at ${gymName(ex.gear.gym)}.${here ? '' : ' Add the one here to track it separately.'}</p>${here && html`<button class="add" style="margin:0 0 10px" onClick=${() => change({ex: here.name})}>Use ${here.name} instead</button>`}`}
    ${adv && left && html`<p class="bn adv"><b>${adv.open ? 'As many as feel good, stop with 2 left' : ex.kind === 'b' ? `Aim for ${adv.reps} reps${b.side ? ' each side' : ''}${adv.kg ? ` with ${kgText(adv.kg)} added` : ''}` : `Try ${kgText(adv.kg)}${eachHand(b.ex) ? ' each hand' : ''} × ${adv.reps}${b.side ? ' each side' : ''}${adv.fast ? ', fast' : adv.lighter ? ', lighter' : ''}`}${adv.rest === 0 && !adv.open && !adv.fast && !adv.lighter && !adv.missed ? ', to failure' : ''}</b> ${adviceWhy(b, adv)}${ex.kind === 'w' && adv.before < 3 && adv.high > adv.low ? ` Your real level is likely between ${kgText(adv.low)} and ${kgText(adv.high)}${eachHand(b.ex) ? ' each hand' : ''}.` : ''}</p>`}
    ${adv && left && bi === active.blocks.findIndex(x => adviceFor(x)) && tracked().filter(w => w.from === 'forkcast').length < 3 && html`<p class="bn grey">${brain().m.first.length ? 'An estimate from your logs' : 'A starting guess, with none of your own logs yet'}. Go lighter if unsure, and stop if it hurts.</p>`}
    ${apart && apart.weak && apart.pct >= 5 && !b.sets.some(s => s.done) && html`<p class="bn">Start with your ${apart.weak}. ${gapText(apart, ex.kind)}</p>`}
    ${plateNote(pictureOf(b.ex).spec) && !b.sets.some(s => s.done) && html`<p class="bn grey">${plateNote(pictureOf(b.ex).spec)}</p>`}
    ${!(adv && adv.open) && html`<${RangeRow} b=${b} bi=${bi} adv=${left ? adv : null}/>`}
    ${tip && tip.up && !active.editing && loadOf(b) === 1 && html`<p class="bn good">You ${ex.gear && restFor(ex.gear, b.hi || 12) === 0 ? 'reached the top of your range' : 'hit every rep'} last time. Try ${kgText(tip.kg)}${help ? ' of help' : ''}${eachHand(b.ex) ? ' each hand' : ''} × ${tip.reps}.</p>`}
    ${ramp.length > 0 && html`<button class="add ramp" onClick=${warm}>Add warm-up: ${ramp.map(w => `${w.kg} × ${w.reps}`).join(', ')} ${liftUnit()}</button>`}
    ${waiting && !active.editing && html`<button class="add ramp" onClick=${() => change({sets: b.sets.filter(s => s.done || s.type !== 'warmup')})}>Skip warm-ups</button>`}
    <div class=${`set head k${ex.kind} ${settings.rpe ? 'rpe' : ''}`}><span>Set</span><span>Last time</span>${HEADS[ex.kind](b, ex).map((h, i) => html`<span class=${ex.kind === 't' ? 'wide2' : ''}>${help && !i && (ex.kind === 'w' || ex.kind === 'b') ? `Help ${liftUnit()}` : h}</span>`)}${settings.rpe && html`<span>RPE</span>`}${b.side && ex.kind !== 'd' ? html`<button class="lr" aria-pressed=${!!b.split} aria-label="Log left and right separately" onClick=${() => change(splitBlock(b, !b.split))}>L/R</button>` : html`<span/>`}</div>
    ${b.sets.map((s, si) => html`<${SetRow} key=${b.id + si} b=${b} bi=${bi} s=${s} si=${si} kind=${ex.kind} best=${bests.has(s)} up=${!active.editing && !!on && on[0] === bi && on[1] === si} rating=${rateAt === si} rate=${() => rateSet(rateAt === si ? -1 : si)} ups=${s === latest && rose.length ? rose : null}/>${s.seen && !s.done && html`<${CountRow} b=${b} bi=${bi} s=${s} si=${si}/>`}${rateAt === si && html`<${Rate} s=${s} name=${setName(b.sets, si).name} reps=${ex.kind === 'w' || ex.kind === 'b'} pick=${rpe => { rateSet(si); setSet(bi, si, {rpe}); }}/>`}${asksLeft(b, si) && html`<${AskLeft} key=${b.id + 'l'} s=${s} pick=${left => setSet(bi, si, {left})}/>`}`)}
    <button class="add" onClick=${() => change(withSet(b))}>Add set</button></section>`;
}
/** Adds an exercise right here: pick it yourself, or have AI pick it. Small, as there is one in every gap. */
function Gap({after, end, ai, first}) {
  const p = aiPick && aiPick.w === active.id ? aiPick : null, mine = p && !p.id && p.after === after && p.status !== 'done', busy = p && p.status === 'working', b = active.blocks.find(x => x.id === after), where = end || !b ? '' : ` after ${b.ex}`;
  if (mine && busy) return html`<p class="gap wait" role="status"><span class="spin"/>Picking an exercise</p>`;
  return html`<div class=${'gap' + (end ? ' end' : '')}>${!first && html`<button aria-label=${`Add exercise${where}`} onClick=${() => openSheet('exercises', {live: true, pick: names => active && addAfter(after, names)})}><${Icon} n="plus" s=${16}/>${end ? 'Add exercise' : 'Add'}</button>`}
    ${ai && html`<button aria-label=${`Add with AI${where}`} disabled=${busy} onClick=${() => { if (!aiReady()) return openSheet('ai'); noteUse('aiadd'); addWithAi(after); }}><${Icon} n="spark" s=${16}/>${first ? 'Pick one with AI' : 'AI'}</button>`}</div>${mine && p.error && html`<p class="fail gapf" role="status">${p.error}</p>`}`;
}
/** Under the exercise AI just added: why, and a way to change your mind. Gone once you log a set of it. */
function Picked({b}) {
  const p = aiPick;
  if (!p || p.id !== b.id || p.w !== active.id || b.sets.some(s => s.done)) return null;
  if (p.status === 'working') return html`<p class="gap wait" role="status"><span class="spin"/>Picking another</p>`;
  return html`<div class="picked"><p class=${p.error ? 'fail' : ''} role="status">${p.error || p.why || 'Picked by AI'}</p><button onClick=${() => openSheet('another', {id: b.id})}>Something else</button><button onClick=${dropAiPick}>Remove</button></div>`;
}
/** What to have instead of the exercise AI chose. Nothing has to be typed. */
function Another({s}) {
  const [said, setSaid] = useState(''), b = active && active.blocks.find(x => x.id === s.id);
  if (!b) return html`<${Sheet} title="Something else"><p class="grey">That exercise isn't in the workout any more.</p><//>`;
  return html`<${Sheet} title="Something else"><p class="grey" style="margin:4px 0 12px">Instead of ${b.ex}.</p><textarea class="text" aria-label="What would you like?" placeholder="Optional, e.g. rear delts, no machines" value=${said} onInput=${e => setSaid(e.target.value)}/>
    <button class="btn main" style="margin-top:10px" onClick=${() => { closeSheet(); addWithAi(aiPick && aiPick.id === b.id ? aiPick.after : null, said.trim(), b.id); }}>Pick another</button><//>`;
}
function Live() {
  const a = active, cur = a ? currentBlock(a.blocks, a.at) : 0, here = a && a.blocks[cur], turn = here && here.ss ? nextSet(a.blocks, a.at) : null, main = turn && a.blocks[turn[0]].ss === here.ss ? turn[0] : cur, was = useRef(null);
  // While you train, only the exercise you're on is open, with those it's supersetted with. Edits and past workouts are filled in like a form.
  const form = a && (a.editing || a.past), open = b => form || b === here || (here.ss && b.ss === here.ss), key = here && !form ? here.ss || here.id : '';
  // Bring the exercise you're on into view when the workout opens and whenever it changes.
  useEffect(() => { const first = was.current === null, from = was.current; was.current = key; if (!key || from === key || (first && !cur)) return; const t = setTimeout(() => { const el = document.querySelector('.live .block.open'); if (el) el.scrollIntoView({behavior: first ? 'auto' : 'smooth', block: 'start'}); }, 40); return () => clearTimeout(t); }, [key]);
  if (!a) return html`<${Sheet} title="Workout"><p class="grey">This workout is finished.</p><//>`;
  const sets = a.blocks.flatMap(b => b.sets), done = working(sets.filter(s => s.done));
  // A gap to add in comes before every exercise you haven't started, and at the end. Never inside a superset.
  const gapAt = i => { const b = a.blocks[i], n = a.blocks[i + 1]; return !n || (!form && !(b.ss && b.ss === n.ss) && !groupOf(a.blocks, i + 1).some(x => x.sets.some(s => s.done))); };
  return html`<div class="sheet live"><main><div class="top"><button class="round" aria-label="Minimise" onClick=${() => closeSheet()}><${Icon} n="down"/></button>
      <h1 class="st1"><input class="wt" aria-label="Workout name" key=${a.id} defaultValue=${a.title} onChange=${e => saveActive({...active, title: e.target.value})}/><small>${a.editing ? 'Editing. ' : a.past ? `${when(a.start)}, ${a.past} min. ` : html`<${Clock} get=${() => elapsed(a)}/>, `}${done} of ${plural(working(sets), 'set')}</small></h1><button class="round" aria-label="Workout menu" onClick=${() => openSheet('wmenu')}><${Icon} n="more"/></button><button class="pill on" onClick=${() => openSheet('finish')}>${a.editing ? 'Save' : 'Finish'}</button></div>
    <button class="gymb blue" onClick=${() => openSheet('gyms')}>${placing ? 'Finding your gym' : a.gym && gymName(a.gym) ? `At ${gymName(a.gym)}` : 'Set your gym'}<${Icon} n="next" s=${16}/></button>
    ${a.blocks.length > 0 && !a.editing && !a.past && !sets.some(s => s.done) && (newToLifting() || a.blocks.some(b => b.starter)) && html`<p class="card start">Start with 5 minutes easy, such as walking or a bike, then a light set of ${a.blocks[0].ex.replace(/ \(.*\)$/, '')}.</p>`}
    ${a.blocks.map((b, bi) => html`${open(b) ? html`<${Block} key=${b.id} b=${b} bi=${bi} big=${!form && bi === main}/>` : html`<${Small} key=${b.id} b=${b} bi=${bi}/>`}<${Picked} key=${b.id + 'p'} b=${b}/>${gapAt(bi) && html`<${Gap} key=${b.id + 'g'} after=${b.id} end=${bi === a.blocks.length - 1} ai=${!form}/>`}`)}
    ${!a.blocks.length && html`<p class="grey" style="margin:8px 0 16px">Add your first exercise. The app suggests a weight, and learns from every set.</p><button class="btn main" onClick=${() => openSheet('exercises', {live: true, pick: names => active && addAfter(null, names)})}>Add exercise</button>${!form && html`<${Gap} after=${null} ai=${true} first=${true}/>`}`}</main>${!form && settings.burst !== false && html`<${AfterSet}/>`}${EXTRA.bar && html`<${CountWatch}/>`}<${LiveFoot}/></div>`;
}
/** Everything about the workout that isn't logging it. */
function WorkoutMenu() {
  const a = active;
  if (!a) return null;
  return html`<${Menu} title="Workout menu">
    ${!a.editing && !a.past && html`<button class="btn" onClick=${() => swapSheet('next')}>What should I do next?</button>`}
    ${a.editing && html`<button class="btn" onClick=${() => swapSheet('times', {id: a.editing})}>Change date, time or length</button>`}
    <button class="btn" onClick=${() => swapSheet('wsettings')}>Workout settings</button>
    <button class="btn" onClick=${() => { saveSettings({rpe: !settings.rpe, rpeSaid: true}); closeSheet(); }}>${settings.rpe ? 'Turn RPE off' : 'Turn RPE on'}</button>
    <${Sure} text=${a.editing ? 'Cancel this edit' : 'Discard workout'} act=${() => { closeSheet(2); discardWorkout(); }}/><//>`;
}
function SetType({s: {bi, si}}) {
  const b = active && active.blocks[bi], s = b && b.sets[si];
  if (!s) return null;
  const about = {normal: 'Counts towards your totals and records', warmup: "Doesn't count towards totals or records", drop: 'Lighter weight straight after the last set', failure: "You couldn't do another rep"};
  const tag = setName(b.sets, si).name;
  return html`<${Menu} title=${tag[0].toUpperCase() + tag.slice(1)}>${SET_TYPES.map(([id, name]) => html`<${Choice} on=${s.type === id} name=${name} about=${about[id]} pick=${() => { setSet(bi, si, {type: id}); closeSheet(); }}/>`)}
    <button class="btn bad" onClick=${() => { saveActive({...active, blocks: active.blocks.map((x, i) => (i === bi ? {...x, sets: x.sets.filter((y, j) => j !== si)} : x))}); closeSheet(); }}>Delete set</button><//>`;
}
const RESTS = [0, 30, 60, 90, 120, 150, 180, 240, 300];
const restChoice = rest => ({rest, off: rest ? undefined : true});
const RestPick = ({v, set}) => html`<select aria-label="Rest time" value=${v} onChange=${e => set(+e.target.value)}>${[...new Set([...RESTS, v])].sort((a, b) => a - b).map(r => html`<option value=${r}>${r ? mmss(r) : 'Off'}</option>`)}</select>`;
/** Moving, joining and removing an exercise, in a workout or a routine. A superset of one is no superset. */
function blockTools(list, bi, save) {
  const b = list[bi], tidy = l => l.map(x => (x.ss && l.filter(y => y.ss === x.ss).length < 2 ? {...x, ss: ''} : x)), put = c => save(list.map((x, i) => (i === bi ? {...x, ...c} : x)));
  const move = d => { const l = [...list]; [l[bi], l[bi + d]] = [l[bi + d], l[bi]]; save(l); }, joined = !!b.ss && bi < list.length - 1 && list[bi + 1].ss === b.ss;
  const join = () => { const ss = b.ss || 'ABCDEFGH'.split('').find(x => !list.some(y => y.ss === x)) || 'A'; save(tidy(list.map((x, i) => (joined ? (i > bi && x.ss === b.ss ? {...x, ss: ''} : x) : i === bi || i === bi + 1 ? {...x, ss} : x)))); };
  return {b, put, move, join, joined, drop: () => save(tidy(list.filter((x, i) => i !== bi)))};
}
/** The next set still to do, or else the last one done. */
const plateKg = b => { const open = b.sets.findIndex(x => !x.done), i = open < 0 ? b.sets.length - 1 : open; return (i >= 0 && hintFor(b, i).kg) || 60; };
function BlockMenu({s}) {
  const list = active ? active.blocks : [];
  if (!list[s.bi]) return null;
  const {b, put, move, join, joined, drop} = blockTools(list, s.bi, blocks => saveActive({...active, blocks})), ex = findExercise(b.ex), shiftBy = d => { move(d); closeSheet(); };
  // The pinned note is the routine's, so it shows on the routine exercise it belongs to and is saved there straight away.
  const r = !active.editing && routines.list.find(x => x.id === active.routine), own = r && r.blocks.find(x => x.id === b.from && x.ex === b.ex);
  const pin = note => { saveRoutines(routines.list.map(x => (x !== r ? x : {...r, blocks: r.blocks.map(y => (y === own ? {...y, note} : y))}))); put({pin: note}); };
  return html`<${Menu} title=${b.ex}>
    <div class="card tight"><div class="f"><span class="l">Rest after each set</span><${RestPick} v=${restOf(b)} set=${rest => put(restChoice(rest))}/></div>
      <div class="f"><label for="bnote">Note for today</label><input id="bnote" class="wide" defaultValue=${b.note} placeholder="How it felt" onChange=${e => put({note: e.target.value.trim()})}/></div>
      ${own && html`<div class="f"><label for="bpin">Pinned note<small>Stays on ${r.name}</small></label><input id="bpin" class="wide" defaultValue=${own.note} placeholder="Seat height, grip" onChange=${e => pin(e.target.value.trim())}/></div>`}
      ${ex.kind !== 'd' && html`<${Check} id="bside" name="One side at a time" about="Log left and right apart, or tap L/R above the ticks for one entry" on=${!!b.side} set=${side => { put({...splitBlock(b, side), side}); if (ex.gear) editGear(ex.gear.id, {side}); }}/>`}</div>
    <div class="two"><button class="btn" disabled=${!s.bi} onClick=${() => shiftBy(-1)}>Move up</button><button class="btn" disabled=${s.bi === list.length - 1} onClick=${() => shiftBy(1)}>Move down</button></div>
    ${s.bi < list.length - 1 && html`<button class="btn" onClick=${() => { join(); closeSheet(); }}>${joined ? 'Split the superset' : 'Superset with the next exercise'}</button>`}
    ${ex.equip === 'Barbell' && html`<button class="btn" onClick=${() => swapSheet('plates', {kg: plateKg(b)})}>Plate calculator</button>`}
    <button class="btn" onClick=${() => swapSheet('exercises', {one: true, like: b.ex, pick: ([n]) => put({ex: n, side: sideFor(n), split: sideFor(n) ? splitFor(n) : undefined, said: undefined, sided: undefined, load: undefined, note: '', pin: '', sets: b.sets.map(x => newSet(x.type))})})}>Replace exercise</button>
    <button class="btn bad" onClick=${() => { drop(); closeSheet(); }}>Remove exercise</button><//>`;
}
function Plates({s}) {
  const lb = settings.lb, f = lb ? 2.20462 : 1, bars = lb ? [45, 35, 25] : [20, 15, 10], [w, setW] = useState(+lift(s.kg)), [bar, setBar] = useState(bars[0]), p = plates(w, bar, lb ? [45, 35, 25, 10, 5, 2.5] : undefined);
  return html`<${Menu} title="Plates for each side"><div class="card tight"><div class="f"><label for="pk">Total weight</label><input id="pk" inputmode="decimal" defaultValue=${w} onInput=${e => { const v = parse(e.target.value); if (v !== null) setW(v); }}/><em>${liftUnit()}</em></div></div>
    <${Pills} style="margin:12px 0" items=${bars.map(b => [b, `${b} ${liftUnit()} bar`])} on=${bar} pick=${setBar}/>
    <p class="read">${p.under ? 'Lighter than the bar' : html`<b>${p.each.length ? p.each.join(' + ') : 'Just the bar'}</b>`}</p>${p.short > 0 && html`<p class="hint">${p.short} ${liftUnit()} can't be made with these plates.</p>`}<//>`;
}
/** Shared by the live workout and the main settings. */
const WorkoutSettings = ({units = true}) => html`<div class="card tight">
  <button class="f lk" onClick=${() => openSheet('traingoal')}><span class="l">Training goal<small>Sets your rep ranges</small></span><span class="grey">${trainGoal().name}</span><${Icon} n="next" s=${18}/></button>
  <${Check} id="rpe" name="Track effort (RPE)" about="Effort out of 10, with half steps. 8 means you had 2 reps left" on=${settings.rpe} set=${rpe => saveSettings({rpe})}/>
  <${Check} id="al" name="Ask how many more you could have done" about=${settings.rpe ? "Not asked while RPE is on, as RPE says the same thing" : "On every set at first, then only on the last. It teaches the app how hard you train"} on=${settings.askLeft !== false} set=${askLeft => saveSettings({askLeft})}/>
  <${Check} id="bu" name="Show your muscles after each set" about="What the set changed, then everything you trained once an exercise is done. Tap to hide it" on=${settings.burst !== false} set=${burst => saveSettings({burst})}/>
  <${Check} id="ar" name="Start a rest timer after each set" on=${settings.autoRest} set=${autoRest => { saveSettings({autoRest}); if (active) saveActive({...active, blocks: active.blocks.map(b => ({...b, off: undefined, ...(autoRest ? {} : {rest: 0})}))}); }}/>
  ${settings.autoRest && html`<div class="f"><span class="l">Usual rest</span><${RestPick} v=${settings.rest} set=${rest => saveSettings({rest})}/></div>`}
  ${units && html`<${Check} id="lb" name="Show lifting weights in pounds" on=${settings.lb} set=${lb => saveSettings({lb})}/>`}
  ${EXTRA.reminders && html`<${Check} id="nd" name="Remind me to log my sets" about="During a workout, when you pick your phone back up or have been on it a while" on=${settings.nudge} set=${nudge => { saveSettings({nudge}); tellPlatform(); }}/>
    ${settings.nudge && html`<div class="f"><span class="l">Remind me after this long on my phone</span><select aria-label="Minutes" value=${settings.nudgeMins} onChange=${e => { saveSettings({nudgeMins: +e.target.value}); tellPlatform(); }}>${[1, 2, 3, 4, 5, 7, 10].map(m => html`<option value=${m}>${m} min</option>`)}</select></div>`}`}
  ${EXTRA.glow && html`<${Check} id="gl" name="Glow when it's time for the next set" about="Lights the edge of the screen while your phone is locked. If you're using it, you get a small banner instead" on=${settings.glow} set=${glow => { saveSettings({glow}); tellPlatform(); }}/>`}</div>
  ${EXTRA.glow && settings.glow && html`${EXTRA.glow.status() === 'blocked' && html`<p class="hint warn">Your phone is blocking this. Allow full screen notifications for Lungebox.</p><button class="btn" style="margin-top:10px" onClick=${() => EXTRA.glow.ask()}>Open that setting</button>`}<button class="btn" style="margin-top:10px" onClick=${() => EXTRA.glow.preview()}>Show me the glow</button>`}
  ${!EXTRA.reminders && html`<p class="hint">Reminders to log a set need the phone app. A website can't tell when you pick up your phone.</p>`}`;
const WSettings = () => html`<${Sheet} title="Workout settings"><div style="height:12px"/><${WorkoutSettings}/><//>`;

/** A box as tall as what's in it. */
const grow = el => { if (el) { el.style.height = 'auto'; el.style.height = `${el.scrollHeight + 2}px`; } };
function Finish() {
  const a = active, [upd, setUpd] = useState(false);
  if (!a) return null;
  const sets = a.blocks.flatMap(b => b.sets), ticked = sets.filter(s => s.done), done = ticked.length, count = working(ticked), warm = done - count, left = working(sets) - count, r = !a.editing && routines.list.find(x => x.id === a.routine), changes = r && done ? routineChanges(r, a.blocks) : [];
  const end = () => { const live = !a.editing && !a.past ? NEW_RANK(rankUps(ranksNow().saved, ranksNow().live)) : [], was = overallRank(), id = finishWorkout(upd), all = overallRank(); if (id && !a.editing && !a.past && all !== null && (was === null || all > was)) live.push({all: true, from: was, to: all}); if (id) go({sheets: [{kind: 'workout', id, fresh: !a.editing, key: uid()}, ...(live.length ? [{kind: 'rankup', ups: live, key: uid()}] : [])]}); };
  return html`<${Menu} title=${a.editing ? 'Save changes?' : 'Finish workout?'}>
    <p>${done ? `${plural(count, 'set')} logged${warm ? `, plus ${plural(warm, 'warm-up')}` : ''}.` : 'No sets are ticked yet, so there is nothing to save.'}${done && left ? ` The ${left} you didn't tick won't be saved.` : ''}</p>
    ${done > 0 && html`<textarea class="text note" rows="1" ref=${grow} aria-label="Workout note" placeholder="Note: how did it go?" defaultValue=${a.note} onInput=${e => grow(e.target)} onChange=${e => active && saveActive({...active, note: e.target.value.trim()})}/>`}
    ${changes.length > 0 && html`<p style="margin-top:14px">You changed ${r.name} today. Which should it be next time?</p><ul class="changes">${changes.map(c => html`<li>${c}</li>`)}</ul>
      <${Choice} on=${!upd} name=${`Keep ${r.name} as it was`} pick=${() => setUpd(false)}/><${Choice} on=${upd} name=${`Update ${r.name}`} pick=${() => setUpd(true)}/>`}
    <button class="btn main" style="margin-top:14px" disabled=${!done} onClick=${end}>${a.editing ? 'Save' : 'Finish'}</button><//>`;
}

/* ---------- a finished workout ---------- */
const RECORD = {weight: v => `heaviest, ${kgText(v)}`, e1rm: v => `best estimated max for 1 rep, ${kgText(Math.round(v * 10) / 10)}`, volume: v => `best set total (weight × reps), ${kgText(v)}`, reps: v => `most reps, ${v}`, time: v => `longest, ${mmss(v)}`, help: v => `least help, ${kgText(v)}`, helpreps: v => `most reps with that much help, ${v}`};
function Workout({s: {id, fresh, at}}) {
  const w = training.list.find(x => x.id === id), [msg, setMsg] = useState(''), spot = useRef(null);
  // Opened at one set. The body above it can still be taking its place, so look again a moment later unless you've scrolled.
  useEffect(() => { const el = spot.current; if (!at || !el) return; const box = el.closest('.sheet'), show = () => el.scrollIntoView({block: 'center'}); show(); let y = box.scrollTop; const t = [150, 500].map(ms => setTimeout(() => { if (Math.abs(box.scrollTop - y) < 2) { show(); y = box.scrollTop; } }, ms)); return () => t.forEach(clearTimeout); }, []);
  if (!w) return html`<${Sheet} title="Workout"><p class="grey">This workout was deleted.</p><//>`;
  const x = trainingLog().find(l => l.w.id === id) || {}, f = x.fuel, blocks = blocksOf(w), v = w.review, rec = {};
  for (const r of prsIn(w)) (rec[r.ex] = rec[r.ex] || []).push(r);
  const warm = blocks.reduce((n, b) => n + b.sets.length - working(b.sets), 0);
  const totals = html`<div class=${'card total three' + (fresh ? ' big' : '')}><div class="stat"><small>Time</small>${Math.round((w.end - w.start) / 60000)} min</div>${w.sport && html`<div class="stat"><small>How hard</small>${effortName(w.sport.effort)}</div><div class="stat"><small>Load</small>${sessionLoad(minutesOf(w), w.sport.effort).toLocaleString('en-AU')}</div>`}${blocks.length > 0 && html`<div class="stat"><small>Sets</small>${doneSets(w)}${warm > 0 && html`<small>plus ${plural(warm, 'warm-up')}</small>`}</div><div class="stat"><small>Total lifted</small>${lifted(w)}</div>`}</div>
    ${w.sport && html`<p class="hint">Load is minutes times how hard it felt, out of 10.</p>`}`;
  return html`<${Sheet} title=${workoutName(w)} foot=${fresh && html`<button class="btn main" onClick=${() => closeSheet()}>Done</button>`}><p class="grey" style="margin-top:4px">${when(w.start)}${w.gym && gymName(w.gym) ? ` at ${gymName(w.gym)}` : ''}${w.start > Date.now() ? ', planned' : ''}${w.phone ? ', also in Health Connect' : ''}${w.from === 'hevy' ? ', from Hevy' : w.from === 'import' ? `, from ${w.app || 'another app'}` : w.from === 'phone' ? ', from Health Connect' : ''}</p>
    ${totals}${blocks.some(b => eachHand(b.ex) && findExercise(b.ex).kind === 'w') && html`<p class="hint">Dumbbell weights are for each hand. Total lifted counts both.</p>`}
    ${fresh && html`<p class="lead" role="status" style="margin-top:12px">${finishLine(w, training.list)}</p>`}
    ${blocks.length > 0 && html`<${WorkedMap} w=${w} fresh=${fresh}/>`}
    ${(w.photos || []).length > 0 ? html`<div class="photos">${w.photos.map((p, i) => html`<figure key=${p}><img src=${`photo/${p}`} alt=${`Photo ${i + 1} from this workout`} onClick=${() => openSheet('photo', {p, drop: () => dropWorkoutPhoto(id, p)})}/></figure>`)}</div><button class="more blue" onClick=${() => snapWorkout(w)}>Add another photo</button>` : html`<button class="btn snap" style="margin-top:14px" onClick=${() => snapWorkout(w)}><${Icon} n="camera" s=${20}/>Add a photo${fresh ? ' (optional)' : ''}</button>`}
    ${w.note && html`<p class="note-said" style="margin-top:14px">${w.note}</p>`}
    ${blocks.length > 0 && html`<p class="hint">Tap a set to fix or delete it.</p>`}${blocks.map((b, bi) => { const kind = findExercise(b.ex).kind, best = prSets(w, b); let n = 0; return html`<div class="card item"><button class="blue exl" onClick=${() => openSheet('exercise', {name: b.ex})}>${b.ex}</button>${(b.ss || b.note) && html`<p class="why">${[b.ss && `Superset ${b.ss}`, b.note].filter(Boolean).join('. ')}</p>`}
      ${b.sets.map((s, si) => html`<button class=${`ds ${at && at[0] === bi && at[1] === si ? 'here' : ''}`} ref=${at && at[0] === bi && at[1] === si ? spot : null} onClick=${() => openSheet('fixset', {id, at: [bi, si]})}><span>${TYPE_MARK[s.type] || ++n}</span>${setText(s, kind, assisted(b.ex), b.side, eachHand(b.ex))}${best.has(si) && html`<${Pr}/>`}${s.rpe ? html`<em>RPE ${s.rpe}</em>` : s.left !== undefined && s.left !== null ? html`<em>${s.left}${s.left >= 12 ? '+' : ''} left</em>` : ''}</button>`)}
      ${(rec[b.ex] || []).slice(0, 2).map(r => html`<p class="good hint2">New record: ${RECORD[r.kind](r.kind === 'volume' && eachHand(b.ex) ? r.value * 2 : r.value)}${eachHand(b.ex) && (r.kind === 'weight' || r.kind === 'e1rm') ? ' each hand' : ''}</p>`)}</div>`; })}
    ${!blocks.length && !w.sport && html`<p class="hint">Your phone only shares when you trained, not the exercises.</p>`}
    <h2>What you'd eaten</h2><div class="card">${f ? html`<p>${grams(f.carbs4)} g carbs in the 4 hours before${f.since !== null ? `, last meal ${mins(f.since)} earlier` : ''}.</p>${x.perf !== null && x.perf !== undefined && html`<p class="grey" style="margin-top:6px">You were ${perfText(x.perf)} compared with your last three goes at these exercises.</p>`}` : html`<p class="grey">Not enough food logged in the day before to say.</p>`}</div>
    ${blocks.length > 0 && (aiReady() || (v && v.status === 'done')) && html`<h2>Review</h2>${!v || v.status === 'failed' ? html`${v && html`<p class="fail" style="margin:0 0 10px">${v.error}</p>`}<button class="btn ask" disabled=${!aiReady()} onClick=${() => reviewWorkout(id)}><${Icon} n="spark" s=${20}/>${v ? 'Try again' : 'How did this session go?'}</button>` : v.status === 'working' ? html`<${Working} text="Comparing it with your recent sessions"/>`
      : html`<div class="card"><p>${v.verdict}</p>${v.points.length > 0 && html`<ul>${v.points.map(p => html`<li>${p}</li>`)}</ul>`}${v.next_time.length > 0 && html`<h3 style="margin-top:14px">Next time</h3>${v.next_time.map(n => html`<p style="margin-top:8px"><b class="sb">${n.exercise}</b><br/>${n.advice}</p>`)}`}<${ByAi} more="Go by how you feel on the day."/></div>`}`}
    <div style="margin-top:20px">${w.sport ? html`<button class="btn" onClick=${() => openSheet('sport', {id})}>Edit</button>` : html`<button class="btn" onClick=${() => openSheet('times', {id})}>Change date, time or length</button>`}${blocks.length > 0 && html`<button class="btn" disabled=${!!active} onClick=${() => { startWorkout({id: null, name: workoutName(w), blocks: toRoutine(blocks)}); go({sheets: []}); openLive(); }}>Do this workout again</button>
      <button class="btn" disabled=${!!msg} onClick=${() => { saveRoutines([...routines.list, {id: uid(), name: workoutName(w), blocks: toRoutine(blocks)}]); setMsg('Saved to your routines'); }}>${msg || 'Save as a routine'}</button><button class="btn" disabled=${!!active} onClick=${() => { if (editWorkout(w)) swapSheet('live'); }}>Edit</button>`}
      <${Sure} text="Delete workout" act=${() => { removeWorkout(id); closeSheet(); }}/></div><//>`;
}

/* ---------- your equipment ---------- */
function Exercises({s}) {
  const [q, setQ] = useState(''), [gym, setGym] = useState(s.live && gear.list.some(g => g.gym && g.gym === gymNow()) ? gymNow() : ''), [sel, setSel] = useState([]), all = allExercises(), live = !!s.live && !!active && !active.editing;
  const words = q.toLowerCase().split(/\s+/).filter(Boolean), list = all.filter(e => (!gym || !e.gear.gym || e.gear.gym === gym) && words.every(w => `${e.name} ${e.muscle} ${e.more.join(' ')} ${e.equip} ${e.gear.brand}`.toLowerCase().includes(w)) && e.name !== s.like).sort((a, b) => (s.like ? likeness(s.like, a.name) - likeness(s.like, b.name) : 0) || ((b.used || {}).t || b.gear.added) - ((a.used || {}).t || a.gear.added));
  // When replacing, what you last lifted on each helps you choose.
  const recent = e => { const l = s.like && e.used && lastTime(tracked(), e.name), kg = l ? Math.max(0, ...l.block.sets.filter(x => x.type !== 'warmup').map(x => x.kg || 0)) : 0; return kg ? `last ${kgText(kg)}${assisted(e.name) ? ' help' : ''}${eachHand(e.name) ? ' each hand' : ''}` : ''; };
  // Replacing looks through the whole library too: similar movements first, and yours before the rest.
  const lib = s.like ? LIBRARY.filter(e => e.name !== s.like && !gear.list.some(g => g.name === e.name || g.type === e.name) && (words.length ? words.every(w => `${e.name} ${e.muscle} ${(e.more || []).join(' ')} ${e.equip}`.toLowerCase().includes(w)) : likeness(s.like, e.name) < 2)) : [];
  const shown = s.like ? [...list, ...lib].sort((a, b) => likeness(s.like, a.name) - likeness(s.like, b.name) || !!b.gear - !!a.gear) : list;
  const done = names => { closeSheet(); s.pick(names); }, tap = e => (!s.pick ? openSheet('exercise', {name: e.name}) : s.one ? done([e.gear ? e.name : addGear({...fromLibrary(e), by: 'library'})]) : setSel(sel.includes(e.name) ? sel.filter(x => x !== e.name) : [...sel, e.name]));
  const added = n => { if (s.one) done([n]); else if (s.pick) setSel(x => (x.includes(n) ? x : [...x, n])); };
  return html`<${Sheet} title=${s.pick ? (s.one ? 'Replace with' : 'Add exercise') : 'My exercises'} foot=${sel.length > 0 && html`<button class="btn main" onClick=${() => done(sel)}>Add ${plural(sel.length, 'exercise')}</button>`}>
    ${!all.length && html`<p class="grey" style="margin:4px 0 14px">Nothing here yet. Add what you use as you go: photograph machines, and type anything with dumbbells, bars, cables or your bodyweight.</p>`}
    <div style="margin-top:8px"><${AddGear} pick=${s.pick ? added : null} noPhoto=${!!s.pick && (!live || s.one)}/></div>${s.pick && !live && html`<p class="hint">To photograph a machine, go to My exercises on the Train tab.</p>`}<${WaitingGear}/>
    ${(all.length > 5 || s.like) && html`<input class="text" style="margin:14px 0 10px" type="search" aria-label=${s.like ? 'Search all exercises' : 'Search my exercises'} placeholder="Search" value=${q} onInput=${e => setQ(e.target.value)}/>`}
    ${gear.gyms.length > 1 && html`<${Pills} style="margin-top:10px" items=${[['', 'All gyms'], ...gear.gyms.map(x => [x.id, x.name])]} on=${gym} pick=${setGym}/>`}
    <div style="margin-top:8px">${shown.map(e => html`<button class=${'ex ' + (sel.includes(e.name) ? 'on' : '')} key=${e.name} aria-pressed=${s.pick ? sel.includes(e.name) : undefined} onClick=${() => tap(e)}><${Mini} e=${e}/><span><b>${e.name}</b><small>${(e.gear ? [e.muscle, gymName(e.gear.gym), recent(e) || (e.used && `done ${plural(e.used.n, 'time')}`)] : [e.muscle, 'from the library']).filter(Boolean).join(', ')}</small></span>${sel.includes(e.name) && html`<${Icon} n="check" s=${22}/>`}</button>`)}</div>
    ${(all.length > 0 || s.like) && !shown.length && html`<p class="grey">No match.</p>`}${!s.pick && html`<button class="btn" style="margin-top:14px" onClick=${() => openSheet('import')}>Bring in past workouts</button><button class="btn" onClick=${() => openSheet('gyms')}>My gyms</button>`}<//>`;
}
/** The moving figure on an exercise's page, and what to do when it's missing or wrong. */
function Picture({e}) {
  const {spec, fits} = pictureOf(e.name), g = e.gear, own = g && ownMove(g) && aiReady(), busy = g && drawing.has(g.id), saved = g && g.pose, open = () => openSheet('move', {id: g.id});
  return html`${spec && html`<${Figure} spec=${spec} name=${e.name}/>`}${saved && saved.source && spec && html`<p class="hint"><${AiMade} saved=${saved}/> ${saved.source}.</p>`}${own && spec && saved && saved.source && html`<button class="more blue" style="margin-right:20px" onClick=${() => setPose(g.id, {fits: 'none'})}>Looks wrong</button>`}${busy ? html`<p class="hint" role="status">Working out how it moves</p>` : html`
    ${spec && fits === 'close' && html`<p class="hint">Close, not an exact match.</p>`}
    ${g && g.poseWait && html`<p class="hint">Its animation will be made when you're back online.</p>`}
    ${own && fits === 'none' && html`<p class="hint">No animation moves like this one yet.</p>`}
    ${own && saved && saved.check && html`<button class="btn main" style="margin-top:12px" onClick=${open}>Check this animation</button>`}
    ${own && (fits === 'unknown' || fits === 'none') && html`<button class="btn" style="margin-top:12px" onClick=${() => { askPose(g.id); open(); }}>${fits === 'none' ? 'Try again' : 'Make an animation'}</button>`}
    ${own && spec && !(saved && saved.check) && html`<button class="more blue" onClick=${() => { if (fits === 'name') askPose(g.id); open(); }}>${fits === 'name' ? 'Wrong movement? Match it again' : 'Change this animation'}</button>`}
    ${own && drawError && html`<p class="fail">${drawError}</p>`}`}`;
}
/** How to set up and do it, under the figure, with anything read off your machine's own sticker. */
function HowTo({e}) {
  const {spec, fits} = pictureOf(e.name), cues = spec && fits !== 'close' && !spec.made && !spec.bare && (MACHINE_CUES[(e.gear && e.gear.type) || e.name] || cuesFor(spec)), note = plateNote(spec), sticker = e.gear && e.gear.setup;
  return html`${sticker && html`<div class="card cues"><p><b>From your machine's sticker</b> ${sticker}</p></div>`}
    ${(cues || note) && html`<div class="card cues">${cues && html`${['Set up', 'Do', 'Avoid'].map((t, i) => html`<p><b>${t}</b> ${cues[i]}</p>`)}`}${note && html`<p>${note}</p>`}</div>`}`;
}
/** Sleds weigh different amounts, so only what you add is counted. */
const plateNote = spec => (spec && ['leg_press', 'hack_squat'].includes(spec.movement) ? 'Count only what you add: plates, or the pin number on the stack (the pile of plates), not the sled (the part that slides). Safety catches hold the sled: turn them out to start and back in to finish. Machines differ, so check yours.' : '');
/** Your photo of it if there is one, else a still of the figure. */
function Mini({e}) {
  if (e.gear && e.gear.photo && Native.hasPhoto(e.gear.photo)) return html`<img class="still" src=${`thumb/${e.gear.photo}`} alt=""/>`;
  const {spec} = pictureOf(e.name);
  return spec && html`<${Still} spec=${spec}/>`;
}
function Exercise({s: {name}}) {
  const e = findExercise(name), h = exerciseHistory(e.gear ? tracked() : training.list, name), views = {w: [['e1rm', 'Max for 1 rep (est.)'], ['top', 'Heaviest'], ['volume', 'Total lifted']], b: [['reps', 'Most reps']], t: [['secs', 'Longest']], d: [['secs', 'Longest']]}[e.kind];
  const high = e.kind === 'w' && !assisted(name) && highReps(h), reps = high ? repsAtWeight(h) : null, hand = e.kind === 'w' && eachHand(name) ? ' each hand' : '';
  const apart = balance(h.map(x => x.w), name, e.kind);
  const [mean, setMean] = useState(false), [many, setMany] = useState(30), mine = prs().best.find(x => x.ex === name), plainly = [e.muscle, ...(e.more || [])].filter(m => MUSCLE_MEANS[m]);
  // Over 15 reps an estimated max says little, so those lifts show reps at a weight instead.
  const shownViews = assisted(name) ? [['reps', 'Most reps'], ['help', 'Least help']] : high ? views.slice(1) : views;
  const most = maxes(h), [v, setV] = useState(shownViews[0][0]), fmt = (k, x) => (!x && k !== 'help' ? '–' : k === 'reps' ? String(Math.round(x)) : k === 'secs' ? mmss(x) : kgText(Math.round(x * 10) / 10)), scale = settings.lb && v !== 'reps' && v !== 'secs' ? 2.20462 : 1;
  const rows = h.filter(x => x[v] > 0 || (v === 'help' && x.help === 0)).map(x => ({t: x.t, v: x[v] * scale, label: dayName(dayKey(new Date(x.t)))}));
  return html`<${Sheet} title=${name} right=${e.gear && html`<button class="blue tb" onClick=${() => openSheet('editgear', {id: e.gear.id})}>Edit</button>`}><p class="grey">${[e.muscle, ...(e.more || [])].join(', ')}${e.equip && e.equip !== 'None' ? `. ${e.equip}` : ''}${e.gear && e.gear.gym ? ` at ${gymName(e.gear.gym)}` : ''}${plainly.length > 0 && html` <button class="what blue" aria-expanded=${mean} onClick=${() => setMean(!mean)}>Where's that?</button>`}</p>
    ${mean && html`<div class="card cues">${plainly.map(m => html`<p><b class="sb">${m}</b> ${MUSCLE_MEANS[m]}</p>`)}</div>`}
    <${Picture} e=${e}/><${HowTo} e=${e}/>${e.gear && e.gear.photo && Native.hasPhoto(e.gear.photo) && html`<img class="gearpic" src=${`photo/${e.gear.photo}`} alt="Your photo of it"/>`}
    ${!h.length ? html`<div class="card empty" style="margin-top:14px"><p class="grey">Log this once to start its history.</p></div>${e.gear && html`<${GearStory} g=${e.gear}/>`}` : html`
      <div class=${'card total ' + ((most && shownViews[0][0] === 'e1rm') || high ? 'two' : 'three')} style="margin-bottom:12px">${reps && [[`Best at ${kgText(reps.kg)}${hand}`, reps.best], [`Latest at ${kgText(reps.kg)}${hand}`, reps.now]].map(([t, n]) => html`<div class="stat"><small>${t}</small>${plural(n, 'rep')}</div>`)}${shownViews.map(([k, t]) => k === 'e1rm' && most ? [[`Best max for 1 rep${hand}`, most.best], [`Latest max for 1 rep${hand}`, most.latest]].map(([name, x]) => html`<div class="stat"><small>${name}</small>${fmt(k, x)}</div>`) : html`<div class="stat"><small>${k === 'volume' ? 'Best session total' : `${t}${k === 'top' ? hand : ''}`}</small>${fmt(k, Math[k === 'help' ? 'min' : 'max'](...h.map(x => x[k])))}</div>`)}</div>
      ${rows.length > 1 && html`${shownViews.length > 1 && html`<${Seg} name="Chart" items=${shownViews} on=${v} pick=${setV}/>`}<div class="card"><${Line} key=${v} rows=${rows} fmt=${x => fmt(v, x / scale)} label=${name} date=${t => shortDate(t, rows[rows.length - 1].t - rows[0].t > 300 * 86400000)}/></div>`}
      ${apart && html`<h2>Left and right</h2><div class="card total two" style="margin-top:0">${SIDES.map(([k, n]) => html`<div class="stat"><small>Best ${n} lately</small>${setText(apart[k], e.kind)}</div>`)}</div><p class="hint">${apart.weak ? `Your ${apart.weak} is behind. ${gapText(apart, e.kind)} Suggested weights go by the weaker side.` : 'Your sides are about even.'} From your last ${plural(apart.n, 'set')} logged this way.</p>`}
      ${e.gear && html`<${GearStory} g=${e.gear}/>`}${mine && html`<h2>PRs</h2><div class="card tight"><${PrRows} x=${mine}/></div>`}<h2>History</h2><${LoggedRow} ex=${name}/>${[...h].reverse().slice(0, many).map(x => html`<button class="card rec" key=${x.w.id} onClick=${() => { const l = blocksOf(x.w), bi = l.findIndex(b => b.ex === name); openSetAt(x.w.id, [bi, [...prSets(x.w, l[bi])][0] ?? 0]); }}><b>${dayName(dayKey(new Date(x.t)))}${prsIn(x.w).some(r => r.ex === name) && html`<${Pr}/>`}</b><small>${x.sets.map(s => `${s.warm ? 'Warm-up ' : ''}${setText(s, e.kind, assisted(name), s.side, !!hand)}`).join(', ')}</small></button>`)}${h.length > many && html`<button class="btn" onClick=${() => setMany(many + 60)}>Show more</button>`}`}<//>`;
}

/* ---------- routines ---------- */
function Routine({s}) {
  const old = routines.list.find(r => r.id === s.id), [r, setR] = useState(old || {id: uid(), name: '', blocks: []}), [open, setOpen] = useState(null), blocks = b => setR(x => ({...x, blocks: b}));
  const save = () => { const mine = {...r, name: r.name.trim() || 'Routine'}; saveRoutines(old ? routines.list.map(x => (x.id === r.id ? mine : x)) : [...routines.list, mine]); closeSheet(); };
  return html`<${Sheet} title=${old ? 'Edit routine' : 'New routine'} right=${html`<button class="pill on" disabled=${!r.blocks.length} onClick=${save}>Save</button>`}>
    <input class="text" style="margin:8px 0 14px" aria-label="Routine name" placeholder="Name, e.g. Push day" value=${r.name} onInput=${e => setR({...r, name: e.target.value})}/>
    ${r.blocks.map((b, i) => { const t = blockTools(r.blocks, i, blocks), ex = findExercise(b.ex), n = b.sets.length; return html`<div class="card item" key=${b.id}><header><div><strong>${b.ex}</strong><p class="why">${[`${countText(b.sets)}${b.hi ? ` of ${repText(b, ex.kind)}` : ''}`, restOf(b) ? `${mmss(restOf(b))} rest` : 'no timer', lightText(b), b.ss && `superset ${b.ss}`].filter(Boolean).join(', ')}</p>${b.note && html`<p class="why">${b.note}</p>`}</div><button class="round" style="background:none" aria-expanded=${open === b.id} aria-label=${`Options for ${b.ex}`} onClick=${() => setOpen(open === b.id ? null : b.id)}><${Icon} n="more"/></button></header>
      ${open === b.id && html`<div class="edit"><div class="f"><span class="l">Sets</span><span class="near"><button aria-label="Fewer sets" onClick=${() => n > 1 && t.put({sets: b.sets.slice(0, -1)})}>−</button><b>${n}</b><button aria-label="More sets" onClick=${() => t.put({sets: [...b.sets, {type: 'normal', kg: null, reps: b.hi || null}]})}>+</button></span></div>
        ${ex.kind !== 'd' && html`<div class="f"><span class="l">${ex.kind === 't' ? 'Seconds' : 'Reps'}, from and to${ex.kind !== 't' && html`<small>Leave empty to let the app decide</small>`}</span><input class="sm" key=${'l' + b.lo} inputmode="numeric" aria-label="From" defaultValue=${b.lo || ''} onChange=${e => { const lo = whole(e.target.value) || null; t.put({lo, hi: lo ? Math.max(lo, b.hi || lo) : b.hi}); }}/><input class="sm" key=${'h' + b.hi} inputmode="numeric" aria-label="To" defaultValue=${b.hi || ''} onChange=${e => { const hi = whole(e.target.value) || null; t.put({hi, lo: hi ? Math.min(b.lo || hi, hi) : null, sets: b.sets.map(x => ({...x, reps: hi}))}); }}/></div>`}
        ${ex.kind !== 'd' && html`<${Check} id=${'s' + b.id} name="One side at a time" on=${b.side ?? sideFor(b.ex)} set=${side => t.put({side})}/>`}<div class="f"><span class="l">Rest</span><${RestPick} v=${restOf(b)} set=${rest => t.put(restChoice(rest))}/></div><div class="f"><label for=${'n' + b.id}>Pinned note</label><input id=${'n' + b.id} class="wide" defaultValue=${b.note} onChange=${e => t.put({note: e.target.value.trim()})}/></div>
        <div class="two"><button class="btn" disabled=${!i} onClick=${() => t.move(-1)}>Move up</button><button class="btn" disabled=${i === r.blocks.length - 1} onClick=${() => t.move(1)}>Move down</button></div>
        ${i < r.blocks.length - 1 && html`<button class="btn" onClick=${t.join}>${t.joined ? 'Split the superset' : 'Superset with the next exercise'}</button>`}<button class="btn bad" onClick=${t.drop}>Remove</button></div>`}</div>`; })}
    <button class="btn" style="margin-top:14px" onClick=${() => openSheet('exercises', {pick: names => setR(x => ({...x, blocks: [...x.blocks, ...names.map(n => ({id: uid(), ex: n, note: '', rest: 0, ss: '', lo: null, hi: null, sets: [1, 2, 3].map(() => ({type: 'normal', kg: null, reps: null}))}))]}))})}>Add exercises</button>
    ${old && html`<${Sure} text="Delete routine" act=${() => { saveRoutines(routines.list.filter(x => x.id !== r.id)); closeSheet(); }}/>`}<//>`;
}
function Coach() {
  const logged = training.list.length, [a, setA] = useState({goal: trainGoal().name, days: (profile || {}).sessions || 3, minutes: 60, experience: logged < 12 ? 'New to it' : logged < 100 ? 'Some experience' : 'Experienced', note: ''}), p = draftPlan, set = o => setA({...a, ...o}), one = l => l.map(x => [x, x]);
  const keep = () => { saveRoutines([...routines.list, ...p.days.map(d => ({id: uid(), name: d.name, blocks: d.blocks.map(b => ({id: uid(), ...b}))}))]); draftPlan = null; closeSheet(); };
  if (p && p.status === 'working') return html`<${Sheet} title="Make it with AI"><${Working} text="Writing your routines. This can take a minute."/><//>`;
  if (p && p.status === 'done') return html`<${Sheet} title="Your plan"><p class="lead">${p.summary}</p>${p.gaps && html`<p class="hint warn">${p.gaps}</p>`}${p.days.map(d => html`<div class="card item"><strong class="wh">${d.name}</strong>${d.blocks.map(b => html`<p class="ds2"><b class="sb">${b.ex}</b><small>${working(b.sets)} × ${repText({...b, side: sideFor(b.ex)}, findExercise(b.ex).kind)}, ${restText(restOf(b))}${lightText(b) ? `, ${lightText(b)}` : ''}${b.ss ? `, superset ${b.ss}` : ''}${b.note ? `. ${b.note}` : ''}</small></p>`)}</div>`)}
    <${ByAi} more="Swap anything that hurts or doesn't suit you, and see a professional about injuries."/>
    <button class="btn main" style="margin-top:16px" onClick=${keep}>Save ${plural(p.days.length, 'routine')}</button><button class="btn" onClick=${() => { draftPlan = null; redraw(); }}>Change what I asked for</button><//>`;
  const n = gear.list.length, few = n < 4;
  const why = !aiReady() ? 'A plan is written by an AI service, and none is set up.' : few ? `A plan needs at least 4 exercises. You have ${n}, so add ${4 - n} more.` : '';
  const foot = html`${why && html`<p class="why-not">${why}</p>`}<button class="btn main" disabled=${!!why} onClick=${() => planRoutines({goal: a.goal, days_a_week: a.days, minutes_per_session: a.minutes, experience: a.experience, notes: a.note.trim()})}>Make my plan</button>`;
  return html`<${Sheet} title="Make it with AI" foot=${foot}>${p && html`<p class="fail">${p.error}</p>`}
    ${why ? html`<p class="lead">${why}${!aiReady() && few ? ` It also needs at least 4 exercises, and you have ${n}.` : ''}</p>${!n && html`<button class="btn main" style="margin-top:12px" onClick=${() => swapSheet('starter')}>First time? Start here</button>`}${few && html`<button class="btn" style="margin-top:10px" onClick=${() => swapSheet('exercises')}>Add exercise</button>`}${!aiReady() && html`<button class="btn" style="margin-top:10px" onClick=${() => openSheet('settings')}>Add an AI service</button>`}` : html`<p class="grey">Built from the ${n} exercises in My exercises.</p>`}
    <h2>Goal</h2><${Pills} items=${one(TRAIN_GOALS.map(g => g.name))} on=${a.goal} pick=${goal => set({goal})}/>
    <h2>Days a week</h2><${Pills} items=${one([1, 2, 3, 4, 5, 6])} on=${a.days} pick=${days => set({days})}/><h2>Time per session</h2><${Pills} items=${[30, 45, 60, 75, 90].map(x => [x, `${x} min`])} on=${a.minutes} pick=${minutes => set({minutes})}/>
    <h2>Experience</h2><${Pills} items=${one(['New to it', 'Some experience', 'Experienced'])} on=${a.experience} pick=${experience => set({experience})}/>
    <h2>Anything else?</h2><textarea class="text" aria-label="Anything else" placeholder="Injuries, exercises you love or hate, muscles to focus on" value=${a.note} onInput=${e => set({note: e.target.value})}/><//>`;
}
