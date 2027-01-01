'use strict';
/* Adding and looking after equipment: photograph a machine's sticker, or type an exercise. */
const longDate = t => new Date(t).toLocaleDateString(undefined, {day: 'numeric', month: 'short', year: 'numeric'});
const share = v => `${Math.round(v * 100)}%`;
/** Whole percentages that still add to 100: what rounding down leaves over goes to the largest remainders. */
function percents(vals) {
  const out = vals.map(v => Math.floor(v * 100 + 1e-9)), left = Math.round(vals.reduce((a, b) => a + b, 0) * 100) - out.reduce((a, b) => a + b, 0);
  vals.map((v, i) => [i, v * 100 - out[i]]).sort((a, b) => b[1] - a[1] || a[0] - b[0]).slice(0, Math.max(0, left)).forEach(([i]) => { out[i]++; });
  return out;
}
const shareRows = m => { const rows = byShare(m), pc = percents(rows.map(r => r[1])); return rows.map(([name, v], i) => ({name, v, text: `${pc[i]}%`})); };

/** Type what you're doing and pick the match. Nothing leaves the phone unless nothing fits. */
function TypeBox({start = '', chose, none, noneText}) {
  const [t, setT] = useState(start), found = matchText(t);
  return html`<input class="text" style="margin:12px 0 10px" aria-label="Exercise" placeholder="e.g. incline dumbbell press" value=${t} onInput=${e => setT(e.target.value)}/>
    ${found.length > 0 && html`<div>${found.map(e => [e, typedAs(e, t)]).map(([e, d]) => html`<button class="ex" key=${e.name} onClick=${() => chose({...onMine(d), by: 'text'})}><span><b>${d.name}</b><small>${[e.muscle, ...(e.more || [])].join(', ')}</small></span><${Icon} n="next" s=${18}/></button>`)}</div>`}
    ${t.trim().length > 2 && html`<button class="btn" style="margin-top:14px" onClick=${() => none(t.trim())}>${found.length ? 'None of these' : noneText}</button>`}`;
}
const blankGear = (name, equip = 'Machine') => ({name, type: null, equip, kind: 'w', main: [], help: [], step: usualStep(equip), by: 'text'});

/** The optional second photo, for a machine the app has no animation for. */
function WholeShot({id, act}) {
  if (!aiReady()) return null;
  return html`<h2>How it moves</h2>${id && Native.hasPhoto(id) && html`<img class="gearpic" src=${`photo/${id}`} alt="Your photo of the whole machine"/>`}
    <button class="btn snap" onClick=${act}><${Icon} n="camera" s=${20}/>${id ? 'Retake the whole machine' : 'Photograph the whole machine'}</button>
    <p class="hint">Optional. Take it from where you'd sit or stand, so the seat, pads and handles show how you move on it. The photo goes to your AI service.</p>`;
}

/** Check and change everything about an item before it's saved. */
function GearForm({d, photo, save, text, whole}) {
  const [g, setG] = useState({gym: gymName(gymNow()), ...d}), [more, setMore] = useState(!d.main.length && !d.type), put = c => setG({...g, ...c}), free = isFree(g), auto = gymName(gymNow()), [typed, setTyped] = useState(false), real = g.kind === 'w' || g.kind === 'b';
  // The gym fills itself in once it's known, unless you're editing or have typed one.
  useEffect(() => { if (!d.id && !free && settings.locate && !freshPlace()) locateGym(); }, []);
  useEffect(() => { if (!d.id && !typed && auto && auto !== g.gym) put({gym: auto}); }, [auto]);
  const map = startMap(g.main, g.help, g.type), turn = m => put(g.main.includes(m) ? {main: g.main.filter(x => x !== m), help: [...g.help, m]} : g.help.includes(m) ? {help: g.help.filter(x => x !== m)} : {main: [...g.main, m]});
  const [extra, setExtra] = useState(!!d.id), tucked = !extra && (!free || g.kind === 'w');
  const need = !g.name.trim() ? 'Give it a name' : real && !g.main.length ? 'Pick at least one main muscle' : '';
  return html`${photo && html`<img class="gearpic" src=${`photo/${photo}`} alt="Your photo"/>`}
    <div class="card tight"><div class="f"><label for="gn">Name</label><input id="gn" class="wide" value=${g.name} onInput=${e => put({name: e.target.value})}/></div>
      ${!free && extra && html`<div class="f"><label for="gg">Gym</label><input id="gg" class="wide" placeholder=${placing ? 'Finding your gym' : 'Which gym?'} value=${g.gym} onInput=${e => { setTyped(true); put({gym: e.target.value}); }}/></div>`}
      ${g.kind === 'w' && extra && html`<div class="f"><label for="gs">Smallest jump in weight</label><input id="gs" inputmode="decimal" defaultValue=${lift(g.step)} onChange=${e => put({step: unlift(e.target.value) || g.step})}/><em>${liftUnit()}</em></div>`}
      ${g.kind !== 'd' && html`<${Check} id="g1" name="One side at a time" about="Logs left and right apart" on=${g.side ?? oneSided(g.name)} set=${side => put({side})}/>`}</div>
    ${tucked && html`<button class="btn" style="margin-top:10px" aria-expanded="false" onClick=${() => setExtra(true)}>More: ${free ? 'weight jumps' : g.gym ? `at ${g.gym}, weight jumps` : 'gym, weight jumps'}</button>`}
    ${!free && extra && gear.gyms.length > 1 && html`<${Pills} style="margin-top:10px" items=${gear.gyms.map(x => [x.name, x.name])} on=${g.gym} pick=${gym => { setTyped(true); put({gym}); }}/>`}
    ${!free && extra && !d.id && !g.gym && html`<button class="btn" style="margin-top:10px" disabled=${!!placing} onClick=${() => { if (!settings.locate) saveSettings({locate: true}); locateGym(true); }}>${placing ? 'Finding where you are' : 'Use my location'}</button>${placeNote ? html`<p class="hint" role="status">${placeNote}</p>` : !settings.locate && html`<p class="hint">Name this gym once and it will be recognised when you come back.</p>`}`}
    ${!free && extra && html`<p class="hint">Each machine is tracked on its own, as the same kind can feel different at another gym.</p>`}${real && html`<h2>Muscles it starts on</h2>${Object.keys(map).length > 0 && html`<div class="card"><${HBars} rows=${shareRows(map)}/></div>`}
      ${more ? html`<p class="hint">Tap once for a main muscle, twice for a helping one.</p><div class="pills">${GROUPS.map(m => html`<button class=${`pill ${g.main.includes(m) ? 'on' : g.help.includes(m) ? 'half' : ''}`} aria-label=${`${m}, ${g.main.includes(m) ? 'main' : g.help.includes(m) ? 'helping' : 'not used'}`} onClick=${() => turn(m)}>${m}</button>`)}</div>` : html`<button class="btn" style="margin-top:10px" onClick=${() => setMore(true)}>Change the muscles or type</button>`}`}
    ${more && html`<h2>Equipment</h2><${Pills} items=${EQUIPMENT.filter(x => x !== 'None').map(x => [x, x])} on=${g.equip} pick=${equip => put({equip, step: g.step === usualStep(g.equip) ? usualStep(equip) : g.step})}/><h2>What you log</h2><${Pills} items=${Object.entries(KINDS)} on=${g.kind} pick=${kind => put({kind})}/>`}
    ${whole && real && !clipFor(g.name, g.equip) && !g.type && html`<${WholeShot} id=${whole.id} act=${() => whole.take(g)}/>`}
    ${need && html`<p class="hint warn">${need}</p>`}<button class="btn main" style="margin-top:20px" disabled=${!!need} onClick=${() => save(g)}>${text}</button>`;
}

/** After the camera, or after typing something the library doesn't have. s = {id (pending)} or {pick (called with the new name)}. */
function NewGear({s}) {
  const p = s.id ? gear.pending.find(x => x.id === s.id) : null, [d, setD] = useState(null), [closing, setClosing] = useState(false), [asGear, setAsGear] = useState(false);
  if (closing) return null;
  if (s.id && !p) return html`<${Sheet} title="Add exercise"><p class="grey">This one is already sorted.</p><//>`;
  const photo = p && p.photos[0], live = p && p.live && active && !active.editing, it = d || (p && p.status === 'read' ? {...p.read, by: photo ? 'photo' : 'text'} : null);
  // the second photo waits with the sticker's. Something only typed gets a waiting entry to hold it, with what's on the form so far
  const whole = {id: p && p.whole, take: g => {
    const id = p ? p.id : uid();
    if (p) setPending(id, {read: g, status: 'read'}); else { saveGear({pending: [...gear.pending, {id, photos: [], note: g.name, status: 'read', read: g, live: !!s.live}]}); swapSheet('newgear', {id, pick: s.pick}); }
    snapWhole({pending: id});
  }};
  const save = g => {
    const name = addGear({...g, photo, whole: p && p.whole});
    setClosing(true);
    if (p) dropPending(p.id, [photo, p.whole]);
    if (live) saveActive({...active, blocks: [...active.blocks, newBlock(name)]});
    closeSheet();
    if (s.pick || (p && p.pick)) (s.pick || (() => {}))(name);
    if (!live) notice(`Added ${name}`);
    const added = gearOf(name);
    // show the animation for a look before it's relied on, unless a set is being logged or a list is waiting for the name
    if (!live && !s.pick && added && needsMove(added) && aiReady()) openSheet('move', {id: added.id});
  };
  const unknown = t => { if (!aiReady()) return setD(blankGear(t, photo ? 'Machine' : 'Other'));
    if (p) { setPending(p.id, {note: t}); identify(p.id); } else { const id = uid(); saveGear({pending: [...gear.pending, {id, photos: [], note: t, status: 'typed', live: !!s.live}]}); swapSheet('newgear', {id, pick: s.pick}); identify(id); } };
  // Much the same machine as one already there: offer that one, so its history stays together.
  const twin = it && gear.list.find(x => (it.type && x.type === it.type && sameSides(x.name, it.name)) || x.name.toLowerCase() === it.name.trim().toLowerCase());
  const useTwin = () => {
    const keep = !twin.photo && photo;
    setClosing(true);
    if (keep || (it.setup && !twin.setup)) editGear(twin.id, {...(keep ? {photo} : {}), ...(it.setup && !twin.setup ? {setup: it.setup} : {})});
    if (p) dropPending(p.id, keep);
    if (live && !active.blocks.some(b => b.ex === twin.name)) saveActive({...active, blocks: [...active.blocks, newBlock(twin.name)]});
    closeSheet();
    if (s.pick) s.pick(twin.name);
    if (!live) notice(`Using ${twin.name}`);
  };
  const back = it && !d && p ? () => setPending(p.id, {status: 'typed'}) : d ? () => setD(null) : null;
  // A sport or a class isn't a lift, so the offer is to log a session of it.
  const sport = it && it.sport && !asGear, logIt = () => { setClosing(true); if (p) dropPending(p.id); swapSheet('sport', {guess: sportGuess(it.name)}); };
  return html`<${Sheet} title=${sport ? 'Sport or activity' : it ? 'Check this is right' : photo ? 'What is it?' : 'Type an exercise'} back=${back}>
    ${sport ? html`<p class="lead">${it.name} isn't a lift.</p><p class="grey" style="margin-bottom:14px">Log it as a session, with how long it took and how hard it felt.</p><button class="btn main" onClick=${logIt}>Log sport</button><button class="btn" onClick=${() => setAsGear(true)}>Add it as an exercise instead</button>`
      : it ? html`${it.type && html`<p class="grey" style="margin-top:4px">Recognised as ${it.type}${it.brand ? `, made by ${it.brand}` : ''}.${oneSided(it.name) && !oneSided(it.type) ? ' Left and right are logged separately.' : ''}${it.mine ? ` Gym and weight jumps come from your ${it.mine}.` : ''}</p>`}${twin && html`<div class="card warnc" style="margin-bottom:12px"><b>You already have ${twin.name}${twin.gym ? ` at ${gymName(twin.gym)}` : ''}</b><p>Use that one to keep its history together. Add this only if it's a different machine.</p><button class="btn" style="margin-top:10px;background:var(--raise)" onClick=${useTwin}>Use that one</button></div>`}<${GearForm} key=${it.name} d=${it} photo=${photo} whole=${whole} save=${save} text=${live || s.live ? 'Add to workout' : 'Add'}/>`
      : p && p.status === 'working' ? html`${photo && html`<img class="gearpic" src=${`photo/${photo}`} alt="Your photo"/>`}<${Working} text=${photo ? 'Reading the sticker' : 'Working out which muscles it uses'}/><button class="btn" style="margin-top:12px" onClick=${() => setPending(p.id, {status: 'typed'})}>Type it instead</button>`
      : html`${photo && html`<img class="gearpic" src=${`photo/${photo}`} alt="Your photo"/>`}${p && p.error && html`<p class="fail">${p.error}</p>`}${photo && !aiReady() && html`<p class="hint">Without an AI service the sticker can't be read, so type what it says.</p>`}
        <${TypeBox} key=${p ? p.id : 't'} start=${p ? p.note : ''} chose=${setD} none=${unknown} noneText=${aiReady() ? 'Work out what it uses' : 'Set it up yourself'}/>
        ${photo && aiReady() && html`<button class="btn" onClick=${() => identify(p.id)}>Read the photo again</button>`}`}
    ${p && p.status !== 'working' && html`<${Sure} text="Throw this away" act=${() => { setClosing(true); dropPending(p.id); closeSheet(); }}/>`}<//>`;
}
function EditGear({s: {id}}) {
  const g = gear.list.find(x => x.id === id);
  if (!g) return null;
  const top = Math.max(0, ...Object.values(g.start)), d = {...g, step: settings.lb ? g.step : stepOf(g), gym: gymName(g.gym), main: Object.keys(g.start).filter(m => g.start[m] >= top - 0.001), help: Object.keys(g.start).filter(m => g.start[m] < top - 0.001)};
  const save = x => {
    const at = isFree(x) ? '' : (x.gym || '').trim(), gym = at ? gymNamed(at) : null;
    const start = startMap(x.main, x.help);
    editGear(id, {name: x.name.trim(), gym, ...(x.step !== d.step ? {step: x.step, stepSet: true} : {}), equip: x.equip, kind: x.kind, ...(x.side !== d.side ? {side: x.side} : {}), ...(JSON.stringify(start) !== JSON.stringify(startMap(d.main, d.help)) ? {start} : {})});
    closeSheet(2); openSheet('exercise', {name: gear.list.find(y => y.id === id).name});
  };
  return html`<${Sheet} title="Edit"><${GearForm} d=${d} photo=${g.photo && Native.hasPhoto(g.photo) ? g.photo : null} whole=${{id: g.whole, take: () => snapWhole({id})}} save=${save} text="Save"/>
    ${ownMove(g) && !clipFor(g.name, g.equip) && ['w', 'b'].includes(g.kind) && (aiReady() || g.pose) && html`<button class="btn" onClick=${() => openSheet('move', {id})}>${g.pose && g.pose.spec ? 'Change its animation' : 'Make its animation'}</button>`}
    <${Sure} text="Remove from my exercises" act=${() => { removeGear(id); closeSheet(2); }}/><p class="hint">Workouts you logged on it stay.</p><//>`;
}
/** The two ways in. pick is called with the new name, when a list is waiting for it. */
const AddGear = ({pick, live, noPhoto}) => html`${!noPhoto && html`<button class="btn main snap" onClick=${snapMachine}><${Icon} n="camera" s=${20}/>Photograph a machine's sticker</button>`}
  <button class="btn" onClick=${() => openSheet('newgear', {pick, live})}>Type an exercise</button>`;
const WaitingGear = () => gear.pending.map(p => html`<button class="card need" key=${p.id} onClick=${() => openSheet('newgear', {id: p.id})}><b>${p.status === 'working' ? 'Reading a sticker' : p.read ? `Check ${p.read.name}` : 'Finish adding a machine'}</b><small>${p.status === 'working' ? 'This takes a few seconds' : 'Tap to add it to My exercises'}</small></button>`);

/** Bringing in workouts from another app, and choosing whether the model learns from them. */
function Import() {
  const i = incoming, [all, setAll] = useState(false), [app, setApp] = useState(null), [offer, setOffer] = useState(null), here = feedOnly().length;
  // Workouts that come round again can become routines straight away.
  const shut = msg => { const again = toRepeat(training.list); if (again.length) setOffer({msg, again}); else { closeSheet(); notice(msg); } };
  const make = () => { saveRoutines([...routines.list, ...offer.again.map(r => ({id: uid(), name: r.name, blocks: r.blocks}))]); closeSheet(); notice(`Saved ${plural(offer.again.length, 'routine')}. They're on the Train tab.`); };
  useEffect(() => () => { incoming = null; }, []);
  const ex = i && i.status === 'ready' ? importedExercises(i.list) : [], odd = ex.filter(x => !x.as).length;
  if (offer) return html`<${Sheet} title="Make routines?"><p class="lead" role="status">${offer.msg}</p><p class="grey" style="margin:4px 0 14px">You repeat ${offer.again.length === 1 ? 'this workout' : 'these workouts'}. A routine starts it with your usual exercises and sets.</p>
    ${offer.again.map(r => html`<div class="card item"><b class="sb">${r.name}</b><p class="why">Done ${r.times} times. ${r.blocks.map(b => b.ex.replace(/ \(.*\)$/, '')).join(', ')}</p></div>`)}
    <button class="btn main" style="margin-top:14px" onClick=${make}>Make ${plural(offer.again.length, 'routine')}</button><button class="btn" onClick=${() => { closeSheet(); notice(offer.msg); }}>Not now</button><//>`;
  return html`<${Sheet} title="Bring in workouts">
    ${!i || i.status === 'failed' ? html`${i && html`<p class="fail" style="margin:4px 0 14px">${i.error}</p>`}<p class="grey" style="margin:4px 0 14px">Export your history from the app you used before, then choose that file here.</p>
        <button class="btn main" onClick=${() => Native.restore()}>Choose a file</button>${here > 0 && html`<button class="btn" onClick=${useFeed}>Use the ${plural(here, 'workout')} already in my feed</button>`}
        <h2>How to export it</h2><div class="card tight">${IMPORT_APPS.map(a => html`<button class="f lk" key=${a.app} aria-expanded=${app === a.app} onClick=${() => setApp(app === a.app ? null : a.app)}><span class="l">${a.app}${app === a.app && html`<small>${a.how}</small>`}</span><span style=${app === a.app ? 'display:flex;transform:rotate(180deg)' : 'display:flex'}><${Icon} n="down" s=${18}/></span></button>`)}</div>
        <p class="hint">Using something else? A CSV or JSON file with one row per set works too. If its headings aren't clear, they and up to 20 sample rows go to your AI service so it can tell what each column is. Your phone does the rest.</p>`
      : i.status === 'working' ? html`<${Working} text="Working out what each column means"/>`
      : i.status === 'unit' ? html`<p class="lead">${i.map.app ? `This ${i.map.app} file` : 'This file'} doesn't say which unit its weights are in. Which did you use?</p><button class="btn main" onClick=${() => finishRead(i.table, i.map, 'kg')}>Kilograms</button><button class="btn main" onClick=${() => finishRead(i.table, i.map, 'lb')}>Pounds</button>`
      : html`<p class="lead">${plural(i.list.length, 'workout')}${i.app ? ` from ${i.app}` : ''}, ${longDate(i.list[0].start)} to ${longDate(i.list[i.list.length - 1].start)}.</p>
        ${i.unread > 0 && html`<p class="hint warn">${plural(i.unread, 'row')} couldn't be read and ${i.unread === 1 ? 'is' : 'are'} left out.</p>`}
        ${i.order && i.order.ambiguous && html`<p class="hint" role="status">Dates read as ${i.dayFirst ? 'day/month/year' : 'month/day/year'}.</p><button class="btn" onClick=${() => i.redo(!i.dayFirst)}>Read as ${i.dayFirst ? 'month/day/year' : 'day/month/year'}</button>`}
        ${ex.some(x => eachHand(x.ex)) && html`<p class="hint">Dumbbell weights are kept as they are in the file and read as each hand. If yours were both added together, you can fix that next, from Train.</p>`}
        <h2>Check a workout</h2><div class="card">${briefSets(i.list[i.list.length - 1]).slice(0, 5).map(x => html`<p class="ds2">${x}</p>`)}</div>
        <h2>${plural(ex.length, 'exercise')}</h2><div class="card">${ex.slice(0, all ? 500 : 6).map(x => html`<p class="ds2"><b class="sb">${x.ex}</b><small>${plural(x.sets, 'set')}, ${x.as ? [x.as.muscle, ...(x.as.more || [])].join(', ') : 'muscles unknown'}</small></p>`)}${ex.length > 6 && !all && html`<button class="more blue" onClick=${() => setAll(true)}>Show all</button>`}</div>
        ${odd > 0 && html`<p class="hint">${plural(odd, 'exercise')} without muscles can still be logged. Set them in My equipment to get suggestions.</p>`}
        <button class="btn main" style="margin-top:18px" onClick=${() => shut(saveImport(true))}>Learn from these</button><p class="hint">Adds them to My exercises and uses the history for suggestions.</p>
        ${!i.here && html`<button class="btn" style="margin-top:14px" onClick=${() => shut(saveImport(false))}>Only show them in my feed</button>`}`}<//>`;
}

/* ---------- how older sets were written down (core/logged.js) ---------- */
/** "arm", "leg", "hand" or "side": what one of the two numbers was for. */
const limbOf = ex => (!sideFor(ex) ? 'hand' : /side plank|copenhagen/i.test(ex) ? 'side' : /^(Quads|Hamstrings|Glutes|Calves|Adductors|Abductors)$/.test(findExercise(ex).muscle) ? 'leg' : 'arm');
/** What was done to the past sets, in a few words. */
const saidText = (ex, how) => ({each: `for each ${limbOf(ex)}`, weight: 'weight was added up, so it was halved', reps: `${findExercise(ex).kind === 't' ? 'time' : 'reps'} were added up, so they were halved`, both: 'weight and reps were added up, so both were halved', unsure: 'left as it was'}[how] || '');
/** On an exercise's page: what was answered, or the question if it hasn't been. */
function LoggedRow({ex}) {
  const said = saidOf(ex), ask = toAsk().some(x => x.ex === ex);
  if (active || (!said && !ask)) return null;
  return html`<button class="card rec" onClick=${() => openSheet('logged', {ex})}><b>${ask ? `Were these for one ${limbOf(ex)} or both?` : 'How older sets were logged'}</b><small>${ask ? 'Answer once and your past sets are fixed to match' : `${upFirst(saidText(ex, said))}. Tap to change or undo`}</small></button>`;
}
/** Asks about one exercise at a time, shows what the answer would change, then rewrites the past sets. */
function Logged({s: {ex: only}}) {
  const [list] = useState(() => (only ? [only] : toAsk().map(x => x.ex))), [i, setI] = useState(0), ex = list[i], before = ex ? saidOf(ex) : '';
  const [picked, setPicked] = useState(before === 'unsure' || before === 'each' || !before ? before : 'together'), [part, setPart] = useState(null), [done, setDone] = useState([]);
  const undo = x => { sayLogged(x.ex, ''); setDone(done.filter(y => y !== x)); };
  if (!ex) return html`<${Sheet} title="Past sets checked" foot=${html`<button class="btn main" onClick=${() => closeSheet()}>Done</button>`}>
    <p class="grey" role="status" style="margin:4px 0 14px">${done.length ? 'Your records, ranks and suggested weights now go by these. You can change an answer later on the exercise\'s own page.' : 'Nothing was changed.'}</p>
    ${done.map(x => html`<div class="card routine" key=${x.ex}><span class="l"><b>${x.ex}</b><small>${upFirst(saidText(x.ex, x.how))}. ${plural(x.n, 'workout')}</small></span><button class="pill" aria-label=${`Undo ${x.ex}`} onClick=${() => undo(x)}>Undo</button></div>`)}<//>`;
  const e = findExercise(ex), blocks = resaid(ex, 'unsure').flatMap(x => blocksOf(x.was).filter(b => b.ex === ex).map(unsayBlock)), limb = limbOf(ex), can = couldAdd(ex, blocks.flatMap(b => b.sets)), timed = e.kind === 't';
  // Both can only have been added up where there are both. The likelier one is offered first: a pair of dumbbells by weight, one arm at a time by reps.
  const parts = [['weight', 'Weight', can.weight], ['reps', timed ? 'Time' : 'Reps', can.reps], ['both', 'Both', can.weight && can.reps]].filter(x => x[2]).map(x => x.slice(0, 2)), was = ['weight', 'reps', 'both'].includes(before) ? before : '';
  const add = [part, was, limb === 'arm' || !eachHand(ex) ? 'reps' : 'weight', 'weight', 'reps'].find(x => x && parts.some(p => p[0] === x)), how = picked === 'together' ? add : picked;
  const top = l => l.filter(s => s.type !== 'warmup')[0] || l[0], last = blocks[blocks.length - 1], s = last && top(last.sets), say = x => setText(x, e.kind, assisted(ex)), one = s && saidNumbers(s, add), p = how ? saidPreview(ex, how) : null, moves = p && p.sets > 0, tot = v => `${Math.round(settings.lb ? v * 2.20462 : v).toLocaleString('en-AU')} ${liftUnit()}`;
  if (!s) return html`<${Sheet} title="How was this logged?"><p class="grey">There are no older sets to check.</p><//>`;
  const next = () => { setPart(null); setI(i + 1); const to = list[i + 1]; if (!to) return; if (how === 'unsure') setPicked(''); const b = saidOf(to); if (b) setPicked(['each', 'unsure'].includes(b) ? b : 'together'); };
  const same = !!how && how === before, save = () => { if (only && same) return closeSheet(); const n = sayLogged(ex, how); if (only) { closeSheet(); return notice(how === 'unsure' ? 'Left as it was' : moves ? `Rewrote ${plural(n, 'workout')}` : 'Saved. Your numbers stay as they are'); } if (how !== 'unsure') setDone([...done, {ex, how, n}]); next(); };
  const foot = html`<button class="btn main" disabled=${!how} onClick=${save}>${!how ? 'Pick one' : same && only ? 'Keep this answer' : moves ? `Rewrite ${plural(p.n, 'workout')}` : how === 'unsure' ? 'Leave as it is' : 'Keep these numbers'}</button>`;
  return html`<${Sheet} title="How was this logged?" right=${list.length > 1 && html`<span class="grey">${i + 1} of ${list.length}</span>`} foot=${foot}>
    <h2 style="margin-top:8px">${ex}</h2><p class="grey" style="margin-bottom:4px">On ${longDate(p && p.rows[0] ? p.rows[0].t : resaid(ex, 'unsure').pop().was.start)} you logged <b class="sb">${say(s)}</b>. What was that for?</p>
    <${Choice} on=${picked === 'each'} name=${`Each ${limb}`} about=${limb === 'hand' ? `${kgText(s.kg || 0)} in each hand` : `${say(s)} on the left, then the same on the right`} pick=${() => setPicked('each')}/>
    <${Choice} on=${picked === 'together'} name=${limb === 'side' ? 'Both sides together' : `Both ${limb}s together`} about=${limb === 'hand' ? `${kgText(one.kg || 0)} in each hand, added up` : `${say({...s, ...one})} on each ${limb}, added up`} pick=${() => setPicked('together')}/>
    ${picked === 'together' && parts.length > 1 && html`<div class="addup"><small class="grey">What was added up?</small><${Seg} name="What was added up" items=${parts} on=${add} pick=${setPart}/></div>`}
    <${Choice} on=${picked === 'unsure'} name=${sideFor(ex) && !oneSided(ex) ? `I used both ${limb}s at once, or not sure` : 'Something else, or not sure'} about="Nothing changes" pick=${() => setPicked('unsure')}/>
    ${p && how !== 'unsure' && html`<h2>${!moves ? 'Your numbers stay' : same && only ? 'What was changed' : 'What will change'}</h2><div class="card">
      ${moves && p.rows.map(r => html`<p class="ds"><small class="grey when">${shortDate(r.t, true)}</small><span class="from">${say(r.was)}</span><b class="sb">${say(r.now)}</b></p>`)}
      <p class=${'grey' + (moves ? ' sumup' : '')}>${plural(p.n, 'workout')}, ${longDate(p.from)}${p.n > 1 ? ` to ${longDate(p.to)}` : ''}. Numbers will be for each ${limb}.${Math.round(p.was) !== Math.round(p.now) ? ` Total lifted goes from ${tot(p.was)} to ${tot(p.now)}, counting both ${limb}s.` : ''}${how === 'reps' || how === 'both' ? ' Odd numbers round down.' : ''}</p></div>
      <p class="hint">Records, ranks and suggested weights are worked out again. You can undo this at any time.</p>`}
    ${only && before && before !== 'unsure' && html`<button class="btn" style="margin-top:10px" onClick=${() => { const n = sayLogged(ex, ''); closeSheet(); notice(`Put ${plural(n, 'workout')} back as first logged`); }}>Undo and put back the first numbers</button>`}<//>`;
}

/** The model's view of one exercise: which muscles, how this machine compares, and why. */
function GearStory({g}) {
  const m = muscleMap(g), feel = modelled(g) ? machineFeel(g) : null, n = brain().m.s.seen[g.name] || 0, same2 = gear.list.filter(x => x.id !== g.id && x.type && x.type === g.type);
  const rg = modelled(g) ? rangeFor(g.name) : null;
  const most = Math.max(...Object.values(m.now)), uses = x => (m.now[x] ? 0.1 + 0.9 * m.now[x] / most : null);
  return html`${rg && html`<h2>Rep range</h2><button class="card rec" onClick=${() => openSheet('reps', {name: g.name})}><b>${repsText(rg.lo, rg.hi)}</b><small>${HOW[rg.how]}</small></button>`}${modelled(g) && html`<h2>Muscles</h2><div class="card"><${Guy} bg=${CARD} levels=${Object.fromEntries(GROUPS.map(x => [x, uses(x) || 0]))} label="Muscles this uses" fallback=${html`<${BodyMap} level=${uses} label="Muscles this uses"/>`}/><${HBars} rows=${(() => { const names = [...new Set([...byShare(m.now).map(x => x[0]), ...Object.keys(m.start)])], now = percents(names.map(x => m.now[x] || 0)), was = percents(names.map(x => m.start[x] || 0)); return names.map((x, i) => ({name: x, v: m.now[x] || 0, text: m.moved ? `${now[i]}%, started at ${was[i]}%` : `${now[i]}%`})); })()}/>
      <p class="hint">${m.moved ? 'Adjusted from how this and your other exercises have moved together. A muscle that started at zero is linked to it, which may not mean it trains it.' : 'The starting map. It only changes once your muscles have progressed at different enough rates to tell, which usually takes months.'}</p></div>`}
    ${modelled(g) && !isFree(g) && html`<h2>This machine</h2><div class="card"><p>${feel ? `You move about ${Math.abs(Math.round(feel.by * 100))}% ${feel.by >= 0 ? 'more' : 'less'} on it than on a typical one, give or take ${Math.round(feel.sd * 100)}%.` : `${n ? `${plural(n, 'session')} so far.` : 'Not used yet.'} After three sessions it will show how this machine compares with a typical one.`}</p>
      ${same2.length > 0 && html`<p class="hint">Learns together with ${same2.map(x => `${x.name}${x.gym ? ` at ${gymName(x.gym)}` : ''}`).join(' and ')}.</p>`}</div>`}`;
}
/* ---------- which gym ---------- */
/** Pick, add or detect the gym. Works for the workout in progress, or for the last gym used when there isn't one. */
function Gyms() {
  const [t, setT] = useState(''), on = gymNow(), add = () => { pickGym(gymNamed(t)); setT(''); };
  return html`<${Sheet} title=${active ? 'Which gym?' : 'My gyms'}>
    ${gear.gyms.length > 0 && html`<div class="card tight" style="margin-top:8px">${gear.gyms.map(g => html`<div class="f" key=${g.id}><button class="l gymb" aria-pressed=${on === g.id} onClick=${() => pickGym(g.id)}>${g.name}<small>${g.spot ? 'Recognised by location' : 'Location not saved'}</small></button>${on === g.id && html`<${Icon} n="check" s=${20}/>`}<button class="blue tb" aria-label=${`Edit ${g.name}`} onClick=${() => openSheet('gym', {id: g.id})}>Edit</button></div>`)}</div>`}
    <div class="gadd"><input class="text" aria-label="New gym" placeholder=${gear.gyms.length ? 'Add another gym' : 'Name your gym'} value=${t} onInput=${e => setT(e.target.value)}/><button class="btn main" disabled=${!t.trim()} onClick=${add}>Add</button></div>
    <h2>Location</h2><div class="card tight"><${Check} id="loc" name="Find my gym when I start a workout" about="You can still change it" on=${!!settings.locate} set=${locate => { saveSettings({locate}); if (locate) locateGym(true); }}/></div>
    <button class="btn" style="margin-top:10px" disabled=${!!placing} onClick=${() => locateGym(true)}>${placing ? 'Finding where you are' : 'Check where I am now'}</button>
    ${placeNote && html`<p class="hint" role="status">${placeNote}</p>`}
    <p class="hint">Your location is only checked then, never in the background. Each gym's spot stays on this device and in the backups you save. It isn't sent to your AI service.</p><//>`;
}
function Gym({s: {id}}) {
  const g = gear.gyms.find(x => x.id === id), p = herePlace(), [asked, setAsked] = useState(false), n = gear.list.filter(x => x.gym === id).length;
  useEffect(() => { if (asked && !placing && p) { editGym(id, {spot: p}); setAsked(false); } });
  if (!g) return html`<${Sheet} title="Gym"><p class="grey">This gym was removed.</p><//>`;
  return html`<${Sheet} title=${g.name}><div class="card tight" style="margin-top:8px"><div class="f"><label for="gy">Name</label><input id="gy" class="wide" defaultValue=${g.name} onChange=${e => e.target.value.trim() && editGym(id, {name: e.target.value.trim()})}/></div></div>
    <p class="hint">${n ? plural(n, 'machine') : 'No machines'} here. ${g.spot ? 'Its location is saved, so it can be recognised.' : 'Its location is not saved yet.'}</p>
    <button class="btn" disabled=${!!placing} onClick=${() => { place = null; setAsked(true); locateGym(true); }}>${placing ? 'Finding where you are' : "I'm here now, save this spot"}</button>${!placing && asked && !p && placeNote && html`<p class="hint warn">${placeNote}</p>`}
    ${g.spot && html`<button class="btn" onClick=${() => { const {spot, ...rest} = g; saveGear({gyms: gear.gyms.map(x => (x.id === id ? rest : x))}); }}>Forget its location</button>`}
    <${Sure} text="Remove this gym" act=${() => { removeGym(id); closeSheet(); }}/><p class="hint">Its machines stay in My exercises.</p><//>`;
}
showEdit = id => { const ex = gear.list.find(x => x.id === id); ui.after = [{kind: 'exercise', name: ex.name, key: uid()}, {kind: 'editgear', id, key: uid()}]; Native.go('train'); };
showGear = id => { const p = gear.pending.find(x => x.id === id); ui.after = [...(p.live && active ? [{kind: 'live', key: uid()}] : []), {kind: 'newgear', id, key: uid()}]; Native.go('train'); };
