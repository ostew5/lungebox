'use strict';
/* Settings and AI services. */
/** Changes the aim, and offers calories and protein to match it. */
function AimPicker() {
  const a = aimOf(settings.aim), kg = lastBody('kg'), plan = profile && startingGoals({...profile, aim: a.id, weight: kg ? kg.v : profile.weight}), g = plan && plan.goals, fits = g && Math.abs((settings.goals.energy_kcal || 0) - g.energy_kcal) < 125 && Math.abs((settings.goals.protein_g || 0) - g.protein_g) < 15;
  const use = () => { const {energy_kcal, ...rest} = g; saveProfile({...profile, aim: a.id}, false); saveSettings({goals: {...settings.goals, ...rest}}); setCalories(energy_kcal); notice('Goals updated'); };
  return html`<${Pills} items=${AIMS.map(x => [x.id, x.name])} on=${a.id} pick=${aim => saveSettings({aim})}/><p class="hint">${a.hint}</p>
    ${g && !fits && html`<div class="card" style="margin-top:10px"><p>Starting point for this aim: <b style="font-weight:600">${energy(g.energy_kcal)} ${energyUnit()}</b> and <b style="font-weight:600">${g.protein_g} g protein</b>.</p>${plan.held && html`<p class="warn" style="margin-top:6px">${heldText[plan.held]}</p>`}<button class="btn" style="background:var(--raise);margin-top:12px" onClick=${use}>Use these goals</button></div>`}`;
}
function Settings() {
  const crash = Native.crash(), ep = endpoint(), p = profile, fat = lastBody('fat'), kg = lastBody('kg');
  const setGoal = (n, v) => {
    let x = parse(v) || 0;
    if (n.k === 'energy_kcal' && settings.kj) x /= 4.184;
    if (n.k === 'energy_kcal') setCalories(x); else saveSettings({goals: {...settings.goals, [n.k]: x}});
  };
  const shown = n => { const v = settings.goals[n.k]; return v ? String(Math.round(n.k === 'energy_kcal' && settings.kj ? v * 4.184 : v)) : ''; };
  return html`<${Sheet} title="Settings">
    <h2>AI</h2><div class="card tight"><button class="f lk" onClick=${() => openSheet('ai')}><span class="l">${ep.name}<small class=${aiReady() ? '' : 'warn'}>${aiReady() ? `${modelName(ep.model)}${ep.smart && ep.smart !== ep.model ? `, and ${modelName(ep.smart)} for reviews` : ''}` : Native.hasKey(ep.id) || ep.keyless ? 'Pick a model' : 'Add an API key to read photos'}</small></span><${Icon} n="next" s=${18}/></button>
      <${Check} id="ws" name="Search the web when there's no label" about=${ep.search ? 'Each search costs a little extra' : "This service can't search the web"} on=${settings.search && ep.search} set=${search => saveSettings({search})}/></div>
    <h2>About you</h2>
    <div class="card">${p && p.age ? html`<p>${[kg ? kilos(kg.v) : `${p.approx ? 'About ' : ''}${p.weight} kg`, `${p.height} cm`, fat && `${fat.v.method === 'look' ? 'roughly ' : ''}${fat.v.pct}% body fat`].filter(Boolean).join(', ')}</p>` : html`<p>Work out goals from your size, day and training.</p>`}
      <button class="btn" style="background:var(--raise);margin-top:12px" onClick=${() => openSheet('setup')}>${p && p.age ? 'Update and redo my goals' : 'Work out my goals'}</button></div>
    <h2>Aim</h2><${AimPicker}/>
    <h2>Daily goals</h2>
    <div class="card tight">${NUTRIENTS.map(n => html`<div class="f"><label for=${n.k}>${n.name}<small>${{target: 'Aim for', flex: 'Around, flexible', reach: 'At least', limit: 'No more than'}[n.kind]}</small></label>
      <input id=${n.k} key=${n.k + settings.kj} inputmode="decimal" placeholder="None" defaultValue=${shown(n)} onChange=${e => setGoal(n, e.target.value)}/><em>${n.k === 'energy_kcal' ? energyUnit() : n.unit}</em></div>`)}</div>
    <div class="card tight" style="margin-top:12px"><button class="f lk" onClick=${() => openSheet('week')}><span class="l">How days follow on<small>${settings.carry ? 'Big and small days are evened out over the next 4' : 'Off, each day starts fresh'}</small></span><${Icon} n="next" s=${18}/></button></div>
    <h2>Workouts</h2><${WorkoutSettings}/>
    <h2>Morning check-in</h2>
    <div class="card tight"><${Check} id="wt" name="Show it on Today" on=${settings.weight} set=${weight => saveSettings({weight})}/></div>
    <h2>Creatine</h2>
    <div class="card tight"><div class="f"><label for="cr">Track creatine</label><input id="cr" type="checkbox" checked=${settings.creatine > 0} onChange=${e => saveSettings({creatine: e.target.checked ? 5 : 0})}/></div>
      ${settings.creatine > 0 && html`<div class="f"><label for="cd">Daily dose</label><input id="cd" inputmode="decimal" defaultValue=${String(settings.creatine)} onChange=${e => { const v = parseFloat(e.target.value.replace(',', '.')); if (v > 0) saveSettings({creatine: v}); else e.target.value = settings.creatine; }}/><em>g</em></div>`}</div>
    <h2>Foods you avoid</h2>
    <input class="text" aria-label="Foods you avoid" placeholder="Allergies, dislikes, diet" defaultValue=${settings.avoid} onChange=${e => saveSettings({avoid: e.target.value.trim()})}/>
    <p class="hint">Used when it suggests what to eat.</p>
    <h2>Eating day</h2>
    <div class="card tight"><div class="f"><label for="st">First food</label><input id="st" type="time" value=${settings.start} onChange=${e => e.target.value && saveSettings({start: e.target.value})}/></div>
      <div class="f"><label for="en">Last food</label><input id="en" type="time" value=${settings.end} onChange=${e => e.target.value && saveSettings({end: e.target.value})}/></div></div>
    <p class="hint">${minutes(settings.end) <= minutes(settings.start) ? 'Last food needs to be later than first food.' : 'Pace is a rough guide from an even spread across these hours. What counts is the day\'s total, so it only flags a gap late in the day.'}</p>
    <h2>Units</h2><div class="card tight"><${Check} id="kj" name="Show kilojoules" on=${settings.kj} set=${kj => saveSettings({kj})}/></div>
    <h2>Your data</h2><button class="btn main" onClick=${exportXlsx}>Export to Excel</button><p class="hint" style="margin-bottom:14px">Every meal, food, set and check-in in one workbook, laid out so Claude or any other AI can analyse it straight away.</p>
    <button class="btn" onClick=${exportAll}>Make a backup</button><button class="btn" onClick=${() => Native.restore()}>Restore a backup or import from Hevy</button><p class="hint">${WEB ? "Everything lives in this browser only. Clearing this site's data deletes it, so back up now and then." : 'App updates keep everything. Uninstalling deletes it, so back up first.'} Neither file includes photos or API keys.</p><p class="hint">Photos and notes go to the AI service you choose when an entry is read. Reviews and questions also send the numbers they need. Nothing else leaves this device.</p>
    ${crash && html`<h2>Last crash</h2><pre class="card">${crash}</pre>`}
    <p class="hint" style="margin-top:28px">Lungebox ${window.APP_VERSION || ''}</p><//>`;
}

/* ---------- AI services ---------- */
const FIRST = ['anthropic', 'openai', 'gemini', 'openrouter'];
function Ai() {
  const mine = [...FIRST, ...Object.keys(settings.endpoints || {}).filter(x => !FIRST.includes(x))];
  return html`<${Sheet} title="AI service"><p class="grey" style="margin:4px 0 6px">Reads your photos, reviews your days and workouts, and answers questions.</p>
    ${mine.map(id => { const e = endpointOf(id), key = e.keyless || Native.hasKey(id), on = settings.endpoint === id; return html`<button class=${'choice ' + (on ? 'on' : '')} aria-pressed=${on} key=${id} onClick=${() => openSheet('service', {id})}><b>${e.name}</b><small>${on ? 'In use. ' : ''}${key ? (e.model ? modelName(e.model) : 'No model picked') : e.about}</small></button>`; })}
    <h2>Add your own</h2>${['compatible', 'messages'].map(t => html`<${Choice} name=${PROVIDERS[t].name} about=${PROVIDERS[t].about} pick=${() => openSheet('service', {id: `own-${uid()}`, type: t})}/>`)}<//>`;
}
function Service({s: {id, type}}) {
  const e = endpointOf((settings.endpoints || {})[id] || !type ? id : type), saved = !type || !!(settings.endpoints || {})[id];
  const [key, setKey] = useState(''), [url, setUrl] = useState(saved ? e.url : ''), [name, setName] = useState(saved ? e.name : ''), [err, setErr] = useState(''), [list, setList] = useState(null), [busy, setBusy] = useState(false), [q, setQ] = useState(''), [slot, setSlot] = useState(null);
  const has = e.keyless || (saved && Native.hasKey(id)), inUse = settings.endpoint === id;
  const find = async () => { setBusy(true); setErr(''); try { const l = await listModels(endpointOf(id), call); setList(l); if (!l.length) setErr('No models that can read photos were listed. Type a name instead.'); } catch (x) { setErr(x.message); setList([]); } setBusy(false); };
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
    if (!endpointOf(settings.endpoint).model || !aiReady() || !saved) saveSettings({endpoint: id});
    find();
  };
  const pickModel = m => { saveEndpoint(id, {[slot]: m}); setSlot(null); setQ(''); };
  const known = list && list.length ? list : e.type === 'anthropic' ? MODELS : [], shown = known.filter(m => `${m.id} ${m.name}`.toLowerCase().includes(q.toLowerCase()));
  if (slot) return html`<${Sheet} title=${slot === 'model' ? 'Model for photos' : 'Model for reviews'} back=${() => setSlot(null)}>
    <input class="text" style="margin:8px 0 10px" type="search" autocapitalize="off" aria-label="Search or type a model" placeholder="Search, or type a model's exact name" value=${q} onInput=${x => setQ(x.target.value)}/>${busy && html`<p class="grey" role="status">Loading models</p>`}${err && html`<p class="fail">${err}</p>`}
    ${slot === 'smart' && html`<${Choice} on=${!e.smart} name="Same as photos" pick=${() => pickModel('')}/>`}
    ${shown.slice(0, 60).map(m => html`<${Choice} key=${m.id} on=${e[slot] === m.id} name=${m.name} about=${m.id !== m.name && m.id} pick=${() => pickModel(m.id)}/>`)}${shown.length > 60 && html`<p class="hint">Search to see more.</p>`}
    ${q.trim() && !shown.some(m => m.id === q.trim()) && html`<${Choice} name=${`Use "${q.trim()}"`} pick=${() => pickModel(q.trim())}/>`}<//>`;
  const open = x => { setSlot(x); if (!list) find(); };
  return html`<${Sheet} title=${saved ? e.name : `${e.name} service`}><p class="grey" style="margin:4px 0 14px">${e.about}</p>
    ${e.custom && html`<div class="card tight"><div class="f"><label for="sn">Name</label><input id="sn" class="wide" placeholder="My server" value=${name} onInput=${x => setName(x.target.value)}/></div><div class="f"><label for="su">Address</label><input id="su" class="wide" type="url" autocapitalize="off" placeholder=${e.type === 'compatible' ? '192.168.1.20:11434/v1' : 'https://gateway.example.com'} value=${url} onInput=${x => setUrl(x.target.value)}/></div></div>`}
    ${has && !e.keyless ? html`<div class="card tight" style="margin-top:10px"><div class="f"><span class="l">Key saved<small>${WEB ? 'Encrypted in this browser' : 'Encrypted on this phone'}. Only ever sent to ${hostOf(e.url)}</small></span><button class="bad tb" onClick=${() => { Native.setKey(id, '', ''); redraw(); }}>Remove</button></div></div>` : ''}
    ${!has || e.custom ? html`<input class="text" style="margin-top:10px" type="password" autocomplete="off" aria-label="API key" placeholder=${e.custom ? 'API key, if it needs one' : 'API key'} value=${key} onInput=${x => setKey(x.target.value)}/>` : ''}
    ${err && html`<p class="fail">${err}</p>`}
    ${!has || e.custom ? html`<button class="btn main" style="margin-top:10px" disabled=${busy || (e.custom ? !url.trim() : !key.trim())} onClick=${connect}>${busy ? 'Connecting' : saved && has ? 'Save changes' : 'Connect'}</button>` : ''}
    ${!has && e.keys && html`<p class="hint">Make a key at <a href=${e.keys} target="_blank" rel="noopener noreferrer">${hostOf(e.keys)}</a>. You pay ${e.name} for what you use, so set a spending limit there too.</p>`}
    ${e.type === 'compatible' && html`<p class="hint">The model needs to be able to see images. ${WEB ? "From a website, the server also has to allow this site's address (for Ollama, set OLLAMA_ORIGINS), and only https or this computer will work." : 'For a server at home, use its local address while on the same Wi-Fi.'}</p>`}
    ${has && saved && html`<h2>Models</h2><div class="card tight">${[['model', 'Photos and food ideas', e.model ? modelName(e.model) : 'Pick a model'], ['smart', 'Reviews, plans and questions', e.smart ? modelName(e.smart) : 'Same as photos']].map(([k, t, v]) => html`<button class="f lk" onClick=${() => open(k)}><span class="l">${t}<small class=${k === 'model' && !e.model ? 'warn' : ''}>${v}</small></span><${Icon} n="next" s=${18}/></button>`)}</div>
      ${e.type === 'anthropic' && html`<p class="hint">Haiku is the cheapest. A stronger model for reviews costs more but reasons better.</p>`}
      ${!e.search && html`<p class="hint">This service can't search the web, so foods without a label are estimated.</p>`}
      ${inUse ? html`<p class="hint good">This is the service in use.</p>` : html`<button class="btn main" style="margin-top:14px" disabled=${!e.model} onClick=${() => saveSettings({endpoint: id})}>Use ${e.name}</button>`}`}
    ${e.custom && saved && html`<div style="margin-top:14px"><${Sure} text="Delete this service" act=${() => { removeEndpoint(id); closeSheet(); }}/></div>`}<//>`;
}
