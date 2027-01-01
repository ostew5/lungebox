'use strict';
/* The bar speed test: films a set, then counts and times its reps. An experiment, only where EXTRA.bar exists (dev builds).
   The maths is in core/bar.js, the recorder in BarTest.java. Recordings stay on the phone until they're saved or deleted. */
const BAR_LEFT = [['0', '0'], ['1', '1'], ['2', '2'], ['3', '3'], ['4', '4'], ['5', '5+'], ['', 'Not sure']];
let barUsed = {ex: 'Squat (Barbell)', kg: '', front: true}; // what was typed last, for the next set
window.onBar = () => redraw();
const barList = () => JSON.parse(EXTRA.bar.list()).reverse();
const barSetup = l => `${l && l.ex ? l.ex : 'No exercise'}${l && l.kg ? `, ${lift(l.kg)} ${liftUnit()}` : ''}`;

function BarTests() {
  const [ex, setEx] = useState(barUsed.ex), [kg, setKg] = useState(barUsed.kg), [front, setFront] = useState(barUsed.front), all = barList(), may = EXTRA.bar.may(), st = JSON.parse(EXTRA.bar.state());
  const start = () => { barUsed = {ex: ex.trim(), kg, front}; openSheet('barlive'); };
  return html`<${Sheet} title="Bar speed test" foot=${may ? html`<button class="btn main" disabled=${!ex.trim()} onClick=${start}>Start recording</button>` : html`<button class="btn main" onClick=${() => EXTRA.bar.ask()}>Allow the camera</button>`}>
    <div class="card tight"><div class="f"><label for="bx">Exercise</label><input id="bx" class="wide" list="bxs" value=${ex} onInput=${e => setEx(e.target.value)}/></div><div class="f"><label for="bk">Weight</label><input id="bk" inputmode="decimal" value=${kg} onInput=${e => setKg(e.target.value)}/><em>${liftUnit()}</em></div></div>
    <datalist id="bxs">${LIBRARY.slice(0, 400).map(e => html`<option value=${e.name}/>`)}</datalist>
    <div style="margin-top:12px"><${Seg} name="Camera" items=${[['front', 'Front camera'], ['back', 'Back camera']]} on=${front ? 'front' : 'back'} pick=${v => setFront(v === 'front')}/></div>
    <h2>Where to put it</h2><div class="card steps"><ol><li>Anywhere the camera sees the movement: looking up at the dumbbells, at your side, or on a seat that moves.</li><li>Steady where it is, and safe from the weights.</li><li>A weight stack or a plate works as well as you do.</li></ol></div>
    <p class="hint">It films the set without sound, and keeps how the phone itself moves. The microphone stays off, so your music plays on.</p>
    ${st.free < 500 && html`<p class="hint warn">Only ${Math.round(st.free)} MB free on this phone. A minute takes about 10 MB.</p>`}
    ${all.length > 0 && html`<h2>Recordings</h2><div class="card tight">${all.map(r => html`<${Row} key=${r.id} name=${barSetup(r.label)} about=${`${when(+r.id)}, ${r.mb.toFixed(1)} MB${r.video ? '' : ', no video'}`} value=${r.label && r.label.reps ? plural(+r.label.reps, 'rep') : ''} go=${() => openSheet('barset', {id: r.id})}/>`)}</div>
      <button class="btn" style="margin-top:12px" onClick=${() => EXTRA.bar.save(`Lungebox bar speed ${today()}.zip`)}>Save all ${all.length > 1 ? all.length : ''} as one file</button><p class="hint">${all.reduce((t, r) => t + r.mb, 0).toFixed(0)} MB. Send it in the chat so the readings can be checked and improved.</p>`}<//>`;
}

/** While it records. What the camera sees is drawn from the same small pictures that get measured, so this is a true check of the framing. */
function BarLive() {
  const view = useRef(null), run = useRef(null), [st, setSt] = useState({secs: 0}), [reps, setReps] = useState(0), [hold, setHold] = useState(false), held = useRef(0);
  const down = () => { setHold(true); held.current = setTimeout(end, 1000); }, up = () => { clearTimeout(held.current); setHold(false); }; // held, as a pocket presses things
  const end = () => { const r = run.current; if (!r || r.over) return; r.over = true; clearInterval(r.timer); EXTRA.bar.take(); EXTRA.bar.stop(); if (!r.id) return closeSheet(); EXTRA.bar.label(r.id, JSON.stringify({ex: barUsed.ex, kg: unlift(barUsed.kg)})); barEyes = {id: r.id, w: r.w}; swapSheet('barset', {id: r.id, fresh: true}); };
  useEffect(() => {
    const r = run.current = {id: EXTRA.bar.start(barUsed.front), w: barWatcher(), from: Date.now(), next: 8000};
    if (!r.id) { notice("Couldn't start recording"); closeSheet(); return; }
    r.timer = setInterval(() => {
      const s = JSON.parse(EXTRA.bar.state()); if (!s.on) return end(); // five minutes are up, or the app was left
      const got = bytesOf(EXTRA.bar.take()), one = 4 + BAR.W * BAR.H, n = Math.floor(got.length / one);
      for (let i = 0; i < n; i++) { const o = i * one, t = (got[o] * 16777216 + got[o + 1] * 65536 + got[o + 2] * 256 + got[o + 3]) / 1000; r.w.add(t, got.subarray(o + 4, o + one)); }
      if (n && view.current) { const c = view.current.getContext('2d'), im = c.createImageData(BAR.W, BAR.H), o = (n - 1) * one + 4; for (let k = 0; k < BAR.W * BAR.H; k++) { im.data[4 * k] = im.data[4 * k + 1] = im.data[4 * k + 2] = got[o + k]; im.data[4 * k + 3] = 255; } c.putImageData(im, 0, 0); }
      setSt(s);
      const t = Date.now(); // counting takes longer as the set grows, so it's done less often, and given up before pictures would be missed
      if (t - r.from > r.next) { setReps(barSet(r.w, {down: barDown(barUsed.ex)}).reps.length); const took = Date.now() - t; r.next = took > 4000 ? Infinity : t - r.from + Math.max(3000, 6 * took); }
    }, 250);
    return () => { clearInterval(r.timer); clearTimeout(held.current); if (!r.over) { r.over = true; EXTRA.bar.stop(); } };
  }, []);
  return html`<div class="sheet barlive"><main><canvas ref=${view} width=${BAR.W} height=${BAR.H} class=${barUsed.front ? 'me' : ''} aria-label="What the camera sees"/>
    <p class="bartime">${mmss(st.secs || 0)}</p><p role="status">${reps >= BAR.least ? `${reps} reps seen` : 'Do your set, then come back and stop it'}</p>
    ${st.cameraWrong && html`<p class="warn" role="alert">${st.cameraWrong}</p>`}</main>
    <div class="foot"><button class=${'btn wake' + (hold ? ' held' : '')} onPointerDown=${down} onPointerUp=${up} onPointerLeave=${up} onPointerCancel=${up} onContextMenu=${e => e.preventDefault()} onClick=${e => e.detail === 0 && end()}><i/><span>${hold ? 'Keep holding' : 'Hold to stop'}</span></button></div></div>`;
}
let barEyes = null; // what the camera measured in the recording just made

/** What it counted, and what really happened. */
function BarSet({s: {id, fresh}}) {
  const rec = barList().find(r => r.id === id), [l, setL] = useState((rec && rec.label) || {}), mine = barEyes && barEyes.id === id;
  const look = turned => { let reps = [], sure = 0; try { const o = barSet(barEyes.w, {turned, down: barDown(l.ex || '')}); reps = o.reps; sure = o.sure; } catch (e) { /* shown as not seen */ } return {seen: reps.map(r => ({a: +r.a.toFixed(2), b: +r.b.toFixed(2), secs: +r.secs.toFixed(3), size: +r.size.toFixed(2), part: r.part})), sure: +sure.toFixed(2), app: window.APP_VERSION}; };
  useEffect(() => { if (l.read || !rec) return; const t = setTimeout(() => keep({read: mine ? look(false) : {seen: [], app: window.APP_VERSION}}), 60); return () => clearTimeout(t); }, []);
  const keep = more => setL(was => { const now = {...was, ...more}; EXTRA.bar.label(id, JSON.stringify(now)); return now; });
  if (!rec) return html`<${Sheet} title="Recording"><p class="grey">This recording is gone.</p><//>`;
  const r = l.read, slow = r && slowedBy(r.seen), parts = r ? r.seen.filter(x => x.part).length : 0;
  return html`<${Sheet} title=${barSetup(l)} foot=${fresh && html`<button class="btn main" onClick=${() => closeSheet()}>Done</button>`}>
    <h2 style="margin-top:0">What really happened?</h2><div class="card tight"><div class="f"><label for="br">Reps you did</label><input id="br" inputmode="numeric" value=${l.reps ?? ''} onInput=${e => { const n = parseInt(e.target.value, 10); keep({reps: n > 0 ? n : null}); }}/></div>
      <div class="f"><span class="l">How many more could you have done?</span></div><div style="padding-bottom:12px"><${Pills} items=${BAR_LEFT} on=${l.left ?? null} pick=${left => keep({left})}/></div></div>
    <h2>What the camera counted</h2>${!r ? html`<${Working} text="Reading the set"/>` : html`<div class="tiles"><div class="tile card"><small>Reps</small><b>${r.seen.length || 'No set seen'}</b>${parts > 0 && html`<small>${parts} of them only part way</small>`}</div>${slow !== null && html`<div class="tile card"><small>Last rep</small><b>${Math.round(slow * 100)}% slower</b><small>than the quickest</small></div>`}</div>
      ${r.seen.length > 0 && html`<h2>Time to lift</h2><div class="card tight"><table class="bart"><thead><tr><th>Rep</th><th>Seconds</th></tr></thead><tbody>${r.seen.map((x, i) => html`<tr><td>${i + 1}${x.part ? ', part way' : ''}</td><td>${x.secs.toFixed(1)}</td></tr>`)}</tbody></table></div>${mine && html`<button class="more blue" onClick=${() => keep({turned: !l.turned, read: look(!l.turned)})}>That's the way down. Time the other half</button>`}`}
      <p class="hint">It can still get things wrong. Your own count is what it gets checked against.</p>`}
    <div style="margin-top:16px"><${Sure} text="Delete this recording" act=${() => { EXTRA.bar.drop(id); closeSheet(); notice('Recording deleted'); }}/></div><//>`;
}
