'use strict';
/* A night recorded with the microphone. The phone (SleepRecorder on Android) keeps ten loudness numbers a second and no sound; in the morning they are read here once and turned into a night with stages.
   A night then carries sound: {at, end, line, why, say}. line is the stages in minutes from at, such as 'a12l30d25x10', where x is a stretch it couldn't tell. An empty line means times only, and say is why: 'noise', 'quiet', 'mic' or 'short'.
   Only the hours go anywhere else (suggested weights, the AI service, spreadsheets). Stages stay on the sleep pages, as how good they are in a real bedroom isn't known. */
// CHOICE: judgement, not measurement, apart from heard, which steady noise passes less than one time in a hundred, and told: how likely the likeliest stage has to be before it's shown (art/sleep/README.md).
const REC = {heard: 0.27, some: 60, rule: 3, told: 0.45, gap: 6, sure: 0.3, near: 10, share: 0.15, stages: 3 * 60, least: 30, smooth: 3, blip: 4, undo: 5 * 60000, low: 50, flat: 15, again: 3 * HOUR};
// Seen on a real night: a beat that kept within 2% for three hours at a step of 3.3 to 6.8 (probably a fan), then breathing that wandered by 5 to 10% at 2.2 to 4.8.
const FAN = {same: 1.025, long: 4, step: 4};
const canRecord = () => !!EXTRA.recorder && EXTRA.recorder.status() !== 'none';
const mayRecord = () => !!EXTRA.recorder && EXTRA.recorder.status() === 'on';
/** What the recorder says: {start, end, why, running, last, battery, used, charging}. */
const recorderState = () => (canRecord() ? JSON.parse(EXTRA.recorder.state()) : {});

/** Stage letters by the minute to 'l30d25', and back to [[letter, minutes]]. */
const packLine = l => l.replace(/(.)\1*/g, (m, c) => c + m.length);
const lineParts = s => (s.match(/[aldrx]\d+/g) || []).map(p => [p[0], +p.slice(1)]);
const okLine = s => typeof s === 'string' && /^([aldrx]\d{1,4})*$/.test(s);
/** Minutes in each stage: {a, l, d, r, x}. */
const lineTotals = s => lineParts(s).reduce((o, [c, m]) => ({...o, [c]: (o[c] || 0) + m}), {});
const tidySound = s => (isObj(s) && storedNum(s.at) > 0 && storedNum(s.end) > s.at && okLine(s.line) ? {at: s.at, end: s.end, line: s.line, ...(typeof s.why === 'string' ? {why: s.why.slice(0, 8)} : {}), ...(typeof s.say === 'string' ? {say: s.say.slice(0, 8)} : {}), ...(Array.isArray(s.fan) && s.fan.length && s.fan.every(f => Array.isArray(f) && f.length === 2 && f.every(Number.isFinite)) ? {fan: s.fan.slice(0, 9)} : {})} : null);
/** Most of the night was heard, so its minutes can be compared with other nights. */
const mostHeard = s => { const t = lineTotals(s.line), x = t.x || 0; return !!s.line && Object.values(t).reduce((a, b) => a + b, 0) >= x * 2; };

/** Stretches too short to believe join whatever is beside them. Being up for a couple of minutes is real, so that stays. */
function evenOut(l) {
  for (let w = 1; w < REC.blip; w++) {
    const parts = l.match(/(.)\1*/g) || [];
    l = parts.map((p, i) => (p.length > w || (p[0] === 'a' && p.length > 1) || p[0] === 'x' || !i || i === parts.length - 1 || parts[i - 1][0] === 'x' ? p : parts[i - 1][0].repeat(p.length))).join('');
  }
  return l;
}
/** A fan that sweeps, or anything else with a motor, keeps the same beat to a fraction of a percent for an hour. Nobody breathes like that. Takes such a beat out of the loudness, so it isn't taken for breathing.
 *  Returns the stretches it found, as [first reading, last reading, seconds a turn]. */
function takeOutFan(loud) {
  const MIN = 600, WIN = 20, HOP = 10, N = loud.length, mins = Math.floor(N / MIN), x = new Float32Array(Math.floor(N / 5)), all = [];
  // Two readings a second, as the difference from the usual level of that minute, with thumps cut off.
  for (let m = 0; m <= mins; m++) {
    const q = sortedNums(loud.subarray(m * MIN, Math.min(N, (m + 1) * MIN)).filter(v => v === v)); if (!q.length) continue;
    const mid = rankOf(q, 0.5); let sum = 0, c = 0;
    for (let i = m * MIN / 5; i < Math.min(x.length, (m + 1) * MIN / 5); i++) { let s = 0, k = 0; for (let j = 0; j < 5; j++) { const v = loud[i * 5 + j]; if (v === v) { s += Math.max(-2, Math.min(2, v - mid)); k++; } } x[i] = k ? s / k : 0; sum += x[i]; c++; }
    for (let i = m * MIN / 5; i < Math.min(x.length, (m + 1) * MIN / 5); i++) x[i] -= sum / c;
  }
  // In each 20 minutes: the strongest beat, and how well it stays in step with itself. 1 is not at all, 10 is perfectly.
  for (let w = 0; w + WIN <= mins; w += HOP) {
    let top = 0, best = null;
    for (let hz = 0.1; hz < 0.6; hz += 1 / 2400) {
      const a = 2 * Math.PI * hz / 2, cr = Math.cos(a), ci = Math.sin(a); let r = 1, i = 0, sr = 0, si = 0, near = 0, pr = 0, pi = 0;
      for (let m = 0; m < WIN; m++) {
        let ar = 0, ai = 0;
        for (let t = (w + m) * 120, e = t + 120; t < e; t++) { ar += x[t] * r; ai += x[t] * i; const q = r * cr - i * ci; i = r * ci + i * cr; r = q; }
        if (m) near += (ar + pr) ** 2 + (ai + pi) ** 2;
        sr += ar; si += ai; pr = ar; pi = ai;
      }
      const p = sr * sr + si * si; if (p > top) { top = p; best = [hz, p / WIN / (near / (WIN - 1) / 2)]; }
    }
    all.push(best || [0, 0]);
  }
  const found = [];
  for (let i = 0; i < all.length; i++) {
    let j = i; const run = () => all.slice(i, j + 1), ok = () => { const f = run().map(a => a[0]); return f[0] > 0 && Math.max(...f) / Math.min(...f) < FAN.same; };
    while (j + 1 < all.length && (j++, ok()));
    if (!ok()) j--;
    if (j - i + 1 >= FAN.long && run().reduce((s, a) => s + a[1], 0) / (j - i + 1) >= FAN.step) { found.push([i, j, run()]); i = j; }
  }
  const out = [];
  for (const [i, j, run] of found) {
    for (let m = i * HOP; m < j * HOP + WIN; m += 3) {
      const hz = run[Math.max(0, Math.min(run.length - 1, Math.round((m - i * HOP - 8.5) / HOP)))][0], a = m * MIN, b = Math.min(N, a + 3 * MIN);
      for (const k of [1, 2, 3]) {
        let c = 0, s = 0, n = 0, mean = 0; for (let t = a; t < b; t++) if (loud[t] === loud[t]) { mean += loud[t]; n++; } if (n < MIN) continue; mean /= n;
        for (let t = a; t < b; t++) if (loud[t] === loud[t]) { const v = Math.max(-4, Math.min(4, loud[t] - mean)), p = 2 * Math.PI * k * hz * t / 10; c += v * Math.cos(p); s += v * Math.sin(p); }
        c *= 2 / n; s *= 2 / n; for (let t = a; t < b; t++) { const p = 2 * Math.PI * k * hz * t / 10; loud[t] -= c * Math.cos(p) + s * Math.sin(p); }
      }
    }
    out.push([i * HOP * MIN, Math.min(N, (j * HOP + WIN) * MIN), 1 / run[0][0]]);
  }
  return out;
}
/** The night in a recording. bytes: what the recorder kept (0 not recorded, 1 silence from the microphone, else half decibels). moves: how the phone moved, see movedOf(). Returns {line, say, from, to, h}; from and to are minutes into it. */
function readNight(bytes, net, moves = null) {
  const loud = new Float32Array(bytes.length); let none = 0, mute = 0;
  for (let i = 0; i < bytes.length; i++) { const v = bytes[i]; if (v < 2) { loud[i] = NaN; v ? mute++ : none++; } else loud[i] = (v - 2) / 2; }
  const fan = [];
  const total = Math.floor(bytes.length / 600), plain = say => ({line: '', say, from: 0, to: total, h: total / 60, fan});
  if (total < REC.stages) return plain('short');
  if (mute + none > bytes.length / 2) return plain('mic');
  for (const [a, b] of takeOutFan(loud)) { const x = fan[fan.length - 1], m = Math.round(a / 600), n = Math.round(b / 600); if (x && m <= x[1]) x[1] = n; else fan.push([m, n]); }
  const b = breathing(loud), n = b.n, moved = moves && movedOf(moves, n), p = stageChances(net, b, moved);
  // Heard: enough half minutes nearby had a breathing-like rhythm in them.
  const told = e => { let s = 0, c = 0; for (let j = Math.max(0, e - REC.near); j <= Math.min(n - 1, e + REC.near); j++) { c++; if (b.clear[j] > REC.heard) s++; } return b.have[e] && s / c >= REC.share; };
  let l = '', guess = '';
  for (let m = 0; m < total; m++) {
    const e = m * 2, sum = [0, 0, 0, 0]; let c = 0;
    for (let j = Math.max(0, e - REC.smooth + 1); j <= Math.min(n - 1, e + REC.smooth); j++) if (b.have[j]) { c++; for (let s = 0; s < 4; s++) sum[s] += p[j * 4 + s]; }
    // Something to go by, breathing or movement, and one stage clearly likelier than the rest. Otherwise it's left blank.
    const k = Math.min(n - 1, e), top = Math.max(...sum), g = c && (told(k) || (moved && moved[k * MOVED + 4])) ? 'aldr'[sum.indexOf(top)] : 'x';
    guess += g; l += top >= c * REC.told ? g : 'x';
  }
  // A few unsure minutes between sure ones are shown as the best guess, so the line doesn't come apart.
  l = l.replace(/x+/g, (x, i) => (i && i + x.length < total && x.length < REC.gap ? guess.slice(i, i + x.length) : x));
  l = evenOut(l);
  // A few minutes by themselves say nothing. An hour heard is enough to show, with the rest left blank: on lab nights that half agreed as often as whole nights did (art/sleep/README.md).
  l = l.replace(/[^x]+/g, p => (p.length < 5 ? 'x'.repeat(p.length) : p));
  const clear = l.replace(/x/g, '').length;
  if (clear < REC.some) return plain('noise');
  // Asleep from the first ten minutes that are mostly not awake, to the last.
  const sleepy = m => { const s = l.slice(m, m + 10); return s.length > 5 && s.replace(/a/g, '').length > s.length / 2 && s[0] !== 'a'; };
  let from = 0, to = total; while (from < total && !sleepy(from)) from++;
  while (to > from && l[to - 1] === 'a') to--;
  const asleep = to - from - (l.slice(from, to).match(/a/g) || []).length;
  return asleep < REC.stages ? plain('noise') : {line: packLine(l), say: '', from, to, h: asleep / 60, fan};
}
/** Can breathing be heard in the last five minutes? null until there are three minutes to go by. */
function breathHeard(bytes) {
  if (bytes.length < 1800) return null;
  const b = breathing(Float32Array.from(bytes.subarray(Math.max(0, bytes.length - 3000)), v => (v < 2 ? NaN : (v - 2) / 2)));
  return b.clear.filter(c => c > REC.heard).length / b.n >= REC.sure;
}
/** Two recordings in one night, such as one stopped by mistake at 3 am. Up in between counts as awake. */
function joinNights(a, b) {
  const between = Math.max(0, Math.round((b.sound.at - a.sound.end) / MINUTE)), had = s => s.line || `x${Math.round((s.end - s.at) / MINUTE)}`;
  const both = a.sound.line || b.sound.line;
  return {h: Math.round((a.h + b.h) * 100) / 100, from: a.from, to: b.to, by: 'sound', sound: {...b.sound, at: a.sound.at, line: both ? packLine([...lineParts(had(a.sound)), ['a', between], ...lineParts(had(b.sound))].map(([c, m]) => c.repeat(m)).join('')) : '', ...(both ? {say: ''} : {})}};
}
/** The phone's movement out of everything it measured (SleepRecorder.all), or null on a phone that didn't keep any. */
function movesOf(b64) {
  const b = bytesOf(b64), at = i => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0, kind = String.fromCharCode(...b.subarray(0, 4)), head = kind === 'LBN3' ? 20 : kind === 'LBN2' ? 16 : 0;
  if (!head) return null;
  const from = head + at(4) + at(8), n = Math.floor(Math.min(at(12), b.length - from) / 2), m = new Int16Array(Math.max(0, n)); for (let i = 0; i < n; i++) m[i] = b[from + i * 2] | b[from + i * 2 + 1] << 8;
  return m.length ? m : null;
}
const bytesOf = b64 => { const s = atob(b64), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return a; };
let readingNight = false;
/** Once a recording has ended: work out the night, keep it, and say which day it belongs to, or null if there wasn't enough to keep. The numbers stay on the phone until the next night starts. */
function keepNight(st) {
  saveSettings({recRead: st.start, recRule: REC.rule});
  const got = readNight(bytesOf(EXTRA.recorder.read()).subarray(0, Math.max(0, Math.floor((st.end - st.start) / 100))), STAGE_NET, EXTRA.recorder.all ? movesOf(EXTRA.recorder.all()) : null), length = (st.end - st.start) / MINUTE, d = new Date(st.end), h = new Date(st.start).getHours();
  const night = h >= NIGHT.opens || h < NIGHT.ready;
  if (length < REC.least || (!night && got.h * HOUR < NIGHT.shortest)) return null; // a nap isn't the night
  const k = d.getHours() >= NIGHT.opens ? shift(dayKey(d), 1) : dayKey(d), t = m => st.start + m * MINUTE, plain = !got.line;
  let n = {h: Math.round((plain ? length / 60 : got.h) * 100) / 100, from: plain ? st.start : t(got.from), to: plain ? st.end : t(got.to), by: 'sound', sound: {at: st.start, end: st.end, line: got.line, why: st.why, say: got.say, ...(got.fan && got.fan.length ? {fan: got.fan} : {})}};
  const was = [sleepLog.nights[k], sleepLog.auto[k]].find(x => x && x.by === 'sound');
  if (was && was.sound && st.start >= was.sound.end) n = joinNights(was, n);
  if (n.h > 24) return null;
  addNights({[k]: n});
  return k;
}

/* ---------- starting and stopping ----------
   settings.sleepMic: recording has been set up. settings.recRead: the start of the last recording that was read, so none is read twice. */
let recordNote = null; // opens the right page: set by the screens
function startRecording() {
  if (!EXTRA.recorder.start()) return false;
  saveSettings({sleepMic: true, ...(settings.sleepFrom && settings.sleepFrom !== 'type' ? {} : {sleepFrom: 'mic'})});
  return true;
}
/** Ends it if it's going, then reads it. Reading takes a second or two, so the screen gets to say so first. */
function finishRecording(end = Date.now(), why = 'you') {
  const st = recorderState();
  if (!st.start || st.start === settings.recRead || readingNight) return;
  if (!st.end) EXTRA.recorder.stop(end, why);
  readingNight = true;
  redraw();
  setTimeout(() => { let k = null; try { k = keepNight(recorderState()); } finally { readingNight = false; if (recordNote) recordNote(k); redraw(); } }, 60);
}
const cancelRecording = () => { EXTRA.recorder.drop(); redraw(); };
/** A new version may read the last night better, whose numbers are still on the phone. Only a night recorded in one go, as the earlier half of a joined one is gone. */
function readAgain(st) {
  const had = Object.values(sleepLog.nights).find(n => n.sound && n.sound.at === st.start);
  if (!had || had.sound.end !== st.end) return saveSettings({recRule: REC.rule});
  const was = had.sound.line;
  readingNight = true;
  setTimeout(() => { try { const k = keepNight(st); const s = k && sleepLog.nights[k] && sleepLog.nights[k].sound; if (s && s.line && s.line !== was) notice(was ? 'Read your last night again, with a better method' : 'Found sleep stages in your last night'); } finally { readingNight = false; redraw(); } }, 60);
}
/** Called when the app opens or comes back. */
function syncRecorder(now = Date.now()) {
  const st = recorderState();
  if (st.start && st.start === settings.recRead && st.end && settings.recRule !== REC.rule) return readAgain(st);
  if (!st.start || st.start === settings.recRead || st.running) return;
  // Android stopped it, or the phone restarted. Still the middle of the night, so carry on; the missing part shows as a gap.
  if (!st.end && new Date(now).getHours() < NIGHT.ready && now - st.last < REC.again && EXTRA.recorder.start()) return;
  finishRecording(Math.max(st.last, st.start + 1), 'lost');
}
/** Two hours before the usual bedtime, or from 8 pm until that's known, to 4 am. */
function bedtime(now = new Date()) {
  const h = now.getHours(), usual = usualNight(sleepLog.nights, shift(today(), 1));
  const m = h * 60 + now.getMinutes(), from = usual ? Math.min(usual.bed + 1440, 1440) - 120 : 20 * 60;
  return h < 4 || m >= from;
}

/* ---------- the alarm ----------
   settings.alarmMode: 'easy' rings in the last alarmWindow minutes when sleep seems lightest, 'exact' at the time, 'none'. The phone rings it by itself: see Alarm in core/connector.js. */
const alarmState = () => (EXTRA.alarm ? JSON.parse(EXTRA.alarm.state()) : {});
/** When it has to ring by, or 0. */
const alarmSet = () => { const s = alarmState(); return s.at ? Math.max(s.at, s.next) : 0; };
/** The next time a clock says this, today or tomorrow. */
function nextAt(time, now = Date.now()) { const [h, m] = time.split(':').map(Number), d = new Date(now); d.setHours(h, m, 0, 0); if (d.getTime() <= now) { d.setDate(d.getDate() + 1); d.setHours(h, m, 0, 0); } return d.getTime(); }
const setAlarm = (at, window = settings.alarmMode === 'easy' ? settings.alarmWindow : 0) => EXTRA.alarm.set(JSON.stringify({at, window, quiet: settings.alarmQuiet, vibrate: settings.alarmVibrate, snooze: settings.alarmSnooze}));
const stopAlarm = () => { if (EXTRA.alarm) EXTRA.alarm.set(''); };
