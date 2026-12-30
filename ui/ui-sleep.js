'use strict';
/* Sleep: one card that says where things stand, setup, one night, and the Sleep page. Each stands alone, so it can sit anywhere. The logic is in core/sleep.js. */
const sleepText = h => { const m = Math.round(h * 60); return m < 60 ? `${m} min` : m % 60 ? `${Math.floor(m / 60)} h ${m % 60} min` : `${m / 60} h`; };
const guessed = n => n.by === 'phone' || n.by === 'sound';
const near5 = m => Math.round(m / 5) * 5;
/** A phone's night is an estimate, so it's shown to the nearest 5 minutes and says about. Hours from an old check-in stay as they were typed. */
const nightHours = n => (guessed(n) ? `about ${sleepText(near5(n.h * 60) / 60)}` : n.from ? sleepText(n.h) : `${+n.h.toFixed(2)} h`);
const nightTime = (n, t) => hhmm(new Date(guessed(n) ? near5(t / MINUTE) * MINUTE : t));
const nightTimes = n => (n.from ? `${clock(nightTime(n, n.from))} to ${clock(nightTime(n, n.to))}` : '');
const healthName = () => (EXTRA.health ? EXTRA.health.name() : 'your health app');
const nightFromText = n => (n.by === 'phone' ? 'from your phone' : n.by === 'sound' ? 'recorded' : n.by === 'health' ? `from ${healthName()}` : n.from ? 'your times' : 'from a check-in');
const nightLine = n => [nightTimes(n), nightFromText(n)].filter(Boolean).join(', ');
const openNight = (k = today()) => openSheet((sleepLog.nights[k] || {}).sound ? 'nightview' : 'night', {k}), openSetup = () => openSheet(canRecord() ? 'sleeprec' : 'sleepsetup');
/** Every state in one place: bold line, small line, and where a tap goes. */
function sleepSays() {
  const st = sleepState(), n = sleepLog.nights[today()], slept = n && `Slept ${nightHours(n)}`;
  return st && {st, ...{
    bed: {b: 'Going to bed?', s: 'Record your sleep', go: startSleep, button: 'Start sleep'},
    recording: {b: `Recording since ${clock(hhmm(new Date(recorderState().start || Date.now())))}`, s: "Sound isn't saved. Tap when you wake up", go: openRecorder},
    reading: {b: 'Working out your night', s: 'A few seconds', go: () => {}},
    sound: {b: slept, s: n && `${nightTimes(n)}. ${n.sound && n.sound.line ? 'Stages estimated' : 'Tap to open'}`, go: () => openNight()},
    off: {b: 'Track your sleep', s: canRecord() ? 'Light, deep and REM, estimated from sound' : 'Nothing to press at night', go: openSetup, button: 'Set up', shuts: true},
    unfinished: {b: 'Finish sleep setup', s: 'One Android setting to go', go: () => openSheet('sleepsetup')},
    waiting: {b: 'Sleep is on', s: 'Your first night shows tomorrow morning', go: () => openSheet('sleep')},
    phone: {b: slept, s: n && `${nightLine(n)}. Tap to fix`, go: () => openNight()},
    watch: {b: slept, s: n && nightLine(n), go: () => openNight()},
    typed: {b: slept, s: n && nightLine(n), go: () => openNight()},
    missing: {b: 'No sleep found last night', s: 'Tap to add it', go: () => openNight()},
    removed: {b: 'Last night removed', s: 'Tap to add times', go: () => openNight()},
    lost: {b: 'Sleep tracking is off', s: settings.sleepFrom === 'watch' ? `${healthName()} no longer shares sleep. Tap to fix` : 'Usage access is off. Tap to fix', go: () => openSheet('sleepsetup')},
    type: {b: "Add last night's sleep", s: 'Type when you slept and woke', go: () => openNight(), shuts: true},
  }[st]};
}
/** Offered once there has been a check-in, so a new person isn't met by several setup cards. */
function SleepCard() {
  const x = sleepSays();
  if (!x || (x.shuts && (settings.sleepCardOff || !Object.values(body.days).some(d => d.at)))) return null;
  return html`<div class="needbox sleepcard"><button class=${'card morning' + (x.shuts ? ' shuts' : '') + (['phone', 'watch', 'typed', 'sound'].includes(x.st) ? ' did' : '')} onClick=${x.go}><${Icon} n="moon" s=${22}/><span><b>${x.b}</b><small>${x.s}</small></span>${x.button && html`<em>${x.button}</em>`}</button>${x.shuts && html`<button class="dismiss" aria-label="Don't show sleep here" onClick=${() => saveSettings({sleepCardOff: true})}><${Icon} n="close" s=${18}/></button>`}</div>`;
}
/** For Body and Settings: always there, even after the card is put away. */
function SleepRow() { const x = sleepSays(); return html`<div class="card tight"><button class="f lk" onClick=${() => openSheet('sleep')}><span class="l">Sleep<small>${x ? x.b : 'Tracked'}</small></span><${Icon} n="next" s=${18}/></button></div>`; }

/* ---------- turning it on ---------- */
function SleepSetup() {
  const step = settings.sleepStep, lost = settings.sleepFrom === 'phone' && !usageOn(), [page, setPage] = useState(lost ? 'access' : 'why'), [again, setAgain] = useState(false), strict = canUsePhone() && EXTRA.sleep.strict();
  const leave = () => { if (settings.sleepStep === 'done' || settings.sleepStep === 'watch') saveSettings({sleepStep: ''}); closeSheet(); };
  // The result is for when it has just been turned on. The back button of the phone leaves without passing through leave.
  useEffect(() => () => { if (['done', 'watch'].includes(settings.sleepStep)) saveSettings({sleepStep: ''}); }, []);
  const type = () => { saveSettings({sleepFrom: 'type', sleepStep: ''}); swapSheet('night', {k: today()}); }, android = () => { setAgain(false); askUsage(); }, main = (text, act) => html`<button class="btn main" style="margin-top:16px" onClick=${act}>${text}</button>`;
  const wrap = (title, inside, later = true) => html`<${Sheet} title=${title} back=${leave}>${inside}${later && html`<button class="more grey" style="display:block" onClick=${leave}>Not now</button>`}<//>`;
  const access = html`<div class="card steps"><ol><li>Tap the button below.</li><li>Find Lungebox and turn it on.</li><li>Come back here.</li></ol></div>${strict && html`<p class="hint">Android may say this setting is restricted. If so, come back and we'll show you the next step.</p>`}${main('Open Android settings', android)}`;
  if (step === 'done') {
    const n = sleepLog.nights[today()], count = Object.values(sleepLog.nights).filter(x => x.by !== 'you').length;
    if (readingScreen) return wrap('Sleep is on', html`<${Working} text="Looking for past nights"/>`, false);
    if (settings.sleepFrom === 'watch' && !count) return wrap('Sleep is allowed', html`<div class="card"><p>Allowed, but there's no sleep in ${healthName()} yet. Check that your watch's app shares sleep with it.</p></div>${canUsePhone() && main('Use my phone for now', () => { saveSettings({sleepStep: ''}); setPage('access'); })}`);
    if (!n) return wrap('Sleep is on', html`<div class="card"><p>${count ? `Found ${plural(count, 'past night')}. The next one shows tomorrow morning.` : 'Your first night shows tomorrow morning.'} Just open the app.</p></div>${main('Done', leave)}`, false);
    return wrap('Sleep is on', html`<div class="card"><p class="grey">Last night</p><p class="read"><b>${nightHours(n).replace(/^a/, 'A')}</b></p><p class="grey">${nightLine(n)}</p></div>${count > 1 && html`<p class="hint">Found ${plural(count, 'night')} in all.</p>`}<h2>Does this look right?</h2><button class="btn main" onClick=${leave}>Looks right</button><button class="btn" style="margin-top:10px" onClick=${() => { saveSettings({sleepStep: ''}); swapSheet('night', {k: today()}); }}>Fix the times</button>`, false);
  }
  if (step === 'watch') return wrap('Sleep from your watch', html`<${Working} text=${`Asking ${healthName()}`}/>`);
  if (step === 'unlocked' && !again) return wrap('Now turn on usage access', html`<div class="card steps"><ol><li>Tap the button below.</li><li>Find Lungebox and turn it on.</li><li>Come back here.</li></ol></div>${main('Open Android settings', android)}<button class="more blue" onClick=${() => askUsage('info')}>Open app info again</button><p class="hint">Can't see Allow restricted settings? Try turning on usage access first. It often only appears after that.</p>`);
  if (step === 'denied' && !again) return wrap('Not on yet', strict ? html`<h2>Did Android say “Restricted setting”?</h2><p class="grey">Android does this for apps installed from a file. To allow it:</p><div class="card steps" style="margin-top:12px"><ol><li>Tap Open app info.</li><li>Tap the three dots at the top, then Allow restricted settings. On some phones it's at the bottom of the page instead.</li><li>Come back here.</li></ol></div>${main('Open app info', () => askUsage('info'))}<button class="btn" style="margin-top:10px" onClick=${() => { setAgain(true); setPage('access'); }}>I didn't see that, try again</button>`
    : html`<div class="card"><p>Find Lungebox in the list and turn it on.</p></div>${main('Open Android settings', android)}`);
  if (page === 'access') return wrap('Turn on usage access', access);
  return wrap('Track your sleep', html`${canUsePhone() && html`<div class="card"><p>Your phone already notes when its screen turns on and off. Lungebox reads that when you open it, and takes the long quiet stretch overnight as sleep. Nothing runs while you sleep.</p><p style="margin-top:10px">It's an estimate. Lying awake after you put the phone down counts as sleep. You can fix any night.</p></div>
      <h2>What you're allowing</h2><p class="grey">Android calls this usage access. It also lets an app see which apps you used. Lungebox only uses screen and unlock times, and doesn't keep or send which apps you used.</p>`}${aiReady() && html`<p class="grey" style="margin-top:10px">Your sleep hours can go to your AI service when you ask it something.</p>`}
    ${canUsePhone() && main('Use my phone', () => (usageOn() ? (startPhoneSleep(), syncSleep(), redraw()) : setPage('access')))}
    ${canUseWatch() && html`<button class="btn" style="margin-top:10px" onClick=${() => { saveSettings({sleepStep: 'watch'}); EXTRA.health.ask(); }}>I wear a watch or ring to bed</button>`}<button class="more blue" onClick=${type}>Type it in myself</button>`);
}

/* ---------- one night ---------- */
/** A time with a quarter hour either way, and tappable to type. */
const TimeStep = ({id, name, v, set, start}) => { const by = d => { const [h, m] = (v || start).split(':').map(Number), x = v ? (h * 60 + m + d + 1440) % 1440 : h * 60 + m; set(`${pad(Math.floor(x / 60))}:${pad(x % 60)}`); };
  return html`<div class="f tstep"><label for=${id}>${name}</label><span class="near"><button aria-label=${`${name} 15 minutes earlier`} onClick=${() => by(-15)}>−</button><input id=${id} class="when" type="time" value=${v} onChange=${e => set(e.target.value)}/><button aria-label=${`${name} 15 minutes later`} onClick=${() => by(15)}>+</button></span></div>`; };
/** s.add shows a date box, for a night that isn't in the list. */
function Night({s: {k, add}}) {
  const old = sleepLog.nights[k], was = sleepLog.auto[k], removed = !!sleepLog.skip[k], start = old && old.from ? {bed: nightTime(old, old.from), up: nightTime(old, old.to)} : {bed: '', up: ''}, [d, setD] = useState(start), set = o => setD({...d, ...o});
  const usual = usualNight(sleepLog.nights, k), at0 = m => { const x = (near5(m) + 1440) % 1440; return `${pad(Math.floor(x / 60))}:${pad(x % 60)}`; };
  const at = (day, x) => { const [h, m] = x.split(':').map(Number), r = keyDate(day); r.setHours(h, m); return r.getTime(); };
  // A bedtime after 3 pm was the evening before.
  const both = d.up && d.bed, to = both && at(k, d.up), from = both && at(d.bed >= '15:00' ? shift(k, -1) : k, d.bed), same = d.bed === start.bed && d.up === start.up;
  const wrong = !both ? '' : to <= from ? 'You woke before you fell asleep. Check both times.' : to - from > 18 * HOUR ? "That's over 18 hours. Check both times." : to > Date.now() ? "That wake time hasn't happened yet." : '';
  const back = () => { bringBack(k); closeSheet(); notice('Changed back'); }, whose = was && (was.by === 'phone' ? "the phone's times" : was.by === 'sound' ? 'the recorded times' : was.by === 'health' ? "your watch's times" : 'what you had');
  return html`<${Sheet} title=${add ? 'Add a night' : k === today() ? 'Last night' : `Night before ${dayWord(k)}`} foot=${html`<button class="btn main" disabled=${!both || !!wrong || same} onClick=${() => { editNight(k, {h: Math.round((to - from) / HOUR * 100) / 100, from, to}); closeSheet(); notice('Saved. Your times are kept for this night'); }}>Save</button>`}>
    ${removed && html`<p class="grey" style="margin:4px 0 12px">You removed this night.</p>`}
    <div class="card tight" style="margin-top:4px">${add && html`<div class="f"><label for="nk">Day you woke up</label><input id="nk" class="when" type="date" max=${today()} value=${k} onChange=${e => e.target.value && e.target.value <= today() && swapSheet('night', {k: e.target.value, add})}/></div>`}
      <${TimeStep} id="nb" name="Fell asleep" v=${d.bed} set=${bed => set({bed})} start=${usual ? at0(usual.bed) : '22:30'}/><${TimeStep} id="nu" name="Woke up" v=${d.up} set=${up => set({up})} start=${usual ? at0(usual.wake) : '06:30'}/></div>
    ${wrong ? html`<p class="hint warn" role="alert">${wrong}</p>` : html`<p class="read" style="margin:14px 0"><b>${both && !same ? sleepText((to - from) / HOUR) : old ? nightHours(old).replace(/^a/, 'A') : '–'}</b> ${old && same && html`<span class="grey">${nightFromText(old)}</span>`}</p>`}
    ${was && html`<button class="btn" onClick=${back}>Go back to ${whose} (${nightTimes(was) || nightHours(was)})</button>`}
    ${old && html`<button class="btn" style="margin-top:10px" onClick=${() => { editNight(k, null); closeSheet(); notice('Night removed. Open it to bring it back'); }}>I didn't sleep then, remove it</button>`}<//>`;
}

/* ---------- the Sleep page ---------- */
const nightKeys = () => Object.keys(sleepLog.nights).filter(k => k <= today()).sort();
/** Seven nights as bars, with a dashed line at your usual hours. Tap one to open it. */
function NightBars() {
  const N = sleepLog.nights, ks = span(today(), 7), all = nightKeys().filter(k => k > shift(today(), -30)).map(k => N[k].h), usual = all.length > 2 ? all.reduce((a, b) => a + b, 0) / all.length : 0, top = Math.max(9, ...ks.map(k => (N[k] ? N[k].h : 0)));
  return html`<div class="nbars">${ks.map(k => { const n = N[k]; return html`<button key=${k} aria-label=${`${dayName(k)}, ${n ? nightHours(n) : 'no sleep recorded'}`} onClick=${() => openNight(k)}><b>${n ? `${+n.h.toFixed(1)}` : ''}</b><span><i class=${k === today() ? 'now' : ''} style=${`height:${n ? n.h / top * 100 : 1.5}%`}/>${usual > 0 && html`<u style=${`bottom:${usual / top * 100}%`}/>`}</span><small>${keyDate(k).toLocaleDateString(undefined, {weekday: 'short'})}</small></button>`; })}</div>
    <p class="hint">Hours asleep, by the day you woke up.${usual ? ` Dashed line: your average, ${sleepText(near5(usual * 60) / 60)}.` : ''}</p>`;
}
function SleepMonth() {
  const N = sleepLog.nights, T = today(), month = nightKeys().filter(k => k > shift(T, -30)), avg = month.length ? month.reduce((s, k) => s + N[k].h, 0) / month.length : null, usual = usualNight(N, shift(T, 1)), at = m => clock(hhmm(new Date(keyDate(T).getTime() + near5(m) * MINUTE)));
  return html`${month.length > 0 && html`<h2>Last 30 days</h2><div class="card"><div class="total two" style="margin-top:0"><div class="stat"><small>Average</small>${month.some(k => guessed(N[k])) ? `About ${sleepText(near5(avg * 60) / 60)}` : sleepText(avg)}</div>${usual ? html`<div class="stat"><small>Usually</small>${at(usual.bed)} to ${at(usual.wake)}</div>` : html`<div class="stat"><small>Nights</small>${month.length}</div>`}</div>
      ${month.length >= 7 && html`<${Line} rows=${month.map(k => ({t: dayNo(k), v: Math.round(N[k].h * 100) / 100, label: dayName(k)}))} fmt=${sleepText} label="Hours asleep" date=${dayDate}/>`}</div>`}`;
}
function NightList() {
  const N = sleepLog.nights, T = today(), listed = [...new Set([...nightKeys(), ...Object.keys(sleepLog.skip).filter(k => k <= T && sleepLog.auto[k])])].sort().reverse(), [n, setN] = useState(10);
  return html`<h2>Nights</h2>${listed.length > 0 && html`<div class="card tight">${listed.slice(0, n).map(k => html`<button class="f lk" key=${k} onClick=${() => openNight(k)}><span class="l">${k === T ? 'Last night' : dayName(k)}<small>${!N[k] ? 'Removed' : guessed(N[k]) ? nightTimes(N[k]) : nightLine(N[k])}</small></span><span>${N[k] ? nightHours(N[k]) : ''}</span><${Icon} n="next" s=${18}/></button>`)}${listed.length > n && html`<button class="more blue" onClick=${() => setN(n + 30)}>Show more</button>`}</div>`}
    <button class="btn" style="margin-top:10px" onClick=${() => openSheet('night', {k: T, add: true})}>Add a night</button>`;
}
/** Which sources are on, and turning them on. */
function SleepFrom() {
  const x = sleepSays(), setup = x && ['off', 'unfinished', 'lost'].includes(x.st), phone = settings.sleepFrom === 'phone';
  return html`${(canUsePhone() || canUseWatch() || canRecord()) && (!setup || canRecord()) && html`<h2>How sleep is tracked</h2><div class="card tight">${canRecord() && html`<div class="f"><span class="l">Microphone<small>${settings.sleepMic ? 'Times and estimated stages, on nights you tap Start sleep' : 'Estimates light, deep and REM sleep'}</small></span>${!settings.sleepMic && html`<button class="blue tb" onClick=${() => openSheet('sleeprec')}>Set up</button>`}</div>`}${canUsePhone() && html`<${Check} id="sa" name=${canRecord() ? 'Screen times' : 'Your phone'} about=${canRecord() ? 'For nights you forget to start. From when you put your phone down and pick it up' : 'From when you put it down and pick it up. An estimate'} on=${phone} set=${on => { if (!on) saveSettings({sleepFrom: sleepShared ? 'watch' : settings.sleepMic ? 'mic' : 'type'}); else if (usageOn()) { startPhoneSleep(); saveSettings({sleepStep: ''}); syncSleep(); } else openSheet('sleepsetup'); redraw(); }}/>`}${canUseWatch() && html`<div class="f"><span class="l">Watch or ring<small>${sleepShared ? `Times from ${healthName()} are used first` : `More exact, if yours shares sleep with ${healthName()}`}</small></span>${!sleepShared && html`<button class="blue tb" onClick=${() => { saveSettings({sleepStep: 'watch'}); openSheet('sleepsetup'); EXTRA.health.ask(); }}>Connect</button>`}</div>`}</div>`}`;
}
const SleepHint = () => { const last = sleepLog.nights[today()]; return html`<p class="hint">Your suggested weights take last night's hours into account${canRecord() ? ', never the stages' : ''}.${last && last.by === 'phone' ? ' Lying awake after you put the phone down counts as sleep, so fix any night that looks wrong.' : ''}</p>`; };
function Sleep() {
  const last = sleepLog.nights[today()], x = sleepSays();
  return html`<${Sheet} title="Sleep">
    ${last && last.sound && last.sound.line && html`<${StageLine} sound=${last.sound}/><p class="grey" style="margin-bottom:12px">Last night's stages, estimated from sound.</p>`}
    ${x && html`<button class="card rec" style="margin-top:4px" onClick=${x.st === 'waiting' ? () => openNight() : x.go}><b>${x.b}</b><small>${x.st === 'waiting' ? `${x.s}. Tap to add last night yourself` : x.s}</small></button>`}
    ${canRecord() && !['bed', 'recording', 'reading'].includes(x && x.st) && html`<button class="btn main" style="margin-top:10px" onClick=${startSleep}>Start sleep</button>`}
    <${AlarmLeft}/><${SleepMonth}/><${UsualStages}/><${NightList}/><${SleepFrom}/>${canRecord() && settings.sleepMic && html`<${AlarmSettings}/>`}<${SleepHint}/><//>`;
}
