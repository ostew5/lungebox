'use strict';
/* Settings and AI services. */
/** A calorie goal under the person's floor: why it's too low, the floor in one tap, and a separate tap to keep a lower one. */
function LowCard({kcal, use, keep}) {
  const floor = myFloor(), plan = startingGoals(myProfile()), say = v => `${energy(v)} ${energyUnit()}`, other = v => (settings.kj ? `${Math.round(v).toLocaleString('en-AU')} kcal` : `${Math.round(v * 4.184).toLocaleString('en-AU')} kJ`);
  return html`<div class="card warnc low" role="alert"><b>${say(kcal)} (${other(kcal)}) a day is very low</b><p>Check you typed it in ${energyUnit()}. ${plan ? `At your size, you use about ${say(plan.rest)} a day lying still, before any walking or training. ` : ''}Eating under ${say(floor)} for long can cost you muscle, energy and health.</p>
    <button class="btn main" style="margin-top:10px" onClick=${() => use(floor)}>Use ${say(floor)}</button><button class="btn" style="background:var(--raise)" onClick=${() => keep(kcal)}>My doctor or dietitian set this</button></div>`;
}
function Settings({s = {}}) {
  useEffect(() => { if (s.at) requestAnimationFrame(() => document.getElementById(s.at).scrollIntoView()); }, []);
  const crash = Native.crash(), a = rapid(), b = review1(), canSearch = endpointOf(a.id).search, p = profile, fat = lastBody('fat'), kg = lastBody('kg');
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
  return html`<${Sheet} title="Settings">
    <div class="card tight" style="margin-top:4px"><button class="f lk" onClick=${() => openSheet('you')}><span class="l">You<small>${p && p.age ? [`${p.age}`, `${p.height} cm`, kg ? kilos(kg.v) : `${p.weight} kg`, fat && `${fat.v.pct}% body fat`, aimOf(settings.aim).name.toLowerCase()].filter(Boolean).join(', ') : 'Your size, aim and training, to suggest goals'}</small></span><${Icon} n="next" s=${18}/></button></div>
    <div class="card tight" style="margin-top:12px"><button class="f lk" onClick=${() => openSheet('looks')}><span class="l">${AVATARS[bodyKind()]}'s look<small>${LOOKS[lookId()].name}</small></span><${Icon} n="next" s=${18}/></button></div>
    <h2>AI</h2><div class="card tight"><button class="f lk" onClick=${() => openSheet('ai')}><span class="l">Models and services<small class=${aiReady() ? '' : 'warn'}>${!aiReady() ? connected(a.id) ? 'Pick a model' : 'Add an API key to read photos' : samePick(a, b) ? pickName(a) : `${pickName(a)} for photos, ${pickName(b)} for reviews`}</small></span><${Icon} n="next" s=${18}/></button>
      <${Check} id="ws" name="Search the web when there's no label" about=${canSearch ? 'Each search costs a little extra' : `${endpointOf(a.id).name || 'This service'} can't search the web`} on=${settings.search && canSearch} set=${search => saveSettings({search})}/></div>
    <h2 id="goals">Daily goals</h2>
    <div class="card tight">${NUTRIENTS.map(n => html`<div class="f"><label for=${n.k}>${n.name}<small>${{target: 'Aim for', flex: 'Around, flexible', reach: 'At least', limit: 'No more than'}[n.kind]}</small></label>
      <input id=${n.k} key=${n.k + settings.kj + shown(n)} inputmode="decimal" placeholder="None" defaultValue=${shown(n)} onChange=${e => setGoal(n, e.target.value)}/><em>${n.k === 'energy_kcal' ? energyUnit() : n.unit}</em></div>${wrong[n.k] && html`<p class="fail" role="alert" style="margin:0;padding:0 0 10px">${wrong[n.k]} Not saved.</p>`}${n.k === 'energy_kcal' && (under ? html`<${LowCard} kcal=${under} use=${v => setEnergy(v)} keep=${v => { saveSettings({lowOk: v}); setEnergy(v); }}/>` : goal && goal < myFloor() ? html`<p class="hint warn" role="status" style="margin:0;padding:0 0 10px">Very low, kept because your doctor or dietitian set it. The app won't call it on target or lower it.</p>` : '')}`)}</div>
    <div class="card tight" style="margin-top:12px"><button class="f lk" onClick=${() => openSheet('week')}><span class="l">How days follow on<small>${settings.carry ? 'Big and small days are evened out over the next 4' : 'Off, each day starts fresh'}</small></span><${Icon} n="next" s=${18}/></button><${FuelCheck}/></div>
    <h2>Workouts</h2><${WorkoutSettings} units=${false}/>
    ${EXTRA.widgets && EXTRA.widgets.canAdd() && html`<h2>Home screen widgets</h2><div class="card tight">${[['food', "Today's food", 'What is left, with a camera button'], ['workout', 'Workout', 'Your next set and rest, or your next routine'], ['morning', 'Weight and creatine', 'Check-in, then creatine']].map(([id, name, about]) => html`<div class="f"><span class="l">${name}<small>${about}</small></span><button class="blue tb" aria-label=${`Add the ${name} widget`} onClick=${() => EXTRA.widgets.add(id)}>Add</button></div>`)}</div>`}
    <h2>Check-in</h2>
    <div class="card tight"><${Check} id="wt" name="Show it on Me" on=${settings.weight} set=${weight => saveSettings({weight})}/><${Check} id="cyc" name="Note my cycle" about="Adds period and cycle day to the check-in. Kept on this device, and only sent to your AI service when you ask about training or energy" on=${!!settings.cycle} set=${cycle => saveSettings({cycle})}/></div>
    <h2>Sleep</h2><${SleepRow}/>
    <h2>Creatine</h2>
    <div class="card tight"><div class="f"><label for="cr">Track creatine</label><input id="cr" type="checkbox" checked=${settings.creatine > 0} onChange=${e => saveSettings({creatine: e.target.checked ? 5 : 0, creatineChosen: true})}/></div>
      ${settings.creatine > 0 && html`<div class="f"><label for="cd">Daily dose</label><input id="cd" inputmode="decimal" defaultValue=${String(settings.creatine)} onChange=${e => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0) saveSettings({creatine: v}); else e.target.value = settings.creatine; }}/><em>g</em></div>`}</div>
    <h2>Foods you don't eat</h2><${DietPicker}/>
    <h2 id="eating">Eating day</h2>
    <div class="card tight"><div class="f"><label for="st">First food</label><input id="st" type="time" value=${settings.start} onChange=${e => e.target.value && saveSettings({start: e.target.value})}/></div>
      <div class="f"><label for="en">Last food</label><input id="en" type="time" value=${settings.end} onChange=${e => e.target.value && saveSettings({end: e.target.value})}/></div></div>
    <p class="hint">${minutes(settings.end) <= minutes(settings.start) ? 'Last food needs to be later than first food.' : 'The markers on Me show an even spread across these hours. It is a rough guide, and what counts is the day\'s total.'}</p>
    <h2>Units</h2><div class="card tight"><${Check} id="kj" name="Show kilojoules" on=${settings.kj} set=${kj => saveSettings({kj})}/><${Check} id="lbu" name="Weights in pounds" about="Lifting weights. Body weight stays in kg" on=${settings.lb} set=${lb => saveSettings({lb})}/></div>
    <h2>Your data</h2><button class="btn main" onClick=${exportXlsx}>Export to Excel</button><p class="hint" style="margin-bottom:14px">Every meal, food, set and check-in in one workbook, laid out so Claude or any other AI can analyse it straight away.</p>
    <button class="btn" style="margin-bottom:10px" onClick=${() => openSheet('export')}>Choose what to export</button><button class="btn" onClick=${exportAll}>Make a backup</button><button class="btn" onClick=${() => Native.restore()}>Restore a backup or import from Hevy</button><p class="hint">${WEB ? "Everything lives in this browser only. Clearing this site's data deletes it, so back up now and then." : 'App updates keep everything. Uninstalling deletes it, so back up first.'} Neither file includes photos or API keys.</p><p class="hint">Photos and notes go to the AI service you choose when an entry is read. Reviews and questions also send the numbers they need. Nothing else leaves this device.</p>
    ${crash && html`<h2>Last crash</h2><pre class="card">${crash}</pre>`}
    <div class="card tight" style="margin-top:28px"><button class="f lk" onClick=${() => openSheet('facts')}><span class="l">Safety and accuracy</span><${Icon} n="next" s=${18}/></button></div>
    <p class="hint">Muscle anatomy adapted from models by Ruslan Gadzhiev, CC BY 4.0</p>
    <p class="hint">Some movements and all gym machines are adapted from work by Mustafa Cihat Aykaş and devteamdrew (MIT licence).</p>
    <p class="hint">Lungebox ${window.APP_VERSION || ''}</p><p class="hint">How John and Jane's shoulders move is worked out from muscle studies by Ruslan Gadzhiev (CC Attribution).</p><//>`;
}

/* ---------- AI services ---------- */
const FIRST = ['anthropic', 'openai', 'gemini', 'openrouter'];
const MODEL_KINDS = {rapid: ['Rapid model', 'Food photos, food ideas and machine photos. Pick something fast and cheap that can see photos.'], review: ['Review model', 'Day and workout reviews, plans and questions. Pick something smarter.']};
const allServices = () => [...FIRST, ...Object.keys(settings.endpoints || {}).filter(x => !FIRST.includes(x))];
function Ai() {
  const mine = allServices(), a = rapid(), b = review1();
  return html`<${Sheet} title="AI"><p class="grey" style="margin:4px 0 10px">Mix and match: each model can come from a different service.</p>
    <div class="card tight">${Object.entries(MODEL_KINDS).map(([k, [name, about]]) => { const p = k === 'rapid' ? a : b; return html`<button class="f lk" key=${k} onClick=${() => openSheet('model', {job: k})}><span class="l">${name}<small>${about}</small><b class=${'pk ' + (works(p) ? '' : 'warn')}>${!works(p) ? 'Not set' : k === 'review' && samePick(a, b) ? 'Same as rapid' : `${pickName(p)}, ${endpointOf(p.id).name}`}</b></span><${Icon} n="next" s=${18}/></button>`; })}</div>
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
