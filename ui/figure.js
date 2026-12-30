'use strict';
/* The figure: on Me, on the muscle page and doing every exercise. The body itself, its rig and its shader are in person.js, which is loaded the
   first time a figure is needed. This file decides what the figure does and when to draw it. */
/** The two figures. Yours follows the sex you gave, or the one you picked if you'd rather not say. */
const AVATARS = {male: 'John', female: 'Jane'};
const bodyKind = () => { const sex = profile && profile.sex; return sex === 'f' ? 'female' : sex === 'm' ? 'male' : settings.avatar || 'male'; };
let personJs = null;
function loadPerson() {
  return personJs || (personJs = new Promise((ok, no) => { if (window.LungeBody) return ok(window.LungeBody); const s = document.createElement('script'); s.src = 'person.js'; s.onload = () => ok(window.LungeBody); s.onerror = () => { personJs = null; no(new Error('missing')); }; document.head.appendChild(s); }));
}
const calmly = matchMedia('(prefers-reduced-motion: reduce)');
const glide = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
/** 0 to 1 and back: two seconds each way with a short hold at both ends. */
const repAt = c => { const u = (c % 4.4) / 2.2, h = u < 1 ? u : 2 - u; return glide((h - 0.08) / 0.84); };
const PAGE = '#000000', CARD = '#1c1c1e';
const levelsOf = spec => Object.fromEntries(GROUPS.map(g => [g, spec.main.includes(g) ? 1 : spec.helping.includes(g) ? 0.35 : 0]));

/** Where the camera stands so every moment of an exercise fits. Kept per exercise, view and shape of picture. */
const framed = new Map();
function frameFor(spec, [az, el], ratio) {
  const key = JSON.stringify([spec, Math.round(az), Math.round(el), ratio.toFixed(2)]); if (framed.has(key)) return framed.get(key);
  const a = az * Math.PI / 180, e = el * Math.PI / 180, F = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], X = [Math.cos(a), 0, -Math.sin(a)], Y = [X[1] * F[2] - X[2] * F[1], X[2] * F[0] - X[0] * F[2], X[0] * F[1] - X[1] * F[0]], box = [9, -9, 9, -9, 9, -9];
  const see = (p, r) => [X, Y, F].forEach((ax, i) => { const v = VEC.dot(p, ax); box[i * 2] = Math.min(box[i * 2], v - r); box[i * 2 + 1] = Math.max(box[i * 2 + 1], v + r); });
  for (const t of [0, 0.5, 1]) { const J = solvePose(spec, t); see(J.head, 0.15); see(J.mid, 0.17); see(J.p, 0.17); for (const s of J.side) { see(s.sh, 0.08); see(s.elbow, 0.07); see(s.hand, 0.1); see(s.knee, 0.08); see(s.foot, 0.08); see(s.toe, 0.05); } for (const g of gearShapes(spec, J)) { if (g.t === 'disc' && g.r > 0.05) see(g.a, Math.min(g.r, 0.2)); else if (g.t === 'box' && g.b[1] < 0.5) for (const y of [-1, 1]) for (const z of [-1, 1]) { const c = Math.cos(g.r), n = Math.sin(g.r), h = y * g.b[1], d = z * g.b[2]; see([g.a[0], Math.max(0.1, g.a[1] + c * h - n * d), g.a[2] + n * h + c * d], 0.03); } } }
  const mid = [0, 2, 4].map(i => (box[i] + box[i + 1]) / 2), target = VEC.add(VEC.add(VEC.mul(X, mid[0]), Y, mid[1]), F, mid[2]), high = Math.max(box[3] - box[2], (box[1] - box[0]) / ratio) * 1.08;
  const out = {target, dist: high / 2 / Math.tan(10 * Math.PI / 180) + (box[5] - box[4]) / 4}; framed.set(key, out); if (framed.size > 400) framed.delete(framed.keys().next().value); return out;
}
const standAt = ratio => ({target: [0, 0.93, 0], dist: 2.02 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 0.95 / ratio)});
/** Both halves side by side need more width. */
const splitAt = ratio => ({target: [0, 0.93, 0], dist: 2.02 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 1.9 / 2.02 / ratio)});

/** The lifts from your last few workouts that can be shown, newest first. */
function recentLifts() { const seen = new Set(), out = []; for (const w of tracked().slice(-4).reverse()) for (const b of blocksOf(w)) { if (seen.has(b.ex)) continue; seen.add(b.ex); const {spec} = pictureOf(b.ex); if (spec) out.push({name: b.ex, spec}); if (out.length > 7) return out; } return out; }

/** Runs one canvas. want() returns what to show, and is read every frame:
     {spec}                         do this exercise, over and over
     {levels, lit, lively, onAct}   stand split into front and back. lit = a muscle to pick out. lively = greet, pose and train now and then
   Press and hold to join the halves and turn the body. Let go and it splits again. */
async function runFigure(cv, want, {bg = PAGE, tap, hold} = {}) {
  const LB = await loadPerson(), b = await LB.create(cv, {body: bodyKind(), palette: {...LB.PALETTES.app, bg}, both: false}); if (!b) return null;
  let dead = false, id = 0, last = 0, seen = true, shown = '', scale = 1, slow = 0, now = 0, touched = window.document.timeline.currentTime;
  const s = {split: 0, to: 0, yaw: null, tilt: 0, act: null, wait: 0, fade: 1, held: false, clock: 0, play: true, greeted: false, turn: 0};
  let kind = bodyKind(), lvl = '';
  const eye = new IntersectionObserver(es => { seen = es.some(e => e.isIntersecting); touched = window.document.timeline.currentTime; }); eye.observe(cv);
  let lifts = null;
  const begin = (name, secs, lift) => { s.act = {name, secs, t: 0, lift}; };
  const paint = (w, ratio) => {
    const act = s.act, spec = w.spec || (act && act.lift && act.lift.spec);
    const levels = JSON.stringify(w.spec ? levelsOf(w.spec) : w.levels); if (levels !== lvl) { lvl = levels; b.setLevels(JSON.parse(levels)); }
    if (spec) {
      const t = calmly.matches && !s.play ? 1 : repAt(w.spec ? s.clock : act.t), J = solvePose(spec, t), v = s.yaw === null ? MOVES[spec.movement].view : [s.yaw, s.tilt];
      b.setSize(null); b.setPose(J, {...LB.hands(spec), ...handOpts(spec, t)}); b.setGear(gearShapes(spec, J)); b.setSplit(0);
      // on Me the muscles being trained pulse white over your week's colours. On an exercise's own page they're simply lit
      b.setPulse(w.spec ? null : [...spec.main, ...spec.helping], w.spec ? 0 : 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(act.t * 5)));
      b.setCamera({az: v[0], el: v[1], fov: 20, ...frameFor(spec, v, ratio)});
    } else {
      const own = act && act.name === 'routine' ? routinePose(kind, act.t, LB.poses.relaxed(now)) : null, p = act && !act.lift && !own ? LB.poses[act.name] : null, amount = act ? Math.min(glide(act.t / 0.45), glide((act.secs - act.t) / 0.5)) : 0, A = standAt(ratio), B = splitAt(ratio), k = glide(s.split);
      b.setGear(null); b.setSize(1); b.setPose(own ? own.J : p ? p(act.t, amount) : LB.poses.relaxed(calmly.matches ? 0 : now), own ? own.opts : undefined); b.setSplit(k);
      b.setPulse(w.lit ? [w.lit] : null, w.lit ? 0.45 : 0);
      b.setCamera({az: s.yaw || 0, el: s.tilt * (1 - k) + 3 * (1 - k) + 1 * k, fov: 20, target: VEC.mix(A.target, B.target, k), dist: A.dist + (B.dist - A.dist) * k});
    }
    b.draw();
  };
  const step = (w, dt) => {
    s.clock += s.play ? dt : 0; now += dt;
    if (w.spec) return true;
    const near = (a, to, rate) => { const d = to - a; return Math.abs(d) < rate * dt ? to : a + Math.sign(d) * rate * dt; };
    if (s.held) { s.act = null; s.split = near(s.split, 0, 3.2); return true; }
    if (s.yaw) { s.yaw = ((s.yaw + 540) % 360) - 180; s.yaw = Math.abs(s.yaw) < 1 ? null : s.yaw * Math.exp(-dt * 7); s.tilt = s.yaw === null ? 0 : s.tilt * Math.exp(-dt * 7); return true; }
    if (s.act) {
      if (s.split > 0) { s.split = near(s.split, 0, 1.9); return true; }
      s.act.t += dt;
      if (s.act.t >= s.act.secs) { s.act = null; s.wait = 0; if (w.onAct) w.onAct(null); }
      return true;
    }
    if (s.split < 1) { s.split = near(s.split, 1, 1.6); return true; }
    s.wait += dt;
    if (w.lively && !calmly.matches && s.wait > 9) {
      if (!lifts) lifts = recentLifts();
      s.turn++; const lift = lifts.length && s.turn % 3 !== 0 ? lifts[(s.turn - Math.floor(s.turn / 3) - 1) % lifts.length] : null;
      lift ? begin('lift', 8.8, lift) : begin('routine', routineLong(kind)); if (w.onAct) w.onAct(lift ? lift.name : null);
    }
    return false;
  };
  const frame = t => {
    if (dead) return; id = requestAnimationFrame(frame);
    const w = want(), busy = w.spec || s.act || s.held || s.split < 1 || s.yaw;
    if (!seen || document.hidden) { last = t; return; }
    if (!busy && t - last < 48) return;               // breathing doesn't need more than 20 frames a second
    if (!w.spec && !s.act && t - touched > 90000) return; // nobody has touched the phone for a while: hold still and save the battery
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (busy) { slow = dt > 0.03 ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 14 && scale > 0.5) { scale *= 0.8; slow = 0; } }
    if (!w.spec && !s.greeted) { s.greeted = true; if (w.lively && !calmly.matches) begin('point', 2.2); else s.split = calmly.matches ? 1 : 0.0; }
    step(w, dt);
    if (kind !== bodyKind()) { kind = bodyKind(); b.setBody(kind).then(() => { shown = ''; }); return; }
    b.resize(Math.min(2, devicePixelRatio || 1) * scale); const ratio = cv.width / (cv.height || 1), key = w.spec ? JSON.stringify([s.clock, s.yaw, s.tilt, cv.width, w.spec]) : '';
    if (key && key === shown) return; shown = key; paint(w, ratio);
  };
  /* touch: a tap picks a muscle, holding or dragging sideways turns the body, and a vertical drag still scrolls the page */
  let from = null, timer = 0;
  const grab = e => { if (s.held) return; s.held = true; touched = window.document.timeline.currentTime; const w = want(); if (s.yaw === null || !w.spec) s.yaw = s.yaw || 0; if (w.spec && !s.turned) { [s.yaw, s.tilt] = MOVES[w.spec.movement].view; s.turned = true; } if (w.onAct) w.onAct(null); if (hold) hold(true); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } };
  const drop = e => { clearTimeout(timer); if (from && !s.held && e.type === 'pointerup' && tap) { const r = cv.getBoundingClientRect(); tap(b.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)); shown = ''; } from = null; if (s.held && hold) hold(false); s.held = false; touched = window.document.timeline.currentTime; };
  cv.onpointerdown = e => { from = [e.clientX, e.clientY]; touched = window.document.timeline.currentTime; clearTimeout(timer); timer = setTimeout(() => from && grab(e), 220); };
  cv.onpointermove = e => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (!s.held) { if (Math.abs(x) < 8) return; clearTimeout(timer); grab(e); } s.yaw = (s.yaw || 0) - x * 0.6; s.tilt = Math.max(-5, Math.min(50, s.tilt + y * 0.2)); from = [e.clientX, e.clientY]; };
  cv.onpointerup = drop; cv.onpointercancel = drop; cv.oncontextmenu = e => e.preventDefault();
  cv.onkeydown = e => { const k = {ArrowLeft: 15, ArrowRight: -15}[e.key]; if (!k) return; e.preventDefault(); const w = want(); if (w.spec && !s.turned) { [s.yaw, s.tilt] = MOVES[w.spec.movement].view; s.turned = true; } if (w.spec) s.yaw -= k; };
  if (calmly.matches) { s.play = false; s.clock = 2.2; }
  id = requestAnimationFrame(frame);
  return {s, b, stop() { dead = true; cancelAnimationFrame(id); clearTimeout(timer); eye.disconnect(); b.destroy(); }};
}
/** Hooks a canvas up to runFigure for as long as it's on screen. Returns [ref, the running figure or null, whether it can't be drawn here]. */
function useFigure(props, opts) {
  const at = useRef(null), p = useRef(props), run = useRef(null), [broken, setBroken] = useState(false); p.current = props;
  useEffect(() => { let gone = false; runFigure(at.current, () => p.current, opts).then(r => { if (gone) { if (r) r.stop(); } else if (r) run.current = r; else setBroken(true); }, () => setBroken(true)); return () => { gone = true; if (run.current) run.current.stop(); }; }, []);
  return [at, run, broken];
}

/** An exercise, moving. Drag to turn it. */
function Figure({spec, name}) {
  const [play, setPlay] = useState(!calmly.matches), [at, run, broken] = useFigure({spec}, {bg: CARD});
  if (broken) return null;
  return html`<div class="figure"><canvas ref=${at} tabindex="0" role="img" aria-label=${`A figure doing ${name}. Drag to turn it.`}/><button class="round" aria-label=${play ? 'Pause' : 'Play'} onClick=${() => { if (run.current) run.current.s.play = !play; setPlay(!play); }}><${Icon} n=${play ? 'pause' : 'play'} s=${20}/></button></div>`;
}
/** Your body, split into front and back, coloured by muscle. fallback is drawn where 3D isn't available. */
function Guy({levels, lit, lively, label, tap, bg, fallback, foot}) {
  const [doing, setDoing] = useState(null), [at, , broken] = useFigure({levels, lit, lively, onAct: setDoing}, {bg, tap: tap && (g => tap(g)), hold: null});
  if (broken) return html`<div class="guy">${fallback}${foot && foot(null)}</div>`;
  return html`<div class="guy"><canvas ref=${at} role="img" aria-label=${`${label}. Hold to turn the body.`}/>${foot && foot(doing)}</div>`;
}

/* Small still pictures. One hidden canvas draws each once, a frame apart, and the result is kept flat. */
const stills = new Map(), stillQueue = []; let stillPen = null, stillBusy = false;
async function drawStills() {
  if (stillBusy) return; stillBusy = true;
  try {
    if (!stillPen) { const c = document.createElement('canvas'); c.width = c.height = 144; stillPen = loadPerson().then(LB => LB.create(c, {body: bodyKind(), palette: {...LB.PALETTES.app, bg: CARD}, both: false, preserve: true})); }
    const b = await stillPen;
    while (b && stillQueue.length) {
      const job = stillQueue.shift();
      if (!stills.has(job.key)) {
        await b.setBody(job.kind); b.setSize(null); const J = solvePose(job.spec, 0.92), v = MOVES[job.spec.movement].view; b.setLevels(levelsOf(job.spec)); b.setPose(J, {...window.LungeBody.hands(job.spec), ...handOpts(job.spec, 0.92)}); b.setGear(gearShapes(job.spec, J)); b.setCamera({az: v[0], el: v[1], fov: 20, ...frameFor(job.spec, v, 1)}).draw();
        const c = document.createElement('canvas'); c.width = c.height = 144; c.getContext('2d').drawImage(b.gl.canvas, 0, 0); stills.set(job.key, c); await new Promise(requestAnimationFrame);
      }
      job.done(stills.get(job.key));
    }
  } catch (e) { stillQueue.length = 0; }
  stillBusy = false;
}
function Still({spec}) {
  const at = useRef(null), kind = bodyKind(), key = kind + JSON.stringify(spec);
  useEffect(() => {
    const el = at.current, eye = new IntersectionObserver(es => { if (!es.some(e => e.isIntersecting)) return; eye.disconnect(); stillQueue.push({key, kind, spec, done: c => el.getContext('2d').drawImage(c, 0, 0)}); drawStills(); }, {rootMargin: '200px'});
    eye.observe(el); return () => eye.disconnect();
  }, [key]);
  return html`<canvas class="still" width="144" height="144" ref=${at} aria-hidden="true"/>`;
}
const soft = x => { x = Math.max(0, Math.min(1, x)); return x * x * (3 - 2 * x); };
/** Asked only when someone would rather not say their sex. Picking one plays their routine. */
function AvatarPick({on, pick}) {
  const refs = useRef({}), pen = useRef(null), run = useRef(0), [ready, setReady] = useState(false);
  const paint = async (kind, t) => {
    const b = await pen.current, el = refs.current[kind], P = routinePose(kind, t, window.LungeBody.poses.relaxed(0)); if (!b || !el) return;
    await b.setBody(kind); b.setPose(P.J, P.opts).setCamera({az: 0, el: 4, fov: 20, target: [0, 1, 0], dist: 6.5}).draw();
    el.getContext('2d').drawImage(b.gl.canvas, 0, 0);
  };
  const play = async kind => {
    const me = ++run.current; for (const k in AVATARS) if (k !== kind) await paint(k, 0);
    if (calmly.matches) return paint(kind, 0);
    let from = null; const step = async now => { if (me !== run.current) return; if (from === null) from = now; const t = (now - from) / 1000; await paint(kind, t < routineLong(kind) ? t : 0); if (t < routineLong(kind)) requestAnimationFrame(step); }; requestAnimationFrame(step);
  };
  useEffect(() => { const c = document.createElement('canvas'); c.width = 360; c.height = 600; pen.current = loadPerson().then(LB => LB.create(c, {body: on, palette: {...LB.PALETTES.app, bg: CARD}, both: true, preserve: true})).then(b => b && b.setSize(1).setLevels(Object.fromEntries(GROUPS.map(g => [g, 0.75])))).catch(() => null); pen.current.then(b => setReady(!!b)); return () => { run.current = -1e9; pen.current.then(b => b && b.destroy()); }; }, []);
  useEffect(() => { if (ready) play(on); }, [ready, on]);
  return html`<p style="margin:18px 0 10px">Who should show your workouts?</p><div class="who">${Object.entries(AVATARS).map(([id, name]) => html`<button key=${id} class=${'choice ' + (on === id ? 'on' : '')} aria-pressed=${on === id} onClick=${() => { if (on === id && ready) play(id); else pick(id); }}><canvas width="360" height="600" ref=${el => { refs.current[id] = el; }} aria-hidden="true"/><b>${name}</b></button>`)}</div>`;
}
