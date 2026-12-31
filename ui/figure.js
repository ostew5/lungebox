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
const motionFiles = new Map();
/** One file of motion/, loaded once. A missing one is forgotten, so it's tried again. */
function motionFile(name) {
  if (!motionFiles.has(name)) motionFiles.set(name, new Promise(ok => { const s = document.createElement('script'); s.src = `motion/${name}.js`; s.onload = ok; s.onerror = () => { motionFiles.delete(name); ok(); }; document.head.appendChild(s); }));
  return motionFiles.get(name);
}
/** Everything a spec's imported movement needs. Resolves either way: without it the exercise is drawn from core/moves.js. */
async function loadClip(spec) {
  if (!spec || !spec.clip) return;
  await Promise.all([motionFile('catalog'), motionFile('fix')]); const set = LungeClips.setOf(spec.clip); if (set) await motionFile('c-' + set);
  if (LungeClips.has(spec.clip)) if (!spec.bare) await Promise.all(LungeClips.needs(spec.clip).map(n => motionFile('m-' + n))); // a bare one is drawn without its machine
}
/** Three moments of a movement, from the usual view and from another, as one JPEG (base64): what the model is shown to check it. */
async function lookAt(spec) {
  const LB = await loadPerson(), kind = bodyKind(), size = 384; await loadClip(spec);
  const b = await LB.create(document.createElement('canvas'), {body: kind, palette: {...LB.PALETTES.app, bg: CARD}, both: false, preserve: true}); if (!b) return null;
  try {
    await b.setBody(kind); b.resize(size, size, 1); b.setSize(null); b.setSwell(1); b.setLevels(levelsOf(spec)); LungeClips.body(kind);
    const out = document.createElement('canvas'), pen = out.getContext('2d'), v = viewOf(spec); out.width = size * 3; out.height = size * 2;
    for (const [row, view] of [v, [Math.abs(v[0]) > 55 ? 15 : 88, 8]].entries()) for (const [col, t] of (clipOf(spec) ? [0, 0.25, 0.5] : [0, 0.5, 1]).entries()) {
      const J = solvePose(spec, t); b.setPose(J, {...LB.hands(spec), ...handOpts(spec, t), rom: JOINT_LIMITS[kind]}); b.setGear(gearShapes(spec, J, t)); b.setMachine(null);
      b.setCamera({az: view[0], el: view[1], fov: 20, ...frameFor(spec, view, 1)}).draw(); pen.drawImage(b.gl.canvas, col * size, row * size);
    }
    return out.toDataURL('image/jpeg', 0.85).split(',')[1];
  } finally { b.destroy(); }
}
moveKit = async () => ({LB: await loadPerson(), load: loadClip, look: lookAt}); // core/gym.js makes movements with these
/** How much of the swell shows at this moment of a rep (r as repAt gives it, or null for a still one). Most of it is there for the whole set,
 *  as muscle under load is, and the rest comes and goes with the lift. */
const swellAt = r => (r ? 0.6 + 0.4 * r.lifted : 1);
const viewOf = spec => viewFor(spec);
const calmly = matchMedia('(prefers-reduced-motion: reduce)');
const glide = x => { const t = Math.min(1, Math.max(0, x)); return t * t * (3 - 2 * t); };
const PAGE = '#000000', CARD = '#1c1c1e';
const levelsOf = spec => Object.fromEntries(GROUPS.map(g => [g, spec.main.includes(g) ? 1 : spec.helping.includes(g) ? 0.35 : 0]));

/** Where the camera stands so every moment of an exercise fits. Kept per exercise, view and shape of picture. */
const framed = new Map();
function frameFor(spec, [az, el], ratio, whole) {
  // whole: its machine as well, which can stand well over the body. Seven numbers a corner, one corner of each triangle is plenty
  const M = whole && clipOf(spec) && !spec.bare ? LungeClips.machine(spec.clip, 0, [0, 1, 0]) : null;
  const key = JSON.stringify([spec, !!clipOf(spec), Math.round(az), Math.round(el), ratio.toFixed(2), !!M]); if (framed.has(key)) return framed.get(key);
  const a = az * Math.PI / 180, e = el * Math.PI / 180, F = [-Math.sin(a) * Math.cos(e), -Math.sin(e), -Math.cos(a) * Math.cos(e)], X = [Math.cos(a), 0, -Math.sin(a)], Y = [X[1] * F[2] - X[2] * F[1], X[2] * F[0] - X[0] * F[2], X[0] * F[1] - X[1] * F[0]], box = [9, -9, 9, -9, 9, -9];
  const see = (p, r) => [X, Y, F].forEach((ax, i) => { const v = VEC.dot(p, ax); box[i * 2] = Math.min(box[i * 2], v - r); box[i * 2 + 1] = Math.max(box[i * 2 + 1], v + r); });
  for (const t of clipOf(spec) ? [0, 0.25, 0.5, 0.75] : [0, 0.5, 1]) { const J = solvePose(spec, t); see(J.head, 0.15); see(J.mid, 0.17); see(J.p, 0.17); for (const s of J.side) { see(s.sh, 0.08); see(s.elbow, 0.07); see(s.hand, 0.1); see(s.knee, 0.08); see(s.foot, 0.08); see(s.toe, 0.05); } for (const g of gearShapes(spec, J, t)) { if (g.t === 'disc' && g.r > 0.05) see(g.a, Math.min(g.r, 0.2)); else if (g.t === 'box' && g.b[1] < 0.5) for (const y of [-1, 1]) for (const z of [-1, 1]) { const c = Math.cos(g.r), n = Math.sin(g.r), h = y * g.b[1], d = z * g.b[2]; see([g.a[0], Math.max(0.1, g.a[1] + c * h - n * d), g.a[2] + n * h + c * d], 0.03); } } }
  if (M) { const d = M.still.data; for (let i = 0; i < d.length; i += 21) see([d[i], d[i + 1], d[i + 2]], 0); }
  const mid = [0, 2, 4].map(i => (box[i] + box[i + 1]) / 2), target = VEC.add(VEC.add(VEC.mul(X, mid[0]), Y, mid[1]), F, mid[2]), high = Math.max(box[3] - box[2], (box[1] - box[0]) / ratio) * 1.08;
  const out = {target, dist: high / 2 / Math.tan(10 * Math.PI / 180) + (box[5] - box[4]) / 4}; framed.set(key, out); if (framed.size > 400) framed.delete(framed.keys().next().value); return out;
}
/** The same view, kept clear of the words at the top and bottom of the picture. room = [top, bottom] in pixels, high = the picture's height. */
function roomFor(frame, [top, bottom], high, [, el]) {
  const part = Math.max(0.5, 1 - (top + bottom) / Math.max(1, high)), {target, dist} = frame(part), far = dist / part;
  return {target: VEC.add(target, [0, 1, 0], (top - bottom) / 2 / Math.max(1, high) * 2 * far * Math.tan(10 * Math.PI / 180) / Math.cos(el * Math.PI / 180)), dist: far};
}
const standAt = ratio => ({target: [0, 0.93, 0], dist: 2.02 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 0.95 / ratio)});
/** Both halves side by side need more width. */
const splitAt = ratio => ({target: [0, 0.93, 0], dist: 2.02 / 2 / Math.tan(10 * Math.PI / 180) * Math.max(1, 1.9 / 2.02 / ratio)});

/** The head and shoulders of a body standing at rest, cut from the canvas it was just drawn on. */
function headOf(cv, ratio) {
  try {
    const px = cv.height / (2.02 * Math.max(1, 0.95 / ratio)), all = document.createElement('canvas'), w = all.width = Math.round(0.4 * px), h = all.height = Math.round(cv.height / 2), a = all.getContext('2d', {willReadFrequently: true});
    a.drawImage(cv, (cv.width - w) / 2, 0, w, h, 0, 0, w, h);
    // The top of the head is the first row with something solid in it, wherever the body stands and however it's drawn.
    const d = a.getImageData(0, 0, w, h).data, seen = y => { for (let i = y * w * 4, end = i + w * 4; i < end; i += 4) if ((d[i] + d[i + 1] + d[i + 2]) * d[i + 3] > 60 * 255) return true; return false; };
    let top = 0; while (top < h && !seen(top)) top++;
    if (top >= h) return '';
    // Breathing sways the body, so its sides are measured too, down to the chin.
    let left = w, right = 0; for (let y = top, end = Math.min(h, top + Math.round(0.2 * px)); y < end; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if ((d[i] + d[i + 1] + d[i + 2]) * d[i + 3] > 60 * 255) { left = Math.min(left, x); right = Math.max(right, x + 1); } }
    const size = 0.36 * px, middle = (cv.width - w) / 2 + (left + right) / 2, c = document.createElement('canvas'); c.width = c.height = 96;
    c.getContext('2d').drawImage(cv, middle - size / 2, top - 0.05 * px, size, size, 0, 0, 96, 96); return c.toDataURL();
  } catch (e) { return ''; }
}

/** The lifts from your last few workouts that can be shown, newest first. */
function recentLifts() { const seen = new Set(), out = []; for (const w of tracked().slice(-4).reverse()) for (const b of blocksOf(w)) { if (seen.has(b.ex)) continue; seen.add(b.ex); const {spec} = pictureOf(b.ex); if (spec) out.push({name: b.ex, spec}); if (out.length > 7) return out; } return out; }

/** Runs one canvas. want() returns what to show, and is read every frame:
     {spec}                         do this exercise, over and over
     {levels, lit, lively, onAct}   stand split into front and back. lit = a muscle to pick out. lively = greet, pose and train now and then
   Press and hold to join the halves and turn the body. Let go and it splits again. */
async function runFigure(cv, want, opts = {}) {
  const {bg = PAGE, tap, hold} = opts;
  const LB = await loadPerson(), b = await LB.create(cv, {body: bodyKind(), palette: want().ranked ? rankPalette(LB, bg) : paletteFor(LB, lookId(), bg), both: false}); if (!b) return null;
  let dead = false, id = 0, last = 0, seen = true, shown = '', scale = 1, slow = 0, now = 0, under = false, looked = 0, touched = window.document.timeline.currentTime;
  const sheets = window.document.getElementsByClassName('sheet');
  /** A sheet or menu lies over this figure. */
  const covered = t => { if (t - looked > 200) { looked = t; const top = sheets[sheets.length - 1]; under = !!top && !top.contains(cv); } return under; };
  const s = {split: opts.split ? 1 : 0, to: 0, yaw: null, tilt: 0, act: null, wait: 0, fade: 1, held: false, clock: 0, play: true, greeted: false, turn: 0};
  let kind = bodyKind(), look = dressed(want()), lvl = '', waiting = '';
  const eye = new IntersectionObserver(es => { seen = es.some(e => e.isIntersecting); touched = window.document.timeline.currentTime; }); eye.observe(cv);
  let lifts = null;
  const begin = (name, secs, lift) => { s.act = {name, secs, t: 0, lift}; };
  const paint = (w, ratio) => {
    const act = s.act, spec = w.spec || (act && act.lift && act.lift.spec);
    const levels = JSON.stringify(w.spec && !w.worked ? levelsOf(w.spec) : w.levels); if (levels !== lvl) { lvl = levels; b.setLevels(JSON.parse(levels)); }
    if (spec && spec.clip && !clipOf(spec) && waiting !== spec.clip) { waiting = spec.clip; loadClip(spec).then(() => { if (clipOf(spec)) waiting = ''; shown = ''; }); }
    if (spec) {
      // a rep as it's done under load (see repAt). The working muscles thicken as they shorten, a little more as the weight goes up (swellAt)
      const still = calmly.matches && !s.play, clock = (LungeClips.body(kind), w.spec ? s.clock : act.t), r = still ? null : spec.made ? NewMove.at(spec, clock) : clipOf(spec) ? LungeClips.at(spec.clip, clock) : repAt(spec.movement, clock), J = solvePose(spec, r ? r.t : 1), v = s.yaw === null ? viewOf(spec) : [s.yaw, s.tilt];
      const frameOf = part => frameFor(spec, v, ratio / part, !!w.room);
      b.setSize(null); b.setSwell(w.spec ? swellAt(r) : swellAt(r) * glide(act.t / 0.45) * glide((act.secs - act.t) / 0.5)); b.setPose(J, {...LB.hands(spec), ...handOpts(spec, r ? r.t : 1), rom: JOINT_LIMITS[kind]}); b.setGear(gearShapes(spec, J, r ? r.t : 1)); b.setMachine(clipOf(spec) && !spec.bare ? LungeClips.machine(spec.clip, r ? r.t : 1, J.mid) : null); b.setSplit(0);
      // on Me the muscles being trained pulse white over your week's colours. On an exercise's own page they're simply lit
      // in a workout the muscles of this lift keep their full colour, and the effect only adds to it
      const f = flashing(w), push = r ? r.lifted : 0.6;
      if (w.worked) { b.setPulse(workingOf(spec), f ? 0.95 * Math.sin(Math.PI * f) ** 2 : w.effect === 'pulse' ? 0.5 * push : 0); b.setWork(f ? 0 : w.effect === 'line' ? 1 : w.effect === 'run' ? 2 : 0, w.effect === 'line' ? 0.45 + 0.55 * push : still ? 0.3 : now * 0.55); }
      else { b.setWork(0); b.setPulse(w.spec ? null : [...spec.main, ...spec.helping], w.spec ? 0 : 0.25 + 0.75 * (0.5 + 0.5 * Math.sin(act.t * 5))); }
      b.setCamera({az: v[0], el: v[1], fov: 20, ...(w.room ? roomFor(frameOf, w.room, cv.clientHeight, v) : frameOf(1))});
    } else {
      const own = act && act.name === 'routine' ? routinePose(kind, act.t, LB.poses.relaxed(now)) : null, p = act && !act.lift && !own ? LB.poses[act.name] : null, amount = act ? Math.min(glide(act.t / 0.45), glide((act.secs - act.t) / 0.5)) : 0, A = standAt(ratio), B = splitAt(ratio), k = glide(s.split);
      b.setGear(null); b.setMachine(null); b.setSwell(0); b.setSize(1); b.setPose(own ? own.J : p ? p(act.t, amount) : LB.poses.relaxed(calmly.matches ? 0 : now), own ? own.opts : undefined); b.setSplit(k);
      // a set just ticked: its muscles flash white, then settle into their new colour
      const f = flashing(w); b.setWork(0); b.setPulse(f ? w.flash.of : w.lit ? [w.lit] : null, f ? 0.85 * Math.sin(Math.PI * f) ** 2 : w.lit ? 0.45 : 0);
      b.setCamera({az: s.yaw || 0, el: s.tilt * (1 - k) + 3 * (1 - k) + 1 * k, fov: 20, target: VEC.mix(A.target, B.target, k), dist: A.dist + (B.dist - A.dist) * k});
    }
    b.setTime(calmly.matches ? 0 : now); b.draw();
  };
  const step = (w, dt) => {
    s.clock += s.play ? dt : 0; now += dt;
    if (w.spec) return true;
    const near = (a, to, rate) => { const d = to - a; return Math.abs(d) < rate * dt ? to : a + Math.sign(d) * rate * dt; };
    if (s.held) { s.act = null; s.split = near(s.split, 0, 3.2); return true; }
    if (w.side) { // one full-size body that faces you or turns its back
      s.split = 0;
      if (!s.act) {
        const to = w.side === 'back' ? 180 : 0, d = ((to - (s.yaw || 0) + 540) % 360) - 180;
        s.turning = Math.abs(d) > 0.5;
        if (s.turning) { s.yaw = calmly.matches ? to : (s.yaw || 0) + Math.sign(d) * Math.min(Math.abs(d), 330 * dt); s.tilt *= Math.exp(-dt * 7); return true; }
        s.yaw = to || null; s.tilt = 0;
        if (to) { s.wait = 0; return false; }
      }
    }
    if (s.yaw) { s.yaw = ((s.yaw + 540) % 360) - 180; s.yaw = Math.abs(s.yaw) < 1 ? null : s.yaw * Math.exp(-dt * 7); s.tilt = s.yaw === null ? 0 : s.tilt * Math.exp(-dt * 7); return true; }
    if (s.act) {
      if (s.split > 0 && !w.side) { s.split = near(s.split, 0, 1.9); return true; }
      s.act.t += dt;
      if (s.act.t >= s.act.secs) { s.act = null; s.wait = 0; if (w.onAct) w.onAct(null); }
      return true;
    }
    if (s.split < 1 && !w.side) { s.split = near(s.split, 1, 1.6); return true; }
    s.wait += dt;
    if (w.lively && !calmly.matches && s.wait > 9) {
      if (!lifts) lifts = recentLifts();
      s.turn++; const lift = lifts.length && s.turn % 3 !== 0 ? lifts[(s.turn - Math.floor(s.turn / 3) - 1) % lifts.length] : null;
      lift ? begin('lift', 2 * REP_SECS, lift) : begin('routine', routineLong(kind)); if (w.onAct) w.onAct(lift ? lift.name : null);
    }
    return false;
  };
  const frame = t => {
    if (dead) return; id = requestAnimationFrame(frame);
    const w = want(), busy = w.spec || flashing(w) || s.act || s.held || (w.side ? s.turning : s.split < 1 || s.yaw);
    if (w.side !== s.side) { s.side = w.side; s.act = null; s.turning = true; touched = t; if (w.onAct && s.drawn) w.onAct(null); }
    // On another page of the home screen it keeps its last picture, unless what it shows has changed.
    if (w.still && !flashing(w) && !s.flashed && !s.turning && s.drawn && look === dressed(w) && kind === bodyKind() && JSON.stringify(w.levels) === lvl && s.drawn === cv.clientWidth + cv.clientHeight / 1e4) { last = t; return; }
    if (!seen || document.hidden || covered(t)) { last = t; return; } // nothing is drawn where nobody can see it
    // 30 pictures a second is smooth for a lift, 60 only while a finger is turning it, and breathing needs no more than 20
    const every = s.held ? 14 : busy ? 30 : 48; if (t - last < every) return;
    if (!w.spec && !s.act && t - touched > 90000) return; // nobody has touched the phone for a while: hold still and save the battery
    const dt = Math.min(0.1, (t - last) / 1000); last = t;
    if (busy) { slow = dt > (s.held ? 0.03 : 0.05) ? slow + 1 : Math.max(0, slow - 0.5); if (slow > 14 && scale > 0.5) { scale *= 0.8; slow = 0; } }
    if (!w.spec && !s.greeted && !w.still) { s.greeted = true; if (w.lively && !calmly.matches) begin('point', 2.2); else s.split = calmly.matches ? 1 : 0.0; }
    s.flashed = !!flashing(w); // one more picture after the last flash, so none of it is left behind
    step(w, dt);
    if (look !== dressed(w)) { look = dressed(w); b.setPalette(w.ranked ? rankPalette(LB, bg) : paletteFor(LB, look, bg)); shown = ''; }
    if (kind !== bodyKind()) { kind = bodyKind(); b.setBody(kind).then(() => { shown = ''; }); return; }
    b.resize(Math.min(2, devicePixelRatio || 1) * scale); const ratio = cv.width / (cv.height || 1), key = w.spec ? JSON.stringify([s.clock, s.yaw, s.tilt, cv.width, w.spec, !!clipOf(w.spec), w.worked && [w.levels, w.effect, flashing(w)]]) : '';
    if (key && key === shown) return; shown = key; paint(w, ratio); s.drawn = cv.clientWidth + cv.clientHeight / 1e4;
    // A picture of the head, for the button that opens You.
    if (w.onFace && !w.spec && !s.act && !s.held && !s.yaw && now > 0.3 && s.faced !== look + kind) { const face = headOf(cv, ratio); if (face) { s.faced = look + kind; w.onFace(face); } }
  };
  /* touch: a tap picks a muscle, holding or dragging sideways turns the body, and a vertical drag still scrolls the page */
  let from = null, timer = 0;
  const grab = e => { if (s.held) return; if (opts.swipes) opts.swipes.held = true; s.held = true; touched = window.document.timeline.currentTime; const w = want(); if (s.yaw === null || !w.spec) s.yaw = s.yaw || 0; if (w.spec && !s.turned) { [s.yaw, s.tilt] = viewOf(w.spec); s.turned = true; } if (w.onAct) w.onAct(null); if (hold) hold(true); try { cv.setPointerCapture(e.pointerId); } catch (x) { /* already gone */ } };
  const drop = e => { clearTimeout(timer); if (from && !s.held && e.type === 'pointerup' && tap) { const r = cv.getBoundingClientRect(); tap(b.pick((e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height)); shown = ''; } from = null; if (s.held && hold) hold(false); if (opts.swipes) opts.swipes.held = false; s.held = false; touched = window.document.timeline.currentTime; };
  cv.onpointerdown = e => { from = [e.clientX, e.clientY]; touched = window.document.timeline.currentTime; clearTimeout(timer); timer = setTimeout(() => from && grab(e), opts.swipes ? 380 : 220); };
  cv.onpointermove = e => { if (!from) return; const x = e.clientX - from[0], y = e.clientY - from[1]; if (!s.held) { if (Math.abs(x) < 8) return; clearTimeout(timer); if (opts.swipes) { from = null; return; } grab(e); } s.yaw = (s.yaw || 0) - x * 0.6; s.tilt = Math.max(-5, Math.min(50, s.tilt + y * 0.2)); from = [e.clientX, e.clientY]; };
  cv.onpointerup = drop; cv.onpointercancel = drop; cv.oncontextmenu = e => e.preventDefault();
  cv.onkeydown = e => { const k = {ArrowLeft: 15, ArrowRight: -15}[e.key]; if (!k) return; e.preventDefault(); const w = want(); if (w.spec && !s.turned) { [s.yaw, s.tilt] = viewOf(w.spec); s.turned = true; } if (w.spec) s.yaw -= k; };
  if (calmly.matches) { s.play = false; s.clock = 2.2; }
  id = requestAnimationFrame(frame);
  return {s, b, stop() { dead = true; cancelAnimationFrame(id); clearTimeout(timer); eye.disconnect(); b.destroy(); }};
}
/** The muscles an exercise works, the main ones most. */
const workingOf = spec => ({...Object.fromEntries(spec.helping.map(g => [g, 0.45])), ...Object.fromEntries(spec.main.map(g => [g, 1]))});
/** What the figure is drawn in: your look, or the materials of ranks. */
/** The muscles of this lift just as on its own page, and those already worked today as a faint trace of the same colour: under 0.12 a level only tints. */
const liftLevels = (spec, sets, look = lookId()) => { const l = levelsOf(spec); for (const g of GROUPS) if (!l[g] && sets[g]) l[g] = LOOKS[look].trace || 0.042; return l; };
const dressed = w => (w.ranked ? 'ranks' : lookId());
/** How far through a flash it is, or 0. */
const FLASH_MS = 1500, flashing = w => { const d = w.flash ? (Date.now() - w.flash.at) / FLASH_MS : 1; return d >= 0 && d < 1 ? Math.max(0.001, d) : 0; };
/** Hooks a canvas up to runFigure for as long as it's on screen. Returns [ref, the running figure or null, whether it can't be drawn here]. */
function useFigure(props, opts) {
  const at = useRef(null), p = useRef(props), run = useRef(null), [broken, setBroken] = useState(false); p.current = props;
  useEffect(() => { let gone = false; runFigure(at.current, () => p.current, opts).then(r => { if (gone) { if (r) r.stop(); } else if (r) run.current = r; else setBroken(true); }, () => setBroken(true)); return () => { gone = true; if (run.current) run.current.stop(); }; }, []);
  return [at, run, broken];
}

/** An exercise, moving. Drag to turn it. */
function Figure({spec, name, bg = CARD, worked, levels, effect, flash}) {
  const [play, setPlay] = useState(!calmly.matches), [at, run, broken] = useFigure({spec, worked, levels, effect, flash}, {bg});
  if (broken) return null;
  return html`<div class="figure"><canvas ref=${at} tabindex="0" role="img" aria-label=${`A figure doing ${name}. Drag to turn it.`}/><button class="round" aria-label=${play ? 'Pause' : 'Play'} onClick=${() => { if (run.current) run.current.s.play = !play; setPlay(!play); }}><${Icon} n=${play ? 'pause' : 'play'} s=${20}/></button></div>`;
}
/** Your body, split into front and back, coloured by muscle. fallback is drawn where 3D isn't available, and foot is told so.
 *  side ('front' or 'back') shows one full-size body instead. still keeps the last picture. swipes = {} leaves sideways drags to the page around it, and only holding turns the body. room = [top, bottom] keeps a lift clear of words laid over the picture. */
function Guy({levels, lit, lively, label, tap, bg, fallback, foot, side, still, swipes, onFace, room, flash, split, ranked}) {
  const [doing, setDoing] = useState(null), [at, , broken] = useFigure({levels, lit, lively, side, still, onFace, room, flash, ranked, onAct: setDoing}, {bg, split, tap: tap && (g => tap(g)), hold: null, swipes});
  if (broken) return html`<div class="guy">${fallback}${foot && foot(null, true)}</div>`;
  return html`<div class="guy"><canvas ref=${at} role="img" aria-label=${`${label}. Hold to turn the body.`}/>${foot && foot(doing)}</div>`;
}

/* Small still pictures of each exercise. One hidden canvas draws each the first time it's seen, a frame apart. They're kept in memory and on the
   phone (their own database, so backups never carry them), and the hidden canvas is let go once the list has what it needs. */
const stills = new Map(), stillQueue = [], STILL_MOST = 300; let stillPen = null, stillBusy = false, stillRest = 0, stillDb = null;
const keepStill = (key, pic) => { stills.set(key, pic); if (stills.size > STILL_MOST) stills.delete(stills.keys().next().value); return pic; };
/** The store of pictures, or null where the phone won't keep one. Nothing here may get in the way of drawing. */
const stillStore = () => stillDb || (stillDb = new Promise(ok => { try { const r = indexedDB.open('lungebox-stills', 1); r.onupgradeneeded = () => r.result.createObjectStore('p').createIndex('at', 'at'); r.onsuccess = () => ok(r.result); r.onerror = r.onblocked = () => ok(null); } catch (e) { ok(null); } }));
async function savedStill(key) {
  const db = await stillStore(); if (!db) return null;
  const png = await new Promise(ok => { try { const r = db.transaction('p').objectStore('p').get(key); r.onsuccess = () => ok(r.result && r.result.png); r.onerror = () => ok(null); } catch (e) { ok(null); } });
  return png ? createImageBitmap(png).catch(() => null) : null;
}
/** Keeps one picture, letting the oldest go once there are too many. */
async function saveStill(key, png) {
  try {
    const at = (await stillStore()).transaction('p', 'readwrite').objectStore('p'); at.put({png, at: Date.now()}, key);
    const n = at.count(); n.onsuccess = () => { let extra = n.result - STILL_MOST; if (extra > 0) at.index('at').openCursor().onsuccess = e => { const c = e.target.result; if (c && extra-- > 0) { c.delete(); c.continue(); } }; };
  } catch (e) { /* full or not allowed: it's drawn again next time */ }
}
async function drawStills() {
  if (stillBusy) return; stillBusy = true; clearTimeout(stillRest);
  try {
    while (stillQueue.length) {
      const job = stillQueue.shift();
      if (!stills.has(job.key)) {
        if (!stillPen) stillPen = loadPerson().then(LB => LB.create(document.createElement('canvas'), {body: job.kind, palette: paletteFor(LB, job.look, CARD), both: false, preserve: true}));
        const b = await stillPen; if (!b) break;
        b.setPalette(paletteFor(window.LungeBody, job.look, CARD)); await loadClip(job.spec); await b.setBody(job.kind); b.resize(job.size, job.size, 1); b.setSize(null); b.setSwell(1); LungeClips.body(job.kind); const at = clipOf(job.spec) ? 0.5 : 0.92, J = solvePose(job.spec, at), v = viewOf(job.spec); b.setLevels(levelsOf(job.spec)); b.setPose(J, {...window.LungeBody.hands(job.spec), ...handOpts(job.spec, at), rom: JOINT_LIMITS[job.kind]}); b.setGear(gearShapes(job.spec, J, at)); b.setMachine(clipOf(job.spec) && !job.spec.bare ? LungeClips.machine(job.spec.clip, at, J.mid) : null); b.setCamera({az: v[0], el: v[1], fov: 20, ...frameFor(job.spec, v, 1)}).draw();
        const c = document.createElement('canvas'); c.width = c.height = job.size; c.getContext('2d').drawImage(b.gl.canvas, 0, 0); keepStill(job.key, c); c.toBlob(png => png && saveStill(job.key, png)); await new Promise(requestAnimationFrame);
      }
      job.done(stills.get(job.key));
    }
  } catch (e) { stillQueue.length = 0; }
  stillBusy = false;
  stillRest = setTimeout(() => { if (stillPen && !stillBusy) { stillPen.then(b => b && b.destroy(), () => 0); stillPen = null; } }, 5000);
}
function Still({spec}) {
  const at = useRef(null), kind = bodyKind(), look = lookId(), size = Math.round(48 * Math.min(3, devicePixelRatio || 1)), key = [window.APP_VERSION || '', 'swell', look, kind, size, JSON.stringify(spec)].join('|');
  useEffect(() => {
    const el = at.current, done = pic => el.getContext('2d').drawImage(pic, 0, 0);
    const eye = new IntersectionObserver(async es => {
      if (!es.some(e => e.isIntersecting)) return; eye.disconnect();
      if (stills.has(key)) return done(stills.get(key));
      const kept = await savedStill(key); if (kept) return done(keepStill(key, kept));
      stillQueue.push({key, kind, look, spec, size, done}); drawStills();
    }, {rootMargin: '200px'});
    eye.observe(el); return () => eye.disconnect();
  }, [key]);
  return html`<canvas class="still" width=${size} height=${size} ref=${at} aria-hidden="true"/>`;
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
  useEffect(() => { const c = document.createElement('canvas'); c.width = 360; c.height = 600; pen.current = loadPerson().then(LB => LB.create(c, {body: on, palette: paletteFor(LB, lookId(), CARD), both: true, preserve: true})).then(b => b && b.setSize(1).setLevels(Object.fromEntries(GROUPS.map(g => [g, 0.75])))).catch(() => null); pen.current.then(b => setReady(!!b)); return () => { run.current = -1e9; pen.current.then(b => b && b.destroy()); }; }, []);
  useEffect(() => { if (ready) play(on); }, [ready, on]);
  return html`<p style="margin:18px 0 10px">Who should show your workouts?</p><div class="who">${Object.entries(AVATARS).map(([id, name]) => html`<button key=${id} class=${'choice ' + (on === id ? 'on' : '')} aria-pressed=${on === id} onClick=${() => { if (on === id && ready) play(id); else pick(id); }}><canvas width="360" height="600" ref=${el => { refs.current[id] = el; }} aria-hidden="true"/><b>${name}</b></button>`)}</div>`;
}
/** Every look, on your own figure, flexing. One hidden canvas draws them all, once each. */
function Looks() {
  const refs = useRef({}), kind = bodyKind(), who = AVATARS[kind], on = lookId(), [broken, setBroken] = useState(false);
  useEffect(() => {
    let gone = false, b = null; const c = document.createElement('canvas'); c.width = 400; c.height = 440;
    (async () => {
      const LB = await loadPerson(); b = await LB.create(c, {body: kind, palette: paletteFor(LB, on, CARD), both: false, preserve: true}); if (!b) return setBroken(true);
      // some muscles worked hard and some only helping, as that's what a look has to show
      b.setSize(1).setLevels({Chest: 1, Biceps: 1, Quads: 0.9, Shoulders: 0.7, Lats: 0.7, Triceps: 0.35, Core: 0.3, Forearms: 0.3, Calves: 0.3}); b.setPose(LB.poses.flex(1, 1)); b.setCamera({az: 14, el: 4, fov: 20, target: [0, 1.0, 0], dist: 6});
      for (const id of [on, ...Object.keys(LOOKS).filter(x => x !== on)]) { if (gone) break; b.setPalette(paletteFor(LB, id, CARD)).draw(); const el = refs.current[id]; if (el) el.getContext('2d').drawImage(c, 0, 0); await new Promise(requestAnimationFrame); }
    })().catch(() => setBroken(true)).then(() => { if (b) b.destroy(); });
    return () => { gone = true; };
  }, []);
  return html`<${Sheet} title=${`${who}'s look`}><p class="grey" style="margin:4px 0 12px">Used everywhere ${who} shows up. In every look, main muscles stand out more than helping ones.</p>
    <div class="who looks">${Object.entries(LOOKS).map(([id, k]) => html`<button key=${id} class=${'choice ' + (on === id ? 'on' : '')} aria-pressed=${on === id} onClick=${() => saveSettings({look: id})}>${!broken && html`<canvas width="400" height="440" ref=${el => { refs.current[id] = el; }} aria-hidden="true"/>`}<b>${k.name}</b><small>${k.about}</small></button>`)}</div><//>`;
}
