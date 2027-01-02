'use strict';
/* Recording a night: setup, the dark screen while it runs, and the morning after. Each stands alone, like the rest of ui-sleep.js. The logic is in core/record.js. */
const near15 = m => Math.round(m / 15) * 15;
/** One stray swipe in bed shouldn't put the night screen away, because then the phone's screen goes off. */
let backAt = 0;
const stayOnNight = () => { if (ui.sheets[ui.sheets.length - 1].kind !== 'sleeping' || !recorderState().running || Date.now() - backAt < 4000) return false; backAt = Date.now(); notice('Go back again to leave the night screen'); return true; };
/** Left open on another page while recording, it goes back to the night screen after a minute without a touch. */
let touched = Date.now();
for (const e of ['pointerdown', 'keydown', 'input']) window.addEventListener(e, () => { touched = Date.now(); }, true);
setInterval(() => { if (!document.hidden && settings.sleepMic && Date.now() - touched > MINUTE && !ui.sheets.some(s => s.kind === 'sleeping') && recorderState().running) openRecorder(); }, 10000);
const openRecorder = () => go({msg: '', sheets: [...ui.sheets.filter(s => s.kind !== 'sleeping'), {kind: 'sleeping', key: uid()}]});
/** Start sleep: setup the first time, and the alarm page the first time or when last night's alarm needs a look. Otherwise one tap starts it. */
function startSleep() {
  if (!settings.sleepMic || !mayRecord()) return openSheet('sleeprec');
  if (recorderState().running) return openRecorder();
  if (!settings.freeAsked && !EXTRA.recorder.free()) return openSheet('sleepfree');
  if (!EXTRA.alarm) return beginNight();
  if (alarmLooks()) armNight(settings.alarmMode, settings.alarmAt); else openSheet('bedtime');
}
/** Has an alarm been picked before, does it ring at an hour that fits a night, and would it be heard? */
const alarmLooks = () => { const far = nextAt(settings.alarmAt) - Date.now(); return !!settings.alarmPicked && (settings.alarmMode === 'none' || (far > 90 * MINUTE && far < 14 * HOUR && alarmState().volume !== 0)); };
/** Sets the alarm, or none, and starts the night. */
function armNight(mode, time) {
  saveSettings({alarmMode: mode, alarmAt: time, alarmPicked: true});
  if (mode === 'none') stopAlarm(); else if (!setAlarm(nextAt(time))) return notice("Android wouldn't set the alarm. Use your clock app tonight, or choose No alarm");
  beginNight();
}
/** What Start sleep will do, in one line. */
const alarmPlan = () => (settings.alarmMode === 'none' ? 'No alarm' : `${settings.alarmMode === 'easy' ? 'Easy wake-up by' : 'Alarm at'} ${clock(settings.alarmAt)}`);
/** The alarm is with Android by now, so whatever happens to the recording, it rings. */
function beginNight() {
  const failed = () => notice(`Couldn't start recording. ${alarmSet() ? `Your alarm is still set for ${alarmTime(alarmSet())}` : 'Your times can still be tracked'}`);
  if (!startRecording()) return failed();
  go({msg: '', sheets: [...ui.sheets.filter(s => !['sleeping', 'bedtime'].includes(s.kind)), {kind: 'sleeping', key: uid()}]});
  // The phone can still refuse a moment later.
  setTimeout(() => { const st = recorderState(); if (st.start && !st.end && !st.running) { EXTRA.recorder.drop(); go({sheets: ui.sheets.filter(s => s.kind !== 'sleeping')}); failed(); } }, 2500);
}
const wakeUp = () => { const at = alarmSet(); stopAlarm(); if (at) notice(`Your ${alarmTime(at)} alarm is off`); go({sheets: ui.sheets.filter(s => s.kind !== 'sleeping')}); finishRecording(); };
recordNote = k => { const open = ui.sheets.filter(s => s.kind !== 'sleeping'); go({sheets: k ? [...open, {kind: 'nightview', k, key: uid()}] : open}); if (!k) notice("That was too short to count as a night, so it wasn't kept"); };
window.onMic = () => { if (mayRecord() && ui.sheets.some(s => s.kind === 'sleeprec')) ui.micNo = false; else ui.micNo = true; redraw(); };

/* ---------- the first night ---------- */
function RecordSetup() {
  const [page, setPage] = useState('why'), times = () => (canUsePhone() ? swapSheet('sleepsetup') : swapSheet('night', {k: today()})), ok = mayRecord();
  useEffect(() => { ui.micNo = false; return () => EXTRA.recorder.listen(false); }, []);
  const wrap = (title, inside, more) => html`<${Sheet} title=${title}>${inside}${more}<//>`, justTimes = html`<button class="more blue" onClick=${times}>Just track my times</button>`;
  if (page === 'why') return wrap('Record your sleep', html`<div class="card"><p>Put your phone by your pillow and Lungebox listens to your breathing and movement. In the morning it estimates your light, deep and REM sleep.</p></div>
    <h2>Sound is never saved</h2><p class="grey">It's turned into loudness numbers on this phone as it's heard, then dropped. That goes for anyone else in the room too.${aiReady() ? ' Your hours can go to your AI service when you ask it something. Your stages never do.' : ''}</p>
    <h2>Stages are an estimate</h2><p class="grey">A phone can't see them the way a sleep lab does.</p>
    <button class="btn main" style="margin-top:16px" onClick=${() => { setPage('place'); if (!ok) EXTRA.recorder.ask(); }}>Continue</button>${!ok && html`<p class="hint">Android asks for the microphone next, and may ask to show the notification that stays up while Lungebox listens.</p>`}`, justTimes);
  if (!ok) return ui.micNo ? wrap('The microphone is off', html`<div class="card"><p>Lungebox can't record without the microphone. It can still track your times.</p></div><button class="btn main" style="margin-top:16px" onClick=${() => { ui.micNo = false; EXTRA.recorder.ask(); }}>Allow the microphone</button>`, justTimes) : wrap('Record your sleep', html`<${Working} text="Waiting for Android"/>`);
  return wrap('Set up your phone', html`<div class="card steps"><ol><li>Near your head, on the bedside table or the edge of the mattress.</li><li>Microphone end uncovered, not under the pillow.</li><li>Plugged in if you can.</li></ol></div>
    <${Hearing}/><p class="hint">A partner, pet, fan or music can make stages harder to work out. Your times will still be there.</p>
    <button class="btn main" style="margin-top:16px" onClick=${() => { EXTRA.recorder.listen(false); saveSettings({sleepMic: true}); closeSheet(); startSleep(); }}>${EXTRA.alarm ? 'Continue' : 'Start sleep'}</button><button class="more blue" onClick=${() => { saveSettings({sleepMic: true, ...(settings.sleepFrom ? {} : {sleepFrom: 'mic'})}); closeSheet(); notice('Ready. Tap Start sleep when you go to bed'); }}>I'll start it at bedtime</button>`);
}
/** Proof that it can hear, before a whole night depends on it. The bar is loudness over the quietest it has been. */
function Hearing() {
  const [s, setS] = useState({v: 0, said: ''}), bar = useRef({low: null, since: Date.now(), heard: 0});
  useEffect(() => {
    EXTRA.recorder.listen(true);
    const t = setInterval(() => {
      const db = EXTRA.recorder.level(), b = bar.current, now = Date.now();
      if (db < 0) return;
      b.low = b.low === null ? db : Math.min(b.low + 0.02, db);
      const v = Math.min(1, Math.max(0, (db - b.low) / 25));
      if (v > 0.2) b.heard = now;
      setS({v, said: b.heard && now - b.heard < 10000 ? 'We can hear you' : now - Math.max(b.since, b.heard) > 10000 ? 'Very quiet. Check nothing covers the microphone' : 'Breathe, or tap the mattress'});
    }, 100);
    return () => { clearInterval(t); EXTRA.recorder.listen(false); };
  }, []);
  return html`<div class="card hearing"><div class="hear"><i style=${`transform:scaleX(${s.v.toFixed(2)})`}/></div><p role="status">${s.said || 'Listening'}</p></div>`;
}

/* ---------- the alarm ---------- */
const alarmTime = t => clock(hhmm(new Date(t)));
const alarmSays = () => { const at = alarmSet(); return at ? `Alarm ${settings.alarmMode === 'easy' ? 'by' : 'at'} ${alarmTime(at)}` : 'No alarm'; };
/** Asked the first time, and from Change after that. Opens on whatever was used last. */
function Bedtime() {
  const [mode, setMode] = useState(settings.alarmMode), [time, setTime] = useState(settings.alarmAt), at = nextAt(time), far = at - Date.now(), easy = mode === 'easy';
  return html`<${Sheet} title="Start sleep" foot=${html`<button class="btn main" onClick=${() => armNight(mode, time)}>Start sleep</button>`}><${Seg} name="Alarm" items=${[['easy', 'Easy wake-up'], ['exact', 'Exact time'], ['none', 'No alarm']]} on=${mode} pick=${setMode}/>
    ${mode === 'none' ? html`<p class="grey" style="margin-top:16px">Your sleep is still recorded. Nothing will wake you.</p>` : html`<div class="card tight" style="margin-top:12px"><${TimeStep} id="al" name=${easy ? 'Wake me by' : 'Wake me at'} v=${time} set=${v => v && setTime(v)} start="06:30"/></div>
      <p class="grey" style="margin-top:12px">${easy ? `It rings from ${alarmTime(Math.max(Date.now(), at - settings.alarmWindow * MINUTE))}, when you seem closest to waking, and never later than ${alarmTime(at)}.` : `It rings at ${alarmTime(at)}, however deeply you're sleeping.`} That's ${sleepText(Math.max(1, Math.round(far / MINUTE)) / 60)} from now.</p>
      ${alarmState().volume === 0 && html`<p class="hint warn" role="alert">Your phone's alarm volume is off, so the alarm would be silent. Turn it up first.</p>`}`}<//>`;
}
/** An alarm still to come after the recording has ended, so it can be turned off. */
const AlarmLeft = () => { const at = alarmSet(); return at > 0 && !recorderState().running && html`<div class="card tight" style="margin-top:12px"><div class="f"><span class="l">Alarm set for ${alarmTime(at)}</span><button class="blue tb" onClick=${() => { stopAlarm(); redraw(); notice('Alarm off'); }}>Turn off</button></div></div>`; };
function AlarmSettings() {
  if (!EXTRA.alarm) return null;
  const pick = (name, key, items) => html`<div class="f"><span class="l">${name}</span></div><div style="padding:0 0 12px"><${Seg} name=${name} items=${items.map(m => [m, `${m} min`])} on=${settings[key]} pick=${v => saveSettings({[key]: v})}/></div>`;
  return html`<h2>Alarm</h2><${AlarmLeft}/><div class="card tight">${pick('Easy wake-up can ring this much early', 'alarmWindow', [15, 30, 45])}${pick('Snooze', 'alarmSnooze', [5, 9, 15])}<${Check} id="aq" name="Start quiet" about="Gets louder over a minute" on=${settings.alarmQuiet} set=${alarmQuiet => saveSettings({alarmQuiet})}/><${Check} id="av" name="Vibrate" on=${settings.alarmVibrate} set=${alarmVibrate => saveSettings({alarmVibrate})}/></div>
    ${!alarmSet() && html`<button class="btn" style="margin-top:10px" onClick=${() => notice(setAlarm(Date.now() + 15000, 0) ? 'Rings in 15 seconds. Lock your phone to try it' : "Android wouldn't set the alarm")}>Try the alarm</button>`}<p class="hint">It uses your phone's alarm sound and alarm volume. It still rings if recording stops or your phone restarts, but not if your phone is off.</p><${NightLog}/>`;
}

/** Asked once. Battery saving is what most often closes an app that runs all night. */
function SleepFree() {
  const ok = EXTRA.recorder.free(), on = () => { saveSettings({freeAsked: true}); closeSheet(); startSleep(); };
  return html`<${Sheet} title="Let it run all night"><div class="card"><p>Your phone can close apps overnight to save battery, which would stop the recording. Android asks you to let Lungebox run in the background.</p></div>
    ${ok ? html`<p class="grey" style="margin-top:14px" role="status">Allowed.</p><button class="btn main" style="margin-top:12px" onClick=${on}>Continue</button>` : html`<button class="btn main" style="margin-top:16px" onClick=${() => EXTRA.recorder.askFree()}>Allow</button><button class="more blue" onClick=${on}>Skip</button>`}<//>`;
}

/* ---------- the dark screen ---------- */
function Sleeping() {
  const [now, setNow] = useState(Date.now()), [hold, setHold] = useState(false), timer = useRef(null), st = recorderState(), early = now - st.start < REC.undo;
  // It stays on all night, unless that would leave too little battery for the alarm.
  const spare = st.battery >= REC.flat || st.charging;
  useEffect(() => { EXTRA.recorder.awake(spare); return () => EXTRA.recorder.awake(false); }, [spare]);
  // The app is in front here, which is the only time Android lets a recording that was stopped start again.
  useEffect(() => { const t = setInterval(() => { const s = recorderState(); if (!document.hidden && s.start && !s.end && !s.running) EXTRA.recorder.start(); if (s.battery >= REC.flat || s.charging) EXTRA.recorder.awake(true); setNow(Date.now()); }, 5000); return () => { clearInterval(t); clearTimeout(timer.current); }; }, []);
  // The words move a little every few minutes, so the same dots aren't lit all night.
  const spot = Math.floor(now / (3 * MINUTE)), drift = `transform:translate(${spot * 7 % 5 * 8 - 16}px,${spot * 3 % 7 * 14 - 42}px)`;
  const down = () => { setHold(true); timer.current = setTimeout(wakeUp, 1000); }, up = () => { setHold(false); clearTimeout(timer.current); };
  const low = st.battery < REC.low && !st.charging;
  // Once a minute at first, while there's still someone awake to move the phone. After that it leaves the answer up.
  const [heard, setHeard] = useState(null), mins = Math.floor((now - st.start) / MINUTE);
  useEffect(() => { if (mins >= 3 && mins <= 20) setHeard(breathHeard(bytesOf(EXTRA.recorder.read()))); }, [mins]);
  return html`<div class="sheet sleeping"><main style=${drift}><p class="nightclock">${clock(hhmm(new Date(now)))}</p><p>${early ? 'Recording. Leave this screen on' : `Recording since ${clock(hhmm(new Date(st.start)))}`}</p>${EXTRA.alarm && html`<p>${alarmSays()}</p>`}${heard !== null && html`<p role="status">${heard ? 'It can hear you breathing' : "Can't hear you breathing yet. Point the bottom of the phone at your face"}</p>`}${low && html`<p>Battery is at ${st.battery}%. ${spare ? 'Plug in, or the screen may turn off before morning' : 'The screen may turn off to save it. Recording carries on'}</p>`}</main>
    <div class="foot">${early ? html`<button class="btn" onClick=${() => { cancelRecording(); stopAlarm(); closeSheet(); notice('Recording cancelled'); }}>Cancel</button>`
      // A screen reader sends a click with no pointer behind it, which counts as meaning it.
      : html`<button class=${'btn wake' + (hold ? ' held' : '')} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => e.preventDefault()} onClick=${e => e.detail === 0 && wakeUp()}><i/><span>${hold ? 'Keep holding' : "I'm awake"}</span></button><small>Hold for a second</small>`}</div></div>`;
}

/* ---------- the morning ---------- */
const BANDS = [['a', 'Awake', '#ffb340'], ['r', 'REM', '#c792ff'], ['l', 'Light', '#4aa8ff'], ['d', 'Deep', '#6f7bff']], HUE = Object.fromEntries(BANDS.map(b => [b[0], b[2]]));
/** Stage minutes to the nearest 15, but never none for something that was there. */
const stageText = m => (!m ? 'None' : m < 8 ? 'Under 15 min' : sleepText(near15(m) / 60));
/** A curve through the points that never goes past one of them (a monotone cubic). */
function curveOf(p) {
  const t = slopes(p);
  return `M${p[0][0].toFixed(1)} ${p[0][1].toFixed(1)}` + p.slice(1).map(([x, y], i) => { const h = (x - p[i][0]) / 3; return `C${(p[i][0] + h).toFixed(1)} ${(p[i][1] + t[i] * h).toFixed(1)} ${(x - h).toFixed(1)} ${(y - t[i + 1] * h).toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)}`; }).join('');
}
function slopes(p) { const k = p.slice(1).map((q, i) => (q[1] - p[i][1]) / (q[0] - p[i][0])); return p.map((_, i) => (!i || i === p.length - 1 || k[i - 1] * k[i] <= 0 ? 0 : 2 * k[i - 1] * k[i] / (k[i - 1] + k[i]))); }
/** How high that curve is at x. */
function heightAt(p, x) {
  const t = slopes(p), i = Math.max(0, Math.min(p.length - 2, p.findIndex(q => q[0] >= x) - 1)), [x0, y0] = p[i], [x1, y1] = p[i + 1], w = x1 - x0, u = (x - x0) / w, v = 1 - u;
  return v * v * v * y0 + 3 * v * v * u * (y0 + t[i] * w / 3) + 3 * v * u * u * (y1 - t[i + 1] * w / 3) + u * u * u * y1;
}
/** One line through four bands, with a gap where it couldn't tell. Slide along it for a time and a stage. still: a tap picks the spot, and sideways drags are left to the page. */
function StageLine({sound, still}) {
  const [at, setAt] = useState(null), W = 340, B = 64, G = 4, L = 88, R = 10, H = 4 * B + 3 * G, parts = lineParts(sound.line), total = parts.reduce((s, [, m]) => s + m, 0), sums = lineTotals(sound.line);
  const X = m => L + m / total * (W - L - R), Y = c => { const i = BANDS.findIndex(b => b[0] === c); return i * (B + G) + B / 2; }, t = m => clock(hhmm(new Date(sound.at + m * MINUTE)));
  const hue = `stg${sound.at}`; let m0 = 0; const steps = parts.map(([c, m]) => ({c, a: m0, b: m0 += m})), gaps = steps.filter(s => s.c === 'x');
  // The curve goes through the middle of each stretch, or along most of a long one, so every stretch reaches its own band.
  const runs = []; for (const s of steps) { if (s.c === 'x') { runs.push([]); continue; } if (!runs.length) runs.push([]); const w = X(s.b) - X(s.a), e = Math.min(w / 2, 9), r = runs[runs.length - 1], prev = steps[steps.indexOf(s) - 1], next = steps[steps.indexOf(s) + 1], x0 = !prev || prev.c === 'x' ? X(s.a) : X(s.a) + e, x1 = !next || next.c === 'x' ? X(s.b) : X(s.b) - e; r.push([x0, Y(s.c)]); if (x1 - x0 > 0.5) r.push([x1, Y(s.c)]); }
  const curves = runs.filter(r => r.length > 1), under = r => `${curveOf(r)}L${r[r.length - 1][0].toFixed(1)} ${H}L${r[0][0].toFixed(1)} ${H}Z`, along = m => `${(m / total * 100).toFixed(2)}%`;
  const slide = e => { if (e.type === 'pointermove' && (still || !e.buttons)) return; const r = e.currentTarget.getBoundingClientRect(); setAt(Math.max(0, Math.min(total - 1, ((e.clientX - r.left) / r.width * W - L) / (W - L - R) * total))); };
  const here = at === null ? null : steps.find(s => at < s.b), name = c => (c === 'x' ? 'Not clear' : BANDS.find(b => b[0] === c)[1]);
  const step = e => { const by = {ArrowLeft: -1, ArrowRight: 1}[e.key]; if (!by) return; e.preventDefault(); const i = here ? steps.indexOf(here) + by : 0; if (steps[i]) setAt(steps[i].a); };
  return html`<p class="grey pt" role="status">${here ? html`<b style=${`color:${HUE[here.c] || ''}`}>${name(here.c)}</b> ${t(here.a)} to ${t(here.b)}` : still ? '' : 'Slide along the line to see each part'}</p>
    <svg class="stages" viewBox=${`0 0 ${W} ${H + 22}`} tabindex="0" role="img" aria-label=${`Estimated stages: ${BANDS.map(([c, n]) => `${n} ${stageText(sums[c] || 0)}`).join(', ')}`} onPointerDown=${still ? null : slide} onClick=${still ? slide : null} onPointerMove=${slide} onKeyDown=${step}>
      <defs><linearGradient id=${hue} gradientUnits="userSpaceOnUse" x1=${L} x2=${W - R} y1="0" y2="0">${steps.filter(s => s.c !== 'x').flatMap(s => [html`<stop offset=${along(s.a + Math.min(4, (s.b - s.a) / 3))} stop-color=${HUE[s.c]}/>`, html`<stop offset=${along(s.b - Math.min(4, (s.b - s.a) / 3))} stop-color=${HUE[s.c]}/>`])}</linearGradient></defs>
      <rect x="0" y="0" width=${W} height=${H} rx="12"/>
      ${BANDS.map(([c, n], i) => html`${i > 0 && html`<line class="split" x1="10" x2=${W - 10} y1=${i * (B + G) - G / 2} y2=${i * (B + G) - G / 2}/>`}<text class="n" x="10" y=${i * (B + G) + 29} style=${`fill:${HUE[c]}`}>${n}</text><text class="v" x="10" y=${i * (B + G) + 45}>${stageText(sums[c] || 0)}</text>`)}
      ${gaps.map(g => html`<line class="gap" x1=${X(g.a) + 2} x2=${X(g.b) - 2} y1=${Y('l')} y2=${Y('l')}/>`)}
      ${curves.map(r => html`<path class="under" style=${`fill:url(#${hue})`} d=${under(r)}/><path style=${`stroke:url(#${hue})`} d=${curveOf(r)}/>`)}${here && html`<line class="at" x1=${X(at)} x2=${X(at)} y1="0" y2=${H}/>${here.c !== 'x' && html`<circle cx=${X(at)} cy=${heightAt(curves.find(r => r[r.length - 1][0] >= X(at) - 0.1) || curves[curves.length - 1], X(at))} r="6" style=${`fill:${HUE[here.c]}`}/>`}`}
      ${[[0, 'start'], [total / 2, 'middle'], [total, 'end']].map(([m, a]) => html`<text class="v" x=${X(m)} y=${H + 17} text-anchor=${a}>${t(m)}</text>`)}</svg>
    ${sums.x > 0 && html`<p class="grey">Not clear for about ${sleepText(Math.max(15, near15(sums.x)) / 60)}. The line is dashed there.</p>`}`;
}
/** Why there are no stages, only where the numbers support a reason. */
const WHY_NOT = {noise: "Your breathing was too quiet to pick out from the room, so stages can't be estimated. A fan or air con can cover it. Try pointing the bottom of the phone at your face, away from the fan.", quiet: 'It was very quiet. Check nothing covered the microphone.', mic: "The microphone gave nothing for most of the night. Another app may have been using it, or it was covered.", short: 'Stages need at least 3 hours.'};
const heardPart = s => { const t = lineTotals(s.line), all = Object.values(t).reduce((a, b) => a + b, 0), x = t.x || 0; return `It could only tell your stages for about ${sleepText(near15(all - x) / 60)} of ${sleepText(near15(all) / 60)}, so these stages cover part of the night.`; };
const fanSays = s => s.fan && s.fan.length > 0 && html`<p class="grey" style="margin-top:12px">${s.fan.map(([a, b]) => `From ${clock(hhmm(new Date(s.at + a * MINUTE)))} to ${clock(hhmm(new Date(s.at + b * MINUTE)))}`).join(', and ').replace(/, and From/g, ', and from')} there was a steady beat in the sound, like a fan turning. Breathing is harder to hear over that.</p>`;
function NightView({s: {k}}) {
  const n = sleepLog.nights[k];
  if (!n || !n.sound) return html`<${Night} s=${{k}}/>`;
  const s = n.sound, first = Object.values(sleepLog.nights).filter(x => x.sound).length === 1, st = recorderState();
  return html`<${Sheet} title=${k === today() ? 'Last night' : `Night before ${dayWord(k)}`}><p class="bignight">${nightHours(n).replace(/^a/, 'A')}</p><div class="nighttimes"><span class="grey">${nightLine(n)}</span><button class="blue" onClick=${() => openSheet('night', {k})}>Fix the times</button></div>
    ${s.why === 'used' && n.by === 'sound' && html`<p class="grey">Stopped for you when you picked up your phone.</p>`}${s.why === 'lost' && html`<p class="grey">Recording stopped at ${clock(hhmm(new Date(s.end)))}, because the phone turned off or Android closed the app.</p>`}
    ${s.line ? html`<${StageLine} sound=${s}/>${fanSays(s)}<p class="grey" style="margin-top:12px">Stages are estimated from your breathing and how you move, and are often wrong for part of the night. Look at the pattern over a few weeks, not one night.</p>` : html`<div class="card" style="margin-top:14px"><b>Times only</b><p class="grey" style="margin-top:4px">${WHY_NOT[s.say] || WHY_NOT.noise}</p></div>${fanSays(s)}`}
    <${AlarmLeft}/>${first && !EXTRA.alarm && html`<p class="grey" style="margin-top:10px">Your alarm still comes from your clock app.</p>`}
    ${st.end === s.end && html`<${NightLog}/><h2>While this is being tested</h2><p class="grey">The night used ${Math.max(0, st.used)}% of your battery${st.charging ? ', though it may have been plugged in' : ''}. You can save the numbers behind this night: how loud it was and how the phone moved. They hold no sound.</p><button class="btn" style="margin-top:10px" onClick=${() => Native.exportFile(fileName('sleep', 'bin', k), 'application/octet-stream', EXTRA.recorder.all())}>Save the numbers</button>`}<//>`;
}
/** What happened to the last recording, in order. */
const LOGGED = {start: 'Recording started', again: 'Recording started again', refused: "Android didn't allow the recording", nomic: 'The microphone was busy', mic: 'The microphone was back', closed: 'Android stopped the recording', 'stop you': 'You ended it', 'stop used': 'Ended, as you were using your phone', 'stop long': 'Ended after 14 hours', 'stop lost': 'Closed off when you opened the app'};
const DARK = {button: "Screen went off. You or your phone turned it off", away: 'Screen went off after you left the app', closed: 'Screen went off after you left the night screen', battery: 'Screen went off to save battery'};
/** 'dark button 43' in words, with the battery under it. */
const loggedLine = (what, more) => { const [a, b, c] = what.split(' '); return a === 'dark' ? [DARK[b] || DARK.button, `Battery ${c}%`] : a === 'light' ? ['Screen came back on', `Battery ${b}%`] : a.startsWith('exit') ? [`App closed: ${EXITS[a.slice(4)] || 'no reason given'}`, more && more !== 'null' ? more : ''] : [LOGGED[what] || what, '']; };
const EXITS = {1: 'the app closed itself', 2: 'the phone stopped it', 3: 'the phone was low on memory', 4: 'the app crashed', 5: 'the app crashed', 6: 'the app stopped responding', 8: 'a permission was changed', 9: 'it used too much battery or processor', 10: 'it was closed by hand or by the phone', 11: 'the user was stopped', 16: 'it was updated'};
function NightLog() {
  const st = recorderState(); if (!st.start || st.running) return null;
  // The app closing after the night ended, as it does for an update, says nothing about the night. Android also logs tidying away spare parts of the app's browser.
  const l = JSON.parse(EXTRA.recorder.log()).filter(([t, what, more]) => !what.startsWith('exit') || ((!st.end || t <= st.end) && !/isolated not needed/i.test(more)));
  const lines = l.some(x => !x[1].startsWith('exit')) ? l : [[st.start, 'start'], ...l, ...(st.end ? [[st.end, `stop ${st.why}`]] : [])]; // nights before this was kept
  return html`<h2>What happened</h2><div class="card tight">${lines.sort((a, b) => a[0] - b[0]).map(([t, what, more]) => { const [say, small] = loggedLine(what, more); return html`<div class="f"><span class="l">${say}${small && html`<small>${small}</small>`}</span><span>${clock(hhmm(new Date(t)))}</span></div>`; })}</div>`;
}
/** The person's own usual minutes, once there are seven nights with clear stages. */
function UsualStages() {
  const l = Object.entries(sleepLog.nights).filter(([k, n]) => k > shift(today(), -30) && n.sound && mostHeard(n.sound)).map(([, n]) => lineTotals(n.sound.line)); if (l.length < 7) return null;
  return html`<h2>Your usual stages</h2><div class="card tight">${BANDS.map(([c, name]) => html`<div class="f"><span class="l">${name}</span><span>${stageText(l.reduce((s, x) => s + (x[c] || 0), 0) / l.length)}</span></div>`)}</div><p class="hint">Averaged over ${l.length} nights in the last 30 days. Estimated from sound.</p>`;
}
