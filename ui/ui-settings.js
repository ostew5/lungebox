'use strict';
/* Settings and AI services. */
/** A calorie goal under the person's floor: why it's too low, the floor in one tap, and a separate tap to keep a lower one. */
function LowCard({kcal, use, keep}) {
  const floor = myFloor(), plan = startingGoals(myProfile()), say = v => `${energy(v)} ${energyUnit()}`, other = v => (settings.kj ? `${Math.round(v).toLocaleString('en-AU')} kcal` : `${Math.round(v * 4.184).toLocaleString('en-AU')} kJ`);
  return html`<div class="card warnc low" role="alert"><b>${say(kcal)} (${other(kcal)}) a day is very low</b><p>Check you typed it in ${energyUnit()}. ${plan ? `At your size, you use about ${say(plan.rest)} a day lying still, before any walking or training. ` : ''}Eating under ${say(floor)} for long can cost you muscle, energy and health.</p>
    <button class="btn main" style="margin-top:10px" onClick=${() => use(floor)}>Use ${say(floor)}</button><button class="btn" style="background:var(--raise)" onClick=${() => keep(kcal)}>My doctor or dietitian set this</button></div>`;
}
const openGroup = id => (id === 'ai' ? openSheet('ai') : openSheet('setgroup', {id}));
const SetGroup = ({s}) => { const g = GROUPS_OF[s.id]; return html`<${Sheet} title=${g.name}><${g.page} at=${s.at}/><//>`; };
/** You: how you look and how you're going, then everything that can be set. Asked for goals or the eating day, it opens straight there. */
function Settings({s = {}}) {
  if (s.at) return html`<${SetGroup} s=${{id: 'food', at: s.at}}/>`;
  const p = profile, a = rapid(), list = weighIns(weights()), kg = weekAverage(list, dayNo(today())) || (lastBody('kg') || {}).v, trend = kg ? weightStatus().trend : {}, by = muscleFacts(Date.now()).by, did = (body.days[today()] || {}).at;
  return html`<${Sheet} title="You">
    <div class="youtop"><button class="bust" aria-label="Change your look" onClick=${() => openSheet('looks')}><${Guy} side="front" levels=${Object.fromEntries(GROUPS.map(m => [m, setLevel(by[m]) || 0]))} label="You" fallback=${html`<${BodyMap} small level=${m => setLevel(by[m])} label="You"/>`}/></button><div><b>${kg ? kilos(kg) : 'No weight yet'}</b><small>${trend.ready ? `${signed(trend.perWeek)} a week` : 'Check in most mornings to see your trend'}</small><button class="pill on" onClick=${() => openSheet('checkin', {k: today()})}>${did ? 'Edit check-in' : 'Check in'}</button></div></div>
    <div class="card tight"><${Row} icon="person" name="Your look" value=${LOOKS[lookId()].name} go=${() => openSheet('looks')}/>${EXTRA.icon && html`<${Row} icon="lift" name="App icon" value=${{look: 'Your look', rank: 'Your rank'}[settings.icon] || 'Lungebox'} go=${() => openSheet('icon')}/>`}<${Row} icon="sun" name="Body and goal" about=${p && p.age ? `${p.age}, ${p.height} cm` : 'Your size, aim and training, to suggest goals'} value=${aimOf(settings.aim).name} go=${() => openSheet('you')}/><${Row} icon="list" name="Body stats" about="Weight, body fat, measurements, check-ins" go=${() => openSheet('body')}/></div>
    <h2>Settings</h2><div class="card tight">${Object.entries(GROUPS_OF).map(([id, g]) => html`<${Row} key=${id} icon=${g.icon} name=${g.name} about=${id === 'ai' && !aiReady() ? connected(a.id) ? 'Pick a model' : 'Add an API key to read photos' : g.about} tone=${id === 'ai' && !aiReady() ? 'warn' : ''} value=${id === 'about' ? window.APP_VERSION || '' : ''} go=${() => openGroup(id)}/>`)}</div><//>`;
}
function FoodSettings({at}) {
  useEffect(() => { if (at) requestAnimationFrame(() => document.getElementById(at).scrollIntoView()); }, []);
  const [wrong, setWrong] = useState({}), [ask, setAsk] = useState(0), goal = settings.goals.energy_kcal, under = ask || (goal && goal < myFloor() && settings.lowOk !== goal ? goal : 0);
  // Carbs and fat follow the calories, and it says so.
  const setEnergy = x => { const was = `${settings.goals.carbs_g} ${settings.goals.fat_g}`; setAsk(0); setCalories(x); if (`${settings.goals.carbs_g} ${settings.goals.fat_g}` !== was) notice('Carbs and fat changed to add up to your calories. Protein stays'); };
  const setGoal = (n, v) => {
    // A goal that can't be right is said so beside its box, and the old one stays.
    const {value: x, error} = readGoal(n.k, v, settings.kj);
    setWrong(w => ({...w, [n.k]: error}));
    if (error) return;
    if (n.k === 'energy_kcal') { if (x && x < myFloor() - 0.5 && x !== settings.lowOk) return setAsk(x); setEnergy(x); } else saveSettings({goals: {...settings.goals, [n.k]: x}});
  };
  const shown = n => { const v = settings.goals[n.k]; return v ? String(Math.round(n.k === 'energy_kcal' && settings.kj ? v * 4.184 : v)) : ''; };
  return html`<h2 id="goals">Daily goals</h2>
    <div class="card tight">${NUTRIENTS.map(n => html`<div class="f"><label for=${n.k}>${n.name}<small>${{target: 'Aim for', flex: 'Around, flexible', reach: 'At least', limit: 'No more than'}[n.kind]}</small></label>
      <input id=${n.k} key=${n.k + settings.kj + shown(n)} inputmode="decimal" placeholder="None" defaultValue=${shown(n)} onChange=${e => setGoal(n, e.target.value)}/><em>${n.k === 'energy_kcal' ? energyUnit() : n.unit}</em></div>${wrong[n.k] && html`<p class="fail" role="alert" style="margin:0;padding:0 0 10px">${wrong[n.k]} Not saved.</p>`}${n.k === 'energy_kcal' && (under ? html`<${LowCard} kcal=${under} use=${v => setEnergy(v)} keep=${v => { saveSettings({lowOk: v}); setEnergy(v); }}/>` : goal && goal < myFloor() ? html`<p class="hint warn" role="status" style="margin:0;padding:0 0 10px">Very low, kept because your doctor or dietitian set it. The app won't call it on target or lower it.</p>` : '')}`)}</div>
    <h2 id="eating">Your eating day</h2>
    <div class="card tight"><div class="f"><label for="st">First food</label><${TimeBox} id="st" v=${settings.start} set=${start => saveSettings({start})}/></div>
      <div class="f"><label for="en">Last food</label><${TimeBox} id="en" v=${settings.end} set=${end => saveSettings({end})}/></div></div>
    <p class="hint">${minutes(settings.end) <= minutes(settings.start) ? 'Last food needs to be later than first food.' : 'The dashed ring on Eat shows an even spread across these hours. It is a rough guide, and what counts is the day\'s total.'}</p>
    <h2>Day to day</h2><div class="card tight"><button class="f lk" onClick=${() => openSheet('week')}><span class="l">How days follow on<small>${settings.carry ? 'Big and small days are evened out over the next 4' : 'Off, each day starts fresh'}</small></span><${Icon} n="next" s=${18}/></button><${FuelCheck}/></div>
    <h2>Creatine</h2>
    <div class="card tight"><div class="f"><label for="cr">Track creatine</label><input id="cr" type="checkbox" checked=${settings.creatine > 0} onChange=${e => saveSettings({creatine: e.target.checked ? 5 : 0, creatineChosen: true})}/></div>
      ${settings.creatine > 0 && html`<div class="f"><label for="cd">Daily dose</label><input id="cd" inputmode="decimal" defaultValue=${String(settings.creatine)} onChange=${e => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0) saveSettings({creatine: v}); else e.target.value = settings.creatine; }}/><em>g</em></div>`}</div>
    <h2>Foods you don't eat</h2><${DietPicker}/>`;
}
const TrainSettings = () => html`<h2>Suggestions and rest</h2><${WorkoutSettings} units=${false}/><h2>Your gym</h2><div class="card tight"><${Row} name="My gyms" value=${gear.gyms.length ? String(gear.gyms.length) : 'None'} go=${() => openSheet('gyms')}/><${Row} name="My exercises" value=${String(gear.list.length)} go=${() => openSheet('exercises')}/></div>`;
const SleepSettings = () => html`<${SleepFrom}/>${canRecord() && settings.sleepMic && html`<${AlarmSettings}/>`}<h2>Morning check-in</h2>
    <div class="card tight"><${Check} id="wt" name="Remind me in the morning" about="One line on Train until you've checked in" on=${settings.weight} set=${weight => saveSettings({weight})}/><${Check} id="cyc" name="Note my cycle" about="Adds period and cycle day to the check-in. Kept on this device, and only sent to your AI service when you ask about training or energy" on=${!!settings.cycle} set=${cycle => saveSettings({cycle})}/></div>`;
const UnitSettings = () => html`<h2>Units</h2><div class="card tight"><${Check} id="kj" name="Show kilojoules" on=${settings.kj} set=${kj => saveSettings({kj})}/><${Check} id="lbu" name="Weights in pounds" about="Lifting weights. Body weight stays in kg" on=${settings.lb} set=${lb => saveSettings({lb})}/></div>
    <h2>Time</h2><${Seg} name="Time" items=${[['', `Same as ${WEB ? 'browser' : 'phone'}`], ['12', '12-hour'], ['24', '24-hour']]} on=${settings.clock} pick=${c => saveSettings({clock: c})}/><p class="hint">Times look like ${clock('18:05')}.</p>
    <h2>Tips</h2><div class="card tight"><${Check} id="tips" name="Show me what I haven't tried" about="One line on Train or Eat, once a day at most" on=${settings.tips !== false} set=${tips => saveSettings({tips})}/></div>
    ${EXTRA.widgets && EXTRA.widgets.canAdd() && html`<h2>Home screen widgets</h2><div class="card tight">${[['food', "Today's food", 'What is left, with a camera button'], ['workout', 'Workout', 'Your next set and rest, or your next routine'], ['morning', 'Weight and creatine', 'Check-in, then creatine']].map(([id, name, about]) => html`<div class="f"><span class="l">${name}<small>${about}</small></span><button class="blue tb" aria-label=${`Add the ${name} widget`} onClick=${() => { noteUse('widget'); EXTRA.widgets.add(id); }}>Add</button></div>`)}</div>`}`;
const DataSettings = () => html`<h2>Export</h2><div class="card tight"><${Row} name="Export to Excel" about="Every meal, food, set and check-in, laid out so any AI can read it" go=${() => { noteUse('excel'); exportXlsx(); }}/><${Row} name="Choose what to export" go=${() => openSheet('export')}/></div>
    <h2>Back up or move</h2><div class="card tight"><${Row} name="Back up everything" about="Every entry, photo and saved chat, in one file" go=${() => { noteUse('backup'); exportAll(); }}/><${Row} name="Bring in a backup" about="Adds what's missing and keeps the newest version of the rest" go=${() => Native.restore()}/></div>
    <p class="hint">To move to another copy of Lungebox, back up here, then bring the file in there. AI keys aren't in it, so add yours again.${active ? " The workout you're in isn't in it until you finish." : ''}</p>
    <p class="hint">${WEB ? "Everything lives in this browser only. Clearing this site's data deletes it, so back up now and then." : 'App updates keep everything. Uninstalling deletes it, so back up first.'}</p>
    <h2>Bring in</h2><div class="card tight"><${Row} name="Import from Hevy or another app" go=${() => openSheet('import')}/></div>
    <h2>Start again</h2><div class="card tight"><${Row} name="Delete everything" about="Empties this app and goes back to the first screen" go=${() => openSheet('wipe')}/></div>
    <p class="hint">Photos and notes go to the AI service you choose when an entry is read. Reviews and questions also send the numbers they need. Nothing else leaves this device.</p>`;
/** Dev is there to be emptied, so one tap does it. Beta and the release hold real workouts: a backup is offered, and the button has to be held. */
function Wipe() {
  const kind = (/-(dev|beta)\./.exec(window.APP_VERSION || '') || [])[1], app = `Lungebox${kind ? ` ${kind === 'dev' ? 'Dev' : 'Beta'}` : ''}`;
  const [at, setAt] = useState(''), timer = useRef(null), wipe = () => { setAt('gone'); clearTimeout(timer.current); Native.wipe(); };
  const down = () => { if (at === 'gone') return; setAt('held'); clearTimeout(timer.current); timer.current = setTimeout(wipe, 2000); }, up = () => { if (at === 'held') { setAt(''); clearTimeout(timer.current); } };
  useEffect(() => () => clearTimeout(timer.current), []);
  return html`<${Sheet} title="Delete everything"><p class="lead">This deletes everything in ${app} ${WEB ? 'in this browser' : 'on this phone'}: workouts, food, sleep, photos, settings, AI keys and saved chats. You start again from the first screen.</p>
    <p class="grey" style="margin:0 0 16px">It can't be undone. ${WEB ? 'Files' : "Other Lungebox apps on this phone aren't touched, and files"} you've saved, such as backups, stay where they are.</p>
    ${kind === 'dev' ? html`<button class="btn wipe" disabled=${at === 'gone'} onClick=${wipe}>${at === 'gone' ? 'Deleting' : 'Delete everything'}</button>`
      : html`<button class="btn main" onClick=${() => { noteUse('backup'); exportAll(); }}>Make a backup first</button><p class="hint">It holds everything but your AI keys${active ? " and the workout you're in" : ''}.</p>
        <button class=${'btn wipe' + (at === 'held' ? ' held' : '')} disabled=${at === 'gone'} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => e.preventDefault()}
          onClick=${e => { if (e.detail === 0) at === 'again' ? wipe() : setAt('again'); }}><i/><span>${{held: 'Keep holding', gone: 'Deleting', again: 'Press again to delete everything'}[at] || 'Delete everything'}</span></button><p class="hint" style="text-align:center">Hold for two seconds</p>`}<//>`;
}
/** Restoring adds what's missing and keeps the newest of the rest. Goals and settings are asked about when it isn't known which are newer. */
function restored(text, came) {
  const fresh = !settings.setupDone && ui.sheets.some(s => s.kind === 'setup'), msg = restore(text, came), ok = /^(Restored|Everything)/.test(msg), other = ok ? otherSettings(text) : null;
  if (!ok) return notice(msg);
  if (fresh) saveSettings({setupDone: true});
  if (!other && !fresh) return notice(msg);
  if (fresh) go({tab: pageOf(Native.tab()), sheets: []});
  other ? openSheet('restored', {msg, other}) : notice(msg);
}
function Restored({s: {msg, other}}) {
  const what = andList([other.settings.goals && 'goals', other.profile && 'body details', Object.keys(other.settings).some(k => k !== 'goals') && 'settings'].filter(Boolean));
  const use = () => { saveSettings(other.settings); if (other.profile) saveProfile(other.profile, false); closeSheet(); notice(`Now using the ${what} from your backup`); };
  return html`<${Sheet} title="Backup restored"><p class="lead">${msg}</p>
    <p class="grey" style="margin:0 0 16px">The backup has different ${what} from the ones here. Which do you want?</p>
    <button class="btn main" onClick=${use}>Use the ones from the backup</button><button class="btn" onClick=${closeSheet}>Keep the ones here</button><//>`;
}
const AboutSettings = () => { const crash = Native.crash(); return html`<div class="card tight" style="margin-top:4px"><${Row} name="Safety and accuracy" go=${() => openSheet('facts')}/><div class="f"><span class="l">Version</span><span class="grey">${window.APP_VERSION || ''}${window.APP_COMMIT ? ` (${window.APP_COMMIT})` : ''}</span></div></div>
    <h2>Credits</h2><p class="hint">Muscle anatomy adapted from models by Ruslan Gadzhiev, CC BY 4.0</p>
    <p class="hint">Some movements and all gym machines are adapted from work by Mustafa Cihat Aykaş and devteamdrew (MIT licence).</p>
    <p class="hint">How John and Jane's shoulders move is worked out from muscle studies by Ruslan Gadzhiev (CC Attribution).</p>
    <p class="hint">Sleep stages were learned from lab nights in PSG-Audio by Korompili and others (CC BY 4.0) and the PhysioNet 2018 challenge (ODC-By 1.0).</p>
    ${crash && html`<h2>Last crash</h2><pre class="card">${crash}</pre>`}`; };

/** Settings groups, in the order they're listed. Each page has the same parts: a heading, then a card of rows. */
const GROUPS_OF = {
  food: {icon: 'fork', name: 'Food', about: 'Goals, eating day, creatine, diet', page: FoodSettings},
  training: {icon: 'lift', name: 'Training', about: 'Effort, rest timer, reminders', page: TrainSettings},
  sleep: {icon: 'moon', name: 'Sleep and check-in', about: 'How sleep is tracked, alarm, morning questions', page: SleepSettings},
  ai: {icon: 'spark', name: 'AI', about: 'Models, services, web search'},
  units: {icon: 'grid', name: 'Units and widgets', about: 'kg or lb, kilojoules, 12 or 24-hour time, tips', page: UnitSettings},
  data: {icon: 'down', name: 'Your data', about: 'Export, back up, restore, import', page: DataSettings},
  about: {icon: 'info', name: 'Safety and about', page: AboutSettings},
};

/* ---------- AI services ---------- */
const FIRST = ['anthropic', 'openai', 'gemini', 'openrouter'];
const MODEL_KINDS = {rapid: ['Rapid model', 'Food photos, food ideas and machine photos. Pick something fast and cheap that can see photos.'], review: ['Review model', 'Day and workout reviews, plans and questions. Pick something smarter.']};
const allServices = () => [...FIRST, ...Object.keys(settings.endpoints || {}).filter(x => !FIRST.includes(x))];
function Ai() {
  const mine = allServices(), a = rapid(), b = review1(), canSearch = endpointOf(a.id).search;
  return html`<${Sheet} title="AI"><p class="grey" style="margin:4px 0 10px">Mix and match: each model can come from a different service.</p>
    <div class="card tight">${Object.entries(MODEL_KINDS).map(([k, [name, about]]) => { const p = k === 'rapid' ? a : b; return html`<button class="f lk" key=${k} onClick=${() => openSheet('model', {job: k})}><span class="l">${name}<small>${about}</small><b class=${'pk ' + (works(p) ? '' : 'warn')}>${!works(p) ? 'Not set' : k === 'review' && samePick(a, b) ? 'Same as rapid' : `${pickName(p)}, ${endpointOf(p.id).name}`}</b></span><${Icon} n="next" s=${18}/></button>`; })}</div>
    <h2>Food</h2><div class="card tight"><${Check} id="ws" name="Search the web when there's no label" about=${canSearch ? 'Each search costs a little extra' : `${endpointOf(a.id).name || 'This service'} can't search the web`} on=${settings.search && canSearch} set=${search => saveSettings({search})}/></div>
    <h2>Services</h2>${mine.map(id => { const e = endpointOf(id), on = connected(id); return html`<button class="choice" key=${id} onClick=${() => openSheet('service', {id})}><b>${e.name}</b><small class=${on ? 'good' : ''}>${on ? 'Connected' : e.about}</small></button>`; })}
    <h2>Add your own</h2>${['compatible', 'messages'].map(t => html`<${Choice} name=${PROVIDERS[t].name} about=${PROVIDERS[t].about} pick=${() => openSheet('service', {id: `own-${uid()}`, type: t})}/>`)}<//>`;
}
const modelLists = {}; // what each service offered, for as long as the app is open
/** Picks the rapid or review model from any connected service. */
function ModelPick({s: {job: kind, id: first}}) {
  const ids = allServices().filter(connected), now = savedPick(kind), [id, setId] = useState(ids.includes(first) ? first : ids.includes(now.id) ? now.id : ids[0]), [q, setQ] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  useEffect(() => {
    let gone = false; setErr('');
    if (!id || modelLists[id]) { setBusy(false); return; }
    setBusy(true);
    listModels(endpointOf(id), call).then(l => { modelLists[id] = l; }, x => { if (!gone) setErr(x.message); }).then(() => { if (!gone) setBusy(false); });
    return () => { gone = true; };
  }, [id]);
  const full = modelLists[id] || [], known = (full.length ? full : id === 'anthropic' ? MODELS : []).filter(m => kind === 'review' || !m.blind), shown = known.filter(m => `${m.id} ${m.name}`.toLowerCase().includes(q.toLowerCase())), typed = q.trim(), same = settings.review ? !!settings.review.same : samePick(savedPick('review'), savedPick('rapid'));
  const pick = m => { setPick(kind, m); closeSheet(); }, blind = kind === 'rapid' && full.find(m => m.blind && m.id === typed);
  return html`<${Sheet} title=${MODEL_KINDS[kind][0]}><p class="grey" style="margin:4px 0 12px">${MODEL_KINDS[kind][1]}</p>
    ${kind === 'review' && html`<${Choice} on=${same} name="Same as rapid" pick=${() => pick({same: true})}/>`}
    ${!ids.length ? html`<p class="hint">Connect a service first.</p><button class="btn main" style="margin-top:12px" onClick=${() => closeSheet()}>Back to services</button>` : html`
    ${ids.length > 1 && html`<div class="scrollx" style="margin-top:12px"><${Pills} items=${ids.map(x => [x, endpointOf(x).name])} on=${id} pick=${x => { setId(x); setQ(''); }}/></div>`}
    <input class="text" style="margin:12px 0 10px" type="search" autocapitalize="off" aria-label="Search or type a model" placeholder="Search, or type a model's exact name" value=${q} onInput=${x => setQ(x.target.value)}/>
    ${busy && html`<p class="grey" role="status">Loading models</p>`}${err && html`<p class="fail">${err} You can still type a model's name.</p>`}
    ${shown.slice(0, 60).map(m => html`<${Choice} key=${m.id} on=${!(kind === 'review' && same) && now.id === id && now.model === m.id} name=${m.name} about=${[m.id !== m.name && m.id, m.blind && "Can't see photos"].filter(Boolean).join('. ')} pick=${() => pick({id, model: m.id, name: id === 'anthropic' ? modelName(m.id) === m.id ? m.name : '' : m.name, ...(m.blind ? {blind: true} : {})})}/>`)}${shown.length > 60 && html`<p class="hint">Search to see more.</p>`}
    ${blind ? html`<p class="hint warn">${blind.name} can't see photos, so it can only be the review model.</p>` : typed && !shown.some(m => m.id === typed) && html`<${Choice} name=${`Use "${typed}"`} pick=${() => pick({id, model: typed})}/>`}`}<//>`;
}
function Service({s: {id, type}}) {
  const e = endpointOf((settings.endpoints || {})[id] || !type ? id : type), saved = !type || !!(settings.endpoints || {})[id];
  const [key, setKey] = useState(''), [url, setUrl] = useState(saved ? e.url : ''), [name, setName] = useState(saved ? e.name : ''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const has = e.keyless || (saved && Native.hasKey(id));
  // Loading the models also proves the key and address work. The first service connected goes straight on to choosing a rapid model.
  const find = async () => { setBusy(true); setErr(''); try { modelLists[id] = await listModels(endpointOf(id), call); } catch (x) { setErr(x.message); } setBusy(false); if (!aiReady() && modelLists[id]) openSheet('model', {job: 'rapid', id}); };
  const connect = () => {
    let addr = e.url;
    if (e.custom) { const c = checkUrl(url); if (c.error) return setErr(c.error); addr = c.url; }
    const k = key.trim();
    if (!k && !e.custom && !has) return setErr('Paste your API key first');
    if (k && e.starts && !k.startsWith(e.starts)) return setErr(`${e.name} keys start with ${e.starts}`);
    // A key belongs to one address. If the address changes, the old key must not follow it.
    if (e.custom && saved && new URL(addr).origin !== new URL(e.url).origin) Native.setKey(id, '', '');
    if (k && !Native.setKey(id, k, new URL(addr).origin)) return setErr("Couldn't save the key on this device");
    saveEndpoint(id, e.custom ? {type: e.type, name: name.trim() || new URL(addr).hostname, url: addr, keyless: !k && !(saved && Native.hasKey(id))} : {});
    setKey(''); setErr('');
    delete modelLists[id];
    find();
  };
  return html`<${Sheet} title=${saved ? e.name : `${e.name} service`}><p class="grey" style="margin:4px 0 14px">${e.about}</p>
    ${e.custom && html`<div class="card tight"><div class="f"><label for="sn">Name</label><input id="sn" class="wide" placeholder="My server" value=${name} onInput=${x => setName(x.target.value)}/></div><div class="f"><label for="su">Address</label><input id="su" class="wide" type="url" autocapitalize="off" placeholder=${e.type === 'compatible' ? '192.168.1.20:11434/v1' : 'https://gateway.example.com'} value=${url} onInput=${x => setUrl(x.target.value)}/></div></div>`}
    ${has && !e.keyless ? html`<div class="card tight" style="margin-top:10px"><div class="f"><span class="l">Key saved<small>${WEB ? 'Encrypted in this browser' : 'Encrypted on this phone'}. Only ever sent to ${hostOf(e.url)}</small></span><button class="bad tb" onClick=${() => { Native.setKey(id, '', ''); redraw(); }}>Remove</button></div></div>` : ''}
    ${!has || e.custom ? html`<input class="text" style="margin-top:10px" type="password" autocomplete="off" aria-label="API key" placeholder=${e.custom ? 'API key, if it needs one' : 'API key'} value=${key} onInput=${x => setKey(x.target.value)}/>` : ''}
    ${err && html`<p class="fail">${err}</p>`}
    ${!has || e.custom ? html`<button class="btn main" style="margin-top:10px" disabled=${busy || (e.custom ? !url.trim() : !key.trim())} onClick=${connect}>${busy ? 'Connecting' : saved && has ? 'Save changes' : 'Connect'}</button>` : ''}
    ${!has && e.keys && html`<p class="hint">Make a key at <a href=${e.keys} target="_blank" rel="noopener noreferrer">${hostOf(e.keys)}</a>. You pay ${e.name} for what you use, so set a spending limit there too.</p>`}
    ${e.type === 'compatible' && html`<p class="hint">For example DeepSeek is api.deepseek.com and Z.ai (GLM) is api.z.ai/api/paas/v4. ${WEB ? "From a website, the server also has to allow this site's address (for Ollama, set OLLAMA_ORIGINS), and only https or this computer will work." : 'For a server at home, use its local address while on the same Wi-Fi.'}</p>`}
    ${has && saved && html`<h2>Use it for</h2><div class="card tight">${Object.entries(MODEL_KINDS).map(([k, [name]]) => { const p = k === 'rapid' ? rapid() : review1(), ours = works(p) && p.id === id; return html`<button class="f lk" key=${k} onClick=${() => openSheet('model', {job: k, id})}><span class="l">${name}<small class=${ours ? 'good' : ''}>${ours ? `Using ${pickName(p)}` : works(p) ? `${pickName(p)} from ${endpointOf(p.id).name} now` : 'Pick a model'}</small></span><${Icon} n="next" s=${18}/></button>`; })}</div>
      ${!e.search && html`<p class="hint">This service can't search the web, so with it as the rapid model, foods without a label are estimated.</p>`}`}
    ${e.custom && saved && html`<div style="margin-top:14px"><${Sure} text="Delete this service" act=${() => { removeEndpoint(id); closeSheet(); }}/></div>`}<//>`;
}

/* ---------- good to know: shown once before anything else, and kept in Settings ---------- */
const NOTICE = 1; // raise it only if what people agree to really changes, as everyone is asked again
const FACTS = [
  ['It\'s a guide, not medical advice', 'Lungebox isn\'t a medical device. It doesn\'t diagnose, treat or prevent anything. If you\'re pregnant, under 18, unwell, or have an injury, a health condition or a history of an eating disorder, check with a doctor or dietitian before following its goals.'],
  ['You decide the weight', 'Suggested weights are estimates from your own logs. They can\'t see your form, sleep or injuries. Warm up, use a spotter or safeties, go lighter if unsure, and stop if you feel pain, dizziness or chest pain.'],
  ['Food numbers can be wrong', 'Photo estimates can be well off, so check anything that matters. Never use Lungebox to check for allergens. Read the packet.'],
  ['AI makes mistakes', 'Reviews, plans, ideas and answers are written by AI. Photos, notes and the numbers they need are sent to the AI service you connect. Everything else stays on this device.'],
];
const Facts = () => FACTS.map(([t, x]) => html`<div class="card" key=${t} style="margin-top:10px"><b class="sb">${t}</b><p class="grey" style="margin-top:4px">${x}</p></div>`);
function GoodToKnow() {
  if (settings.notice === NOTICE) return html`<${Sheet} title="Safety and accuracy"><${Facts}/><p class="hint">In an emergency in Australia, call 000.</p><//>`;
  return html`<div class="sheet"><main><div class="top"><h1 style="font-size:24px">Before you start</h1></div><${Facts}/></main>
    <div class="foot"><button class="btn main" onClick=${() => { saveSettings({notice: NOTICE}); closeSheet(); }}>I understand</button><p class="hint" style="text-align:center">You can read this again in Settings.</p></div></div>`;
}
