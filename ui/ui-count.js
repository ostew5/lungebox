'use strict';
/* Counting reps in a workout. Count reps opens the camera screen: put the phone down, lift, pick it up, and the reps are in the set's box for you to tick. It stays on for that
   exercise, so for the next set the phone only has to be put down again. In between, the camera is off and the phone is free to use.
   Only where EXTRA.bar exists. The maths is in core/bar.js. A set keeps what was seen of it in `seen` until the workout is finished. */
let countOn = '', countAsked = '', countFront = true, countTouch = 0; // the exercise it's on for, one waiting for the camera to be allowed, which camera, and when the screen was last touched
window.addEventListener('pointerdown', () => { countTouch = Date.now(); }, true);
window.onBar = () => { const id = countAsked; countAsked = ''; if (id && EXTRA.bar.may()) openCount(id); redraw(); };
const canCount = b => !!EXTRA.bar && !active.editing && !active.past && ['w', 'b'].includes(findExercise(b.ex).kind);
/** The set a count would go to: [which, side], or null if every set is done, or one is filled in and waiting for its tick. */
function countTo(b) {
  const si = b.sets.findIndex(s => !s.done), s = b.sets[si]; if (!s) return null;
  if (!twoSides(b, s)) return s.reps === null ? [si, ''] : null;
  const at = ['l', 'r'].find(k => sideOf(s, k).reps === null); return at ? [si, at] : null;
}
function openCount(id) {
  if (!EXTRA.bar.may()) { countAsked = id; EXTRA.bar.ask(); return; }
  const b = active && active.blocks.find(x => x.id === id); if (!b) return;
  if (!countTo(b)) { notice(b.sets.every(s => s.done) ? 'Add a set first' : 'Tick this set first'); return; }
  countOn = id; if (burstHide) burstHide(); openSheet('count', {id});
}
const CountPill = ({b}) => html`<button class=${'countpill' + (countOn === b.id ? ' on' : '')} aria-label=${countOn === b.id ? 'Counting is on. Open the camera' : 'Count reps with the camera'} onClick=${() => openCount(b.id)}><${Icon} n="camera" s=${20}/>${countOn === b.id ? 'Counting' : 'Count reps'}</button>`;

/** Hands the pictures to a worker, as counting takes seconds and would freeze the screen. */
const countIn = (w, o) => new Promise((done, no) => { const k = new Worker('bar.js'), end = f => x => { k.terminate(); f(x); }; k.onmessage = end(e => done(e.data)); k.onerror = end(e => no(e)); k.postMessage({w: {times: w.times, pics: w.pics}, o}); });
const countPics = async (w, o) => { const t = Date.now(); try { return {...await countIn(w, o), worker: true, ms: Date.now() - t}; } catch (e) { return {...barSet(w, o), worker: false, ms: Date.now() - t}; } };

/** Puts a count in its set. */
function fillCount(id, si, at, n, seen) {
  const bi = active ? active.blocks.findIndex(b => b.id === id) : -1, b = active && active.blocks[bi], s = b && b.sets[si]; if (!s || s.done) return;
  const reps = at ? joinSides(...['l', 'r'].map(k => (k === at ? {...sideOf(s, k), reps: n} : sideOf(s, k))), assisted(b.ex)) : {reps: n};
  setSet(bi, si, {...(n ? reps : {}), bad: undefined, seen});
}
/** Counts what was watched and fills it in. It may question the count a little later, once it has looked at the set four other ways. */
async function countSet(w, id, si, at, rec) {
  const b = active.blocks.find(x => x.id === id), o = {down: barDown(b.ex)}, {reps, sure, worker, ms} = await countPics(w, o), n = reps.length, secs = reps.map(r => +r.secs.toFixed(2));
  const read = {seen: reps.map(r => ({a: +r.a.toFixed(2), b: +r.b.toFixed(2), secs: +r.secs.toFixed(3), size: +r.size.toFixed(2), part: r.part})), sure: +sure.toFixed(2), app: window.APP_VERSION, worker, ms}, label = {ex: b.ex, kg: null, read, workout: true};
  EXTRA.bar.label(rec, JSON.stringify(label));
  const seen = {rec, n, secs, part: n > 0 && reps[n - 1].part, rpe: barEffort(reps)};
  return {n, fill: () => {
    fillCount(id, si, at, n, seen);
    if (n) Promise.all(barCrops(w).map(c => countIn(c, o).then(r => r.reps.length))).then(all => {
      const ask = barDoubt(n, all), now = active && active.blocks.find(x => x.id === id), s = now && now.sets[si]; EXTRA.bar.label(rec, JSON.stringify({...label, read: {...read, others: all}}));
      if (ask && s && !s.done && s.seen && s.seen.rec === rec && (at ? sideOf(s, at) : s).reps === n) fillCount(id, si, at, n, {...s.seen, ask, at});
    }, () => {});
  }};
}

/** Is anything moving, between two small pictures? Averages of 8 x 8 points, so a grainy picture doesn't count. */
function countMoves(a, b) { let n = 0; for (let y = 0; y < BAR.H; y += 8) for (let x = 0; x < BAR.W; x += 8) { let d = 0; for (let j = 0; j < 8; j++) for (let i = 0; i < 8; i++) { const k = (y + j) * BAR.W + x + i; d += a[k] - b[k]; } if (Math.abs(d) > 64 * 5) n++; } return n >= 2; }
const COUNT = {keep: 180, settle: 6, lull: 6, set: 4}; // CHOICE, seconds: how far back it looks, being put down again is only moving it, standing still ends the clock, the shortest set worth reading

function CountLive({s: {id}}) {
  const view = useRef(null), run = useRef(null), [st, setSt] = useState({phase: 'place'}), b = active && active.blocks.find(x => x.id === id), to = b && countTo(b), [front, setFront] = useState(countFront);
  const stop = () => { const r = run.current; if (!r || r.over) return null; r.over = true; clearInterval(r.timer); EXTRA.bar.stop(); return r; };
  const quit = () => { const r = stop(); if (r && r.id) EXTRA.bar.drop(r.id); closeSheet(); };
  // Picked up, or Done. With nothing worth reading it closes without a word, as the phone was only wanted for something else.
  const end = asked => {
    const r = run.current; if (!r || r.over) return; if (!asked && !r.saw) return quit();
    addPics(r); stop(); setSt({phase: 'reading'});
    countSet(r.w, id, r.to[0], r.to[1], r.id).then(c => { if (!r.gone) { closeSheet(); c.fill(); } }, () => { if (!r.gone) { closeSheet(); notice("Couldn't count that set"); } });
  };
  const addPics = r => {
    const got = bytesOf(EXTRA.bar.take()), one = 4 + BAR.W * BAR.H, n = Math.floor(got.length / one);
    for (let i = 0; i < n; i++) { const o = i * one, t = (got[o] * 16777216 + got[o + 1] * 65536 + got[o + 2] * 256 + got[o + 3]) / 1000, px = got.subarray(o + 4, o + one); r.w.add(t, px); r.last = t; r.now = px; }
    const old = r.w.times.findIndex(t => t > r.last - COUNT.keep); if (old > 60) { r.w.times.splice(0, old); r.w.pics.splice(0, old); }
    return n;
  };
  useEffect(() => {
    if (!to) { closeSheet(); return; }
    const r = run.current = {id: EXTRA.bar.start(front, true), w: barWatcher(), hand: barHand(), to, last: 0, from: null, moved: 0, saw: false, was: null, feels: false};
    if (!r.id) { notice("Couldn't start the camera"); closeSheet(); return; }
    r.timer = setInterval(() => {
      const s = JSON.parse(EXTRA.bar.state()); if (!s.on) return end(); // ten minutes are up, or the app was left
      const n = addPics(r), t = r.last, down = r.hand.down, h = EXTRA.bar.hold();
      if (h) { const {g, spin} = JSON.parse(h); r.feels = true; r.hand.add(Date.now() / 1000, g, spin); }
      if (down && !r.hand.down) { if (Date.now() / 1000 - r.put > COUNT.settle) return end(); r.from = null; r.saw = false; } // still finding a place for it
      if (!down && r.hand.down) r.put = Date.now() / 1000;
      const set = r.hand.down || !r.feels;
      if (n && view.current) { const c = view.current.getContext('2d'), im = c.createImageData(BAR.W, BAR.H); for (let k = 0; k < BAR.W * BAR.H; k++) { im.data[4 * k] = im.data[4 * k + 1] = im.data[4 * k + 2] = r.now[k]; im.data[4 * k + 3] = 255; } c.putImageData(im, 0, 0); }
      if (n && (!r.was || t - r.was[0] >= 0.4)) { if (r.was && set && countMoves(r.now, r.was[1])) { r.moved = t; if (r.from === null) r.from = t; } r.was = [t, r.now.slice()]; }
      if (r.from !== null && r.moved - r.from > COUNT.set) r.saw = true;
      if (r.from !== null && t - r.moved > COUNT.lull) r.from = null;
      const light = r.now ? r.now.reduce((a, v) => a + v, 0) / r.now.length : 99;
      setSt({phase: !set ? 'place' : r.from !== null && t - r.from > 2 ? 'watch' : 'ready', secs: r.from === null ? 0 : t - r.from, dark: light < 14, wrong: s.cameraWrong && !r.now ? s.cameraWrong : '', rest: active && active.restUntil ? restLeft() : 0});
    }, 250);
    return () => { r.gone = true; if (stop() && r.id) EXTRA.bar.drop(r.id); };
  }, [front]);
  if (!b) return null;
  const h = to && hintFor(b, to[0]), v = h && (to[1] ? h[to[1]] : h), plan = v && v.reps ? `. Try ${v.kg ? `${kgText(v.kg)} × ` : ''}${v.reps}` : '', P = st.phase;
  return html`<div class="sheet count"><div class="top"><h1 class="st1">${b.ex}<small>${to ? `Set ${to[0] + 1}${to[1] ? `, ${to[1] === 'l' ? 'left' : 'right'}` : ''}${plan}` : ''}</small></h1>${P !== 'reading' && P !== 'watch' && html`<button class="round" aria-label="Use the other camera" onClick=${() => { stop(); if (run.current) EXTRA.bar.drop(run.current.id); countFront = !front; setSt({phase: 'place'}); setFront(!front); }}><${Icon} n="flip"/></button>`}<button class="round" aria-label="Stop counting" onClick=${() => { countOn = ''; quit(); }}><${Icon} n="close"/></button></div>
    ${P === 'reading' ? html`<div class="countbig"><span class="spin"/><b class="words" role="status">Counting your reps</b></div>` : P === 'watch' ? html`<div class="countbig"><em><i/>Watching</em><b role="timer">${mmss(Math.floor(st.secs))}</b></div>`
      : html`<div class="countview"><canvas ref=${view} width=${BAR.W} height=${BAR.H} class=${front ? 'me' : ''} aria-label="What the camera sees"/>${st.rest > 0 && html`<span class="countrest">Rest ${mmss(Math.floor(st.rest))}</span>`}</div>
        <p class="countsay" role="status">${st.wrong || (st.dark ? 'Too dark to see' : P === 'place' ? 'Put me where I can see you move' : 'Lift when you’re ready')}</p>`}
    ${P !== 'reading' && html`<p class="countsub">Pick the phone up when you’re done.</p>${(P === 'watch' || (run.current && !run.current.feels)) && html`<button class="btn" onClick=${() => end(true)}>Done</button>`}`}</div>`;
}

/** While the workout is showing and counting is on: opens the camera again once the phone has been in your hand and is put down for the next set. */
function CountWatch() {
  const here = active && active.blocks[currentBlock(active.blocks, active.at)], on = !!here && here.id === countOn && canCount(here), top = ui.sheets[ui.sheets.length - 1], open = !!top && top.kind === 'live';
  useEffect(() => {
    if (!on || !open) return;
    const hand = barHand(), i = setInterval(() => {
      const h = EXTRA.bar.hold(); if (!h) return; const {g, spin} = JSON.parse(h); hand.add(Date.now() / 1000, g, spin);
      const b = active && active.blocks.find(x => x.id === countOn), el = document.activeElement; if (!b || !hand.down || !hand.held || Date.now() - countTouch < 4000 || (el && /INPUT|TEXTAREA/.test(el.tagName)) || !countTo(b)) return;
      openCount(b.id);
    }, 400);
    return () => clearInterval(i);
  }, [on, open]);
  // What was really logged goes with the recording, to check the count against.
  const done = active ? active.blocks.flatMap(b => b.sets.filter(s => s.done && s.seen && s.seen.rec).map(s => [s.seen.rec, {ex: b.ex, kg: s.kg, reps: s.reps, rpe: s.rpe ?? null, left: s.left === undefined || s.left === null ? null : String(Math.min(5, s.left)), ...(s.l ? {l: s.l, r: s.r} : {})}])) : [], key = JSON.stringify(done), told = useRef({});
  useEffect(() => { if (!done.length || !EXTRA.bar) return; const all = JSON.parse(EXTRA.bar.list()); for (const [rec, x] of done) { const s = JSON.stringify(x), r = all.find(y => y.id === rec); if (told.current[rec] === s || !r) continue; told.current[rec] = s; EXTRA.bar.label(rec, JSON.stringify({...r.label, ...x})); } }, [key]);
  return null;
}

/** Under a set that was counted and isn't ticked yet. */
function CountRow({b, bi, s, si}) {
  const c = s.seen; if (!c || s.done) return null;
  if (!c.n) return html`<div class="countrow" role="status"><p>No set seen. If you just did one, type your reps.</p></div>`;
  if (c.ask && c.ask.length > 1) { const reps = (c.at ? sideOf(s, c.at) : s).reps; return html`<div class="countrow" role="status"><p><b>${c.ask.length === 2 ? c.ask.join(' or ') : `${c.ask[0]}, ${c.ask[1]} or ${c.ask[2]}`} reps?</b> It was hard to see.</p><div class="countask">${c.ask.map(n => html`<button aria-pressed=${reps === n} onClick=${() => fillCount(b.id, si, c.at, n, {...c, ask: undefined, n, secs: n === c.n ? c.secs : []})}>${n}</button>`)}</div></div>`; }
  const max = Math.max(...c.secs), quick = Math.min(...c.secs), last = c.secs[c.secs.length - 1], x = last / quick;
  return html`<div class="countrow" role="status"><p><b>${plural(c.n, 'rep')}.</b> ${c.ask ? 'It was hard to see, so check it.' : c.part ? 'The last went only part of the way.' : c.secs.length && x >= 1.5 ? `The last took ${plain(x >= 3 ? Math.round(x) : Math.round(x * 2) / 2)} times as long as your quickest.` : ''}</p>
    ${c.secs.length > 0 && html`<div class="countbars" role="img" aria-label=${`Seconds to lift: ${c.secs.map(v => v.toFixed(1)).join(', ')}`}>${c.secs.map(v => html`<i style=${`height:${Math.max(6, v / max * 100)}%`}/>`)}</div><div class="countx"><span>${c.secs[0].toFixed(1)} s to lift</span><span>${last.toFixed(1)} s</span></div>`}</div>`;
}
