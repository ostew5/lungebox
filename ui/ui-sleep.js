'use strict';
/* Sleep: last night, the last month, and where the numbers come from. How a night is worked out is in core/sleep.js. */
const sleepText = h => { const m = Math.round(h * 60); return m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`; };
const nightTimes = n => (n.from ? `${clock(hhmm(new Date(n.from)))} to ${clock(hhmm(new Date(n.to)))}` : '');
const nightLine = n => [nightTimes(n), n.woke && `up ${n.woke === 1 ? 'once' : `${n.woke} times`}`, n.by === 'you' ? 'typed in' : n.by === 'health' ? `from ${EXTRA.health ? EXTRA.health.name() : 'your health app'}` : ''].filter(Boolean).join(', ');
const canTrack = () => !!EXTRA.sleep && EXTRA.sleep.status() !== 'none';
const askSleep = () => { saveSettings({sleepAuto: true}); EXTRA.sleep.ask(); };
/** Allowed or not, in a few words. */
const sleepState = () => { const n = sleepLog.nights[today()]; return n ? `Last night ${sleepText(n.h)}` : sleepAuto() ? 'Tracked by your phone' : canTrack() ? 'Not tracked yet' : 'Add a night'; };
const SleepRow = () => html`<div class="card tight"><button class="f lk" onClick=${() => openSheet('sleep')}><span class="l">Sleep<small>${sleepState()}</small></span><${Icon} n="next" s=${18}/></button></div>`;
function SleepTile() {
  const n = sleepLog.nights[today()];
  return html`<${Tile} to="sleep" name="Sleep" big=${n ? sleepText(n.h) : canTrack() && !sleepAuto() ? 'Not tracked' : 'No night yet'} small=${n ? nightTimes(n) || 'last night' : canTrack() && !sleepAuto() ? 'Tap to turn it on' : sleepAuto() ? 'Shows after your next night' : 'Tap to add one'}/>`;
}
function Sleep() {
  const N = sleepLog.nights, keys = Object.keys(N).filter(k => k <= today()).sort(), [n, setN] = useState(10), last = N[today()], month = keys.filter(k => k > shift(today(), -30)), avg = month.length ? month.reduce((s, k) => s + N[k].h, 0) / month.length : null, usual = usualNight(N, shift(today(), 1));
  const at = m => clock(hhmm(new Date(keyDate(today()).getTime() + m * MINUTE))), can = canTrack(), on = sleepAuto(), health = EXTRA.health && EXTRA.health.status() !== 'none';
  return html`<${Sheet} title="Sleep">
    ${last ? html`<div class="card" style="margin-top:4px"><p class="read"><b>${sleepText(last.h)}</b> <span class="grey">last night</span></p><p class="grey">${nightLine(last)}</p><button class="more blue" onClick=${() => openSheet('night', {k: today()})}>Change</button></div>`
      : html`<div class="card" style="margin-top:4px"><p class="grey">${on ? 'Nothing for last night yet. It shows once your phone has been put down for a few hours overnight and picked up again.' : 'Nothing for last night yet.'}</p><button class="more blue" onClick=${() => openSheet('night', {k: today()})}>Add last night</button></div>`}
    ${can && !on && html`<h2>Track it for me</h2><div class="card"><p>Your phone already notes when its screen turns on and off. Lungebox reads that when you open it and works out your night from the long gap, so nothing runs while you sleep and it uses next to no battery.</p>
      <button class="btn main" style="margin-top:12px" onClick=${() => (EXTRA.sleep.status() === 'on' ? (saveSettings({sleepAuto: true}), syncSleep()) : askSleep())}>Turn on</button>${EXTRA.sleep.status() !== 'on' && html`<p class="hint">Android calls this usage access. Find Lungebox in the list and switch it on. Lungebox only looks at screen on, off and unlock times, never which apps you use, and they stay on this phone.</p>
      <p class="hint">If Android says the setting is restricted: open App info, tap the three dots, then Allow restricted settings, and come back here.</p><button class="more blue" onClick=${() => EXTRA.sleep.details()}>Open App info</button>`}</div>`}
    ${month.length > 0 && html`<h2>Last 30 days</h2><div class="card"><div class="total two" style="margin-top:0"><div class="stat"><small>Average</small>${sleepText(avg)}</div>${usual ? html`<div class="stat"><small>Usually</small>${at(usual.bed)} to ${at(usual.wake)}</div>` : html`<div class="stat"><small>Nights</small>${month.length}</div>`}</div>
      <${Line} rows=${month.map(k => ({t: dayNo(k), v: Math.round(N[k].h * 100) / 100, label: dayName(k)}))} fmt=${sleepText} label="Hours asleep" date=${dayDate}/></div>`}
    ${keys.length > 0 && html`<h2>Nights</h2><div class="card tight">${[...keys].reverse().slice(0, n).map(k => html`<button class="f lk" key=${k} onClick=${() => openSheet('night', {k})}><span class="l">${dayName(k)}<small>${nightLine(N[k])}</small></span><span>${sleepText(N[k].h)}</span><${Icon} n="next" s=${18}/></button>`)}${keys.length > n && html`<button class="more blue" onClick=${() => setN(n + 30)}>Show more</button>`}</div>`}
    ${(on || health) && html`<h2>Where it comes from</h2><div class="card tight">${can && EXTRA.sleep.status() === 'on' && html`<${Check} id="sa" name="Track sleep" about="From when you put your phone down and pick it up" on=${settings.sleepAuto} set=${sleepAuto => { saveSettings({sleepAuto}); syncSleep(); }}/>`}${health && html`<div class="f"><span class="l">Watch or ring<small>${sleepShared ? `Sleep from ${EXTRA.health.name()} is used first` : `If yours shares sleep with ${EXTRA.health.name()}, that is more exact`}</small></span>${!sleepShared && html`<button class="blue tb" onClick=${() => EXTRA.health.ask()}>Connect</button>`}</div>`}</div>`}
    <p class="hint">${can ? 'From your phone it is an estimate. Reading a book or lying awake after you put the phone down counts as sleep, so fix any night that looks wrong. ' : ''}Your suggested weights take last night into account.</p><//>`;
}
/** One night, by when you fell asleep and woke. */
function Night({s: {k}}) {
  const old = sleepLog.nights[k], t = x => hhmm(new Date(x)), [d, setD] = useState({bed: old && old.from ? t(old.from) : '', up: old && old.to ? t(old.to) : ''}), set = o => setD({...d, ...o});
  const at = (day, x) => { const [h, m] = x.split(':').map(Number), r = keyDate(day); r.setHours(h, m); return r.getTime(); };
  // A bedtime after 3 pm was the evening before.
  const to = d.up && at(k, d.up), from = d.bed && at(d.bed >= '15:00' ? shift(k, -1) : k, d.bed), ok = d.up && d.bed && to > from && to - from <= 18 * HOUR && to <= Date.now(), same = old && old.from && d.bed === t(old.from) && d.up === t(old.to);
  return html`<${Sheet} title=${k === today() ? 'Last night' : `Night before ${dayWord(k)}`} foot=${html`<button class="btn main" disabled=${!ok || same} onClick=${() => { editNight(k, {h: Math.round((to - from) / HOUR * 100) / 100, from, to}); closeSheet(); notice('Sleep saved'); }}>Save</button>`}>
    <div class="card tight" style="margin-top:4px"><div class="f"><label for="nk">Day you woke up</label><input id="nk" class="when" type="date" max=${today()} value=${k} onChange=${e => e.target.value && e.target.value <= today() && swapSheet('night', {k: e.target.value})}/></div>
      <div class="f"><label for="nb">Fell asleep</label><input id="nb" class="when" type="time" value=${d.bed} onChange=${e => set({bed: e.target.value})}/></div><div class="f"><label for="nu">Woke up</label><input id="nu" class="when" type="time" value=${d.up} onChange=${e => set({up: e.target.value})}/></div></div>
    <p class=${d.up && d.bed && !ok ? 'hint warn' : 'hint'}>${d.up && d.bed ? ok ? `${sleepText(same ? old.h : (to - from) / HOUR)} asleep` : "Those times don't make a night. Check them." : old ? `${sleepText(old.h)}, typed in as hours` : 'A rough time is fine.'}</p>
    ${old && html`<${Sure} text="Remove this night" act=${() => { editNight(k, null); closeSheet(); }}/>`}<//>`;
}
