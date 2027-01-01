'use strict';
/* The bar speed test: films a set and listens to echoes of a tone at the same time, then shows what each made of it. An experiment, only where EXTRA.bar exists (dev builds).
   The maths is in core/bar.js, the recorder in BarTest.java. Recordings stay on the phone until they're saved or deleted. */
const BAR_LEFT = [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+'], ['', 'Not sure']];
let barUsed = {ex: 'Squat (Barbell)', kg: '', front: true}; // what was typed last, for the next set
window.onBar = () => redraw();
const barList = () => JSON.parse(EXTRA.bar.list()).reverse();
const barSetup = l => `${l && l.ex ? l.ex : 'No exercise'}${l && l.kg ? `, ${lift(l.kg)} ${liftUnit()}` : ''}`;

function BarTests() {
  const [ex, setEx] = useState(barUsed.ex), [kg, setKg] = useState(barUsed.kg), [front, setFront] = useState(barUsed.front), all = barList(), may = EXTRA.bar.may(), st = JSON.parse(EXTRA.bar.state()), tone = settings.barTone !== false;
  const start = () => { barUsed = {ex: ex.trim(), kg, front}; openSheet('barlive'); };
  return html`<${Sheet} title="Bar speed test" foot=${may ? html`<button class="btn main" disabled=${!ex.trim()} onClick=${start}>Start recording</button>` : html`<button class="btn main" onClick=${() => EXTRA.bar.ask()}>Allow camera and microphone</button>`}>
    <div class="card tight"><div class="f"><label for="bx">Exercise</label><input id="bx" class="wide" list="bxs" value=${ex} onInput=${e => setEx(e.target.value)}/></div><div class="f"><label for="bk">Weight</label><input id="bk" inputmode="decimal" value=${kg} onInput=${e => setKg(e.target.value)}/><em>${liftUnit()}</em></div></div>
    <datalist id="bxs">${LIBRARY.slice(0, 400).map(e => html`<option value=${e.name}/>`)}</datalist>
    <div style="margin-top:12px"><${Seg} name="Camera" items=${[['front', 'Front camera'], ['back', 'Back camera']]} on=${front ? 'front' : 'back'} pick=${v => setFront(v === 'front')}/></div>
    <div class="card tight" style="margin-top:12px"><${Check} id="bt" name="Play the tone" about=${tone ? 'Needed for the echo. Turn it off if you can hear it' : 'Off, so this only films'} on=${tone} set=${barTone => saveSettings({barTone})}/></div>
    <h2>Where to put it</h2><div class="card steps"><ol><li>Anywhere the camera sees the movement: looking up at the dumbbells, at your side, or on a seat that moves.</li><li>Steady where it is, and safe from the weights.</li>${tone && html`<li>For the echo, within about 1.5 metres and with nothing between.</li>`}${tone && html`<li>Media volume at about three quarters.${st.volume < 0.6 ? html` <b class="warn">It's at ${Math.round(st.volume * 100)}% now.</b>` : ''}</li>`}</ol></div>
    <p class="hint">It films the set without sound, and keeps how the phone itself moves.${tone ? ' From the microphone it keeps only a narrow band around a high tone, which leaves out speech. Some people, and dogs, may hear the tone.' : ' The microphone stays off.'}</p>
    ${st.free < 500 && html`<p class="hint warn">Only ${Math.round(st.free)} MB free on this phone. A minute takes about 10 MB.</p>`}
    ${all.length > 0 && html`<h2>Recordings</h2><div class="card tight">${all.map(r => html`<${Row} key=${r.id} name=${barSetup(r.label)} about=${`${when(+r.id)}, ${r.mb.toFixed(1)} MB${r.video ? '' : ', no video'}${r.echo ? '' : ', no echo'}`} value=${r.label && r.label.reps ? plural(+r.label.reps, 'rep') : ''} go=${() => openSheet('barset', {id: r.id})}/>`)}</div>
      <button class="btn" style="margin-top:12px" onClick=${() => EXTRA.bar.save(`Lungebox bar speed ${today()}.zip`)}>Save all ${all.length > 1 ? all.length : ''} as one file</button><p class="hint">${all.reduce((t, r) => t + r.mb, 0).toFixed(0)} MB. Send it in the chat so the readings can be checked and improved.</p>`}<//>`;
}

/** While it records. What the camera sees is drawn from the same small pictures that get measured, so this is a true check of the framing. */
function BarLive() {
  const view = useRef(null), run = useRef(null), [st, setSt] = useState({secs: 0, tone: -1}), [reps, setReps] = useState(0);
  const end = () => { const r = run.current; if (!r || r.over) return; r.over = true; clearInterval(r.timer); EXTRA.bar.take(); EXTRA.bar.stop(); if (!r.id) return closeSheet(); EXTRA.bar.label(r.id, JSON.stringify({ex: barUsed.ex, kg: unlift(barUsed.kg)})); barEyes = {id: r.id, w: r.w}; swapSheet('barset', {id: r.id, fresh: true}); };
  useEffect(() => {
    const r = run.current = {id: EXTRA.bar.start(barUsed.front, settings.barTone !== false), w: barWatcher(), n: 0};
    if (!r.id) { notice("Couldn't start recording"); closeSheet(); return; }
    r.timer = setInterval(() => {
      const s = JSON.parse(EXTRA.bar.state()); if (!s.on) return end(); // five minutes are up, or the app was left
      const got = bytesOf(EXTRA.bar.take()), one = 4 + BAR.W * BAR.H, n = Math.floor(got.length / one);
      for (let i = 0; i < n; i++) { const o = i * one, t = (got[o] * 16777216 + got[o + 1] * 65536 + got[o + 2] * 256 + got[o + 3]) / 1000; r.w.add(t, got.subarray(o + 4, o + one)); }
      if (n && view.current) { const c = view.current.getContext('2d'), im = c.createImageData(BAR.W, BAR.H), o = (n - 1) * one + 4; for (let k = 0; k < BAR.W * BAR.H; k++) { im.data[4 * k] = im.data[4 * k + 1] = im.data[4 * k + 2] = got[o + k]; im.data[4 * k + 3] = 255; } c.putImageData(im, 0, 0); }
      setSt(s);
      if (++r.n % 12 === 0) setReps(repsIn(sharedSpeed(r.w)).length);
    }, 250);
    return () => { clearInterval(r.timer); if (!r.over) { r.over = true; EXTRA.bar.stop(); } };
  }, []);
  const wrong = [st.cameraWrong, st.soundWrong].filter(Boolean);
  return html`<div class="sheet barlive"><main><canvas ref=${view} width=${BAR.W} height=${BAR.H} class=${barUsed.front ? 'me' : ''} aria-label="What the camera sees"/>
    <p class="bartime">${mmss(st.secs || 0)}</p><p role="status">${reps >= BAR.least ? `${reps} reps seen` : 'Do your set, then come back and stop it'}</p>
    <p class=${st.tone >= 0 && st.tone < 15 && st.secs > 3 ? 'warn' : 'grey'}>${settings.barTone === false ? 'Filming only, the tone is off' : st.tone < 0 ? 'Starting the tone' : st.tone < 15 ? "It can hardly hear its own tone. Turn the media volume up" : 'It can hear its tone'}</p>${wrong.map(w => html`<p class="warn" role="alert">${w}</p>`)}</main>
    <div class="foot"><button class="btn main" onClick=${end}>Stop</button></div></div>`;
}
let barEyes = null; // what the camera measured in the recording just made

/** Both readings, and what really happened. */
function BarSet({s: {id, fresh}}) {
  const rec = barList().find(r => r.id === id), [res, setRes] = useState(null), [l, setL] = useState((rec && rec.label) || {});
  useEffect(() => {
    if (l.read || !rec) return;
    const t = setTimeout(() => {
      let eye = null, ear = null, info = JSON.parse(EXTRA.bar.info(id));
      try { if (barEyes && barEyes.id === id) eye = sharedSpeed(barEyes.w); } catch (e) { /* shown as not seen */ }
      try { const b = bytesOf(EXTRA.bar.sound(id)); if (b.length > 4800 * 4 * 3 && !(info.toneLevel < 10)) { ear = echoSpeed(tonesIn(b)); ear.from += Math.max(0, info.soundAt || 0) / 1000; } } catch (e) { /* shown as not heard */ }
      const c = compareBar(eye, ear), few = x => x.map(r => ({a: +r.a.toFixed(2), b: +r.b.toFixed(2), secs: +r.secs.toFixed(3), size: +r.size.toFixed(4)}));
      keep({read: {tone: info.toneOn !== false, seen: few(c.seen), heard: few(c.heard), pairs: c.pairs.map(([, h]) => (h ? c.heard.indexOf(h) : -1)), app: window.APP_VERSION}}); setRes(true);
    }, 60);
    return () => clearTimeout(t);
  }, []);
  /** The other half of each rep: nothing in the picture says for sure which way is the lift. */
  const turn = () => { const turned = !l.turned, c = compareBar(sharedSpeed(barEyes.w), null, turned); keep({turned, read: {...l.read, seen: c.seen.map(r => ({a: +r.a.toFixed(2), b: +r.b.toFixed(2), secs: +r.secs.toFixed(3), size: +r.size.toFixed(4)})), pairs: c.seen.map(s => l.read.heard.findIndex(h => Math.min(h.b, s.b) - Math.max(h.a, s.a) > 0.4 * Math.min(h.b - h.a, s.b - s.a)))}}); };
  const keep = more => setL(was => { const now = {...was, ...more}; EXTRA.bar.label(id, JSON.stringify(now)); return now; });
  if (!rec) return html`<${Sheet} title="Recording"><p class="grey">This recording is gone.</p><//>`;
  const r = l.read, secs = x => `${x.secs.toFixed(1)} s`, rows = r && (r.seen.length ? r.seen.map((q, i) => [q, r.heard[r.pairs[i]] || null]) : r.heard.map(q => [null, q])), slow = x => (x.length < BAR.least ? null : Math.round(slowedBy(x) * 100));
  return html`<${Sheet} title=${barSetup(l)} foot=${fresh && html`<button class="btn main" onClick=${() => closeSheet()}>Done</button>`}>
    <h2 style="margin-top:0">What really happened?</h2><div class="card tight"><div class="f"><label for="br">Reps you did</label><input id="br" inputmode="numeric" value=${l.reps ?? ''} onInput=${e => { const n = parseInt(e.target.value, 10); keep({reps: n > 0 ? n : null}); }}/></div>
      <div class="f"><span class="l">How many more could you have done?</span></div><div style="padding-bottom:12px"><${Pills} items=${BAR_LEFT} on=${l.left ?? null} pick=${left => keep({left})}/></div></div>
    <h2>What the phone made of it</h2>${!r ? html`<${Working} text="Reading the set"/>` : html`<div class="tiles"><div class="tile card"><small>Camera</small><b>${r.seen.length ? plural(r.seen.length, 'rep') : 'No set seen'}</b>${slow(r.seen) !== null && html`<small>Last ${slow(r.seen)}% slower than the quickest</small>`}</div><div class="tile card"><small>Echo</small><b>${r.heard.length ? plural(r.heard.length, 'rep') : r.tone === false ? 'Tone was off' : 'No set heard'}</b>${slow(r.heard) !== null && html`<small>Last ${slow(r.heard)}% slower than the quickest</small>`}</div></div>
      ${rows.length > 0 && html`<h2>Time to lift</h2><div class="card tight"><table class="bart"><thead><tr><th>Rep</th><th>Camera</th><th>Echo</th></tr></thead><tbody>${rows.map(([a, b], i) => html`<tr><td>${i + 1}</td><td>${a ? secs(a) : '–'}</td><td>${b ? secs(b) : '–'}</td></tr>`)}</tbody></table></div>${barEyes && barEyes.id === id && r.seen.length > 0 && html`<button class="more blue" onClick=${turn}>That's the way down. Time the other half</button>`}`}
      <p class="hint">This is a first try and will get things wrong. Your own count is what it gets checked against.</p>`}
    <div style="margin-top:16px"><${Sure} text="Delete this recording" act=${() => { EXTRA.bar.drop(id); closeSheet(); notice('Recording deleted'); }}/></div><//>`;
}
